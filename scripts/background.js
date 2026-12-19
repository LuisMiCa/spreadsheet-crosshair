if (typeof importScripts === 'function') importScripts('I18n.js', 'Settings.js', 'ToolbarAction.js', 'ZohoLinks.js', 'WpsLinks.js', 'WorkbookLinks.js', 'WorkbookServices.js', 'WorkbookLibrary.js')

const extension = globalThis.browser ?? chrome
let writes = Promise.resolve()

const serialize = (work) => {
  const result = writes.then(work)
  writes = result.catch(() => {})
  return result
}

const readSettings = async () => {
  const items = await extension.storage.local.get(CrosshairSettings.key)
  const state = CrosshairSettings.fromStorage(items)
  if (items[CrosshairSettings.key]?.version !== CrosshairSettings.version) {
    await extension.storage.local.set({ [CrosshairSettings.key]: state })
  }
  return state
}

const getContext = async (tabId, frameId) => {
  if (!Number.isInteger(tabId)) return null
  try {
    const [context, title] = await Promise.all([
      extension.tabs.sendMessage(tabId, { type: 'sheet:context' }, Number.isInteger(frameId) ? { frameId } : undefined),
      extension.tabs.sendMessage(tabId, { type: 'sheet:title' }, { frameId: 0 }).catch(() => null),
    ])
    return context?.bookKey ? { ...context, bookName: title || context.bookName } : null
  } catch { return null }
}

const toolbar = new ToolbarAction(extension, getContext)
const workbooks = new WorkbookLibrary(extension, getContext, serialize)
const refreshToolbar = tabId => toolbar.refresh(tabId).catch(() => {})
extension.runtime.onInstalled.addListener(details => { void toolbar.noteExtensionChange(details).catch(() => {}) })
ExtensionI18n.onChange(() => {
  extension.tabs.query({}).then(tabs => Promise.all(tabs.map(tab => refreshToolbar(tab.id)))).catch(() => {})
})
const rememberWorkbook = tabId => workbooks.visit(tabId).catch(() => {})
extension.tabs.onActivated.addListener(({ tabId }) => { void refreshToolbar(tabId); void rememberWorkbook(tabId) })
extension.tabs.onUpdated.addListener((tabId, change, tab) => {
  // Chromium also reports loading for in-page Zoho cell-address updates,
  // including updates that leave the URL unchanged. Check the live grid first.
  const zohoURLChange = change.url && ZohoLinks.isEditorURL(change.url)
  const zohoLoading = change.status === 'loading' && ZohoLinks.isEditorURL(change.url ?? tab?.url)
  if (change.status === 'loading' && !zohoLoading) void toolbar.idle(tabId).catch(() => {})
  else if (change.url && WorkbookLinks.cryptpad(change.url)) {
    // CryptPad can replace a key-bearing URL with a hidden hash without a
    // navigation. Refresh the sandbox's opaque document identity as well.
    extension.tabs.sendMessage(tabId, { type: 'cryptpad:document-changed' }).catch(() => {})
    void refreshToolbar(tabId)
    if (tab?.active) void rememberWorkbook(tabId)
  } else if (zohoURLChange || zohoLoading) {
    extension.tabs.sendMessage(tabId, { type: 'zoho:document-changed' }).catch(() => {})
    void refreshToolbar(tabId)
    if (tab?.active) void rememberWorkbook(tabId)
  } else if (change.url && WpsLinks.isEditorURL(change.url)) {
    extension.tabs.sendMessage(tabId, { type: 'wps:document-changed' }).catch(() => {})
    void refreshToolbar(tabId)
    if (tab?.active) void rememberWorkbook(tabId)
  } else if (change.status === 'complete') { void refreshToolbar(tabId); if (tab?.active) void rememberWorkbook(tabId) }
  else if (change.title && tab?.active) void rememberWorkbook(tabId)
})
extension.tabs.onRemoved.addListener(tabId => {
  toolbar.forget(tabId)
  extension.storage.session?.remove(`crosshairPopupView:${tabId}`).catch(() => {})
})
extension.tabs.query({}).then(tabs => Promise.all(tabs.map(tab => refreshToolbar(tab.id)))).catch(() => {})

const save = async (work) => {
  const state = await readSettings()
  work(state)
  await extension.storage.local.set({ [CrosshairSettings.key]: state })
  return { state }
}

extension.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message?.type?.startsWith('shortcuts:')) {
    if (!sender.url?.startsWith(extension.runtime.getURL('pages/'))) return
    const operation = (async () => {
      await ExtensionI18n.ready
      if (message.type === 'shortcuts:get') return { commands: await extension.commands.getAll() }
      if (message.type !== 'shortcuts:open') throw new Error(ExtensionI18n.t('shortcuts_error'))
      if (typeof extension.commands.openShortcutSettings === 'function') await extension.commands.openShortcutSettings()
      else if (typeof extension.runtime.getBrowserInfo === 'function') throw new Error(ExtensionI18n.t('shortcuts_firefox_manual'))
      else await extension.tabs.create({ url: 'chrome://extensions/shortcuts' })
      return {}
    })()
    operation.then(result => sendResponse({ ok: true, ...result }),
      error => sendResponse({ ok: false, error: error.message }))
    return true
  }
  if (message?.type === 'cryptpad:document') {
    if (!Number.isInteger(sender.tab?.id) || !WorkbookLinks.cryptpadHost(sender.url, true)) return
    WorkbookLinks.cryptpadKey(sender.tab.url).then(bookKey => sendResponse(bookKey
      ? { bookKey, bookName: WorkbookLinks.name(sender.tab.title, { provider: 'cryptpad' }) } : null),
      () => sendResponse(null))
    return true
  }
  if (message?.type === 'onlyoffice:document') {
    if (!Number.isInteger(sender.tab?.id) || !WorkbookLinks.onlyofficeHost(sender.url, true)) return
    const link = WorkbookLinks.parse(sender.tab.url, true)
    sendResponse(link?.provider === 'onlyoffice'
      ? { bookKey: link.key, bookName: WorkbookLinks.name(sender.tab.title, link) } : null)
    return
  }
  if (message?.type?.startsWith('workbooks:')) {
    if (!sender.url?.startsWith(extension.runtime.getURL('pages/'))) return
    const action = message.type.slice('workbooks:'.length)
    const operation = sender.incognito && !['list', 'open', 'service'].includes(action)
      ? Promise.reject(new Error(ExtensionI18n.t('private_error')))
      : action === 'list' ? workbooks.list(message.tabId)
      : action === 'open' ? workbooks.open(message.key, message.tabId)
      : action === 'service' ? workbooks.openService(message.provider, message.tabId, message.active)
      : ['remember', 'remove', 'clear'].includes(action) ? workbooks.change(action, action === 'remember' ? message.enabled : message.key, message.tabId)
      : Promise.reject(new Error(ExtensionI18n.t('workbook_action_unknown')))
    operation.then(result => sendResponse({ ok: true, ...(result ?? {}) }),
      error => sendResponse({ ok: false, error: error.message }))
    return true
  }
  if (message?.type === 'sheet:availability') {
    if (Number.isInteger(sender.tab?.id)) {
      void toolbar.connected(sender.tab.id).catch(() => {})
      void refreshToolbar(sender.tab.id)
      void rememberWorkbook(sender.tab.id)
    }
    sendResponse({ ok: true })
    return
  }
  if (message?.type === 'panel:open') {
    togglePanel({ id: message.tabId }).then(async opened => {
      if (opened) void refreshToolbar(message.tabId)
      let idleState = 'default'
      if (!opened) {
        try { idleState = await toolbar.idleState(message.tabId) } catch { /* The tab may have closed. */ }
      }
      sendResponse({ ok: true, opened, idleState })
    },
      () => sendResponse({ ok: true, opened: false }))
    return true
  }
  if (message?.type === 'frame:identify') {
    sendResponse({ ok: true, tabId: sender.tab?.id, frameId: sender.frameId })
    return
  }
  if (!message || !['settings:get', 'settings:update', 'settings:scope', 'settings:visibility', 'settings:reset', 'context:get', 'preview:hover'].includes(message.type)) return
  const operation = message.type === 'preview:hover'
    ? extension.tabs.sendMessage(message.tabId, { type: 'hover:preview', context: message.context, active: message.active }, { frameId: message.frameId }).then(() => ({}))
    : message.type === 'context:get'
    ? getContext(message.tabId, message.frameId).then(context => ({ context }))
    : serialize(async () => {
        await ExtensionI18n.ready
        if (message.type === 'settings:get') return { state: await readSettings() }
        if (message.type === 'settings:reset') {
          const state = CrosshairSettings.defaults()
          await extension.storage.local.set({ [CrosshairSettings.key]: state })
          return { state }
        }
        return save(state => {
          if (message.type === 'settings:scope') {
            CrosshairSettings.activate(state, message.scope, message.context)
          } else {
            if (message.scope !== CrosshairSettings.resolve(state, message.context).scope) {
              throw new Error(ExtensionI18n.t('scope_edit_blocked'))
            }
            if (message.type === 'settings:visibility') CrosshairSettings.visibility(state, message.scope, message.context, message.hidden)
            else CrosshairSettings.update(state, message.scope, message.context, message.mode, message.patch)
          }
        })
      })
  operation.then(result => sendResponse({ ok: true, ...result }),
    error => sendResponse({ ok: false, error: error.message }))
  return true
})

async function togglePanel(tab) {
  const context = await getContext(tab.id)
  if (!Number.isInteger(context?.frameId)) return false
  if (context.panel === 'popup') {
    const [active] = await extension.tabs.query({ active: true, lastFocusedWindow: true })
    if (active?.id !== tab.id) return false
    await extension.action.setPopup({ tabId: tab.id, popup: ToolbarAction.settingsPopup(tab.id, context) })
    await extension.action.openPopup()
    return true
  }
  const response = await extension.tabs.sendMessage(tab.id, { type: 'panel:toggle' }, { frameId: context.frameId })
  return response?.ok === true
}
extension.action.onClicked.addListener(async tab => {
  try { if (await togglePanel(tab)) return } catch { /* The workbook may have navigated away. */ }
  await toolbar.idle(tab.id).catch(() => {})
  const [active] = await extension.tabs.query({ active: true, lastFocusedWindow: true })
  if (active?.id !== tab.id) return
  // Recover a stale ready state with visible feedback on this same click.
  await extension.action.openPopup().catch(() => extension.tabs.create({ url: extension.runtime.getURL(ToolbarAction.popup) }))
})

extension.commands.onCommand.addListener(async (command) => {
  if (!CrosshairSettings.shortcutCommands.includes(command)) return
  const [tab] = await extension.tabs.query({ active: true, lastFocusedWindow: true })
  const context = await getContext(tab?.id)
  if (!context) return
  try {
    await serialize(() => save(state => CrosshairSettings.shortcut(state, context, command)))
    if (Number.isInteger(context.frameId)) {
      await extension.tabs.sendMessage(tab.id, { type: 'guides:shortcut', context }, { frameId: context.frameId }).catch(() => {})
    }
  } catch (error) { console.error('Could not update guide settings:', error) }
})

serialize(readSettings).catch(error => console.error('Could not load guide settings:', error))
