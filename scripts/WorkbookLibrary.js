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
    const link = WorkbookLinks.parse(before.url, true)
    if (!link || !await this.readContext(tabId)) return
    const after = await this.extension.tabs.get(tabId)
    if (after.url !== before.url || after.incognito || !after.active) return
    const name = WorkbookLinks.name(after.title, link)
    await this.serialize(async () => {
      if (generation !== this.generation) return
      const state = await this.read()
      if (!state.remember) return
      const previous = state.recent.find(item => item.key === link.key)
      if (previous?.url === link.url && previous.name === name && Date.now() - previous.visitedAt < 1000) return
      state.recent = [{ ...link, name, visitedAt: Date.now() }, ...state.recent.filter(item => item.key !== link.key)]
        .slice(0, WorkbookLibrary.limit)
      await this.extension.storage.local.set({ [WorkbookLibrary.key]: state })
    })
  }

  async list(tabId) {
    const owner = Number.isInteger(tabId) ? await this.extension.tabs.get(tabId) : null
    const privateWindow = owner?.incognito === true
    const state = privateWindow ? { remember: false, recent: [] } : await this.read()
    const groups = new Map()
    const tabs = (await this.extension.tabs.query({})).filter(tab => !!tab.incognito === privateWindow)
      .sort((a, b) => Number(b.id === tabId) - Number(a.id === tabId) || (b.lastAccessed || 0) - (a.lastAccessed || 0))
    for (const tab of tabs) {
      const link = WorkbookLinks.parse(tab.url, true)
      if (!link || !Number.isInteger(tab.id)) continue
      // Doc.aspx can also hold Word documents. An ambiguous link needs either
      // a previously confirmed workbook or a live Crosshair workbook context.
      if (!WorkbookLinks.parse(tab.url) && !state.recent.some(item => item.key === link.key) &&
        (tab.discarded || tab.frozen || !await this.readContext(tab.id))) continue
      if (groups.has(link.key)) { groups.get(link.key).tabCount++; continue }
      groups.set(link.key, { ...link, name: WorkbookLinks.name(tab.title, link), tabId: tab.id,
        windowId: tab.windowId, current: tab.id === tabId, tabCount: 1,
        remembered: state.recent.some(item => item.key === link.key) })
    }
    return { ...state, open: [...groups.values()], privateWindow }
  }

  async change(action, value, tabId) {
    if (Number.isInteger(tabId) && (await this.extension.tabs.get(tabId)).incognito) {
      throw new Error('Recents are unavailable in private browsing.')
    }
    this.generation++
    return this.serialize(async () => {
      const state = await this.read()
      if (action === 'remember') {
        state.remember = value === true
        if (!state.remember) state.recent = []
      } else if (action === 'remove') state.recent = state.recent.filter(item => item.key !== value)
      else if (action === 'clear') state.recent = []
      else throw new Error('Unknown recent-list action')
      await this.extension.storage.local.set({ [WorkbookLibrary.key]: state })
    })
  }

  async open(key, ownerTabId) {
    if (typeof key !== 'string' || key.length > 8192) throw new Error('Invalid spreadsheet')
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
    if (!recent) throw new Error('That spreadsheet is no longer available in this list.')
    const owner = Number.isInteger(ownerTabId) ? await this.extension.tabs.get(ownerTabId) : null
    await this.extension.tabs.create({ url: recent.url, active: true,
      ...(Number.isInteger(owner?.windowId) ? { windowId: owner.windowId } : {}) })
  }
}
