function runSettingsTests() {
  const context = { bookKey: 'book-a', tabKey: 'sheet-1' }
  const second = { bookKey: 'book-a', tabKey: 'sheet-2' }
  const other = { bookKey: 'book-b', tabKey: 'sheet-1' }
  const state = CrosshairSettings.defaults()
  assert(state.global.selected.simplifySelections === true && !Object.hasOwn(state.global.hovered, 'simplifySelections'),
    'Only Selected offers multiple-selection simplification, enabled by default')
  const selectionSettings = structuredClone(state)
  delete selectionSettings.global.selected.simplifySelections
  selectionSettings.global.selected.opacity = 0.65
  const selectionUpgrade = CrosshairSettings.fromStorage({ [CrosshairSettings.key]: selectionSettings })
  assert(selectionUpgrade.global.selected.simplifySelections && selectionUpgrade.global.selected.opacity === 0.65,
    'Older settings gain simplification without resetting saved appearances')
  assert(state.global.selected.hideWhileDragging === true && !Object.hasOwn(state.global.hovered, 'hideWhileDragging'),
    'Drag suppression is enabled by default for Selected and is not configurable for Hovered')
  const older = structuredClone(state)
  older.global.selected.color = '#ec0e2f'
  delete older.global.selected.hideWhileDragging
  const dragUpgrade = CrosshairSettings.fromStorage({ [CrosshairSettings.key]: older })
  assert(dragUpgrade.global.selected.hideWhileDragging === true && dragUpgrade.global.selected.color === '#ec0e2f',
    'Existing settings gain the enabled drag default without losing saved preferences')
  const dragScopes = CrosshairSettings.defaults()
  CrosshairSettings.update(dragScopes, 'global', null, 'selected', { hideWhileDragging: false })
  CrosshairSettings.update(dragScopes, 'global', null, 'selected', { simplifySelections: false })
  CrosshairSettings.activate(dragScopes, 'book', context)
  assert(!CrosshairSettings.resolve(dragScopes, context).options.selected.hideWhileDragging,
    'Workbook settings inherit the parent drag preference')
  assert(!CrosshairSettings.resolve(dragScopes, context).options.selected.simplifySelections,
    'Workbook settings inherit the parent multiple-selection preference')
  CrosshairSettings.activate(dragScopes, 'tab', context)
  CrosshairSettings.update(dragScopes, 'tab', context, 'selected', { hideWhileDragging: true })
  CrosshairSettings.update(dragScopes, 'tab', context, 'selected', { simplifySelections: true })
  assert(CrosshairSettings.resolve(dragScopes, context).options.selected.simplifySelections &&
    !CrosshairSettings.resolve(dragScopes, second).options.selected.simplifySelections,
    'Worksheet simplification can differ from its workbook')
  assert(CrosshairSettings.resolve(dragScopes, context).options.selected.hideWhileDragging &&
    !CrosshairSettings.resolve(dragScopes, second).options.selected.hideWhileDragging,
    'The worksheet drag preference is independent of its parent')
  CrosshairSettings.update(dragScopes, 'global', null, 'hovered', { hideWhileDragging: false })
  assert(!Object.hasOwn(dragScopes.global.hovered, 'hideWhileDragging'), 'Saved data cannot add a Hovered drag toggle')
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
  assert(CrosshairSettings.resolve(state, context).options.selected.color === '#ec0e2f', 'Re-enabling Book restores its saved custom settings')
  CrosshairSettings.update(state, 'book', context, 'hovered', {
    rowPosition: 'above', columnPosition: 'right', thickness: 6, opacity: 0.45, contrastOutline: true, colorMode: 'balanced',
    style: 'patterned-lines', patternSpacing: 18,
  })
  CrosshairSettings.override(state, 'tab', context, true)
  assert(CrosshairSettings.resolve(state, context).options.hovered.thickness === 4 &&
    CrosshairSettings.resolve(state, context).options.selected.mode === 'none',
    'Re-enabling a worksheet restores both saved guide profiles')
  const fresh = { ...context, tabKey: 'fresh-sheet' }
  CrosshairSettings.activate(state, 'tab', fresh)
  assert(CrosshairSettings.resolve(state, fresh).options.hovered.rowPosition === 'above' &&
    CrosshairSettings.resolve(state, fresh).options.hovered.columnPosition === 'right',
    'First activation copies independent row and column edges from the parent')
  assert(CrosshairSettings.resolve(state, fresh).options.hovered.contrastOutline === true,
    'Worksheet presets copy the parent contrast outline option')
  assert(CrosshairSettings.resolve(state, fresh).options.hovered.colorMode === 'balanced',
    'Worksheet presets copy the parent blend mode')
  assert(CrosshairSettings.resolve(state, fresh).options.hovered.style === 'patterned-lines' &&
    CrosshairSettings.resolve(state, fresh).options.hovered.patternSpacing === 18,
    'Worksheet presets copy the parent pattern and spacing')
  CrosshairSettings.update(state, 'tab', fresh, 'hovered', { opacity: 0.9 })
  assert(CrosshairSettings.record(state, 'book', context).options.hovered.opacity === 0.45 && state.global.hovered.opacity === 0.7,
    'Editing copied worksheet settings does not mutate either parent')
  CrosshairSettings.override(state, 'tab', context, false)
  CrosshairSettings.update(state, 'book', context, 'hovered', { opacity: 0.55, thickness: 7 })
  CrosshairSettings.override(state, 'tab', context, true)
  assert(CrosshairSettings.resolve(state, context).options.hovered.opacity === 0.7 &&
    CrosshairSettings.resolve(state, context).options.hovered.thickness === 4,
    'Reactivation keeps worksheet settings after the parent has changed')
  CrosshairSettings.override(state, 'book', context, false)
  CrosshairSettings.override(state, 'tab', context, false)
  CrosshairSettings.update(state, 'global', null, 'hovered', { opacity: 0.6 })
  const globalChild = { ...context, tabKey: 'global-child' }
  CrosshairSettings.activate(state, 'tab', globalChild)
  assert(CrosshairSettings.resolve(state, globalChild).options.hovered.opacity === 0.6,
    'A new worksheet copies Global when its Book override is disabled')
  CrosshairSettings.activate(state, 'tab', context)
  CrosshairSettings.update(state, 'tab', context, 'selected', { color: '#ff0000' })
  CrosshairSettings.override(state, 'book', context, true)
  assert(CrosshairSettings.record(state, 'book', context).options.selected.color === '#ec0e2f',
    'An existing book keeps its saved settings while a worksheet override is active')
  CrosshairSettings.update(state, 'book', context, 'selected', { color: '#ec930e' })
  CrosshairSettings.override(state, 'book', context, true)
  assert(CrosshairSettings.record(state, 'book', context).options.selected.color === '#ec930e',
    'Repeated enable messages do not reset an already active custom scope')

  const bookPreset = JSON.stringify(CrosshairSettings.record(state, 'book', context).options)
  const tabPreset = JSON.stringify(CrosshairSettings.record(state, 'tab', context).options)
  CrosshairSettings.activate(state, 'book', context)
  assert(CrosshairSettings.resolve(state, context).scope === 'book' &&
    JSON.stringify(CrosshairSettings.record(state, 'tab', context).options) === tabPreset,
    'Choosing Workbook disables the current worksheet override without losing its preset')
  assert(CrosshairSettings.resolve(state, fresh).scope === 'tab', 'Choosing a scope leaves other worksheet overrides active')
  CrosshairSettings.activate(state, 'global', context)
  assert(CrosshairSettings.resolve(state, context).scope === 'global' &&
    CrosshairSettings.resolve(state, second).scope === 'global' &&
    CrosshairSettings.resolve(state, fresh).scope === 'tab',
    'Choosing Global restores workbook inheritance while independent worksheet overrides remain in use')
  assert(JSON.stringify(CrosshairSettings.editor(state, 'book', context)) === bookPreset &&
    JSON.stringify(CrosshairSettings.editor(state, 'tab', context)) === tabPreset,
    'Viewing inactive scopes shows their saved settings')
  CrosshairSettings.activate(state, 'tab', context)
  assert(CrosshairSettings.resolve(state, context).scope === 'tab' &&
    JSON.stringify(CrosshairSettings.resolve(state, context).options) === tabPreset &&
    CrosshairSettings.resolve(state, second).scope === 'global',
    'Choosing Worksheet restores its preset without enabling the workbook override')
  CrosshairSettings.activate(state, 'book', context)
  assert(JSON.stringify(CrosshairSettings.resolve(state, context).options) === bookPreset,
    'Choosing Workbook again restores its saved preset')
  for (const [invalidScope, invalidContext] of [['unknown', context], ['book', null], ['tab', { bookKey: 'book-a' }]]) {
    const before = JSON.stringify(state)
    let rejected = false
    try { CrosshairSettings.activate(state, invalidScope, invalidContext) } catch { rejected = true }
    assert(rejected && JSON.stringify(state) === before, 'Invalid scope activation cannot partially change settings')
  }
  CrosshairSettings.activate(state, 'tab', context)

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
    JSON.stringify(CrosshairSettings.defaults()), 'Incompatible earlier settings formats reset to defaults')

  const normalized = CrosshairSettings.normalize({ global: { selected: {
    mode: 'invalid', style: 'invalid', rowPosition: 'left', columnPosition: 'above',
    color: '#xyz', opacity: -8, thickness: 99,
  } } })
  assert(normalized.global.selected.mode === 'row' && normalized.global.selected.style === 'highlight', 'Invalid guide enums restore defaults')
  assert(normalized.global.selected.color === '#8080ff', 'Invalid colours restore a valid colour')
  assert(normalized.global.selected.opacity === 0 && normalized.global.selected.thickness === 10, 'Opacity and thickness are clamped')
  const clampedStrength = CrosshairSettings.options({ selected: { areaStrength: -0.5 }, hovered: { areaStrength: 1.5 } })
  assert(normalized.global.selected.areaStrength === 1 && normalized.global.hovered.areaStrength === 1 &&
    clampedStrength.selected.areaStrength === 0 && clampedStrength.hovered.areaStrength === 1,
    'Area strength is clamped and defaults to full strength for both guides')
  const savedStrength = CrosshairSettings.options({ selected: { areaStrength: 1 }, hovered: { areaStrength: 0 } })
  assert(savedStrength.selected.areaStrength === 1 && savedStrength.hovered.areaStrength === 0,
    'Explicit area strengths are preserved when settings are loaded')
  assert(CrosshairSettings.options({ selected: { selectionStrength: 0.25 } }).selected.areaStrength === 0.25,
    'A saved Selected strength from the first slider implementation is retained')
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
  for (const scope of ['global', 'book', 'tab']) {
    let shortcuts = CrosshairSettings.normalize(CrosshairSettings.defaults())
    if (scope !== 'global') CrosshairSettings.override(shortcuts, scope, context, true)
    const options = () => CrosshairSettings.resolve(shortcuts, context).options
    for (const guide of ['selected', 'hovered']) {
      const otherGuide = guide === 'selected' ? 'hovered' : 'selected'
      CrosshairSettings.update(shortcuts, scope, context, guide, { mode: 'row', color: '#123456', thickness: 4, opacity: 0.6 })
      const otherBefore = JSON.stringify(options()[otherGuide])
      const appearance = ({ mode, lastMode, ...rest }) => JSON.stringify(rest)
      const appearanceBefore = appearance(options()[guide])
      for (const next of ['column', 'crosshair', 'none', 'row']) {
        CrosshairSettings.shortcut(shortcuts, context, guide === 'selected' ? 'cycleSelected' : 'cycleHovered')
        assert(options()[guide].mode === next && appearance(options()[guide]) === appearanceBefore,
          `${scope} ${guide} cycles to ${next} without changing its appearance`)
        assert(JSON.stringify(options()[otherGuide]) === otherBefore,
          `${scope} ${guide} cycle leaves the other guide unchanged`)
      }
      const toggle = guide === 'selected' ? 'showHideSelected' : 'showHideHovered'
      for (const mode of ['row', 'column', 'crosshair']) {
        CrosshairSettings.update(shortcuts, scope, context, guide, { mode })
        const before = JSON.stringify(options()[guide])
        CrosshairSettings.shortcut(shortcuts, context, toggle)
        assert(options()[guide].mode === 'none' && options()[guide].lastMode === mode,
          `${scope} ${guide} hide remembers ${mode}`)
        shortcuts = CrosshairSettings.fromStorage({ [CrosshairSettings.key]: shortcuts })
        CrosshairSettings.shortcut(shortcuts, context, toggle)
        assert(JSON.stringify(options()[guide]) === before && JSON.stringify(options()[otherGuide]) === otherBefore,
          `${scope} ${guide} show restores ${mode} and its appearance without changing the other guide`)
      }
      CrosshairSettings.visibility(shortcuts, scope, context, true)
      CrosshairSettings.shortcut(shortcuts, context, toggle)
      assert(!options().guidesHidden && options()[guide].mode === 'crosshair',
        `${scope} ${guide} show makes the guide visible when all guides were hidden`)
    }
    for (const selected of CrosshairSettings.modes) {
      for (const hovered of CrosshairSettings.modes) {
        CrosshairSettings.update(shortcuts, scope, context, 'selected', { mode: selected })
        CrosshairSettings.update(shortcuts, scope, context, 'hovered', { mode: hovered })
        const before = JSON.stringify(options())
        CrosshairSettings.shortcut(shortcuts, context, 'showHideGuides')
        shortcuts = CrosshairSettings.fromStorage({ [CrosshairSettings.key]: shortcuts })
        assert(options().guidesHidden && options().selected.mode === selected && options().hovered.mode === hovered,
          `${scope} hide preserves ${selected}/${hovered}, including after reloading`)
        CrosshairSettings.shortcut(shortcuts, context, 'showHideGuides')
        assert(JSON.stringify(options()) === before, `${scope} show restores the exact guide combination`)
      }
    }
    CrosshairSettings.update(shortcuts, scope, context, 'selected', { mode: 'none' })
    CrosshairSettings.visibility(shortcuts, scope, context, true)
    CrosshairSettings.shortcut(shortcuts, context, 'cycleSelected')
    assert(!options().guidesHidden && options().selected.mode === 'row',
      `${scope} cycling shows the resulting guide immediately`)
    if (scope !== 'global') assert(JSON.stringify(CrosshairSettings.options(shortcuts.global)) === JSON.stringify(CrosshairSettings.options(reset.global)),
      `${scope} shortcuts do not change Global defaults`)
  }
  assert(CrosshairSettings.options({}).guidesHidden === false &&
    CrosshairSettings.options({ guidesHidden: 'true' }).guidesHidden === false,
    'Existing settings remain visible and invalid hidden values are rejected')
  assert(Object.keys(reset.books).length === 0 && Object.keys(reset.tabs).length === 0, 'Reset clears all overrides')
  assert(reset.global.selected.mode === 'row' && reset.global.selected.style === 'highlight' &&
    reset.global.selected.colorMode === 'balanced' && reset.global.selected.color === '#8080ff' && reset.global.selected.opacity === 0.3,
    'Reset restores selected row highlights without borders, Blend, #8080ff tint, and 30% opacity')
  assert(reset.global.hovered.mode === 'crosshair' && reset.global.hovered.style === 'patterned-lines' &&
    reset.global.hovered.rowPosition === 'below' && reset.global.hovered.columnPosition === 'left' &&
    reset.global.hovered.opacity === 0.7 && reset.global.hovered.thickness === 1 && reset.global.hovered.patternSpacing === 16,
    'Reset restores patterned Below/Left hover crosshairs at 70% opacity, one-pixel thickness, and 16px spacing')
}
