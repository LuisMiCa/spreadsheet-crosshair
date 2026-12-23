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
  const notify = async (name = 'PlaceCellSelection') => { grid.PubSub.publish(name); await flush() }
  const hover = (x, y) => new HoverCellLocator(locator).getHighlightRectList({ x, y })
  const visible = source => [...appContainer.querySelectorAll(`[data-source="${source}"]`)].filter(node => node.style.display !== 'none')
  const clip = { x: 41, y: 21, width: 550, height: 270 }
  try {
    await flush()
    assert(locator instanceof ZohoActiveCellLocator && createLocator(new URL(fixtureUrl)) instanceof ZohoActiveCellLocator,
      'Published WorkDrive spreadsheets select the Zoho provider')
    equal(SheetContext.read(locator), { provider: 'zoho',
      bookKey: 'zoho:https://workdrive.zohopublic.com:published:test-public-workbook-1234',
      bookName: 'Budget', tabKey: 'sheet:0#', tabName: 'January' }, 'Published documents use a stable workbook and worksheet identity')
    equal(locator.getViewport(), clip, 'The viewport excludes headers and scrollbars')
    equal(locator.getHighlightRectList(), [{ x: 121, y: 71, width: 120, height: 50, clip }],
      'Selection uses native variable column widths and row heights, independent of bitmap DPI')
    assert(visible('active').length === 2, 'The actual application paints selected row and column guides')
    const originalRange = ranges[0], originalRect = locator.getHighlightRectList()[0]
    for (const whole of [{ startRow: 0, endRow: 262143, startCol: 1, endCol: 1 },
      { startRow: 2, endRow: 2, startCol: 0, endCol: 2047 },
      { startRow: 0, endRow: 262143, startCol: 0, endCol: 2047 }]) {
      ranges = [whole]
      await notify()
      equal(visible('active').length + visible('active-center').length, 0,
        'Whole Zoho rows, columns and sheets do not paint selected guides')
      equal(hover(300, 200).length, 1, 'Whole-axis selections preserve hovered cell guides')
    }
    ranges = [{ startRow: 0, endRow: 8, startCol: 0, endCol: 5 }]
    await notify()
    assert(visible('active-center').length === 2 && visible('active').length === 0,
      'An ordinary Zoho range covering the viewport remains highlighted at the selected area strength')
    ranges = [originalRange]
    await notify()
    ranges.push({ startRow: 3, endRow: 3, startCol: 2, endCol: 2 })
    await notify()
    equal(app._selectedRects().map(rect => rect.x), [241], 'The newly added logical range receives the simplified guides')
    ranges.reverse()
    await notify()
    equal(app._selectedRects().map(rect => rect.x), [241], 'Reordering native ranges does not move focus')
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
    equal(app._selectedRects().map(rect => rect.x), [121], 'A pointer focus gesture selects an existing logical range')
    ranges = [originalRange]
    await notify()
    equal(hover(300, 200), [{ x: 241, y: 121, width: 60, height: 25, clip }], 'Hover finds a different cell without changing selection')
    equal(ranges[0], { startRow: 2, endRow: 2, startCol: 1, endCol: 1 }, 'Hover never writes the native selection')
    for (const point of [[50, 120], [100, 70], [635, 160], [200, 355]]) equal(hover(...point), [], 'Headers, scrollbar edge and outside points hide hover guides')
    grid.canvas.canvas.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, clientX: 270, clientY: 200, pointerType: 'mouse', buttons: 0 }))
    await flush()
    assert(visible('hover').length === 2 && visible('active').length === 2, 'Hovered and selected guides coexist')
    merged = { range: [3, 2, 4, 3] }
    equal([hover(300, 200)[0].width, hover(300, 200)[0].height], [160, 65], 'Merged cells use the complete merged range')
    merged = null
    normalPane(50, 10)
    await notify('scroll')
    equal(locator.getHighlightRectList()[0], { x: 71, y: 61, width: 120, height: 50, clip }, 'Native scrolling updates selection geometry')
    zoom = 1.25
    await notify('scale')
    equal(locator.getHighlightRectList()[0], { x: 78.5, y: 71, width: 150, height: 62.5, clip }, 'Zoom scales positions, dimensions and scroll offsets')
    zoom = 1
    normalPane(0, 120)
    panes[0].grid.iHave.startRow = 3
    await notify('scroll')
    assert(visible('active').length === 1 && visible('active')[0].dataset.axis === 'column',
      'Scrolling the selected row out of view preserves its visible column guide')
    normalPane(220, 0)
    panes[0].grid.iHave.startCol = 2
    await notify('scroll')
    assert(visible('active').length === 1 && visible('active')[0].dataset.axis === 'row',
      'Scrolling the selected column out of view preserves its visible row guide')
    normalPane(220, 120)
    Object.assign(panes[0].grid.iHave, { startRow: 3, startCol: 2 })
    await notify('scroll')
    assert(visible('active').length === 0, 'Scrolling both selected axes out of view hides their guides')
    normalPane()
    await notify('scroll')
    assert(visible('active').length === 2, 'Returning to the selection restores both guide axes')
    panes.splice(0).forEach(pane => pane.container.remove())
    addPane(40, 20, 80, 30, { startRow: 0, endRow: 0, startCol: 0, endCol: 0 })
    addPane(120, 20, 470, 30, { startRow: 0, endRow: 0, startCol: 1, endCol: 5 }, 80)
    addPane(40, 50, 80, 240, { startRow: 1, endRow: 8, startCol: 0, endCol: 0 }, 0, 30)
    addPane(120, 50, 470, 240, { startRow: 1, endRow: 8, startCol: 1, endCol: 5 }, 80, 30)
    ranges = [{ startRow: 0, endRow: 2, startCol: 0, endCol: 1 }]
    await notify('freeze')
    const frozen = locator.getHighlightRectList()
    assert(locator.getSelectionGroups().length === 1 && locator.getSelectionGroups()[0].rects.length === 4,
      'Frozen panes do not turn one logical range into multiple selections')
    assert(frozen.length === 4 && new Set(frozen.map(rect => JSON.stringify(rect.clip))).size === 4,
      'A selection crossing frozen rows and columns has four independently clipped regions')
    equal(hover(100, 95)[0].clip, { x: 41, y: 21, width: 80, height: 30 }, 'Frozen-corner hover uses its own pane')
    equal(hover(270, 200)[0].clip, { x: 121, y: 51, width: 470, height: 240 }, 'Scrolling-pane hover stays outside frozen headers')
    normalPane()
    ranges = [{ startRow: 1, endRow: 1, startCol: 0, endCol: 0 }, { startRow: 3, endRow: 3, startCol: 2, endCol: 2 }]
    await notify('PlaceRangeSelection')
    assert(locator.getHighlightRectList().length === 2, 'Discontinuous selections retain each visible range')
    columns[1] = 0
    await notify('scale')
    equal(hover(170, 200)[0].width, 60, 'Hidden columns are skipped by the native hit test')
    columns[1] = 120
    sheetId = '7#'; sheetName = 'February'
    await notify()
    equal([sheetContext.tabKey, sheetContext.tabName], ['sheet:7#', 'February'], 'Native worksheet switching refreshes the settings scope')
    assert(app.hoverPoint === null, 'Changing worksheet clears the old hover position')
    const contextResponse = await new Promise(resolve => runtimeListeners.forEach(listener => listener({ type: 'sheet:context' }, {}, resolve)))
    assert(contextResponse.panel === undefined && contextResponse.frameId === 0 && contextResponse.provider === 'zoho',
      'The toolbar receives the owning frame for floating settings')
    for (const url of ['https://sheet.zoho.com/sheet/open/private-workbook-1234',
      'https://workdrive.zoho.eu/file/private-workbook-1234',
      'https://sheet.zohoexternal.in/sheet/open/shared-workbook-1234',
      'https://sheet.zohopublic.com.au/sheet/published/shared-workbook-1234']) {
      assert(createLocator(new URL(url)) instanceof ZohoActiveCellLocator, 'Regular, regional and shared editor routes select the native Zoho adapter')
      const candidate = new ZohoActiveCellLocator(url)
      assert(SheetContext.read(candidate)?.bookKey === ZohoLinks.document(url).key,
        'All supported route kinds use the existing native geometry adapter and floating context')
    }
    const initialURL = locator.documentURL
    locator.documentURL = 'https://sheet.zoho.eu/sheet/open/private-workbook-1234'
    runtimeListeners.forEach(listener => listener({ type: 'zoho:document-changed' }, {}, () => {}))
    await flush()
    equal(sheetContext.bookKey, 'zoho:https://sheet.zoho.eu:file:private-workbook-1234', 'A URL-only editor navigation refreshes the workbook scope')
    locator.documentURL = 'https://sheet.zoho.eu/sheet/open/another-workbook-1234'
    await notify()
    equal(sheetContext.bookKey, 'zoho:https://sheet.zoho.eu:file:another-workbook-1234', 'Switching private workbooks does not retain the old settings identity')
    locator.documentURL = 'https://sheet.zoho.eu/sheet/editor.do?doc=secret-session'
    await notify()
    equal(sheetContext.bookKey, 'zoho:https://sheet.zoho.eu:editor:native-document-1234', 'Unknown editor query formats use native document metadata without retaining session secrets')
    locator.documentURL = initialURL
    await notify()
    const nativeSDK = window.sPlusPlus
    delete window.sPlusPlus
    await notify()
    assert(!locator.getSheetContainer() && visible('active').length === 0, 'Generic WorkDrive pages without a native spreadsheet grid remain inactive')
    window.sPlusPlus = nativeSDK
    await notify()
    assert([...grid.PubSub.callbacks.values()].every(listeners => listeners.length === 1), 'Repeated reads never duplicate native subscriptions')
    flip = true
    await notify('flip')
    assert(!locator.getSheetContainer() && visible('active').length === 0 && hover(270, 200).length === 0,
      'Unsupported RTL grids hide stale guides')
    flip = false
    await notify('flip')
    const width = grid.rect.width
    grid.rect.width = NaN
    await notify('scale')
    assert(!locator.getSheetContainer(), 'Invalid geometry fails closed')
    grid.rect.width = width
    await notify('scale')
    assert(locator.getSheetContainer(), 'A valid renderer recovers after a transient invalid snapshot')
    let responses = 0
    const response = () => responses++
    document.addEventListener('spreadsheet-crosshair:zoho-geometry-response', response)
    for (const detail of ['{', JSON.stringify({ id: 1.5 }), 'x'.repeat(1025)]) {
      document.dispatchEvent(new CustomEvent('spreadsheet-crosshair:zoho-geometry-request', { detail }))
    }
    equal(responses, 0, 'Malformed requests receive no geometry')
    document.removeEventListener('spreadsheet-crosshair:zoho-geometry-response', response)
    window.dispatchEvent(new Event('pagehide'))
    assert([...grid.PubSub.callbacks.values()].every(listeners => listeners.length === 0), 'Closing the page releases native subscriptions')
    document.getElementById('results').textContent = `PASS: ${assertions} assertions`
    document.title = 'PASS'
  } catch (error) {
    document.getElementById('results').textContent = `FAIL: ${error.message}\n${error.stack}`
    document.title = 'FAIL'
  }
})()
