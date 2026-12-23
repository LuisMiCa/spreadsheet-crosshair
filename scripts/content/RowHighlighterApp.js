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

  _areaStrength(profile) {
    return CrosshairSettings.lineStyles.includes(profile.style) ? 1 : profile.areaStrength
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
    const hoverProfile = this.options.hovered
    const hoverAxes = CrosshairSettings.axes(hoverProfile.mode)
    // A reduced center needs both cell dimensions even for a single-axis guide.
    const measuredAxes = this._areaStrength(hoverProfile) < 1 ? CrosshairSettings.axes('crosshair') : hoverAxes
    const hoverRects =
      this.isHoverEnabled && this.hoverPoint
        ? this.hoverLocator.getHighlightRectList(this.hoverPoint, measuredAxes)
        : []
    if (this.hoverPoint && hoverRects.some(rect =>
      (hoverAxes.row && rect.height > 0) || (hoverAxes.column && rect.width > 0)
    )) this.lastHoverPoint = { ...this.hoverPoint }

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
      { source: 'hover', rects: hoverRects, profile: hoverProfile },
    ]
    for (const { source, rects, profile } of guides) {
      const tasks = this._getHighlightTasks(rects, viewport, source, profile)
      const pixel = Math.max(1, 1 / (window.devicePixelRatio || 1))
      const outlined = tasks.length > 0 && profile.style === 'lines' && profile.contrastOutline
      const balanceOutline = outlined && profile.colorMode === 'balance'
      const outlines = outlined && !balanceOutline
        ? this._getHighlightTasks(rects, viewport, source, profile, pixel).map(task => ({ ...task, outline: true }))
        : []
      const edges = balanceOutline
        ? this._getBalanceOutlineTasks(rects, viewport, source, profile, tasks, pixel)
        : CrosshairSettings.borderedStyles.includes(profile.style)
          ? this._getBorderTasks(tasks, profile.style === 'patterned-borders' ? profile.patternSpacing * pixel : 0)
          : []
      const strength = this._areaStrength(profile)
      const centers = strength < 1 ? this._getCenterRects(rects, viewport, source === 'hover') : []
      // Remove only the visible cell or range rectangles. Bands keep their own
      // independent clipping when the other axis scrolls out of view.
      const outside = centers.length ? tasks.flatMap(task =>
        centers.reduce((pieces, center) => pieces.flatMap(rect => this._subtractRect(rect, center)), [task.rect])
      ) : null
      this._paintGuide(source, [...outlines, ...tasks], edges, profile, containerStyle, outside)
      const centerSource = `${source}-center`
      const showCenter = centers.length > 0 && strength > 0
      if (showCenter || this.layers.has(centerSource)) {
        this._paintGuide(centerSource, showCenter ? tasks : [], showCenter ? edges : [],
          profile, containerStyle, centers, strength)
      }
    }
  }

  _getCenterRects(rects, viewport, hovered) {
    if (hovered && rects.length > 1) {
      // Canvas geometry can return the hovered row and column from different
      // tiles. Their overlap defines the cell within both clips.
      const row = rects.find(rect => rect.height > 0)
      const column = rects.find(rect => rect.width > 0)
      const clip = row && column && this._intersectRects(row.clip ?? viewport, column.clip ?? viewport)
      if (!clip) return []
      rects = [{ x: column.x, y: row.y, width: column.width, height: row.height, clip }]
    }
    return rects.flatMap(rect => {
      const visible = this._intersectRects(rect, viewport)
      const center = visible && this._intersectRects(visible, rect.clip ?? viewport)
      return center ? [center] : []
    })
  }

  _paintGuide(source, tasks, edges, profile, containerStyle, clipRects, strength = 1) {
    const patternedLines = profile.style === 'patterned-lines'
    const checker = profile.style === 'patterned'
    const neutral = patternedLines || checker
    const spacing = profile.patternSpacing * Math.max(1, 1 / (window.devicePixelRatio || 1))
    const filtered = profile.colorMode === 'balance' && !neutral
    const color = neutral || filtered ? 'transparent' : profile.colorMode === 'balanced'
      ? '#' + this._hueColor(profile.color, 0.7 + 0.3 * this._strengthBoost(profile.opacity))
        .map(channel => Math.round(channel * 255).toString(16).padStart(2, '0')).join('')
      : profile.color
    const path = (clipRects ?? tasks.map(task => task.rect))
      .map(r => `M${r.x} ${r.y}h${r.width}v${r.height}h${-r.width}Z`).join(' ')
    const clipPath = path ? `path("${path}")` : 'none'
    const style = {
      ...containerStyle, opacity: String(profile.opacity * strength),
      mixBlendMode: 'normal', backdropFilter: 'none', clipPath,
    }
    const paintTasks = clipRects?.length === 0 ? [] : tasks.map(task => ({
      ...task, source, color: task.outline ? this._outlineColor(color) : color,
      pattern: patternedLines ? { horizontal: task.axis === 'row', reverse: false, spacing } : null,
    }))
    if (filtered) {
      // Blend layers shift the clipped union once, avoiding Firefox's SVG
      // backdrop sampling artifacts. Scale the shifts inside the selection.
      const shifts = this._balanceShifts(profile).map(value => value * strength)
      const rgb = channels => `rgb(${channels.map(value => value * 255).join(' ')})`
      const positive = rgb(shifts.map(value => Math.max(0, value)))
      const negative = rgb(shifts.map(value => Math.max(0, -value)))
      const effectStyle = { ...style, opacity: '1', mixBlendMode: 'plus-lighter', backgroundColor: positive }
      this._paint(source, paintTasks, effectStyle)
      this._paintBalance(source, paintTasks.length > 0, { ...effectStyle, backgroundColor: negative })
    } else {
      const layer = this.layers.get(source)
      if (layer?.balanceKey) {
        for (const element of layer.balanceElements) element.style.display = 'none'
        layer.balanceKey = ''
      }
      if (checker) {
        // Anchor one checker to the grid so intersections are painted once.
        this._paint(source, paintTasks, {
          ...style, backgroundImage: 'repeating-conic-gradient(#000 0% 25%, #fff 0% 50%)',
          backgroundSize: `${spacing}px ${spacing}px`,
        })
      } else {
        // Outlines precede the cores. Group opacity keeps the core free of a
        // white backing and prevents doubled opacity at intersections.
        this._paint(source, paintTasks, {
          ...style, mixBlendMode: profile.colorMode === 'balanced' && !neutral ? 'hard-light' : 'normal',
          clipPath: clipRects ? clipPath : 'none',
        })
      }
    }
    if (edges.length || this.layers.has(`${source}-border`)) {
      // Clip the original edges along with the fill. The selection's cutout
      // must not introduce new borders.
      this._paint(`${source}-border`, paintTasks.length ? edges.map(edge => ({ ...edge, source })) : [], {
        ...style, opacity: String(strength),
        clipPath: CrosshairSettings.lineStyles.includes(profile.style) ? 'none' : clipPath,
      })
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
    return [{ padding: 2 * pixel, color: '#000000' }, { padding: pixel, color: '#ffffff' }]
      .flatMap(({ padding, color }) => this._getHighlightTasks(rectList, viewport, source, profile, padding)
        .flatMap(task => cores.reduce((pieces, core) => pieces.flatMap(rect => this._subtractRect(rect, core.rect)), [task.rect])
          .map(rect => ({ ...task, rect, color, outline: true }))))
  }

  /** @param {HighlightRect} rect @param {HighlightRect} other */
  _intersectRects(rect, other) {
    const x = Math.max(rect.x, other.x), y = Math.max(rect.y, other.y)
    const width = Math.min(rect.x + rect.width, other.x + other.width) - x
    const height = Math.min(rect.y + rect.height, other.y + other.height) - y
    return width > 0 && height > 0 ? { x, y, width, height } : null
  }

  /** @param {HighlightRect} rect @param {HighlightRect} cut */
  _subtractRect(rect, cut) {
    const overlap = this._intersectRects(rect, cut)
    if (!overlap) return [rect]
    const { x, y, width, height } = overlap
    const right = x + width, bottom = y + height
    return [
      { x: rect.x, y: rect.y, width: rect.width, height: y - rect.y },
      { x: rect.x, y: bottom, width: rect.width, height: rect.y + rect.height - bottom },
      { x: rect.x, y, width: x - rect.x, height },
      { x: right, y, width: rect.x + rect.width - right, height },
    ].filter(piece => piece.width > 0 && piece.height > 0)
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
      else {
        const hover = this.layers.get('hover')
        const before = source === 'active-center' ? hover?.balanceElements?.[0] ?? hover?.element : null
        this.appContainer.insertBefore(element, before ?? null)
      }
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
