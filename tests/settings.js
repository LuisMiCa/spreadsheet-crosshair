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
  CrosshairSettings.update(state, 'tab', context, 'hovered', { mode: 'crosshair', style: 'box', thickness: 4 })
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
  CrosshairSettings.override(state, 'tab', context, true)
  assert(CrosshairSettings.resolve(state, context).options.hovered.thickness === 4, 'Re-enabling a worksheet restores its saved guide style')

  const migrated = CrosshairSettings.fromStorage({
    color: '#ec0e2f', opacity: '0.2', row: true, column: true, hover: true, auto: true,
    sheetSettingsMap: { 'book-a': { color: '#5c0eec', row: false, column: true, hover: false, lastAccess: 123 } },
  })
  assert(migrated.global.selected.color === '#ec0e2f' && migrated.global.selected.opacity === 0.2, 'Migration retains global colour and opacity')
  assert(migrated.global.selected.mode === 'crosshair' && migrated.global.hovered.mode === 'crosshair', 'Migration retains both enabled guide directions')
  assert(migrated.global.hovered.opacity === 0.5, 'Migration retains visible hover opacity')
  assert(CrosshairSettings.resolve(migrated, context).options.selected.mode === 'column', 'Migration retains Auto book overrides')
  assert(CrosshairSettings.resolve(migrated, context).options.hovered.mode === 'none', 'Migration retains per-book disabled hover')
  const disabled = CrosshairSettings.fromStorage({ auto: false, sheetSettingsMap: { 'book-a': { row: false } } })
  assert(!disabled.books['book-a'].enabled, 'Saved books remain disabled when the old Auto option was off')
  assert(disabled.books['book-a'].options.selected.mode === 'none', 'Disabled legacy book settings remain available')

  const normalized = CrosshairSettings.normalize({ global: { selected: {
    mode: 'invalid', style: 'invalid', color: '#xyz', opacity: -8, thickness: 99,
  } } })
  assert(normalized.global.selected.mode === 'row' && normalized.global.selected.style === 'highlight', 'Invalid guide enums restore defaults')
  assert(normalized.global.selected.color === '#0e65eb', 'Invalid colours restore a valid colour')
  assert(normalized.global.selected.opacity === 0 && normalized.global.selected.thickness === 12, 'Opacity and thickness are clamped')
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
  assert(reset.global.selected.mode === 'row' && reset.global.hovered.mode === 'none', 'Reset restores independent guide defaults')
}
