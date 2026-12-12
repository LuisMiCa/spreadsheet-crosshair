class SheetContext {
  /** @param {{ hostname: string, pathname: string, href?: string }} [url] */
  static createLocator(url = location) {
    if (url.hostname === 'docs.google.com') return new SheetsActiveCellLocator()
    if (typeof WpsLinks !== 'undefined' && WpsLinks.isEditorURL(url.href ?? `https://${url.hostname}${url.pathname}`)) return new WpsActiveCellLocator()
    if (ZohoLinks.isEditorURL(url.href ?? `https://${url.hostname}${url.pathname}`)) return new ZohoActiveCellLocator()
    if (['cryptpad.fr', 'sandbox.cryptpad.info'].includes(url.hostname) &&
      /^\/common\/onlyoffice\/dist\/[^/]+\/web-apps\/apps\/spreadsheeteditor\/main\//.test(url.pathname)) return new OnlyOfficeActiveCellLocator('cryptpad')
    if (/\/web-apps\/apps\/spreadsheeteditor\/main\//i.test(url.pathname)) return new OnlyOfficeActiveCellLocator()
    return new ExcelActiveCellLocator()
  }

  static googleTabs = '.docs-sheet-tab-bar'
  static excelTabs = '.ewa-stb-uir, .ewa-stb-ltr, .sheet-tab-bar-uir'

  /** @param {boolean | ActiveCellLocator} [google] */
  static tabRoot(google = location.hostname === 'docs.google.com') {
    if (typeof google === 'object') {
      if (google.getTabRoot) return google.getTabRoot()
      google = location.hostname === 'docs.google.com'
    }
    const roots = [...document.querySelectorAll(google ? this.googleTabs : this.excelTabs)]
      .filter(root => !root.closest('[data-skeleton], .pageLoadSkeleton'))
    return roots.find(root => root.querySelector(google ? '.docs-sheet-active-tab' : '[role="tab"][aria-selected="true"]'))
      ?? roots[0] ?? null
  }

  static worksheet(google = location.hostname === 'docs.google.com') {
    if (google) {
      const hash = new URLSearchParams(location.hash.slice(1))
      const query = new URLSearchParams(location.search)
      const active = document.querySelector('.docs-sheet-active-tab')
      const key = hash.get('gid') ?? query.get('gid') ?? active?.getAttribute('data-sheet-id')
      const name = active?.querySelector('.docs-sheet-tab-name')?.textContent?.trim()
        || active?.getAttribute('aria-label') || ''
      return { tabKey: key != null ? `gid:${key}` : name ? `name:${name}` : null, tabName: name || 'Current worksheet' }
    }
    const root = this.tabRoot(false)
    const active = root?.querySelector('[role="tab"][aria-selected="true"]')
    if (!active) return { tabKey: null, tabName: 'Current worksheet' }
    const name = active.textContent?.trim() || active.getAttribute('aria-label') || ''
    let key
    for (let node = active; node && node !== root; node = node.parentElement) {
      key = node.getAttribute('data-sheet-id') || node.getAttribute('data-sheetid') ||
        node.getAttribute('data-sheet-key')
      if (key) break
    }
    return { tabKey: key ? `sheet:${key}` : name ? `name:${name}` : null, tabName: name || 'Current worksheet' }
  }

  static read(locator) {
    if (!locator.getSheetContainer()) return null
    if (locator.getContext) return locator.getContext()
    const bookKey = locator.getSheetKey()
    if (!bookKey) return null
    const bookName = document.title.replace(/\s*[-–]\s*(Google Sheets|Excel(?: Online| for the web)?)\s*$/i, '').trim()
    return { bookKey, bookName: bookName || 'Current workbook', ...this.worksheet() }
  }
}
