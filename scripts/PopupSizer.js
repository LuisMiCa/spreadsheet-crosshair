class PopupSizer {
  static key = 'crosshairPopupHeight'
  static minimum = 280
  static maximum = 600

  constructor(extension, handle) {
    this.extension = extension
    this.handle = handle
    this.drag = null
    this.maximum = PopupSizer.maximum
    handle.addEventListener('pointerdown', event => {
      if (event.button !== 0) return
      event.preventDefault()
      this.drag = { pointerId: event.pointerId, y: event.screenY, height: document.body.getBoundingClientRect().height }
      handle.setPointerCapture(event.pointerId)
    })
    window.addEventListener('pointermove', event => {
      if (!this.drag || event.pointerId !== this.drag.pointerId) return
      this.resize(this.drag.height + event.screenY - this.drag.y)
    }, true)
    for (const type of ['pointerup', 'pointercancel']) {
      window.addEventListener(type, () => {
        if (!this.drag) return
        this.drag = null
        this.save()
      }, true)
    }
    handle.addEventListener('keydown', event => {
      if (!['ArrowUp', 'ArrowDown', 'Home', 'End'].includes(event.key)) return
      event.preventDefault()
      const current = document.body.getBoundingClientRect().height
      this.resize(event.key === 'Home' ? PopupSizer.minimum : event.key === 'End' ? this.maximum
        : current + (event.key === 'ArrowUp' ? -20 : 20))
      this.save()
    })
    handle.addEventListener('dblclick', () => {
      this.resize(null)
      void extension.storage.local.remove(PopupSizer.key).catch(() => {})
    })
    const fitViewport = () => {
      clearTimeout(this.fitTimer)
      this.fitTimer = setTimeout(() => {
        // Wait for native popup sizing to settle. Its first viewport may be
        // tiny, and the browser can enforce less height than our 600 px cap.
        const available = Math.floor(window.innerHeight)
        if (available < PopupSizer.minimum || available >= document.body.getBoundingClientRect().height - 1) return
        this.maximum = Math.min(this.maximum, available)
        handle.setAttribute('aria-valuemax', String(this.maximum))
        document.body.style.maxHeight = `${this.maximum}px`
        document.body.classList.add('popup-constrained')
        if (Number.isFinite(this.height)) this.resize(this.height)
      }, 150)
    }
    new ResizeObserver(() => {
      handle.setAttribute('aria-valuenow', String(Math.round(document.body.getBoundingClientRect().height)))
      fitViewport()
    }).observe(document.body)
    window.addEventListener('resize', fitViewport)
    extension.storage.onChanged.addListener((changes, area) => {
      if (area === 'local' && changes[PopupSizer.key] && !this.drag) this.resize(changes[PopupSizer.key].newValue)
    })
    void extension.storage.local.get(PopupSizer.key).then(items => {
      if (!this.drag && this.height === undefined) this.resize(items[PopupSizer.key])
    }).catch(() => {})
  }

  resize(height) {
    this.height = Number.isFinite(height) ? Math.round(Math.min(this.maximum, Math.max(PopupSizer.minimum, height))) : null
    document.body.classList.toggle('popup-sized', this.height !== null)
    if (this.height !== null) document.body.style.height = `${this.height}px`
    else document.body.style.removeProperty('height')
  }

  save() {
    if (Number.isFinite(this.height)) void this.extension.storage.local.set({ [PopupSizer.key]: this.height }).catch(() => {})
  }
}
