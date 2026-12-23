async function runExcelPaneTests() {
  const outer = document.createElement('div')
  outer.className = 'ewa-grid-ltr'
  Object.assign(outer.style, {
    position: 'absolute', left: '700px', top: '60px', width: '260px', height: '240px',
  })
  const root = document.createElement('div')
  root.className = 'ewr-grdcontarea-grid ewr-all-native-scroll'
  Object.assign(root.style, {
    position: 'absolute', left: '0px', top: '0px', width: '260px',
    height: '240px', display: 'grid', overflow: 'auto',
    gridTemplateColumns: '30px 70px 600px',
    gridTemplateRows: '20px 40px 600px',
  })
  // Reproduce Excel's current native-scroll CSS grid and sticky sibling panes.
  const panes = {}
  for (const [name, area, top, left] of [
    ['hdrCorner', '1/1/2/2', '0px', '0px'],
    ['pnColHdr', '1/2/2/3', '0px', '30px'],
    ['columnHeaders', '1/3/2/4', '0px', 'auto'],
    ['pnRwHdr', '2/1/3/2', '20px', '0px'],
    ['fixedPane', '2/2/3/3', '20px', '30px'],
    ['hPane', '2/3/3/4', '20px', 'auto'],
    ['rowHeaders', '3/1/4/2', 'auto', '0px'],
    ['vPane', '3/2/4/3', 'auto', '30px'],
    ['base', '3/3/4/4', 'auto', 'auto'],
  ]) {
    const pane = document.createElement('div')
    pane.className = `ewr-panePosition-${name}`
    Object.assign(pane.style, {
      gridArea: area, position: name === 'base' ? 'relative' : 'sticky',
      top, left, backgroundColor: 'white',
    })
    if (name === 'rowHeaders') pane.classList.add('ewr-rowhdrcontainer')
    if (name === 'columnHeaders') pane.classList.add('ewr-colhdrcontainer')
    panes[name] = pane
    root.appendChild(pane)
  }
  outer.appendChild(root)
  document.body.appendChild(outer)
  const selection = document.createElement('div')
  selection.className = 'ewr-cell-selection-highlight-all'
  Object.assign(selection.style, {
    position: 'absolute', top: '10px', left: '20px', width: '80px', height: '20px',
  })
  panes.base.appendChild(selection)
  const locator = new ExcelActiveCellLocator()
  locator.getSheetContainer = () => outer
  const container = document.createElement('div')
  document.body.appendChild(container)
  const renderer = new RowHighlighterApp(container, locator)
  renderer.options.selected.mode = 'crosshair'
  const expect = (rowY, rowHeight, columnX, columnWidth) => {
    renderer.update()
    const visible = [...container.querySelectorAll('[data-source]')].filter(e => e.style.display !== 'none')
    const bounds = root.getBoundingClientRect()
    for (const element of visible) {
      const rect = element.getBoundingClientRect()
      assert(rect.right <= bounds.left + root.clientWidth + 0.1,
        'Frozen Excel panes keep guides off the vertical scrollbar')
      assert(rect.bottom <= bounds.top + root.clientHeight + 0.1,
        'Frozen Excel panes keep guides off the horizontal scrollbar')
    }
    const bands = visible.filter(e => e.dataset.source === 'active')
    const row = bands.find(e => e.dataset.axis === 'row')
    const column = bands.find(e => e.dataset.axis === 'column')
    assert(bands.filter(e => e.dataset.axis === 'row').length === Number(rowHeight > 0),
      'Excel merges pane copies into one selected row band')
    assert(bands.filter(e => e.dataset.axis === 'column').length === Number(columnWidth > 0),
      'Excel merges pane copies into one selected column band')
    assert(!!row === (rowHeight > 0), 'Excel row visibility follows sticky panes')
    if (row) {
      assert(Math.abs(parseFloat(row.style.top) - rowY) < 0.1,
        'Excel scrolling rows do not cover sticky frozen rows')
      assert(Math.abs(parseFloat(row.style.height) - rowHeight) < 0.1,
        'Excel clips the visible part of a scrolling row')
    }
    assert(!!column === (columnWidth > 0), 'Excel column visibility follows sticky panes')
    if (column) {
      assert(Math.abs(parseFloat(column.style.left) - columnX) < 0.1,
        'Excel scrolling columns do not cover sticky frozen columns')
      assert(Math.abs(parseFloat(column.style.width) - columnWidth) < 0.1,
        'Excel clips the visible part of a scrolling column')
    }
  }
  expect(70, 20, 120, 80)
  root.scrollTop = 25
  root.scrollLeft = 35
  expect(60, 5, 100, 65)
  root.scrollTop = 80
  expect(0, 0, 100, 65)
  panes.fixedPane.appendChild(selection)
  selection.style.left = '10px'
  expect(30, 20, 40, 60)
  panes.hPane.appendChild(selection)
  selection.style.left = '20px'
  expect(30, 20, 100, 65)
  panes.vPane.appendChild(selection)
  selection.style.left = '10px'
  expect(0, 0, 40, 60)

  // Excel repeats the active selection in every pane, even when a copy lies
  // outside that pane. The lowest ID belongs to the scrolling base pane.
  // Reproduce the live selectionHighlight0-{pane}-0 overlays rather than
  // moving a single selection between panes.
  selection.remove()
  const copies = []
  for (const [name, id, offsetX, offsetY] of [
    ['fixedPane', 4, 0, 0], ['hPane', 3, 70, 0],
    ['vPane', 2, 0, 40], ['base', 1, 70, 40],
  ]) {
    const active = selection.cloneNode()
    active.id = `selectionHighlight0-${id}-0`
    active.className = 'ewr-cell-selection-highlight-all-after-fluent'
    panes[name].appendChild(active)
    copies.push({ active, offsetX, offsetY })
    // Keep the existing rule that the first selection in each pane is active.
    const other = active.cloneNode()
    other.id = `selectionHighlight5-${id}-0`
    Object.assign(other.style, { top: '100px', left: '120px' })
    panes[name].appendChild(other)
  }
  const select = (x, y, width = 50, height = 20) => {
    for (const { active, offsetX, offsetY } of copies) {
      Object.assign(active.style, {
        left: `${x - offsetX}px`, top: `${y - offsetY}px`,
        width: `${width}px`, height: `${height}px`,
      })
    }
  }
  root.scrollTop = root.scrollLeft = 0
  select(90, 10, 80) // Frozen row, scrolling column.
  expect(30, 20, 120, 80)
  select(10, 50) // Frozen column, scrolling row.
  expect(70, 20, 40, 50)
  select(10, 10) // Frozen corner.
  expect(30, 20, 40, 50)
  select(90, 50, 80) // Scrolling body.
  expect(70, 20, 120, 80)
  root.scrollTop = 25
  root.scrollLeft = 35
  select(90, 10, 80)
  expect(30, 20, 100, 65)
  select(10, 80)
  expect(75, 20, 40, 50)
  select(10, 10)
  expect(30, 20, 40, 50)
  select(90, 50, 80)
  expect(60, 5, 100, 65)
  root.scrollTop = 80
  expect(0, 0, 100, 65)
  select(10, 10)
  copies[0].active.classList.add('ewa-hidden')
  expect(30, 20, 40, 50)
  copies[0].active.classList.remove('ewa-hidden')
  renderer.options.selected.thickness = 2
  renderer.options.selected.style = 'lines'
  const rowEdges = { above: [['row', 30, 2]], below: [['row', 48, 2]], both: [['row', 30, 2], ['row', 48, 2]] }
  const columnEdges = { left: [['column', 40, 2]], right: [['column', 88, 2]], both: [['column', 40, 2], ['column', 88, 2]] }
  for (const rowPosition of CrosshairSettings.rowPositions) {
    for (const columnPosition of CrosshairSettings.columnPositions) {
      Object.assign(renderer.options.selected, { rowPosition, columnPosition })
      renderer.update()
      const bands = [...container.querySelectorAll('[data-source="active"]')]
        .filter(e => e.style.display !== 'none')
        .map(e => [e.dataset.axis,
          parseFloat(e.style[e.dataset.axis === 'row' ? 'top' : 'left']),
          parseFloat(e.style[e.dataset.axis === 'row' ? 'height' : 'width'])])
      assert(JSON.stringify(bands) === JSON.stringify([...rowEdges[rowPosition], ...columnEdges[columnPosition]]),
        `Excel frozen selections retain ${rowPosition}/${columnPosition} lines without duplicate guides`)
    }
  }
  // Excel hides its cell overlay outside the render window, while independent
  // heading highlights continue to expose the selected row/column geometry.
  outer.querySelectorAll('.ewr-cell-selection-highlight-all-after-fluent').forEach(element =>
    element.classList.add('ewa-hidden'))
  const columnHeading = document.createElement('div')
  columnHeading.className = 'ewr-cell-selection-highlight-cols-after-fluent'
  Object.assign(columnHeading.style, { position: 'absolute', left: '20px', top: '18px', width: '80px', height: '2px' })
  panes.columnHeaders.appendChild(columnHeading)
  const rowHeading = document.createElement('div')
  rowHeading.className = 'ewr-cell-selection-highlight-rows-after-fluent'
  Object.assign(rowHeading.style, { position: 'absolute', left: '28px', top: '10px', width: '2px', height: '20px' })
  panes.rowHeaders.appendChild(rowHeading)
  renderer.options.selected.style = 'highlight'
  root.scrollTop = root.scrollLeft = 0
  expect(70, 20, 120, 80)
  root.scrollTop = 1500
  rowHeading.classList.add('ewa-hidden')
  rowHeading.style.display = 'none'
  expect(0, 0, 120, 80)
  root.scrollTop = 0
  root.scrollLeft = 1500
  rowHeading.classList.remove('ewa-hidden')
  rowHeading.style.display = ''
  columnHeading.classList.add('ewa-hidden')
  columnHeading.style.display = 'none'
  expect(70, 20, 0, 0)
  rowHeading.classList.add('ewa-hidden')
  rowHeading.style.display = 'none'
  expect(0, 0, 0, 0)
  root.scrollTop = root.scrollLeft = 0
  for (const heading of [rowHeading, columnHeading]) {
    heading.classList.remove('ewa-hidden')
    heading.style.display = ''
  }
  expect(70, 20, 120, 80)
  copies.forEach(({ active }) => active.classList.remove('ewa-hidden'))
  expect(30, 20, 40, 50)
  const nativeRange = { top: 1, left: 2, bottom: 1048576, right: 2, maxRows: 1048576, maxColumns: 16384 }
  for (const { active } of copies) active.SelectionTouchGrippiesBehavior_fwb = { view: { range: nativeRange } }
  expect(0, 0, 0, 0)
  copies.forEach(({ active }) => active.classList.add('ewa-hidden'))
  expect(0, 0, 0, 0)
  copies.forEach(({ active }) => active.classList.remove('ewa-hidden'))
  Object.assign(nativeRange, { top: 2, bottom: 2, left: 1, right: 16384 })
  expect(0, 0, 0, 0)
  Object.assign(nativeRange, { top: 1, bottom: 90000, left: 2, right: 3 })
  expect(30, 20, 40, 50)
  assert(locator.getHighlightRectList().length > 0,
    'Large ordinary Excel ranges retain their guides; full-axis detection uses logical bounds')
  container.remove()
  outer.remove()
}
