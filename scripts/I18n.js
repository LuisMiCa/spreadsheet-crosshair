// Shared by extension pages and the background. Catalogs remain standard
// WebExtension messages.json files; the saved preference overrides UI language.
class ExtensionI18n {
  static locales = {
    en: { name: 'English', flag: 'gb', code: 'EN' },
    pt_PT: { name: 'Português (Portugal)', flag: 'pt', code: 'PT' },
    pt_BR: { name: 'Português (Brasil)', flag: 'br', code: 'BR' },
    es: { name: 'Español', flag: 'es', code: 'ES' },
    fr: { name: 'Français', flag: 'fr', code: 'FR' },
    de: { name: 'Deutsch', flag: 'de', code: 'DE' },
    it: { name: 'Italiano', flag: 'it', code: 'IT' },
    ja: { name: '日本語', flag: 'jp', code: 'JA' },
    zh_CN: { name: '简体中文', flag: 'cn', code: '简' },
    zh_TW: { name: '繁體中文', flag: 'tw', code: '繁' },
    hi: { name: 'हिन्दी', flag: 'in', code: 'HI' },
  }
  static key = 'crosshairLanguage'
  static preference = 'auto'
  static locale = 'en'
  static catalogs = {}
  static listeners = new Set()
  static revision = 0
  static base = new URL('../', globalThis.document?.currentScript?.src ??
    (globalThis.browser ?? globalThis.chrome)?.runtime?.getURL('scripts/I18n.js') ?? location.href)
  static get api() { return globalThis.browser ?? globalThis.chrome }
  static supported(value) { return Object.hasOwn(this.locales, value) }
  static resolve(value = this.preference) {
    const language = value === 'auto' ? this.api?.i18n?.getUILanguage?.() ?? globalThis.navigator?.language ?? 'en' : value
    const [base, ...variants] = String(language).replaceAll('_', '-').toLowerCase().split('-')
    if (base === 'pt') return variants.includes('br') ? 'pt_BR' : 'pt_PT'
    if (base === 'zh') {
      if (variants.includes('hant')) return 'zh_TW'
      if (variants.includes('hans')) return 'zh_CN'
      return variants.some(region => ['tw', 'hk', 'mo'].includes(region)) ? 'zh_TW' : 'zh_CN'
    }
    return this.supported(base) ? base : 'en'
  }
  static resource(path) { return new URL(path, this.base).href }
  static t(key, substitutions = []) {
    const entry = this.catalogs[this.locale]?.[key] ?? this.catalogs.en?.[key]
    const values = Array.isArray(substitutions) ? substitutions : [substitutions]
    if (!entry) return this.api?.i18n?.getMessage?.(key, values) || key
    return entry.message.replace(/\$([1-9])/g, (_, index) => String(values[Number(index) - 1] ?? ''))
  }
  static error(error) {
    const message = error?.message ?? ''
    for (const catalog of Object.values(this.catalogs)) {
      for (const [key, entry] of Object.entries(catalog)) {
        if (entry.message === message) return this.t(key)
      }
    }
    return message
  }
  static onChange(listener) { this.listeners.add(listener); return () => this.listeners.delete(listener) }
  static notify() {
    if (globalThis.document) {
      document.documentElement.lang = this.locale.replace('_', '-')
      this.apply(document)
    }
    for (const listener of this.listeners) listener()
  }
  static apply(root) {
    const elements = [...(root.matches?.('[data-i18n]') ? [root] : []), ...root.querySelectorAll('[data-i18n]')]
    for (const element of elements) element.textContent = this.t(element.dataset.i18n)
    for (const attribute of ['title', 'aria-label', 'placeholder']) {
      for (const element of root.querySelectorAll(`[data-i18n-${attribute}]`)) {
        element.setAttribute(attribute, this.t(element.getAttribute(`data-i18n-${attribute}`)))
      }
    }
    for (const template of root.querySelectorAll('template')) this.apply(template.content)
  }
  static async initialize() {
    const api = this.api
    api?.storage?.onChanged?.addListener((changes, area) => {
      if (area !== 'local' || !changes[this.key]) return
      this.revision++
      const value = changes[this.key].newValue
      const preference = this.supported(value) ? value : 'auto'
      if (preference === this.preference && this.resolve(preference) === this.locale) return
      this.preference = preference
      this.locale = this.resolve()
      if (this.catalogs.en) this.notify()
    })
    const revision = this.revision
    const [catalogs, stored] = await Promise.all([
      Promise.all(Object.keys(this.locales).map(async locale => {
        const response = await fetch(this.resource(`_locales/${locale}/messages.json`))
        if (!response.ok) throw new Error(`Could not load ${locale} messages`)
        return [locale, await response.json()]
      })),
      api?.storage?.local?.get(this.key) ?? Promise.resolve({}),
    ])
    this.catalogs = Object.fromEntries(catalogs)
    if (revision === this.revision) this.preference = this.supported(stored[this.key]) ? stored[this.key] : 'auto'
    this.locale = this.resolve()
    this.notify()
  }
  static async select(value) {
    if (value !== 'auto' && !this.supported(value)) return
    if (!this.api?.storage?.local) throw new Error(this.t('language_save_error'))
    await this.api.storage.local.set({ [this.key]: value })
    if (this.preference === value && this.resolve(value) === this.locale) return
    this.preference = value
    this.locale = this.resolve()
    this.notify()
  }
  static mountSwitcher(mount) {
    const control = document.createElement('div')
    control.className = 'language-control'
    control.innerHTML = '<button type="button" class="language-toggle" aria-haspopup="dialog" aria-controls="language-menu" aria-expanded="false"><img width="24" height="16" alt="" /><span class="language-code" aria-hidden="true"></span></button><div id="language-menu" class="language-menu" role="dialog" hidden><div class="language-options"></div><a class="language-note" href="https://github.com/LuisMiCa/spreadsheet-crosshair/issues/new?template=translation.yml" target="_blank" rel="noopener" data-i18n="translation_note"></a><p class="language-error" role="alert" hidden></p></div>'
    const toggle = control.querySelector('.language-toggle')
    const menu = control.querySelector('.language-menu')
    const options = control.querySelector('.language-options')
    const error = control.querySelector('.language-error')
    const close = (focus = false) => {
      menu.hidden = true
      toggle.setAttribute('aria-expanded', 'false')
      if (focus) toggle.focus()
    }
    const update = () => {
      error.hidden = true
      const { name, flag, code } = this.locales[this.locale]
      toggle.title = this.t('language_choose')
      menu.setAttribute('aria-label', this.t('language_choose'))
      toggle.setAttribute('aria-label', this.t('language_current', [name]))
      toggle.querySelector('img').src = this.resource(`images/flags/${flag}.svg`)
      toggle.querySelector('.language-code').textContent = code
      menu.querySelector('.language-note').textContent = this.t('translation_note')
      for (const button of options.querySelectorAll('button')) {
        button.setAttribute('aria-pressed', String(button.dataset.language === this.preference))
        if (button.dataset.language === 'auto') button.querySelector('span').textContent = this.t('language_browser')
      }
    }
    for (const [value, { name: label, flag }] of [...Object.entries(this.locales), ['auto', { name: '' }]]) {
      const button = document.createElement('button')
      button.type = 'button'
      button.dataset.language = value
      if (flag) {
        const icon = document.createElement('img')
        icon.width = 24; icon.height = 16; icon.alt = ''
        icon.src = this.resource(`images/flags/${flag}.svg`)
        button.appendChild(icon)
      }
      const text = document.createElement('span')
      text.textContent = label
      if (value !== 'auto') text.lang = value.replace('_', '-')
      button.appendChild(text)
      button.addEventListener('click', async () => {
        try { await this.select(value); error.hidden = true; close(true) }
        catch { error.textContent = this.t('language_save_error'); error.hidden = false }
      })
      options.appendChild(button)
    }
    toggle.addEventListener('click', () => {
      menu.hidden = !menu.hidden
      toggle.setAttribute('aria-expanded', String(!menu.hidden))
      if (!menu.hidden) options.querySelector('[aria-pressed="true"]')?.focus()
    })
    document.addEventListener('pointerdown', event => { if (!control.contains(event.target)) close() })
    control.addEventListener('keydown', event => {
      if (event.key === 'Escape' && !menu.hidden) {
        event.preventDefault(); event.stopPropagation(); close(true)
      } else if (['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key) && !menu.hidden) {
        event.preventDefault()
        const buttons = [...options.querySelectorAll('button')]
        const index = buttons.indexOf(document.activeElement)
        const next = event.key === 'Home' ? 0 : event.key === 'End' ? buttons.length - 1
          : (index + (event.key === 'ArrowDown' ? 1 : -1) + buttons.length) % buttons.length
        buttons[next].focus()
      }
    })
    window.addEventListener('blur', () => close())
    this.onChange(update)
    mount.appendChild(control)
    update()
    return { close, element: control }
  }
}
ExtensionI18n.ready = ExtensionI18n.initialize()
