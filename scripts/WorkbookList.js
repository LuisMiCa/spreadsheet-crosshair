// The toolbar popup and floating settings panel use the same local library.
class WorkbookList {
  constructor(mount, { tabId, onOpen = () => {} } = {}) {
    this.extension = globalThis.browser ?? chrome
    this.tabId = tabId
    this.onOpen = onOpen
    this.active = false
    this.request = 0
    this.busy = false
    this.signature = ''
    mount.classList.add('workbook-library')
    mount.innerHTML = `
      <p class="workbook-error" role="alert" hidden></p>
      <div class="workbook-heading"><h2>Open spreadsheets</h2><button class="workbook-refresh" type="button">Refresh</button></div>
      <ul class="workbook-open workbook-items" aria-label="Open spreadsheets"></ul>
      <p class="workbook-open-empty workbook-empty" hidden>No spreadsheets open in this browser.</p>
      <div class="workbook-history">
        <div class="workbook-heading"><h2>Recent spreadsheets</h2><button class="workbook-clear" type="button" disabled>Clear</button></div>
        <p class="workbook-caption">Recently used with Crosshair</p>
        <ul class="workbook-recent workbook-items" aria-label="Recent spreadsheets"></ul>
        <p class="workbook-recent-empty workbook-empty" hidden>Spreadsheets you use will appear here after you close them.</p>
        <label class="workbook-remember"><input type="checkbox" checked /> Remember recent spreadsheets</label>
        <p class="workbook-hint">Saved only in this browser. Turning this off clears the list.</p>
      </div>
      <p class="workbook-private workbook-empty" hidden>Private browsing: only open spreadsheets are shown. Nothing is added to Recents.</p>
      <p class="workbook-status" role="status" aria-live="polite"></p>`
    this.mount = mount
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
    if (!response?.ok) throw new Error(response?.error ?? 'Could not load spreadsheets. Try refreshing the list.')
    return response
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
    this.error.textContent = error?.message ?? ''
    this.error.hidden = !error
  }

  render(state) {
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
      ? 'Remembering recent spreadsheets is off.' : state.recent.length
        ? 'All your recent spreadsheets are already open above.'
        : 'Spreadsheets you use will appear here after you close them.'
    this.mount.querySelector('.workbook-history').hidden = state.privateWindow
    this.mount.querySelector('.workbook-private').hidden = !state.privateWindow
    this.mount.querySelector('.workbook-clear').disabled = this.busy || state.recent.length === 0
    this.remember.checked = state.remember
    this.remember.disabled = this.busy
    if (focusKey) {
      const replacement = [...this.mount.querySelectorAll('[data-key]')]
        .find(button => button.dataset.key === focusKey && button.dataset.action === focusAction)
      const target = replacement ?? this.mount.querySelector('.workbook-refresh')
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
    button.title = `${open ? 'Switch to' : 'Open'} ${item.name}`
    const icon = document.createElement('span')
    icon.className = `workbook-icon ${item.provider === 'sheets' ? 'workbook-sheets' : 'workbook-excel'}`
    icon.setAttribute('aria-hidden', 'true')
    const serviceImage = document.createElement('img')
    serviceImage.src = `../images/services/${item.provider === 'sheets' ? 'sheets' : 'excel'}.svg`
    serviceImage.alt = ''
    serviceImage.width = serviceImage.height = 24
    icon.append(serviceImage)
    const text = document.createElement('span')
    text.className = 'workbook-label'
    const name = document.createElement('strong')
    name.textContent = item.name
    const detail = document.createElement('small')
    detail.textContent = [item.provider === 'sheets' ? 'Google Sheets' : 'Excel',
      open ? item.current ? 'Current tab' : 'Open' : 'Recent', item.tabCount > 1 ? `${item.tabCount} tabs` : ''].filter(Boolean).join(' · ')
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
      remove.title = remove.ariaLabel = `Remove ${item.name} from Recents`
      remove.disabled = this.busy
      remove.innerHTML = '<svg width="14" height="14" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true"><path d="M5 5L15 15M15 5L5 15"/></svg>'
      remove.addEventListener('click', () => { void this.change('remove', { key: item.key }) })
      row.append(remove)
    }
    return row
  }

  setBusy(busy) {
    this.busy = busy
    for (const button of this.mount.querySelectorAll('button, input')) button.disabled = busy
    // Re-render the next response even when its data is unchanged.
    this.signature = ''
  }

  async change(action, detail) {
    if (this.busy) return
    this.setBusy(true)
    this.showError(null)
    try {
      await this.send(action, detail)
      this.status.textContent = action === 'remove' ? 'Removed from Recents.'
        : action === 'clear' ? 'Recent spreadsheets cleared.'
        : detail.enabled ? 'Recent spreadsheets will be remembered.' : 'Recent spreadsheets cleared. Remembering is off.'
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
}
