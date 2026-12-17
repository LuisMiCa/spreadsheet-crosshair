// The toolbar popup and floating settings panel use the same local library.
class WorkbookList {
  static nextId = 0
  static services = WorkbookServices

  constructor(mount, { tabId, onOpen = () => {} } = {}) {
    this.extension = globalThis.browser ?? chrome
    this.tabId = tabId
    this.onOpen = onOpen
    this.active = false
    this.request = 0
    this.busy = false
    this.signature = ''
    this.view = 'recent'
    const id = `workbook-library-${++WorkbookList.nextId}`
    mount.classList.add('workbook-library')
    mount.innerHTML = `
      <nav class="workbook-tabs" role="tablist" aria-label="Spreadsheets" data-i18n-aria-label="workbook_views">
        <button id="${id}-tab-recent" type="button" role="tab" data-workbook-view="recent" aria-controls="${id}-panel-recent" aria-selected="true" data-i18n="workbook_tab_recent">Recent</button>
        <button id="${id}-tab-open" type="button" role="tab" data-workbook-view="open" aria-controls="${id}-panel-open" aria-selected="false" tabindex="-1" data-i18n="workbook_tab_open">Open</button>
        <button id="${id}-tab-services" type="button" role="tab" data-workbook-view="services" aria-controls="${id}-panel-services" aria-selected="false" tabindex="-1" data-i18n="workbook_tab_services">Services</button>
      </nav>
      <div class="workbook-panels">
        <section id="${id}-panel-recent" class="workbook-view" data-workbook-panel="recent" role="tabpanel" aria-labelledby="${id}-tab-recent" tabindex="0">
          <div class="workbook-history">
            <div class="workbook-actions workbook-history-controls">
              <label class="workbook-remember"><input type="checkbox" checked /><span data-i18n="remember_recents">Remember recent spreadsheets</span></label>
              <button class="workbook-clear" type="button" disabled data-i18n="clear">Clear</button>
            </div>
            <p class="workbook-hint" data-i18n="recents_hint">Recently used with Crosshair and saved only in this browser. Turning this off clears the list.</p>
            <ul class="workbook-recent workbook-items" aria-label="Recent spreadsheets" data-i18n-aria-label="recent_spreadsheets"></ul>
            <p class="workbook-recent-empty workbook-empty" hidden data-i18n="recents_empty">Spreadsheets you use will appear here after you close them.</p>
          </div>
          <p class="workbook-private workbook-empty" hidden data-i18n="private_recents">Private browsing: only open spreadsheets are shown. Nothing is added to Recents.</p>
        </section>
        <section id="${id}-panel-open" class="workbook-view" data-workbook-panel="open" role="tabpanel" aria-labelledby="${id}-tab-open" tabindex="0" hidden>
          <div class="workbook-actions"><button class="workbook-refresh" type="button" data-i18n="refresh">Refresh</button></div>
          <p class="workbook-hint" data-i18n="open_hint">Switch to a spreadsheet already open in this browser.</p>
          <ul class="workbook-open workbook-items" aria-label="Open spreadsheets" data-i18n-aria-label="open_spreadsheets"></ul>
          <p class="workbook-open-empty workbook-empty" hidden data-i18n="open_empty">No spreadsheets open in this browser.</p>
        </section>
        <section id="${id}-panel-services" class="workbook-view" data-workbook-panel="services" role="tabpanel" aria-labelledby="${id}-tab-services" tabindex="0" hidden>
          <p class="workbook-hint" data-i18n="services_hint">Open a supported service to create or find a spreadsheet.</p>
          <nav class="services" aria-label="Open a spreadsheet service" data-i18n-aria-label="services_title">
            ${WorkbookList.services.map(service => `
              <a href="${service.url}" target="_blank" rel="noopener noreferrer">
                <span class="service-icon ${service.provider}" aria-hidden="true"><img src="../images/services/${service.image}" width="24" height="24" alt="" /></span>
                <span><strong data-i18n="${service.name}"></strong><small${service.description ? ` data-i18n="${service.description}"` : ''}>${service.description ? '' : 'Microsoft Excel Online'}</small></span><span class="arrow" aria-hidden="true">↗</span>
              </a>`).join('')}
          </nav>
        </section>
      </div>
      <p class="workbook-error" role="alert" hidden></p>
      <p class="workbook-status" role="status" aria-live="polite"></p>`
    this.mount = mount
    this.tabs = [...mount.querySelectorAll('[data-workbook-view]')]
    this.panels = [...mount.querySelectorAll('[data-workbook-panel]')]
    for (const [index, link] of [...mount.querySelectorAll('.services a')].entries()) {
      const open = event => {
        if (event.button !== 0 && event.button !== 1) return
        // Plain extension-page links can open in a regular window even when
        // the controls belong to a private tab. Always use its window instead.
        event.preventDefault()
        void this.openService(WorkbookList.services[index].provider,
          event.button !== 1 && !event.ctrlKey && !event.metaKey)
      }
      link.addEventListener('click', open)
      link.addEventListener('auxclick', open)
    }
    for (const [index, tab] of this.tabs.entries()) {
      tab.addEventListener('click', () => this.selectView(tab.dataset.workbookView))
      tab.addEventListener('keydown', event => {
        if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return
        event.preventDefault()
        const next = event.key === 'Home' ? 0 : event.key === 'End' ? this.tabs.length - 1
          : (index + (event.key === 'ArrowRight' ? 1 : -1) + this.tabs.length) % this.tabs.length
        this.selectView(this.tabs[next].dataset.workbookView, true)
      })
    }
    ExtensionI18n.apply(mount)
    ExtensionI18n.onChange(() => {
      ExtensionI18n.apply(mount)
      this.signature = ''
      if (this.lastState) this.render(this.lastState)
      if (this.statusMessage) this.status.textContent = ExtensionI18n.t(this.statusMessage)
      this.showError(this.lastError)
    })
    this.error = mount.querySelector('.workbook-error')
    this.status = mount.querySelector('.workbook-status')
    this.remember = mount.querySelector('.workbook-remember input')
    mount.querySelector('.workbook-refresh').addEventListener('click', () => { this.showError(null); void this.refresh() })
    mount.querySelector('.workbook-clear').addEventListener('click', () => { void this.change('clear') })
    this.remember.addEventListener('change', () => { void this.change('remember', { enabled: this.remember.checked }) })
    this.extension.storage.onChanged.addListener((changes, area) => {
      if (area === 'local' && changes.crosshairWorkbooks) this.scheduleRefresh()
    })
    for (const event of ['onActivated', 'onUpdated', 'onRemoved', 'onCreated']) {
      // Firefox's embedded extension pages do not expose the tabs API. Their
      // list still refreshes through storage, focus, visibility, and the host.
      this.extension.tabs?.[event]?.addListener(() => this.scheduleRefresh())
    }
    window.addEventListener('focus', () => this.scheduleRefresh())
    document.addEventListener('visibilitychange', () => { if (!document.hidden) this.scheduleRefresh() })
  }

  async send(action, detail = {}) {
    const response = await this.extension.runtime.sendMessage({ type: `workbooks:${action}`, tabId: this.tabId, ...detail })
    if (!response?.ok) throw new Error(response?.error ?? ExtensionI18n.t('workbooks_load_error'))
    return response
  }

  selectView(view, focus = false) {
    const selected = this.tabs.find(tab => tab.dataset.workbookView === view)
    if (!selected) return
    const moveFocus = focus || this.panels.some(panel =>
      panel.dataset.workbookPanel !== view && panel.contains(document.activeElement))
    this.view = view
    for (const tab of this.tabs) {
      const active = tab === selected
      tab.setAttribute('aria-selected', String(active))
      tab.tabIndex = active ? 0 : -1
    }
    for (const panel of this.panels) panel.hidden = panel.dataset.workbookPanel !== view
    if (moveFocus) selected.focus({ preventScroll: true })
  }

  show(active = true) {
    this.active = active
    if (active) void this.refresh()
    else { this.request++; clearTimeout(this.timer) }
  }

  scheduleRefresh() {
    if (!this.active) return
    clearTimeout(this.timer)
    this.timer = setTimeout(() => { void this.refresh() }, 100)
  }

  async refresh() {
    if (!this.active) return
    const request = ++this.request
    try {
      const state = await this.send('list')
      if (request !== this.request || !this.active) return
      this.render(state)
    } catch (error) { if (request === this.request && this.active) this.showError(error) }
  }

  showError(error) {
    this.lastError = error
    this.error.textContent = ExtensionI18n.error(error)
    this.error.hidden = !error
  }

  render(state) {
    this.lastState = state
    const signature = JSON.stringify(state)
    if (signature === this.signature) return
    this.signature = signature
    const focused = this.mount.contains(document.activeElement) ? document.activeElement : null
    const focusKey = focused?.dataset.key
    const focusAction = focused?.dataset.action
    const openKeys = new Set(state.open.map(item => item.key))
    const recent = state.recent.filter(item => !openKeys.has(item.key))
    this.mount.querySelector('.workbook-open').replaceChildren(...state.open.map(item => this.row(item, true)))
    this.mount.querySelector('.workbook-recent').replaceChildren(...recent.map(item => this.row(item, false)))
    this.mount.querySelector('.workbook-open-empty').hidden = state.open.length > 0
    this.mount.querySelector('.workbook-recent-empty').hidden = recent.length > 0
    this.mount.querySelector('.workbook-recent-empty').textContent = !state.remember
      ? ExtensionI18n.t('recents_off') : state.recent.length
        ? ExtensionI18n.t('recents_all_open')
        : ExtensionI18n.t('recents_empty')
    this.mount.querySelector('.workbook-history').hidden = state.privateWindow
    this.mount.querySelector('.workbook-private').hidden = !state.privateWindow
    this.mount.querySelector('.workbook-clear').disabled = this.busy || state.recent.length === 0
    this.remember.checked = state.remember
    this.remember.disabled = this.busy
    if (focusKey) {
      const replacement = [...this.mount.querySelectorAll('[data-key]')]
        .find(button => button.dataset.key === focusKey && button.dataset.action === focusAction)
      const target = replacement ?? this.tabs.find(tab => tab.dataset.workbookView === this.view)
      target.focus({ preventScroll: true })
    }
  }

  row(item, open) {
    const row = document.createElement('li')
    row.className = 'workbook-row'
    const button = document.createElement('button')
    button.type = 'button'
    button.className = 'workbook-open-button'
    button.dataset.key = item.key
    button.dataset.action = 'open'
    button.disabled = this.busy
    button.title = ExtensionI18n.t(open ? 'switch_workbook' : 'open_workbook', [item.name])
    const icon = document.createElement('span')
    const provider = ['sheets', 'excel', 'onlyoffice', 'cryptpad', 'zoho', 'wps'].includes(item.provider) ? item.provider : 'excel'
    icon.className = `workbook-icon workbook-${provider}`
    icon.setAttribute('aria-hidden', 'true')
    const serviceImage = document.createElement('img')
    const asset = WorkbookList.services.find(service => service.provider === provider).image
    serviceImage.src = `../images/services/${asset}`
    serviceImage.alt = ''
    serviceImage.width = serviceImage.height = 24
    icon.append(serviceImage)
    const text = document.createElement('span')
    text.className = 'workbook-label'
    const name = document.createElement('strong')
    name.textContent = item.name
    const detail = document.createElement('small')
    detail.textContent = [{ sheets: 'Google Sheets', excel: 'Excel', onlyoffice: 'ONLYOFFICE', cryptpad: 'CryptPad', zoho: 'Zoho Sheet', wps: 'WPS Sheets' }[provider],
      open ? item.current ? ExtensionI18n.t('workbook_current') : ExtensionI18n.t('workbook_open') : ExtensionI18n.t('workbook_recent'), item.tabCount > 1 ? ExtensionI18n.t('workbook_tabs', [item.tabCount]) : ''].filter(Boolean).join(' · ')
    text.append(name, detail)
    button.append(icon, text)
    button.addEventListener('click', () => { void this.open(item.key) })
    row.append(button)
    if (!open) {
      const remove = document.createElement('button')
      remove.type = 'button'
      remove.className = 'workbook-remove'
      remove.dataset.key = item.key
      remove.dataset.action = 'remove'
      remove.title = remove.ariaLabel = ExtensionI18n.t('remove_workbook', [item.name])
      remove.disabled = this.busy
      remove.innerHTML = '<svg width="14" height="14" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true"><path d="M5 5L15 15M15 5L5 15"/></svg>'
      remove.addEventListener('click', () => { void this.change('remove', { key: item.key }) })
      row.append(remove)
    }
    return row
  }

  setBusy(busy) {
    this.busy = busy
    for (const button of this.mount.querySelectorAll('button:not([role="tab"]), input')) button.disabled = busy
    for (const link of this.mount.querySelectorAll('.services a')) link.setAttribute('aria-disabled', String(busy))
    // Re-render the next response even when its data is unchanged.
    this.signature = ''
  }

  async change(action, detail) {
    if (this.busy) return
    this.setBusy(true)
    this.showError(null)
    try {
      await this.send(action, detail)
      this.statusMessage = action === 'remove' ? 'workbook_removed' : action === 'clear' ? 'recents_cleared'
        : detail.enabled ? 'recents_remembering' : 'recents_stopped'
      this.status.textContent = ExtensionI18n.t(this.statusMessage)
    } catch (error) { this.showError(error) }
    finally { this.setBusy(false); await this.refresh() }
  }

  async open(key) {
    if (this.busy) return
    this.setBusy(true)
    this.showError(null)
    try {
      await this.send('open', { key })
      this.onOpen()
    } catch (error) { this.showError(error) }
    finally { this.setBusy(false); await this.refresh() }
  }

  async openService(provider, active = true) {
    if (this.busy) return
    this.setBusy(true)
    this.showError(null)
    try {
      await this.send('service', { provider, active })
      if (active) this.onOpen()
    } catch (error) { this.showError(error) }
    finally { this.setBusy(false); await this.refresh() }
  }
}
