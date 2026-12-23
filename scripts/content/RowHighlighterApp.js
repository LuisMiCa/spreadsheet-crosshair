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
    /** @type {Map<string, { element: HTMLElement, elements: HTMLElement[], keys: string[], styleKey: string,
     * balanceElements?: HTMLElement[], balanceKey?: string }>} */
    this.layers = new Map()
    // Each guide layer blends with the sheet itself. A boxed parent would
    // isolate blending from the spreadsheet colours.
    Object.assign(appContainer.style, { display: 'contents', pointerEvents: 'none' })
    /** @type {{ x: number, y: number } | null} */
    this.hoverPoint = null
    /** @type {{ x: number, y: number } | null} */
    this.lastHoverPoint = null
    this.pointerButtons = 0
    this.selectionDragging = false
    this.resetSelectionFocus()
    /** @type {Set<Node>} */
    this.geometryDependencies = new Set()
  }

  setOptions(options) {
    this.options = CrosshairSettings.options(options)
  }

  resetSelectionFocus() {
    this.selectionKeys = new Set()
    this.activeSelectionKey = null
    this.selectionPoint = null
  }

  _selectedRects() {
    const groups = this.locator.getSelectionGroups?.()
    if (!groups) return this.locator.getHighlightRectList()
    const keys = new Set(groups.map(group => group.key))
    const added = groups.filter(group => !this.selectionKeys.has(group.key))
    // Repainted DOM nodes are not evidence of a newly selected logical range.
    const newRanges = added.filter(group => group.stable !== false)
    const changed = keys.size !== this.selectionKeys.size || added.length > 0
    const native = groups.filter(group => group.active)
    const sheet = this.locator.getSheetContainer()
    const origin = sheet && SheetGeometry.rect(sheet)
    const point = origin && this.selectionPoint && {
      x: this.selectionPoint.x - origin.x, y: this.selectionPoint.y - origin.y,
    }
    const focused = point ? groups.filter(group => group.rects.some(rect => {
      const clip = rect.clip ?? rect
      return point.x >= Math.max(rect.x, clip.x) && point.x < Math.min(rect.x + rect.width, clip.x + clip.width) &&
        point.y >= Math.max(rect.y, clip.y) && point.y < Math.min(rect.y + rect.height, clip.y + clip.height)
    })) : []
    const active = focused.length === 1 ? focused[0]
      : native.length === 1 ? native[0]
      : newRanges.length === 1 ? newRanges[0]
      : groups.length === 1 ? groups[0] : null
    if (active) this.activeSelectionKey = active.key
    else if (point || !keys.has(this.activeSelectionKey)) this.activeSelectionKey = null
    if (focused.length === 1 || changed) this.selectionPoint = null
    this.selectionKeys = keys
    if (!this.options.selected.simplifySelections || this.options.selected.mode !== 'crosshair' || groups.length < 2) {
      return groups.flatMap(group => group.rects)
    }
    // Ambiguous focus must not leave a previous, inactive range highlighted.
    return groups.find(group => group.key === this.activeSelectionKey)?.rects ?? []
  }

  get isHoverEnabled() {
    return this.pointerButtons === 0 && !this.options.guidesHidden &&
      this.options.hovered.mode !== 'none' && this.options.hovered.opacity > 0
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
      ? this.locator.getViewport?.() ?? SheetGeometry.viewport(sheet)
      : { x: 0, y: 0, width: 0, height: 0 }
    const activeRects = !(this.selectionDragging && this.options.selected.hideWhileDragging) &&
      !this.options.guidesHidden && this.options.selected.mode !== 'none' && this.options.selected.opacity > 0
      ? this._selectedRects() : []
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
    const guides = [
      { source: 'active', rects: activeRects, profile: this.options.selected },
      { source: 'hover', rects: hoverRects, profile: this.options.hovered },
    ]
    for (const { source, rects, profile } of guides) {
      const patternedLines = profile.style === 'patterned-lines'
      const checker = profile.style === 'patterned'
      const neutral = patternedLines || checker
      const pixel = Math.max(1, 1 / (window.devicePixelRatio || 1))
      const spacing = profile.patternSpacing * pixel
      const filtered = profile.colorMode === 'balance' && !neutral
      if (!filtered) {
        const layer = this.layers.get(source)
        for (const element of layer?.balanceElements ?? []) {
          if (element.style.display !== 'none') element.style.display = 'none'
        }
        if (layer) layer.balanceKey = ''
      }
      const color = neutral ? 'transparent' : profile.colorMode === 'balanced'
        ? '#' + this._hueColor(profile.color, 0.7 + 0.3 * this._strengthBoost(profile.opacity))
          .map(channel => Math.round(channel * 255).toString(16).padStart(2, '0')).join('')
        : filtered ? 'transparent' : profile.color
      const tasks = profile.opacity > 0
        ? this._getHighlightTasks(rects, viewport, source, profile).map(task => ({ ...task, color,
          pattern: patternedLines ? { horizontal: task.axis === 'row', reverse: false, spacing } : null,
        })) : []
      const path = tasks.map(({ rect: r }) => `M${r.x} ${r.y}h${r.width}v${r.height}h${-r.width}Z`).join(' ')
      if (checker) {
        // Paint one grid-anchored checker over the union, with no doubled
        // opacity where the row and column intersect.
        this._paint(source, tasks, {
          ...containerStyle, opacity: String(profile.opacity), mixBlendMode: 'normal', backdropFilter: 'none',
          clipPath: path ? `path("${path}")` : 'none',
          backgroundImage: 'repeating-conic-gradient(#000 0% 25%, #fff 0% 50%)',
          backgroundSize: `${spacing}px ${spacing}px`,
        })
      } else if (filtered) {
        // Apply each channel shift to the union once, including intersections.
        // Blend layers avoid Firefox's SVG backdrop sampling/clamping artifacts.
        const shifts = this._balanceShifts(profile)
        const rgb = channels => `rgb(${channels.map(value => value * 255).join(' ')})`
        const positive = rgb(shifts.map(value => Math.max(0, value)))
        const negative = rgb(shifts.map(value => Math.max(0, -value)))
        const effectStyle = {
          ...containerStyle, opacity: '1', mixBlendMode: 'plus-lighter',
          clipPath: path ? `path("${path}")` : 'none',
          backdropFilter: 'none', backgroundColor: positive,
        }
        this._paint(source, tasks, effectStyle)
        this._paintBalance(source, tasks.length > 0, { ...effectStyle, backgroundColor: negative })
      } else {
        const outlines = tasks.length && profile.style === 'lines' && profile.contrastOutline
          ? this._getHighlightTasks(rects, viewport, source, profile, pixel)
            .map(task => ({ ...task, color: this._outlineColor(color), outline: true })) : []
        // Draw every outline before every core, so crossing lines retain their
        // chosen colour. Group opacity also keeps the core free of a white backing.
        this._paint(source, [...outlines, ...tasks], {
          ...containerStyle, opacity: String(profile.opacity),
          mixBlendMode: profile.colorMode === 'balanced' && !neutral ? 'hard-light' : 'normal',
          backdropFilter: 'none', clipPath: 'none',
        })
      }
      const balanceOutline = filtered && profile.style === 'lines' && profile.contrastOutline
      const edgeTasks = balanceOutline && tasks.length
        ? this._getBalanceOutlineTasks(rects, viewport, source, profile, tasks, pixel)
        : CrosshairSettings.borderedStyles.includes(profile.style)
          ? this._getBorderTasks(tasks, profile.style === 'patterned-borders' ? spacing : 0) : []
      if (edgeTasks.length || this.layers.has(`${source}-border`)) {
        // Both styles use opaque black-and-white edges outside the effect layer.
        // Balance rims exclude every filtered core, including crossing lines.
        this._paint(`${source}-border`, edgeTasks, {
          ...containerStyle, opacity: '1', mixBlendMode: 'normal', backdropFilter: 'none',
          clipPath: !balanceOutline && path ? `path("${path}")` : 'none',
        })
      }
    }
  }

  _strengthBoost(strength) {
    // Keep existing lower strengths and smoothly increase the upper half.
    return Math.max(0, strength * 2 - 1) ** 2
  }

  _hueColor(color, saturation) {
    const [r, g, b] = color.slice(1).match(/../g).map(channel => parseInt(channel, 16) / 255)
    const high = Math.max(r, g, b), low = Math.min(r, g, b), delta = high - low
    // Neutral input has no hue; use the default purple hue in tint modes.
    const hue = delta ? (((high === r ? (g - b) / delta
      : high === g ? (b - r) / delta + 2 : (r - g) / delta + 4) * 60 + 360) % 360) : 260
    const c = saturation, x = c * (1 - Math.abs((hue / 60) % 2 - 1)), m = (1 - c) / 2
    const channels = hue < 60 ? [c, x, 0] : hue < 120 ? [x, c, 0] : hue < 180 ? [0, c, x]
      : hue < 240 ? [0, x, c] : hue < 300 ? [x, 0, c] : [c, 0, x]
    return channels.map(channel => Math.round((channel + m) * 255) / 255)
  }

  _balanceShifts(profile) {
    const pure = this._hueColor(profile.color, 1)
    const strength = 0.8 * (profile.opacity + this._strengthBoost(profile.opacity))
    return pure.map(channel => (channel - 0.5) * strength)
  }

  _paintBalance(source, visible, style) {
    const layer = this.layers.get(source)
    if (!visible && !layer.balanceElements) return
    if (!layer.balanceElements) {
      layer.balanceElements = ['floor', 'subtract'].map(stage => {
        const element = document.createElement('div')
        element.dataset.balanceStage = `${source}-${stage}`
        return element
      })
      layer.element.before(...layer.balanceElements)
    }
    // max(background, negative) followed by absolute difference subtracts
    // without inverting dark pixels. The main layer adds the positive part:
    // min(max(background - negative, 0) + positive, 1), exactly the old matrix.
    const styles = ['lighten', 'difference'].map(mixBlendMode => ({ ...style,
      mixBlendMode, display: visible ? 'block' : 'none' }))
    const key = JSON.stringify(styles)
    if (layer.balanceKey === key) return
    layer.balanceElements.forEach((element, index) => Object.assign(element.style, styles[index]))
    layer.balanceKey = key
  }

  _outlineColor(color) {
    const channels = color.slice(1).match(/../g).map(channel => {
      const value = parseInt(channel, 16) / 255
      return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4
    })
    const luminance = channels[0] * 0.2126 + channels[1] * 0.7152 + channels[2] * 0.0722
    return luminance > 0.179 ? '#000000' : '#ffffff'
  }

  _getBalanceOutlineTasks(rectList, viewport, source, profile, cores, pixel) {
    // Subtract the entire core union so the opaque rim never paints over the
    // colour shifts. Build padded bands through the normal pane clipping path.
    const subtract = (rect, cut) => {
      const left = Math.max(rect.x, cut.x), top = Math.max(rect.y, cut.y)
      const right = Math.min(rect.x + rect.width, cut.x + cut.width)
      const bottom = Math.min(rect.y + rect.height, cut.y + cut.height)
      if (right <= left || bottom <= top) return [rect]
      return [
        { x: rect.x, y: rect.y, width: rect.width, height: top - rect.y },
        { x: rect.x, y: bottom, width: rect.width, height: rect.y + rect.height - bottom },
        { x: rect.x, y: top, width: left - rect.x, height: bottom - top },
        { x: right, y: top, width: rect.x + rect.width - right, height: bottom - top },
      ].filter(piece => piece.width > 0 && piece.height > 0)
    }
    return [{ padding: 2 * pixel, color: '#000000' }, { padding: pixel, color: '#ffffff' }]
      .flatMap(({ padding, color }) => this._getHighlightTasks(rectList, viewport, source, profile, padding)
        .flatMap(task => cores.reduce((pieces, core) => pieces.flatMap(rect => subtract(rect, core.rect)), [task.rect])
          .map(rect => ({ ...task, rect, color, outline: true }))))
  }

  _getBorderTasks(tasks, spacing = 0) {
    const edges = []
    for (const { rect, axis, source } of tasks) {
      for (const [horizontal, trailing] of [[true, false], [true, true], [false, false], [false, true]]) {
        const dim = horizontal ? 'x' : 'y', size = horizontal ? 'width' : 'height'
        const cross = horizontal ? 'y' : 'x', crossSize = horizontal ? 'height' : 'width'
        const boundary = rect[cross] + (trailing ? rect[crossSize] : 0)
        let intervals = [[rect[dim], rect[dim] + rect[size]]]
        for (const { rect: other } of tasks) {
          if (other === rect) continue
          // Remove shared and interior edges, including at a crosshair's
          // intersection. Only the outside boundary of the union is painted.
          const covered = trailing
            ? other[cross] <= boundary && other[cross] + other[crossSize] > boundary
            : other[cross] < boundary && other[cross] + other[crossSize] >= boundary
          if (!covered) continue
          const low = other[dim], high = low + other[size]
          intervals = intervals.flatMap(([start, end]) => high <= start || low >= end ? [[start, end]]
            : [[start, Math.min(end, low)], [Math.max(start, high), end]].filter(([a, b]) => b > a))
        }
        for (const [start, end] of intervals) edges.push({ horizontal, boundary, start, end, axis, source })
      }
    }
    const pixel = Math.max(1, 1 / (window.devicePixelRatio || 1))
    return [{ padding: 2 * pixel, color: '#000000' }, { padding: pixel, color: '#ffffff' }].flatMap(({ padding, color }) =>
      edges.map(({ horizontal, boundary, start, end, axis, source }) => ({
        rect: horizontal
          ? { x: start, y: boundary - padding, width: end - start, height: 2 * padding }
          : { x: boundary - padding, y: start, width: 2 * padding, height: end - start },
        axis, source, color, border: true,
        pattern: spacing ? { horizontal, reverse: color === '#ffffff', spacing } : null,
      })))
  }

  _paint(source, tasks, containerStyle) {
    let layer = this.layers.get(source)
    if (!layer) {
      const element = document.createElement('div')
      element.dataset.layer = source
      const fill = source.endsWith('-border') ? this.layers.get(source.slice(0, -7)) : null
      if (fill) fill.element.after(element)
      else this.appContainer.appendChild(element)
      layer = { element, elements: [], keys: [], styleKey: '' }
      this.layers.set(source, layer)
    }
    const style = {
      backgroundColor: 'transparent',
      backgroundImage: 'none', backgroundSize: 'auto', backgroundPosition: '0px 0px',
      ...containerStyle,
      display: tasks.length ? 'block' : 'none',
    }
    const styleKey = JSON.stringify(style)
    if (layer.styleKey !== styleKey) {
      Object.assign(layer.element.style, style)
      layer.styleKey = styleKey
    }
    tasks.forEach(({ rect, axis, source: guide, color, outline = false, border = false, pattern = null }, index) => {
      let element = layer.elements[index]
      if (!element) {
        element = document.createElement('div')
        layer.elements.push(element)
        layer.element.appendChild(element)
      }
      const key = JSON.stringify([rect, axis, guide, color, outline, border, pattern])
      if (layer.keys[index] === key) return
      layer.keys[index] = key
      element.dataset.axis = axis
      delete element.dataset.border
      if (border) {
        delete element.dataset.source
        delete element.dataset.outline
        element.dataset.border = guide
      } else if (outline) {
        delete element.dataset.source
        element.dataset.outline = guide
      } else {
        delete element.dataset.outline
        element.dataset.source = guide
      }
      const colors = pattern?.reverse ? ['#fff', '#000'] : ['#000', '#fff']
      Object.assign(element.style, {
        position: 'absolute', pointerEvents: 'none', display: 'block',
        backgroundColor: pattern ? 'transparent' : color,
        backgroundImage: pattern
          ? `repeating-linear-gradient(${pattern.horizontal ? 'to right' : 'to bottom'}, ${colors[0]} 0 ${pattern.spacing / 2}px, ${colors[1]} ${pattern.spacing / 2}px ${pattern.spacing}px)` : 'none',
        backgroundSize: pattern ? `${pattern.spacing}px ${pattern.spacing}px` : 'auto',
        backgroundPosition: pattern ? `${-rect.x}px ${-rect.y}px` : '0px 0px',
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
   * @param {string} source
   * @param {number} [padding] Extra outline width, clipped to the source pane.
   */
  _getHighlightTasks(rectList, viewport, source, profile, padding = 0) {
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
      if (!CrosshairSettings.lineStyles.includes(profile.style)) return [[start, size]]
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
          // A hidden core must not leave an outline on a frozen-pane boundary.
          if (Math.min(start + size, bottom) <= Math.max(start, top)) continue
          const y = Math.max(start - padding, top)
          const height = Math.min(start + size + padding, bottom) - y
          if (height > 0) rows.push({ x: viewport.x, y, width: viewport.width, height })
        }
      }
      if (axes.column && rect.width > 0) {
        for (const [start, size] of ranges(rect.x, rect.width, profile.columnPosition)) {
          if (Math.min(start + size, right) <= Math.max(start, left)) continue
          const x = Math.max(start - padding, left)
          const width = Math.min(start + size + padding, right) - x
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
