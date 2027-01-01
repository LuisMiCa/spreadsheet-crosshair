;(async () => {
  let assertions = 0
  const assert = (condition, message) => { if (!condition) throw new Error(message); assertions++ }
  const equal = (actual, expected, message) => assert(JSON.stringify(actual) === JSON.stringify(expected),
    `${message}: expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`)
  const flush = async () => {
    for (let count = 0; count < 3; count++) {
      await Promise.resolve()
      frameCallbacks.splice(0).forEach(callback => callback(performance.now()))
    }
  }
  const paintFrame = async () => {
    await Promise.resolve()
    frameCallbacks.splice(0).forEach(callback => callback(performance.now()))
  }
  const notify = async () => { document.dispatchEvent(new Event('spreadsheet-crosshair:wps-changed')); await flush() }
  const hover = (x, y) => new HoverCellLocator(locator).getHighlightRectList({ x, y })
  const visible = source => [...appContainer.querySelectorAll(`[data-source="${source}"]`)].filter(node => node.style.display !== 'none')
  const clip = { x: 40, y: 20, width: 550, height: 270 }
  try {
    await flush()
    assert(locator instanceof WpsActiveCellLocator && createLocator(new URL(fixtureUrl)) instanceof WpsActiveCellLocator,
      'Supported WPS document routes choose the WPS adapter')
    equal(SheetContext.read(locator), { provider: 'wps', bookKey: 'wps:https://eu.wps.com:share:shared-workbook-1234',
      bookName: 'Budget', tabKey: 'sheet:1', tabName: 'January' }, 'WPS uses stable link and worksheet identities')
    equal(locator.getViewport(), clip, 'The viewport excludes headings and scrollbars')
    equal(locator.getHighlightRectList(), [{ x: 120, y: 70, width: 120, height: 50, clip }],
      'Variable cell dimensions are read in native layout units, independently of canvas DPI')
    assert(visible('active').length === 2, 'The real application draws selected row and column guides')
    const verticalBar = document.getElementById('edit-scrollbar-y')
    const horizontalBar = document.getElementById('edit-scrollbar-x')
    verticalBar.style.cssText = 'left:570px;top:20px;right:auto;bottom:auto;width:30px;height:270px'
    horizontalBar.style.cssText = 'left:40px;top:275px;right:auto;bottom:auto;width:530px;height:25px'
    app.hoverPoint = { x: 300, y: 200 }
    app.update()
    equal(visible('hover').length, 2, 'The scrollbar clipping check includes visible hovered guides')
    equal(locator.getViewport(), { x: 40, y: 20, width: 530, height: 255 },
      'WPS excludes overlapping native scrollbar controls from the cell viewport')
    assert([...visible('active'), ...visible('hover')].every(element => {
      const bounds = element.getBoundingClientRect()
      return bounds.right <= verticalBar.getBoundingClientRect().left &&
        bounds.bottom <= horizontalBar.getBoundingClientRect().top
    }), 'Both WPS guide types stop before the scrollbar controls')
    equal(hover(620, 180), [], 'The vertical scrollbar cannot produce hovered guides')
    equal(hover(300, 345), [], 'The horizontal scrollbar cannot produce hovered guides')
    verticalBar.removeAttribute('style')
    horizontalBar.removeAttribute('style')
    app.hoverPoint = null
    await notify()
    const originalRange = ranges[0], originalRect = locator.getHighlightRectList()[0]
    for (const whole of [{ rowFrom: 0, rowTo: 1048575, colFrom: 1, colTo: 2 },
      { rowFrom: 2, rowTo: 3, colFrom: 0, colTo: 16383 }]) {
      ranges = [whole]
      await notify()
      equal(visible('active').length + visible('active-center').length, 0,
        'Whole WPS rows and columns do not paint selected guides')
      equal(hover(300, 200).length, 1, 'Suppressing a whole-axis selection preserves hovered cells')
    }
    ranges = [{ rowFrom: 0, rowTo: 8, colFrom: 0, colTo: 5 }]
    await notify()
    assert(visible('active-center').length === 2 && visible('active').length === 0,
      'An ordinary WPS range covering the viewport remains highlighted at the selected area strength')
    ranges = [originalRange]
    await notify()
    ranges.push({ rowFrom: 3, rowTo: 3, colFrom: 2, colTo: 2 })
    await notify()
    equal(app._selectedRects().map(rect => rect.x), [240], 'The newly added logical range receives the simplified guides')
    ranges.reverse()
    await notify()
    equal(app._selectedRects().map(rect => rect.x), [240], 'Reordering native ranges does not move focus')
    for (const mode of ['row', 'column']) {
      app.options.selected.mode = mode
      equal(app._selectedRects().length, 2, 'Single-axis guides continue to cover all ranges')
    }
    app.options.selected.mode = 'crosshair'
    app.options.selected.simplifySelections = false
    equal(app._selectedRects().length, 2, 'The checkbox can restore both axes for every range')
    app.options.selected.simplifySelections = true
    const origin = locator.getSheetContainer().getBoundingClientRect()
    app.selectionPoint = { x: origin.x + originalRect.x + originalRect.width / 2,
      y: origin.y + originalRect.y + originalRect.height / 2 }
    app.update()
    equal(app._selectedRects().map(rect => rect.x), [120], 'A pointer focus gesture selects an existing logical range')
    ranges = [originalRange]
    await notify()
    const paintedAboveGrid = guide => {
      const bounds = guide.getBoundingClientRect()
      guide.style.pointerEvents = 'auto'
      const painted = document.elementFromPoint(bounds.left + bounds.width / 2, bounds.top + bounds.height / 2) === guide
      guide.style.pointerEvents = 'none'
      return painted
    }
    assert(visible('active').every(paintedAboveGrid), 'Selected guides paint above the native WPS grid stacking context')
    equal(hover(300, 200), [{ x: 240, y: 120, width: 60, height: 25, clip }], 'Hover uses native point-to-cell geometry')
    equal(ranges, [{ rowFrom: 2, rowTo: 2, colFrom: 1, colTo: 1 }], 'Hover leaves the native selection unchanged')
    for (const point of [[50, 120], [100, 70], [635, 160], [200, 355]]) equal(hover(...point), [],
      'Headers, scrollbar edge and outside points hide hover guides')
    document.getElementById('et_canvas').dispatchEvent(new PointerEvent('pointermove', {
      bubbles: true, clientX: 270, clientY: 200, pointerType: 'mouse', buttons: 0,
    }))
    await flush()
    assert(visible('hover').length === 2 && visible('active').length === 2, 'Hovered and selected guides coexist')
    assert(visible('hover').every(paintedAboveGrid), 'Hover guides paint above the native WPS grid')
    merged = { rowFrom: 3, rowTo: 4, colFrom: 2, colTo: 3 }
    equal([hover(300, 200)[0].width, hover(300, 200)[0].height], [160, 65], 'Hover follows the complete merged cell')
    merged = null
    const guidePosition = axis => parseFloat(visible('active').find(node => node.dataset.axis === axis)?.style[axis === 'row' ? 'top' : 'left'])
    // Native thumb drags update WPS geometry and the thumb transform without a
    // DOM scroll event or another pointer event in the grid.
    for (const offset of [4, 8, 12]) {
      normalPane(0, offset)
      document.querySelector('#edit-scrollbar-y .thumb').style.transform = `translateY(${offset}px)`
      await paintFrame()
      assert(guidePosition('row') === 70 - offset, 'Every vertical thumb movement updates selected guides before the polling interval')
    }
    for (const offset of [5, 10, 15]) {
      normalPane(offset, 12)
      document.querySelector('#edit-scrollbar-x .thumb').style.transform = `translateX(${offset}px)`
      await paintFrame()
      assert(guidePosition('column') === 120 - offset, 'Every horizontal thumb movement updates selected guides before the polling interval')
    }
    const oldScrollbar = document.getElementById('edit-scrollbar-y')
    oldScrollbar.replaceWith(oldScrollbar.cloneNode(true))
    locator.getSheetContainer()
    normalPane(15, 16)
    document.querySelector('#edit-scrollbar-y .thumb').style.transform = 'translateY(16px)'
    await paintFrame()
    assert(guidePosition('row') === 54, 'Replacing native scrollbar controls reconnects live layout notifications')
    document.querySelector('#edit-scrollbar-y .thumb').style.transform = 'translateY(20px)'
    await paintFrame()
    normalPane(15, 20)
    await paintFrame()
    assert(guidePosition('row') === 50, 'A delayed native canvas paint follows the thumb without another pointer or scrollbar event')
    await new Promise(resolve => setTimeout(resolve, 100))
    await flush()
    assert(frameCallbacks.length === 0, 'Scroll settling stops requesting animation frames when the sheet is idle')
    normalPane(50, 10); await notify()
    equal(locator.getHighlightRectList()[0], { x: 70, y: 60, width: 120, height: 50, clip }, 'Native scrolling updates cell positions')
    zoom = 1.25; await notify()
    equal(locator.getHighlightRectList()[0], { x: 77.5, y: 70, width: 150, height: 62.5, clip }, 'Zoom preserves fractional native cell dimensions')
    zoom = 1
    normalPane(0, 120)
    panes[0].getGridVisibleAreaInfo = () => ({ rowFrom: 4, rowTo: 8, colFrom: 0, colTo: 5 })
    await notify()
    assert(visible('active').length === 1 && visible('active')[0].dataset.axis === 'column',
      'A selected row outside the rendered WPS range preserves its column guide')
    normalPane(260, 0)
    panes[0].getGridVisibleAreaInfo = () => ({ rowFrom: 0, rowTo: 8, colFrom: 3, colTo: 5 })
    await notify()
    assert(visible('active').length === 1 && visible('active')[0].dataset.axis === 'row',
      'A selected column outside the rendered WPS range preserves its row guide')
    normalPane(260, 120)
    panes[0].getGridVisibleAreaInfo = () => ({ rowFrom: 4, rowTo: 8, colFrom: 3, colTo: 5 })
    await notify()
    assert(visible('active').length === 0, 'Moving both selected WPS axes offscreen hides both guides')
    normalPane()
    await notify()
    assert(visible('active').length === 2, 'Returning to a WPS selection restores both guide axes')
    panes.splice(0)
    addPane(40, 20, 80, 30, { rowFrom: 0, rowTo: 0, colFrom: 0, colTo: 0 })
    addPane(120, 20, 470, 30, { rowFrom: 0, rowTo: 0, colFrom: 1, colTo: 5 }, 80)
    addPane(40, 50, 80, 240, { rowFrom: 1, rowTo: 8, colFrom: 0, colTo: 0 }, 0, 30)
    addPane(120, 50, 470, 240, { rowFrom: 1, rowTo: 8, colFrom: 1, colTo: 5 }, 80, 30)
    ranges = [{ rowFrom: 0, rowTo: 2, colFrom: 0, colTo: 1 }]; await notify()
    const frozen = locator.getHighlightRectList()
    assert(locator.getSelectionGroups().length === 1 && locator.getSelectionGroups()[0].rects.length === 4,
      'Frozen panes do not turn one logical range into multiple selections')
    assert(frozen.length === 4 && new Set(frozen.map(rect => JSON.stringify(rect.clip))).size === 4,
      'Selections spanning frozen panes use independent clipping rectangles')
    equal(hover(100, 95)[0].clip, { x: 40, y: 20, width: 80, height: 30 }, 'Frozen-corner hover uses the fixed pane')
    equal(hover(270, 200)[0].clip, { x: 120, y: 50, width: 470, height: 240 }, 'Scrolling-pane hover stays outside frozen panes')
    normalPane()
    ranges = [{ rowFrom: 1, rowTo: 1, colFrom: 0, colTo: 0 }, { rowFrom: 3, rowTo: 3, colFrom: 2, colTo: 2 }]
    await notify()
    assert(locator.getHighlightRectList().length === 2, 'Discontinuous selections retain each visible range')
    columns[1] = 0; await notify()
    equal(hover(170, 200)[0].width, 60, 'Hidden columns are skipped by the native hit test')
    columns[1] = 120
    document.getElementById('et_grid').style.transform = 'scale(1.25)'
    document.getElementById('et_grid').style.transformOrigin = '0 0'
    await notify()
    equal(locator.getViewport(), { x: 50, y: 25, width: 687.5, height: 337.5 }, 'CSS scaling and device layout units are kept separate')
    document.getElementById('et_grid').style.transform = ''; await notify()
    sheetId = 7; sheetName = 'February'; await notify()
    equal([sheetContext.tabKey, sheetContext.tabName], ['sheet:7', 'February'], 'Worksheet changes refresh settings scope')
    assert(app.hoverPoint === null, 'Changing worksheet clears the old hover position')
    const context = await new Promise(resolve => runtimeListeners.forEach(listener => listener({ type: 'sheet:context' }, {}, resolve)))
    assert(context.provider === 'wps' && context.frameId === 0 && context.panel === undefined, 'The ready grid owns floating settings')
    const viewer = { location: new URL('https://eu.wps.com/cms/docs/preview?sid=shared-workbook-1234') }
    const editor = { location: new URL(fixtureUrl), top: viewer }
    assert(locator.getPanelWindow(editor) === viewer, 'A matching same-origin WPS viewer hosts settings above its toolbar')
    viewer.location = new URL('https://eu.wps.com/cms/docs/preview?sid=other-workbook-5678')
    assert(locator.getPanelWindow(editor) === editor, 'An unrelated workbook cannot become the panel host')
    viewer.location = new URL('https://global.wps.com/cms/docs/preview?sid=shared-workbook-1234')
    assert(locator.getPanelWindow(editor) === editor, 'A different regional origin keeps settings in the editor')
    Object.defineProperty(viewer, 'location', { get() { throw new DOMException('Cross-origin access', 'SecurityError') } })
    assert(locator.getPanelWindow(editor) === editor, 'Inaccessible outer windows keep their local settings panel')
    const previousKey = WpsSdkGeometry.snapshot(APP).layoutKey
    ranges = []
    normalPane(80, 60)
    assert(WpsSdkGeometry.snapshot(APP).layoutKey !== previousKey, 'Scrolling is detectable even when the selection is outside the viewport')
    assert(SheetContext.read(locator)?.provider === 'wps', 'An empty or offscreen selection does not prevent spreadsheet readiness')
    rtl = true; await notify()
    assert(!locator.getSheetContainer() && visible('active').length === 0, 'RTL layouts fail closed')
    rtl = false; paginate = true; await notify()
    assert(!locator.getSheetContainer(), 'Print preview does not produce regular grid guides')
    paginate = false
    const nonGrid = () => {
      let result = false
      runtimeListeners.forEach(listener => listener({ type: 'wps:non-grid' }, {}, value => { result = value }))
      return result
    }
    sheetType = 'anotherNonGridType'
    await notify()
    assert(nonGrid(), 'The native WPS grid check handles a new non-grid type')
    const isGridSheet = sheet.isGridSheet
    delete sheet.isGridSheet
    for (const type of ['xlEtDataBaseSheet', 'xlEtDashBoardSheet', 'xlDbDashBoardSheet',
      'xlEtAppSheet', 'xlEtWorkbenchSheet', 'xlEtFlexPaperSheet']) {
      sheetType = type
      await notify()
      assert(nonGrid() && !SheetContext.read(locator) && !visible('active').length && !visible('hover').length,
        type + ': the non-grid sheet takes precedence over a stale worksheet canvas')
    }
    const grid = document.getElementById('et_grid')
    const container = grid.parentNode, following = grid.nextSibling
    grid.remove()
    await notify()
    assert(nonGrid(), 'The app view remains identifiable after WPS removes the grid')
    container.insertBefore(grid, following)
    sheet.isGridSheet = isGridSheet
    sheetType = null
    ready = false; await notify()
    assert(!nonGrid(), 'An unknown type during loading does not disable a worksheet')
    sheetType = 'xlWorksheet'
    assert(!SheetContext.read(locator), 'Loading grids do not report false readiness')
    ready = true; await notify()
    assert(SheetContext.read(locator)?.provider === 'wps', 'The adapter recovers when the grid becomes ready')
    assert(hitCount > 0, 'Hover exercised the native grid hit test')
    let scrollChanges = 0
    document.addEventListener('spreadsheet-crosshair:wps-changed', () => scrollChanges++)
    window.dispatchEvent(new Event('pagehide'))
    const stopped = scrollChanges
    document.querySelector('#edit-scrollbar-y .thumb').style.transform = 'translateY(20px)'
    await flush()
    assert(scrollChanges === stopped, 'Unloading a WPS editor disconnects scrollbar notifications')
    window.dispatchEvent(new Event('pageshow'))
    await flush()
    const resumed = scrollChanges
    document.querySelector('#edit-scrollbar-y .thumb').style.transform = 'translateY(24px)'
    await paintFrame()
    assert(scrollChanges > resumed, 'Restoring a WPS editor reconnects scrollbar notifications')
    document.getElementById('results').textContent = `PASS: ${assertions} assertions`
    document.title = 'PASS'
  } catch (error) {
    document.getElementById('results').textContent = `FAIL: ${error.message}\n${error.stack}`
    document.title = 'FAIL'
  }
})()
