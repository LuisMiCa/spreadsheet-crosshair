function runMultipleSelectionTests() {
  const root = document.createElement('div')
  Object.assign(root.style, { position: 'absolute', left: '40px', top: '500px', width: '600px', height: '300px' })
  const container = document.createElement('div')
  document.body.append(root, container)
  const createRange = (x, y, width, height) => {
    const element = document.createElement('div')
    element.className = 'selection'
    Object.assign(element.style, { position: 'absolute', left: `${x}px`, top: `${y}px`, width: `${width}px`, height: `${height}px` })
    root.appendChild(element)
    return element
  }
  const first = createRange(100, 40, 80, 20)
  const second = createRange(300, 160, 60, 30)
  const borders = Array.from({ length: 4 }, () => {
    const element = document.createElement('div')
    element.className = 'active-cell-border'
    element.style.position = 'absolute'
    root.appendChild(element)
    return element
  })
  const focus = (x, y, width, height) => {
    for (const [index, values] of [[0, { width, height: 1 }], [1, { width: 1, height }],
      [2, { width, height: 1 }], [3, { width: 1, height }]]) {
      Object.assign(borders[index].style, { left: `${x}px`, top: `${y}px`,
        width: `${values.width}px`, height: `${values.height}px` })
    }
  }
  const locator = new SheetsActiveCellLocator()
  locator.getSheetContainer = () => root
  const renderer = new RowHighlighterApp(container, locator)
  Object.assign(renderer.options.selected, { mode: 'crosshair', style: 'highlight', colorMode: 'custom' })
  renderer.options.hovered.mode = 'none'
  const intervals = axis => [...container.querySelectorAll(`[data-source="active"][data-axis="${axis}"]`)]
    .filter(element => element.style.display !== 'none')
    .map(element => [parseFloat(element.style[axis === 'row' ? 'top' : 'left']),
      parseFloat(element.style[axis === 'row' ? 'height' : 'width'])])
  const expect = (actual, expected, message) => assert(JSON.stringify(actual) === JSON.stringify(expected),
    `${message}: expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`)
  const paint = () => renderer.update()
  try {
    focus(300, 160, 60, 30)
    paint()
    expect(intervals('row'), [[160, 30]], 'Sheets uses the native active selection, even when it is not first in DOM order')
    expect(intervals('column'), [[300, 60]], 'Both axes focus on the same active selection')
    root.insertBefore(second, first)
    paint()
    expect(intervals('row'), [[160, 30]], 'Reordering native selection elements does not change focus')
    focus(100, 40, 80, 20)
    paint()
    expect(intervals('row'), [[40, 20]], 'Native keyboard focus can move to another existing selection')
    renderer.options.selected.mode = 'row'
    paint()
    expect(intervals('row'), [[40, 20], [160, 30]], 'Row-only guides still cover every selection')
    renderer.options.selected.mode = 'column'
    paint()
    expect(intervals('column'), [[100, 80], [300, 60]], 'Column-only guides still cover every selection')
    renderer.options.selected.mode = 'crosshair'
    renderer.options.selected.simplifySelections = false
    paint()
    assert(intervals('row').length === 2 && intervals('column').length === 2, 'Disabling simplification restores guides for all selections')
    renderer.options.selected.simplifySelections = true
    second.remove()
    Object.assign(first.style, { width: '200px', height: '100px' })
    paint()
    expect(intervals('row'), [[40, 100]], 'A continuous range retains its full selected height')
    expect(intervals('column'), [[100, 200]], 'A continuous range retains its full selected width')
    Object.assign(first.style, { width: '80px', height: '40px' })
    const fragment = createRange(180, 40, 120, 40)
    paint()
    assert(locator.getSelectionGroups().length === 1 && renderer._selectedRects().length === 2,
      'Adjacent fragments of one continuous selection stay together')
    expect(intervals('column'), [[100, 200]], 'Continuous fragments retain the complete column band')
    fragment.remove()

    const address = document.createElement('input')
    address.id = 't-name-box'
    root.appendChild(address)
    for (const value of ['D:D', '6:6', 'A:ZZ', '$2:$40']) {
      address.value = value
      paint()
      expect(intervals('row'), [], 'Whole-axis Sheets selections suppress every row fragment')
      expect(intervals('column'), [], 'Whole-axis Sheets selections suppress every column fragment')
    }
    address.value = 'D6:E7'
    paint()
    expect(intervals('column'), [[100, 80]], 'An ordinary cell range restores selected guides')
    address.remove()

    const footer = document.createElement('div')
    footer.className = 'waffle-footer-container'
    Object.assign(footer.style, { position: 'absolute', left: '0px', top: '230px', width: '200px', height: '4000px' })
    root.appendChild(footer)
    paint()
    expect(locator.getViewport(), { x: 0, y: 0, width: 600, height: 230 },
      'The Sheets footer ends the cell viewport even when narrower than the sheet')
    const column = container.querySelector('[data-source="active"][data-axis="column"]')
    assert(parseFloat(column.style.top) + parseFloat(column.style.height) === 230,
      'The selected column stops before the Add more rows panel')
    const hoverCell = document.createElement('div')
    hoverCell.setAttribute('role', 'gridcell')
    Object.assign(hoverCell.style, { position: 'absolute', left: '100px', top: '40px', width: '80px', height: '40px' })
    root.appendChild(hoverCell)
    Object.assign(renderer.options.hovered, { mode: 'crosshair', style: 'highlight', colorMode: 'custom' })
    renderer.hoverPoint = { x: 180, y: 550 }
    paint()
    const hoverGuides = [...container.querySelectorAll('[data-source="hover"]')].filter(e => e.style.display !== 'none')
    assert(hoverGuides.length === 2 && hoverGuides.every(e =>
      parseFloat(e.style.top) + parseFloat(e.style.height) <= 230),
    'Hovered Sheets guides also stop before the footer')
    renderer.hoverPoint = null
    renderer.options.hovered.mode = 'none'
    hoverCell.remove()
    expect(new HoverCellLocator(locator).getHighlightRectList({ x: 190, y: 740 }), [],
      'Hover inside the Sheets footer cannot create guides')
    footer.style.top = '-10px'
    paint()
    expect(intervals('column'), [], 'Scrolling the footer over the entire viewport hides guides')
    footer.style.display = 'none'
    paint()
    expect(locator.getViewport().height, 300, 'A hidden footer does not trim the grid')
    footer.remove()

    // Sheets stops laying out distant selections after enough scrolling.
    // Its cell offsets remain, while the hidden scrolling origin stops moving.
    const pane = document.createElement('div')
    pane.className = 'grid4-inner-container'
    Object.assign(pane.style, { position: 'absolute', left: '0px', top: '0px',
      width: '600px', height: '300px', overflow: 'hidden' })
    const overlay = document.createElement('div')
    overlay.className = 'uberlay'
    overlay.id = 'scrollable_right_test'
    Object.assign(overlay.style, { position: 'absolute', left: '0px', top: '0px' })
    const bars = ['x', 'y'].map(axis => {
      const bar = document.createElement('div')
      bar.className = `native-scrollbar-${axis}`
      Object.assign(bar.style, { position: 'absolute', left: '-100px', top: '-100px',
        width: '10px', height: '10px', overflow: 'scroll' })
      const content = document.createElement('div')
      Object.assign(content.style, { width: '10000px', height: '10000px' })
      bar.appendChild(content)
      root.appendChild(bar)
      return bar
    })
    const scroll = (x, y) => { bars[0].scrollLeft = x; bars[1].scrollTop = y }
    root.appendChild(pane)
    pane.appendChild(overlay)
    overlay.appendChild(first)
    first.style.height = '20px'
    paint()
    overlay.style.display = 'none'
    scroll(0, 1500)
    paint()
    expect(intervals('row'), [], 'A hidden distant Sheets range has no visible row')
    expect(intervals('column'), [[100, 80]], 'A hidden distant Sheets range retains its column')
    first.style.left = '160px'
    paint()
    expect(intervals('column'), [[160, 80]], 'Hidden range geometry follows current offsets rather than cached positions')
    scroll(500, 0)
    paint()
    expect(intervals('row'), [[40, 20]], 'A horizontally distant Sheets range retains its row')
    expect(intervals('column'), [], 'A horizontally distant range has no visible column')
    first.style.display = 'none'
    borders.forEach(border => overlay.appendChild(border))
    focus(100, 40, 80, 20)
    scroll(0, 1500)
    paint()
    expect(intervals('row'), [], 'A distant single cell has no visible row')
    expect(intervals('column'), [[100, 80]], 'A hidden single-cell border retains its column')
    assert(overlay.style.display === 'none', 'Reading hidden selection geometry does not unhide the sheet overlay')
    scroll(0, 0)
    overlay.style.display = ''
    paint()
    expect(intervals('row'), [[40, 20]], 'Returning to a single cell restores its row')
    expect(intervals('column'), [[100, 80]], 'Returning to a single cell preserves its column')
    root.append(first, ...borders)
    first.style.display = ''
    pane.remove()
    bars.forEach(bar => bar.remove())

    // Canvas adapters identify logical ranges independently of their pane pieces.
    const clip = { x: 0, y: 0, width: 600, height: 300 }
    const a = { key: 'a', rects: [{ x: 100, y: 40, width: 80, height: 20, clip }] }
    const b = { key: 'b', rects: [{ x: 300, y: 160, width: 60, height: 30, clip }] }
    let groups = [a]
    renderer.locator = { ...locator, getSheetContainer: () => root,
      getSheetContainerStyle: () => ({ left: '40px', top: '500px', width: '600px', height: '300px' }),
      getHighlightRectList: () => groups.flatMap(group => group.rects), getSelectionGroups: () => groups }
    renderer.resetSelectionFocus()
    paint()
    groups = [a, b]
    paint()
    expect(intervals('row'), [[160, 30]], 'A newly Ctrl-selected logical range becomes the focus when no native marker is exposed')
    groups = [b, a]
    paint()
    expect(intervals('row'), [[160, 30]], 'Focus does not depend on selection-array order')
    b.rects[0] = { ...b.rects[0], x: 270, y: 150 }
    paint()
    expect(intervals('row'), [[150, 30]], 'Focus survives scrolling without relying on the old screen coordinates')
    renderer.selectionPoint = { x: 180, y: 550 }
    paint()
    expect(intervals('row'), [[40, 20]], 'Clicking an existing selected range focuses that range')
    groups = [b]
    paint()
    expect(intervals('row'), [[150, 30]], 'Removing the focused range does not leave a stale highlight')
    groups = [a, b]
    renderer.resetSelectionFocus()
    paint()
    expect(intervals('row'), [], 'Ambiguous initial multiple selection does not guess an active range')
    renderer.selectionPoint = { x: 180, y: 550 }
    paint()
    expect(intervals('row'), [[40, 20]], 'A clear focus gesture restores simplified guides after ambiguity')
    renderer.selectionPoint = { x: 620, y: 770 }
    paint()
    expect(intervals('row'), [], 'An unresolved focus gesture cannot leave a previous range highlighted')
    renderer.selectionPoint = null
    groups = [a, { ...b, active: true, rects: [] }]
    paint()
    expect(intervals('row'), [], 'An offscreen active range does not incorrectly highlight an inactive visible range')
    const pieces = [
      { x: 20, y: 40, width: 80, height: 20, clip: { x: 0, y: 0, width: 100, height: 60 } },
      { x: 100, y: 40, width: 100, height: 20, clip: { x: 100, y: 0, width: 500, height: 60 } },
      { x: 20, y: 60, width: 80, height: 40, clip: { x: 0, y: 60, width: 100, height: 240 } },
      { x: 100, y: 60, width: 100, height: 40, clip: { x: 100, y: 60, width: 500, height: 240 } },
    ]
    groups = [{ key: 'frozen-range', rects: pieces, active: true }, b]
    paint()
    assert(renderer._selectedRects().length === 4, 'Simplification keeps every pane fragment of the active range')
    expect(intervals('row'), [[40, 60]], 'The full frozen selection retains its row extent')
    expect(intervals('column'), [[20, 180]], 'The full frozen selection retains its column extent')
    const snapshot = { selections: ['a'], selected: [a.rects[0]], selectedKeys: ['a'], activeSelection: 'a' }
    assert(SheetGeometry.validSelectionGroups(snapshot), 'Bounded logical-range metadata is accepted')
    for (const patch of [{ selectedKeys: [] }, { selectedKeys: ['unknown'] }, { activeSelection: 'unknown' },
      { selections: ['a', 'a'] }, { selections: ['x'.repeat(97)] }]) {
      assert(!SheetGeometry.validSelectionGroups({ ...snapshot, ...patch }), 'Malformed range associations are rejected')
    }
  } finally {
    root.remove()
    container.remove()
  }
}

async function runMultipleSelectionInteractionTests() {
  const saved = structuredClone(settings[CrosshairSettings.key])
  const wasHidden = selected.classList.contains('ewa-hidden')
  const ranges = []
  const create = (x, y, width, height) => {
    const element = document.createElement('div')
    element.className = 'ewr-discontinuous-selection'
    Object.assign(element.style, { position: 'absolute', pointerEvents: 'none',
      left: `${x}px`, top: `${y}px`, width: `${width}px`, height: `${height}px` })
    sheet.appendChild(element)
    ranges.push(element)
    return element
  }
  try {
    selected.classList.add('ewa-hidden')
    const a = create(100, 40, 80, 20)
    updateTestSettings(state => {
      state.books = {}; state.tabs = {}
      Object.assign(state.global.selected, { mode: 'crosshair', style: 'highlight', colorMode: 'custom', simplifySelections: true })
      state.global.hovered.mode = 'none'
    })
    app.resetSelectionFocus()
    window.dispatchEvent(new MouseEvent('click'))
    await flush()
    expectHighlights([[40, 20]], [[100, 80]])
    pointer(350, 235, 'pointerdown', { buttons: 1, ctrlKey: true })
    const b = create(300, 160, 60, 30)
    pointer(350, 235, 'pointerup', { ctrlKey: true })
    await flush()
    expectHighlights([[160, 30]], [[300, 60]])
    assert(!app.selectionDragging, 'A Ctrl-click focuses one range without being mistaken for a drag')
    updateTestSettings(state => { state.global.selected.mode = 'row' })
    await flush()
    expectHighlights([[40, 20], [160, 30]], [])
    updateTestSettings(state => { state.global.selected.mode = 'column' })
    await flush()
    expectHighlights([], [[100, 80], [300, 60]])
    updateTestSettings(state => { state.global.selected.mode = 'crosshair'; state.global.selected.simplifySelections = false })
    await flush()
    expectHighlights([[40, 20], [160, 30]], [[100, 80], [300, 60]])
    updateTestSettings(state => { state.global.selected.simplifySelections = true })
    pointer(180, 110, 'pointerdown', { buttons: 1, ctrlKey: true })
    pointer(180, 110, 'pointerup', { ctrlKey: true })
    await flush()
    expectHighlights([[40, 20]], [[100, 80]])
    sheet.insertBefore(b, a)
    window.dispatchEvent(new MouseEvent('click'))
    await flush()
    expectHighlights([[40, 20]], [[100, 80]])
    // A replacement DOM node is a repaint, not proof of a new logical range.
    const replacement = a.cloneNode()
    a.replaceWith(replacement)
    ranges.push(replacement)
    window.dispatchEvent(new MouseEvent('click'))
    await flush()
    expectHighlights([], [])
    pointer(350, 235, 'pointerdown', { buttons: 1, ctrlKey: true })
    pointer(350, 235, 'pointerup', { ctrlKey: true })
    await flush()
    expectHighlights([[160, 30]], [[300, 60]])
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab' }))
    await flush()
    expectHighlights([], [])
    pointer(180, 110, 'pointerdown', { buttons: 1, ctrlKey: true })
    replacement.remove()
    pointer(180, 110, 'pointerup', { ctrlKey: true })
    await flush()
    expectHighlights([[160, 30]], [[300, 60]])
  } finally {
    ranges.forEach(element => element.remove())
    selected.classList.toggle('ewa-hidden', wasHidden)
    pointer(15, 15, 'pointerup')
    app.resetSelectionFocus()
    chrome.storage.local.set({ [CrosshairSettings.key]: saved })
    await flush()
  }
}
