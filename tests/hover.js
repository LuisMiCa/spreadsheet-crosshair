const results = document.getElementById('results')
const selected = document.getElementById('selected')
const sheet = document.getElementById('waffle-grid-container')
const canvas = sheet.querySelector('canvas')
let assertions = 0
const assert = (condition, message) => {
  if (!condition) throw new Error(message)
  assertions++
}
const flush = async () => {
  frameCallbacks.splice(0).forEach((callback) => callback(performance.now()))
}
const pointer = (x, y, type = 'pointermove', options = {}) => {
  const target = document.elementFromPoint(x, y) || document.body
  target.dispatchEvent(
    new PointerEvent(type, {
      bubbles: true,
      clientX: x,
      clientY: y,
      pointerType: 'mouse',
      ...options,
    })
  )
}
const updateTestSettings = (update) => {
  const state = structuredClone(settings[CrosshairSettings.key])
  update(state)
  chrome.storage.local.set({ [CrosshairSettings.key]: state })
}
const visibleBands = () =>
  [...appContainer.querySelectorAll('[data-source]')].filter(
    (element) => element.style.display !== 'none'
  )
const expectHighlights = (
  expectedRows, expectedColumns, hoverRows = [], hoverColumns = []
) => {
  const bands = visibleBands()
  const intervals = (source, axis) => bands
    .filter((element) => element.dataset.source === source &&
      element.dataset.axis === axis)
    .map((element) => [
      parseFloat(element.style[axis === 'row' ? 'top' : 'left']),
      parseFloat(element.style[axis === 'row' ? 'height' : 'width']),
    ])
  for (const [actual, expected] of [
    [intervals('active', 'row'), expectedRows],
    [intervals('active', 'column'), expectedColumns],
    [intervals('hover', 'row'), hoverRows],
    [intervals('hover', 'column'), hoverColumns],
  ]) {
    assert(actual.length === expected.length,
      `Expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`)
    actual.forEach((interval, index) => interval.forEach((value, dimension) => {
      assert(Math.abs(value - expected[index][dimension]) < 0.02,
        `Expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`)
    }))
  }
}
const activeOnly = () => expectHighlights([[40, 20]], [[100, 80]])
const withDomHover = () =>
  expectHighlights([[40, 20]], [[100, 80]], [[134, 1]], [[399, 1]])

// The tall selected row, one-pixel grid lines, and thick frozen separator
// deliberately differ from the selected-cell border's dimensions.
const rowEnds = [20, 40, 60, 64, 85, 106, 127, 148, 169, 190,
  211, 232, 253, 274, 295, 300]
const columnEnds = [30, 100, 180, 260, 400, 600]
const drawGrid = (scroll = 0, density = 1) => {
  canvas.width = 600 * density
  canvas.height = 300 * density
  const context = canvas.getContext('2d')
  context.scale(density, density)
  context.fillStyle = '#fff'
  context.fillRect(0, 0, 600, 300)
  context.fillStyle = '#c4c7c5'
  rowEnds.forEach((end) => context.fillRect(0, end - scroll - 1, 600, 1))
  columnEnds.forEach((end) => context.fillRect(end - 1, 0, 1, 300))
  context.fillRect(0, 60 - scroll, 600, 4)
  // Body text/formatting must not be mistaken for row boundaries.
  context.fillStyle = '#000'
  context.fillText('Some cell text', 75, 75 - scroll)
}

;(async () => {
  drawGrid()
  await flush()
  assert(new SheetsActiveCellLocator().getSheetContainer() === sheet,
    'Google Sheets exposes its sheet container')
  for (const pathname of ['/spreadsheets/d/sheet-id/edit', '/spreadsheets/d/sheet-id/preview',
    '/spreadsheets/u/2/d/sheet-id/edit']) {
    assert(new SheetsActiveCellLocator().getSheetKey({ pathname }) === 'sheet-id',
      'Google account and preview routes share the original workbook settings identity')
  }
  assert(new SheetsActiveCellLocator().getSheetKey({ pathname: '/spreadsheets/d/e/public-id/pubhtml' }) === '',
    'Published HTML links never supply a false interactive workbook identity of e')
  assert(
    locator.getSheetContainer() === sheet,
    'Excel exposes its sheet container'
  )
  pointer(320, 170)
  await flush()
  activeOnly()

  updateTestSettings(state => { state.global.hovered.mode = 'crosshair' })
  await flush()
  withDomHover()
  const opacityBySource = { active: 0.1, 'active-center': 0.04, hover: 0.5 }
  assert(visibleBands().some(element => element.dataset.source === 'active-center'),
    'The selected cell uses a separate fill at the default area strength')
  visibleBands().forEach(element => {
    assert(Math.abs(Number(element.parentElement.style.opacity) - opacityBySource[element.dataset.source]) < 0.000001,
      'Thin hover guides and the reduced selected area retain their own opacity')
  })
  assert(selected.style.top === '', 'Hover does not move the selection')
  assert(
    appContainer.style.pointerEvents === 'none',
    'The overlay passes mouse input'
  )

  pointer(15, 15)
  await flush()
  activeOnly()
  pointer(320, 170)
  pointer(321, 171)
  assert(frameCallbacks.length === 1, 'Pointer moves share one render')
  await flush()
  pointer(320, 170, 'pointerout')
  await flush()
  activeOnly()
  pointer(320, 170)
  window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown' }))
  await flush()
  activeOnly()

  // Modifier presses and key repeats can interleave with pointer movement.
  // They must not alternately clear and restore the hovered guides.
  for (const [key, modifier] of [['Control', 'ctrlKey'], ['Shift', 'shiftKey'],
    ['Alt', 'altKey'], ['Meta', 'metaKey'], ['AltGraph', 'altKey']]) {
    pointer(320, 170)
    await flush()
    for (const repeat of [false, true, true]) {
      window.dispatchEvent(new KeyboardEvent('keydown', { key, [modifier]: true, repeat }))
      await flush()
      withDomHover()
      assert(app.hoverPoint?.x === 320, `${key} alone preserves hover through initial and repeated keydown events`)
      pointer(321, 171, 'pointermove', { [modifier]: true })
      await flush()
      withDomHover()
      pointer(320, 170, 'pointermove', { [modifier]: true })
      await flush()
    }
    window.dispatchEvent(new KeyboardEvent('keyup', { key }))
    await flush()
    withDomHover()
  }
  for (const key of ['ArrowRight', 'c', 'Escape']) {
    window.dispatchEvent(new KeyboardEvent('keydown', { key, ctrlKey: true }))
    await flush()
    activeOnly()
    pointer(320, 170, 'pointermove', { ctrlKey: true })
    await flush()
    withDomHover()
  }
  pointer(320, 170, 'pointerdown', { buttons: 1, ctrlKey: true })
  window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Control', ctrlKey: true, repeat: true }))
  pointer(321, 171, 'pointermove', { buttons: 1, ctrlKey: true })
  await flush()
  activeOnly()
  pointer(321, 171, 'pointerup', { ctrlKey: true })
  await flush()
  withDomHover()

  pointer(320, 170, 'pointerdown', { buttons: 1 })
  await flush()
  activeOnly()
  pointer(320, 170, 'pointerup')
  await flush()
  withDomHover()
  pointer(320, 170, 'pointermove', { pointerType: 'touch' })
  await flush()
  activeOnly()

  await runSelectionDragTests()

  selected.style.height = '23px'
  for (const density of [1, 2]) {
    drawGrid(0, density)
    for (const [offset, top] of [[75, 64], [96, 85], [180, 169], [280, 274]]) {
      pointer(150, 60 + offset)
      await flush()
      expectHighlights([[40, 23]], [[100, 80]], [[top + 20, 1]], [[179, 1]])
    }
  }

  // Header backgrounds can be separate DOM layers, leaving their canvas
  // strips blank even though the body has perfectly readable grid lines.
  drawGrid()
  canvas.getContext('2d').clearRect(0, 0, 30, 300)
  canvas.getContext('2d').clearRect(0, 0, 600, 20)
  pointer(150, 245)
  await flush()
  expectHighlights([[40, 23]], [[100, 80]], [[189, 1]], [[179, 1]])

  // Transparent separators are visible against the sheet's white backing.
  for (const density of [1, 2]) {
    drawGrid(0, density)
    const context = canvas.getContext('2d')
    context.clearRect(0, 0, 600, 300)
    context.fillStyle = 'rgba(0, 0, 0, 0.2)'
    rowEnds.forEach(end => context.fillRect(0, end - 1, 600, 1))
    columnEnds.forEach(end => context.fillRect(end - 1, 0, 1, 300))
    pointer(150 + density, 245)
    await flush()
    expectHighlights([[40, 23]], [[100, 80]], [[189, 1]], [[179, 1]])
  }

  // Row and column separators can be painted in different canvas layers.
  drawGrid()
  const context = canvas.getContext('2d')
  context.clearRect(0, 0, 600, 300)
  context.fillStyle = '#c4c7c5'
  rowEnds.forEach(end => context.fillRect(0, end - 1, 600, 1))
  const columnLayer = document.createElement('canvas')
  columnLayer.width = 600
  columnLayer.height = 300
  Object.assign(columnLayer.style, {
    position: 'absolute', top: '0px', left: '0px', pointerEvents: 'none',
  })
  const columnContext = columnLayer.getContext('2d')
  columnContext.fillStyle = '#c4c7c5'
  columnEnds.forEach(end => columnContext.fillRect(end - 1, 0, 1, 300))
  sheet.appendChild(columnLayer)
  pointer(150, 245)
  await flush()
  expectHighlights([[40, 23]], [[100, 80]], [[189, 1]], [[179, 1]])
  columnLayer.remove()
  drawGrid()
  pointer(150, 340)
  await flush()

  // Scrolling repaints the grid while the pointer remains stationary.
  drawGrid(7)
  selected.style.top = '33px'
  sheet.dispatchEvent(new Event('scroll'))
  await flush()
  expectHighlights([[33, 23]], [[100, 80]], [[287, 1]], [[179, 1]])
  selected.style.top = ''
  selected.style.height = ''
  drawGrid()

  // CSS scaling and device pixel density must not be applied twice.
  sheet.style.transformOrigin = 'top left'
  sheet.style.transform = 'scale(0.8)'
  drawGrid(0, 2)
  pointer(128, 284)
  await flush()
  expectHighlights([[32, 16]], [[80, 64]], [[235, 1]], [[143, 1]])
  sheet.style.transform = ''
  drawGrid()

  // Excel's CSS zoom is already present in the measured cell coordinates.
  sheet.style.zoom = '0.8'
  drawGrid(0, 2)
  // Firefox 140 quantizes CSS zoom. Compare with the actual DOM and painted
  // grid coordinates, rather than assuming that 0.8 is represented exactly.
  const zoomedSheet = sheet.getBoundingClientRect()
  const zoomedCell = selected.getBoundingClientRect()
  const zoomedCanvas = canvas.getBoundingClientRect()
  const zoomX = zoomedCanvas.width / 600, zoomY = zoomedCanvas.height / 300
  pointer(zoomedCanvas.left + 150 * zoomX, zoomedCanvas.top + 280 * zoomY)
  await flush()
  expectHighlights(
    [[zoomedCell.top - zoomedSheet.top, zoomedCell.height]],
    [[zoomedCell.left - zoomedSheet.left, zoomedCell.width]],
    [[zoomedCanvas.top - zoomedSheet.top + 295 * zoomY - 1, 1]],
    [[zoomedCanvas.left - zoomedSheet.left + 180 * zoomX - 1, 1]]
  )
  assert(Math.abs(appContainer.querySelector('[data-layer=active]').getBoundingClientRect().width - zoomedSheet.width) < 0.02,
    'The overlay does not apply Excel zoom a second time')
  sheet.style.zoom = ''
  drawGrid()

  // Hovering the selected row adds only edges, preserving the active fill.
  pointer(150, 110)
  await flush()
  expectHighlights([[40, 20]], [[100, 80]], [[59, 1]], [[179, 1]])
  pointer(45, 150)
  await flush()
  activeOnly()
  pointer(150, 65)
  await flush()
  activeOnly()
  canvas.getContext('2d').clearRect(0, 0, canvas.width, canvas.height)
  pointer(150, 245)
  await flush()
  activeOnly()
  drawGrid()

  pointer(320, 170)
  window.dispatchEvent(new Event('blur'))
  await flush()
  activeOnly()
  pointer(320, 170)
  updateTestSettings(state => { state.global.hovered.mode = 'none' })
  await flush()
  activeOnly()
  updateTestSettings(state => {
    state.global.hovered.mode = 'crosshair'
    CrosshairSettings.override(state, 'book', { bookKey: 'test-sheet' }, true)
    CrosshairSettings.update(state, 'book', { bookKey: 'test-sheet' }, 'hovered', { mode: 'none' })
  })
  await flush()
  activeOnly()
  updateTestSettings(state => {
    CrosshairSettings.update(state, 'book', { bookKey: 'test-sheet' }, 'hovered', { mode: 'crosshair' })
  })
  await flush()
  withDomHover()

  selected.classList.add('ewa-hidden')
  for (const offset of [10, 200]) {
    const range = document.createElement('div')
    range.className = 'ewr-discontinuous-selection'
    Object.assign(range.style, {
      position: 'absolute', left: `${offset}px`, top: `${offset}px`,
      width: '80px', height: '20px', pointerEvents: 'none',
    })
    sheet.appendChild(range)
  }
  window.dispatchEvent(new MouseEvent('click'))
  pointer(320, 170)
  await flush()
  expectHighlights([[20, 10], [200, 20]], [[30, 60], [200, 80]],
    [[134, 1]], [[399, 1]])
  pointer(15, 15)
  await flush()
  expectHighlights([[20, 10], [200, 20]], [[30, 60], [200, 80]])

  // Custom scrollbar controls can overlap the canvas's own DOM rectangle.
  sheet.querySelectorAll('.ewr-discontinuous-selection').forEach((e) => e.remove())
  selected.classList.remove('ewa-hidden')
  updateTestSettings(state => CrosshairSettings.override(state, 'book', { bookKey: 'test-sheet' }, false))
  for (const [orientation, style] of [
    ['vertical', { left: '588px', top: '0px', width: '12px', height: '300px' }],
    ['horizontal', { left: '0px', top: '288px', width: '600px', height: '12px' }],
  ]) {
    const scrollbar = document.createElement('div')
    scrollbar.setAttribute('role', 'scrollbar')
    scrollbar.setAttribute('aria-orientation', orientation)
    Object.assign(scrollbar.style, { position: 'absolute', ...style })
    sheet.appendChild(scrollbar)
  }
  pointer(320, 170)
  await flush()
  withDomHover()
  const assertInsideCells = () => visibleBands().forEach((element) => {
    const x = parseFloat(element.style.left)
    const y = parseFloat(element.style.top)
    assert(x >= 30 && y >= 20, 'Highlights exclude headers')
    assert(x + parseFloat(element.style.width) <= 588,
      'Highlights exclude the vertical scrollbar')
    assert(y + parseFloat(element.style.height) <= 288,
      'Highlights exclude the horizontal scrollbar')
  })
  assertInsideCells()
  pointer(635, 150)
  await flush()
  activeOnly()
  pointer(150, 355)
  await flush()
  activeOnly()

  // Reproduce selections whose bounds scroll underneath fixed rows/columns.
  const pane = document.createElement('div')
  Object.assign(pane.style, {
    position: 'absolute', overflow: 'hidden',
    left: '200px', top: '100px', width: '388px', height: '188px',
  })
  sheet.appendChild(pane)
  pane.appendChild(selected)
  selected.style.left = '-10px'
  selected.style.top = '-10px'
  pointer(15, 15)
  window.dispatchEvent(new Event('scroll'))
  await flush()
  expectHighlights([[100, 10]], [[200, 70]])
  assertInsideCells()
  selected.style.top = '-40px'
  window.dispatchEvent(new Event('scroll'))
  await flush()
  expectHighlights([], [[200, 70]])
  selected.style.top = '170px'
  window.dispatchEvent(new Event('scroll'))
  await flush()
  expectHighlights([[270, 18]], [[200, 70]])

  // The bottom/right hover edges retain their positions when partly clipped.
  const domCell = sheet.querySelector('[role="gridcell"]')
  pane.appendChild(domCell)
  domCell.style.top = '-10px'
  domCell.style.left = '-10px'
  selected.style.top = '-10px'
  pointer(280, 170)
  await flush()
  expectHighlights([[100, 10]], [[200, 70]], [[134, 1]], [[329, 1]])
  assertInsideCells()

  // Legacy clip rectangles also hide selections behind fixed panes.
  pane.style.overflow = 'visible'
  pane.style.clip = 'rect(20px, 200px, 100px, 10px)'
  selected.style.top = '10px'
  pointer(15, 15)
  window.dispatchEvent(new Event('scroll'))
  await flush()
  expectHighlights([[120, 10]], [[210, 60]])

  // Excel can clip the selection overlay itself rather than its parent pane.
  pane.style.clip = 'auto'
  selected.style.top = '-10px'
  selected.style.clip = 'rect(10px, 80px, 20px, 10px)'
  window.dispatchEvent(new Event('scroll'))
  await flush()
  expectHighlights([[100, 10]], [[200, 70]])

  // Native scrollbar widths also need to be removed, including CSS zoom.
  const nativeSheet = document.createElement('div')
  Object.assign(nativeSheet.style, {
    position: 'absolute', left: '700px', top: '60px',
    width: '200px', height: '200px', overflow: 'scroll', zoom: '0.8',
  })
  const nativeContent = document.createElement('div')
  Object.assign(nativeContent.style, { width: '400px', height: '400px' })
  nativeSheet.appendChild(nativeContent)
  document.body.appendChild(nativeSheet)
  const nativeViewport = SheetGeometry.viewport(nativeSheet)
  assert(nativeViewport.width <= nativeSheet.clientWidth * 0.8 + 0.1,
    'Native vertical scrollbar is outside the viewport at fractional zoom')
  assert(nativeViewport.height <= nativeSheet.clientHeight * 0.8 + 0.1,
    'Native horizontal scrollbar is outside the viewport at fractional zoom')
  nativeSheet.remove()
  updateTestSettings(state => { state.global.selected.mode = state.global.hovered.mode = 'none' })
  await flush()
  expectHighlights([], [])

  await runSchedulerTests()
  await runExcelPaneTests()
  runExcelScrollbarTests()
  await runExcelHoverTests()
  runExcelTileTests()
  runExcelKeyTests()
  runSettingsTests()
  runMultipleSelectionTests()
  await runMultipleSelectionInteractionTests()
  runGuideStyleTests()
  await runPanelPreviewTests()
  results.textContent = `PASS: ${assertions} assertions`
  document.title = 'PASS'
})().catch((error) => {
  results.textContent = `FAIL: ${error.message}\n${error.stack}`
  document.title = 'FAIL'
})
