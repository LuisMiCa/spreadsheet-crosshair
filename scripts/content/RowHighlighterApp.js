// @ts-check
/// <reference path="./types.js" />
/// <reference path="./HoverCellLocator.js" />
/// <reference path="./SheetGeometry.js" />
/// <reference path="../Settings.js" />

class RowHighlighterApp {
  /**
   * @param {HTMLElement} appContainer
   * @param {ActiveCellLocator} locator
   */
  constructor(appContainer, locator) {
    this.appContainer = appContainer
    this.locator = locator
    this.hoverLocator = new HoverCellLocator(locator)

    this.options = CrosshairSettings.defaults().global
    /** @type {Map<string, { element: HTMLElement, elements: HTMLElement[], keys: string[], styleKey: string }>} */
    this.layers = new Map()
    // Each guide layer blends with the sheet itself. A boxed parent would
    // isolate difference blending from the underlying spreadsheet colours.
    Object.assign(appContainer.style, { display: 'contents', pointerEvents: 'none' })
    /** @type {{ x: number, y: number } | null} */
    this.hoverPoint = null
    /** @type {{ x: number, y: number } | null} */
    this.lastHoverPoint = null
    /** @type {Set<Node>} */
    this.geometryDependencies = new Set()
  }

  setOptions(options) {
    this.options = CrosshairSettings.options(options)
  }

  get isHoverEnabled() {
    return this.options.hovered.mode !== 'none' && this.options.hovered.opacity > 0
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
    const activeRects = this.options.selected.mode !== 'none' && this.options.selected.opacity > 0
      ? this.locator.getHighlightRectList() : []
    const hoverRects =
      this.isHoverEnabled && this.hoverPoint
        ? this.hoverLocator.getHighlightRectList(this.hoverPoint, {
            ...CrosshairSettings.axes(this.options.hovered.mode),
          })
        : []
    if (hoverRects.length && this.hoverPoint) this.lastHoverPoint = { ...this.hoverPoint }

    const containerStyle = {
      pointerEvents: 'none',
      overflow: 'hidden',
      ...this.locator.getSheetContainerStyle(),
      // All locator coordinates are viewport pixels, including CSS zoom.
      position: 'fixed',
      zoom: '1',
    }
    this._paint('active', activeRects, viewport, this.options.selected, containerStyle)
    this._paint('hover', hoverRects, viewport, this.options.hovered, containerStyle)
  }

  _paint(source, rects, viewport, profile, containerStyle) {
    let layer = this.layers.get(source)
    if (!layer) {
      const element = document.createElement('div')
      element.dataset.layer = source
      this.appContainer.appendChild(element)
      layer = { element, elements: [], keys: [], styleKey: '' }
      this.layers.set(source, layer)
    }
    const style = {
      ...containerStyle,
      // Opacity is applied once to the whole guide, including intersections.
      opacity: String(profile.opacity),
      mixBlendMode: profile.colorMode === 'invert' ? 'difference' : 'normal',
    }
    const styleKey = JSON.stringify(style)
    if (layer.styleKey !== styleKey) {
      Object.assign(layer.element.style, style)
      layer.styleKey = styleKey
    }
    const tasks = profile.opacity > 0
      ? this._getHighlightTasks(rects, viewport, source, profile) : []
    const color = profile.colorMode === 'invert' ? '#ffffff' : profile.color
    tasks.forEach(({ rect, axis }, index) => {
      let element = layer.elements[index]
      if (!element) {
        element = document.createElement('div')
        layer.elements.push(element)
        layer.element.appendChild(element)
      }
      const key = JSON.stringify([rect, axis, color])
      if (layer.keys[index] === key) return
      layer.keys[index] = key
      element.dataset.axis = axis
      element.dataset.source = source
      Object.assign(element.style, {
        position: 'absolute', pointerEvents: 'none', display: 'block',
        backgroundColor: color,
        left: `${rect.x}px`, top: `${rect.y}px`,
        width: `${rect.width}px`, height: `${rect.height}px`,
      })
    })
    for (let index = tasks.length; index < layer.elements.length; index++) {
      if (layer.elements[index].style.display !== 'none') {
        layer.elements[index].style.display = 'none'
        layer.keys[index] = ''
      }
    }
  }

  /**
   * Clip each source selection to its pane before merging bands. Row bands
   * span all visible columns; column bands span all visible rows.
   * @param {Array<HighlightRect>} rectList
   * @param {HighlightRect} viewport
   * @param {'active' | 'hover'} source
   */
  _getHighlightTasks(rectList, viewport, source, profile) {
    /** @type {Array<HighlightRect>} */
    const rows = []
    /** @type {Array<HighlightRect>} */
    const columns = []
    if (viewport.width <= 0 || viewport.height <= 0) return []
    const axes = CrosshairSettings.axes(profile.mode)
    // Firefox can snap sub-device-pixel background bands to zero when the
    // browser is zoomed out. Keep lines visible at one screen pixel minimum.
    const minimumThickness = 1 / (window.devicePixelRatio || 1)
    const ranges = (start, size, position) => {
      const thickness = Math.min(Math.max(profile.thickness, minimumThickness), size)
      if (profile.style === 'highlight') return [[start, size]]
      if (position === 'above' || position === 'left') return [[start, thickness]]
      if (position === 'below' || position === 'right') return [[start + size - thickness, thickness]]
      return [[start, thickness], [start + size - thickness, thickness]]
    }
    for (const rect of rectList) {
      const clip = rect.clip ?? viewport
      const top = Math.max(viewport.y, clip.y)
      const bottom = Math.min(
        viewport.y + viewport.height, clip.y + clip.height
      )
      const left = Math.max(viewport.x, clip.x)
      const right = Math.min(viewport.x + viewport.width, clip.x + clip.width)
      if (axes.row && rect.height > 0) {
        for (const [start, size] of ranges(rect.y, rect.height, profile.rowPosition)) {
          const y = Math.max(start, top)
          const height = Math.min(start + size, bottom) - y
          if (height > 0) rows.push({ x: viewport.x, y, width: viewport.width, height })
        }
      }
      if (axes.column && rect.width > 0) {
        for (const [start, size] of ranges(rect.x, rect.width, profile.columnPosition)) {
          const x = Math.max(start, left)
          const width = Math.min(start + size, right) - x
          if (width > 0) columns.push({ x, y: viewport.y, width, height: viewport.height })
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
