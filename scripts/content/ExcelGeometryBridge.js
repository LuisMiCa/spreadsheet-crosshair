// @ts-check

// Runs in Excel's page world. Only numeric cell geometry crosses back to the
// isolated content script. The bridge never reads cell values or settings.
;(() => {
  const requestType = 'spreadsheet-crosshair:excel-geometry-request'
  const responseType = 'spreadsheet-crosshair:excel-geometry-response'

  document.addEventListener('spreadsheet-crosshair:excel-selection-request', event => {
    try {
      const detail = /** @type {CustomEvent} */ (event).detail
      if (typeof detail !== 'string' || detail.length > 1024) return
      const request = JSON.parse(detail)
      if (!Number.isSafeInteger(request.id) || typeof request.selectionId !== 'string' || request.selectionId.length > 256) return
      const element = document.getElementById(request.selectionId)
      if (!element?.closest('.ewa-grid-ltr') || !element.matches(
        '[class*="ewr-cell-selection-highlight-all"], [class*="ewr-discontinuous-selection"]'
      )) return
      // The touch-selection view retains logical bounds even when its DOM
      // rectangle is hidden or split across frozen panes. Read only indices.
      const behavior = /** @type {any} */ (element).SelectionTouchGrippiesBehavior_fwb
      const ranges = Object.values(behavior ?? {}).flatMap(value => {
        const range = value && typeof value === 'object' ? value.range : null
        if (!range) return []
        const { top, left, bottom, right, maxRows, maxColumns } = range
        if (![top, left, bottom, right, maxRows, maxColumns].every(Number.isInteger) ||
          top < 1 || left < 1 || bottom < top || right < left || bottom > maxRows || right > maxColumns ||
          maxRows > 1048576 || maxColumns > 16384) return []
        return [{ top, left, bottom, right, maxRows, maxColumns }]
      })
      if (!ranges.length) return
      document.dispatchEvent(new CustomEvent('spreadsheet-crosshair:excel-selection-response', {
        detail: JSON.stringify({ id: request.id, selectionId: request.selectionId,
          wholeAxis: ranges.some(range => range.top === 1 && range.bottom === range.maxRows ||
            range.left === 1 && range.right === range.maxColumns) }),
      }))
    } catch { /* An unsupported selection view leaves normal geometry available. */ }
  })

  /**
   * @param {number[]} offsets
   * @param {number[]} sizes
   * @param {number} extent
   * @param {number} origin
   * @param {number} renderedSize
   * @param {number} coordinate
   */
  const band = (offsets, sizes, extent, origin, renderedSize, coordinate) => {
    if (
      !Array.isArray(offsets) || !Array.isArray(sizes) ||
      !sizes.length || sizes.length > 100000 || offsets.length !== sizes.length ||
      !Number.isFinite(extent) || extent <= 0 || !Number.isFinite(renderedSize) ||
      renderedSize <= 0
    ) return
    const position = (coordinate - origin) * extent / renderedSize
    let previousEnd = 0
    let found
    for (let index = 0; index < sizes.length; index++) {
      const start = offsets[index]
      const size = sizes[index]
      const end = start + size
      if (
        !Number.isFinite(start) || !Number.isFinite(size) || size < 0 ||
        start < previousEnd - 0.01 || end > extent + 1
      ) return
      if (start <= position && position < end) {
        found = {
          start: origin + start * renderedSize / extent,
          size: size * renderedSize / extent,
        }
      }
      previousEnd = end
    }
    return found
  }

  document.addEventListener(requestType, (event) => {
    try {
      const detail = /** @type {CustomEvent} */ (event).detail
      if (typeof detail !== 'string' || detail.length > 1024) return
      const request = JSON.parse(detail)
      if (
        !Number.isSafeInteger(request.id) || typeof request.blockId !== 'string' ||
        request.blockId.length > 256 || !Number.isFinite(request.x) ||
        !Number.isFinite(request.y)
      ) return
      const element = document.getElementById(request.blockId)
      if (
        !element?.matches('.ewr-grdblk') || !element.closest('.ewa-grid-ltr') ||
        element.closest('.ewr-rowhdrcontainer, .ewr-colhdrcontainer')
      ) return
      if (!element.querySelector('canvas')) return
      // Excel can divide one model into several canvas segments (for example,
      // a 1142 px block into 1024 px and 118 px bitmaps). Model offsets belong
      // to the full block; scaling them to the first bitmap shrinks the grid.
      const rect = element.getBoundingClientRect()
      if (
        request.x < rect.left || rect.right <= request.x ||
        request.y < rect.top || rect.bottom <= request.y
      ) return

      // Excel attaches the current render response to its native tile view.
      // Locate it by its schema rather than depending on minified field names.
      const view = /** @type {any} */ (element).GridViewBlock_fwb
      if (!view) return
      const response = /** @type {{ GridBlockModel?: unknown } | undefined} */ (
        Object.values(view).find((value) =>
        value && typeof value === 'object' &&
        Object.hasOwn(value, 'Information') && Object.hasOwn(value, 'GridBlockModel'))
      )
      const factory = /** @type {any} */ (window).gridRenderer?.CanvasRendererFactoryGlobal
      if (!response?.GridBlockModel || typeof factory?.getModelAccessor !== 'function') return
      const model = factory.getModelAccessor(response.GridBlockModel)
      const row = request.row === false ? undefined : band(
        model.getRowOffsets(), model.getRowHeights(), model.getBlockHeight(),
        rect.top, rect.height, request.y
      )
      const column = request.column === false ? undefined : band(
        model.getColumnOffsets(), model.getColumnWidths(), model.getBlockWidth(),
        rect.left, rect.width, request.x
      )
      if (!row && !column) return
      document.dispatchEvent(new CustomEvent(responseType, {
        detail: JSON.stringify({ id: request.id, blockId: request.blockId, row, column }),
      }))
    } catch {
      // An unsupported or still-loading Excel renderer keeps the normal DOM
      // and canvas detection paths available, without changing its workbook.
    }
  })
})()
