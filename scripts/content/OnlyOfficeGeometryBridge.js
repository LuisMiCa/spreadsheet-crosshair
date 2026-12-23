// @ts-check

// ONLYOFFICE paints cells and selections on canvases. Read its render geometry
// in the page world; never read cell values, file URLs, tokens, or formatting.
;(() => {
  const requestType = 'spreadsheet-crosshair:onlyoffice-geometry-request'
  const responseType = 'spreadsheet-crosshair:onlyoffice-geometry-response'
  const changeType = 'spreadsheet-crosshair:onlyoffice-changed'
  const documentChangeType = 'spreadsheet-crosshair:onlyoffice-document-changed'
  const callbacks = ['asc_onSelectionChanged', 'asc_onSelectionEnd',
    'asc_onActiveSheetChanged', 'asc_onZoomChanged', 'asc_onDocumentContentReady',
    'asc_onDocumentPlaceChanged', 'asc_onUpdateSheetViewSettings']
  let observedApi
  let observedWorkbook
  let bootstrapTimer
  let pending = false
  const changed = () => {
    if (pending) return
    pending = true
    requestAnimationFrame(() => {
      pending = false
      document.dispatchEvent(new Event(changeType))
    })
  }
  const handlers = new Map(callbacks.map(name => [name, name === 'asc_onDocumentContentReady' ? () => {
    document.dispatchEvent(new Event(documentChangeType))
    changed()
  } : changed]))
  const watch = api => {
    if (api !== observedApi) {
      if (observedApi?.asc_unregisterCallback) {
        for (const [name, handler] of handlers) observedApi.asc_unregisterCallback(name, handler)
      }
      observedApi = api
      if (api.asc_registerCallback) {
        for (const [name, handler] of handlers) api.asc_registerCallback(name, handler)
      }
    }
    const workbook = OnlyOfficeSdkGeometry.workbook(api)?.workbook
    if (workbook && workbook !== observedWorkbook) {
      observedWorkbook = workbook
      // This enables view-position notifications, without modifying a workbook.
      api.asc_SetDocumentPlaceChangedEnabled?.(true)
    }
  }
  const index = (value, maximum) => Number.isInteger(value) && value >= 0 && value <= maximum
  const rangeValid = range => range && index(range.c1, 16383) && index(range.c2, 16383) &&
    index(range.r1, 1048575) && index(range.r2, 1048575) && range.c1 <= range.c2 && range.r1 <= range.r2
  const metricValid = rect => rect && [rect.left, rect.top, rect.width, rect.height].every(Number.isFinite) &&
    rect.width >= 0 && rect.height >= 0

  // The SDK can load after the content script's DOM startup observer expires.
  // Wait only during startup; native callbacks handle subsequent updates.
  let attempts = 0
  const bootstrap = () => {
    const api = OnlyOfficeSdkGeometry.editor()
    if (api?.asc_registerCallback) { watch(api); changed() }
    else if (++attempts < 120) bootstrapTimer = window.setTimeout(bootstrap, 500)
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', bootstrap, { once: true })
  else bootstrap()

  document.addEventListener(requestType, event => {
    try {
      const detail = /** @type {CustomEvent} */ (event).detail
      if (typeof detail !== 'string' || detail.length > 1024) return
      const request = JSON.parse(detail)
      if (!Number.isSafeInteger(request.id)) return
      const api = OnlyOfficeSdkGeometry.editor()
      if (!api) return
      watch(api)
      const canvas = document.getElementById('ws-canvas')
      const sheet = canvas?.closest('#editor_sdk')
      if (!(canvas instanceof HTMLCanvasElement) || !sheet || !canvas.width || !canvas.height) return
      const sdk = OnlyOfficeSdkGeometry.read(api)
      const ws = sdk?.view
      if (!ws || typeof ws.getCellMetrics !== 'function' || ws.getRightToLeft?.()) return
      // Print preview uses a different coordinate system. Do not draw stale guides.
      if (sdk.workbook.printPreviewState?.isStart?.() || ws.isPrintPreview?.()) return
      const visible = ws.getVisibleRange?.() ?? ws.visibleRange
      if (!rangeValid(visible)) return
      const bounds = canvas.getBoundingClientRect()
      if (bounds.width <= 0 || bounds.height <= 0) return
      // WorksheetView metrics use bitmap pixels, including editor zoom and DPI.
      const scaleX = bounds.width / canvas.width, scaleY = bounds.height / canvas.height
      const left = ws.cellsLeft, top = ws.cellsTop
      if (![left, top].every(Number.isFinite) || left < 0 || top < 0 || left >= canvas.width || top >= canvas.height) return
      const frozen = ws.getFrozenCell?.() ?? ws.topLeftFrozenCell
      const frozenColumn = frozen?.getCol0?.() ?? 0, frozenRow = frozen?.getRow0?.() ?? 0
      if (!index(frozenColumn, 16383) || !index(frozenRow, 1048575)) return
      const offset = ws.getFrozenPaneOffset?.() ?? { offsetX: 0, offsetY: 0 }
      if (![offset.offsetX, offset.offsetY].every(value => Number.isFinite(value) && value >= 0)) return
      const splitX = Math.min(canvas.width, left + offset.offsetX)
      const splitY = Math.min(canvas.height, top + offset.offsetY)
      const columns = []
      const rows = []
      if (frozenColumn) columns.push({ first: ws._getFrozenScrollCol0?.() ?? 0, last: frozenColumn - 1, start: left, end: splitX })
      columns.push({ first: Math.max(frozenColumn, visible.c1), last: visible.c2, start: splitX, end: canvas.width })
      if (frozenRow) rows.push({ first: ws._getFrozenScrollRow0?.() ?? 0, last: frozenRow - 1, start: top, end: splitY })
      rows.push({ first: Math.max(frozenRow, visible.r1), last: visible.r2, start: splitY, end: canvas.height })
      const css = (x, y, width, height) => ({
        x: bounds.left + x * scaleX, y: bounds.top + y * scaleY,
        width: width * scaleX, height: height * scaleY,
      })
      const viewport = css(left, top, canvas.width - left, canvas.height - top)
      const selected = []
      const selectedKeys = [], selections = []
      const selection = ws.model?.selectionRange
      const ranges = selection?.ranges
      const rangeKey = range => [range.c1, range.r1, range.c2, range.r2].join(':')
      const activeCell = OnlyOfficeSdkGeometry.activeCell(api)
      const nativeActive = Number.isInteger(selection?.activeCellId) ? ranges?.[selection.activeCellId] : null
      const focusedRanges = rangeValid(activeCell) && Array.isArray(ranges) ? ranges.filter(range =>
        rangeValid(range) && range.c1 <= activeCell.c1 && range.c2 >= activeCell.c2 &&
        range.r1 <= activeCell.r1 && range.r2 >= activeCell.r2) : []
      const activeRange = rangeValid(nativeActive) ? nativeActive : focusedRanges.length === 1 ? focusedRanges[0] : null
      if (Array.isArray(ranges)) {
        const bounded = ranges.slice(0, 32)
        if (activeRange && !bounded.some(range => rangeValid(range) && rangeKey(range) === rangeKey(activeRange))) {
          bounded.splice(31, 1, activeRange)
        }
        for (const range of bounded) {
          if (!rangeValid(range)) continue
          const key = rangeKey(range)
          if (!selections.includes(key)) selections.push(key)
          // Keep the logical key, but suppress complete axes before pane clipping.
          if (range.c1 === 0 && range.c2 === 16383 || range.r1 === 0 && range.r2 === 1048575) continue
          for (const column of columns) for (const row of rows) {
            const columnsVisible = range.c1 <= column.last && column.first <= range.c2
            const rowsVisible = range.r1 <= row.last && row.first <= range.r2
            if ((!columnsVisible && !rowsVisible) || column.start >= column.end || row.start >= row.end) continue
            // Metrics reject offscreen cells. Use a rendered cell on the hidden
            // axis, then zero that dimension so only the visible guide survives.
            const c1 = columnsVisible ? Math.max(range.c1, column.first) : column.first
            const c2 = columnsVisible ? Math.min(range.c2, column.last) : c1
            const r1 = rowsVisible ? Math.max(range.r1, row.first) : row.first
            const r2 = rowsVisible ? Math.min(range.r2, row.last) : r1
            const first = ws.getCellMetrics(c1, r1, false)
            const last = ws.getCellMetrics(c2, r2, false)
            if (!metricValid(first) || !metricValid(last)) continue
            const rect = css(first.left, first.top, last.left + last.width - first.left, last.top + last.height - first.top)
            if (rect.width <= 0 || rect.height <= 0) continue
            if (!columnsVisible) rect.width = 0
            if (!rowsVisible) rect.height = 0
            selected.push({ ...rect, clip: css(column.start, row.start, column.end - column.start, row.end - row.start) })
            selectedKeys.push(key)
          }
        }
      }
      let hovered
      if (request.point && Number.isFinite(request.point.x) && Number.isFinite(request.point.y)) {
        const x = (request.point.x - bounds.left) / scaleX, y = (request.point.y - bounds.top) / scaleY
        if (x >= left && y >= top && x < canvas.width && y < canvas.height) {
          const column = ws._findColUnderCursor?.(x, true)
          const row = ws._findRowUnderCursor?.(y, true)
          if (index(column?.col, 16383) && index(row?.row, 1048575)) {
            const metric = ws.getCellMetrics(column.col, row.row, true)
            const columnPane = columns.find(pane => pane.first <= column.col && column.col <= pane.last)
            const rowPane = rows.find(pane => pane.first <= row.row && row.row <= pane.last)
            if (metricValid(metric) && columnPane && rowPane && metric.width > 0 && metric.height > 0) {
              hovered = { ...css(metric.left, metric.top, metric.width, metric.height),
                clip: css(columnPane.start, rowPane.start, columnPane.end - columnPane.start, rowPane.end - rowPane.start) }
            }
          }
        }
      }
      const worksheetIndex = api.asc_getActiveWorksheetIndex?.() ?? sdk.workbook.wsActive
      const sheetId = api.asc_getWorksheetId?.(worksheetIndex) ?? ws.model?.Id
      const sheetName = api.asc_getWorksheetName?.(worksheetIndex) ?? ws.model?.sName
      const cryptpad = ['cryptpad.fr', 'sandbox.cryptpad.info'].includes(location.hostname)
      const documentId = cryptpad ? '' : api.DocInfo?.get_Id?.()
      const documentTitle = cryptpad ? '' : api.asc_getDocumentName?.() ?? api.DocInfo?.get_Title?.()
      document.dispatchEvent(new CustomEvent(responseType, { detail: JSON.stringify({
        id: request.id, viewport, selected, hovered, selections, selectedKeys,
        activeSelection: activeRange && selections.includes(rangeKey(activeRange)) ? rangeKey(activeRange) : null,
        sheetId: String(sheetId ?? worksheetIndex).slice(0, 256),
        sheetName: typeof sheetName === 'string' ? sheetName.slice(0, 200) : '',
        documentId: typeof documentId === 'string' ? documentId.slice(0, 512) : '',
        documentTitle: typeof documentTitle === 'string' ? documentTitle.slice(0, 200) : '',
      }) }))
    } catch { /* Still loading or an unsupported editor version: hide the guides. */ }
  })
  window.addEventListener('pagehide', () => {
    clearTimeout(bootstrapTimer)
    if (observedApi?.asc_unregisterCallback) {
      for (const [name, handler] of handlers) observedApi.asc_unregisterCallback(name, handler)
    }
    observedApi = observedWorkbook = null
  })
})()
