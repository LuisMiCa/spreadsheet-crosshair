// Shared by the sidebar, background, and spreadsheet content scripts.
class CrosshairSettings {
  static key = 'crosshairSettings'
  static version = 2
  static limit = 250
  static modes = ['none', 'row', 'column', 'crosshair']
  static styles = ['line-above', 'line-below', 'box', 'highlight']

  static defaults() {
    return {
      version: this.version,
      global: {
        selected: {
          mode: 'row', style: 'highlight', colorMode: 'custom',
          color: '#0e65eb', opacity: 0.1, thickness: 1,
        },
        hovered: {
          mode: 'none', style: 'line-below', colorMode: 'custom',
          color: '#0e65eb', opacity: 0.5, thickness: 1,
        },
      },
      books: {},
      tabs: {},
    }
  }

  static axes(mode) {
    return { row: mode === 'row' || mode === 'crosshair',
      column: mode === 'column' || mode === 'crosshair' }
  }

  static mode(row, column) {
    return row ? (column ? 'crosshair' : 'row') : (column ? 'column' : 'none')
  }

  static profile(value, fallback) {
    const input = value && typeof value === 'object' ? value : {}
    const number = (value, defaultValue, min, max) => value != null &&
      Number.isFinite(Number(value)) ? Math.min(max, Math.max(min, Number(value))) : defaultValue
    let color = typeof input.color === 'string' ? input.color : fallback.color
    if (/^#[\da-f]{3}$/i.test(color)) color = '#' + [...color.slice(1)].map(c => c + c).join('')
    return {
      mode: this.modes.includes(input.mode) ? input.mode : fallback.mode,
      style: this.styles.includes(input.style) ? input.style : fallback.style,
      colorMode: ['custom', 'invert'].includes(input.colorMode) ? input.colorMode : fallback.colorMode,
      color: /^#[\da-f]{6}$/i.test(color) ? color.toLowerCase() : fallback.color,
      opacity: number(input.opacity, fallback.opacity, 0, 1),
      thickness: Math.round(number(input.thickness, fallback.thickness, 1, 12)),
    }
  }

  static options(value) {
    const defaults = this.defaults().global
    return {
      selected: this.profile(value?.selected, defaults.selected),
      hovered: this.profile(value?.hovered, defaults.hovered),
    }
  }

  static records(value) {
    if (!value || typeof value !== 'object' || Array.isArray(value)) return {}
    return Object.fromEntries(Object.entries(value)
      .filter(([key, record]) => key.length > 0 && key.length <= 8192 &&
        record && typeof record === 'object')
      .sort((a, b) => (Number(b[1].lastAccess) || 0) - (Number(a[1].lastAccess) || 0))
      .slice(0, this.limit)
      .map(([key, record]) => [key, {
        enabled: record.enabled === true,
        options: this.options(record.options),
        lastAccess: Number.isFinite(record.lastAccess) ? record.lastAccess : 0,
      }]))
  }

  static normalize(value) {
    return {
      version: this.version,
      global: this.options(value?.global),
      books: this.records(value?.books),
      tabs: this.records(value?.tabs),
    }
  }

  static legacyOptions(items) {
    const options = this.defaults().global
    const mode = this.mode(items.row ?? true, items.column ?? false)
    options.selected = this.profile({
      mode, color: items.color, opacity: items.opacity,
    }, options.selected)
    options.hovered = this.profile({
      mode: items.hover ? mode : 'none', color: items.color,
      opacity: Math.min(1, Math.max(0.5, Number(items.opacity ?? 0.1) * 2)),
    }, options.hovered)
    return options
  }

  static fromStorage(items = {}) {
    if (items[this.key]?.version === this.version) return this.normalize(items[this.key])
    const result = this.defaults()
    result.global = this.legacyOptions(items)
    const entries = items.sheetSettingsMap
    if (entries && typeof entries === 'object') {
      result.books = this.records(Object.fromEntries(Object.entries(entries).map(([key, value]) => [key, {
        enabled: items.auto === true,
        options: this.legacyOptions({ ...items, ...value }),
        lastAccess: value?.lastAccess ?? 0,
      }])))
    }
    return result
  }

  static target(scope, context) {
    if (typeof context?.bookKey !== 'string' || !context.bookKey) return null
    if (scope === 'book') return context.bookKey
    if (scope === 'tab' && typeof context.tabKey === 'string' && context.tabKey) {
      return JSON.stringify([context.bookKey, context.tabKey])
    }
    return null
  }

  static record(state, scope, context) {
    const key = this.target(scope, context)
    const records = scope === 'book' ? state.books : state.tabs
    return key && Object.hasOwn(records, key) ? records[key] : undefined
  }

  static resolve(state, context) {
    const tab = this.record(state, 'tab', context)
    if (tab?.enabled) return { scope: 'tab', options: tab.options }
    const book = this.record(state, 'book', context)
    if (book?.enabled) return { scope: 'book', options: book.options }
    return { scope: 'global', options: state.global }
  }

  static editor(state, scope, context) {
    if (scope === 'global') return state.global
    const record = this.record(state, scope, context)
    if (record?.enabled) return record.options
    return scope === 'book' ? state.global
      : this.resolve(state, { ...context, tabKey: null }).options
  }

  static override(state, scope, context, enabled) {
    if (!['book', 'tab'].includes(scope)) throw new Error('Unknown settings scope')
    const key = this.target(scope, context)
    if (!key || key.length > 8192) throw new Error('Open a workbook and worksheet first')
    const map = scope === 'book' ? state.books : state.tabs
    const previous = this.record(state, scope, context)
    const options = previous?.options ?? structuredClone(this.editor(state, scope, context))
    Object.defineProperty(map, key, {
      value: { enabled: enabled === true, options, lastAccess: Date.now() },
      enumerable: true, configurable: true, writable: true,
    })
    state[scope === 'book' ? 'books' : 'tabs'] = this.records(map)
    return state
  }

  static update(state, scope, context, mode, patch) {
    if (!['selected', 'hovered'].includes(mode)) throw new Error('Unknown guide mode')
    if (!['global', 'book', 'tab'].includes(scope)) throw new Error('Unknown settings scope')
    const record = scope === 'global' ? null : this.record(state, scope, context)
    if (scope !== 'global' && !record?.enabled) throw new Error('Enable custom settings first')
    const options = record ? record.options : state.global
    options[mode] = this.profile({ ...options[mode], ...patch }, this.defaults().global[mode])
    if (record) record.lastAccess = Date.now()
    return state
  }
}
