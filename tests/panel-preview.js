async function runPanelPreviewTests() {
  updateTestSettings(state => {
    CrosshairSettings.override(state, 'book', { bookKey: 'test-sheet' }, false)
    state.global.selected.mode = state.global.hovered.mode = 'crosshair'
  })
  await flush()
  pointer(150, 245)
  await flush()
  assert(visibleBands().some(e => e.dataset.source === 'hover'), 'The grid establishes a valid hover preview point')
  window.dispatchEvent(new Event('blur'))
  await flush()
  assert(visibleBands().every(e => e.dataset.source !== 'hover'), 'Normal blur still clears hover guides')
  const context = SheetContext.read(locator)
  const message = (active, target = context) => runtimeListeners.forEach(listener =>
    listener({ type: 'hover:preview', active, context: target }, {}, () => {}))
  message(true)
  await flush()
  assert(visibleBands().some(e => e.dataset.source === 'hover'), 'Panel editing restores the last valid hover point')
  updateTestSettings(state => { state.global.selected.color = state.global.hovered.color = '#ec0e2f' })
  await flush()
  const hovered = visibleBands().filter(e => e.dataset.source === 'hover')
  assert(hovered.length > 0 && hovered.every(e => e.style.backgroundColor === 'rgb(236, 14, 47)'),
    'Panel colour changes update the stationary hover preview')
  const previousPanel = settingsPanel
  const panel = new FloatingPanel({
    url: new URL('panel-host-frame.html', location.href).href,
    identify: async () => ({ tabId: 10, frameId: 0 }),
    preview: active => message(active),
  })
  try {
    panel.create({ tabId: 10, frameId: 0 })
    panel.frame.srcdoc = '<!doctype html><body>Settings host fixture</body>'
    panel.isOpen = true
    panel.handle.hidden = false
    panel.layout()
    settingsPanel = panel
    panel.host.dispatchEvent(new PointerEvent('pointerenter'))
    for (const style of ['lines', 'highlight']) {
      updateTestSettings(state => { state.global.hovered.style = style })
      for (const target of [panel.handle, panel.resizeHandle]) {
        for (const [buttons, button] of [[1, 0], [2, 2], [4, 1]]) {
          for (const [type, held] of [['pointerdown', buttons], ['pointermove', buttons], ['pointerup', 0]]) {
            target.dispatchEvent(new PointerEvent(type, { bubbles: true, composed: true,
              clientX: 700, clientY: 100, buttons: held, button, pointerType: 'mouse' }))
            target.dispatchEvent(new MouseEvent(type.replace('pointer', 'mouse'), { bubbles: true, composed: true,
              clientX: 700, clientY: 100, buttons: held, button }))
            await flush()
            assert(visibleBands().some(e => e.dataset.source === 'hover') && !app.selectionDragging,
              `${style} ${type} (${held}): settings host gestures preserve the preview without selecting cells`)
          }
        }
      }
    }
    pointer(150, 150, 'pointerdown', { buttons: 1 })
    pointer(240, 210, 'pointermove', { buttons: 1 })
    await flush()
    assert(!visibleBands().some(e => e.dataset.source === 'hover') && app.selectionDragging,
      'Returning to the grid still suppresses hover and tracks a real selection drag')
    panel.resizeHandle.dispatchEvent(new PointerEvent('pointerup', {
      bubbles: true, composed: true, buttons: 0, pointerType: 'mouse',
    }))
    await flush()
    assert(!app.selectionDragging && app.pointerButtons === 0,
      'A grid drag released over settings still clears the held-button state')
  } finally {
    panel.destroy()
    settingsPanel = previousPanel
    pointer(15, 15)
    await flush()
  }
  message(false)
  await flush()
  assert(visibleBands().every(e => e.dataset.source !== 'hover'), 'Ending panel editing clears the temporary preview')
  message(true, { ...context, bookKey: 'another-book' })
  await flush()
  assert(visibleBands().every(e => e.dataset.source !== 'hover'), 'Hover previews cannot target another book')
  message(true)
  await flush()
  pointer(15, 15)
  await flush()
  assert(visibleBands().every(e => e.dataset.source !== 'hover'), 'Returning the pointer outside the grid resumes normal clearing')
  window.dispatchEvent(new Event('pagehide'))
  let inactive = 'No response'
  runtimeListeners.forEach(listener => listener({ type: 'sheet:context' }, {}, response => { inactive = response }))
  assert(inactive === null, 'A departing page declines toolbar queries without measuring its unloaded window')
  window.dispatchEvent(new Event('pageshow'))
  const restored = await new Promise(resolve => {
    runtimeListeners.forEach(listener => listener({ type: 'sheet:context' }, {}, resolve))
  })
  assert(restored?.bookKey === context.bookKey && restored.frameId === 0,
    'A page restored from browser navigation answers workbook queries again')
  const shortcut = (target = context) => runtimeListeners.forEach(listener =>
    listener({ type: 'guides:shortcut', context: target }, {}, () => {}))
  pointer(150, 245)
  await flush()
  window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Control' }))
  await flush()
  assert(visibleBands().some(e => e.dataset.source === 'hover'), 'A shortcut modifier alone preserves ordinary hover tracking')
  window.dispatchEvent(new KeyboardEvent('keydown', { key: 'g', ctrlKey: true }))
  await flush()
  assert(visibleBands().every(e => e.dataset.source !== 'hover'), 'A shortcut key chord clears ordinary hover tracking until the command refresh')
  shortcut()
  await flush()
  assert(visibleBands().some(e => e.dataset.source === 'hover'), 'A guide shortcut restores highlighting at the stationary pointer')
  window.dispatchEvent(new KeyboardEvent('keydown', { key: 'g', ctrlKey: true }))
  shortcut({ ...context, tabKey: 'another-worksheet' })
  await flush()
  assert(visibleBands().every(e => e.dataset.source !== 'hover'), 'A shortcut cannot restore hover for another worksheet')
  pointer(15, 15)
  window.dispatchEvent(new KeyboardEvent('keydown', { key: 'g', ctrlKey: true }))
  shortcut()
  await flush()
  assert(visibleBands().every(e => e.dataset.source !== 'hover'), 'Shortcut refreshes do not restore an old grid point when the pointer is over a header')
}
