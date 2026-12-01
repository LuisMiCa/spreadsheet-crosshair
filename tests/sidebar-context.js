// Exercise the real sidebar markup, controls, and script with an extension API
// substitute. Serving over HTTP lets the fixture load pages/sidebar.html.
function installSidebarContextMock(seed) {
  const event = () => ({
    listeners: [],
    addListener(listener) { this.listeners.push(listener) },
    emit(...args) { this.listeners.forEach(listener => listener(...args)) },
  })
  const harness = window.sidebarHarness = {
    state: seed.state, context: seed.context, tabId: 10, writes: [],
    holdContexts: false, contexts: [], holdWrites: false, saves: [],
  }
  const api = window.browser = {
    runtime: {
      getManifest: () => ({ version: 'test' }),
      onMessage: event(),
      async sendMessage(message) {
        if (message.type === 'preview:hover') return { ok: true }
        if (message.type === 'context:get') {
          const response = { ok: true, context: structuredClone(harness.context) }
          if (harness.holdContexts) await new Promise(resolve => harness.contexts.push(resolve))
          return response
        }
        if (message.type !== 'settings:get') {
          harness.writes.push(structuredClone(message))
          if (message.type === 'settings:update') {
            CrosshairSettings.update(harness.state, message.scope, message.context, message.mode, message.patch)
          } else if (message.type === 'settings:override') {
            CrosshairSettings.override(harness.state, message.scope, message.context, message.enabled)
          } else if (message.type === 'settings:reset') harness.state = CrosshairSettings.defaults()
        }
        const response = { ok: true, state: structuredClone(harness.state) }
        if (harness.holdWrites && message.type !== 'settings:get') {
          await new Promise(resolve => harness.saves.push(resolve))
        }
        return response
      },
    },
    tabs: {
      query: async () => [{ id: harness.tabId }],
      onActivated: event(), onUpdated: event(),
    },
    storage: { onChanged: event() },
  }
  harness.switchTo = (context, tabId = harness.tabId) => {
    const activated = tabId !== harness.tabId
    harness.context = context
    harness.tabId = tabId
    if (activated) api.tabs.onActivated.emit({ tabId })
    else api.runtime.onMessage.emit({ type: 'context:changed' }, { tab: { id: tabId } })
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
  const until = async (predicate, message) => {
    for (let attempt = 0; attempt < 250; attempt++) {
      if (predicate()) return
      await tick()
    }
    throw new Error(`Timed out: ${message}`)
  }
  try {
    if (location.protocol === 'file:') throw new Error('Serve this fixture over HTTP using the command above.')
    const response = await fetch('../pages/sidebar.html')
    if (!response.ok) throw new Error(`Could not load sidebar: ${response.status}`)
    const markup = await response.text()
    const first = { bookKey: 'book-a', bookName: 'Book A', tabKey: 'sheet-1', tabName: 'Alpha' }
    const second = { ...first, tabKey: 'sheet-2', tabName: 'Beta' }
    const disabled = { ...first, tabKey: 'sheet-3', tabName: 'Gamma' }
    const other = { ...first, bookKey: 'book-b', bookName: 'Book B', tabName: 'Other book' }
    const initial = CrosshairSettings.defaults()
    CrosshairSettings.override(initial, 'book', first, true)
    CrosshairSettings.update(initial, 'book', first, 'selected', {
      mode: 'column', style: 'line-below', color: '#ec0e2f', opacity: 0.4,
    })
    CrosshairSettings.update(initial, 'book', first, 'hovered', { mode: 'row', color: '#0eec24' })
    CrosshairSettings.override(initial, 'tab', first, true)
    CrosshairSettings.update(initial, 'tab', first, 'selected', {
      mode: 'crosshair', style: 'line-above', color: '#5c0eec', opacity: 0.6,
    })
    CrosshairSettings.update(initial, 'tab', first, 'hovered', { mode: 'column', color: '#0eeccb' })
    CrosshairSettings.override(initial, 'tab', disabled, false)
    CrosshairSettings.override(initial, 'book', first, false)
    const createPanel = async context => {
      const frame = document.createElement('iframe')
      const base = new URL('../pages/', location.href).href
      const setup = `(${installSidebarContextMock})(${JSON.stringify({ state: initial, context })})`
      frame.srcdoc = markup.replace('<head>', `<head><base href="${base}"><script>${setup}<\/script>`)
      document.body.appendChild(frame)
      await until(() => frame.contentDocument?.getElementById('tab-name')?.textContent === context.tabName,
        'sidebar initial context')
      return { frame, doc: frame.contentDocument, win: frame.contentWindow, harness: frame.contentWindow.sidebarHarness }
    }
    const panel = await createPanel(second)
    const { doc, win, harness } = panel
    const selectedScope = () => doc.querySelector('[data-scope][aria-selected="true"]')?.dataset.scope
    const check = (scope, options, label) => {
      assert(selectedScope() === scope, `${label}: opens the ${scope} settings group (got ${selectedScope()})`)
      for (const mode of ['selected', 'hovered']) {
        const card = doc.querySelector(`[data-mode="${mode}"]`)
        const profile = options[mode]
        assert(card.querySelector('[data-field="mode"]:checked').value === profile.mode,
          `${label}: ${mode} direction follows the worksheet`)
        assert(card.querySelector('[data-field="style"]').value === profile.style,
          `${label}: ${mode} style follows the worksheet`)
        assert(card.querySelector('[data-field="color"]').value.replace(/^#/, '').toLowerCase() === profile.color.slice(1),
          `${label}: ${mode} colour follows the worksheet`)
        assert(Number(card.querySelector('[data-field="transparency"]').value) === Math.round((1 - profile.opacity) * 100),
          `${label}: ${mode} transparency follows the worksheet`)
      }
    }
    const switchTo = async (context, tabId) => {
      harness.switchTo(context, tabId)
      await until(() => doc.getElementById('tab-name').textContent === (context?.tabName || 'Google Sheets or Excel Online'),
        `switch to ${context?.tabName ?? 'unsupported tab'}`)
    }
    check('global', initial.global, 'Initial inherited worksheet')
    await switchTo(first)
    check('tab', CrosshairSettings.resolve(harness.state, first).options, 'Worksheet override')
    harness.state.books[first.bookKey].enabled = true
    harness.storageChanged()
    await switchTo(second)
    check('book', CrosshairSettings.resolve(harness.state, second).options, 'Book inheritance')
    await switchTo(disabled)
    check('book', CrosshairSettings.resolve(harness.state, disabled).options, 'Disabled worksheet override')
    await switchTo(other, 11)
    check('global', initial.global, 'Another workbook with the same worksheet ID')
    await switchTo(first, 10)
    check('tab', CrosshairSettings.resolve(harness.state, first).options, 'Returning to a custom worksheet')

    doc.getElementById('scope-global').click()
    await switchTo({ ...first, tabName: 'Alpha renamed' })
    check('global', harness.state.global, 'Manual scope survives a worksheet rename')
    win.dispatchEvent(new Event('focus'))
    await tick()
    check('global', harness.state.global, 'Manual scope survives sidebar focus')
    harness.storageChanged()
    await tick()
    check('global', harness.state.global, 'Manual scope survives a settings refresh')
    assert(doc.getElementById('active-scope').textContent === 'This Tab', 'Effective scope badge remains accurate while editing Global')
    harness.state.books[first.bookKey].enabled = false
    harness.storageChanged()
    await switchTo(disabled)
    check('global', harness.state.global, 'Disabled Book and Tab overrides fall back to Global')
    await switchTo(null, 12)
    assert(selectedScope() === 'global' && doc.getElementById('scope-book').disabled &&
      doc.getElementById('scope-tab').disabled, 'Unsupported browser tabs show Global with custom scopes unavailable')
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
    await until(() => doc.getElementById('tab-name').textContent === disabled.tabName, 'latest worksheet response')
    check('book', CrosshairSettings.resolve(harness.state, disabled).options, 'Rapid worksheet switching')
    doc.getElementById('scope-global').click()
    harness.contexts[0]()
    await tick()
    assert(doc.getElementById('tab-name').textContent === disabled.tabName && selectedScope() === 'global',
      'An older context response cannot restore the previous worksheet or scope')
    harness.holdContexts = false

    const style = doc.getElementById('selected-style')
    style.focus()
    await tick()
    harness.holdWrites = true
    style.value = 'box'
    style.dispatchEvent(new Event('input', { bubbles: true }))
    await until(() => harness.saves.length === 1, 'pending settings save')
    await switchTo(first)
    check('tab', CrosshairSettings.resolve(harness.state, first).options, 'Worksheet switch while a focused control is saving')
    harness.saves[0]()
    await tick()
    check('tab', CrosshairSettings.resolve(harness.state, first).options, 'Previous worksheet save completing')
    assert(harness.writes.length === 1 && harness.writes[0].scope === 'global' &&
      harness.writes[0].context.tabKey === disabled.tabKey, 'A pending edit retains its original scope and worksheet')

    const reopened = await createPanel(first)
    assert(reopened.doc.querySelector('[data-scope][aria-selected="true"]').dataset.scope === 'tab',
      'Opening the panel selects the current worksheet override')
    reopened.frame.remove()
    results.textContent = `PASS: ${assertions} assertions`
    document.title = 'PASS'
  } catch (error) {
    results.textContent = `FAIL: ${error.message}\n${error.stack}`
    document.title = 'FAIL'
  }
})()
