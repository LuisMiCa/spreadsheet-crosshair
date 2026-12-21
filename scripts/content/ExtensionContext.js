// Content scripts can outlive an extension reload. Retire that old instance
// without treating a temporarily unavailable service worker as invalidation.
class ExtensionContext {
  constructor(extension) {
    this.extension = extension
    this.active = true
    this.controller = new AbortController()
    this.cleanups = new Set()
  }

  get available() {
    if (!this.active) return false
    try { if (this.extension.runtime?.id) return true } catch { /* Invalid binding. */ }
    this.dispose()
    return false
  }

  invalidated() { return new Error('Extension context invalidated.') }

  handleError(error) {
    if (/extension context invalidated/i.test(error?.message ?? String(error))) this.dispose()
    return !this.available
  }

  onDispose(cleanup) {
    if (this.active) this.cleanups.add(cleanup)
    else cleanup()
  }

  claimRoot(element, legacy = () => false) {
    if (!this.available) return
    const attribute = 'data-spreadsheet-crosshair-owner'
    const owner = this.extension.runtime.id
    for (const previous of element.ownerDocument.querySelectorAll(`#${CSS.escape(element.id)}`)) {
      if (previous === element) continue
      const previousOwner = previous.getAttribute(attribute)
      if (previousOwner === owner || previousOwner === null && legacy(previous)) previous.remove()
    }
    element.setAttribute(attribute, owner)
  }

  dispose() {
    if (!this.active) return
    this.active = false
    this.controller.abort()
    for (const cleanup of this.cleanups) {
      try { cleanup() } catch { /* Other resources must still be released. */ }
    }
    this.cleanups.clear()
  }

  guard(callback) {
    return (...args) => {
      if (!this.available) return
      try { return callback(...args) }
      catch (error) { if (!this.handleError(error)) throw error }
    }
  }

  listen(target, type, callback, options = {}) {
    const config = typeof options === 'boolean' ? { capture: options } : options
    target.addEventListener(type, this.guard(callback), { ...config, signal: this.controller.signal })
  }

  watch(getEvent, callback) {
    if (!this.available) return
    try {
      const event = getEvent(), listener = this.guard(callback)
      event.addListener(listener)
      this.onDispose(() => event.removeListener?.(listener))
    } catch (error) { if (!this.handleError(error)) throw error }
  }

  run(action) {
    return new Promise((resolve, reject) => {
      if (!this.available) { reject(this.invalidated()); return }
      const signal = this.controller.signal
      const abort = () => reject(this.invalidated())
      signal.addEventListener('abort', abort, { once: true })
      const finish = () => signal.removeEventListener('abort', abort)
      const fail = error => { finish(); this.handleError(error); reject(error) }
      try {
        Promise.resolve(action()).then(value => {
          finish()
          if (this.available) resolve(value)
          else reject(this.invalidated())
        }, fail)
      } catch (error) { fail(error) }
    })
  }

  sendMessage(message) { return this.run(() => this.extension.runtime.sendMessage(message)) }

  readStorage(key, callback) {
    return this.run(() => new Promise((resolve, reject) => {
      this.extension.storage.local.get(key, items => {
        if (!this.available) { reject(this.invalidated()); return }
        try {
          const error = this.extension.runtime.lastError
          if (error) reject(new Error(error.message))
          else { callback(items); resolve(items) }
        } catch (error) { reject(error) }
      })
    }))
  }
}

// One lifecycle for the locator, UI host and application in this isolated frame.
const extensionContext = new ExtensionContext(chrome)
