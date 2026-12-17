// @ts-check
/// <reference path="./types.js" />
/// <reference path="./SheetGeometry.js" />

/** @implements {ActiveCellLocator} */
class SheetsActiveCellLocator {
  /** @readonly */
  _activeBorderClass = 'active-cell-border'
  /** @readonly */
  _selectionClass = 'selection'
  /** @readonly */
  _sheetContainerId = 'waffle-grid-container'
  _selectionIds = new WeakMap()
  _selectionNodes = new WeakMap()
  _nextSelectionId = 0

  getSelectionGroups() {
    const rects = this.getHighlightRectList()
    const focus = this._getSingleHighlightRectList()
    const groups = rects.map(rect => {
      const element = this._selectionNodes.get(rect)
      if (!element) return { key: 'active-cell', rects: [rect], active: true }
      if (!this._selectionIds.has(element)) this._selectionIds.set(element, `s${++this._nextSelectionId}`)
      const active = focus.some(cell => {
        const x = cell.x + cell.width / 2, y = cell.y + cell.height / 2
        return x >= rect.x && x < rect.x + rect.width && y >= rect.y && y < rect.y + rect.height
      })
      return { key: this._selectionIds.get(element), rects: [rect], active, stable: false }
    })
    // Adjacent fragments form one continuous selection, including across panes.
    return SheetGeometry.joinSelectionFragments(groups)
  }

  getHighlightRectList() {
    const activeSelectionList = Array.from(
      /** @type {HTMLCollectionOf<HTMLElement>} */ (
        document.getElementsByClassName(this._selectionClass)
      )
    ).filter((element) => element.style.display !== 'none')

    if (activeSelectionList.length) {
      return this._getMultipleHighlightRectList(activeSelectionList)
    }

    return this._getSingleHighlightRectList()
  }

  /**
   * @param {Array<HTMLElement>} activeSelectionList
   * @returns {Array<HighlightRect>}
   */
  _getMultipleHighlightRectList(activeSelectionList) {
    const sheetRect = this._getSheetContainerRect()

    if (!sheetRect) {
      return []
    }

    /** @type {Array<HighlightRect>} */
    const activeSelectionRectList = activeSelectionList.map((element) => {
      const { x, y, width, height } = SheetGeometry.rect(element)
      const rect = {
        x: Math.ceil(x - sheetRect.x),
        y: Math.ceil(y - sheetRect.y),
        width: Math.ceil(width),
        height: Math.ceil(height),
        clip: SheetGeometry.clipRect(element, this.getSheetContainer()),
      }
      this._selectionNodes.set(rect, element)
      return rect
    })

    const rowOrColumnRectList = activeSelectionRectList.filter(
      (rect) => sheetRect.width < rect.width || sheetRect.height < rect.height
    )

    // 行か列選択と同じ位置のセルを除外して返す
    return activeSelectionRectList.filter(
      (rect) =>
        !rowOrColumnRectList.some(({ x, y, width, height }) =>
          height < width
            ? rect.y === y && rect.height === height
            : rect.x === x && rect.width === width
        )
    )
  }

  /** @returns {Array<HighlightRect>} */
  _getSingleHighlightRectList() {
    const sheetRect = this._getSheetContainerRect()
    const activeBorderList = document.getElementsByClassName(
      this._activeBorderClass
    )

    if (!sheetRect || activeBorderList.length !== 4) {
      return []
    }

    const topBorderRect = SheetGeometry.rect(activeBorderList[0])
    const leftBorderRect = SheetGeometry.rect(activeBorderList[3])

    return [
      {
        x: topBorderRect.x - sheetRect.x,
        y: topBorderRect.y - sheetRect.y,
        width: topBorderRect.width,
        height: leftBorderRect.height,
        clip: SheetGeometry.clipRect(
          activeBorderList[0], this.getSheetContainer()
        ),
      },
    ]
  }

  _getSheetContainerRect() {
    const sheet = this.getSheetContainer()
    return sheet ? SheetGeometry.rect(sheet) : undefined
  }

  getSheetContainer() {
    return document.getElementById(this._sheetContainerId)
  }

  getSheetContainerStyle() {
    const { x, y, width, height } = this._getSheetContainerRect() || {}

    return {
      left: `${x}px`,
      top: `${y}px`,
      width: `${width}px`,
      height: `${height}px`,
    }
  }

  getSheetKey(url = location) {
    return url.pathname.match(/^\/spreadsheets\/(?:u\/\d+\/)?d\/(?!e(?:\/|$))([\w-]+)(?:\/|$)/)?.[1] || ''
  }
}
