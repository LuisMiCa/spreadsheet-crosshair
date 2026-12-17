// @ts-check

// Production ONLYOFFICE uses Closure Compiler: wb, wsViews, getCellMetrics,
// and even Range.c1/c2 are renamed. Resolve geometry through the exported
// active-cell getter and numeric layout schemas, never fixed compiled aliases.
// Function text is inspected for member names; it is never evaluated.
class OnlyOfficeSdkGeometry {
  static adapters = new WeakMap()
  static rangeFields = new WeakMap()
  static identifier = '[$A-Z_a-z][$\\w]*'
  static source(fn) { return Function.prototype.toString.call(fn) }
  /** @param {any} [root] */
  static editor(root = window) {
    return [root.Asc?.editor, root.editor, root.editorCell].find(api =>
      api && typeof api.asc_getActiveWorksheetIndex === 'function') ?? null
  }
  static escape(value) { return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') }

  static activeCell(api) {
    try {
      const range = api.asc_getActiveCell?.()
      if (!range) return null
      if ([range.c1, range.r1, range.c2, range.r2].every(Number.isInteger)) return range
      const Range = /** @type {any} */ (window).Asc?.Range
      if (typeof Range !== 'function') return null
      const fields = this.fields(Range)
      return { c1: range[fields[0]], r1: range[fields[1]], c2: range[fields[2]], r2: range[fields[3]] }
    } catch { return null }
  }

  static workbook(api) {
    if (Array.isArray(api.wb?.wsViews)) return { workbook: api.wb, worksheet: () => api.wb.wsViews[api.wb.wsActive] }
    if (typeof api.asc_getActiveCellCoord !== 'function') return null
    const text = this.source(api.asc_getActiveCellCoord)
    const pattern = new RegExp(`\\bthis\\.(${this.identifier})\\.(${this.identifier})\\(\\s*\\)`)
    const match = text.match(pattern)
    if (!match) return null
    const workbook = api[match[1]]
    if (!workbook || typeof workbook[match[2]] !== 'function') return null
    return { workbook, worksheet: () => workbook[match[2]]() }
  }

  static fields(Range) {
    if (this.rangeFields.has(Range)) return this.rangeFields.get(Range)
    const marker = new Range(101, 103, 107, 109)
    const fields = [101, 103, 107, 109].map(number => {
      const keys = Object.keys(marker).filter(key => marker[key] === number)
      if (keys.length !== 1) throw new Error('Unsupported ONLYOFFICE range geometry')
      return keys[0]
    })
    this.rangeFields.set(Range, fields)
    return fields
  }

  static methods(worksheet) {
    const methods = new Map()
    for (let prototype = Object.getPrototypeOf(worksheet); prototype && prototype !== Object.prototype;
      prototype = Object.getPrototypeOf(prototype)) {
      for (const key of Object.getOwnPropertyNames(prototype)) {
        const value = Object.getOwnPropertyDescriptor(prototype, key)?.value
        if (key !== 'constructor' && typeof value === 'function' && !methods.has(key)) {
          methods.set(key, { key, fn: value, text: this.source(value) })
        }
      }
    }
    return [...methods.values()]
  }

  static only(methods, predicate) {
    const matches = methods.filter(predicate)
    if (matches.length !== 1) throw new Error('Unsupported ONLYOFFICE layout methods')
    return matches[0]
  }

  static previewGetter(api, workbook, methods) {
    if (typeof api.asc_closePrintPreview !== 'function') return null
    // Inspect the exported close method to locate its state object. The close
    // method itself is never invoked; only its pure boolean status getter is.
    const chain = this.source(api.asc_closePrintPreview).match(
      new RegExp(`\\bthis\\.${this.identifier}\\.(${this.identifier})\\.${this.identifier}\\(`))
    const state = chain && workbook[chain[1]]
    if (!state) return null
    const names = new Set()
    const pattern = new RegExp(`\\bthis\\.${this.identifier}\\.${this.escape(chain[1])}\\.(${this.identifier})\\(\\s*\\)`, 'g')
    for (const { text } of methods) for (const match of text.matchAll(pattern)) names.add(match[1])
    const getters = [...names].map(name => state[name]).filter(fn => {
      if (typeof fn !== 'function' || fn.length) return false
      const text = this.source(fn)
      return /\{\s*return\s+[^;{}()]+;?\s*\}$/.test(text) &&
        !/(^|[^=!<>])=(?!=)|\+\+|--|\b(?:new|delete)\b/.test(text)
    })
    return getters.length === 1 ? () => getters[0].call(state) === true : null
  }

  static read(api) {
    const host = this.workbook(api)
    const raw = host?.worksheet()
    if (!raw) return null
    if (typeof raw.getCellMetrics === 'function') return { ...host, view: raw }
    if (this.adapters.has(raw)) return { ...host, view: this.adapters.get(raw) }

    const Range = /** @type {any} */ (window).Asc?.Range
    if (typeof Range !== 'function') return null
    const fields = this.fields(Range)
    const normalize = range => range && ({ c1: range[fields[0]], r1: range[fields[1]],
      c2: range[fields[2]], r2: range[fields[3]] })
    const validRange = range => range && [range.c1, range.r1, range.c2, range.r2].every(Number.isInteger) &&
      range.c1 >= 0 && range.r1 >= 0 && range.c1 <= range.c2 && range.r1 <= range.r2 &&
      range.c2 <= 16383 && range.r2 <= 1048575

    const methods = this.methods(raw)
    const isPrintPreview = this.previewGetter(api, host.workbook, methods)
    const metrics = this.only(methods, ({ text }) =>
      /return\s*\{\s*left\s*:\s*this\./.test(text) && /\btop\s*:/.test(text) && /\bwidth\s*:/.test(text) &&
      /\bheight\s*:/.test(text) && /\boffsetX\b/.test(text) && /\boffsetY\b/.test(text))
    const headers = this.only(methods, ({ text }) =>
      /\bleft\s*:\s*this\./.test(text) && /\btop\s*:\s*this\./.test(text) && !/\bwidth\s*:/.test(text))
    const frozenOffset = this.only(methods, ({ text }) => /return\s*\{\s*offsetX\s*:/.test(text) && /\boffsetY\s*:/.test(text))
    const column = this.only(methods, ({ text }) => /return\s*\{\s*[$\w]+\s*:[^{}]+,\s*left\s*:[^{}]+,\s*right\s*:/.test(text))
    const row = this.only(methods, ({ text }) => /return\s*\{\s*[$\w]+\s*:[^{}]+,\s*top\s*:[^{}]+,\s*bottom\s*:/.test(text))
    const columnField = column.text.match(/return\s*\{\s*([$\w]+)\s*:/)[1]
    const rowField = row.text.match(/return\s*\{\s*([$\w]+)\s*:/)[1]

    // The exported getter calls the current worksheet's active-cell getter.
    // Its last this.method(...) call computes coordinates for an arbitrary cell.
    const exported = this.source(api.asc_getActiveCellCoord)
    const local = exported.match(new RegExp(`(?:var|let|const)\\s+(${this.identifier})\\s*=\\s*this\\.`))?.[1]
    if (!local) return null
    const calls = [...exported.matchAll(new RegExp(`(?<![$\\w])${this.escape(local)}\\.(${this.identifier})\\(`, 'g'))]
    const activeGetter = raw[calls.at(-1)?.[1]]
    if (typeof activeGetter !== 'function') return null
    const coordinateCalls = [...this.source(activeGetter).matchAll(new RegExp(`\\bthis\\.(${this.identifier})\\(`, 'g'))]
    const coordinateGetter = raw[coordinateCalls.at(-1)?.[1]]
    if (typeof coordinateGetter !== 'function') return null
    const coordinateSource = this.source(coordinateGetter)
    const visibleField = coordinateSource.match(new RegExp(`\\bthis\\.(${this.identifier})\\.${this.escape(fields[0])}\\b`))?.[1]
    if (!visibleField || !validRange(normalize(raw[visibleField]))) return null

    const visibleGetter = metrics.text.match(new RegExp(`\\bthis\\.(${this.identifier})\\(`))?.[1]
    if (typeof raw[visibleGetter] !== 'function') return null
    const visibleSource = this.source(raw[visibleGetter])
    const frozenCalls = [...visibleSource.matchAll(new RegExp(`\\bthis\\.(${this.identifier})\\.(${this.identifier})\\(\\s*\\)`, 'g'))]
    if (frozenCalls.length < 2 || frozenCalls[0][1] !== frozenCalls[1][1]) return null
    const frozenField = frozenCalls[0][1], frozenColumn = frozenCalls[0][2], frozenRow = frozenCalls[1][2]
    const origins = visibleSource.match(new RegExp(`new\\s+[$\\w.]+\\(\\s*this\\.(${this.identifier})\\(\\s*\\)\\s*,\\s*this\\.(${this.identifier})\\(\\s*\\)`))
    const selectedRanges = () => {
      const selection = raw.model?.getSelection?.()
      if (!selection) return []
      const arrays = Object.values(selection).filter(value => Array.isArray(value) && value.length &&
        value.slice(0, 32).every(range => validRange(normalize(range))))
      return arrays.length === 1 ? arrays[0].slice(0, 32).map(normalize) : []
    }
    const view = {
      get cellsLeft() { return headers.fn.call(raw, 0).left },
      get cellsTop() { return headers.fn.call(raw, 0).top },
      model: { get selectionRange() { return { ranges: selectedRanges() } } },
      getVisibleRange: () => normalize(raw[visibleField]),
      getCellMetrics: (col, row, merge) => metrics.fn.call(raw, col, row, merge),
      getFrozenPaneOffset: () => frozenOffset.fn.call(raw),
      getFrozenCell: () => raw[frozenField] ? {
        getCol0: () => raw[frozenField][frozenColumn](), getRow0: () => raw[frozenField][frozenRow](),
      } : null,
      _getFrozenScrollCol0: () => origins ? raw[origins[1]]() : 0,
      _getFrozenScrollRow0: () => origins ? raw[origins[2]]() : 0,
      _findColUnderCursor: (x, nullable) => {
        const hit = column.fn.call(raw, x, nullable)
        return hit ? { col: hit[columnField] } : null
      },
      _findRowUnderCursor: (y, nullable) => {
        const hit = row.fn.call(raw, y, nullable)
        return hit ? { row: hit[rowField] } : null
      },
      getRightToLeft: () => (api.asc_getActiveCellCoord()?.asc_getWidth?.() ?? 0) < 0,
      isPrintPreview,
    }
    this.adapters.set(raw, view)
    return { ...host, view }
  }
}
