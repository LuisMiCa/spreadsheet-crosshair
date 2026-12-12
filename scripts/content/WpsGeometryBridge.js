// The page sees only geometry requests; settings and file contents stay out of
// this bridge. Native WPS canvas layouts can change without DOM mutations.
;(() => {
  const prefix = 'spreadsheet-crosshair:wps-'
  let pending = false, disposed = false, timer, signature = '', attempts = 0
  let scrollbars = []
  let scrollFrame = null, scrollUntil = 0, scrollGeneration = 0
  const emit = () => {
    if (!disposed && !document.hidden) document.dispatchEvent(new Event(prefix + 'changed'))
  }
  // WPS moves custom scrollbar thumbs instead of emitting DOM scroll events.
  // Their transforms follow native layout changes, including the final paint
  // after pointer release. Notify directly so the scheduler can draw next frame.
  const queueScrollFrame = () => {
    if (scrollFrame !== null) return
    const generation = scrollGeneration
    scrollFrame = requestAnimationFrame(() => {
      if (generation !== scrollGeneration) return
      scrollFrame = null
      if (disposed || document.hidden || performance.now() >= scrollUntil) return
      emit()
      queueScrollFrame()
    })
  }
  const stopScrollFrames = () => {
    scrollGeneration++
    if (scrollFrame !== null) cancelAnimationFrame(scrollFrame)
    scrollFrame = null
    scrollUntil = 0
  }
  const scrollbarObserver = new MutationObserver(() => {
    if (disposed || document.hidden) return
    emit()
    // The canvas layout can finish a frame after the thumb transform changes.
    // Follow that short settling period too, without polling every frame idle.
    scrollUntil = performance.now() + 80
    queueScrollFrame()
  })
  const watchScrollbars = () => {
    if (disposed) return
    const next = ['edit-scrollbar-x', 'edit-scrollbar-y'].map(id => document.getElementById(id)).filter(Boolean)
    if (next.length === scrollbars.length && next.every((node, index) => node === scrollbars[index])) return
    scrollbarObserver.disconnect()
    scrollbars = next
    for (const node of scrollbars) scrollbarObserver.observe(node, {
      subtree: true, childList: true, attributes: true, attributeFilter: ['style'],
    })
  }
  const read = point => {
    try { watchScrollbars(); return WpsSdkGeometry.snapshot(window.APP, point) } catch { return null }
  }
  const changed = () => {
    watchScrollbars()
    if (pending || disposed) return
    pending = true
    requestAnimationFrame(() => {
      pending = false
      emit()
    })
  }
  const watch = () => {
    if (disposed) return
    if (!document.hidden) {
      const data = read()
      const next = JSON.stringify(data)
      if (next !== signature) { signature = next; changed() }
      if (data || window.APP) attempts = 0
      else if (++attempts >= 240) return
    }
    timer = setTimeout(watch, 250)
  }
  document.addEventListener(prefix + 'geometry-request', event => {
    try {
      if (typeof event.detail !== 'string' || event.detail.length > 1024) return
      const request = JSON.parse(event.detail)
      if (!Number.isSafeInteger(request.id)) return
      const data = read(request.point)
      if (data) document.dispatchEvent(new CustomEvent(prefix + 'geometry-response', {
        detail: JSON.stringify({ id: request.id, ...data }),
      }))
    } catch { /* An unsupported or still-loading editor keeps guides hidden. */ }
  })
  for (const type of ['wheel', 'pointerdown', 'pointerup', 'keyup', 'resize']) window.addEventListener(type, changed, { capture: true, passive: true })
  const start = () => { clearTimeout(timer); attempts = 0; watch() }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start, { once: true })
  else start()
  window.addEventListener('pagehide', () => {
    disposed = true
    clearTimeout(timer)
    stopScrollFrames()
    scrollbarObserver.disconnect()
    scrollbars = []
  })
  document.addEventListener('visibilitychange', () => { if (document.hidden) stopScrollFrames() })
  window.addEventListener('pageshow', () => { disposed = false; start() })
})()
