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
  renderer.isColEnabled = true
  const expect = (rowY, rowHeight, columnX, columnWidth) => {
    renderer.update()
    const visible = [...container.children].filter(e => e.style.display !== 'none')
    const bounds = root.getBoundingClientRect()
    for (const element of visible) {
      const rect = element.getBoundingClientRect()
      assert(rect.right <= bounds.left + root.clientWidth + 0.1,
        'Frozen Excel panes keep guides off the vertical scrollbar')
      assert(rect.bottom <= bounds.top + root.clientHeight + 0.1,
        'Frozen Excel panes keep guides off the horizontal scrollbar')
    }
    const row = visible.find(e => e.dataset.axis === 'row')
    const column = visible.find(e => e.dataset.axis === 'column')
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
  container.remove()
  outer.remove()
}
