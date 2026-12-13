// Read browser-owned key assignments through the background, including in
// Firefox's embedded settings frame where the commands API is unavailable.
class ShortcutSettings {
  static actions = [
    ['_execute_action', 'showHideSettingsDescription', ''],
    ['showHideGuides', 'showHideGuidesDescription', 'shortcut_show_hide_hint'],
    ['showHideSelected', 'showHideSelectedDescription', 'shortcut_toggle_hint'],
    ['cycleSelected', 'cycleSelectedDescription', 'shortcut_cycle_hint'],
    ['showHideHovered', 'showHideHoveredDescription', 'shortcut_toggle_hint'],
    ['cycleHovered', 'cycleHoveredDescription', 'shortcut_cycle_hint'],
  ]

  constructor(mount) {
    this.mount = mount
    this.extension = globalThis.browser ?? chrome
    this.commands = new Map()
    this.fields = new Map()
    this.request = 0
    mount.innerHTML = `
      <summary data-i18n="keyboard_shortcuts">Keyboard shortcuts</summary>
      <div class="shortcut-content">
        <p class="shortcut-hint" data-i18n="shortcut_scope_hint">Key assignments apply throughout this browser. Guide actions use the active spreadsheet settings. Cycling or showing a guide also restores overall visibility.</p>
        <dl class="shortcut-list" data-shortcut-primary></dl>
        <button class="panel-button" type="button" data-shortcut-manage data-i18n="shortcuts_manage">Manage shortcuts</button>
        <p class="shortcut-status" role="status" aria-live="polite"></p>
        <p class="shortcut-error" role="alert" hidden></p>
      </div>`
    const list = mount.querySelector('[data-shortcut-primary]')
    for (const [name, label, hint] of ShortcutSettings.actions) {
      const row = document.createElement('div')
      row.className = 'shortcut-row'
      const title = document.createElement('dt')
      title.dataset.i18n = label
      const value = document.createElement('dd')
      const keys = document.createElement('kbd')
      keys.dataset.shortcut = name
      value.append(keys)
      row.append(title, value)
      if (hint) {
        const description = document.createElement('dd')
        description.className = 'shortcut-hint'
        description.dataset.i18n = hint
        row.append(description)
      }
      list.append(row)
      this.fields.set(name, keys)
    }
    this.status = mount.querySelector('.shortcut-status')
    this.error = mount.querySelector('.shortcut-error')
    this.manage = mount.querySelector('[data-shortcut-manage]')
    this.manage.addEventListener('click', () => { void this.openSettings() })
    mount.addEventListener('toggle', event => { if (event.target === mount && mount.open) void this.refresh() })
    window.addEventListener('focus', () => { if (mount.open) void this.refresh() })
    ExtensionI18n.onChange(() => this.render())
    this.render()
  }

  render() {
    ExtensionI18n.apply(this.mount)
    for (const [name, field] of this.fields) field.textContent = this.commands.get(name) || ExtensionI18n.t('shortcut_unassigned')
    this.status.textContent = this.loading ? ExtensionI18n.t('shortcuts_loading') : ''
    this.error.textContent = ExtensionI18n.error(this.lastError)
    this.error.hidden = !this.lastError
  }

  async send(type) {
    const response = await this.extension.runtime.sendMessage({ type })
    if (!response?.ok) throw new Error(response?.error ?? ExtensionI18n.t('shortcuts_error'))
    return response
  }

  async refresh() {
    const request = ++this.request
    this.loading = true
    this.lastError = null
    this.render()
    try {
      const response = await this.send('shortcuts:get')
      if (!Array.isArray(response.commands)) throw new Error(ExtensionI18n.t('shortcuts_error'))
      if (request === this.request) this.commands = new Map(response.commands.map(command => [command.name, command.shortcut]))
    } catch (error) { if (request === this.request) this.lastError = error }
    finally {
      if (request === this.request) { this.loading = false; this.render() }
    }
  }

  async openSettings() {
    this.manage.disabled = true
    this.lastError = null
    this.render()
    try { await this.send('shortcuts:open') }
    catch (error) { this.lastError = error }
    finally { this.manage.disabled = false; this.render() }
  }
}
