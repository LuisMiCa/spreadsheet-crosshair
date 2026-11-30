// @ts-check
/// <reference path="./types.js" />
/// <reference path="./HoverCellLocator.js" />
/// <reference path="./SheetGeometry.js" />

class RowHighlighterApp {
  /**
   * @param {HTMLElement} appContainer
   * @param {ActiveCellLocator} locator
   */
  constructor(appContainer, locator) {
    this.appContainer = appContainer
    this.locator = locator
    this.hoverLocator = new HoverCellLocator(locator)

    /** @type {Array<HTMLElement>} */
    this.elementPool = []

    this.backgroundColor = '#0e65eb'
    this.opacity = '0.1'
    this.isRowEnabled = true
    this.isColEnabled = false
    this.isHoverEnabled = false
    /** @type {{ x: number, y: number } | null} */
    this.hoverPoint = null
    /** @type {Set<Node>} */
    this.geometryDependencies = new Set()
    /** @type {Array<string>} */
    this.renderKeys = []
    this.containerKey = ''
  }

  update() {
    SheetGeometry.measure((dependencies) => {
      this.geometryDependencies = dependencies
      this._update()
    })
  }

  _update() {
    const sheet = this.locator.getSheetContainer()
    const viewport = sheet
      ? SheetGeometry.viewport(sheet)
      : { x: 0, y: 0, width: 0, height: 0 }
    const activeRects = this.locator.getHighlightRectList()
    const hoverRects =
      this.isHoverEnabled && this.hoverPoint &&
      (this.isRowEnabled || this.isColEnabled)
        ? this.hoverLocator.getHighlightRectList(this.hoverPoint, {
            row: this.isRowEnabled, column: this.isColEnabled,
          })
        : []

    const containerStyle = {
      pointerEvents: 'none',
      overflow: 'hidden',
      ...this.locator.getSheetContainerStyle(),
      // All locator coordinates are viewport pixels, including CSS zoom.
      position: 'fixed',
      zoom: '1',
    }
    const containerKey = JSON.stringify(containerStyle)
    if (containerKey !== this.containerKey) {
      Object.assign(this.appContainer.style, containerStyle)
      this.containerKey = containerKey
    }

    const highlightTaskList = this._getHighlightTasks(
      activeRects,
      viewport,
      'active'
    ).concat(this._getHighlightTasks(hoverRects, viewport, 'hover'))

    const diff = highlightTaskList.length - this.elementPool.length

    if (0 < diff) {
      Array.from({ length: diff }).forEach(() => {
        const element = document.createElement('div')
        this.elementPool.push(element)
        this.appContainer.appendChild(element)
      })
    }

    if (diff < 0) {
      this.elementPool.slice(diff).forEach((element, index) => {
        if (element.style.display !== 'none') element.style.display = 'none'
        this.renderKeys[highlightTaskList.length + index] = ''
      })
    }

    highlightTaskList.forEach(({ rect, axis, source }, index) => {
      const element = this.elementPool[index]
      // One-pixel guides disappear at the low opacity used for filled bands.
      const opacity = source === 'hover'
        ? Math.min(1, Math.max(0.5, Number(this.opacity) * 2))
        : this.opacity
      const key = JSON.stringify([rect, axis, source, this.backgroundColor, opacity])
      if (this.renderKeys[index] === key) return
      this.renderKeys[index] = key
      element.dataset.axis = axis
      element.dataset.source = source

      Object.assign(element.style, {
        position: 'absolute',
        pointerEvents: 'none',
        display: 'block',
        backgroundColor: this.backgroundColor,
        opacity: String(opacity),
        left: `${rect.x}px`,
        top: `${rect.y}px`,
        width: `${rect.width}px`,
        height: `${rect.height}px`,
      })
    })
  }

  /**
   * Clip each source selection to its pane before merging bands. Row bands
   * span all visible columns; column bands span all visible rows.
   * @param {Array<HighlightRect>} rectList
   * @param {HighlightRect} viewport
   * @param {'active' | 'hover'} source
   */
  _getHighlightTasks(rectList, viewport, source) {
    /** @type {Array<HighlightRect>} */
    const rows = []
    /** @type {Array<HighlightRect>} */
    const columns = []
    if (viewport.width <= 0 || viewport.height <= 0) return []
    for (const rect of rectList) {
      const clip = rect.clip ?? viewport
      const top = Math.max(viewport.y, clip.y)
      const bottom = Math.min(
        viewport.y + viewport.height, clip.y + clip.height
      )
      const left = Math.max(viewport.x, clip.x)
      const right = Math.min(viewport.x + viewport.width, clip.x + clip.width)
      if (this.isRowEnabled && rect.height > 0) {
        // A hovered row contributes just its bottom edge. Do not move an
        // offscreen edge onto a pane boundary when its row scrolls away.
        const start = source === 'hover' ? rect.y + rect.height - 1 : rect.y
        const end = rect.y + rect.height
        const y = Math.max(start, top)
        const height = Math.min(end, bottom) - y
        if (height > 0) {
          rows.push({ x: viewport.x, y, width: viewport.width, height })
        }
      }
      if (this.isColEnabled && rect.width > 0) {
        const end = source === 'hover' ? rect.x + 1 : rect.x + rect.width
        const x = Math.max(rect.x, left)
        const width = Math.min(end, right) - x
        if (width > 0) {
          columns.push({ x, y: viewport.y, width, height: viewport.height })
        }
      }
    }
    return this._mergeRectList(rows, 'y')
      .map((rect) => ({ rect, axis: 'row', source }))
      .concat(
        this._mergeRectList(columns, 'x')
          .map((rect) => ({ rect, axis: 'column', source }))
      )
  }

  /**
   * 範囲が重なるRectをマージして新しいリストを返す
   * @param {Array<HighlightRect>} rectList
   * @param {'x' | 'y'} dim
   * @returns {Array<HighlightRect>}
   */
  _mergeRectList(rectList, dim) {
    return [...rectList]
      .sort((a, b) => a[dim] - b[dim])
      .reduce((acc, rect) => {
        const prevRect = acc[acc.length - 1]
        const dimSize = dim === 'x' ? 'width' : 'height'

        if (!prevRect || prevRect[dim] + prevRect[dimSize] < rect[dim]) {
          acc.push({ ...rect })
          return acc
        }

        prevRect[dimSize] = Math.max(
          prevRect[dimSize],
          rect[dim] + rect[dimSize] - prevRect[dim]
        )

        return acc
      }, /** @type {Array<HighlightRect>} */ ([]))
  }
}
