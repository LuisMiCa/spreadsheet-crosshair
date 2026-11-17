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

  getHighlightRectList() {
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

    const rectList = singleSelectionList.length
      ? this._getSingleHighlightRectList(singleSelectionList)
      : this._getMultipleHighlightRectList()

    // 行か列選択は除外して返す
    return rectList.filter(
      (rect) =>
        !(sheetRect.width < rect.width || sheetRect.height < rect.height)
    )
  }

  /**
   * @param {Array<HTMLElement>} singleSelectionList
   * @returns {Array<HighlightRect>}
   */
  _getSingleHighlightRectList(singleSelectionList) {
    const sheetRect = this._getSheetContainerRect()

    if (!sheetRect) {
      return []
    }

    const selection = singleSelectionList
      // NOTE: 一番若いidがアクティブセルなのでソートしてから1つ目を取得
      .sort((a, b) => {
        if (a.id < b.id) {
          return -1
        }
        if (a.id > b.id) {
          return 1
        }
        return 0
      })[0]
    const selectionRect = SheetGeometry.rect(selection)

    return [
      {
        x: selectionRect.x - sheetRect.x,
        y: selectionRect.y - sheetRect.y,
        width: selectionRect.width,
        height: selectionRect.height,
        clip: this.getClipRect(selection),
      },
    ]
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
    })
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
    const pane = element.closest(
      '.ewr-panePosition-base, .ewr-panePosition-hPane, ' +
      '.ewr-panePosition-vPane, .ewr-panePosition-fixedPane'
    )
    if (!pane || !sheet.contains(pane)) return clip
    const grid = pane.closest('.ewr-grdcontarea-grid') ?? sheet
    const origin = SheetGeometry.rect(sheet)
    const paneRect = SheetGeometry.rect(pane)
    const fixedRows = pane.matches(
      '.ewr-panePosition-hPane, .ewr-panePosition-fixedPane'
    )
    const fixedColumns = pane.matches(
      '.ewr-panePosition-vPane, .ewr-panePosition-fixedPane'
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

    const wopiSrc = [...searchParams.entries()].find(
      ([key]) => key.toLowerCase() === 'wopisrc'
    )?.[1]

    return wopiSrc || searchParams.toString()
  }
}
