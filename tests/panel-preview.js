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
}
