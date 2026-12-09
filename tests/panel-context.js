// Exercise the real panel markup and controls with frame-bound extension APIs.
function installPanelContextMock(seed) {
  location.hash = 'tabId=10&frameId=0'
  const event = () => ({
    listeners: [],
    addListener(listener) { this.listeners.push(listener) },
    emit(...args) { this.listeners.forEach(listener => listener(...args)) },
  })
  const harness = window.panelHarness = {
    state: seed.state, context: seed.context, tabId: 10, writes: [],
    holdContexts: false, contexts: [], contextReads: 0, holdWrites: false, saves: [],
  }
  const api = window.browser = {
    runtime: {
      getManifest: () => ({ version: 'test' }),
      async sendMessage(message) {
        if (message.type === 'preview:hover') return { ok: true }
        if (message.type === 'context:get') {
          if (message.tabId !== 10 || message.frameId !== 0) throw new Error('Context request left its owning workbook frame')
          harness.contextReads++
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
    storage: { onChanged: event() },
  }
  harness.switchTo = (context, tabId = 10, frameId = 0) => {
    if (tabId === 10 && frameId === 0) harness.context = context
    window.dispatchEvent(new MessageEvent('message', {
      source: window.parent,
      data: { type: 'spreadsheet-crosshair:panel-state', visible: true },
    }))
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
      mode: 'column', style: 'lines', columnPosition: 'right', rowPosition: 'both', color: '#ec0e2f', opacity: 0.4,
    })
    CrosshairSettings.update(initial, 'book', first, 'hovered', { mode: 'row', color: '#0eec24' })
    CrosshairSettings.override(initial, 'tab', first, true)
    CrosshairSettings.update(initial, 'tab', first, 'selected', {
      mode: 'crosshair', style: 'lines', rowPosition: 'above', columnPosition: 'left', color: '#5c0eec', opacity: 0.6,
    })
    CrosshairSettings.update(initial, 'tab', first, 'hovered', { mode: 'column', color: '#0eeccb' })
    CrosshairSettings.override(initial, 'tab', disabled, false)
    CrosshairSettings.override(initial, 'book', first, false)
    const createPanel = async context => {
      const frame = document.createElement('iframe')
      const base = new URL('../pages/', location.href).href
      const setup = `(${installPanelContextMock})(${JSON.stringify({ state: initial, context })})`
      frame.srcdoc = markup.replace('<head>', `<head><base href="${base}"><script>${setup}<\/script>`)
      document.body.appendChild(frame)
      await until(() => frame.contentWindow?.panelHarness?.contextReads > 0,
        'panel initial context')
      await tick()
      return { frame, doc: frame.contentDocument, win: frame.contentWindow, harness: frame.contentWindow.panelHarness }
    }
    const panel = await createPanel(second)
    const { doc, win, harness } = panel
    const selectedScope = () => doc.querySelector('[data-scope][aria-selected="true"]')?.dataset.scope
    const check = (scope, options, label) => {
      assert(selectedScope() === scope, `${label}: opens the ${scope} settings group (got ${selectedScope()})`)
      const applied = CrosshairSettings.resolve(harness.state, harness.context).scope
      assert(doc.querySelectorAll('[data-scope][data-active="true"]').length === 1 &&
        doc.querySelector('[data-scope][data-active="true"]').dataset.scope === applied,
        `${label}: the Active marker identifies the applied settings independently of the editor`)
      for (const mode of ['selected', 'hovered']) {
        const card = doc.querySelector(`[data-mode="${mode}"]`)
        const profile = options[mode]
        assert(card.querySelector('[data-field="mode"]:checked').value === profile.mode,
          `${label}: ${mode} direction follows the worksheet`)
        assert(card.querySelector('[data-field="style"]').value === profile.style,
          `${label}: ${mode} style follows the worksheet`)
        assert(card.querySelector('[data-field="rowPosition"]').value === profile.rowPosition &&
          card.querySelector('[data-field="columnPosition"]').value === profile.columnPosition,
          `${label}: ${mode} row and column positions follow the worksheet`)
        const axes = CrosshairSettings.axes(profile.mode)
        const lines = ['lines', 'patterned-lines'].includes(profile.style)
        const patternedLines = profile.style === 'patterned-lines'
        const neutral = profile.style === 'patterned' || patternedLines
        assert(card.querySelector('.row-position-field').hidden === (!lines || !axes.row),
          `${label}: ${mode} row controls appear only for row lines`)
        assert(card.querySelector('.column-position-field').hidden === (!lines || !axes.column),
          `${label}: ${mode} column controls appear only for column lines`)
        assert(card.querySelector('[data-field="color"]').value.replace(/^#/, '').toLowerCase() === profile.color.slice(1),
          `${label}: ${mode} colour follows the worksheet`)
        assert(card.querySelector('[data-field="colorMode"]').value === profile.colorMode,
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
        assert(card.querySelector('[data-field="contrastOutline"]').checked === profile.contrastOutline &&
          card.querySelector('.outline-field').hidden === (profile.style !== 'lines' || profile.colorMode === 'balance'),
          `${label}: ${mode} contrast outline follows its settings and is available for Overlay and Blend lines`)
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
    const animates = !win.matchMedia('(prefers-reduced-motion: reduce)').matches
    const attention = inheritedNotice.getAnimations()[0]
    assert(!inheritedNotice.hidden && Boolean(attention) === animates,
      'Switching scope emphasizes its notice and respects reduced-motion preferences')
    harness.storageChanged()
    await tick()
    assert(inheritedNotice.getAnimations()[0] === attention, 'A settings refresh does not restart the scope notice animation')
    doc.getElementById('scope-global').click()
    assert(Boolean(doc.getElementById('scope-description').getAnimations().length) === animates,
      'Scopes without a warning emphasize their description instead')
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
    assert(doc.getElementById('scope-tab').dataset.active === 'true' && selectedScope() === 'global',
      'A panel stays bound to its own browser tab')
    harness.switchTo(other, 10, 4)
    await tick()
    assert(doc.getElementById('scope-tab').dataset.active === 'true' && selectedScope() === 'global',
      'A panel ignores context changes from a different workbook frame')
    harness.storageChanged()
    await tick()
    check('global', harness.state.global, 'Manual scope survives a settings refresh')
    assert(doc.getElementById('scope-tab').dataset.active === 'true', 'Effective scope badge remains accurate while editing Global')
    harness.state.books[first.bookKey].enabled = false
    harness.storageChanged()
    await switchTo(disabled)
    check('global', harness.state.global, 'Disabled Book and Tab overrides fall back to Global')
    await switchTo(null)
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
    await tick()
    check('book', CrosshairSettings.resolve(harness.state, disabled).options, 'Rapid worksheet switching')
    doc.getElementById('scope-global').click()
    harness.contexts[0]()
    await tick()
    assert(selectedScope() === 'global',
      'An older context response cannot restore the previous worksheet or scope')
    harness.holdContexts = false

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
    assert(harness.writes.length === 1 && harness.writes[0].scope === 'global' &&
      harness.writes[0].context.tabKey === disabled.tabKey, 'A pending edit retains its original scope and worksheet')

    harness.holdWrites = false
    const edit = async (mode, field, value) => {
      doc.getElementById(`guide-tab-${mode}`).click()
      if (field === 'mode') doc.getElementById(`${mode}-mode-${value}`).click()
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
      !doc.querySelector('[data-mode="hovered"] .outline-field').hidden,
      'Blend keeps the adjustable opacity and contrast outline')
    check('tab', CrosshairSettings.resolve(harness.state, first).options, 'Blend settings')
    await edit('hovered', 'colorMode', 'balance')
    await edit('hovered', 'opacity', '35')
    assert(!doc.getElementById('hovered-opacity').disabled &&
      doc.querySelector('[data-mode="hovered"] [data-opacity-label]').textContent === 'Effect strength' &&
      doc.querySelector('[data-mode="hovered"] .blend-hint').textContent.includes('underlying red, green, and blue'),
      'Balance exposes its adjustable effect strength')
    doc.querySelector('[data-mode="hovered"] .color-presets button[data-color="#ec0ed6"]').click()
    await tick()
    assert(CrosshairSettings.resolve(harness.state, first).options.hovered.color === '#ec0ed6',
      'Balance can choose its hue using the quick-colour swatches')
    check('tab', CrosshairSettings.resolve(harness.state, first).options, 'Balance settings')
    await edit('hovered', 'opacity', '50')
    await edit('hovered', 'colorMode', 'custom')
    assert(!doc.getElementById('hovered-opacity').disabled &&
      Number(doc.getElementById('hovered-opacity').value) === 50 &&
      doc.getElementById('hovered-contrastOutline').checked &&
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

    doc.getElementById('override-enabled').click()
    await tick()
    harness.state.books[first.bookKey].options.selected.color = '#2ad5d5'
    harness.state.books[first.bookKey].options.hovered.opacity = 0.62
    harness.storageChanged()
    await tick()
    doc.getElementById('override-enabled').click()
    await tick()
    options = CrosshairSettings.resolve(harness.state, first).options
    assert(options.selected.color === '#2ad5d5' && options.hovered.opacity === 0.62,
      'Enabling worksheet custom settings copies the latest parent values for both guide modes')
    check('tab', options, 'Fresh worksheet custom preset')
    doc.getElementById('scope-book').click()
    doc.getElementById('override-enabled').click()
    await tick()
    harness.state.global.selected.color = '#ec930e'
    harness.state.global.hovered.opacity = 0.54
    harness.storageChanged()
    await tick()
    doc.getElementById('override-enabled').click()
    await tick()
    const bookOptions = CrosshairSettings.record(harness.state, 'book', first).options
    assert(bookOptions.selected.color === '#ec930e' && bookOptions.hovered.opacity === 0.54 &&
      CrosshairSettings.resolve(harness.state, first).options.hovered.opacity === 0.62,
      'Enabling book custom settings copies Global while the active worksheet remains independent')
    check('book', bookOptions, 'Fresh book custom preset')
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
