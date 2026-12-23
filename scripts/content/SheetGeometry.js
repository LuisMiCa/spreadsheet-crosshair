// @ts-check
/// <reference path="./types.js" />

class SheetGeometry {
  static validSelectionGroups(data) {
    if (data.selections === undefined && data.selectedKeys === undefined && data.activeSelection === undefined) return true
    if (!Array.isArray(data.selections) || data.selections.length > 32 ||
      !data.selections.every(key => typeof key === 'string' && key.length > 0 && key.length <= 96) ||
      !Array.isArray(data.selectedKeys) || data.selectedKeys.length !== data.selected.length) return false
    const keys = new Set(data.selections)
    return keys.size === data.selections.length && data.selectedKeys.every(key => keys.has(key)) &&
      (data.activeSelection == null || keys.has(data.activeSelection))
  }

  static selectionGroups(data, relative) {
    if (!data?.selections) return undefined
    const groups = new Map(data.selections.map(key => [key, { key, rects: [], active: key === data.activeSelection }]))
    data.selected.forEach((rect, index) => groups.get(data.selectedKeys[index]).rects.push(relative(rect)))
    return [...groups.values()]
  }

  static joinSelectionFragments(groups) {
    const touching = (a, b) => {
      const x = Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x)
      const y = Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y)
      return x > 0 && y >= -0.5 || y > 0 && x >= -0.5
    }
    const result = []
    for (const group of groups) {
      const joined = { ...group, rects: [...group.rects], keys: [group.key] }
      for (let index = result.length - 1; index >= 0; index--) {
        const other = result[index]
        if (!joined.rects.some(a => other.rects.some(b => touching(a, b)))) continue
        joined.rects.push(...other.rects)
        joined.keys.push(...other.keys)
        joined.active ||= other.active
        result.splice(index, 1)
        index = result.length
      }
      joined.key = joined.keys.sort().join('/')
      result.push(joined)
    }
    return result
  }

  /** @type {{
   * rects: WeakMap<Element, DOMRect>,
   * clients: WeakMap<Element, DOMRect>,
   * styles: WeakMap<Element, CSSStyleDeclaration>,
   * viewports: WeakMap<HTMLElement, HighlightRect>,
   * clips: WeakMap<Element, HighlightRect>,
   * dependencies: Set<Node>
   * } | null} */
  static _frame = null

  /**
   * Reuse layout reads within one render, never across scroll positions.
   * @template T
   * @param {(dependencies: Set<Node>) => T} callback
   * @returns {T}
   */
  static measure(callback) {
    const previous = this._frame
    this._frame = {
      rects: new WeakMap(), clients: new WeakMap(), styles: new WeakMap(),
      viewports: new WeakMap(), clips: new WeakMap(), dependencies: new Set(),
    }
    try {
      return callback(this._frame.dependencies)
    } finally {
      this._frame = previous
    }
  }

  /** @param {Element} element */
  static rect(element) {
    const cached = this._frame?.rects.get(element)
    if (cached) return cached
    const rect = element.getBoundingClientRect()
    this._frame?.rects.set(element, rect)
    this._frame?.dependencies.add(element)
    return rect
  }

  /** @param {Element} element */
  static style(element) {
    const cached = this._frame?.styles.get(element)
    if (cached) return cached
    const style = getComputedStyle(element)
    this._frame?.styles.set(element, style)
    this._frame?.dependencies.add(element)
    return style
  }

  /** @param {Element} element */
  static clientRect(element) {
    const cached = this._frame?.clients.get(element)
    if (cached) return cached
    const rect = this.rect(element)
    if (!(element instanceof HTMLElement)) return rect
    const scaleX = element.offsetWidth ? rect.width / element.offsetWidth : 1
    const scaleY = element.offsetHeight ? rect.height / element.offsetHeight : 1
    const client = new DOMRect(
      rect.left + element.clientLeft * scaleX,
      rect.top + element.clientTop * scaleY,
      element.clientWidth * scaleX,
      element.clientHeight * scaleY
    )
    this._frame?.clients.set(element, client)
    return client
  }

  /**
   * Trim known editor controls from an existing, sheet-relative viewport.
   * @param {HTMLElement} sheet
   * @param {HighlightRect} viewport
   * @param {{ right?: Array<Element | null>, bottom?: Array<Element | null> }} controls
   */
  static excludeEdges(sheet, viewport, { right = [], bottom = [] }) {
    const origin = this.rect(sheet)
    let endX = viewport.x + viewport.width, endY = viewport.y + viewport.height
    for (const element of right) {
      if (!element) continue
      const rect = this.rect(element), x = rect.left - origin.left
      if (rect.width > 0 && rect.height > 0 && x < endX && rect.right - origin.left > viewport.x) {
        endX = Math.max(viewport.x, x)
      }
    }
    for (const element of bottom) {
      if (!element) continue
      const rect = this.rect(element), y = rect.top - origin.top
      if (rect.width > 0 && rect.height > 0 && y < endY && rect.bottom - origin.top > viewport.y) {
        endY = Math.max(viewport.y, y)
      }
    }
    return { ...viewport, width: Math.max(0, endX - viewport.x), height: Math.max(0, endY - viewport.y) }
  }

  /**
   * Visible cell area, excluding native/custom scrollbars and header strips.
   * @param {HTMLElement} sheet
   * @returns {HighlightRect}
   */
  static viewport(sheet) {
    const cached = this._frame?.viewports.get(sheet)
    if (cached) return cached
    const origin = this.rect(sheet)
    const client = this.clientRect(sheet)
    let left = client.left
    let top = client.top
    let right = client.right
    let bottom = client.bottom

    // Excel's native scrollbars belong to an inner grid, not the outer sheet
    // wrapper. Its client box excludes both scrollbar tracks and borders.
    for (const grid of sheet.querySelectorAll('.ewr-grdcontarea-grid')) {
      const rect = this.clientRect(grid)
      if (
        rect.width <= 0 || rect.height <= 0 ||
        rect.right <= left || right <= rect.left ||
        rect.bottom <= top || bottom <= rect.top
      ) continue
      left = Math.max(left, rect.left)
      top = Math.max(top, rect.top)
      right = Math.min(right, rect.right)
      bottom = Math.min(bottom, rect.bottom)
    }

    const canvases = Array.from(sheet.querySelectorAll('canvas'))
      .filter((canvas) => canvas.width > 1 && canvas.height > 1)
      .map((canvas) => this.rect(canvas))
      .filter((rect) =>
        rect.width > 1 && rect.height > 1 &&
        rect.left < right && left < rect.right &&
        rect.top < bottom && top < rect.bottom
      )
    if (canvases.length) {
      left = Math.max(left, Math.min(...canvases.map((rect) => rect.left)))
      top = Math.max(top, Math.min(...canvases.map((rect) => rect.top)))
      right = Math.min(right, Math.max(...canvases.map((rect) => rect.right)))
      bottom = Math.min(
        bottom, Math.max(...canvases.map((rect) => rect.bottom))
      )
    }

    // Sheets uses separate native-scrollbar elements; Excel also has custom
    // scrollbar hosts. Only trim narrow controls along an outer grid edge.
    for (const element of sheet.querySelectorAll(
      '[role="scrollbar"], [class*="scrollbar" i]'
    )) {
      const rect = this.rect(element)
      if (!rect.width || !rect.height) continue
      if (
        rect.width < 64 && rect.height > rect.width * 2 &&
        rect.left > left && rect.left < right && rect.right >= right - 1
      ) {
        right = rect.left
      }
      if (
        rect.height < 64 && rect.width > rect.height * 2 &&
        rect.top > top && rect.top < bottom && rect.bottom >= bottom - 1
      ) {
        bottom = rect.top
      }
    }

    for (const element of sheet.querySelectorAll(
      '.row-headers-background, .ewr-rowhdrcontainer'
    )) {
      const rect = this.rect(element)
      if (
        rect.width > 0 && rect.height > 0 &&
        rect.left <= left && rect.right < right
      ) left = rect.right
    }
    for (const element of sheet.querySelectorAll(
      '.column-headers-background, .ewr-colhdrcontainer'
    )) {
      const rect = this.rect(element)
      if (
        rect.width > 0 && rect.height > 0 &&
        rect.top <= top && rect.bottom < bottom
      ) top = rect.bottom
    }

    const viewport = {
      x: left - origin.left,
      y: top - origin.top,
      width: Math.max(0, right - left),
      height: Math.max(0, bottom - top),
    }
    this._frame?.viewports.set(sheet, viewport)
    return viewport
  }

  /**
   * Preserve clipping from the source selection's pane. Its DOM bounds can
   * move under a frozen pane even while the selection itself is clipped.
   * @param {Element} element
   * @param {HTMLElement | null | undefined} sheet
   * @returns {HighlightRect}
   */
  static clipRect(element, sheet) {
    if (!sheet) return { x: 0, y: 0, width: 0, height: 0 }
    const key = element
    const cached = this._frame?.clips.get(key)
    if (cached) return cached
    const origin = this.rect(sheet)
    const viewport = this.viewport(sheet)
    let left = origin.left + viewport.x
    let top = origin.top + viewport.y
    let right = left + viewport.width
    let bottom = top + viewport.height
    for (
      let parent = element;
      parent;
      parent = parent.parentElement
    ) {
      const style = this.style(parent)
      const rect = this.clientRect(parent)
      if (parent !== element && style.overflowX !== 'visible') {
        left = Math.max(left, rect.left)
        right = Math.min(right, rect.right)
      }
      if (parent !== element && style.overflowY !== 'visible') {
        top = Math.max(top, rect.top)
        bottom = Math.min(bottom, rect.bottom)
      }
      const clip = style.clip.match(/^rect\((.*)\)$/)
      if (clip) {
        const bounds = this.rect(parent)
        const html = parent instanceof HTMLElement ? parent : null
        const scaleX = html?.offsetWidth ? bounds.width / html.offsetWidth : 1
        const scaleY = html?.offsetHeight ? bounds.height / html.offsetHeight : 1
        const parts = clip[1].trim().split(/[,\s]+/).map(parseFloat)
        if (Number.isFinite(parts[0])) {
          top = Math.max(top, bounds.top + parts[0] * scaleY)
        }
        if (Number.isFinite(parts[1])) {
          right = Math.min(right, bounds.left + parts[1] * scaleX)
        }
        if (Number.isFinite(parts[2])) {
          bottom = Math.min(bottom, bounds.top + parts[2] * scaleY)
        }
        if (Number.isFinite(parts[3])) {
          left = Math.max(left, bounds.left + parts[3] * scaleX)
        }
      }
      if (parent === sheet) break
    }
    const clip = {
      x: left - origin.left,
      y: top - origin.top,
      width: Math.max(0, right - left),
      height: Math.max(0, bottom - top),
    }
    this._frame?.clips.set(key, clip)
    return clip
  }
}
