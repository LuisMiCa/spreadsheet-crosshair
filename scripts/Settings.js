// Shared by the settings panel, background, and spreadsheet content scripts.
class CrosshairSettings {
  static key = 'crosshairSettings'
  static privateKey = 'crosshairPrivateGuides'
  static version = 3
  static limit = 250
  static modes = ['none', 'row', 'column', 'crosshair']
  static styles = ['lines', 'patterned-lines', 'highlight', 'bordered', 'patterned-borders', 'patterned']
  static lineStyles = ['lines', 'patterned-lines']
  static borderedStyles = ['bordered', 'patterned-borders']
  static colorModes = ['custom', 'balanced', 'balance']
  static rowPositions = ['above', 'below', 'both']
  static columnPositions = ['left', 'right', 'both']
  static shortcutCommands = ['showHideGuides', 'showHideSelected', 'showHideHovered', 'cycleSelected', 'cycleHovered']

  static defaults() {
    return {
      version: this.version,
      global: {
        guidesHidden: false,
        selected: {
          mode: 'row', lastMode: 'row', style: 'highlight', colorMode: 'balanced',
          rowPosition: 'below', columnPosition: 'right',
          color: '#8080ff', opacity: 0.3, thickness: 1, contrastOutline: false,
          patternSpacing: 12,
          areaStrength: 0.4,
          hideWhileDragging: true,
          simplifySelections: true,
        },
        hovered: {
          mode: 'crosshair', lastMode: 'crosshair', style: 'patterned-lines', colorMode: 'custom',
          rowPosition: 'below', columnPosition: 'left',
          color: '#5c0eec', opacity: 0.7, thickness: 1, contrastOutline: false,
          patternSpacing: 16,
          areaStrength: 0.4,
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
    const mode = this.modes.includes(input.mode) ? input.mode : fallback.mode
    return {
      mode,
      // Keep the last direction when guides are switched off, including across reloads.
      lastMode: mode !== 'none' ? mode : this.modes.includes(input.lastMode) && input.lastMode !== 'none'
        ? input.lastMode : fallback.lastMode,
      style: this.styles.includes(input.style) ? input.style : fallback.style,
      rowPosition: this.rowPositions.includes(input.rowPosition) ? input.rowPosition : fallback.rowPosition,
      columnPosition: this.columnPositions.includes(input.columnPosition) ? input.columnPosition : fallback.columnPosition,
      colorMode: this.colorModes.includes(input.colorMode) ? input.colorMode : fallback.colorMode,
      color: /^#[\da-f]{6}$/i.test(color) ? color.toLowerCase() : fallback.color,
      opacity: number(input.opacity, fallback.opacity, 0, 1),
      thickness: Math.round(number(input.thickness, fallback.thickness, 1, 10)),
      patternSpacing: Math.round(number(input.patternSpacing, fallback.patternSpacing, 6, 32)),
      contrastOutline: typeof input.contrastOutline === 'boolean' ? input.contrastOutline : fallback.contrastOutline,
      areaStrength: number(input.areaStrength ?? input.selectionStrength, fallback.areaStrength, 0, 1),
      ...(typeof fallback.hideWhileDragging === 'boolean' ? {
        hideWhileDragging: typeof input.hideWhileDragging === 'boolean'
          ? input.hideWhileDragging : fallback.hideWhileDragging,
      } : {}),
      ...(typeof fallback.simplifySelections === 'boolean' ? {
        simplifySelections: typeof input.simplifySelections === 'boolean'
          ? input.simplifySelections : fallback.simplifySelections,
      } : {}),
    }
  }

  static options(value) {
    const defaults = this.defaults().global
    return {
      guidesHidden: value?.guidesHidden === true,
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

  static fromStorage(items = {}) {
    return items[this.key]?.version === this.version
      ? this.normalize(items[this.key]) : this.defaults()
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
    if (record) return record.options
    return scope === 'book' ? state.global
      : this.resolve(state, { ...context, tabKey: null }).options
  }

  static override(state, scope, context, enabled) {
    if (!['book', 'tab'].includes(scope)) throw new Error('Unknown settings scope')
    const key = this.target(scope, context)
    if (!key || key.length > 8192) throw new Error('Open a workbook and worksheet first')
    const map = scope === 'book' ? state.books : state.tabs
    const previous = this.record(state, scope, context)
    const parent = scope === 'book' ? state.global
      : this.resolve(state, { ...context, tabKey: null }).options
    const options = previous?.options ?? structuredClone(parent)
    Object.defineProperty(map, key, {
      value: { enabled: enabled === true, options, lastAccess: Date.now() },
      enumerable: true, configurable: true, writable: true,
    })
    state[scope === 'book' ? 'books' : 'tabs'] = this.records(map)
    return state
  }

  static activate(state, scope, context) {
    if (!['global', 'book', 'tab'].includes(scope)) throw new Error('Unknown settings scope')
    if (scope !== 'global') {
      const key = this.target(scope, context)
      if (!key || key.length > 8192) throw new Error('Open a workbook and worksheet first')
    }
    // Choose the effective scope in one operation; saved presets stay available.
    if (scope !== 'tab' && this.record(state, 'tab', context)?.enabled) this.override(state, 'tab', context, false)
    if (scope === 'global') {
      if (this.record(state, 'book', context)?.enabled) this.override(state, 'book', context, false)
    } else this.override(state, scope, context, true)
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

  static visibility(state, scope, context, hidden) {
    if (!['global', 'book', 'tab'].includes(scope)) throw new Error('Unknown settings scope')
    const record = scope === 'global' ? null : this.record(state, scope, context)
    if (scope !== 'global' && !record?.enabled) throw new Error('Enable custom settings first')
    const options = record ? record.options : state.global
    options.guidesHidden = hidden === true
    if (record) record.lastAccess = Date.now()
    return state
  }

  static shortcut(state, context, command) {
    if (!this.shortcutCommands.includes(command)) throw new Error('Unknown shortcut command')
    const { scope, options } = this.resolve(state, context)
    if (command === 'showHideGuides') return this.visibility(state, scope, context, !options.guidesHidden)
    const guide = command === 'cycleSelected' || command === 'showHideSelected' ? 'selected' : 'hovered'
    const profile = options[guide]
    let mode
    if (command === 'showHideSelected' || command === 'showHideHovered') {
      // Showing a guide restores its saved direction rather than restarting its cycle.
      mode = profile.mode === 'none' ? profile.lastMode : options.guidesHidden ? profile.mode : 'none'
    } else {
      const cycle = ['row', 'column', 'crosshair', 'none']
      mode = cycle[(cycle.indexOf(profile.mode) + 1) % cycle.length]
    }
    this.update(state, scope, context, guide, { mode })
    // Individual actions should immediately show their result.
    return this.visibility(state, scope, context, false)
  }
}
