;(async () => {
  const results = document.getElementById('results')
  let assertions = 0
  const assert = (condition, message) => { if (!condition) throw new Error(message); assertions++ }
  const equal = (actual, expected, message) => assert(JSON.stringify(actual) === JSON.stringify(expected),
    `${message}: expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`)
  const flush = async () => {
    await Promise.resolve(); await Promise.resolve(); await Promise.resolve()
    frameCallbacks.splice(0).forEach(callback => callback(performance.now()))
    await Promise.resolve()
    frameCallbacks.splice(0).forEach(callback => callback(performance.now()))
  }
  const notify = async name => {
    callbacks.get(name)?.forEach(callback => callback())
    await flush()
  }
  const cell = rect => rect && { x: rect.x, y: rect.y, width: rect.width, height: rect.height, clip: rect.clip }
  const hover = (x, y) => new HoverCellLocator(locator).getHighlightRectList({ x, y })
  const visible = source => [...appContainer.querySelectorAll(`[data-source="${source}"]`)]
    .filter(element => element.style.display !== 'none')
  try {
    await flush()
    assert(locator instanceof OnlyOfficeActiveCellLocator, 'The versioned ONLYOFFICE editor chooses its own provider')
    assert(createLocator(new URL('https://docs.google.com/spreadsheets/d/example/edit')) instanceof SheetsActiveCellLocator,
      'Sheets retains its provider')
    assert(createLocator(new URL('https://excel.cloud.microsoft/x/workbook')) instanceof ExcelActiveCellLocator,
      'Excel retains its provider')
    equal(SheetContext.read(locator), { provider: fixtureProvider, bookKey: docspaceKey, ...(fixtureProvider === 'cryptpad' ? { panel: 'popup' } : {}), bookName: 'Budget.xlsx',
      tabKey: 'sheet:sheet-17', tabName: 'January' }, 'DocSpace supplies the stable workbook identity')
    equal(locator.getViewport(), { x: 30, y: 20, width: 570, height: 280 }, 'Retina canvas headers are excluded')
    equal(cell(locator.getHighlightRectList()[0]), { x: 90, y: 70, width: 80, height: 40,
      clip: { x: 30, y: 20, width: 570, height: 280 } }, 'Selected cells use render coordinates and variable row heights')
    assert(visible('active').length > 0, 'The actual app paints selected guides')
    if (fixtureProvider === 'cryptpad') {
      docspaceKey = documentKey('4321')
      runtimeListeners.forEach(listener => listener({ type: 'cryptpad:document-changed' }, {}, () => {}))
      await flush()
      equal(sheetContext.bookKey, docspaceKey, 'A hidden-hash URL replacement refreshes the CryptPad workbook scope')
    }
    const activeRow = visible('active').find(element => element.dataset.axis === 'row')
    equal([parseFloat(activeRow.style.top), parseFloat(activeRow.style.height)], [70, 40], 'The selected guide aligns with its cell')
    const originalRange = view.model.selectionRange.ranges[0]
    const savedMetrics = metrics
    metrics = new Map([...metrics, ['0:0', { left: 60, top: 40, width: 120, height: 60 }],
      ['5:8', { left: 1000, top: 520, width: 200, height: 80 }],
      ['1:0', { left: 180, top: 40, width: 160, height: 60 }],
      ['1:8', { left: 180, top: 520, width: 160, height: 80 }],
      ['0:2', { left: 60, top: 140, width: 120, height: 80 }],
      ['5:2', { left: 1000, top: 140, width: 200, height: 80 }]])
    for (const range of [{ c1: 1, c2: 1, r1: 0, r2: 1048575 },
      { c1: 0, c2: 16383, r1: 2, r2: 2 }]) {
      view.model.selectionRange.ranges = [range]
      await notify('asc_onSelectionChanged')
      equal(visible('active').length + visible('active-center').length, 0,
        'Whole ONLYOFFICE rows and columns do not paint selected guides')
      equal(hover(260, 185).length, 1, 'Whole-axis selection does not disable hovered cells')
    }
    view.model.selectionRange.ranges = [{ c1: 0, c2: 5, r1: 0, r2: 8 }]
    await notify('asc_onSelectionChanged')
    assert(visible('active-center').length === 2 && visible('active').length === 0,
      'An ordinary range covering the ONLYOFFICE viewport remains highlighted at the selected area strength')
    metrics = savedMetrics
    view.model.selectionRange.ranges = [originalRange, { c1: 2, r1: 3, c2: 2, r2: 3 }]
    view.model.selectionRange.activeCellId = 0
    await notify('asc_onSelectionChanged')
    equal(app._selectedRects().map(rect => rect.x), [90], 'Native active-range identity takes priority over a newly added range')
    view.model.selectionRange.activeCellId = 1
    await notify('asc_onSelectionChanged')
    equal(app._selectedRects().map(rect => rect.x), [170], 'Native focus can move between existing separate ranges')
    for (const mode of ['row', 'column']) {
      app.options.selected.mode = mode
      equal(app._selectedRects().length, 2, 'Single-axis selection guides retain every native range')
    }
    app.options.selected.mode = 'crosshair'
    app.options.selected.simplifySelections = false
    equal(app._selectedRects().length, 2, 'Disabling simplification restores all native ranges')
    app.options.selected.simplifySelections = true
    view.model.selectionRange.ranges[0] = { c1: 1000, r1: 1000, c2: 1000, r2: 1000 }
    view.model.selectionRange.activeCellId = 0
    await notify('asc_onSelectionChanged')
    equal(app._selectedRects(), [], 'An offscreen active range does not select a different visible range')
    view.model.selectionRange.ranges = Array.from({ length: 32 }, (_, index) =>
      ({ c1: 10 + index, r1: 10, c2: 10 + index, r2: 10 })).concat({ c1: 2, r1: 3, c2: 2, r2: 3 })
    view.model.selectionRange.activeCellId = 32
    await notify('asc_onSelectionChanged')
    equal(app._selectedRects().map(rect => rect.x), [170], 'The bounded geometry payload still includes the actual active range beyond the first 32 selections')
    view.model.selectionRange.ranges = [originalRange]
    delete view.model.selectionRange.activeCellId
    Asc.editor.asc_getActiveCell = () => { throw new Error('Active focus temporarily unavailable') }
    await notify('asc_onSelectionChanged')
    assert(locator.getHighlightRectList().length === 1, 'An unavailable optional focus getter does not break ordinary selection geometry')
    delete Asc.editor.asc_getActiveCell

    // Native cell metrics are available only inside the rendered panes.
    // A visible column still needs a guide when its selected row is distant.
    const selectionMetrics = metrics
    view.visibleRange = { c1: 0, r1: 100, c2: 5, r2: 108 }
    metrics = new Map([['1:100', { left: 180, top: 40, width: 160, height: 40 }]])
    await notify('asc_onDocumentPlaceChanged')
    assert(visible('active').length === 1 && visible('active')[0].dataset.axis === 'column',
      'A distant selected row preserves its visible column without offscreen cell metrics')
    view.visibleRange = { c1: 100, r1: 0, c2: 105, r2: 8 }
    metrics = new Map([['100:2', { left: 60, top: 140, width: 200, height: 80 }]])
    await notify('asc_onDocumentPlaceChanged')
    assert(visible('active').length === 1 && visible('active')[0].dataset.axis === 'row',
      'A distant selected column preserves its visible row without offscreen cell metrics')
    view.visibleRange = { c1: 100, r1: 100, c2: 105, r2: 108 }
    await notify('asc_onDocumentPlaceChanged')
    assert(visible('active').length === 0, 'Moving both selected axes offscreen hides both guides')
    view.visibleRange = { c1: 0, r1: 0, c2: 5, r2: 8 }
    metrics = selectionMetrics
    await notify('asc_onDocumentPlaceChanged')
    assert(visible('active').length === 2, 'Returning to an ONLYOFFICE selection restores both guide axes')

    let hovered = hover(260, 185)[0]
    equal(cell(hovered), { x: 170, y: 110, width: 100, height: 20,
      clip: { x: 30, y: 20, width: 570, height: 280 } }, 'Hover locates a different cell without changing selection')
    equal(lastHit, { x: 440, y: 250 }, 'Pointer coordinates are converted to native bitmap units')
    for (const point of [[50, 100], [100, 65], [641, 200], [200, 361]]) {
      equal(hover(...point), [], 'Headers, scrollbar edge and outside points do not produce hover guides')
    }
    document.getElementById('ws-canvas').dispatchEvent(new PointerEvent('pointermove', {
      bubbles: true, clientX: 260, clientY: 185, pointerType: 'mouse', buttons: 0,
    }))
    await flush()
    assert(visible('hover').length > 0 && visible('active').length > 0, 'Selected and hovered guides coexist')
    merged = { left: 340, top: 220, width: 300, height: 100 }
    equal([hover(260, 185)[0].width, hover(260, 185)[0].height], [150, 50], 'Merged hover cells use their whole bounds')
    merged = null

    documentId = 'new-version-key'
    worksheetId = 'sheet-23'; worksheetName = 'February'
    await notify('asc_onActiveSheetChanged')
    equal(sheetContext.bookKey, docspaceKey, 'A version-key change preserves workbook settings identity')
    equal([sheetContext.tabKey, sheetContext.tabName], ['sheet:sheet-23', 'February'], 'Native worksheet changes refresh the settings scope')
    assert(app.hoverPoint === null, 'Changing worksheet clears the old hover position')
    assert([...callbacks.values()].every(listeners => listeners.size === 1), 'Repeated reads never duplicate editor callbacks')
    assert(Asc.editor.wb.isDocumentPlaceChangedEnabled, 'Native scroll notifications are enabled')
    docspaceKey = documentKey('5678')
    documentId = 'a-different-document'
    await notify('asc_onDocumentContentReady')
    equal(sheetContext.bookKey, docspaceKey, 'Reusing an editor for a different file refreshes its DocSpace identity')

    // Recorded native positions for a range crossing both frozen axes after a scroll.
    view.topLeftFrozenCell = { getCol0: () => 1, getRow0: () => 1 }
    view.frozenOffset = { offsetX: 120, offsetY: 40 }
    view.visibleRange = { c1: 3, r1: 4, c2: 5, r2: 8 }
    view.model.selectionRange.ranges = [{ c1: 0, r1: 0, c2: 3, r2: 4 }]
    metrics = new Map([
      ['0:0', { left: 60, top: 40, width: 120, height: 40 }],
      ['0:4', { left: 60, top: 80, width: 120, height: 80 }],
      ['3:0', { left: 180, top: 40, width: 200, height: 40 }],
      ['3:4', { left: 180, top: 80, width: 200, height: 80 }],
    ])
    await notify('asc_onDocumentPlaceChanged')
    const frozenRects = locator.getHighlightRectList()
    assert(locator.getSelectionGroups().length === 1 && locator.getSelectionGroups()[0].rects.length === 4,
      'Frozen-pane pieces retain one logical selection identity')
    equal(frozenRects.length, 4, 'A selection crossing frozen panes is split into four visible pieces')
    equal(frozenRects.map(rect => [rect.x, rect.y, rect.width, rect.height]),
      [[30, 20, 60, 20], [30, 40, 60, 40], [90, 20, 100, 20], [90, 40, 100, 40]],
      'Scrolled and frozen selections retain their own render origins')
    equal(frozenRects.map(rect => rect.clip), [
      { x: 30, y: 20, width: 60, height: 20 }, { x: 30, y: 40, width: 60, height: 260 },
      { x: 90, y: 20, width: 510, height: 20 }, { x: 90, y: 40, width: 510, height: 260 },
    ], 'Each piece clips at its frozen pane boundaries')
    hitColumn = 3; hitRow = 4
    equal(cell(hover(180, 130)[0]), { x: 90, y: 40, width: 100, height: 40,
      clip: { x: 90, y: 40, width: 510, height: 260 } }, 'Scrolled hover stays out of frozen panes')
    view.model.selectionRange.ranges = [{ c1: 1, r1: 2, c2: 1, r2: 2 }]
    equal(locator.getHighlightRectList(), [], 'An offscreen selected cell has no stale visible guide')

    view.topLeftFrozenCell = null; view.frozenOffset = { offsetX: 0, offsetY: 0 }
    view.visibleRange = { c1: 0, r1: 0, c2: 5, r2: 8 }
    view.cellsLeft = view.cellsTop = 0
    metrics = new Map([['1:2', { left: 120, top: 100, width: 160, height: 80 }]])
    equal(locator.getViewport(), { x: 0, y: 0, width: 600, height: 300 }, 'Hidden headings expose the whole canvas')
    const canvas = document.getElementById('ws-canvas')
    canvas.style.width = '450px'; canvas.style.height = '225px'
    const zoomed = locator.getHighlightRectList()[0]
    equal([zoomed.x, zoomed.y, zoomed.width, zoomed.height], [45, 37.5, 60, 30], 'CSS scaling and browser zoom preserve cell alignment')
    canvas.style.width = ''; canvas.style.height = ''
    metrics.get('1:2').width = 0
    equal(locator.getHighlightRectList(), [], 'Hidden columns produce no guides')
    metrics.get('1:2').width = 160
    preview = true
    equal(SheetContext.read(locator), null, 'Print preview disables normal-sheet geometry')
    preview = false; rightToLeft = true
    equal(SheetContext.read(locator), null, 'Unsupported RTL layouts do not draw incorrect guides')
    rightToLeft = false
    const savedApi = Asc.editor
    Asc.editor = null
    equal(SheetContext.read(locator), null, 'An unloaded editor removes the ready workbook context')
    Asc.editor = savedApi
    canvas.id = 'not-a-spreadsheet'
    equal(SheetContext.read(locator), null, 'A document without the spreadsheet canvas is not supported')
    canvas.id = 'ws-canvas'
    window.editor = savedApi; Asc.editor = null
    assert(SheetContext.read(locator)?.bookKey === docspaceKey, 'The legacy editor global used by CryptPad is supported')
    window.editorCell = savedApi; delete window.editor
    assert(SheetContext.read(locator)?.bookKey === docspaceKey, 'The alternate spreadsheet editor global is supported')
    delete window.editorCell; Asc.editor = savedApi

    // Production SDKs rename layout members, including the Range fields. This
    // fixture deliberately has no wb, wsViews, getCellMetrics or Range.c1/c2.
    class PackedRange {
      constructor(c1, r1, c2, r2) { this.p0 = c1; this.p1 = r1; this.p2 = c2; this.p3 = r2 }
    }
    class PackedPane {
      constructor() { this.offsetX = this.offsetY = 0 }
    }
    class PackedView {
      constructor() {
        this.v = new PackedRange(0, 0, 5, 8)
        this.hx = 60; this.hy = 40; this.frozen = null; this.fx = this.fy = 0
        this.model = { getSelection: () => ({ a: [new PackedRange(1, 2, 1, 2)] }) }
      }
      g(c, r, merge) {
        const pane = this.p(c, r)
        return { left: this.x(c) - pane.offsetX, top: this.y(r) - pane.offsetY,
          width: c === 1 ? 160 : 200, height: r === 2 ? 80 : 40 }
      }
      p(c, r) {
        if (this.frozen) {
          const column = this.frozen.a() - 1, row = this.frozen.b() - 1
          const pane = new PackedRange(this.f0(), this.f1(), column, row)
        }
        return new PackedPane()
      }
      h() { return { left: this.hx, top: this.hy } }
      o() { return { offsetX: this.fx, offsetY: this.fy } }
      f0() { return 0 }
      f1() { return 0 }
      x(c) { return c === 1 ? 180 : 340 }
      y(r) { return r === 2 ? 140 : 220 }
      ch(x, nullable) { return { q: 2, left: 340, right: 540 } }
      rh(y, nullable) { return { z: 3, top: 220, bottom: 260 } }
      a(merge) { return this.e(1, 2) }
      e(c, r) {
        const firstColumn = this.v.p0, firstRow = this.v.p1
        return { asc_getWidth: () => 160 }
      }
      preview() { return this.parent.pv.started() }
    }
    const packed = new PackedView()
    const packedState = { active: false, started() { return this.active }, clean() { throw new Error('Print preview must not be closed') } }
    const packedWorkbook = { q: () => packed, pv: packedState }
    packed.parent = packedWorkbook
    let positionNotifications = false
    const packedApi = {
      z: packedWorkbook,
      asc_getActiveCellCoord(merge) { const $active = this.z.q(); return $active.a(merge) },
      asc_closePrintPreview() { this.z.pv.clean(true) },
      asc_getDocumentName: () => 'Budget.xlsx',
      asc_getActiveWorksheetIndex: savedApi.asc_getActiveWorksheetIndex,
      asc_getWorksheetId: savedApi.asc_getWorksheetId,
      asc_getWorksheetName: savedApi.asc_getWorksheetName,
      asc_registerCallback: savedApi.asc_registerCallback,
      asc_unregisterCallback: savedApi.asc_unregisterCallback,
      asc_SetDocumentPlaceChangedEnabled(value) { positionNotifications = value },
    }
    Asc.Range = PackedRange
    Asc.editor = packedApi
    packedApi.asc_getActiveCell = () => new PackedRange(1, 2, 1, 2)
    equal(OnlyOfficeSdkGeometry.activeCell(packedApi), { c1: 1, r1: 2, c2: 1, r2: 2 },
      'The exported active-cell getter resolves compiled range field names')
    const packedAdapter = OnlyOfficeSdkGeometry.read(packedApi)
    equal(packedAdapter.view.getVisibleRange(), { c1: 0, r1: 0, c2: 5, r2: 8 }, 'Compiled range fields are resolved without fixed aliases')
    equal(packedAdapter.view.model.selectionRange.ranges, [{ c1: 1, r1: 2, c2: 1, r2: 2 }],
      'Compiled selections expose only normalized numeric range geometry')
    packed.frozen = { a: () => 1, b: () => 2 }; packed.fx = 120; packed.fy = 100
    const packedFrozen = packedAdapter.view.getFrozenCell()
    equal([packedFrozen.getCol0(), packedFrozen.getRow0()], [1, 2], 'Compiled frozen-cell getters are resolved from the pane geometry')
    equal(packedAdapter.view.getFrozenPaneOffset(), { offsetX: 120, offsetY: 100 }, 'Compiled frozen offsets retain native bitmap units')
    equal([packedAdapter.view._getFrozenScrollCol0(), packedAdapter.view._getFrozenScrollRow0()], [0, 0],
      'Compiled frozen origins are resolved without assuming their private names')
    packed.frozen = null; packed.fx = packed.fy = 0
    await notify('asc_onDocumentContentReady')
    assert(SheetContext.read(locator)?.bookKey === docspaceKey, 'A compiled editor becomes a ready DocSpace workbook')
    equal(cell(locator.getHighlightRectList()[0]), { x: 90, y: 70, width: 80, height: 40,
      clip: { x: 30, y: 20, width: 570, height: 280 } }, 'Compiled selected-cell coordinates align with the grid')
    equal(cell(hover(260, 185)[0]), { x: 170, y: 110, width: 100, height: 20,
      clip: { x: 30, y: 20, width: 570, height: 280 } }, 'Compiled cursor methods retain hover guides')
    assert(positionNotifications, 'Compiled editors also enable scroll notifications')
    assert(visible('active').length > 0, 'The app paints guides for a compiled production-style editor')
    packedState.active = true
    equal(SheetContext.read(locator), null, 'Compiled print preview also hides normal worksheet guides')
    packedState.active = false
    docspaceKey = documentKey('9876')
    await notify('asc_onDocumentContentReady')
    equal(sheetContext.bookKey, docspaceKey, 'Compiled document changes refresh metadata without reading private document information')
    packedApi.asc_getActiveCellCoord = () => ({ asc_getWidth: () => 160 })
    equal(SheetContext.read(locator), null, 'Unknown SDK wrappers hide guides instead of guessing member names')

    results.textContent = `PASS: ${assertions} assertions`
    document.title = 'PASS'
  } catch (error) {
    results.textContent = `FAIL: ${error.message}\n${error.stack}`
    document.title = 'FAIL'
  }
})()
