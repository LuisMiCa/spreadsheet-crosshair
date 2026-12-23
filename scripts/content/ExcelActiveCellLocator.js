// @ts-check
/// <reference path="./types.js" />
/// <reference path="./SheetGeometry.js" />

/** @implements {ActiveCellLocator} */
class ExcelActiveCellLocator {
  /** @readonly */
  _singleSelectionClassList = [
    'ewr-cell-selection-highlight-all-after-fluent',
    'ewr-cell-selection-highlight-all',
  ]
  /** @readonly */
  _multipleSelectionClassList = [
    'ewr-discontinuous-selection-active-range-border-after-fluent',
    'ewr-discontinuous-selection-active-range-border',
    'ewr-discontinuous-selection-after-fluent',
    'ewr-discontinuous-selection',
  ]
  /** @readonly */
  _sheetContainerClass = 'ewa-grid-ltr'
  /** @readonly */
  _hiddenClass = 'ewa-hidden'
  /** @readonly */
  _paneSelector = '.ewr-panePosition-base, .ewr-panePosition-hPane, ' +
    '.ewr-panePosition-vPane, .ewr-panePosition-fixedPane'
  _geometryRequestId = 0
  _selectionIds = new WeakMap()
  _nextSelectionId = 0
  _wholeAxisFrame = null
  _wholeAxisFlags = new WeakMap()

  _isWholeAxisSelection(element) {
    if (!element.id) return false
    const frame = SheetGeometry._frame
    if (frame && frame !== this._wholeAxisFrame) {
      this._wholeAxisFrame = frame
      this._wholeAxisFlags = new WeakMap()
    }
    if (frame && this._wholeAxisFlags.has(element)) return this._wholeAxisFlags.get(element)
    const id = ++this._geometryRequestId
    let wholeAxis = false
    const receive = event => {
      try {
        const detail = /** @type {CustomEvent} */ (event).detail
        if (typeof detail !== 'string' || detail.length > 1024) return
        const data = JSON.parse(detail)
        if (data.id === id && data.selectionId === element.id && data.wholeAxis === true) wholeAxis = true
      } catch { /* Ignore malformed page messages. */ }
    }
    document.addEventListener('spreadsheet-crosshair:excel-selection-response', receive)
    try {
      document.dispatchEvent(new CustomEvent('spreadsheet-crosshair:excel-selection-request', {
        detail: JSON.stringify({ id, selectionId: element.id }),
      }))
    } finally { document.removeEventListener('spreadsheet-crosshair:excel-selection-response', receive) }
    if (frame) this._wholeAxisFlags.set(element, wholeAxis)
    return wholeAxis
  }

  _wholeAxisSelected() {
    const sheet = this.getSheetContainer()
    const selections = this._singleSelectionClassList.flatMap(name => [...(sheet?.getElementsByClassName(name) ?? [])])
      .sort((a, b) => a.id < b.id ? -1 : a.id > b.id ? 1 : 0)
    const panes = new Set()
    return selections.some(element => {
      const pane = element.closest(this._paneSelector) ?? sheet
      if (panes.has(pane)) return false
      panes.add(pane)
      return this._isWholeAxisSelection(element)
    })
  }

  getSelectionGroups() {
    if (this._wholeAxisSelected()) return []
    const sheet = this.getSheetContainer()
    const origin = this._getSheetContainerRect()
    if (!sheet || !origin) return []
    const singles = [...new Set(this._singleSelectionClassList.flatMap(name =>
      [...sheet.getElementsByClassName(name)]))].filter(element => !element.classList.contains(this._hiddenClass))
    // The single-selection overlays already identify the active range in each pane.
    if (singles.length) return [{ key: 'native-active', rects: this.getHighlightRectList(), active: true }]
    const elements = [...new Set(this._multipleSelectionClassList.flatMap(name =>
      [...sheet.getElementsByClassName(name)]))].filter(element => !element.classList.contains(this._hiddenClass))
    const groups = new Map()
    for (const element of elements) {
      const active = this._multipleSelectionClassList.slice(0, 2).some(name => element.classList.contains(name))
      if (!this._selectionIds.has(element)) this._selectionIds.set(element, `e${++this._nextSelectionId}`)
      const logicalId = element.id.match(/^(selectionHighlight\d+)-\d+-\d+$/)?.[1]
      const key = active ? 'native-active' : logicalId ?? this._selectionIds.get(element)
      if (!groups.has(key)) groups.set(key, { key, rects: [], active, stable: active || !!logicalId })
      if (this._isWholeAxisSelection(element)) continue
      const bounds = SheetGeometry.rect(element)
      if (bounds.width > origin.width || bounds.height > origin.height) continue
      groups.get(key).rects.push({ x: bounds.x - origin.x, y: bounds.y - origin.y,
        width: bounds.width, height: bounds.height, clip: this.getClipRect(element) })
    }
    if (groups.size) return [...groups.values()]
    const rects = this._getHeaderHighlightRectList()
    return rects.length ? [{ key: 'native-active', rects, active: true }] : []
  }

  /**
   * @param {HTMLCanvasElement} canvas
   * @param {{ x: number, y: number }} point
   * @param {{ row?: boolean, column?: boolean }} axes
   * @returns {HighlightRect | undefined} Viewport coordinates.
   */
  getHoverCanvasRect(canvas, point, axes) {
    const block = canvas.closest('.ewr-grdblk')
    if (!block?.id) return
    const id = ++this._geometryRequestId
    // A row or column can cross the boundary between two canvas segments.
    // Validate its geometry against the complete Excel render block.
    const bounds = SheetGeometry.rect(block)
    /** @type {HighlightRect | undefined} */
    let result
    /** @param {Event} event */
    const receive = (event) => {
      try {
        const detail = /** @type {CustomEvent} */ (event).detail
        if (typeof detail !== 'string' || detail.length > 1024) return
        const data = JSON.parse(detail)
        if (data.id !== id || data.blockId !== block.id) return
        /**
         * @param {{ start: number, size: number } | null | undefined} band
         * @param {number} coordinate
         * @param {number} start
         * @param {number} end
         */
        const valid = (band, coordinate, start, end) => band &&
          Number.isFinite(band.start) && Number.isFinite(band.size) &&
          band.size > 0 && band.start >= start - 1 &&
          band.start + band.size <= end + 1 &&
          band.start <= coordinate && coordinate < band.start + band.size
        const row = axes.row !== false &&
          valid(data.row, point.y, bounds.top, bounds.bottom) ? data.row : undefined
        const column = axes.column !== false &&
          valid(data.column, point.x, bounds.left, bounds.right) ? data.column : undefined
        if (row || column) result = {
          x: column?.start ?? point.x, y: row?.start ?? point.y,
          width: column?.size ?? 0, height: row?.size ?? 0,
        }
      } catch { /* Ignore malformed page messages. */ }
    }
    document.addEventListener('spreadsheet-crosshair:excel-geometry-response', receive)
    try {
      document.dispatchEvent(new CustomEvent('spreadsheet-crosshair:excel-geometry-request', {
        detail: JSON.stringify({ id, blockId: block.id, x: point.x, y: point.y, ...axes }),
      }))
    } finally {
      document.removeEventListener('spreadsheet-crosshair:excel-geometry-response', receive)
    }
    return result
  }

  getHighlightRectList() {
    if (this._wholeAxisSelected()) return []
    const sheet = this.getSheetContainer()
    const sheetRect = this._getSheetContainerRect()

    if (!sheet || !sheetRect) {
      return []
    }

    const singleSelectionList = this._singleSelectionClassList
      .flatMap((className) =>
        Array.from(
          /** @type {HTMLCollectionOf<HTMLElement>} */ (
            sheet.getElementsByClassName(className)
          )
        )
      )
      .filter((element) => !element.classList.contains(this._hiddenClass))

    let rectList = singleSelectionList.length
      ? this._getSingleHighlightRectList(singleSelectionList)
      : this._getMultipleHighlightRectList()
    if (!rectList.length) rectList = this._getHeaderHighlightRectList()

    // 行か列選択は除外して返す
    return rectList.filter(
      (rect) =>
        !(sheetRect.width < rect.width || sheetRect.height < rect.height)
    )
  }

  _getHeaderHighlightRectList() {
    const sheet = this.getSheetContainer()
    if (!sheet) return []
    const origin = SheetGeometry.rect(sheet)
    const rects = []
    // Excel maintains the selected heading bounds even when it hides the
    // distant cell overlay. Recover each axis independently from live layout.
    for (const [axis, name] of [['column', 'cols'], ['row', 'rows']]) {
      for (const element of sheet.querySelectorAll(
        `.ewr-cell-selection-highlight-${name}-after-fluent, .ewr-cell-selection-highlight-${name}`
      )) {
        if (element.classList.contains(this._hiddenClass)) continue
        const bounds = SheetGeometry.rect(element)
        if (!(axis === 'row' ? bounds.height > 0 : bounds.width > 0)) continue
        rects.push({ x: bounds.x - origin.x, y: bounds.y - origin.y,
          width: axis === 'column' ? bounds.width : 0,
          height: axis === 'row' ? bounds.height : 0, clip: this.getClipRect(element) })
      }
    }
    return rects
  }

  /**
   * @param {Array<HTMLElement>} singleSelectionList
   * @returns {Array<HighlightRect>}
   */
  _getSingleHighlightRectList(singleSelectionList) {
    const sheet = this.getSheetContainer()
    const sheetRect = this._getSheetContainerRect()

    if (!sheet || !sheetRect) {
      return []
    }

    const selections = singleSelectionList
      // The lowest selection ID in each pane identifies the active selection.
      .sort((a, b) => {
        if (a.id < b.id) {
          return -1
        }
        if (a.id > b.id) {
          return 1
        }
        return 0
      })
    /** @type {Map<Element, HTMLElement>} */
    const activeByPane = new Map()
    for (const selection of selections) {
      const pane = selection.closest(this._paneSelector) ?? sheet
      if (!activeByPane.has(pane)) activeByPane.set(pane, selection)
    }

    // Excel repeats the selection across frozen and scrolling panes. Keep
    // every pane's active copy so its own clipping can recover visible bands.
    return [...activeByPane.values()].map((selection) => {
      const selectionRect = SheetGeometry.rect(selection)
      return {
        x: selectionRect.x - sheetRect.x,
        y: selectionRect.y - sheetRect.y,
        width: selectionRect.width,
        height: selectionRect.height,
        clip: this.getClipRect(selection),
      }
    })
  }

  /** @returns {Array<HighlightRect>} */
  _getMultipleHighlightRectList() {
    const sheet = this.getSheetContainer()
    const sheetRect = this._getSheetContainerRect()

    if (!sheet || !sheetRect) {
      return []
    }

    const selectionList = this._multipleSelectionClassList
      .flatMap((className) =>
        Array.from(
          /** @type {HTMLCollectionOf<HTMLElement>} */ (
            sheet.getElementsByClassName(className)
          )
        )
      )
      .filter((element) => !element.classList.contains(this._hiddenClass))

    return selectionList.map((element) => {
      const { x, y, width, height } = SheetGeometry.rect(element)

      return {
        x: x - sheetRect.x,
        y: y - sheetRect.y,
        width,
        height,
        clip: this.getClipRect(element),
      }
    }).filter((rect, index) => !this._isWholeAxisSelection(selectionList[index]))
  }

  /**
   * Excel's native-scroll mode hides the base pane under sticky siblings,
   * rather than clipping it with overflow on an ancestor.
   * @param {Element} element
   * @returns {HighlightRect}
   */
  getClipRect(element) {
    const sheet = this.getSheetContainer()
    const clip = SheetGeometry.clipRect(element, sheet)
    if (!sheet) return clip
    const pane = element.closest(this._paneSelector + ', .ewr-panePosition-pnColHdr, ' +
      '.ewr-panePosition-columnHeaders, .ewr-panePosition-pnRwHdr, .ewr-panePosition-rowHeaders')
    if (!pane || !sheet.contains(pane)) return clip
    const grid = pane.closest('.ewr-grdcontarea-grid') ?? sheet
    const origin = SheetGeometry.rect(sheet)
    const paneRect = SheetGeometry.rect(pane)
    const fixedRows = pane.matches(
      '.ewr-panePosition-hPane, .ewr-panePosition-fixedPane, .ewr-panePosition-pnRwHdr'
    )
    const fixedColumns = pane.matches(
      '.ewr-panePosition-vPane, .ewr-panePosition-fixedPane, .ewr-panePosition-pnColHdr'
    )
    let top = clip.y
    let left = clip.x
    let right = clip.x + clip.width
    let bottom = clip.y + clip.height
    if (fixedRows) {
      bottom = Math.min(bottom, paneRect.bottom - origin.top)
    } else {
      for (const frozen of grid.querySelectorAll(
        '.ewr-panePosition-hPane, .ewr-panePosition-fixedPane'
      )) {
        const rect = SheetGeometry.rect(frozen)
        if (rect.width && rect.height) {
          top = Math.max(top, rect.bottom - origin.top)
        }
      }
    }
    if (fixedColumns) {
      right = Math.min(right, paneRect.right - origin.left)
    } else {
      for (const frozen of grid.querySelectorAll(
        '.ewr-panePosition-vPane, .ewr-panePosition-fixedPane'
      )) {
        const rect = SheetGeometry.rect(frozen)
        if (rect.width && rect.height) {
          left = Math.max(left, rect.right - origin.left)
        }
      }
    }
    return {
      x: left, y: top,
      width: Math.max(0, right - left), height: Math.max(0, bottom - top),
    }
  }

  _getSheetContainerRect() {
    const sheet = this.getSheetContainer()
    return sheet ? SheetGeometry.rect(sheet) : undefined
  }

  getSheetContainer() {
    return /** @type {HTMLElement | undefined} */ (
      document.getElementsByClassName(this._sheetContainerClass)[0]
    )
  }

  getSheetContainerStyle() {
    const sheetContainer = this.getSheetContainer()

    const { x, y, width, height } =
      (sheetContainer && SheetGeometry.rect(sheetContainer)) || {}

    return {
      left: `${x}px`,
      top: `${y}px`,
      width: `${width}px`,
      height: `${height}px`,
      zoom: sheetContainer?.style['zoom'],
      zIndex: '1',
    }
  }

  getSheetKey() {
    const searchParams = new URLSearchParams(location.search)

    // Firefox can block Symbol.iterator on the page-realm URLSearchParams
    // iterator. forEach keeps document-key lookup inside the native API.
    /** @type {string | undefined} */
    let wopiSrc
    searchParams.forEach((value, key) => {
      if (wopiSrc === undefined && key.toLowerCase() === 'wopisrc') {
        wopiSrc = value
      }
    })

    return wopiSrc || searchParams.toString()
  }
}
