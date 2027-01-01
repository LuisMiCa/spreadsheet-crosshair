// Exercise the real background listeners, including asynchronous navigation races.
;(async () => {
  await ExtensionI18n.ready
  let assertions = 0
  const assert = (condition, message) => { if (!condition) throw new Error(message); assertions++ }
  const tick = () => new Promise(resolve => setTimeout(resolve, 10))
  const until = async predicate => {
    for (let attempt = 0; attempt < 300; attempt++) { if (predicate()) return; await tick() }
    throw new Error('Timed out waiting for toolbar state')
  }
  const event = () => ({ listeners: [], addListener(listener) { this.listeners.push(listener) },
    emit(...args) { return Promise.all(this.listeners.map(listener => listener(...args))) } })
  const manifest = await (await fetch('../manifest.json')).json()
  const workbook = { bookKey: 'book-a', bookName: 'Book A', tabKey: 'sheet-1', tabName: 'Alpha', frameId: 7 }
  const harness = {
    tabs: new Map([[1, null], [2, workbook]]), active: 1, states: new Map(), storage: {},
    contexts: [], actions: [], holdContext: false, holdActions: false, popupOpens: 0, metadataRefreshes: [],
    rejectPopup: false, createdTabs: [], panelFrames: [], actionCalls: 0, zohoRefreshes: [], wpsRefreshes: [],
    toolbarWrites: [], settingsWrites: 0, session: {},
    shortcutReads: 0, shortcutOpens: 0, tabDetails: new Map(),
    guideShortcutFrames: [], privateWindows: [],
  }
  const setAction = (field, details, value) => {
    harness.actionCalls++
    harness.toolbarWrites.push({ tabId: details.tabId, field })
    const apply = () => harness.states.set(details.tabId, { ...harness.states.get(details.tabId), [field]: value })
    if (!harness.holdActions) { apply(); return Promise.resolve() }
    return new Promise(resolve => harness.actions.push(() => { apply(); resolve() }))
  }
  const api = window.browser = {
    action: {
      onClicked: event(),
      setPopup: details => setAction('popup', details, details.popup),
      setTitle: details => setAction('title', details, details.title),
      async setIcon(details, callback) {
        // Load the real assets using a background script inside scripts/.
        // A relative images/ path must fail here, just as in a service worker.
        const base = new URL('../scripts/background.js', location.href)
        await Promise.all(Object.values(details.path).map(path => new Promise((resolve, reject) => {
          const image = new Image()
          image.onload = resolve
          image.onerror = () => reject(new Error(`Could not load toolbar icon: ${image.src}`))
          image.src = new URL(path, base).href
        })))
        await setAction('icon', details, details.path)
        callback?.()
      },
      async openPopup() { harness.popupOpens++; if (harness.rejectPopup) throw new Error('Popup unavailable') },
    },
    windows: {
      onCreated: event(), onRemoved: event(),
      async getAll() {
        return [{ id: 1, incognito: false }, ...harness.privateWindows.map(id => ({ id, incognito: true }))]
      },
    },
    tabs: {
      onActivated: event(), onUpdated: event(), onRemoved: event(),
      async query(options) { return options.active ? [{ id: harness.active, ...harness.tabDetails.get(harness.active) }] : [...harness.tabs.keys()].map(id => ({ id, ...harness.tabDetails.get(id) })) },
      async get(id) {
        if (!harness.tabs.has(id)) throw new Error('Tab closed')
        return { id, url: 'https://example.org/', windowId: 1, incognito: false, ...harness.tabDetails.get(id) }
      },
      async create(details) { harness.createdTabs.push(details) },
      async sendMessage(tabId, message, options) {
        if (message.type === 'private:changed') {
          if (!harness.tabDetails.get(tabId)?.incognito || Object.keys(message).length !== 1) throw new Error('Invalid private notification')
          return { ok: true }
        }
        if (message.type === 'guides:shortcut') { harness.guideShortcutFrames.push({ tabId, ...options }); return { ok: true } }
        if (message.type === 'cryptpad:document-changed') { harness.metadataRefreshes.push(tabId); return { ok: true } }
        if (message.type === 'zoho:document-changed') { harness.zohoRefreshes.push(tabId); return { ok: true } }
        if (message.type === 'wps:non-grid') return harness.wpsNonGrid === true
        if (message.type === 'wps:document-changed') { harness.wpsRefreshes.push(tabId); return { ok: true } }
        const context = structuredClone(harness.tabs.get(tabId))
        if (message.type === 'sheet:title') return context?.bookName
        if (message.type === 'sheet:context') {
          if (harness.holdContext) return new Promise(resolve => harness.contexts.push(() => resolve(context)))
          return context
        }
        if (message.type === 'panel:toggle') {
          if (!context || options?.frameId !== context.frameId) throw new Error('Wrong workbook frame')
          harness.panelFrames.push({ tabId, frameId: options.frameId })
          return { ok: true }
        }
        throw new Error('Unexpected content message')
      },
    },
    runtime: { onMessage: event(), onInstalled: event(), onEnabled: event(), getManifest: () => manifest,
      getURL: path => new URL(`../${path}`, location.href).href },
    storage: { session: {
      async get(key) { return { [key]: structuredClone(harness.session[key]) } },
      async set(items) { Object.assign(harness.session, structuredClone(items)) },
      async remove(key) { delete harness.session[key] },
    }, local: {
      async get() { return structuredClone(harness.storage) },
      async set(items) { if (items[CrosshairSettings.key]) harness.settingsWrites++; Object.assign(harness.storage, structuredClone(items)) },
      async clear() { harness.storage = {} },
    } },
    commands: { onCommand: event(), async getAll() {
      harness.shortcutReads++
      return ['_execute_action', ...CrosshairSettings.shortcutCommands].map(name => ({ name, shortcut: '' }))
    } },
  }
  const request = (message, sender = {}) => new Promise(resolve => {
    for (const listener of api.runtime.onMessage.listeners) listener(message, sender, resolve)
  })
  const check = async (tabId, ready, label) => {
    await until(() => {
      const state = harness.states.get(tabId)
      return state?.popup === (ready ? '' : 'pages/start.html') &&
        state?.title === (ready ? ToolbarAction.readyTitle : ToolbarAction.idleTitle) &&
        [16, 32, 48, 128].every(size => state?.icon?.[size] === api.runtime.getURL(`images/icon${ready ? '' : '-idle'}${size}.png`))
    })
    const state = harness.states.get(tabId)
    assert(state?.popup === (ready ? '' : 'pages/start.html'), `${label}: correct click behaviour`)
    assert(state?.title === (ready ? ToolbarAction.readyTitle : ToolbarAction.idleTitle), `${label}: meaningful tooltip`)
    for (const size of [16, 32, 48, 128]) {
      assert(state?.icon[size] === api.runtime.getURL(`images/icon${ready ? '' : '-idle'}${size}.png`), `${label}: ${size}px icon`)
    }
  }
  try {
    await new Promise((resolve, reject) => {
      const script = document.createElement('script')
      script.src = '../scripts/background.js'
      script.onload = resolve
      script.onerror = reject
      document.head.appendChild(script)
    })
    await until(() => harness.states.get(2)?.popup === '' && harness.states.get(1)?.popup === 'pages/start.html')
    await check(1, false, 'Ordinary page at startup')
    await check(2, true, 'Ready workbook at startup')
    await tick()
    const saved = JSON.stringify(harness.storage)

    const docspaceMetadata = await request({ type: 'onlyoffice:document' }, {
      url: 'https://docs-example.onlyoffice.com/9.4.0/web-apps/apps/spreadsheeteditor/main/index.html',
      tab: { id: 20, url: 'https://docspace-example.onlyoffice.com/doceditor?fileId=1234&share=shared-access&token=temporary',
        title: 'Budget.xlsx — ONLYOFFICE DocSpace' },
    })
    assert(docspaceMetadata.bookKey === 'onlyoffice:https://docspace-example.onlyoffice.com:file:1234' &&
      docspaceMetadata.bookName === 'Budget.xlsx', 'An ONLYOFFICE child frame receives its stable top-level DocSpace identity')
    assert(!JSON.stringify(docspaceMetadata).includes('shared-access'), 'ONLYOFFICE sharing keys are not passed to the geometry frame')
    let leakedMetadata = false
    for (const listener of api.runtime.onMessage.listeners) listener({ type: 'onlyoffice:document' }, {
      url: 'https://unrelated.example/web-apps/apps/spreadsheeteditor/main/index.html',
      tab: { id: 20, url: 'https://docspace-example.onlyoffice.com/doceditor?fileId=1234' },
    }, () => { leakedMetadata = true })
    assert(!leakedMetadata, 'Unrelated frames cannot request DocSpace document metadata')
    const cryptpadUrl = 'https://cryptpad.fr/sheet/#/3/sheet/edit/0123456789abcdef0123456789abcdef/'
    const cryptpadMetadata = await request({ type: 'cryptpad:document' }, {
      url: 'https://sandbox.cryptpad.info/common/onlyoffice/dist/v9/web-apps/apps/spreadsheeteditor/main/index.html',
      tab: { id: 3, url: cryptpadUrl, title: 'Budget — CryptPad' },
    })
    assert(cryptpadMetadata.bookKey === 'cryptpad:https://cryptpad.fr:channel:0123456789abcdef0123456789abcdef' &&
      cryptpadMetadata.bookName === 'Budget', 'A sandboxed CryptPad editor receives its top-level document metadata')
    const cryptpadContext = { ...workbook, ...cryptpadMetadata, provider: 'cryptpad', panel: 'popup', frameId: 12 }
    harness.tabs.set(3, cryptpadContext)
    await toolbar.refresh(3)
    assert(harness.states.get(3).popup === 'pages/panel.html#tabId=3&frameId=12&popup=1' &&
      harness.states.get(3).icon[32] === api.runtime.getURL('images/icon32.png'),
      'A ready CryptPad workbook has a coloured icon and a frame-bound native settings popup')
    const framesBeforeCryptpad = harness.panelFrames.length, popupsBeforeCryptpad = harness.popupOpens
    harness.active = 3
    assert((await request({ type: 'panel:open', tabId: 3 })).opened && harness.popupOpens === popupsBeforeCryptpad + 1 &&
      harness.panelFrames.length === framesBeforeCryptpad, 'CryptPad opens settings without injecting a CSP-blocked extension iframe')
    harness.active = 1
    assert(!(await request({ type: 'panel:open', tabId: 3 })).opened, 'A delayed CryptPad click does not open settings over a different active tab')
    await api.tabs.onUpdated.emit(3, { url: cryptpadUrl })
    assert(harness.metadataRefreshes.at(-1) === 3, 'CryptPad hidden-hash URL replacements refresh the sandbox metadata')
    harness.tabs.delete(3)
    const popupsBeforeReadyClick = harness.popupOpens

    harness.active = 2
    await api.action.onClicked.emit({ id: 2 })
    assert(harness.panelFrames.length === 1 && harness.panelFrames[0].frameId === 7,
      'A ready click opens the panel directly in its workbook frame')
    assert(harness.popupOpens === popupsBeforeReadyClick, 'A ready click does not open the helper popup')
    await toolbar.idle(2)
    assert(harness.states.get(2).popup === 'pages/start.html', 'A helper can be open before readiness is detected')
    assert((await request({ type: 'panel:open', tabId: 2 })).opened === true,
      'A popup opened just before readiness can finish the original settings click')
    await until(() => harness.states.get(2)?.popup === '')
    await check(2, true, 'Finishing the popup click restores the ready icon and direct action')
    assert((await request({ type: 'panel:open', tabId: 1 })).opened === false,
      'Ordinary pages keep the explanatory popup')

    await request({ type: 'sheet:availability' }, { tab: { id: 2 }, frameId: 0 })
    await tick()
    await check(2, true, 'An outer frame cannot hide a ready workbook')
    harness.tabs.set(2, null)
    await api.tabs.onUpdated.emit(2, { status: 'loading' })
    await until(() => harness.states.get(2)?.popup === 'pages/start.html')
    await check(2, false, 'Navigation leaves the workbook')
    await api.tabs.onUpdated.emit(2, { status: 'complete' })
    await tick()
    await check(2, false, 'Ordinary page finishes loading')

    harness.tabs.set(2, workbook)
    await request({ type: 'sheet:availability' }, { tab: { id: 2 }, frameId: 7 })
    await until(() => harness.states.get(2)?.popup === '')
    await check(2, true, 'Workbook becomes ready after page loading')
    harness.tabs.set(1, { ...workbook, frameId: 0 })
    await api.tabs.onActivated.emit({ tabId: 1 })
    await until(() => harness.states.get(1)?.popup === '')
    await check(1, true, 'Switching to a ready top-level workbook')
    harness.tabs.set(1, null)
    await api.tabs.onActivated.emit({ tabId: 1 })
    await until(() => harness.states.get(1)?.popup === 'pages/start.html')

    harness.holdContext = true
    const stale = toolbar.refresh(2)
    await until(() => harness.contexts.length === 1)
    await toolbar.idle(2)
    harness.holdContext = false
    harness.contexts.shift()()
    await stale
    await check(2, false, 'A delayed old workbook cannot restore a stale ready icon')

    harness.holdActions = true
    const writing = toolbar.refresh(2)
    await until(() => harness.actions.length === 3)
    harness.tabs.set(2, null)
    const navigating = toolbar.refresh(2)
    harness.holdActions = false
    harness.actions.splice(0).forEach(finish => finish())
    await Promise.all([writing, navigating])
    await check(2, false, 'Navigation wins over icon updates already in progress')

    const opens = harness.popupOpens
    await api.action.onClicked.emit({ id: 2 })
    assert(harness.popupOpens === opens + 1, 'A stale ready click shows the message on that same click')
    harness.rejectPopup = true
    await api.action.onClicked.emit({ id: 2 })
    await tick()
    assert(harness.createdTabs[0]?.url === api.runtime.getURL('pages/start.html'),
      'A browser that rejects opening the popup still shows the help page')
    harness.rejectPopup = false
    harness.active = 1
    const before = harness.popupOpens
    await api.action.onClicked.emit({ id: 2 })
    assert(harness.popupOpens === before, 'A delayed click does not open help over a different active tab')

    harness.tabs.set(2, workbook)
    harness.holdContext = true
    const closing = toolbar.refresh(2)
    await until(() => harness.contexts.length === 1)
    harness.session['crosshairPopupView:2'] = { guide: 'selected', scrollTop: 200 }
    harness.session['crosshairPopupView:3'] = { guide: 'hovered', scrollTop: 100 }
    await api.tabs.onRemoved.emit(2)
    assert(!harness.session['crosshairPopupView:2'] && harness.session['crosshairPopupView:3'].scrollTop === 100,
      'Closing a browser tab clears only that tab\'s temporary popup view')
    const calls = harness.actionCalls
    harness.holdContext = false
    harness.contexts.shift()()
    await closing
    assert(harness.actionCalls === calls, 'A closed tab is not revived by a delayed response')
    assert(JSON.stringify(harness.storage) === saved, 'Toolbar navigation does not change settings or save browsing data')

    const scoped = CrosshairSettings.defaults()
    CrosshairSettings.override(scoped, 'book', workbook, true)
    CrosshairSettings.override(scoped, 'tab', workbook, true)
    harness.storage[CrosshairSettings.key] = scoped
    const scopedBefore = JSON.stringify(scoped)
    const lockedUpdate = await request({ type: 'settings:update', scope: 'global', context: workbook,
      mode: 'selected', patch: { color: '#123456' } })
    assert(lockedUpdate.ok === false && JSON.stringify(harness.storage[CrosshairSettings.key]) === scopedBefore,
      'The background rejects edits to a scope that is no longer active')
    const activeUpdate = await request({ type: 'settings:update', scope: 'tab', context: workbook,
      mode: 'selected', patch: { color: '#123456' } })
    assert(activeUpdate.ok && activeUpdate.state.tabs[CrosshairSettings.target('tab', workbook)].options.selected.color === '#123456',
      'The active scope still accepts guide edits')
    const beforeScope = harness.settingsWrites
    const chooseBook = await request({ type: 'settings:scope', scope: 'book', context: workbook })
    assert(chooseBook.ok && harness.settingsWrites === beforeScope + 1 &&
      CrosshairSettings.resolve(chooseBook.state, workbook).scope === 'book' &&
      chooseBook.state.tabs[CrosshairSettings.target('tab', workbook)].options.selected.color === '#123456',
      'Choosing Workbook atomically disables the worksheet override and preserves its custom settings')
    const bookUpdate = await request({ type: 'settings:update', scope: 'book', context: workbook,
      mode: 'selected', patch: { opacity: 0.25 } })
    assert(bookUpdate.ok && bookUpdate.state.books[workbook.bookKey].options.selected.opacity === 0.25,
      'Activating Workbook makes its guide controls editable')
    const chooseGlobal = await request({ type: 'settings:scope', scope: 'global', context: workbook })
    assert(chooseGlobal.ok && CrosshairSettings.resolve(chooseGlobal.state, workbook).scope === 'global' &&
      chooseGlobal.state.books[workbook.bookKey].options.selected.opacity === 0.25,
      'Choosing Global preserves the inactive workbook preset')
    const chooseTab = await request({ type: 'settings:scope', scope: 'tab', context: workbook })
    assert(chooseTab.ok && CrosshairSettings.resolve(chooseTab.state, workbook).scope === 'tab' &&
      chooseTab.state.tabs[CrosshairSettings.target('tab', workbook)].options.selected.color === '#123456',
      'Reactivating Worksheet restores its previous custom settings')
    const beforeInvalid = JSON.stringify(harness.storage)
    const invalidScope = await request({ type: 'settings:scope', scope: 'tab', context: { bookKey: workbook.bookKey } })
    assert(invalidScope.ok === false && JSON.stringify(harness.storage) === beforeInvalid,
      'A scope activation without a worksheet cannot partially alter settings')
    // Chrome omits incognito from the manifest and native popups may lack
    // sender.tab. Resolve the real owner, not a preference in the message.
    const privateOwner = { tabId: 2, frameId: workbook.frameId, context: workbook }
    const beforePrivate = JSON.stringify(harness.storage)
    const previousActive = harness.active
    harness.active = 2
    harness.tabDetails.set(2, { incognito: true, windowId: 20 })
    harness.privateWindows = [20]
    const temporary = (type, options = {}) => request({ ...privateOwner, type: 'settings:' + type, ...options })
    const privateRead = await temporary('get')
    assert(privateRead.privateEditor && !Object.keys(privateRead.state.books).length &&
      !Object.keys(privateRead.state.tabs).length,
      'Private access starts with ordinary Global and no regular overrides')
    const popupSheet = { ...workbook, panel: 'popup' }
    const popupId = async context => (await temporary('get', { context })).popupIdentity
    const firstIdentity = await popupId(popupSheet)
    assert(firstIdentity && firstIdentity === await popupId(popupSheet) &&
      firstIdentity !== await popupId({ ...popupSheet, tabKey: 'other-sheet' }),
      'Private popup keys are stable before editing and specific to the worksheet')
    const privatePatch = (scope, areaStrength) => temporary('update', { scope, mode: 'selected', patch: { areaStrength } })
    assert((await privatePatch('global', 0.42)).ok, 'Private Global is editable')
    assert((await temporary('scope', { scope: 'book' })).ok && (await privatePatch('book', 0.26)).ok,
      'Private Workbook can be activated and edited')
    await temporary('scope', { scope: 'tab' })
    await privatePatch('tab', 0.73)
    const privateOptions = async (context = workbook) => {
      const result = await temporary('get', { context })
      assert(result.ok, 'A private editor can reopen its session settings')
      return CrosshairSettings.resolve(result.state, context).options
    }
    const sibling = { ...workbook, tabKey: 'sibling-sheet' }
    const unrelated = { ...workbook, bookKey: 'another-workbook' }
    assert((await privateOptions()).selected.areaStrength === 0.73 &&
      (await privateOptions(sibling)).selected.areaStrength === 0.26 &&
      (await privateOptions(unrelated)).selected.areaStrength === 0.42,
      'Worksheet, Workbook and Global are independent across private editors')
    const memory = JSON.stringify(harness.session[CrosshairSettings.privateKey])
    assert(!memory.includes(workbook.bookKey) && !memory.includes(workbook.tabKey) &&
      !memory.includes(workbook.bookName) && !memory.includes(workbook.tabName),
      'Session records contain no plaintext workbook or worksheet identifiers')
    await api.commands.onCommand.emit('showHideGuides')
    assert((await privateOptions()).guidesHidden && !(await privateOptions(sibling)).guidesHidden,
      'The private shortcut changes just the applied worksheet scope')
    await temporary('visibility', { scope: 'tab', hidden: false })
    const disabled = await temporary('scope', { scope: 'book' })
    assert(CrosshairSettings.resolve(disabled.state, workbook).scope === 'book',
      'A private worksheet can inherit its workbook again')
    await temporary('scope', { scope: 'tab' })
    assert((await privateOptions()).selected.areaStrength === 0.73, 'Reactivation restores the temporary preset')
    const inactivePrivate = await privatePatch('global', 0.1)
    assert(!inactivePrivate.ok, 'Inactive scope edits fail in private windows')
    harness.privateWindows.push(21)
    await api.windows.onCreated.emit({ id: 21, incognito: true })
    harness.privateWindows = [21]
    harness.tabDetails.set(2, { incognito: true, windowId: 21 })
    await api.windows.onRemoved.emit(20)
    assert((await privateOptions()).selected.areaStrength === 0.73, 'A second private window keeps the same presets')
    harness.privateWindows = []
    await api.windows.onRemoved.emit(21)
    assert(!harness.session[CrosshairSettings.privateKey], 'The final private window clears just the in-memory guide entry')
    harness.privateWindows = [22]
    harness.tabDetails.set(2, { incognito: true, windowId: 22 })
    assert((await privateOptions()).selected.areaStrength === harness.storage[CrosshairSettings.key].global.selected.areaStrength,
      'A later private session starts without old overrides')
    await privatePatch('global', 0.63)
    harness.privateWindows = [23]
    harness.tabDetails.set(2, { incognito: true, windowId: 23 })
    assert((await privateOptions()).selected.areaStrength !== 0.63, 'Non-overlapping windows discard stale data before a late close event')
    assert(firstIdentity !== await popupId(popupSheet), 'The next private session has a new popup identity')
    await temporary('reset')
    assert(!Object.keys((await temporary('get')).state.books).length, 'Private reset stays separate')
    harness.privateWindows = []
    await api.windows.onRemoved.emit(23)
    harness.tabDetails.delete(2)
    const stalePrivate = await request({ ...privateOwner, type: 'settings:reset' }, { tab: { incognito: true } })
    const closedOwner = await request({ ...privateOwner, tabId: 9999, type: 'settings:reset' })
    assert(!stalePrivate.ok && !closedOwner.ok && JSON.stringify(harness.storage) === beforePrivate,
      'Ordinary preferences survive all private edits, closed owners and stale senders')
    harness.active = previousActive
    const shortcutTab = harness.active
    harness.active = 2
    await request({ type: 'settings:update', scope: 'tab', context: workbook, mode: 'selected', patch: { mode: 'row' } })
    const selectedBeforeShortcuts = CrosshairSettings.resolve(harness.storage[CrosshairSettings.key], workbook).options.selected
    const shortcutColour = selectedBeforeShortcuts.color
    const globalBeforeShortcuts = JSON.stringify(harness.storage[CrosshairSettings.key].global)
    const shortcutOptions = () => CrosshairSettings.resolve(harness.storage[CrosshairSettings.key], workbook).options
    await api.commands.onCommand.emit('cycleSelected')
    assert(shortcutOptions().selected.mode === 'column' && shortcutOptions().selected.color === shortcutColour,
      'The real command listener cycles Selected in the active worksheet scope without changing its appearance')
    await api.commands.onCommand.emit('cycleHovered')
    assert(shortcutOptions().hovered.mode === 'none' && shortcutOptions().selected.mode === 'column',
      'The real command listener cycles Hovered independently')
    await api.commands.onCommand.emit('showHideGuides')
    assert(shortcutOptions().guidesHidden && shortcutOptions().selected.mode === 'column' && shortcutOptions().hovered.mode === 'none',
      'Show/hide keeps the original mixed guide combination')
    await api.commands.onCommand.emit('showHideGuides')
    assert(!shortcutOptions().guidesHidden && shortcutOptions().hovered.mode === 'none', 'Showing guides does not enable a disabled Hovered guide')
    await api.commands.onCommand.emit('showHideSelected')
    assert(shortcutOptions().selected.mode === 'none' && shortcutOptions().selected.lastMode === 'column' && shortcutOptions().hovered.mode === 'none',
      'The Selected show/hide shortcut hides just Selected and remembers its direction')
    await api.commands.onCommand.emit('showHideSelected')
    assert(shortcutOptions().selected.mode === 'column' && shortcutOptions().selected.color === shortcutColour,
      'The Selected show/hide shortcut restores its previous mode and appearance')
    await api.commands.onCommand.emit('showHideHovered')
    assert(shortcutOptions().hovered.mode === 'crosshair' && shortcutOptions().selected.mode === 'column',
      'The Hovered show/hide shortcut restores its saved direction independently')
    await api.commands.onCommand.emit('showHideHovered')
    assert(shortcutOptions().hovered.mode === 'none' && shortcutOptions().selected.mode === 'column',
      'The Hovered show/hide shortcut leaves Selected unchanged')
    assert(JSON.stringify(harness.storage[CrosshairSettings.key].global) === globalBeforeShortcuts,
      'Guide shortcuts do not write to a different settings scope')
    assert(harness.guideShortcutFrames.length === 8 && harness.guideShortcutFrames.every(target => target.tabId === 2 && target.frameId === 7),
      'New guide shortcuts refresh hover only in the owning workbook frame')
    const lockedVisibility = await request({ type: 'settings:visibility', scope: 'global', context: workbook, hidden: true })
    assert(!lockedVisibility.ok, 'The master visibility control cannot edit an inactive scope')
    const shortcutSender = { url: api.runtime.getURL('pages/panel.html') }
    const shortcutList = await request({ type: 'shortcuts:get' }, shortcutSender)
    assert(shortcutList.ok && shortcutList.commands.length === 6, 'The background supplies all six keyboard assignments to settings')
    const readsBeforeUntrusted = harness.shortcutReads
    for (const listener of api.runtime.onMessage.listeners) listener({ type: 'shortcuts:get' }, { url: 'https://example.com/' }, () => {})
    await tick()
    assert(harness.shortcutReads === readsBeforeUntrusted, 'Web pages cannot read or open shortcut management through the settings messages')
    const shortcutTabsBefore = harness.createdTabs.length
    const chromeShortcuts = await request({ type: 'shortcuts:open' }, shortcutSender)
    assert(chromeShortcuts.ok && harness.createdTabs.at(-1).url === 'chrome://extensions/shortcuts',
      'Chrome opens its native shortcut management page')
    api.commands.openShortcutSettings = async () => { harness.shortcutOpens++ }
    const firefoxShortcuts = await request({ type: 'shortcuts:open' }, shortcutSender)
    assert(firefoxShortcuts.ok && harness.shortcutOpens === 1 && harness.createdTabs.length === shortcutTabsBefore + 1,
      'Firefox opens and highlights its native shortcut settings through the supported API')
    delete api.commands.openShortcutSettings
    api.runtime.getBrowserInfo = async () => ({ name: 'Firefox' })
    const oldFirefoxShortcuts = await request({ type: 'shortcuts:open' }, shortcutSender)
    assert(!oldFirefoxShortcuts.ok && oldFirefoxShortcuts.error.includes('about:addons') &&
      harness.createdTabs.length === shortcutTabsBefore + 1, 'Older Firefox provides instructions instead of opening a Chrome-only page')
    delete api.runtime.getBrowserInfo
    harness.createdTabs.splice(shortcutTabsBefore)
    harness.active = 1
    const writesBeforeUnsupported = harness.settingsWrites
    await api.commands.onCommand.emit('showHideGuides')
    assert(harness.settingsWrites === writesBeforeUnsupported, 'Guide shortcuts do nothing outside a supported spreadsheet')
    harness.active = shortcutTab
    for (const remember of [true, false]) {
      const recents = { remember, recent: remember ? [{
        key: 'sheets:remembered-book', provider: 'sheets', name: 'Remembered workbook',
        url: 'https://docs.google.com/spreadsheets/d/remembered-book/edit', visitedAt: 123,
      }] : [] }
      harness.storage.crosshairWorkbooks = structuredClone(recents)
      harness.storage.unrelatedPreference = { keep: true }
      const reset = await request({ type: 'settings:reset' })
      assert(reset.ok && JSON.stringify(reset.state) === JSON.stringify(CrosshairSettings.defaults()),
        'Reset restores guide defaults and removes all custom scopes')
      assert(JSON.stringify(harness.storage.crosshairWorkbooks) === JSON.stringify(recents) &&
        harness.storage.unrelatedPreference.keep === true,
        `Reset preserves recent spreadsheets and the Remember preference when remembering is ${remember ? 'on' : 'off'}`)
    }

    // Native popups can start with a tiny viewport while their content is
    // measured. The helper must request its own width rather than inherit it.
    const markup = await (await fetch('../pages/start.html')).text()
    for (let opening = 0; opening < 2; opening++) {
      const frame = document.createElement('iframe')
      frame.style.cssText = 'width:1px;height:600px;border:0;display:block'
      const base = new URL('../pages/', location.href).href
      const mock = "window.browser={runtime:{getManifest:()=>({version:'test'}),sendMessage:async()=>({ok:true,open:[],recent:[],remember:true,privateWindow:false})},storage:{onChanged:{addListener(){}}},tabs:{query:async()=>[]}}"
      const loaded = new Promise(resolve => { frame.onload = resolve })
      frame.srcdoc = markup.replace('<head>', `<head><base href="${base}"><script>${mock}<\/script>`)
      document.body.appendChild(frame)
      await loaded
      await until(() => !!frame.contentDocument.querySelector('[data-workbook-view="services"]'))
      assert(frame.contentDocument.getElementById('refresh-tab').hidden && frame.contentDocument.getElementById('refresh-tab').disabled,
        'The helper hides and disables refresh when it cannot identify its owning tab')
      frame.contentDocument.querySelector('[data-workbook-view="services"]').click()
      for (const width of [1, 25, 202, 340]) {
        frame.style.width = `${width}px`
        const doc = frame.contentDocument
        const body = doc.body.getBoundingClientRect()
        assert(Math.abs(body.width - 340) < 1, `Popup opening ${opening + 1} keeps its full width from a ${width}px starting viewport`)
        assert(body.height <= 600, 'Helper contents fit within the native popup height limit')
        assert([...doc.querySelectorAll('.services a')].every(link => {
          const bounds = link.getBoundingClientRect()
          return bounds.width > 250 && bounds.left >= body.left && bounds.right <= body.right
        }), 'Service buttons retain a usable width during popup sizing')
      }
      frame.remove()
    }
    const zohoContext = { ...workbook, provider: 'zoho',
      bookKey: 'zoho:https://workdrive.zohopublic.com:published:test-public-workbook-1234', frameId: 0 }
    harness.tabs.set(4, zohoContext)
    harness.active = 4
    await toolbar.refresh(4)
    assert(harness.states.get(4).popup === '' && harness.states.get(4).icon[32] === api.runtime.getURL('images/icon32.png'),
      'A ready Zoho sheet has a coloured icon and a direct floating-panel action')
    const popupOpensBeforeZoho = harness.popupOpens
    await api.action.onClicked.emit({ id: 4 })
    assert(harness.panelFrames.at(-1)?.tabId === 4 && harness.panelFrames.at(-1)?.frameId === 0 &&
      harness.popupOpens === popupOpensBeforeZoho, 'Zoho settings open in their workbook frame without opening a toolbar popup')
    await api.tabs.onUpdated.emit(4, { url: 'https://sheet.zoho.eu/sheet/open/another-workbook-1234' })
    assert(harness.zohoRefreshes.at(-1) === 4, 'URL-only Zoho navigation refreshes the spreadsheet context and toolbar')
    await toolbar.refresh(4)
    const stableZohoWrites = harness.toolbarWrites.length
    for (const range of ['D8', 'E8', 'E9']) {
      await api.tabs.onUpdated.emit(4, { url: `https://workdrive.zohopublic.com/sheet/published/test-public-workbook-1234?sheetid=0&range=${range}` })
      await request({ type: 'sheet:availability' }, { tab: { id: 4 }, frameId: 0 })
      await toolbar.refresh(4)
    }
    assert(harness.toolbarWrites.length === stableZohoWrites,
      'Zoho selection URL and metadata refreshes do not repaint an unchanged toolbar')
    for (const range of ['F9', 'G9', 'G10']) {
      const refreshes = harness.zohoRefreshes.length
      await api.tabs.onUpdated.emit(4, { status: 'loading',
        url: `https://workdrive.zohopublic.com/sheet/published/test-public-workbook-1234?sheetid=0&range=${range}` })
      await until(() => harness.zohoRefreshes.length > refreshes)
      await toolbar.refresh(4)
    }
    assert(harness.toolbarWrites.length === stableZohoWrites && harness.states.get(4).popup === '',
      'Chromium loading events for Zoho cell-address URLs keep a ready spreadsheet icon unchanged')
    const zohoTab = { id: 4, active: true,
      url: 'https://workdrive.zohopublic.com/sheet/published/test-public-workbook-1234?sheetid=0&range=G10' }
    const sameAddressRefreshes = harness.zohoRefreshes.length
    await api.tabs.onUpdated.emit(4, { status: 'loading' }, zohoTab)
    await until(() => harness.zohoRefreshes.length > sameAddressRefreshes)
    await toolbar.refresh(4)
    assert(harness.toolbarWrites.length === stableZohoWrites && harness.states.get(4).popup === '',
      'A Chromium loading event without a changed Zoho URL still checks and preserves the live grid')
    harness.tabs.set(4, null)
    await api.tabs.onUpdated.emit(4, { status: 'loading' }, zohoTab)
    await until(() => harness.states.get(4).popup === 'pages/start.html')
    assert(harness.states.get(4).icon[32].includes('icon-idle32.png'),
      'A real page reload still clears the ready icon')
    await api.tabs.onUpdated.emit(4, { status: 'loading', url: 'https://sheet.zoho.eu/sheet/open/unavailable-workbook-1234' })
    await toolbar.refresh(4)
    assert(harness.states.get(4).popup === 'pages/start.html', 'A Zoho URL without a live grid remains inactive')
    harness.tabs.set(4, zohoContext)
    await toolbar.refresh(4)
    const wpsContext = { ...workbook, provider: 'wps', bookKey: 'wps:https://eu.wps.com:share:test-workbook-1234', frameId: 7 }
    harness.tabs.set(5, wpsContext); harness.active = 5
    await toolbar.refresh(5)
    assert(harness.states.get(5).popup === '' && harness.states.get(5).icon[32] === api.runtime.getURL('images/icon32.png'),
      'A ready WPS spreadsheet has a coloured icon and floating settings action')
    await api.action.onClicked.emit({ id: 5 })
    assert(harness.panelFrames.at(-1)?.tabId === 5 && harness.panelFrames.at(-1)?.frameId === 7,
      'WPS preview settings are sent to the owning spreadsheet frame')
    await api.tabs.onUpdated.emit(5, { url: 'https://eu.wps.com/l/another-workbook-1234?readonly=true' })
    assert(harness.wpsRefreshes.at(-1) === 5, 'URL-only WPS navigation refreshes document context')
    harness.tabs.set(5, null)
    harness.tabDetails.set(5, { url: 'https://global.wps.com/l/shared-workbook-1234', status: 'complete' })
    harness.wpsNonGrid = true
    assert((await request({ type: 'panel:open', tabId: 5 })).idleState === 'default',
      'WPS data tables, dashboards and app sheets open the normal start page')
    harness.wpsNonGrid = false
    assert((await request({ type: 'panel:open', tabId: 5 })).idleState === 'loading',
      'A WPS grid still starting on the same share keeps its loading message')
    harness.tabs.set(5, wpsContext)
    assert((await request({ type: 'panel:open', tabId: 5 })).opened,
      'Returning to a WPS worksheet on the same URL reopens settings')
    const popupContext = { ...cryptpadContext, frameId: 12 }
    harness.tabs.set(6, popupContext)
    await toolbar.refresh(6)
    let toolbarWrites = harness.toolbarWrites.length
    harness.tabs.set(6, { ...popupContext, frameId: 18 })
    await toolbar.refresh(6)
    assert(harness.states.get(6).popup === 'pages/panel.html#tabId=6&frameId=18&popup=1' &&
      harness.toolbarWrites.length === toolbarWrites + 1 && harness.toolbarWrites.at(-1).field === 'popup',
      'A different popup owner updates its frame binding without reloading the same icon')
    const readyTitle = Object.getOwnPropertyDescriptor(ToolbarAction, 'readyTitle')
    Object.defineProperty(ToolbarAction, 'readyTitle', { configurable: true, get: () => 'Updated toolbar tooltip' })
    toolbarWrites = harness.toolbarWrites.length
    await toolbar.refresh(6)
    assert(harness.states.get(6).title === 'Updated toolbar tooltip' &&
      harness.toolbarWrites.length === toolbarWrites + 1 && harness.toolbarWrites.at(-1).field === 'title',
      'A tooltip change still applies without repainting the same icon')
    Object.defineProperty(ToolbarAction, 'readyTitle', readyTitle)
    await toolbar.refresh(6)
    await toolbar.idle(6)
    assert(harness.states.get(6).popup === 'pages/start.html' && harness.states.get(6).icon[32].includes('icon-idle32.png'),
      'Actual readiness loss still changes the icon and click behaviour')
    await api.tabs.onRemoved.emit(6)
    toolbarWrites = harness.toolbarWrites.length
    await toolbar.refresh(6)
    assert(harness.toolbarWrites.length === toolbarWrites + 3,
      'Forgetting a tab clears its cached toolbar state')
    // Exercise the real private-message guard and service dispatch, not just
    // the library mock used by the shared UI fixture.
    harness.tabs.set(90, null)
    harness.tabDetails.set(90, { windowId: 9, incognito: true })
    const privateSender = { url: api.runtime.getURL('pages/start.html'), incognito: true }
    const beforeServiceStorage = JSON.stringify(harness.storage)
    const serviceCount = harness.createdTabs.length
    const service = await request({ type: 'workbooks:service', provider: 'sheets', tabId: 90 }, privateSender)
    assert(service.ok && JSON.stringify(harness.createdTabs.at(-1)) === JSON.stringify({
      url: 'https://docs.google.com/spreadsheets/', windowId: 9, active: true }),
      'Private extension pages can launch services through the background in their private window')
    const embeddedService = await request({ type: 'workbooks:service', provider: 'excel', tabId: 90, active: false },
      { url: api.runtime.getURL('pages/panel.html') })
    assert(embeddedService.ok && harness.createdTabs.at(-1).windowId === 9 && harness.createdTabs.at(-1).active === false,
      'The owning tab preserves privacy even when the sender does not expose an incognito flag')
    const blockedService = await request({ type: 'workbooks:service', provider: 'https://evil.example/', tabId: 90 }, privateSender)
    assert(!blockedService.ok && harness.createdTabs.length === serviceCount + 2,
      'The background rejects arbitrary service destinations')
    const blockedClear = await request({ type: 'workbooks:clear', tabId: 1 }, privateSender)
    assert(!blockedClear.ok && JSON.stringify(harness.storage) === beforeServiceStorage,
      'Allowing private service launches does not allow private pages to change normal history')
    harness.tabs.delete(90)
    const closedService = await request({ type: 'workbooks:service', provider: 'sheets', tabId: 90 }, privateSender)
    assert(!closedService.ok && harness.createdTabs.length === serviceCount + 2,
      'A closed private owner reports an error instead of opening a regular tab')

    // Update/reload notices use only existing permissions and session tab IDs.
    const beforeNotices = JSON.stringify(harness.storage)
    const sheetsURL = 'https://docs.google.com/spreadsheets/d/reload-test/edit'
    const oneDriveURL = 'https://onedrive.live.com/personal/0123456789abcdef/_layouts/15/doc2.aspx?resid=01234567-89ab-cdef-0123-456789abcdef&cid=0123456789abcdef'
    for (const [id, details] of [
      [70, { url: sheetsURL }], [71, { url: sheetsURL, incognito: true, windowId: 7 }],
      [72, { url: sheetsURL, status: 'loading' }], [73, { url: 'https://example.org/' }],
      [74, { url: sheetsURL }], [76, { url: sheetsURL }],
      [78, { url: oneDriveURL, status: 'loading' }],
    ]) { harness.tabs.set(id, id === 74 ? workbook : null); harness.tabDetails.set(id, details) }
    await toolbar.refresh(74)
    await request({ type: 'sheet:availability' }, { tab: { id: 76 }, frameId: 0 })
    assert((await request({ type: 'panel:open', tabId: 70 })).idleState === 'loading',
      'A supported but unready page does not claim that the extension was updated')
    await api.tabs.onUpdated.emit(78, { status: 'loading' }, { url: oneDriveURL })
    assert((await request({ type: 'panel:open', tabId: 78 })).idleState === 'loading',
      'Reloading a OneDrive doc2 wrapper shows the loading message before its Excel frame is ready')
    harness.tabDetails.set(78, { url: oneDriveURL, status: 'complete' })
    assert((await request({ type: 'panel:open', tabId: 78 })).idleState === 'loading',
      'A loaded OneDrive wrapper still waits for its embedded spreadsheet to become ready')
    const excelHome = WorkbookServices.find(service => service.provider === 'excel').url
    harness.tabs.set(79, null)
    for (const url of [excelHome, excelHome + '?auth=2#recent', excelHome + 'en-us/',
      excelHome + 'pt-pt?auth=2', excelHome + 'fr/', excelHome + 'zh-Hant/']) {
      for (const status of ['loading', 'complete']) {
        harness.tabDetails.set(79, { url, status })
        assert((await request({ type: 'panel:open', tabId: 79 })).idleState === 'default',
          'The Excel service launcher shows the ordinary start page throughout navigation')
      }
    }
    const excelEditor = excelHome + 'x/_layouts/xlviewerinternal.aspx'
    harness.tabDetails.set(79, { url: excelEditor, status: 'complete' })
    assert((await request({ type: 'panel:open', tabId: 79 })).idleState === 'loading',
      'An Excel editor on the same host still waits for the spreadsheet grid')
    harness.tabs.set(79, { ...workbook, provider: 'excel' })
    assert((await request({ type: 'panel:open', tabId: 79 })).opened,
      'The ready Excel grid still opens settings after leaving the launcher')
    harness.tabs.set(79, null)
    harness.tabDetails.set(79, { url: excelHome + 'en-us/', status: 'complete' })
    for (const url of [sheetsURL, 'https://excel.cloud.microsoft/open/onedrive/?docId=example',
      oneDriveURL, oneDriveURL.replace('/doc2.aspx', '/Doc.aspx'),
      'https://example.sharepoint.com/sites/Team/_layouts/15/Doc.aspx?sourcedoc=01234567-89ab-cdef-0123-456789abcdef&file=Budget.xlsx',
      'https://docspace-example.onlyoffice.com/doceditor?fileId=1234',
      'https://cryptpad.fr/sheet/', 'https://sheet.zoho.eu/sheet/open/example',
      'https://workdrive.zohoexternal.eu/external/example', 'https://eu.wps.com/l/example']) {
      assert(ToolbarAction.matchesURL(url, manifest), 'Idle messages recognize registered service routes')
    }
    for (const url of ['https://docs.google.com/spreadsheets/', 'https://docs.google.com.evil.example/spreadsheets/d/example/edit',
      'https://evilonlyoffice.com/doceditor', 'http://docs.google.com/spreadsheets/d/example/edit',
      'https://onedrive.live.com/', oneDriveURL.replace('onedrive.live.com', 'onedrive.live.com.evil.example'),
      oneDriveURL.replace('doc2.aspx', 'download.aspx'), `${oneDriveURL}&file=Letter.docx`,
      oneDriveURL.replace('01234567-89ab-cdef-0123-456789abcdef', 'invalid'),
      'https://name:secret@docs.google.com/spreadsheets/d/example/edit', 'chrome://extensions/', 'not a URL']) {
      assert(!ToolbarAction.matchesURL(url, manifest), 'Ordinary pages and lookalike URLs retain the normal idle message')
    }
    await api.runtime.onInstalled.emit({ reason: 'chrome_update' })
    await toolbar.noticeWrites
    assert(!harness.session[ToolbarAction.reloadKey(70)], 'A browser update event is not presented as an extension update')
    await api.runtime.onInstalled.emit({ reason: 'update', previousVersion: '1.1.0' })
    await toolbar.noticeWrites
    assert((await request({ type: 'panel:open', tabId: 79 })).idleState === 'default',
      'A pending update notice never asks the user to reload the Excel homepage')
    assert((await request({ type: 'panel:open', tabId: 70 })).idleState === 'update',
      'A same-version extension reload explains why an already-open workbook needs refreshing')
    assert((await request({ type: 'panel:open', tabId: 71 })).idleState === 'update',
      'An already-open private workbook receives its own reload notice')
    assert((await request({ type: 'panel:open', tabId: 78 })).idleState === 'update',
      'An existing OneDrive wrapper gets the refresh message after an extension update')
    harness.tabs.set(78, { ...workbook, provider: 'excel' })
    assert((await request({ type: 'panel:open', tabId: 78 })).opened,
      'The ready Excel frame opens settings normally inside its OneDrive wrapper')
    await toolbar.refresh(78)
    harness.tabs.set(78, null); harness.tabDetails.set(78, { url: 'https://onedrive.live.com/' })
    assert((await request({ type: 'panel:open', tabId: 78 })).idleState === 'default',
      'Leaving the workbook for the OneDrive home page restores the unsupported-page message')
    assert((await request({ type: 'panel:open', tabId: 72 })).idleState === 'loading' &&
      (await request({ type: 'panel:open', tabId: 73 })).idleState === 'default',
      'Loading and unsupported pages do not receive the reload-required message')
    assert(!harness.session[ToolbarAction.reloadKey(74)] && !harness.session[ToolbarAction.reloadKey(76)],
      'Fresh ready and not-yet-ready content scripts are excluded even if they connect before the install event')
    harness.tabs.set(75, null); harness.tabDetails.set(75, { url: sheetsURL })
    const resumedWorker = new ToolbarAction(api, async () => null)
    assert(await resumedWorker.idleState(70) === 'update' && await resumedWorker.idleState(75) === 'loading',
      'Session notices survive worker suspension and do not mark tabs opened after the update')
    const noticeEntries = Object.entries(harness.session).filter(([key]) => key.startsWith('crosshairReloadNotice:'))
    assert(noticeEntries.length > 0 && noticeEntries.every(([key, value]) => /^crosshairReloadNotice:\d+$/.test(key) && value === 'update'),
      'Only tab IDs and a lifecycle reason are stored, without URLs, titles or private workbook data')
    await request({ type: 'sheet:availability' }, { tab: { id: 70 }, frameId: 0 })
    await toolbar.noticeWrites
    assert(!harness.session[ToolbarAction.reloadKey(70)] && await resumedWorker.idleState(70) === 'loading' &&
      harness.session[ToolbarAction.reloadKey(71)] === 'update',
      'New page-side code clears only its owning notice, even before its grid becomes ready')
    await api.tabs.onRemoved.emit(71); await toolbar.noticeWrites; harness.tabs.delete(71)
    assert(!harness.session[ToolbarAction.reloadKey(71)], 'Closing a tab removes its session notice')
    harness.tabs.set(77, null); harness.tabDetails.set(77, { url: sheetsURL })
    await api.runtime.onInstalled.emit({ reason: 'install' }); await toolbar.noticeWrites
    assert((await request({ type: 'panel:open', tabId: 77 })).idleState === 'install',
      'An existing tab after first installation gets an installation notice rather than an update claim')
    const memoryOnly = new ToolbarAction({ ...api, storage: { ...api.storage, session: undefined } }, async () => null)
    await memoryOnly.noteExtensionChange({ reason: 'update' })
    assert(await memoryOnly.idleState(77) === 'update', 'Browsers without session storage retain notices for the current background lifetime')
    assert(JSON.stringify(harness.storage) === beforeNotices,
      'Lifecycle notices preserve guide settings, language and recent-workbook preferences')

    // Disabling clears session storage and destroys the old background. A store
    // build can then be enabled without receiving an onInstalled event.
    harness.session = {}
    toolbar.reloadNotices.clear()
    toolbar.connectedTabs.clear()
    for (const [id, details] of [
      [91, { url: sheetsURL, status: 'complete' }],
      [92, { url: oneDriveURL, status: 'complete', incognito: true, windowId: 7 }],
      [93, { url: sheetsURL, status: 'loading' }],
      [94, { url: 'https://example.org/', status: 'complete' }],
      [95, { url: sheetsURL, status: 'complete' }],
    ]) { harness.tabs.set(id, id === 95 ? workbook : null); harness.tabDetails.set(id, details) }
    await toolbar.refresh(95)
    await api.runtime.onEnabled.emit()
    await toolbar.noticeWrites
    assert((await request({ type: 'panel:open', tabId: 91 })).idleState === 'reconnect',
      'Re-enabling a store build identifies an already-open spreadsheet without an install/update event')
    assert((await request({ type: 'panel:open', tabId: 92 })).idleState === 'reconnect',
      'Re-enabling gives an existing private OneDrive workbook its own reconnect notice')
    assert((await request({ type: 'panel:open', tabId: 93 })).idleState === 'loading' &&
      (await request({ type: 'panel:open', tabId: 94 })).idleState === 'default',
      'Re-enabling still distinguishes an actual page load and an unsupported page')
    assert(!harness.session[ToolbarAction.reloadKey(95)] && (await request({ type: 'panel:open', tabId: 95 })).opened,
      'A content script that has already reconnected opens settings instead of requesting a refresh')
    harness.tabs.set(96, null); harness.tabDetails.set(96, { url: sheetsURL, status: 'complete' })
    const enabledWorker = new ToolbarAction(api, async () => null)
    assert(await enabledWorker.idleState(91) === 'reconnect' && await enabledWorker.idleState(96) === 'loading',
      'The reconnect notice survives a worker restart and excludes tabs opened after re-enabling')
    await request({ type: 'sheet:availability' }, { tab: { id: 91 }, frameId: 0 })
    await toolbar.noticeWrites
    assert(!harness.session[ToolbarAction.reloadKey(91)] && await enabledWorker.idleState(91) === 'loading',
      'A newly injected content script clears its old reconnect notice')
    await api.tabs.onRemoved.emit(92)
    await toolbar.noticeWrites
    assert(!harness.session[ToolbarAction.reloadKey(92)], 'Closing the private workbook removes its reconnect notice')

    // Browsers without runtime.onEnabled use activation only in an actual
    // worker environment, and must preserve specific install/update messages.
    const fallbackSession = {}
    const fallbackAPI = { ...api, runtime: { ...api.runtime, onInstalled: event(), onEnabled: undefined },
      storage: { ...api.storage, session: {
        async get(key) { return { [key]: fallbackSession[key] } },
        async set(items) { Object.assign(fallbackSession, items) },
        async remove(key) { delete fallbackSession[key] },
      } } }
    const olderWorker = new ToolbarAction(fallbackAPI, async () => null)
    const workerEvents = new Map()
    olderWorker.watchLifecycle({ importScripts() {}, addEventListener(type, listener) { workerEvents.set(type, listener) } })
    assert(typeof workerEvents.get('activate') === 'function' && await olderWorker.idleState(96) === 'loading',
      'Registering an older worker does not invent a reconnect notice on ordinary startup or wake')
    const activate = async () => {
      let work
      workerEvents.get('activate')({ waitUntil(promise) { work = promise } })
      assert(work instanceof Promise, 'Activation keeps the worker alive until its notices are stored')
      await work
    }
    await olderWorker.connected(95)
    await activate()
    assert(await olderWorker.idleState(96) === 'reconnect' && !fallbackSession[ToolbarAction.reloadKey(95)],
      'An older worker activation marks existing tabs while excluding connected content scripts')
    for (const reason of ['install', 'update']) {
      await fallbackAPI.runtime.onInstalled.emit({ reason })
      await olderWorker.noticeWrites
      await activate()
      assert(await olderWorker.idleState(96) === reason, `Activation preserves the specific ${reason} notice`)
    }
    // Chromium can report an icon failure only through the callback, even
    // when the returned promise resolves. A failed write must remain retryable.
    const iconAPI = {
      ...api,
      runtime: { ...api.runtime, getManifest: () => ({ background: { service_worker: 'background.js' } }) },
      action: { ...api.action, setIcon(_details, callback) {
        queueMicrotask(() => {
          iconAPI.runtime.lastError = { message: 'No tab with id: 101.' }
          callback?.()
          delete iconAPI.runtime.lastError
        })
        return Promise.resolve()
      } },
    }
    const iconWorker = new ToolbarAction(iconAPI, async () => null)
    let iconError
    try { await iconWorker.idle(101) } catch (error) { iconError = error }
    assert(iconError?.message === 'No tab with id: 101.' && !iconWorker.applied.has(101) && !iconWorker.pending.has(101),
      'A closed tab reports its icon error before Chrome clears lastError and leaves no cached write')
    iconAPI.action.setIcon = (_details, callback) => queueMicrotask(callback)
    await iconWorker.idle(101)
    assert(iconWorker.applied.has(101), 'A successful icon retry records the toolbar state')

    const pageAPI = { ...fallbackAPI, runtime: { ...fallbackAPI.runtime, onInstalled: event() } }
    const backgroundPage = new ToolbarAction(pageAPI, async () => null)
    backgroundPage.watchLifecycle({})
    assert(pageAPI.runtime.onInstalled.listeners.length === 1,
      'A Firefox background page registers its install listener without requiring a Chromium-only event')

    for (const state of ['reconnect', 'install', 'update', 'loading', 'default']) {
      const frame = document.createElement('iframe')
      frame.style.cssText = 'width:360px;height:600px;border:0;display:block'
      const base = new URL('../pages/', location.href).href
      const mock = `window.popupTabId=91;window.popupClosed=0;window.close=()=>window.popupClosed++;
        window.browser={runtime:{getManifest:()=>({version:'test'}),sendMessage:async message=>
        message.type==='panel:open'?{ok:true,opened:false,idleState:${JSON.stringify(state)}}:
        {ok:true,open:[],recent:[],remember:true,privateWindow:false}},storage:{onChanged:{addListener(){}}},
        tabs:{query:async()=>[{id:window.popupTabId}],reload:async id=>{window.reloadedTab=id}}}`
      const loaded = new Promise(resolve => { frame.onload = resolve })
      frame.srcdoc = markup.replace('<head>', `<head><base href="${base}"><script>${mock}<\/script>`)
      document.body.appendChild(frame)
      await loaded
      await until(() => !!frame.contentDocument.querySelector('[data-workbook-view="services"]'))
      const doc = frame.contentDocument
      const reconnect = ['reconnect', 'install', 'update'].includes(state)
      const refresh = doc.getElementById('refresh-tab')
      assert(doc.getElementById('idle-status').dataset.state === state, `${state}: the popup displays its lifecycle state`)
      assert(refresh.hidden === !reconnect && refresh.disabled === !reconnect,
        `${state}: refresh is available only when this tab needs reconnecting`)
      assert(doc.querySelector('.hint').hidden === !reconnect &&
        doc.querySelector('[data-status-icon="attention"]').hasAttribute('hidden') === !reconnect,
        `${state}: the saved-settings hint and attention icon agree with the refresh action`)
      if (state === 'reconnect') {
        assert(doc.querySelector('.description').dataset.i18n === 'start_reconnect_description' &&
          doc.querySelector('.description').textContent === ExtensionI18n.t('start_reconnect_description'),
          'The re-enable notice explains the restart instead of telling the user to wait for loading')
        frame.contentWindow.popupTabId = 999
        refresh.click()
        await until(() => frame.contentWindow.popupClosed === 1)
        assert(frame.contentWindow.reloadedTab === 91, 'The reconnect button reloads its original spreadsheet tab')
      }
      frame.remove()
    }
    assert(JSON.stringify(harness.storage) === beforeNotices,
      'Re-enabling and reconnecting preserve all local settings and recent-workbook preferences')
    document.getElementById('results').textContent = `PASS: ${assertions} assertions`
    document.title = 'PASS'
  } catch (error) {
    document.getElementById('results').textContent = `FAIL: ${error.message}\n${error.stack}`
    document.title = 'FAIL'
  }
})()
