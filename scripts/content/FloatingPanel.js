// Hosts the extension UI without changing the spreadsheet's layout. Settings
// and keyboard events stay inside its extension-origin iframe.
class FloatingPanel {
  static removePrevious(hostWindow, url, owner, keep = null) {
    if (!Number.isInteger(owner.tabId) || !Number.isInteger(owner.frameId)) return
    const expected = new URL(url)
    for (const host of hostWindow.document.querySelectorAll('#spreadsheet-crosshair-panel')) {
      if (host === keep) continue
      const frame = host.shadowRoot?.querySelector('iframe')
      if (!frame) continue
      let previous
      try { previous = new URL(frame.src) } catch { continue }
      const identity = new URLSearchParams(previous.hash.slice(1))
      if (previous.protocol === expected.protocol && previous.host === expected.host && previous.pathname === expected.pathname &&
          identity.get('tabId') === String(owner.tabId) && identity.get('frameId') === String(owner.frameId)) host.remove()
    }
  }

  constructor({ url, identify, preview, hostWindow = window }) {
    this.window = hostWindow
    this.document = hostWindow.document
    this.url = url
    const parsed = new URL(url)
    this.origin = `${parsed.protocol}//${parsed.host}`
    this.identify = identify
    this.preview = preview
    this.isOpen = false
    this.available = true
    this.right = 12
    this.top = 12
    this.height = null
    this.autoHeight = true
    this.drag = null
    this.host = null
    this.frame = null
    this.statePort = null
    this.resize = () => this.layout()
    this.receive = event => this.handleMessage(event)
    this.visibility = () => { this.stopDrag(); this.notify(); if (this.document.hidden) this.preview(false) }
    this.window.addEventListener('resize', this.resize)
    this.window.addEventListener('message', this.receive)
    // A window blur can be focus entering our iframe in Firefox. End drags on
    // pointer release/cancellation or document hiding instead.
    this.document.addEventListener('visibilitychange', this.visibility)
  }

  contains(event) {
    return !!this.host && event.composedPath().includes(this.host)
  }

  async toggle() {
    if (this.isOpen) this.close()
    else await this.open()
  }

  async open() {
    this.isOpen = true
    try {
      if (!this.frame) {
        const owner = await this.identify()
        if (!this.isOpen) return
        this.create(owner)
      }
      this.layout()
      this.notify()
    } catch (error) {
      this.isOpen = false
      throw error
    }
  }

  create(owner) {
    if (!Number.isInteger(owner.tabId) || !Number.isInteger(owner.frameId)) throw new Error('Could not identify this spreadsheet frame')
    if (this.frame) return
    FloatingPanel.removePrevious(this.window, this.url, owner)
    const document = this.document
    const host = this.host = document.createElement('div')
    host.id = 'spreadsheet-crosshair-panel'
    host.style.cssText = 'all:initial!important;position:fixed!important;inset:0!important;z-index:2147483647!important;pointer-events:none!important;display:none!important;margin:0!important;border:0!important;zoom:1!important;'
    const root = host.attachShadow({ mode: 'open' })
    const style = document.createElement('style')
    style.textContent = `
      .panel { position:absolute; box-sizing:border-box; pointer-events:auto;
        overflow:hidden; border:1px solid #d5dce7; border-radius:12px;
        background:#f5f7fb; box-shadow:0 10px 38px #14233b38; }
      iframe { display:block; width:100%; height:calc(100% - 10px); border:0; }
      .drag-handle { position:absolute; z-index:1; cursor:grab; touch-action:none; }
      .resize-handle { position:absolute; inset:auto 0 0; height:10px; z-index:1;
        cursor:ns-resize; touch-action:none; background:#f5f7fb; border-top:1px solid #e4e9f1; }
      .resize-handle::after { content:''; display:block; width:36px; height:3px;
        margin:3px auto 0; background:#b9c4d4; border-radius:3px; }
      .shield { position:absolute; inset:0; z-index:1; cursor:grabbing;
        touch-action:none; pointer-events:auto; }
      [hidden] { display:none!important; }
    `
    const panel = this.panel = document.createElement('div')
    panel.className = 'panel'
    const frame = this.frame = document.createElement('iframe')
    frame.title = 'Spreadsheet Crosshair settings'
    frame.src = `${this.url}#${new URLSearchParams({ tabId: String(owner.tabId), frameId: String(owner.frameId) })}`
    frame.addEventListener('load', () => this.notify())
    const handle = this.handle = document.createElement('div')
    handle.className = 'drag-handle'
    handle.title = 'Drag to move settings'
    handle.hidden = true
    handle.addEventListener('pointerdown', event => {
      if (event.button !== 0 || !this.isOpen || !this.available) return
      event.preventDefault()
      this.drag = { type: 'move', x: event.clientX, y: event.clientY, right: this.right, top: this.top }
      this.shield.style.cursor = 'grabbing'
      this.shield.hidden = false
    })
    const resizeHandle = this.resizeHandle = document.createElement('div')
    resizeHandle.className = 'resize-handle'
    resizeHandle.title = 'Drag to resize settings vertically'
    resizeHandle.addEventListener('pointerdown', event => {
      if (event.button !== 0 || !this.isOpen || !this.available) return
      event.preventDefault()
      this.autoHeight = false
      this.height = this.panel.getBoundingClientRect().height
      this.drag = { type: 'resize', y: event.clientY, height: this.height }
      this.shield.style.cursor = 'ns-resize'
      this.shield.hidden = false
    })
    panel.append(frame, handle, resizeHandle)
    const shield = this.shield = document.createElement('div')
    shield.className = 'shield'
    shield.hidden = true
    root.addEventListener('pointermove', event => {
      if (!this.drag) return
      if (!event.buttons) { this.stopDrag(); return }
      event.preventDefault()
      if (this.drag.type === 'resize') {
        const available = Math.max(1, this.window.innerHeight - this.top - 8)
        this.height = Math.min(available, Math.max(Math.min(240, available),
          this.drag.height + event.clientY - this.drag.y))
      } else {
        this.right = this.drag.right - (event.clientX - this.drag.x)
        this.top = this.drag.top + event.clientY - this.drag.y
      }
      this.layout()
    }, true)
    root.addEventListener('pointerup', () => this.stopDrag(), true)
    root.addEventListener('pointercancel', () => this.stopDrag(), true)
    root.append(style, panel, shield)
    for (const type of ['pointerdown', 'pointerup', 'pointermove', 'click', 'dblclick', 'contextmenu']) {
      host.addEventListener(type, event => event.stopPropagation())
    }
    host.addEventListener('pointerenter', () => this.preview(this.isOpen))
    host.addEventListener('pointerleave', () => {
      if (document.activeElement !== host) this.preview(false)
    })
    host.addEventListener('focusin', () => this.preview(this.isOpen))
    document.documentElement.appendChild(host)
  }

  layout() {
    if (!this.host) return
    this.host.hidden = !this.isOpen || !this.available
    this.host.style.setProperty('display', this.host.hidden ? 'none' : 'var(--spreadsheet-crosshair-panel-display, none)', 'important')
    const margin = 8
    const width = Math.min(340, Math.max(1, this.window.innerWidth - 2 * margin))
    const available = Math.max(1, this.window.innerHeight - 2 * margin)
    const preferred = this.height ?? Math.min(640, Math.floor(this.window.innerHeight * 0.82))
    const height = Math.min(available, Math.max(240, preferred))
    this.right = Math.max(margin, Math.min(this.right, this.window.innerWidth - width - margin))
    this.top = Math.max(margin, Math.min(this.top, this.window.innerHeight - height - margin))
    Object.assign(this.panel.style, {
      right: `${this.right}px`, top: `${this.top}px`, width: `${width}px`, height: `${height}px`,
    })
  }

  notify() {
    if (!this.statePort) return
    const state = {
      type: 'spreadsheet-crosshair:panel-state',
      open: this.isOpen,
      visible: this.isOpen && this.available && !this.document.hidden,
    }
    this.statePort.postMessage(state)
  }

  handleMessage(event) {
    if (!this.frame || event.source !== this.frame.contentWindow || event.origin !== this.origin ||
      event.data?.type !== 'spreadsheet-crosshair:panel') return
    const { action, x, y, width, height } = event.data
    if (action === 'ready') {
      if (event.ports?.length !== 1) return
      this.statePort?.close()
      this.statePort = event.ports[0]
      this.notify()
    }
    else if (action === 'labels') {
      const { panelTitle, move, resize } = event.data
      if (![panelTitle, move, resize].every(value => typeof value === 'string' && value.length > 0 && value.length <= 256)) return
      this.frame.title = panelTitle
      this.handle.title = move
      this.resizeHandle.title = resize
    }
    else if (action === 'close') this.close()
    else if (action === 'content-height' && this.autoHeight && this.isOpen && this.available && Number.isFinite(height) && height > 0) {
      this.height = Math.ceil(height) + this.panel.offsetHeight - this.frame.offsetHeight
      this.layout()
    }
    else if (action === 'header-bounds' && [x, y, width, height].every(Number.isFinite)) {
      const bounds = this.frame.getBoundingClientRect()
      if (x < 0 || y < 0 || width <= 0 || height <= 0 || x + width > bounds.width || y + height > 44) return
      // Start the gesture in the page layer: Firefox captures a mouse press
      // begun inside an iframe even when a drag shield appears above it.
      Object.assign(this.handle.style, {
        left: `${x}px`, top: `${y}px`, width: `${width}px`, height: `${height}px`,
      })
      this.handle.hidden = false
    }
  }

  stopDrag() {
    this.drag = null
    if (this.shield) this.shield.hidden = true
  }

  close() {
    this.isOpen = false
    this.stopDrag()
    this.preview(false)
    this.layout()
    this.notify()
  }

  setAvailable(available) {
    if (this.available === available) return
    this.available = available
    if (!available) { this.stopDrag(); this.preview(false) }
    this.layout()
    this.notify()
  }

  destroy() {
    this.close()
    this.window.removeEventListener('resize', this.resize)
    this.window.removeEventListener('message', this.receive)
    this.document.removeEventListener('visibilitychange', this.visibility)
    this.statePort?.close()
    this.statePort = null
    this.host?.remove()
    this.host = this.frame = null
  }
}
