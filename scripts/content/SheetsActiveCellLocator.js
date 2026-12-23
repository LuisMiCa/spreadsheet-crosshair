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
  _overlayOrigins = new WeakMap()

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
    if (this._wholeAxisSelected()) return []
    this._captureOverlayOrigins()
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
      const { bounds: { x, y, width, height }, clip } = this._selectionGeometry(element)
      const rect = {
        x: Math.ceil(x - sheetRect.x),
        y: Math.ceil(y - sheetRect.y),
        width: Math.ceil(width),
        height: Math.ceil(height),
        clip,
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
    if (this._wholeAxisSelected()) return []
    const sheetRect = this._getSheetContainerRect()
    const activeBorderList = document.getElementsByClassName(
      this._activeBorderClass
    )

    if (!sheetRect || activeBorderList.length !== 4) {
      return []
    }

    const { bounds: topBorderRect, clip } = this._selectionGeometry(activeBorderList[0])
    const { bounds: leftBorderRect } = this._selectionGeometry(activeBorderList[3])

    return [
      {
        x: topBorderRect.x - sheetRect.x,
        y: topBorderRect.y - sheetRect.y,
        width: topBorderRect.width,
        height: leftBorderRect.height,
        clip,
      },
    ]
  }

  _overlayScroll(overlay) {
    const grid = overlay.closest('.grid-container') ?? this.getSheetContainer()
    const horizontal = grid?.querySelector('.native-scrollbar-x')
    const vertical = grid?.querySelector('.native-scrollbar-y')
    const axes = overlay.id.match(/^(scrollable|frozen_row)_(left|right)_/)
    if (!axes || !horizontal || !vertical) return null
    return { x: axes[2] === 'right' ? horizontal.scrollLeft : 0,
      y: axes[1] === 'scrollable' ? vertical.scrollTop : 0 }
  }

  _captureOverlayOrigins() {
    for (const overlay of this.getSheetContainer()?.querySelectorAll('.uberlay') ?? []) {
      const pane = overlay.parentElement
      if (!pane?.matches('.grid4-inner-container') || SheetGeometry.style(overlay).display === 'none') continue
      const host = SheetGeometry.clientRect(pane), scroll = this._overlayScroll(overlay)
      if (!scroll || !host.width || !host.height || !pane.clientWidth || !pane.clientHeight) continue
      const scaleX = host.width / pane.clientWidth, scaleY = host.height / pane.clientHeight
      const bounds = SheetGeometry.rect(overlay)
      this._overlayOrigins.set(overlay, { pane,
        x: (bounds.x - host.x) / scaleX + scroll.x,
        y: (bounds.y - host.y) / scaleY + scroll.y })
    }
  }

  /** @param {Element} element */
  _selectionGeometry(element) {
    const sheet = this.getSheetContainer()
    const bounds = SheetGeometry.rect(element)
    const normal = () => ({ bounds, clip: SheetGeometry.clipRect(element, sheet) })
    if (bounds.width || bounds.height || !sheet) return normal()
    const overlay = element.closest('.uberlay')
    const pane = overlay?.parentElement
    const origin = overlay && this._overlayOrigins.get(overlay)
    const scroll = overlay && this._overlayScroll(overlay)
    if (!overlay || !origin || !scroll || origin.pane !== pane ||
      SheetGeometry.style(overlay).display !== 'none') return normal()
    const host = SheetGeometry.clientRect(pane)
    if (!host.width || !host.height || !pane.clientWidth || !pane.clientHeight) return normal()
    const scaleX = host.width / pane.clientWidth, scaleY = host.height / pane.clientHeight
    let x = host.x + (origin.x - scroll.x) * scaleX
    let y = host.y + (origin.y - scroll.y) * scaleY
    // Sheets hides a distant selection and freezes its overlay's position.
    // Combine its measured pane origin with live native scrollbar offsets and
    // current cell geometry; never unhide the sheet or reuse a stale cell rect.
    for (let node = element; node !== overlay; node = node.parentElement) {
      if (!node) return normal()
      const style = SheetGeometry.style(node)
      const left = parseFloat(style.left), top = parseFloat(style.top)
      if (style.position !== 'absolute' || style.transform !== 'none' ||
        !['1', 'normal'].includes(style.zoom) || !Number.isFinite(left) || !Number.isFinite(top)) return normal()
      x += left * scaleX
      y += top * scaleY
    }
    const style = SheetGeometry.style(element)
    const size = (dimension, sides) => (parseFloat(style[dimension]) || 0) +
      (style.boxSizing === 'border-box' ? 0 : sides.reduce((sum, side) =>
        sum + parseFloat(style[`padding${side}`]) + parseFloat(style[`border${side}Width`]), 0))
    const sheetBounds = SheetGeometry.rect(sheet)
    const clip = SheetGeometry.clipRect(pane, sheet)
    const left = Math.max(clip.x, host.left - sheetBounds.left), top = Math.max(clip.y, host.top - sheetBounds.top)
    const right = Math.min(clip.x + clip.width, host.right - sheetBounds.left)
    const bottom = Math.min(clip.y + clip.height, host.bottom - sheetBounds.top)
    return { bounds: new DOMRect(x, y, size('width', ['Left', 'Right']) * scaleX,
      size('height', ['Top', 'Bottom']) * scaleY),
      clip: { x: left, y: top, width: Math.max(0, right - left), height: Math.max(0, bottom - top) } }
  }

  _getSheetContainerRect() {
    const sheet = this.getSheetContainer()
    return sheet ? SheetGeometry.rect(sheet) : undefined
  }

  _wholeAxisSelected() {
    const box = /** @type {HTMLInputElement | null} */ (document.getElementById('t-name-box'))
    const address = box?.value ?? ''
    return /^\s*\$?[A-Z]+\s*:\s*\$?[A-Z]+\s*$/i.test(address) ||
      /^\s*\$?\d+\s*:\s*\$?\d+\s*$/.test(address)
  }

  getViewport() {
    const sheet = this.getSheetContainer()
    return sheet ? SheetGeometry.excludeEdges(sheet, SheetGeometry.viewport(sheet), {
      bottom: [...sheet.querySelectorAll('.waffle-footer-container')],
    }) : { x: 0, y: 0, width: 0, height: 0 }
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
