// Exercise the real panel markup and controls with frame-bound extension APIs.
function installPanelContextMock(seed) {
  const ownerFrameId = seed.frameId ?? 0
  location.hash = `tabId=10&frameId=${ownerFrameId}` + (seed.popup ? '&popup=1' : '')
  const event = () => ({
    listeners: [],
    addListener(listener) { this.listeners.push(listener) },
    emit(...args) { this.listeners.forEach(listener => listener(...args)) },
  })
  const harness = window.panelHarness = {
    state: seed.state, context: seed.context, tabId: 10, writes: [],
    holdContexts: false, contexts: [], contextReads: 0, holdWrites: false, saves: [],
    holdSettingsReads: false, settingsReads: [],
    previews: [], shortcutReads: 0, shortcutOpens: 0, shortcuts: [
      { name: '_execute_action', shortcut: 'Alt+Shift+S' },
      { name: 'showHideGuides', shortcut: 'Alt+Shift+H' },
      { name: 'showHideSelected', shortcut: '' }, { name: 'showHideHovered', shortcut: '' },
      { name: 'cycleSelected', shortcut: '' }, { name: 'cycleHovered', shortcut: '' },
    ],
  }
  if (seed.popup) {
    // Generic popup checks need a stable screen; dedicated cases supply clips.
    harness.popupScreen = seed.popupScreen ?? { availTop: 0, height: 1200, top: 100 }
    Object.defineProperty(window, 'mozInnerScreenY', { configurable: true, get: () => harness.popupScreen.top })
    Object.defineProperty(window.screen, 'availTop', { configurable: true, get: () => harness.popupScreen.availTop })
    Object.defineProperty(window.screen, 'availHeight', { configurable: true, get: () => harness.popupScreen.height })
  }
  if (seed.popup) window.close = () => { harness.closed = true }
  const api = window.browser = {
    runtime: {
      getManifest: () => ({ version: 'test' }),
      async sendMessage(message) {
        if (message.type === 'shortcuts:get') {
          harness.shortcutReads++
          if (harness.failShortcuts) throw new Error('Could not load or open keyboard shortcuts. Please try again.')
          return { ok: true, commands: structuredClone(harness.shortcuts) }
        }
        if (message.type === 'shortcuts:open') { harness.shortcutOpens++; return { ok: true } }
        if (message.type === 'preview:hover') { harness.previews.push(message.active); return { ok: true } }
        if (message.type === 'context:get') {
          if (message.tabId !== 10 || message.frameId !== ownerFrameId) throw new Error('Context request left its owning workbook frame')
          if (seed.popup && !harness.initialSize) {
            const bounds = document.body.getBoundingClientRect()
            harness.initialSize = { width: bounds.width, height: bounds.height,
              minWidth: getComputedStyle(document.body).minWidth }
          }
          harness.contextReads++
          const response = { ok: true, context: structuredClone(harness.context) }
          if (harness.holdContexts) await new Promise(resolve => harness.contexts.push(resolve))
          return response
        }
        if (message.type !== 'settings:get') {
          if (harness.failWrites) throw new Error('Settings storage is unavailable')
          harness.writes.push(structuredClone(message))
          if (message.type === 'settings:update') {
            CrosshairSettings.update(harness.state, message.scope, message.context, message.mode, message.patch)
          } else if (message.type === 'settings:scope') {
            CrosshairSettings.activate(harness.state, message.scope, message.context)
          } else if (message.type === 'settings:visibility') {
            CrosshairSettings.visibility(harness.state, message.scope, message.context, message.hidden)
          } else if (message.type === 'settings:reset') harness.state = CrosshairSettings.defaults()
        }
        const response = { ok: true, state: structuredClone(harness.state), privateEditor: seed.privateEditor, popupIdentity: seed.popupIdentity }
        // PrivateGuides returns only the records for the requesting worksheet.
        if (seed.privateEditor && message.context) {
          for (const [field, scope] of [['books', 'book'], ['tabs', 'tab']]) {
            const key = CrosshairSettings.target(scope, message.context)
            const record = response.state[field][key]
            response.state[field] = record ? { [key]: record } : {}
          }
        }
        if (harness.holdSettingsReads && message.type === 'settings:get') {
          await new Promise(resolve => harness.settingsReads.push(resolve))
        }
        if (harness.holdWrites && message.type !== 'settings:get') {
          await new Promise(resolve => harness.saves.push(resolve))
        }
        return response
      },
    },
    storage: { onChanged: event(), local: {
      async get(key) { return { [key]: seed.language ?? 'en' } },
      async set(items) {
        seed.language = items.crosshairLanguage
        api.storage.onChanged.emit({ crosshairLanguage: { newValue: seed.language } }, 'local')
      },
    } },
  }
  if (seed.sessionMemory) {
    const memory = window.parent.popupSessionMemory
    api.storage.session = {
      async get(key) {
        const result = structuredClone({ [key]: memory.items[key] })
        if (memory.fail) throw new Error('Session storage unavailable')
        if (memory.holdReads) await new Promise(resolve => memory.reads.push(resolve))
        return result
      },
      async set(items) {
        if (memory.fail) throw new Error('Session storage unavailable')
        Object.assign(memory.items, structuredClone(items))
      },
    }
  }
  harness.switchTo = (context, tabId = 10, frameId = ownerFrameId) => {
    if (tabId === 10 && frameId === ownerFrameId) harness.context = context
    harness.notifyState({ visible: true })
  }
  harness.storageChanged = () => api.storage.onChanged.emit({
    crosshairSettings: { newValue: structuredClone(harness.state) },
  }, 'local')
}

;(async () => {
  const results = document.getElementById('results')
  let assertions = 0
  const assert = (condition, message) => {
    if (!condition) throw new Error(message)
    assertions++
  }
  const tick = () => new Promise(resolve => setTimeout(resolve, 20))
  // ResizeObserver and scroll callbacks are delivered with rendering, which
  // may take longer than a fixed 20 ms while other browser checks are running.
  const layoutTick = () => new Promise(resolve => requestAnimationFrame(() =>
    requestAnimationFrame(() => setTimeout(resolve, 0))))
  const until = async (predicate, message) => {
    for (let attempt = 0; attempt < 250; attempt++) {
      if (predicate()) return
      await tick()
    }
    throw new Error(`Timed out: ${message}`)
  }
  try {
    if (location.protocol === 'file:') throw new Error('Serve this fixture over HTTP using the command above.')
    const response = await fetch('../pages/panel.html')
    if (!response.ok) throw new Error(`Could not load panel: ${response.status}`)
    const markup = await response.text()
    const first = { bookKey: 'book-a', bookName: 'Book A', tabKey: 'sheet-1', tabName: 'Alpha' }
    const second = { ...first, tabKey: 'sheet-2', tabName: 'Beta' }
    const disabled = { ...first, tabKey: 'sheet-3', tabName: 'Gamma' }
    const other = { ...first, bookKey: 'book-b', bookName: 'Book B', tabName: 'Other book' }
    const initial = CrosshairSettings.defaults()
    CrosshairSettings.override(initial, 'book', first, true)
    CrosshairSettings.update(initial, 'book', first, 'selected', {
      mode: 'column', style: 'lines', columnPosition: 'right', rowPosition: 'both', color: '#ec0e2f', opacity: 0.4, hideWhileDragging: false, simplifySelections: false,
    })
    CrosshairSettings.update(initial, 'book', first, 'hovered', { mode: 'row', color: '#0eec24' })
    CrosshairSettings.override(initial, 'tab', first, true)
    CrosshairSettings.update(initial, 'tab', first, 'selected', {
      mode: 'crosshair', style: 'lines', rowPosition: 'above', columnPosition: 'left', color: '#5c0eec', opacity: 0.6, hideWhileDragging: true, simplifySelections: true,
    })
    CrosshairSettings.update(initial, 'tab', first, 'hovered', { mode: 'column', color: '#0eeccb' })
    CrosshairSettings.override(initial, 'tab', disabled, false)
    CrosshairSettings.override(initial, 'book', first, false)
    const createPanel = async (context, seedState = initial, options = {}) => {
      let ownerFrame, host
      if (options.promoted) {
        ownerFrame = document.createElement('iframe')
        ownerFrame.src = 'panel-host-owner.html'
        document.body.appendChild(ownerFrame)
        await until(() => !!ownerFrame.contentWindow?.ownerPanel, 'embedded workbook owner')
        host = ownerFrame.contentWindow.ownerPanel
        await host.open()
      }
      const frame = host?.frame ?? document.createElement('iframe')
      const stateHost = !host && !options.popup ? new PanelTestHost(frame) : null
      if (options.frameWidth) frame.style.width = `${options.frameWidth}px`
      if (options.frameHeight) frame.style.height = `${options.frameHeight}px`
      const base = new URL('../pages/', location.href).href
      const setup = `(${installPanelContextMock})(${JSON.stringify({ state: seedState, context, ...options })})`
      frame.srcdoc = markup.replace('<head>', `<head><base href="${base}"><script>${setup}<\/script>`)
      if (!host) document.body.appendChild(frame)
      await until(() => frame.contentWindow?.panelHarness?.contextReads > 0,
        'panel initial context')
      if (stateHost) {
        await stateHost.ready
        frame.contentWindow.panelHarness.notifyState = state => stateHost.post(state)
      }
      await tick()
      return { frame, doc: frame.contentDocument, win: frame.contentWindow, harness: frame.contentWindow.panelHarness, host, ownerFrame, stateHost }
    }
    const privatePanel = await createPanel(second, CrosshairSettings.defaults(), { privateEditor: true })
    assert(!privatePanel.doc.getElementById('scope-book').disabled && !privatePanel.doc.getElementById('scope-tab').disabled &&
      !privatePanel.doc.querySelector('[data-activate-scope=book]').disabled && !privatePanel.doc.querySelector('[data-activate-scope=tab]').disabled,
      'A private editor can choose both temporary scoped presets')
    assert(!privatePanel.doc.getElementById('private-note').hidden &&
      privatePanel.doc.getElementById('private-note').textContent.includes('last private window') &&
      !privatePanel.doc.getElementById('scope-global').disabled, 'Private controls explain their session lifetime')
    privatePanel.doc.getElementById('reset-all').click()
    await until(() => privatePanel.harness.writes.length === 1, 'private editor reset')
    assert(privatePanel.harness.writes[0].tabId === 10 && privatePanel.harness.writes[0].frameId === 0,
      'Settings messages carry the original editor identity even on reset')
    privatePanel.frame.remove()

    const privateState = structuredClone(initial)
    privateState.books[first.bookKey].enabled = true
    const savingPanel = await createPanel(disabled, privateState, { privateEditor: true })
    const { doc: privateDoc, harness: privateHarness } = savingPanel
    const privateOpacity = privateDoc.getElementById('selected-opacity')
    const privateScope = () => privateDoc.querySelector('[data-activate-scope]:checked').dataset.activateScope
    privateDoc.getElementById('guide-tab-selected').click()
    await tick()
    assert(privateScope() === 'book' && privateOpacity.value === '40', 'Private sheet inherits the workbook preset')
    privateHarness.holdWrites = true
    privateOpacity.value = '25'
    privateOpacity.dispatchEvent(new Event('input', { bubbles: true }))
    await until(() => privateHarness.saves.length === 1, 'private workbook save')
    privateHarness.switchTo(first)
    await until(() => privateScope() === 'tab', 'switch to private worksheet during save')
    assert(privateScope() === 'tab' && privateOpacity.value === '60',
      'A private worksheet restores its own scope and opacity while the previous save is pending')
    privateHarness.saves[0]()
    await tick()
    assert(privateScope() === 'tab' && privateOpacity.value === '60',
      'The previous private save cannot replace the active worksheet preset')
    privateHarness.switchTo(disabled)
    await until(() => privateScope() === 'book', 'return to private workbook scope')
    assert(privateScope() === 'book' && privateOpacity.value === '25',
      'Returning to the original private worksheet shows the saved workbook opacity')

    privateHarness.holdWrites = false
    privateHarness.holdSettingsReads = true
    privateHarness.switchTo(disabled)
    await until(() => privateHarness.settingsReads.length === 1, 'delayed private settings read')
    privateOpacity.value = '35'
    privateOpacity.dispatchEvent(new Event('input', { bubbles: true }))
    await until(() => privateHarness.writes.length === 2, 'newer private edit')
    await tick()
    privateHarness.settingsReads[0]()
    await tick()
    assert(privateOpacity.value === '35', 'A delayed private read cannot replace a newer completed edit')
    savingPanel.frame.remove()

    const panel = await createPanel(second)
    const { doc, win, harness } = panel
    const selectedScope = () => doc.querySelector('[data-scope][aria-pressed="true"]')?.dataset.scope
    const check = (scope, options, label) => {
      assert(selectedScope() === scope, `${label}: opens the ${scope} settings group (got ${selectedScope()})`)
      const applied = CrosshairSettings.resolve(harness.state, harness.context).scope
      assert(doc.querySelectorAll('[data-activate-scope]:checked').length === 1 &&
        doc.querySelector('[data-activate-scope]:checked').dataset.activateScope === applied,
        `${label}: the radio identifies the applied settings independently of the viewed scope`)
      for (const mode of ['selected', 'hovered']) {
        const card = doc.querySelector(`[data-mode="${mode}"]`)
        const profile = options[mode]
        const dragControl = card.querySelector('[data-field="hideWhileDragging"]')
        assert(mode === 'selected' ? dragControl?.checked === profile.hideWhileDragging : !dragControl,
          `${label}: drag suppression follows the Selected scope and has no Hovered control`)
        const multipleControl = card.querySelector('[data-field="simplifySelections"]')
        assert(mode === 'selected' ? multipleControl?.checked === profile.simplifySelections : !multipleControl,
          `${label}: simplification follows the Selected scope and has no Hovered control`)
        assert(card.disabled === (scope !== applied), `${label}: ${mode} can only be edited in the active scope`)
        assert(card.querySelector('.guide-diagram').dataset.mode === profile.mode &&
          card.querySelector('[data-guides-enabled]').getAttribute('aria-checked') === String(profile.mode !== 'none'),
          `${label}: ${mode} direction follows the worksheet`)
        const axes = CrosshairSettings.axes(profile.mode)
        const lines = ['lines', 'patterned-lines'].includes(profile.style)
        const patternedLines = profile.style === 'patterned-lines'
        const neutral = profile.style === 'patterned' || patternedLines
        const lineStyle = patternedLines ? 'patterned' : profile.contrastOutline ? 'outlined' : 'solid'
        assert(card.querySelector('[data-line-style]:checked').value === lineStyle &&
          card.querySelector('[data-fill-style]:checked').value === (profile.style === 'patterned' ? 'checkered' : 'solid') &&
          card.querySelector('[data-border-style]:checked').value === ({ bordered: 'solid', 'patterned-borders': 'patterned' }[profile.style] ?? 'none'),
          `${label}: ${mode} style controls follow the worksheet`)
        const expectedEdges = [
          ['above', axes.row && profile.rowPosition !== 'below'], ['below', axes.row && profile.rowPosition !== 'above'],
          ['left', axes.column && profile.columnPosition !== 'right'], ['right', axes.column && profile.columnPosition !== 'left'],
        ].filter(([, active]) => lines && active).map(([edge]) => edge).sort()
        const paintedEdges = [...card.querySelectorAll('.selected-guides [data-line]')].map(path => path.dataset.line).sort()
        assert(JSON.stringify(paintedEdges) === JSON.stringify(expectedEdges),
          `${label}: ${mode} diagram paints the saved line positions`)
        assert(card.querySelector('.line-style-field').hidden === !lines &&
          card.querySelector('.fill-style-field').hidden === lines &&
          card.querySelector('.border-style-field').hidden === (lines || profile.style === 'patterned'),
          `${label}: ${mode} shows only relevant style controls`)
        assert(card.querySelector('[data-field="color"]').value.replace(/^#/, '').toLowerCase() === profile.color.slice(1),
          `${label}: ${mode} colour follows the worksheet`)
        assert(card.querySelector('[data-field="colorMode"]:checked').value === profile.colorMode,
          `${label}: ${mode} colour mode follows the worksheet`)
        assert(card.querySelector('.custom-color').hidden === neutral && card.querySelector('.color-mode-field').hidden === neutral,
          `${label}: ${mode} only offers colour controls for appearances that use them`)
        const hueOnly = profile.colorMode !== 'custom'
        assert(card.querySelector('.color-editor').hidden === hueOnly && card.querySelector('.hue-control').hidden === !hueOnly,
          `${label}: ${mode} offers a full picker for Overlay and only hue for Blend and Balance`)
        assert(Number(card.querySelector('[data-field="opacity"]').value) === Math.round(profile.opacity * 100),
          `${label}: ${mode} opacity follows the worksheet`)
        assert(card.querySelector('[data-field="opacity"]').disabled === (profile.mode === 'none'),
          `${label}: ${mode} opacity remains adjustable in every colour mode`)
        assert(card.querySelector('[data-line-style][value="outlined"]').disabled === (profile.mode === 'none'),
          `${label}: ${mode} contrast outline is available in every colour mode`)
        assert(Number(card.querySelector('[data-field="thickness"]').value) === profile.thickness,
          `${label}: ${mode} thickness follows the worksheet`)
        assert(card.querySelector('.thickness-field').hidden === !lines,
          `${label}: ${mode} thickness is only adjustable for Lines`)
        assert(Number(card.querySelector('[data-field="patternSpacing"]').value) === profile.patternSpacing &&
          card.querySelector('.pattern-spacing-field').hidden === !['patterned', 'patterned-lines', 'patterned-borders'].includes(profile.style),
          `${label}: ${mode} spacing is available for active patterns`)
      }
    }
    const switchTo = async (context, tabId) => {
      const reads = harness.contextReads
      harness.switchTo(context, tabId)
      await until(() => harness.contextReads > reads,
        `switch to ${context?.tabName ?? 'unsupported tab'}`)
      await tick()
    }
    check('global', initial.global, 'Initial inherited worksheet')
    assert(!doc.querySelector('[data-field="borderPattern"]'), 'Appearance replaces the separate line/border pattern selector')
    assert(!doc.getElementById('panel-collapse') && !doc.getElementById('panel-expand'), 'The collapse and expand controls are removed')
    assert(!doc.getElementById('guide-panel-hovered').hidden && doc.getElementById('guide-panel-selected').hidden,
      'Only Hovered settings are displayed initially')
    const selectedGuide = doc.getElementById('guide-tab-selected')
    const hoveredGuide = doc.getElementById('guide-tab-hovered')
    selectedGuide.click()
    assert(doc.getElementById('guide-panel-hovered').hidden && !doc.getElementById('guide-panel-selected').hidden &&
      selectedGuide.getAttribute('aria-selected') === 'true' && hoveredGuide.tabIndex === -1,
      'The Selected tab displays its own settings with accessible tab selection')
    selectedGuide.dispatchEvent(new win.KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }))
    assert(hoveredGuide.getAttribute('aria-selected') === 'true' && doc.activeElement === hoveredGuide,
      'Arrow keys wrap from Selected back to the leftmost Hovered tab')
    doc.getElementById('scope-book').click()
    const inheritedNotice = doc.getElementById('scope-note')
    assert(!inheritedNotice.hidden && inheritedNotice.textContent.includes('Viewing Workbook') &&
      inheritedNotice.textContent.includes('Using Global') && doc.querySelector('[data-activate-scope=global]').checked,
      'Viewing an inactive scope explains which scope remains in use')
    assert(doc.querySelectorAll('.scopes button input').length === 0 && !doc.querySelector('.scopes [role=tab]') &&
      doc.getElementById('scope-book').getAttribute('aria-pressed') === 'true',
      'Scope names and native radios are separate controls without nested buttons or tab semantics')
    check('book', CrosshairSettings.record(harness.state, 'book', second).options, 'View saved inactive workbook settings')
    harness.storageChanged()
    await tick()
    doc.getElementById('scope-global').click()
    assert(inheritedNotice.hidden, 'The viewed active scope needs no read-only note')
    assert(harness.writes.length === 0, 'Switching scope and guide tabs never writes settings')
    await switchTo(first)
    check('tab', CrosshairSettings.resolve(harness.state, first).options, 'Worksheet override')
    harness.state.books[first.bookKey].enabled = true
    harness.storageChanged()
    await switchTo(second)
    check('book', CrosshairSettings.resolve(harness.state, second).options, 'Book inheritance')
    await switchTo(disabled)
    check('book', CrosshairSettings.resolve(harness.state, disabled).options, 'Disabled worksheet override')
    await switchTo(other)
    check('global', initial.global, 'Another workbook with the same worksheet ID')
    await switchTo(first, 10)
    check('tab', CrosshairSettings.resolve(harness.state, first).options, 'Returning to a custom worksheet')

    doc.getElementById('scope-global').click()
    await switchTo({ ...first, tabName: 'Alpha renamed' })
    check('global', harness.state.global, 'Manual scope survives a worksheet rename')
    win.dispatchEvent(new Event('focus'))
    await tick()
    check('global', harness.state.global, 'Manual scope survives panel focus')
    harness.switchTo(other, 11)
    await tick()
    assert(doc.querySelector('[data-activate-scope=tab]').checked && selectedScope() === 'global',
      'A panel stays bound to its own browser tab')
    harness.switchTo(other, 10, 4)
    await tick()
    assert(doc.querySelector('[data-activate-scope=tab]').checked && selectedScope() === 'global',
      'A panel ignores context changes from a different workbook frame')
    harness.storageChanged()
    await tick()
    check('global', harness.state.global, 'Manual scope survives a settings refresh')
    assert(doc.querySelector('[data-activate-scope=tab]').checked, 'Effective scope badge remains accurate while editing Global')
    const lockedWrites = harness.writes.length
    doc.getElementById('selected-opacity').value = '99'
    doc.getElementById('selected-opacity').dispatchEvent(new win.Event('input', { bubbles: true }))
    await tick()
    assert(harness.writes.length === lockedWrites && doc.querySelector('[data-mode="selected"]').disabled,
      'Even a dispatched input event cannot save guide settings in an inactive Global scope')
    doc.getElementById('scope-book').click()
    assert(doc.querySelector('[data-mode=selected]').disabled && !doc.querySelector('[data-activate-scope=book]').disabled &&
      doc.getElementById('scope-note').textContent.includes('Using Worksheet'),
      'An inactive workbook is read-only and its radio remains available for activation')
    const writesBeforeReturn = harness.writes.length
    doc.querySelector('[data-activate-scope]:checked').click()
    assert(harness.writes.length === writesBeforeReturn, 'Clicking the already active radio returns to its scope without saving')
    check('tab', CrosshairSettings.resolve(harness.state, first).options, 'Return to active scope')
    doc.getElementById('scope-global').click()
    const panelState = (open, visible) => panel.stateHost.post({ open, visible })
    panelState(true, false)
    panelState(true, true)
    await tick()
    assert(selectedScope() === 'global', 'Temporarily hiding an open panel preserves its viewed scope')
    const channelReads = harness.contextReads
    for (const open of [false, true]) win.dispatchEvent(new win.MessageEvent('message', {
      source: window,
      data: { type: 'spreadsheet-crosshair:panel-state', open, visible: open },
    }))
    await tick()
    assert(selectedScope() === 'global' && harness.contextReads === channelReads,
      'Window messages cannot replace the current channel protocol')
    panelState(false, false)
    panelState(true, true)
    win.dispatchEvent(new win.Event('focus'))
    await tick()
    assert(selectedScope() === 'tab', 'Reopening selects the active scope even when a focus refresh follows')
    doc.getElementById('scope-global').click()
    harness.state.books[first.bookKey].enabled = false
    harness.storageChanged()
    await switchTo(disabled)
    check('global', harness.state.global, 'Disabled Book and Tab overrides fall back to Global')
    await switchTo(null)
    assert(selectedScope() === 'global' && doc.getElementById('scope-book').disabled &&
      doc.getElementById('scope-tab').disabled, 'Unsupported browser tabs show Global with custom scopes unavailable')
    const unsupportedWrites = harness.writes.length
    doc.querySelector('[data-activate-scope=tab]').dispatchEvent(new win.MouseEvent('click', { bubbles: true }))
    assert(doc.querySelector('[data-activate-scope=book]').disabled && doc.querySelector('[data-activate-scope=tab]').disabled &&
      doc.querySelector('[data-activate-scope=global]').checked && harness.writes.length === unsupportedWrites,
      'Unavailable custom-scope radios cannot activate settings even through a dispatched click')
    harness.state.books[first.bookKey].enabled = true
    harness.storageChanged()
    await switchTo(first, 10)
    check('tab', CrosshairSettings.resolve(harness.state, first).options, 'Returning from an unsupported tab')
    assert(harness.writes.length === 0, 'Following worksheets never writes or enables settings')

    harness.holdContexts = true
    harness.switchTo(second)
    await until(() => harness.contexts.length === 1, 'first delayed worksheet request')
    harness.switchTo(disabled)
    await until(() => harness.contexts.length === 2, 'second delayed worksheet request')
    harness.contexts[1]()
    await tick()
    check('book', CrosshairSettings.resolve(harness.state, disabled).options, 'Rapid worksheet switching')
    doc.getElementById('scope-global').click()
    harness.contexts[0]()
    await tick()
    assert(selectedScope() === 'global',
      'An older context response cannot restore the previous worksheet or scope')
    harness.holdContexts = false

    doc.querySelector('[data-activate-scope]:checked').click()
    selectedGuide.click()
    const opacity = doc.getElementById('selected-opacity')
    opacity.focus()
    await tick()
    harness.holdWrites = true
    opacity.value = '25'
    opacity.dispatchEvent(new Event('input', { bubbles: true }))
    await until(() => harness.saves.length === 1, 'pending settings save')
    await switchTo(first)
    check('tab', CrosshairSettings.resolve(harness.state, first).options, 'Worksheet switch while a focused control is saving')
    harness.saves[0]()
    await tick()
    check('tab', CrosshairSettings.resolve(harness.state, first).options, 'Previous worksheet save completing')
    assert(harness.writes.length === 1 && harness.writes[0].scope === 'book' &&
      harness.writes[0].context.tabKey === disabled.tabKey, 'A pending edit retains its original scope and worksheet')

    harness.holdWrites = false
    const concurrent = await createPanel(first, CrosshairSettings.defaults())
    const concurrentField = name => concurrent.doc.querySelector(`[data-mode="selected"] [data-field="${name}"]`)
    concurrent.doc.getElementById('guide-tab-selected').click()
    concurrent.harness.holdWrites = true
    concurrentField('opacity').value = '40'
    concurrentField('opacity').dispatchEvent(new concurrent.win.Event('input', { bubbles: true }))
    await until(() => concurrent.harness.saves.length === 1, 'delayed save before another panel changes settings')
    CrosshairSettings.update(concurrent.harness.state, 'global', first, 'selected', { hideWhileDragging: false })
    concurrent.harness.storageChanged()
    concurrent.harness.holdWrites = false
    concurrent.harness.saves.shift()()
    await until(() => !concurrentField('hideWhileDragging').checked, 'reconciling another panel change after a save')
    assert(concurrentField('opacity').value === '40' && !concurrentField('hideWhileDragging').checked,
      'Completing a delayed save preserves both the local edit and another panel\'s settings change')

    concurrent.harness.holdWrites = true
    concurrent.harness.holdSettingsReads = true
    concurrentField('opacity').value = '50'
    concurrentField('opacity').dispatchEvent(new concurrent.win.Event('input', { bubbles: true }))
    await until(() => concurrent.harness.saves.length === 1, 'second save awaiting a storage change')
    CrosshairSettings.update(concurrent.harness.state, 'global', first, 'selected', { hideWhileDragging: true })
    concurrent.harness.storageChanged()
    concurrent.harness.holdWrites = false
    concurrent.harness.saves.shift()()
    await until(() => concurrent.harness.settingsReads.length === 1, 'delayed reconciliation read')
    CrosshairSettings.update(concurrent.harness.state, 'global', first, 'selected', { simplifySelections: false })
    concurrent.harness.storageChanged()
    concurrent.harness.holdSettingsReads = false
    concurrent.harness.settingsReads.shift()()
    await tick()
    assert(concurrentField('hideWhileDragging').checked && !concurrentField('simplifySelections').checked,
      'A delayed reconciliation response cannot undo a newer storage notification')

    concurrent.harness.holdWrites = true
    concurrent.harness.holdSettingsReads = true
    concurrentField('opacity').value = '60'
    concurrentField('opacity').dispatchEvent(new concurrent.win.Event('input', { bubbles: true }))
    await until(() => concurrent.harness.saves.length === 1, 'save before editing during reconciliation')
    concurrent.harness.storageChanged()
    concurrent.harness.saves.shift()()
    await until(() => concurrent.harness.settingsReads.length === 1, 'reconciliation read before a new local edit')
    concurrentField('opacity').value = '70'
    concurrentField('opacity').dispatchEvent(new concurrent.win.Event('input', { bubbles: true }))
    await until(() => concurrent.harness.saves.length === 1, 'new local save while reconciliation waits')
    concurrent.harness.holdSettingsReads = false
    concurrent.harness.settingsReads.shift()()
    await tick()
    assert(concurrentField('opacity').value === '70', 'An older reconciliation read cannot replace a newer local edit')
    concurrent.harness.holdWrites = false
    concurrent.harness.saves.shift()()
    await tick()
    assert(concurrent.harness.state.global.selected.opacity === 0.7 && concurrentField('opacity').value === '70',
      'The newer edit remains saved after reconciliation and both responses finish')
    concurrent.frame.remove()

    const profileFor = mode => CrosshairSettings.editor(harness.state, selectedScope(), harness.context)[mode]
    const target = (mode, name) => doc.querySelector(`[data-mode="${mode}"] [data-guide-target="${name}"]`)
    const activate = async (mode, name) => { target(mode, name).click(); await tick() }
    const edit = async (mode, field, value) => {
      doc.getElementById(`guide-tab-${mode}`).click()
      const profile = structuredClone(profileFor(mode))
      const lineMode = ['lines', 'patterned-lines'].includes(profile.style)
      if (field === 'mode') {
        if (value === 'none') {
          if (profile.mode !== 'none') doc.querySelector(`[data-mode="${mode}"] [data-guides-enabled]`).click()
        } else {
          const axes = CrosshairSettings.axes(value)
          if (lineMode) {
            for (const [edge, enabled] of [
              ['above', axes.row && profile.rowPosition !== 'below'], ['below', axes.row && profile.rowPosition !== 'above'],
              ['left', axes.column && profile.columnPosition !== 'right'], ['right', axes.column && profile.columnPosition !== 'left'],
            ].sort((a, b) => Number(b[1]) - Number(a[1]))) {
              if ((target(mode, edge).getAttribute('aria-pressed') === 'true') !== enabled) await activate(mode, edge)
            }
          } else {
            for (const [name, enabled] of [['row-left', axes.row], ['column-top', axes.column]]) {
              if ((target(mode, name).getAttribute('aria-pressed') === 'true') !== enabled) await activate(mode, name)
            }
          }
        }
      } else if (field === 'rowPosition' || field === 'columnPosition') {
        const row = field === 'rowPosition'
        for (const edge of row ? ['above', 'below'] : ['left', 'right']) {
          if ((value === 'both' || value === edge) && target(mode, edge).getAttribute('aria-pressed') !== 'true') await activate(mode, edge)
        }
        for (const edge of row ? ['above', 'below'] : ['left', 'right']) {
          if (value !== 'both' && value !== edge && target(mode, edge).getAttribute('aria-pressed') === 'true') await activate(mode, edge)
        }
      } else if (field === 'style') {
        const newLines = ['lines', 'patterned-lines'].includes(value)
        if (newLines !== lineMode) {
          await activate(mode, newLines ? profile.rowPosition === 'above' ? 'above' : 'below' : 'row-left')
          await edit(mode, 'mode', profile.mode)
          if (newLines) {
            if (CrosshairSettings.axes(profile.mode).row) await edit(mode, 'rowPosition', profile.rowPosition)
            if (CrosshairSettings.axes(profile.mode).column) await edit(mode, 'columnPosition', profile.columnPosition)
          }
        }
        if (newLines) doc.getElementById(`${mode}-line-style-${value === 'patterned-lines' ? 'patterned'
          : profile.contrastOutline ? 'outlined' : 'solid'}`).click()
        else {
          doc.getElementById(`${mode}-fill-style-${value === 'patterned' ? 'checkered' : 'solid'}`).click()
          if (value !== 'patterned') doc.getElementById(`${mode}-border-style-${{ bordered: 'solid', 'patterned-borders': 'patterned' }[value] ?? 'none'}`).click()
        }
      } else if (field === 'colorMode') doc.getElementById(`${mode}-colorMode-${value}`).click()
      else if (field === 'contrastOutline') doc.getElementById(`${mode}-line-style-${value ? 'outlined' : 'solid'}`).click()
      else {
        const input = doc.getElementById(`${mode}-${field}`)
        if (input.type === 'checkbox') input.checked = value
        else input.value = value
        input.dispatchEvent(new Event('input', { bubbles: true }))
      }
      await tick()
    }
    for (const [mode, rowPosition, columnPosition] of [
      ['selected', 'below', 'left'], ['hovered', 'above', 'right'],
    ]) {
      await edit(mode, 'mode', 'crosshair')
      await edit(mode, 'style', 'lines')
      await edit(mode, 'rowPosition', rowPosition)
      await edit(mode, 'columnPosition', columnPosition)
      await edit(mode, 'thickness', mode === 'selected' ? 2 : 3)
    }
    let options = CrosshairSettings.resolve(harness.state, first).options
    assert(options.selected.thickness === 2 && options.hovered.thickness === 3 &&
      doc.getElementById('selected-thickness').value === '2' && doc.getElementById('hovered-thickness').value === '3',
      'Selected and Hovered save independent integer line thicknesses')
    assert(options.selected.rowPosition === 'below' && options.selected.columnPosition === 'left' &&
      options.hovered.rowPosition === 'above' && options.hovered.columnPosition === 'right',
      'Selected and Hovered save independent row/column combinations')
    check('tab', options, 'Independent crosshair line positions')
    await edit('hovered', 'contrastOutline', true)
    options = CrosshairSettings.resolve(harness.state, first).options
    assert(options.hovered.contrastOutline && !options.selected.contrastOutline,
      'Contrast outlines save independently for Hovered and Selected')
    const customOpacity = options.hovered.opacity
    await edit('hovered', 'colorMode', 'balanced')
    assert(!doc.getElementById('hovered-opacity').disabled &&
      Number(doc.getElementById('hovered-opacity').value) === Math.round(customOpacity * 100) &&
      !doc.getElementById('hovered-line-style-outlined').disabled,
      'Blend keeps the adjustable opacity and contrast outline')
    check('tab', CrosshairSettings.resolve(harness.state, first).options, 'Blend settings')
    await edit('hovered', 'colorMode', 'balance')
    await edit('hovered', 'opacity', '35')
    assert(!doc.getElementById('hovered-opacity').disabled &&
      doc.querySelector('[data-mode="hovered"] [data-opacity-label]').textContent === 'Effect strength' &&
      doc.querySelector('[data-mode="hovered"] .blend-hint').textContent.includes('red, green and blue') &&
      doc.querySelector('[data-mode="hovered"] .blend-hint').textContent.includes('on screen'),
      'Balance exposes its adjustable effect strength')
    doc.querySelector('[data-mode="hovered"] .color-presets button[data-color="#ec0ed6"]').click()
    await tick()
    assert(CrosshairSettings.resolve(harness.state, first).options.hovered.color === '#ec0ed6',
      'Balance can choose its hue using the quick-colour swatches')
    check('tab', CrosshairSettings.resolve(harness.state, first).options, 'Balance settings')
    assert(!doc.getElementById('hovered-line-style-outlined').disabled &&
      doc.getElementById('hovered-line-style-outlined').checked &&
      !doc.querySelector('[data-mode="hovered"] .outline-hint').hidden,
      'Balance retains the Outlined selection and explains its black-and-white rim')
    await edit('hovered', 'contrastOutline', false)
    assert(!CrosshairSettings.resolve(harness.state, first).options.hovered.contrastOutline,
      'Balance can switch back to solid lines')
    await edit('hovered', 'contrastOutline', true)
    assert(CrosshairSettings.resolve(harness.state, first).options.hovered.contrastOutline &&
      CrosshairSettings.resolve(harness.state, first).options.hovered.colorMode === 'balance' &&
      CrosshairSettings.resolve(harness.state, first).options.hovered.opacity === 0.35,
      'Balance can enable Outlined without changing colour mode or effect strength')
    await edit('hovered', 'opacity', '50')
    await edit('hovered', 'colorMode', 'custom')
    assert(!doc.getElementById('hovered-opacity').disabled &&
      Number(doc.getElementById('hovered-opacity').value) === 50 &&
      doc.getElementById('hovered-line-style-outlined').checked &&
      !doc.querySelector('[data-mode="hovered"] .custom-color').hidden &&
      doc.getElementById('hovered-color').value.replace(/^#/, '').toLowerCase() === 'ec0ed6',
      'Returning to Overlay retains the colour, edited opacity, and outline')
    for (const mode of ['row', 'column', 'none']) {
      await edit('selected', 'mode', mode)
      check('tab', CrosshairSettings.resolve(harness.state, first).options, `Selected ${mode} control visibility`)
    }
    await edit('selected', 'mode', 'crosshair')
    await edit('selected', 'style', 'highlight')
    check('tab', CrosshairSettings.resolve(harness.state, first).options, 'Highlight hides line position controls')
    await edit('selected', 'style', 'bordered')
    check('tab', CrosshairSettings.resolve(harness.state, first).options, 'Highlight with solid borders hides line position and thickness controls')
    assert(doc.querySelector('[data-mode="selected"] [data-hint="style"]').textContent.includes('black-and-white'),
      'Highlight with solid borders explains its independent opaque border')
    await edit('selected', 'style', 'lines')
    await edit('selected', 'rowPosition', 'both')
    await edit('selected', 'columnPosition', 'both')
    options = CrosshairSettings.resolve(harness.state, first).options
    check('tab', options, 'Both provides the row and column outline')
    assert(options.hovered.rowPosition === 'above' && options.hovered.columnPosition === 'right',
      'Changing Selected outlines leaves Hovered line positions unchanged')
    await edit('selected', 'style', 'patterned-lines')
    await edit('selected', 'patternSpacing', '18')
    options = CrosshairSettings.resolve(harness.state, first).options
    check('tab', options, 'Patterned Lines with custom spacing')
    assert(options.selected.style === 'patterned-lines' && options.selected.patternSpacing === 18 &&
      options.hovered.style === 'lines' && options.hovered.patternSpacing === 16,
      'Pattern controls save independently for Selected and Hovered')
    await edit('selected', 'style', 'patterned-borders')
    check('tab', CrosshairSettings.resolve(harness.state, first).options, 'Highlight with patterned borders retains fill colour controls')
    await edit('selected', 'style', 'bordered')
    check('tab', CrosshairSettings.resolve(harness.state, first).options, 'Highlight with solid borders hides pattern spacing')
    await edit('selected', 'style', 'patterned')
    await edit('selected', 'patternSpacing', '24')
    await edit('selected', 'opacity', '40')
    options = CrosshairSettings.resolve(harness.state, first).options
    check('tab', options, 'Checkered highlight controls')
    assert(doc.querySelector('[data-mode="selected"] [data-opacity-label]').textContent === 'Opacity' &&
      doc.querySelector('[data-mode="selected"] [data-hint="style"]').textContent.toLowerCase().includes('black-and-white'),
      'Checkered highlights explain their fixed neutral colours and adjustable opacity')
    assert(doc.querySelector('[data-mode="selected"] [data-pattern-spacing-label]').textContent === 'Pattern size' &&
      doc.querySelector('[data-mode="selected"] [data-output="patternSpacing"]').textContent === '24 px',
      'Checker size has its own label and preserves the live size output')
    await edit('selected', 'style', 'lines')
    check('tab', CrosshairSettings.resolve(harness.state, first).options, 'Returning to solid lines restores the saved colour controls')
    assert(doc.querySelector('[data-mode="selected"] [data-pattern-spacing-label]').textContent === 'Pattern spacing',
      'Line patterns retain the spacing label')

    const selectedCard = doc.querySelector('[data-mode="selected"]')
    const diagram = selectedCard.querySelector('.guide-diagram')
    const switchGuides = selectedCard.querySelector('[data-guides-enabled]')
    assert(!doc.querySelector('.mode-options, .row-position-field, .column-position-field, [data-field="style"]'),
      'The diagram and style groups replace the separate direction, position, and appearance selectors')
    const hoverBeforeDiagram = JSON.stringify(profileFor('hovered'))
    const globalBeforeDiagram = JSON.stringify(harness.state.global)
    const edges = ['above', 'below', 'left', 'right']
    const chooseEdges = async names => {
      for (const edge of edges) {
        if ((target('selected', edge).getAttribute('aria-pressed') === 'true') !== names.includes(edge)) await activate('selected', edge)
      }
    }
    for (let mask = 0; mask < 16; mask++) {
      const expected = edges.filter((_, bit) => mask & (1 << bit))
      await chooseEdges(expected)
      const saved = profileFor('selected')
      const painted = [...diagram.querySelectorAll('.selected-guides [data-line]')].map(path => path.dataset.line).sort()
      assert(JSON.stringify(painted) === JSON.stringify([...expected].sort()),
        `Diagram clicks save and paint line combination ${mask}`)
      assert(saved.mode === CrosshairSettings.mode(Boolean(mask & 3), Boolean(mask & 12)),
        `Line combination ${mask} uses the corresponding row and column directions`)
    }
    await chooseEdges(['above'])
    assert(target('selected', 'above-left').getAttribute('aria-pressed') === 'mixed',
      'An intersection describes a partially selected pair')
    await activate('selected', 'above-left')
    assert(profileFor('selected').mode === 'crosshair' && profileFor('selected').columnPosition === 'left' &&
      target('selected', 'above-left').getAttribute('aria-pressed') === 'true',
      'Clicking a partially selected intersection enables both lines')
    await activate('selected', 'above-left')
    assert(profileFor('selected').mode === 'none', 'Clicking a fully selected intersection disables both lines')

    await activate('selected', 'below-right')
    const remembered = structuredClone(profileFor('selected'))
    const scrollport = doc.getElementById('panel-scroll')
    const previousFrameHeight = panel.frame.style.height
    panel.frame.style.height = '520px'
    scrollport.scrollTop = 100
    const beforeGuideOffScroll = scrollport.scrollTop
    const beforeGuideOffHeight = doc.getElementById('panel-content').getBoundingClientRect().height
    assert(beforeGuideOffScroll > 0, 'The guide-off regression starts in a scrolled panel')
    switchGuides.click()
    await tick()
    assert(profileFor('selected').mode === 'none' && profileFor('selected').lastMode === remembered.mode &&
      selectedCard.querySelector('.appearance').getAttribute('aria-disabled') === 'true' &&
      !selectedCard.querySelector('.appearance').hidden,
      'Guides Off preserves the selection and leaves the additional controls visible but disabled')
    assert(scrollport.scrollTop === beforeGuideOffScroll &&
      doc.getElementById('panel-content').getBoundingClientRect().height === beforeGuideOffHeight,
      'Turning off the last guide preserves panel content height and scroll position')
    panel.frame.style.height = previousFrameHeight
    const restoredPanel = await createPanel(first, harness.state)
    restoredPanel.doc.getElementById('guide-tab-selected').click()
    restoredPanel.doc.querySelector('[data-mode="selected"] [data-guides-enabled]').click()
    await tick()
    const restoredProfile = CrosshairSettings.resolve(restoredPanel.harness.state, first).options.selected
    assert(JSON.stringify(restoredProfile) === JSON.stringify(remembered),
      'Turning guides back on after reopening restores the complete saved profile')
    restoredPanel.frame.remove()
    switchGuides.click()
    await tick()

    await chooseEdges(['below'])
    scrollport.scrollTop = 100
    const beforeLastEdgeScroll = scrollport.scrollTop
    const beforeLastEdgeHeight = doc.getElementById('panel-content').getBoundingClientRect().height
    await activate('selected', 'below')
    assert(profileFor('selected').mode === 'none' && beforeLastEdgeScroll > 0 &&
      scrollport.scrollTop === beforeLastEdgeScroll &&
      doc.getElementById('panel-content').getBoundingClientRect().height === beforeLastEdgeHeight,
      'Deselecting the final diagram edge preserves scroll position and panel content height')
    await chooseEdges(['below', 'right'])

    const beforePreview = JSON.stringify(harness.state)
    const writesBeforePreview = harness.writes.length
    const selectedDrawing = diagram.querySelector('.selected-guides').innerHTML
    for (const button of diagram.querySelectorAll('[data-guide-target]')) {
      button.dispatchEvent(new win.PointerEvent('pointerenter', { pointerType: 'mouse' }))
      const name = button.dataset.guideTarget
      assert(diagram.dataset.preview === name && diagram.querySelector('.preview-guides').childElementCount > 0,
        `Hovering ${name} shows a temporary preview`)
      assert(diagram.querySelector('.selected-guides').innerHTML === selectedDrawing,
        `Hovering ${name} preserves the saved drawing`)
      button.dispatchEvent(new win.PointerEvent('pointerleave', { pointerType: 'mouse' }))
      assert(diagram.dataset.preview === '' && diagram.querySelector('.preview-guides').childElementCount === 0,
        `Leaving ${name} clears its temporary preview`)
    }
    target('selected', 'above-left').focus()
    assert(diagram.dataset.preview === 'above-left' && diagram.querySelectorAll('.preview-guides [data-line]').length === 2,
      'Keyboard focus previews both lines at an intersection')
    target('selected', 'above-left').blur()
    assert(harness.writes.length === writesBeforePreview && JSON.stringify(harness.state) === beforePreview,
      'Pointer and keyboard previews never save or change settings')

    diagram.scrollIntoView({ block: 'center' })
    const bounds = diagram.getBoundingClientRect()
    for (const [name, x, y] of [
      ['above', 0.5, 1 / 3], ['below', 0.5, 2 / 3], ['left', 1 / 3, 0.5], ['right', 2 / 3, 0.5],
      ['above-left', 1 / 3, 1 / 3], ['above-right', 2 / 3, 1 / 3],
      ['below-left', 1 / 3, 2 / 3], ['below-right', 2 / 3, 2 / 3],
      ['row-left', 1 / 6, 0.5], ['row-right', 5 / 6, 0.5],
      ['column-top', 0.5, 1 / 6], ['column-bottom', 0.5, 5 / 6], ['crosshair', 0.5, 0.5],
    ]) {
      assert(doc.elementFromPoint(bounds.left + bounds.width * x, bounds.top + bounds.height * y)
        ?.closest('[data-guide-target]')?.dataset.guideTarget === name,
      `The ${name} area receives pointer events without overlapping another target`)
    }
    const beforeFillClick = harness.writes.length
    await activate('selected', 'row-left')
    assert(profileFor('selected').style === 'highlight' && profileFor('selected').mode === 'row' &&
      harness.writes.length === beforeFillClick + 1 && !diagram.querySelector('.selected-guides [data-line]') &&
      diagram.querySelector('.selected-guides [data-fill="row"]'),
      'Clicking a fill switches from lines in one save and draws only the chosen fill')
    assert(target('selected', 'row-right').getAttribute('aria-pressed') === 'true',
      'Both row targets reflect the same row selection')
    await activate('selected', 'crosshair')
    assert(profileFor('selected').mode === 'crosshair', 'The centre completes a partially selected highlight crosshair')
    await activate('selected', 'crosshair')
    assert(profileFor('selected').mode === 'none', 'The centre disables a fully selected highlight crosshair')
    await activate('selected', 'column-bottom')
    assert(profileFor('selected').mode === 'column' && target('selected', 'column-top').getAttribute('aria-pressed') === 'true',
      'Both column targets reflect the same column selection')
    await activate('selected', 'above-left')
    assert(profileFor('selected').style === 'lines' && profileFor('selected').mode === 'crosshair' &&
      !diagram.querySelector('.selected-guides [data-fill]') && diagram.querySelector('.selected-guides [data-line="above"]') &&
      diagram.querySelector('.selected-guides [data-line="left"]'),
      'Clicking an intersection switches from highlights to the corresponding lines')
    assert(JSON.stringify(profileFor('hovered')) === hoverBeforeDiagram && JSON.stringify(harness.state.global) === globalBeforeDiagram,
      'Diagram edits leave the other guide and parent scope unchanged')

    await edit('selected', 'mode', 'none')
    await edit('selected', 'mode', 'row')
    harness.holdWrites = true
    harness.saves = []
    target('selected', 'below').click()
    target('selected', 'right').click()
    await until(() => harness.saves.length === 2, 'two rapid diagram saves')
    const afterRapidEdits = JSON.stringify(profileFor('selected'))
    harness.saves[1]()
    await tick()
    harness.saves[0]()
    await tick()
    assert(JSON.stringify(profileFor('selected')) === afterRapidEdits &&
      target('selected', 'below').getAttribute('aria-pressed') === 'true' &&
      target('selected', 'right').getAttribute('aria-pressed') === 'true',
      'Rapid clicks retain both changes when save responses finish out of order')
    harness.holdWrites = false

    await edit('selected', 'colorMode', 'custom')
    const colorInput = doc.getElementById('selected-color')
    const colorButton = colorInput.previousElementSibling
    const colorPicker = doc.getElementById('clr-picker')
    const customHex = '#345678'
    colorButton.click()
    assert(colorPicker.classList.contains('clr-open') && colorButton.getAttribute('aria-expanded') === 'true' &&
      win.getComputedStyle(doc.getElementById('clr-alpha-slider').parentElement).display === 'none',
      'The preview button opens Coloris without a duplicate opacity control')
    const pickerInput = doc.getElementById('clr-color-value')
    pickerInput.value = customHex
    pickerInput.dispatchEvent(new Event('change', { bubbles: true }))
    await tick()
    assert(CrosshairSettings.resolve(harness.state, first).options.selected.color === customHex &&
      colorInput.value === customHex && colorInput.closest('.clr-field').style.color === 'rgb(52, 86, 120)',
      'A precise hex edit in Coloris saves immediately and updates the colour preview')
    pickerInput.dispatchEvent(new win.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    await tick()
    assert(!colorPicker.classList.contains('clr-open') && colorButton.getAttribute('aria-expanded') === 'false' &&
      CrosshairSettings.resolve(harness.state, first).options.selected.color === customHex,
      'Escape closes the picker and keeps the colour that was previewed and saved')
    colorButton.click()
    const writesBeforeInvalidPicker = harness.writes.length
    pickerInput.value = '#zzzzzz'
    pickerInput.dispatchEvent(new Event('change', { bubbles: true }))
    assert(harness.writes.length === writesBeforeInvalidPicker && pickerInput.value === customHex && colorInput.value === customHex,
      'Invalid hex in the picker keeps the last valid colour instead of saving black')
    harness.state.tabs[CrosshairSettings.target('tab', first)].options.selected.color = '#778899'
    harness.storageChanged()
    await tick()
    assert(!colorPicker.classList.contains('clr-open') && colorInput.value === '#778899' &&
      harness.writes.length === writesBeforeInvalidPicker,
      'An external colour change closes the stale picker and updates the preview without another save')
    await edit('selected', 'color', '#abc')
    colorInput.dispatchEvent(new Event('change', { bubbles: true }))
    assert(colorInput.value === '#aabbcc', 'The hex field accepts and normalizes shorthand colours')
    const writesBeforeInvalid = harness.writes.length
    await edit('selected', 'color', '#zzzzzz')
    colorInput.dispatchEvent(new Event('change', { bubbles: true }))
    assert(harness.writes.length === writesBeforeInvalid && colorInput.value === '#aabbcc',
      'Invalid hex text never overwrites the saved colour and restores the last valid value')
    const preset = doc.querySelector('[data-mode="selected"] .color-presets button[data-color="#0e65eb"]')
    preset.click()
    await tick()
    assert(preset.getAttribute('aria-pressed') === 'true' &&
      doc.querySelectorAll('[data-mode="selected"] .color-presets button[aria-pressed="true"]').length === 1,
      'Quick colours display one selected swatch')
    await edit('selected', 'colorMode', 'balanced')
    const hueInput = doc.getElementById('selected-hue')
    const opacityBeforeHue = CrosshairSettings.resolve(harness.state, first).options.selected.opacity
    hueInput.value = '120'
    hueInput.dispatchEvent(new Event('input', { bubbles: true }))
    await tick()
    assert(CrosshairSettings.resolve(harness.state, first).options.selected.color === '#00ff00' &&
      CrosshairSettings.resolve(harness.state, first).options.selected.opacity === opacityBeforeHue &&
      hueInput.getAttribute('aria-valuetext') === '120 degrees' &&
      doc.querySelector('[data-mode="selected"] [data-output="hue"]').value === '120°',
      'The hue slider saves the chosen tint, describes its value, and preserves opacity')
    await edit('selected', 'colorMode', 'balance')
    assert(hueInput.value === '120', 'Blend and Balance share the same saved hue')
    hueInput.focus()
    harness.state.tabs[CrosshairSettings.target('tab', first)].options.selected.color = '#808080'
    harness.storageChanged()
    await tick()
    assert(hueInput.value === '260', 'A focused hue slider follows external colour changes and matches the renderer\'s neutral-colour fallback')
    hueInput.value = '120'
    hueInput.dispatchEvent(new Event('input', { bubbles: true }))
    await tick()
    await edit('selected', 'colorMode', 'custom')
    assert(colorInput.value === '#00ff00', 'Returning to Overlay exposes the saved colour in the full picker')
    colorButton.click()
    hoveredGuide.click()
    assert(!colorPicker.classList.contains('clr-open'), 'Switching guides closes the picker')
    selectedGuide.click()
    colorButton.click()
    await switchTo(second)
    assert(!colorPicker.classList.contains('clr-open') &&
      doc.getElementById('selected-color').value === CrosshairSettings.resolve(harness.state, second).options.selected.color,
      'Switching worksheets closes the picker and displays the new worksheet colour')
    await switchTo(first)

    const chooseScope = async targetScope => {
      doc.querySelector(`[data-activate-scope=${targetScope}]`).click()
      await tick()
    }
    const savedTab = JSON.stringify(CrosshairSettings.record(harness.state, 'tab', first).options)
    const savedBook = JSON.stringify(CrosshairSettings.record(harness.state, 'book', first).options)
    const beforeActivation = harness.writes.length
    await chooseScope('book')
    const activation = harness.writes.at(-1)
    assert(harness.writes.length === beforeActivation + 1 && activation.type === 'settings:scope' &&
      activation.scope === 'book' && activation.context.tabKey === first.tabKey,
      'A radio selects the scope with one frame-bound settings operation')
    check('book', CrosshairSettings.record(harness.state, 'book', first).options, 'Activate Workbook over a worksheet override')
    assert(JSON.stringify(CrosshairSettings.record(harness.state, 'tab', first).options) === savedTab,
      'Activating Workbook keeps the worksheet custom values')
    harness.state.books[first.bookKey].options.selected.color = '#2ad5d5'
    harness.state.global.hovered.opacity = 0.54
    harness.storageChanged()
    await tick()
    await chooseScope('tab')
    assert(JSON.stringify(CrosshairSettings.resolve(harness.state, first).options) === savedTab,
      'Reactivating Worksheet restores its saved values after parent settings change')
    check('tab', CrosshairSettings.resolve(harness.state, first).options, 'Restore Worksheet preset')
    doc.getElementById('scope-book').click()
    assert(doc.querySelector('[data-mode=selected]').disabled && doc.getElementById('selected-color').value === '#2ad5d5',
      'Viewing Workbook exposes its saved values without activating it')
    await chooseScope('global')
    assert(!CrosshairSettings.record(harness.state, 'tab', first).enabled &&
      !CrosshairSettings.record(harness.state, 'book', first).enabled &&
      JSON.stringify(CrosshairSettings.record(harness.state, 'tab', first).options) === savedTab,
      'Choosing Global disables the current overrides while preserving their custom values')
    check('global', harness.state.global, 'Activate Global')
    await chooseScope('book')
    assert(CrosshairSettings.resolve(harness.state, first).options.selected.color === '#2ad5d5',
      'Reactivating Workbook restores its saved colour instead of copying Global again')
    const freshContext = { ...first, tabKey: 'fresh-ui-sheet' }
    await switchTo(freshContext)
    const parentPreset = JSON.stringify(CrosshairSettings.resolve(harness.state, freshContext).options)
    await chooseScope('tab')
    assert(JSON.stringify(CrosshairSettings.resolve(harness.state, freshContext).options) === parentPreset,
      'First worksheet activation copies both guide profiles from the inherited parent')
    await switchTo(first)
    await chooseScope('tab')
    const beforeViewKeys = harness.writes.length
    doc.getElementById('scope-tab').dispatchEvent(new win.KeyboardEvent('keydown', { key: 'Home', bubbles: true }))
    assert(selectedScope() === 'global' && harness.writes.length === beforeViewKeys &&
      doc.querySelector('[data-activate-scope=tab]').checked, 'Scope-name arrow navigation only changes the view')
    const tabRadio = doc.querySelector('[data-activate-scope=tab]')
    tabRadio.dispatchEvent(new win.KeyboardEvent('keydown', { key: 'Home', bubbles: true }))
    await tick()
    assert(selectedScope() === 'global' && doc.querySelector('[data-activate-scope=global]').checked &&
      doc.activeElement.dataset.activateScope === 'global', 'Radio navigation activates and focuses Global')
    doc.querySelector('[data-activate-scope=global]').dispatchEvent(new win.KeyboardEvent('keydown', { key: 'End', bubbles: true }))
    await tick()
    assert(selectedScope() === 'tab' && tabRadio.checked && doc.activeElement === tabRadio &&
      JSON.stringify(CrosshairSettings.resolve(harness.state, first).options) === savedTab,
      'Radio navigation restores Worksheet settings and keeps the selected circle focused')
    assert(savedBook !== JSON.stringify(CrosshairSettings.record(harness.state, 'book', first).options),
      'The test retains its separate parent edit across all scope switches')
    const reopened = await createPanel(first)
    assert(reopened.doc.querySelector('[data-scope][aria-pressed="true"]').dataset.scope === 'tab',
      'Opening the panel selects the current worksheet override')
    reopened.frame.remove()

    const delayed = await createPanel(first, CrosshairSettings.defaults())
    delayed.harness.holdWrites = true
    delayed.doc.querySelector('[data-activate-scope=book]').click()
    await until(() => delayed.harness.saves.length === 1, 'delayed scope activation')
    delayed.harness.context = other
    delayed.stateHost.post({ open: true, visible: true })
    await until(() => delayed.doc.querySelector('[data-scope][aria-pressed=true]')?.dataset.scope === 'global',
      'worksheet switch during a scope activation')
    delayed.harness.saves[0]()
    await tick()
    assert(delayed.doc.querySelector('[data-activate-scope=global]').checked &&
      delayed.doc.getElementById('scope-global').getAttribute('aria-pressed') === 'true' &&
      delayed.harness.writes[0].context.bookKey === first.bookKey,
      'A delayed activation keeps its original workbook and cannot restore a previous worksheet view')
    delayed.harness.holdWrites = false
    delayed.harness.failWrites = true
    delayed.doc.querySelector('[data-activate-scope=tab]').click()
    await until(() => !delayed.doc.getElementById('error').hidden &&
      delayed.doc.querySelector('[data-activate-scope=global]').checked, 'failed activation rollback')
    assert(delayed.doc.querySelector('[data-mode=selected]').disabled &&
      CrosshairSettings.resolve(delayed.harness.state, other).scope === 'global',
      'A failed activation restores the saved radio and keeps the inactive view read-only')
    delayed.harness.failWrites = false
    delayed.doc.querySelector('[data-activate-scope=tab]').click()
    await tick()
    assert(delayed.doc.querySelector('[data-activate-scope=tab]').checked && delayed.doc.getElementById('error').hidden,
      'Scope activation can recover after a storage failure')
    delayed.frame.remove()

    const visibilityState = structuredClone(harness.state)
    CrosshairSettings.update(visibilityState, 'tab', first, 'selected', {
      mode: 'crosshair', style: 'lines', color: '#ffffff', opacity: 0,
      rowPosition: 'both', columnPosition: 'both', thickness: 1, patternSpacing: 32,
    })
    const fixed = await createPanel(first, visibilityState)
    fixed.doc.getElementById('guide-tab-selected').click()
    const fixedCard = fixed.doc.querySelector('[data-mode="selected"]')
    const drawing = fixedCard.querySelector('.selected-guides')
    const showFixed = async patch => {
      CrosshairSettings.update(fixed.harness.state, 'tab', first, 'selected', patch)
      fixed.harness.storageChanged()
      await tick()
    }
    for (const patch of [
      { style: 'lines', opacity: 0, thickness: 1, contrastOutline: false },
      { style: 'lines', opacity: 0.01, thickness: 10, contrastOutline: true },
      { style: 'patterned-lines', opacity: 0, thickness: 10, patternSpacing: 32 },
    ]) {
      await showFixed(patch)
      const paths = [...drawing.querySelectorAll('[data-line]')]
      assert(paths.length === 4 && drawing.getAttribute('opacity') === '1' &&
        paths.every(path => path.getAttribute('stroke') === '#000000' && path.getAttribute('stroke-width') === '5') &&
        drawing.childElementCount === 4,
        'Selected lines stay solid black, fully opaque, and 5px thick regardless of their real appearance')
    }
    const lineTarget = fixedCard.querySelector('[data-guide-target="above"]')
    lineTarget.dispatchEvent(new fixed.win.PointerEvent('pointerenter', { pointerType: 'mouse' }))
    assert(fixedCard.querySelector('.preview-guides [data-line]').getAttribute('stroke-width') === '3' &&
      drawing.querySelector('[data-line]').getAttribute('stroke-width') === '5',
      'The temporary hover line remains thinner than a selected line')
    lineTarget.dispatchEvent(new fixed.win.PointerEvent('pointerleave', { pointerType: 'mouse' }))
    for (const style of ['highlight', 'bordered', 'patterned-borders']) {
      for (const mode of ['row', 'column', 'crosshair']) {
        await showFixed({ style, mode, color: '#ffffff', opacity: 0 })
        const fill = drawing.querySelector('[data-fill]')
        assert(fill?.dataset.fill === mode && fill.getAttribute('fill') === '#38759b' &&
          (fill.getAttribute('opacity') ?? drawing.getAttribute('opacity')) === '0.5',
          `${style} ${mode} stays visible using the fixed blue overlay at 50% opacity`)
        assert(drawing.querySelectorAll('path[fill="none"]').length === (style === 'highlight' ? 0 : 2),
          `${style} retains its chosen highlight border style in the selector`)
      }
    }
    for (const opacity of [0, 0.9]) {
      await showFixed({ style: 'patterned', opacity, patternSpacing: 32 })
      const pattern = fixedCard.querySelector('[data-pattern="checks"]')
      assert(drawing.querySelector('[data-fill]').getAttribute('fill') === `url(#${pattern.id})` &&
        drawing.getAttribute('opacity') === '0.3' && pattern.getAttribute('width') === '12' && pattern.getAttribute('height') === '12',
        'Checkered highlights use fixed 30% opacity and a 12px pattern independently of real settings')
    }
    for (const width of [340, 260]) {
      fixed.frame.style.width = `${width}px`
      await tick()
      for (const option of fixed.doc.querySelectorAll('.scope-option')) {
        const button = option.querySelector('button')
        const radio = option.querySelector('input')
        const bounds = option.getBoundingClientRect()
        const name = button.getBoundingClientRect()
        const circle = radio.getBoundingClientRect()
        assert(bounds.left >= 0 && bounds.right <= width && button.scrollWidth <= button.clientWidth + 1 &&
          (name.right <= circle.left || name.bottom <= circle.top),
          `Scope name and radio remain separate without clipping in a ${width}px panel`)
      }
      const pattern = fixedCard.querySelector('[data-pattern="checks"]')
      const patternScale = pattern.patternTransform.baseVal.consolidate().matrix
      const screenScale = pattern.ownerSVGElement.getScreenCTM()
      assert(Math.abs(pattern.width.baseVal.value * patternScale.a * screenScale.a - 12) < 0.01 &&
        Math.abs(pattern.height.baseVal.value * patternScale.d * screenScale.d - 12) < 0.01,
        `Checker tiles remain 12 screen pixels in a ${width}px panel`)
    }
    const realProfile = CrosshairSettings.resolve(fixed.harness.state, first).options.selected
    assert(realProfile.color === '#ffffff' && realProfile.opacity === 0.9 && realProfile.patternSpacing === 32 &&
      fixed.harness.writes.length === 0,
      'Fixed selector styles do not overwrite or save the actual spreadsheet guide settings')
    const strength = fixed.doc.getElementById('selected-areaStrength')
    const strengthOutput = fixedCard.querySelector('[data-output="areaStrength"]')
    assert(strength.value === '40' && strengthOutput.textContent === '40%' &&
      strength.labels[0].textContent.includes('Selected area strength'),
      'Selected highlights have a labelled strength slider that defaults to 40%')
    strength.value = '25'
    strength.dispatchEvent(new fixed.win.Event('input', { bubbles: true }))
    await tick()
    assert(CrosshairSettings.resolve(fixed.harness.state, first).options.selected.areaStrength === 0.25 &&
      fixed.harness.state.global.selected.areaStrength === 0.4 && strengthOutput.textContent === '25%',
      'The slider saves the percentage to the active worksheet scope')
    assert(drawing.childElementCount === 2 && drawing.lastElementChild.getAttribute('opacity') === '0.25',
      'The selector diagram dims its center as the slider changes')
    await showFixed({ style: 'lines' })
    assert(strength.closest('.area-strength-field').hidden, 'The strength slider is hidden for Selected lines')
    await showFixed({ style: 'highlight' })
    assert(!strength.closest('.area-strength-field').hidden && strength.value === '25',
      'Switching back to highlights restores the saved selection strength')
    fixed.doc.getElementById('guide-tab-hovered').click()
    const hoverStrength = fixed.doc.getElementById('hovered-areaStrength')
    const hoverField = hoverStrength.closest('.area-strength-field')
    assert(hoverField.hidden && hoverStrength.labels[0].textContent.includes('Hovered area strength') &&
      hoverStrength.getAttribute('aria-describedby') !== strength.getAttribute('aria-describedby'),
      'The Hovered slider has its own accessible label and is hidden for lines')
    fixed.doc.querySelector('[data-mode="hovered"] [data-guide-target="row-left"]').click()
    await tick()
    assert(!hoverField.hidden && hoverStrength.value === '40' && hoverField.querySelector('output').textContent === '40%',
      'Hovered highlights display 40% center strength when enabled')
    hoverStrength.value = '60'
    hoverStrength.dispatchEvent(new fixed.win.Event('input', { bubbles: true }))
    await tick()
    const scoped = CrosshairSettings.resolve(fixed.harness.state, first).options
    assert(scoped.hovered.areaStrength === 0.6 && scoped.selected.areaStrength === 0.25 &&
      fixed.harness.state.global.hovered.areaStrength === 0.4 && hoverField.querySelector('output').textContent === '60%',
      'The Hovered slider updates only the Hovered profile for the active worksheet')
    await showFixed({ mode: 'none' })
    assert(drawing.childElementCount === 0, 'Fixed selection styles still disappear when Guides is switched off')
    fixed.doc.getElementById('reset-all').click()
    await tick()
    assert(JSON.stringify(fixed.harness.state) === JSON.stringify(CrosshairSettings.defaults()) &&
      fixed.doc.getElementById('scope-global').getAttribute('aria-pressed') === 'true',
      'Reset settings restores guide defaults and returns to the Global scope')
    fixed.frame.remove()
    const cryptpadContext = { provider: 'cryptpad', panel: 'popup', bookKey: 'cryptpad:sha256:opaque-document',
      bookName: 'Private budget', tabKey: 'sheet:7', tabName: 'January' }
    const popup = await createPanel(cryptpadContext, CrosshairSettings.defaults(), {
      popup: true, frameWidth: 407, frameHeight: 369,
    })
    assert(popup.harness.initialSize.width === 340 && popup.harness.initialSize.height === 600 &&
      popup.harness.initialSize.minWidth === '340px',
      'A temporary square viewport still requests a 340 by 600 native popup from its body')
    popup.frame.style.width = '340px'
    popup.frame.style.height = '600px'
    await until(() => popup.doc.body.getBoundingClientRect().height === 600, 'settings popup reaches its preferred height')
    await new Promise(resolve => setTimeout(resolve, 200))
    assert(popup.doc.documentElement.classList.contains('toolbar-panel') &&
      popup.doc.body.getBoundingClientRect().width === 340 && popup.doc.body.getBoundingClientRect().height === 600,
      'CryptPad settings fit a native 340 by 600 toolbar popup')
    assert(popup.win.getComputedStyle(popup.doc.querySelector('.drag-grip')).display === 'none' &&
      popup.win.getComputedStyle(popup.doc.getElementById('panel-drag')).cursor === 'default',
      'The native popup does not offer a nonfunctional drag handle')
    popup.doc.getElementById('guide-tab-selected').click()
    popup.doc.querySelector('[data-mode="selected"] [data-guides-enabled]').click()
    await tick()
    assert(popup.harness.writes.some(write => write.type === 'settings:update' && write.context.bookKey === cryptpadContext.bookKey),
      'The native popup saves guide edits to its owning CryptPad workbook context')
    popup.frame.style.height = '420px'
    await until(() => popup.doc.body.getBoundingClientRect().height === 420, 'settings popup fits its available height')
    popup.doc.getElementById('panel-close').click()
    assert(popup.harness.closed === true, 'Close dismisses the native popup')
    popup.harness.closed = false
    popup.doc.dispatchEvent(new popup.win.KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }))
    assert(popup.harness.closed === true, 'Escape dismisses the native popup when no picker is open')
    popup.frame.remove()
    const popupMemory = window.popupSessionMemory = { items: {}, holdReads: false, reads: [], fail: false }
    const popupOptions = { popup: true, sessionMemory: true, frameHeight: 420 }
    const openPrivate = identity => createPanel(cryptpadContext, CrosshairSettings.defaults(),
      { ...popupOptions, privateEditor: true, popupIdentity: identity })
    const privatePopup = await openPrivate('temporary-sheet')
    await until(() => privatePopup.doc.body.getBoundingClientRect().height === 420, 'private popup fit')
    privatePopup.doc.getElementById('guide-tab-selected').click()
    privatePopup.doc.getElementById('selected-opacity').scrollIntoView({ block: 'start' })
    const viewKey = 'crosshairPopupView:10'
    await until(() => popupMemory.items[viewKey]?.scrollTop > 100, 'private popup remembers scroll')
    const privateScroll = popupMemory.items[viewKey].scrollTop
    const savedPrivate = JSON.stringify(popupMemory.items)
    assert(!savedPrivate.includes(cryptpadContext.bookKey) && !savedPrivate.includes(cryptpadContext.tabKey) &&
      !savedPrivate.includes(cryptpadContext.bookName), 'Private view memory excludes raw CryptPad identities and names')
    privatePopup.frame.remove()
    const reopenedPrivate = await openPrivate('temporary-sheet')
    await until(() => reopenedPrivate.doc.getElementById('panel-scroll').scrollTop === privateScroll,
      'reopened private popup scroll position')
    assert(!reopenedPrivate.doc.getElementById('guide-panel-selected').hidden,
      'A private popup reopens on the same guide in the same session')
    reopenedPrivate.frame.remove()
    const newSession = await openPrivate('new-private-session')
    await tick()
    assert(newSession.doc.getElementById('panel-scroll').scrollTop === 0 &&
      newSession.doc.getElementById('guide-panel-selected').hidden, 'A new private session ignores old popup positions')
    newSession.frame.remove()
    const originalPopup = await createPanel(cryptpadContext, CrosshairSettings.defaults(), popupOptions)
    await until(() => originalPopup.doc.body.getBoundingClientRect().height === 420, 'initial remembered popup fit')
    originalPopup.doc.getElementById('guide-tab-selected').click()
    originalPopup.doc.getElementById('scope-book').click()
    originalPopup.doc.getElementById('selected-opacity').scrollIntoView({ block: 'start' })
    await until(() => {
      const scroll = originalPopup.doc.getElementById('panel-scroll').scrollTop
      return scroll > 100 && popupMemory.items['crosshairPopupView:10']?.scrollTop === scroll
    }, 'popup scroll event saves its visible position')
    const rememberedScroll = originalPopup.doc.getElementById('panel-scroll').scrollTop
    assert(rememberedScroll > 100 && popupMemory.items['crosshairPopupView:10']?.scrollTop === rememberedScroll,
      'A popup saves its current guide and scroll position in session memory while it is open')
    const rememberedPopupView = structuredClone(popupMemory.items['crosshairPopupView:10'])
    originalPopup.frame.style.display = 'none'
    assert(originalPopup.doc.getElementById('panel-scroll').clientHeight === 0,
      'A popup that has lost its frame layout has no visible scrollport')
    originalPopup.win.dispatchEvent(new originalPopup.win.Event('pagehide'))
    assert(popupMemory.items['crosshairPopupView:10'].scrollTop === rememberedScroll,
      'Popup teardown cannot replace the last visible scroll position with a layout-reset zero')
    originalPopup.frame.remove()
    // Older versions saved the viewed scope too; it must not override the active scope.
    popupMemory.items['crosshairPopupView:10'] = { ...rememberedPopupView, scope: 'book' }
    const reopenedPopup = await createPanel(cryptpadContext, CrosshairSettings.defaults(), popupOptions)
    await until(() => reopenedPopup.doc.getElementById('guide-tab-selected').getAttribute('aria-selected') === 'true' &&
      Math.abs(reopenedPopup.doc.getElementById('panel-scroll').scrollTop - rememberedScroll) < 1,
      'restoring a recreated native popup after it fits its viewport')
    assert(reopenedPopup.doc.getElementById('scope-global').getAttribute('aria-pressed') === 'true' &&
      reopenedPopup.doc.querySelector('[data-activate-scope=global]').checked &&
      !reopenedPopup.doc.querySelector('[data-mode=selected]').disabled && reopenedPopup.harness.writes.length === 0,
      'Reopening returns to the active Global scope without writing settings, even with an older saved inactive scope')
    reopenedPopup.doc.getElementById('panel-scroll').scrollTop = 0
    await until(() => popupMemory.items['crosshairPopupView:10'].scrollTop === 0,
      'remembering an intentional scroll to the top of a visible popup')
    assert(popupMemory.items['crosshairPopupView:10'].scrollTop === 0,
      'A visible popup still remembers an intentional zero scroll position')
    reopenedPopup.doc.getElementById('panel-scroll').scrollTop = rememberedScroll
    await until(() => popupMemory.items['crosshairPopupView:10'].scrollTop === rememberedScroll,
      'restoring the scrolled view before opening Recent / Open')
    reopenedPopup.doc.getElementById('workbooks-show').click()
    await tick()
    assert(popupMemory.items['crosshairPopupView:10'].scrollTop === rememberedScroll,
      'Navigating Recent / Open does not replace the remembered settings scroll position')
    reopenedPopup.frame.remove()
    const anotherSheetPopup = await createPanel({ ...cryptpadContext, tabKey: 'sheet:8' }, CrosshairSettings.defaults(), popupOptions)
    await new Promise(resolve => setTimeout(resolve, 200))
    assert(anotherSheetPopup.doc.getElementById('panel-scroll').scrollTop === 0 &&
      anotherSheetPopup.doc.getElementById('guide-tab-hovered').getAttribute('aria-selected') === 'true',
      'A different worksheet starts fresh instead of restoring another worksheet\'s popup view')
    anotherSheetPopup.frame.remove()
    popupMemory.items['crosshairPopupView:10'] = rememberedPopupView
    popupMemory.holdReads = true
    const quicklyClosedPopup = await createPanel(cryptpadContext, CrosshairSettings.defaults(), popupOptions)
    await until(() => popupMemory.reads.length === 1, 'session read for a quickly closed popup')
    quicklyClosedPopup.win.dispatchEvent(new quicklyClosedPopup.win.Event('pagehide'))
    quicklyClosedPopup.frame.remove()
    assert(JSON.stringify(popupMemory.items['crosshairPopupView:10']) === JSON.stringify(rememberedPopupView),
      'Closing before restoration finishes does not overwrite the remembered view with startup defaults')
    popupMemory.reads.shift()()
    const slowPopup = await createPanel(cryptpadContext, CrosshairSettings.defaults(), popupOptions)
    await until(() => popupMemory.reads.length === 1, 'delayed popup session read')
    slowPopup.doc.getElementById('guide-tab-hovered').click()
    slowPopup.doc.getElementById('scope-tab').click()
    slowPopup.doc.getElementById('panel-scroll').scrollTop = 100
    await tick()
    popupMemory.reads.shift()()
    popupMemory.holdReads = false
    await new Promise(resolve => setTimeout(resolve, 220))
    assert(slowPopup.doc.getElementById('guide-tab-hovered').getAttribute('aria-selected') === 'true' &&
      slowPopup.doc.getElementById('scope-tab').getAttribute('aria-pressed') === 'true' &&
      slowPopup.doc.getElementById('panel-scroll').scrollTop === 100,
      'A delayed session read cannot override new guide, viewed scope or scroll choices in the open popup')
    slowPopup.frame.remove()
    popupMemory.fail = true
    const unavailablePopup = await createPanel(cryptpadContext, CrosshairSettings.defaults(), popupOptions)
    unavailablePopup.doc.getElementById('guide-tab-selected').click()
    await tick()
    assert(unavailablePopup.doc.getElementById('guide-tab-selected').getAttribute('aria-selected') === 'true' &&
      unavailablePopup.doc.getElementById('error').hidden,
      'Optional session memory failures do not block settings or display a false settings error')
    unavailablePopup.frame.remove()
    popupMemory.fail = false
    for (const activeScope of ['book', 'tab']) {
      const popupState = CrosshairSettings.defaults()
      CrosshairSettings.activate(popupState, activeScope, cryptpadContext)
      const unchangedSettings = JSON.stringify(popupState)
      popupMemory.items = {}
      const beforeClose = await createPanel(cryptpadContext, popupState, popupOptions)
      await until(() => beforeClose.doc.body.getBoundingClientRect().height === 420,
        `fitting popup before viewing an inactive scope with ${activeScope} active`)
      beforeClose.doc.getElementById('guide-tab-selected').click()
      beforeClose.doc.getElementById(`scope-${activeScope === 'book' ? 'tab' : 'global'}`).click()
      beforeClose.doc.getElementById('selected-opacity').scrollIntoView({ block: 'start' })
      if (activeScope === 'book') {
        const scroll = beforeClose.doc.getElementById('panel-scroll')
        scroll.scrollTop = scroll.scrollHeight
      }
      const previousScroll = beforeClose.doc.getElementById('panel-scroll').scrollTop
      await until(() => popupMemory.items['crosshairPopupView:10']?.scrollTop === previousScroll,
        `remembering guide and scroll before reopening the active ${activeScope} scope`)
      beforeClose.frame.remove()
      const afterReopen = await createPanel(cryptpadContext, popupState, popupOptions)
      const restoredScroll = afterReopen.doc.getElementById('panel-scroll')
      await until(() => afterReopen.doc.getElementById('guide-tab-selected').getAttribute('aria-selected') === 'true' &&
        Math.abs(restoredScroll.scrollTop - Math.min(previousScroll,
          restoredScroll.scrollHeight - restoredScroll.clientHeight)) < 1,
        `restoring guide and scroll while returning to the active ${activeScope} scope`)
      assert(afterReopen.doc.getElementById(`scope-${activeScope}`).getAttribute('aria-pressed') === 'true' &&
        afterReopen.doc.querySelector(`[data-activate-scope=${activeScope}]`).checked &&
        !afterReopen.doc.querySelector('[data-mode=selected]').disabled,
        `Reopening displays the active ${activeScope} scope with its guide controls enabled`)
      assert(beforeClose.harness.writes.length === 0 && afterReopen.harness.writes.length === 0 &&
        JSON.stringify(afterReopen.harness.state) === unchangedSettings,
        `Returning to the active ${activeScope} scope preserves all saved settings`)
      if (activeScope === 'book') assert(restoredScroll.scrollTop < previousScroll &&
        Math.abs(restoredScroll.scrollTop - (restoredScroll.scrollHeight - restoredScroll.clientHeight)) < 1,
        'Restoring a bottom scroll clamps to the shorter active-scope card after the read-only notice disappears')
      afterReopen.frame.remove()
    }
    const clipped = await createPanel(cryptpadContext, CrosshairSettings.defaults(), {
      popup: true, frameHeight: 600, popupScreen: { availTop: 0, height: 550, top: 77 },
    })
    await until(() => clipped.doc.body.getBoundingClientRect().height === 461,
      'Firefox settings fit the visible screen even if the native viewport stays at 600px')
    const scroller = clipped.doc.getElementById('panel-scroll')
    const clippedFooter = clipped.doc.querySelector('footer').getBoundingClientRect()
    assert(clipped.win.innerHeight === 600 && Math.abs(clippedFooter.bottom - 461) < 1 &&
      Math.abs(scroller.getBoundingClientRect().bottom - clippedFooter.top) < 1 && scroller.scrollHeight > scroller.clientHeight,
      'Firefox keeps all settings scrollable above the visible footer inside a clipped native popup')
    clipped.harness.popupScreen = { availTop: -550, height: 550, top: -430 }
    clipped.win.dispatchEvent(new clipped.win.Event('resize'))
    await until(() => clipped.doc.body.getBoundingClientRect().height === 418,
      'Firefox settings also fit a screen with negative display coordinates')
    clipped.frame.remove()
    const promoted = await createPanel({ ...first, provider: 'wps' }, initial, { promoted: true, frameId: 7 })
    const promotedScope = () => promoted.doc.querySelector('[data-scope][aria-pressed="true"]')?.dataset.scope
    const notifyFromEditor = () => promoted.ownerFrame.contentWindow.postMessage({ type: 'fixture:notify-panel' }, location.origin)
    const promotedSwitch = async (next, applied) => {
      const reads = promoted.harness.contextReads
      promoted.harness.context = { ...next, provider: 'wps' }
      notifyFromEditor()
      await until(() => promoted.harness.contextReads > reads && promotedScope() === applied,
        `promoted WPS panel follows ${applied} settings`)
      assert(promoted.doc.querySelector('[data-activate-scope]:checked').dataset.activateScope === applied,
        'The promoted panel updates its active scope marker with its owning worksheet')
    }
    await until(() => !!promoted.host.statePort, 'promoted panel state channel')
    assert(promoted.host.host.ownerDocument === document && promoted.frame.parentNode !== promoted.ownerFrame.contentDocument.body,
      'The real settings panel is hosted outside its owning WPS editor frame')
    await promotedSwitch(second, 'global')
    await promotedSwitch(first, 'tab')
    assert(promoted.doc.getElementById('selected-color').value === CrosshairSettings.record(initial, 'tab', first).options.selected.color,
      'The promoted panel displays the active worksheet custom settings')
    promoted.doc.getElementById('scope-global').click()
    const previousReads = promoted.harness.contextReads
    notifyFromEditor()
    await until(() => promoted.harness.contextReads > previousReads, 'same worksheet notification')
    assert(promotedScope() === 'global', 'A same-worksheet refresh preserves a manually viewed scope')
    promoted.harness.state.books[first.bookKey].enabled = true
    promoted.harness.storageChanged()
    await promotedSwitch(disabled, 'book')
    await promotedSwitch(first, 'tab')
    promoted.doc.getElementById('scope-global').click()
    const ignoredReads = promoted.harness.contextReads
    promoted.win.dispatchEvent(new promoted.win.MessageEvent('message', {
      source: promoted.ownerFrame.contentWindow,
      data: { type: 'spreadsheet-crosshair:panel-state', open: true, visible: true },
    }))
    await tick()
    assert(promoted.harness.contextReads === ignoredReads && promotedScope() === 'global',
      'An inner frame cannot bypass the channel with an unverified window message')
    promoted.doc.getElementById('guide-tab-selected').click()
    const promotedScroll = promoted.doc.getElementById('panel-scroll')
    promotedScroll.scrollTop = 240
    await layoutTick()
    const beforePromotedClose = promotedScroll.scrollTop
    assert(beforePromotedClose > 100, 'The promoted panel close/reopen regression starts scrolled down')
    promoted.host.close()
    await tick()
    await promoted.host.open()
    await until(() => promotedScope() === 'tab', 'promoted panel reopens in the active scope')
    await layoutTick()
    assert(Math.abs(promotedScroll.scrollTop - beforePromotedClose) < 1 &&
      promoted.doc.getElementById('guide-tab-selected').getAttribute('aria-selected') === 'true',
      `Closing and reopening the real floating host preserves scroll and guide while returning to its active scope (${beforePromotedClose} -> ${promotedScroll.scrollTop}; max ${promotedScroll.scrollHeight - promotedScroll.clientHeight})`)
    promoted.doc.getElementById('scope-global').click()
    promotedScroll.scrollTop = promotedScroll.scrollHeight
    await layoutTick()
    const bottomBeforeClose = promotedScroll.scrollTop
    promoted.host.close()
    await tick()
    await promoted.host.open()
    await until(() => promotedScope() === 'tab', 'bottom-scrolled panel returns to the active scope')
    await layoutTick()
    assert(Math.abs(promotedScroll.scrollTop - Math.min(bottomBeforeClose,
      promotedScroll.scrollHeight - promotedScroll.clientHeight)) < 1,
      'A reopened floating panel clamps its remembered position to the active scope content height')
    promotedScroll.scrollTop = 0
    await layoutTick()
    promoted.host.close()
    await tick()
    await promoted.host.open()
    await until(() => promotedScope() === 'tab', 'top-scrolled panel returns to the active scope')
    await layoutTick()
    assert(promotedScroll.scrollTop === 0, 'An intentional scroll to the top replaces the remembered floating-panel position')
    assert(promoted.harness.writes.length === 0, 'Following promoted-panel worksheet contexts never writes settings')
    promoted.host.destroy()
    assert(promoted.host.statePort === null, 'Destroying a promoted panel closes its state channel')
    promoted.ownerFrame.remove()
    const dragPanel = await createPanel(second, CrosshairSettings.defaults())
    dragPanel.doc.getElementById('guide-tab-selected').click()
    const dragControl = dragPanel.doc.getElementById('selected-hideWhileDragging')
    assert(dragControl?.checked && dragControl.labels[0].textContent.includes('Hide guides while dragging a selection') &&
      dragPanel.doc.getElementById(dragControl.getAttribute('aria-describedby'))?.textContent.includes('release the mouse button'),
      'Selected offers a default-enabled, labeled drag checkbox with an accessible explanation')
    assert(!dragPanel.doc.querySelector('[data-mode="hovered"] [data-field="hideWhileDragging"]'),
      'Hovered has no setting for its mandatory button suppression')
    dragControl.click()
    await until(() => dragPanel.harness.state.global.selected.hideWhileDragging === false, 'saving drag preference')
    assert(dragPanel.harness.writes.some(message => message.type === 'settings:update' &&
      message.mode === 'selected' && message.patch.hideWhileDragging === false),
      'The drag checkbox persists a Selected setting through the normal save path')
    const multipleControl = dragPanel.doc.getElementById('selected-simplifySelections')
    assert(multipleControl.checked && multipleControl.labels[0].textContent.includes('Simplify multiple selections') &&
      dragPanel.doc.getElementById(multipleControl.getAttribute('aria-describedby'))?.textContent.includes('active selection'),
      'Simplification has a default-enabled checkbox and accessible explanation')
    const lastSlider = dragPanel.doc.querySelector('[data-mode="selected"] .pattern-spacing-field')
    assert(lastSlider.compareDocumentPosition(multipleControl) & Node.DOCUMENT_POSITION_FOLLOWING,
      'The secondary multiple-selection setting follows all sliders in document and keyboard order')
    assert(!dragPanel.doc.querySelector('[data-mode="hovered"] [data-field="simplifySelections"]'),
      'Hovered has no multiple-selection setting')
    multipleControl.click()
    await until(() => dragPanel.harness.state.global.selected.simplifySelections === false, 'saving simplification preference')
    const reloadedDragPanel = await createPanel(second, dragPanel.harness.state)
    assert(!reloadedDragPanel.doc.getElementById('selected-hideWhileDragging').checked,
      'Reopening settings preserves the disabled drag preference')
    assert(!reloadedDragPanel.doc.getElementById('selected-simplifySelections').checked,
      'Reopening settings preserves the disabled simplification preference')
    reloadedDragPanel.frame.remove()
    const heldInput = dragPanel.doc.getElementById('selected-color')
    dragPanel.win.dispatchEvent(new dragPanel.win.Event('focus'))
    await tick()
    const previewStart = dragPanel.harness.previews.length
    heldInput.dispatchEvent(new dragPanel.win.PointerEvent('pointerdown', { bubbles: true, buttons: 1, pointerType: 'mouse' }))
    assert(dragPanel.harness.previews.at(-1) === true, 'Pressing a settings control keeps the Hovered preview active')
    heldInput.value = '#0e65eb'
    heldInput.dispatchEvent(new dragPanel.win.Event('input', { bubbles: true }))
    await tick()
    assert(dragPanel.harness.previews.at(-1) === true, 'Editing settings previews the change while a mouse button is held')
    heldInput.dispatchEvent(new dragPanel.win.PointerEvent('pointerup', { bubbles: true, buttons: 0, pointerType: 'mouse' }))
    assert(dragPanel.harness.previews.slice(previewStart).every(active => active),
      'Clicking and releasing a settings control never sends a preview-off message')
    const nativePreview = await createPanel(second, CrosshairSettings.defaults(), { popup: true })
    nativePreview.win.dispatchEvent(new nativePreview.win.Event('focus'))
    await tick()
    const nativePreviewStart = nativePreview.harness.previews.length
    const slider = nativePreview.doc.getElementById('hovered-opacity')
    for (const [type, buttons] of [['pointerdown', 1], ['pointermove', 1], ['pointerup', 0]]) {
      slider.dispatchEvent(new nativePreview.win.PointerEvent(type, { bubbles: true, buttons, pointerType: 'mouse' }))
      if (buttons) {
        slider.value = 50
        slider.dispatchEvent(new nativePreview.win.Event('input', { bubbles: true }))
      }
      await tick()
      assert(nativePreview.harness.previews.at(-1) === true, 'Native settings popups keep the preview while adjusting a slider')
    }
    assert(nativePreview.harness.previews.length > nativePreviewStart &&
      nativePreview.harness.previews.slice(nativePreviewStart).every(active => active),
      'A native-popup slider gesture has no preview-off interval')
    nativePreview.win.dispatchEvent(new nativePreview.win.Event('blur'))
    assert(nativePreview.harness.previews.at(-1) === false, 'Leaving the native popup still ends its temporary preview')
    nativePreview.frame.remove()
    dragPanel.doc.getElementById('reset-all').click()
    await until(() => dragPanel.doc.getElementById('selected-hideWhileDragging').checked, 'resetting drag preference')
    assert(dragPanel.harness.state.global.selected.hideWhileDragging, 'Reset restores the enabled drag preference')
    assert(dragPanel.harness.state.global.selected.simplifySelections && multipleControl.checked,
      'Reset restores the enabled simplification preference')
    dragPanel.frame.remove()
    const hiddenState = CrosshairSettings.defaults()
    hiddenState.global.guidesHidden = true
    hiddenState.global.hovered.mode = 'none'
    const shortcuts = await createPanel(second, hiddenState)
    assert(!shortcuts.win.browser.commands && !shortcuts.doc.getElementById('guides-hidden').hidden,
      'The embedded Firefox panel shows the master visibility state without direct commands access')
    const profilesBeforeShow = JSON.stringify([hiddenState.global.selected, hiddenState.global.hovered])
    shortcuts.doc.getElementById('show-guides').click()
    await until(() => !shortcuts.harness.state.global.guidesHidden, 'showing guides from the panel')
    assert(JSON.stringify([shortcuts.harness.state.global.selected, shortcuts.harness.state.global.hovered]) === profilesBeforeShow &&
      shortcuts.doc.getElementById('guides-hidden').hidden,
      'Show guides restores visibility and leaves the disabled hover guide disabled')
    const shortcutSettings = shortcuts.doc.getElementById('keyboard-shortcuts')
    shortcutSettings.open = true
    await until(() => shortcuts.doc.querySelector('[data-shortcut="showHideGuides"]').textContent === 'Alt+Shift+H',
      'shortcut assignments load through the background')
    assert(shortcuts.doc.querySelectorAll('[data-shortcut-primary] .shortcut-row').length === 6 &&
      shortcuts.doc.querySelectorAll('[data-shortcut]').length === 6 &&
      shortcuts.doc.querySelector('[data-i18n="showHideSettingsDescription"]').textContent === 'Show/Hide Settings' &&
      shortcuts.doc.querySelector('[data-shortcut="cycleSelected"]').textContent === 'Not assigned',
      'The settings show all six actions, the settings visibility label, and unassigned keys')
    const writesBeforeShortcuts = shortcuts.harness.writes.length
    shortcuts.doc.querySelector('[data-shortcut-manage]').click()
    await until(() => shortcuts.harness.shortcutOpens === 1, 'opening browser shortcut settings')
    shortcuts.harness.shortcuts.find(command => command.name === 'cycleSelected').shortcut = 'Ctrl+Shift+Y'
    shortcuts.win.dispatchEvent(new shortcuts.win.Event('focus'))
    await until(() => shortcuts.doc.querySelector('[data-shortcut="cycleSelected"]').textContent === 'Ctrl+Shift+Y',
      'updated browser shortcuts refresh on returning to settings')
    assert(shortcuts.harness.writes.length === writesBeforeShortcuts, 'Managing shortcut bindings never writes guide settings')
    await shortcuts.win.browser.storage.local.set({ crosshairLanguage: 'pt_PT' })
    assert(shortcuts.doc.querySelector('[data-shortcut="cycleHovered"]').textContent === 'Não definido' &&
      shortcutSettings.querySelector('summary').textContent === 'Atalhos de teclado',
      'Shortcut descriptions and unassigned values follow the saved language')
    shortcuts.harness.failShortcuts = true
    shortcuts.win.dispatchEvent(new shortcuts.win.Event('focus'))
    await until(() => !shortcuts.doc.querySelector('.shortcut-error').hidden, 'shortcut failure feedback')
    assert(shortcuts.doc.querySelector('.shortcut-error').textContent.includes('Não foi possível'),
      'A shortcut refresh failure shows a translated error without changing the guide settings')
    shortcuts.frame.remove()

    const stickyState = CrosshairSettings.defaults()
    Object.assign(stickyState.global.selected, { mode: 'crosshair', style: 'highlight', colorMode: 'custom' })
    Object.assign(stickyState.global.hovered, { mode: 'crosshair', style: 'lines', colorMode: 'custom' })
    const stacked = await createPanel(first, stickyState, { frameHeight: 420 })
    const scroll = stacked.doc.getElementById('panel-scroll')
    const tabs = stacked.doc.getElementById('guide-tabs')
    const checkStack = label => {
      const title = stacked.doc.querySelector('.app-header').getBoundingClientRect()
      const scopes = stacked.doc.querySelector('.scopes').getBoundingClientRect()
      const bar = tabs.getBoundingClientRect()
      const active = tabs.querySelector('[aria-selected="true"]')
      const button = active.getBoundingClientRect()
      const scope = stacked.doc.querySelector('.scope-option:has([aria-pressed="true"])').getBoundingClientRect()
      assert(Math.abs(scopes.top - title.bottom) < 1 && Math.abs(bar.top - scopes.bottom) < 1 &&
        scope.top >= title.bottom + 2 && scope.bottom <= bar.top - 2 &&
        bar.bottom < scroll.getBoundingClientRect().bottom &&
        stacked.doc.elementFromPoint(button.x + button.width / 2, button.y + button.height / 2) === active,
        `${label}: scope buttons and the active guide tab stay visible, separate and clickable`)
    }
    for (const width of [340, 260]) {
      stacked.frame.style.width = `${width}px`
      stacked.doc.getElementById('guide-tab-selected').click()
      await layoutTick()
      scroll.scrollTop = 0
      await layoutTick()
      const fadeOpacity = () => Number(stacked.win.getComputedStyle(tabs, '::after').opacity)
      assert(fadeOpacity() === 0, 'Unscrolled guide content keeps its card corners and has no top fade')
      const pinStart = tabs.getBoundingClientRect().top - scroll.getBoundingClientRect().top -
        parseFloat(stacked.win.getComputedStyle(tabs).top)
      scroll.scrollTop = pinStart
      await layoutTick()
      assert(fadeOpacity() === 0, 'Pinning the guide tabs alone does not fade unscrolled card content')
      scroll.scrollTop += 14
      await layoutTick()
      assert(fadeOpacity() === 1, 'The fade appears when card content passes underneath the pinned tabs')
      scroll.scrollTop = 0
      await layoutTick()
      assert(fadeOpacity() === 0, 'Returning to the start of the card removes the top fade')
      const color = stacked.doc.getElementById('selected-color')
      color.scrollIntoView({ block: 'start' })
      await layoutTick()
      checkStack(`${width}px scrolled colour settings`)
      assert(color.getBoundingClientRect().top >= tabs.getBoundingClientRect().bottom + 21,
        'Scrolling a colour field into view leaves it below the sticky tabs and fade')
      const previousScroll = scroll.scrollTop
      stacked.stateHost.post({ open: true, visible: false })
      stacked.stateHost.post({ open: true, visible: true })
      await layoutTick()
      checkStack(`${width}px returning to a scrolled panel`)
      assert(scroll.scrollTop === previousScroll &&
        stacked.doc.getElementById('guide-tab-selected').getAttribute('aria-selected') === 'true',
        'Returning to settings preserves the scroll position and identifies the Selected guide')
      stacked.stateHost.post({ open: false, visible: false })
      await layoutTick()
      stacked.stateHost.post({ open: true, visible: true })
      await layoutTick()
      assert(scroll.scrollTop === previousScroll &&
        stacked.doc.getElementById('guide-tab-selected').getAttribute('aria-selected') === 'true',
        'An actual close/reopen preserves scroll and guide, as well as a temporarily hidden open panel')
      const hoveredColor = stacked.harness.state.global.hovered.color
      color.value = width === 340 ? '#123456' : '#654321'
      color.dispatchEvent(new stacked.win.Event('input', { bubbles: true }))
      await tick()
      assert(stacked.harness.state.global.selected.color === color.value &&
        stacked.harness.state.global.hovered.color === hoveredColor,
        'Editing colour after returning to the panel changes Selected without changing Hovered')
      const hovered = stacked.doc.getElementById('guide-tab-hovered').getBoundingClientRect()
      stacked.doc.elementFromPoint(hovered.x + hovered.width / 2, hovered.y + hovered.height / 2).click()
      await tick()
      assert(stacked.doc.getElementById('guide-tab-hovered').getAttribute('aria-selected') === 'true' &&
        !stacked.doc.getElementById('guide-panel-hovered').hidden,
        'The pinned Hovered tab can switch the edited guide from a scrolled position')
      stacked.doc.getElementById('keyboard-shortcuts').open = true
      scroll.scrollTop = scroll.scrollHeight
      await layoutTick()
      checkStack(`${width}px bottom of settings`)
      stacked.doc.getElementById('keyboard-shortcuts').open = false
    }
    stacked.doc.getElementById('workbooks-show').click()
    await tick()
    assert(stacked.doc.getElementById('settings-view').hidden && tabs.getBoundingClientRect().height === 0,
      'The settings headers do not cover the separate Recent / Open view')
    stacked.frame.remove()
    results.textContent = `PASS: ${assertions} assertions`
    document.title = 'PASS'
  } catch (error) {
    results.textContent = `FAIL: ${error.message}\n${error.stack}`
    document.title = 'FAIL'
  }
})()
