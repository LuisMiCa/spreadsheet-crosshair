class WorkbookLibrary {
  static key = 'crosshairWorkbooks'
  static limit = 10

  constructor(extension, readContext, serialize) {
    this.extension = extension
    this.readContext = readContext
    this.serialize = serialize
    this.generation = 0
    this.opening = new Map()
  }

  async read() {
    const value = (await this.extension.storage.local.get(WorkbookLibrary.key))[WorkbookLibrary.key]
    const remember = value?.remember !== false
    const seen = new Set()
    const recent = (remember && Array.isArray(value?.recent) ? value.recent : [])
      .filter(item => item && Number.isFinite(item.visitedAt))
      .sort((a, b) => b.visitedAt - a.visitedAt)
      .flatMap(item => {
        const link = WorkbookLinks.parse(item.url, true)
        if (!link || seen.has(link.key)) return []
        seen.add(link.key)
        return [{ ...link, name: WorkbookLinks.name(item.name, link), visitedAt: item.visitedAt }]
      }).slice(0, WorkbookLibrary.limit)
    return { remember, recent }
  }

  async visit(tabId) {
    const generation = this.generation
    const before = await this.extension.tabs.get(tabId)
    if (before.incognito || !before.active || before.discarded || before.frozen) return
    const direct = WorkbookLinks.parse(before.url, true)
    if (!direct && !WorkbookLinks.excelHost(before.url)) return
    const context = await this.readContext(tabId)
    if (!context?.bookKey) return
    const link = direct ?? WorkbookLinks.editor(before.url) ?? WorkbookLinks.editor(context.bookKey)
    if (!link) return
    const after = await this.extension.tabs.get(tabId)
    if (after.url !== before.url || after.incognito || !after.active) return
    const name = WorkbookLinks.name(after.title, link)
    await this.serialize(async () => {
      if (generation !== this.generation) return
      const state = await this.read()
      if (!state.remember) return
      const previous = state.recent.find(item => item.key === link.key)
      const url = !direct && previous ? previous.url : link.url
      if (previous?.url === url && previous.name === name && Date.now() - previous.visitedAt < 1000) return
      state.recent = [{ ...link, url, name, visitedAt: Date.now() }, ...state.recent.filter(item => item.key !== link.key)]
        .slice(0, WorkbookLibrary.limit)
      await this.extension.storage.local.set({ [WorkbookLibrary.key]: state })
    })
  }

  async describe(tab, recent) {
    const direct = WorkbookLinks.parse(tab.url, true)
    if (direct) {
      // Generic Doc.aspx URLs can also hold Word documents.
      const namedWorkbook = ['excel', 'onlyoffice', 'zoho', 'wps'].includes(direct.provider) &&
        (direct.provider !== 'excel' ? /\.(xlsx?|xlsm|xlsb|ods|csv|tsv|ots)$/i : /\.(xlsx?|xlsm|xlsb)$/i)
          .test(WorkbookLinks.name(tab.title, direct))
      if (!WorkbookLinks.parse(tab.url) && !namedWorkbook && !recent.some(item => item.key === direct.key) &&
        (tab.discarded || tab.frozen || !await this.readContext(tab.id))) return null
      return direct
    }
    if (WorkbookLinks.cryptpad(tab.url)) return {
      key: await WorkbookLinks.cryptpadKey(tab.url), provider: 'cryptpad', url: null,
    }
    if (ZohoLinks.isEditorURL(tab.url)) {
      const context = tab.discarded || tab.frozen ? null : await this.readContext(tab.id)
      return context?.provider === 'zoho' && context.bookKey?.startsWith('zoho:')
        ? { key: context.bookKey, provider: 'zoho', url: null } : null
    }
    if (WorkbookLinks.onlyofficeHost(tab.url)) {
      const context = tab.discarded || tab.frozen ? null : await this.readContext(tab.id)
      // A room or short share URL can represent many file types. Only a ready
      // spreadsheet frame can make it an Open entry; never save the wrapper.
      return context?.provider === 'onlyoffice' && context.bookKey?.startsWith('onlyoffice:')
        ? { key: context.bookKey, provider: 'onlyoffice', url: null } : null
    }
    if (!WorkbookLinks.excelHost(tab.url)) return null
    const editor = WorkbookLinks.editor(tab.url)
    if (editor) return editor
    const context = tab.discarded || tab.frozen ? null : await this.readContext(tab.id)
    if (!context?.bookKey && !WorkbookLinks.excelHost(tab.url, true)) return null
    // Unknown editor formats can still switch to their existing tab. They are
    // never saved as recents without a reliable document link.
    return WorkbookLinks.editor(context?.bookKey) ?? { key: `excel:open:${tab.id}`, provider: 'excel', url: null }
  }

  async list(tabId) {
    const owner = Number.isInteger(tabId) ? await this.extension.tabs.get(tabId) : null
    const privateWindow = owner?.incognito === true
    const state = privateWindow ? { remember: false, recent: [] } : await this.read()
    const groups = new Map()
    const tabs = (await this.extension.tabs.query({})).filter(tab => !!tab.incognito === privateWindow)
      .sort((a, b) => Number(b.id === tabId) - Number(a.id === tabId) || (b.lastAccessed || 0) - (a.lastAccessed || 0))
    for (const tab of tabs) {
      if (!Number.isInteger(tab.id)) continue
      const link = await this.describe(tab, state.recent)
      if (!link) continue
      if (groups.has(link.key)) { groups.get(link.key).tabCount++; continue }
      groups.set(link.key, { ...link, name: WorkbookLinks.name(tab.title, link), tabId: tab.id,
        windowId: tab.windowId, current: tab.id === tabId, tabCount: 1 })
    }
    return { ...state, open: [...groups.values()], privateWindow }
  }

  async change(action, value, tabId) {
    if (Number.isInteger(tabId) && (await this.extension.tabs.get(tabId)).incognito) {
      throw new Error(ExtensionI18n.t('private_error'))
    }
    this.generation++
    return this.serialize(async () => {
      const state = await this.read()
      if (action === 'remember') {
        state.remember = value === true
        if (!state.remember) state.recent = []
      } else if (action === 'remove') state.recent = state.recent.filter(item => item.key !== value)
      else if (action === 'clear') state.recent = []
      else throw new Error(ExtensionI18n.t('recent_action_unknown'))
      await this.extension.storage.local.set({ [WorkbookLibrary.key]: state })
    })
  }

  async open(key, ownerTabId) {
    if (typeof key !== 'string' || key.length > 8192) throw new Error(ExtensionI18n.t('workbook_invalid'))
    const owner = Number.isInteger(ownerTabId) ? await this.extension.tabs.get(ownerTabId) : null
    const requestKey = `${!!owner?.incognito}:${key}`
    if (this.opening.has(requestKey)) return this.opening.get(requestKey)
    const task = this.openEntry(key, ownerTabId)
    this.opening.set(requestKey, task)
    try { return await task }
    finally { if (this.opening.get(requestKey) === task) this.opening.delete(requestKey) }
  }

  async openEntry(key, ownerTabId) {
    const state = await this.list(ownerTabId)
    const open = state.open.find(item => item.key === key)
    if (open) {
      await this.extension.tabs.update(open.tabId, { active: true })
      if (Number.isInteger(open.windowId)) await this.extension.windows.update(open.windowId, { focused: true })
      return
    }
    const recent = state.recent.find(item => item.key === key)
    if (!recent) throw new Error(ExtensionI18n.t('workbook_unavailable'))
    const owner = Number.isInteger(ownerTabId) ? await this.extension.tabs.get(ownerTabId) : null
    await this.extension.tabs.create({ url: recent.url, active: true,
      ...(Number.isInteger(owner?.windowId) ? { windowId: owner.windowId } : {}) })
  }

  async openService(provider, ownerTabId, active = true) {
    const service = WorkbookServices.find(item => item.provider === provider)
    if (!service) throw new Error(ExtensionI18n.t('workbook_action_unknown'))
    if (!Number.isInteger(ownerTabId)) throw new Error(ExtensionI18n.t('connection_error'))
    const owner = await this.extension.tabs.get(ownerTabId)
    if (!Number.isInteger(owner?.windowId)) throw new Error(ExtensionI18n.t('connection_error'))
    // windowId preserves normal/private browsing and avoids the background
    // page's current-window fallback. If the owner closes, report the error.
    await this.extension.tabs.create({ url: service.url, windowId: owner.windowId, active: active !== false })
  }
}
