// Keep each tab's icon and click behaviour in step with its workbook readiness.
class ToolbarAction {
  static popup = 'pages/start.html'
  static get idleTitle() { return ExtensionI18n.t('toolbar_idle') }
  static get readyTitle() { return ExtensionI18n.t('toolbar_ready') }
  static settingsPopup(tabId, context) {
    return `pages/panel.html#tabId=${tabId}&frameId=${context.frameId}&popup=1`
  }
  static reloadKey(tabId) { return `crosshairReloadNotice:${tabId}` }

  static matchesURL(value, manifest) {
    let url
    try { url = new URL(value) } catch { return false }
    if (url.protocol !== 'https:' || url.username || url.password || url.port) return false
    // Excel's site-wide injection match also covers the service launcher.
    // The launcher can redirect to a localised homepage such as /en-us/.
    if (url.hostname === 'excel.cloud.microsoft' && /^\/(?:[a-z]{2}(?:-[a-z]{2,4})?\/?)?$/i.test(url.pathname)) return false
    // OneDrive and SharePoint document pages can wrap a registered Excel frame.
    // Recognise the document link for idle messages; a live grid still controls
    // readiness, and explicit non-spreadsheet filenames remain excluded.
    if (WorkbookLinks.parse(url.href, true)?.provider === 'excel') return true
    return manifest.content_scripts?.some(script => script.matches?.some(pattern => {
      const match = /^https:\/\/([^/]+)(\/.*)$/.exec(pattern)
      if (!match) return false
      const host = match[1]
      if (host.startsWith('*.') ? url.hostname !== host.slice(2) && !url.hostname.endsWith(host.slice(1)) : url.hostname !== host) return false
      const path = match[2].split('*').map(part => part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('.*')
      return new RegExp(`^${path}$`).test(url.pathname + url.search)
    })) ?? false
  }

  constructor(extension, readContext) {
    this.extension = extension
    this.readContext = readContext
    this.revisions = new Map()
    this.pending = new Map()
    this.applied = new Map()
    this.reloadNotices = new Map()
    this.connectedTabs = new Set()
    this.noticeWrites = Promise.resolve()
  }

  writeNotice(work) {
    const result = this.noticeWrites.then(work)
    this.noticeWrites = result.catch(() => {})
    return result
  }

  watchLifecycle(scope = globalThis) {
    const note = details => this.noteExtensionChange(details).catch(() => {})
    this.extension.runtime.onInstalled.addListener(details => { void note(details) })
    if (typeof this.extension.runtime.onEnabled?.addListener === 'function') {
      // Unlike onInstalled, this also fires when a store build is re-enabled.
      this.extension.runtime.onEnabled.addListener(() => { void note({ reason: 'reconnect' }) })
    } else if (typeof scope.importScripts === 'function' && typeof scope.addEventListener === 'function') {
      // Older Chromium unregisters its worker when disabled. A new activation
      // also catches re-enabling, without mistaking an ordinary worker wake for
      // an extension restart. Firefox's background page does not use this hook.
      scope.addEventListener('activate', event => { event.waitUntil(note({ reason: 'reconnect' })) })
    }
  }

  noteExtensionChange({ reason }) {
    if (!['install', 'update', 'reconnect'].includes(reason)) return Promise.resolve()
    return this.writeNotice(async () => {
      const tabs = await this.extension.tabs.query({})
      const entries = {}
      for (const tab of tabs) {
        if (!Number.isInteger(tab.id) || this.connectedTabs.has(tab.id)) continue
        // Worker activation follows onInstalled; retain its more specific notice.
        if (reason === 'reconnect' && ['install', 'update'].includes(this.reloadNotices.get(tab.id))) continue
        this.reloadNotices.set(tab.id, reason)
        entries[ToolbarAction.reloadKey(tab.id)] = reason
      }
      // Session-only tab IDs survive worker suspension. No workbook URLs,
      // titles or private browsing history are added to persistent storage.
      if (Object.keys(entries).length) await this.extension.storage.session?.set(entries)
    })
  }

  connected(tabId) {
    if (!Number.isInteger(tabId) || this.connectedTabs.has(tabId)) return Promise.resolve()
    this.connectedTabs.add(tabId)
    return this.writeNotice(async () => {
      this.reloadNotices.delete(tabId)
      await this.extension.storage.session?.remove(ToolbarAction.reloadKey(tabId))
    })
  }

  async idleState(tabId) {
    await this.noticeWrites
    const tab = await this.extension.tabs.get(tabId)
    if (!ToolbarAction.matchesURL(tab.url, this.extension.runtime.getManifest())) return 'default'
    if (tab.status === 'loading') return 'loading'
    if (WpsLinks.isEditorURL(tab.url)) {
      try {
        if (await this.extension.tabs.sendMessage(tabId, { type: 'wps:non-grid' }) === true) return 'default'
      } catch { /* The editor may still be starting or awaiting a reload. */ }
    }
    const key = ToolbarAction.reloadKey(tabId)
    let reason = this.reloadNotices.get(tabId)
    if (!reason && !this.connectedTabs.has(tabId)) {
      try { reason = (await this.extension.storage.session?.get(key))?.[key] } catch { /* Use the normal loading message. */ }
    }
    return ['install', 'update', 'reconnect'].includes(reason) ? reason : 'loading'
  }

  async refresh(tabId) {
    if (!Number.isInteger(tabId)) return
    const revision = Symbol()
    this.revisions.set(tabId, revision)
    const context = await this.readContext(tabId)
    if (Number.isInteger(context?.frameId)) void this.connected(tabId).catch(() => {})
    return this.apply(tabId, Number.isInteger(context?.frameId), revision, context)
  }

  idle(tabId) {
    if (!Number.isInteger(tabId)) return Promise.resolve()
    const revision = Symbol()
    this.revisions.set(tabId, revision)
    return this.apply(tabId, false, revision)
  }

  setIcon(details) {
    // Chrome can resolve the promise even if the tab closes while it loads
    // the icon. Read lastError in the callback so the update fails correctly.
    const { action, runtime } = this.extension
    if (!runtime.getManifest().background?.service_worker) return action.setIcon(details)
    return new Promise((resolve, reject) => {
      action.setIcon(details, () => {
        const error = runtime.lastError
        if (error) reject(new Error(error.message))
        else resolve()
      })
    })
  }

  async apply(tabId, ready, revision, context = null) {
    await ExtensionI18n.ready
    const previous = this.pending.get(tabId) ?? Promise.resolve()
    const update = previous.catch(() => {}).then(async () => {
      if (this.revisions.get(tabId) !== revision) return
      const current = this.applied.get(tabId)
      const popup = ready
        ? context?.panel === 'popup' ? ToolbarAction.settingsPopup(tabId, context) : '' : ToolbarAction.popup
      const title = ready ? ToolbarAction.readyTitle : ToolbarAction.idleTitle
      // Service workers resolve relative paths from scripts/, unlike Firefox's
      // generated background page. Use extension URLs in both browsers.
      const path = Object.fromEntries([16, 32, 48, 128].map(size => [size,
        this.extension.runtime.getURL(`images/icon${ready ? '' : '-idle'}${size}.png`),
      ]))
      // Zoho can trigger repeated refreshes while moving the active cell. Setting
      // the same icon again can visibly flash, so write only changed fields.
      await Promise.all([
        current?.popup === popup ? undefined : this.extension.action.setPopup({ tabId, popup }),
        current?.ready === ready ? undefined : this.setIcon({ tabId, path }),
        current?.title === title ? undefined : this.extension.action.setTitle({ tabId, title }),
      ])
      // Record only successful writes, and do not resurrect a closed tab's cache.
      if (this.revisions.has(tabId)) this.applied.set(tabId, { ready, popup, title })
    })
    this.pending.set(tabId, update)
    try { await update }
    finally { if (this.pending.get(tabId) === update) this.pending.delete(tabId) }
  }

  forget(tabId) {
    this.revisions.delete(tabId)
    this.pending.delete(tabId)
    this.applied.delete(tabId)
    this.connectedTabs.delete(tabId)
    void this.writeNotice(async () => {
      this.reloadNotices.delete(tabId)
      await this.extension.storage.session?.remove(ToolbarAction.reloadKey(tabId))
    }).catch(() => {})
  }
}
