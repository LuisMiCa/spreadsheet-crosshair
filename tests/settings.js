function runSettingsTests() {
  const context = { bookKey: 'book-a', tabKey: 'sheet-1' }
  const second = { bookKey: 'book-a', tabKey: 'sheet-2' }
  const other = { bookKey: 'book-b', tabKey: 'sheet-1' }
  const state = CrosshairSettings.defaults()
  assert(CrosshairSettings.resolve(state, context).scope === 'global', 'New worksheets inherit Global')
  CrosshairSettings.override(state, 'book', context, true)
  CrosshairSettings.update(state, 'book', context, 'selected', { color: '#ec0e2f', mode: 'column' })
  assert(CrosshairSettings.resolve(state, context).options.selected.color === '#ec0e2f', 'Book overrides apply to their worksheet')
  assert(CrosshairSettings.resolve(state, second).options.selected.mode === 'column', 'Book overrides apply across worksheets')
  assert(CrosshairSettings.resolve(state, other).scope === 'global', 'Book overrides do not change another book')
  CrosshairSettings.override(state, 'tab', context, true)
  CrosshairSettings.update(state, 'tab', context, 'hovered', {
    mode: 'crosshair', style: 'lines', rowPosition: 'both', columnPosition: 'left', thickness: 4,
  })
  CrosshairSettings.update(state, 'tab', context, 'selected', { mode: 'none' })
  assert(CrosshairSettings.resolve(state, context).scope === 'tab', 'Worksheet overrides take priority over Book')
  assert(CrosshairSettings.resolve(state, context).options.selected.mode === 'none', 'Selected mode can be disabled independently')
  assert(CrosshairSettings.resolve(state, context).options.hovered.mode === 'crosshair', 'Hovered mode remains enabled independently')
  assert(CrosshairSettings.resolve(state, second).scope === 'book', 'Worksheet overrides do not change sibling worksheets')
  CrosshairSettings.override(state, 'book', context, false)
  assert(CrosshairSettings.resolve(state, context).scope === 'tab', 'Worksheet overrides bypass a disabled Book override')
  assert(CrosshairSettings.resolve(state, second).scope === 'global', 'Disabling Book restores Global on other worksheets')
  CrosshairSettings.update(state, 'global', null, 'selected', { color: '#0eeccb' })
  assert(CrosshairSettings.resolve(state, second).options.selected.color === '#0eeccb', 'Global changes flow to inheriting worksheets')
  assert(CrosshairSettings.resolve(state, context).options.selected.color === '#ec0e2f', 'Worksheet custom settings retain their copied preferences')
  CrosshairSettings.override(state, 'tab', context, false)
  assert(CrosshairSettings.resolve(state, context).scope === 'global', 'Disabling both overrides restores Global')
  CrosshairSettings.override(state, 'book', context, true)
  assert(CrosshairSettings.resolve(state, context).options.selected.color === '#0eeccb', 'Re-enabling Book copies the current Global settings')
  CrosshairSettings.update(state, 'book', context, 'hovered', {
    rowPosition: 'above', columnPosition: 'right', thickness: 6, opacity: 0.45, contrastOutline: true, colorMode: 'balanced',
    style: 'patterned-lines', patternSpacing: 18,
  })
  CrosshairSettings.override(state, 'tab', context, true)
  assert(CrosshairSettings.resolve(state, context).options.hovered.thickness === 6 &&
    CrosshairSettings.resolve(state, context).options.selected.color === '#0eeccb',
    'Re-enabling a worksheet copies both guide modes from its current Book parent')
  assert(CrosshairSettings.resolve(state, context).options.hovered.rowPosition === 'above' &&
    CrosshairSettings.resolve(state, context).options.hovered.columnPosition === 'right',
    'Worksheet copies include independent row and column edges')
  assert(CrosshairSettings.resolve(state, context).options.hovered.contrastOutline === true,
    'Worksheet presets copy the parent contrast outline option')
  assert(CrosshairSettings.resolve(state, context).options.hovered.colorMode === 'balanced',
    'Worksheet presets copy the parent blend mode')
  assert(CrosshairSettings.resolve(state, context).options.hovered.style === 'patterned-lines' &&
    CrosshairSettings.resolve(state, context).options.hovered.patternSpacing === 18,
    'Worksheet presets copy the parent pattern and spacing')
  CrosshairSettings.update(state, 'tab', context, 'hovered', { opacity: 0.9 })
  assert(CrosshairSettings.record(state, 'book', context).options.hovered.opacity === 0.45 && state.global.hovered.opacity === 0.7,
    'Editing copied worksheet settings does not mutate either parent')
  CrosshairSettings.override(state, 'tab', context, false)
  CrosshairSettings.update(state, 'book', context, 'hovered', { opacity: 0.55, thickness: 7 })
  CrosshairSettings.override(state, 'tab', context, true)
  assert(CrosshairSettings.resolve(state, context).options.hovered.opacity === 0.55 &&
    CrosshairSettings.resolve(state, context).options.hovered.thickness === 7,
    'A new custom activation replaces old worksheet options with updated parent values')
  CrosshairSettings.override(state, 'book', context, false)
  CrosshairSettings.override(state, 'tab', context, false)
  CrosshairSettings.update(state, 'global', null, 'hovered', { opacity: 0.6 })
  CrosshairSettings.override(state, 'tab', context, true)
  assert(CrosshairSettings.resolve(state, context).options.hovered.opacity === 0.6,
    'A worksheet copies Global when its Book override is disabled')
  CrosshairSettings.update(state, 'tab', context, 'selected', { color: '#ff0000' })
  CrosshairSettings.override(state, 'book', context, true)
  assert(CrosshairSettings.record(state, 'book', context).options.selected.color === '#0eeccb',
    'A book copies Global even while a worksheet override is active')
  CrosshairSettings.update(state, 'book', context, 'selected', { color: '#ec930e' })
  CrosshairSettings.override(state, 'book', context, true)
  assert(CrosshairSettings.record(state, 'book', context).options.selected.color === '#ec930e',
    'Repeated enable messages do not reset an already active custom scope')

  const stored = CrosshairSettings.fromStorage({ [CrosshairSettings.key]: state })
  assert(JSON.stringify(stored) === JSON.stringify(CrosshairSettings.normalize(state)),
    'The current settings format round-trips all scopes and line positions')
  const compatible = CrosshairSettings.defaults()
  compatible.global.selected.mode = 'column'
  delete compatible.global.selected.lastMode
  const upgraded = CrosshairSettings.fromStorage({ [CrosshairSettings.key]: compatible })
  assert(upgraded.global.selected.mode === 'column' && upgraded.global.selected.lastMode === 'column',
    'Existing settings gain a remembered direction without resetting their selection')
  for (const scope of ['global', 'book', 'tab']) {
    const paused = CrosshairSettings.defaults()
    if (scope !== 'global') CrosshairSettings.override(paused, scope, context, true)
    CrosshairSettings.update(paused, scope, context, 'hovered', { mode: 'column', columnPosition: 'both' })
    CrosshairSettings.update(paused, scope, context, 'hovered', { mode: 'none' })
    const reloaded = CrosshairSettings.fromStorage({ [CrosshairSettings.key]: JSON.parse(JSON.stringify(paused)) })
    const profile = CrosshairSettings.resolve(reloaded, context).options.hovered
    assert(profile.mode === 'none' && profile.lastMode === 'column' && profile.columnPosition === 'both',
      `${scope} remembers its guide selection while off and after reloading`)
    CrosshairSettings.update(reloaded, scope, context, 'hovered', { mode: profile.lastMode })
    assert(CrosshairSettings.resolve(reloaded, context).options.hovered.mode === 'column',
      `${scope} can restore the remembered selection`)
  }
  assert(CrosshairSettings.options({ hovered: { mode: 'none', lastMode: 'none' } }).hovered.lastMode === 'crosshair',
    'Invalid remembered directions cannot make the Guides switch stay off')
  const outdated = structuredClone(state)
  outdated.version = CrosshairSettings.version - 1
  assert(JSON.stringify(CrosshairSettings.fromStorage({ [CrosshairSettings.key]: outdated })) ===
    JSON.stringify(CrosshairSettings.defaults()), 'Earlier beta formats reset to defaults')

  const normalized = CrosshairSettings.normalize({ global: { selected: {
    mode: 'invalid', style: 'invalid', rowPosition: 'left', columnPosition: 'above',
    color: '#xyz', opacity: -8, thickness: 99,
  } } })
  assert(normalized.global.selected.mode === 'row' && normalized.global.selected.style === 'bordered', 'Invalid guide enums restore defaults')
  assert(normalized.global.selected.color === '#8080ff', 'Invalid colours restore a valid colour')
  assert(normalized.global.selected.opacity === 0 && normalized.global.selected.thickness === 10, 'Opacity and thickness are clamped')
  assert(normalized.global.selected.contrastOutline === false &&
    CrosshairSettings.options({ hovered: { contrastOutline: 'false' } }).hovered.contrastOutline === false,
    'Contrast outlines default to off and require a boolean setting')
  for (const colorMode of CrosshairSettings.colorModes) {
    CrosshairSettings.update(state, 'tab', context, 'hovered', { colorMode, opacity: 0.5 })
    const saved = CrosshairSettings.fromStorage({ [CrosshairSettings.key]: state })
    const profile = CrosshairSettings.resolve(saved, context).options.hovered
    assert(profile.colorMode === colorMode && profile.opacity === 0.5,
      `${colorMode} and its adjustable opacity survive saving a worksheet override`)
    assert(CrosshairSettings.options({ hovered: { colorMode, opacity: 0 } }).hovered.opacity === 0,
      `${colorMode} permits a fully disabled effect at zero opacity`)
  }
  assert(CrosshairSettings.options({ hovered: { colorMode: 'invalid' } }).hovered.colorMode === 'custom',
    'Unknown colour modes restore Overlay')
  assert(CrosshairSettings.options({ selected: { patternSpacing: 0 } }).selected.patternSpacing === 6 &&
    CrosshairSettings.options({ selected: { patternSpacing: 99 } }).selected.patternSpacing === 32 &&
    CrosshairSettings.options({ selected: { patternSpacing: 12.6 } }).selected.patternSpacing === 13 &&
    CrosshairSettings.options({ selected: { patternSpacing: 'invalid' } }).selected.patternSpacing === 12,
    'Pattern spacing uses whole pixels with bounded density and valid defaults')
  for (const style of CrosshairSettings.styles) {
    CrosshairSettings.update(state, 'tab', context, 'hovered', { style, patternSpacing: 21 })
    const saved = CrosshairSettings.fromStorage({ [CrosshairSettings.key]: state })
    const profile = CrosshairSettings.resolve(saved, context).options.hovered
    assert(profile.style === style && profile.patternSpacing === 21,
      `${style} appearance and spacing survive saving a worksheet override`)
  }
  for (const thickness of [1, 2, 5, 9, 10]) {
    CrosshairSettings.update(state, 'tab', context, 'hovered', { thickness })
    const saved = CrosshairSettings.fromStorage({ [CrosshairSettings.key]: state })
    assert(CrosshairSettings.resolve(saved, context).options.hovered.thickness === thickness,
      `${thickness}px thickness survives saving and loading a worksheet override`)
  }
  assert(CrosshairSettings.options({ selected: { thickness: -1 } }).selected.thickness === 1 &&
    CrosshairSettings.options({ selected: { thickness: 1.5 } }).selected.thickness === 2,
    'Line thickness uses integers with a one-pixel minimum')
  assert(normalized.global.selected.rowPosition === 'below' && normalized.global.selected.columnPosition === 'right',
    'Invalid axis positions restore the corresponding defaults')
  const many = Object.fromEntries(Array.from({ length: 300 }, (_, index) => [String(index), {
    enabled: true, lastAccess: index, options: state.global,
  }]))
  const bounded = CrosshairSettings.normalize({ books: many, tabs: many })
  assert(Object.keys(bounded.books).length === 250 && Object.keys(bounded.tabs).length === 250, 'Book and worksheet settings are bounded')
  assert(!Object.hasOwn(bounded.books, '0') && Object.hasOwn(bounded.books, '299'), 'Oldest settings are pruned first')
  const special = { bookKey: '__proto__', tabKey: 'constructor' }
  CrosshairSettings.override(state, 'book', special, true)
  assert(CrosshairSettings.resolve(state, special).scope === 'book', 'Document keys cannot modify settings prototypes')
  const reset = CrosshairSettings.defaults()
  assert(Object.keys(reset.books).length === 0 && Object.keys(reset.tabs).length === 0, 'Reset clears all overrides')
  assert(reset.global.selected.mode === 'row' && reset.global.selected.style === 'bordered' &&
    reset.global.selected.colorMode === 'balanced' && reset.global.selected.color === '#8080ff' && reset.global.selected.opacity === 0.3,
    'Reset restores selected rows with solid borders, Blend, #8080ff tint, and 30% opacity')
  assert(reset.global.hovered.mode === 'crosshair' && reset.global.hovered.style === 'patterned-lines' &&
    reset.global.hovered.rowPosition === 'below' && reset.global.hovered.columnPosition === 'left' &&
    reset.global.hovered.opacity === 0.7 && reset.global.hovered.thickness === 1 && reset.global.hovered.patternSpacing === 16,
    'Reset restores patterned Below/Left hover crosshairs at 70% opacity, one-pixel thickness, and 16px spacing')
}
