// Trusted extension contexts only. storage.session survives a suspended service
// worker, but never a browser restart. Window membership bounds it more tightly.
class PrivateGuides {
  constructor(api) {
    this.api = api
    this.memory = api.storage.session
  }

  // A new private window can open before the old close callback is processed.
  // Never reuse a snapshot unless at least one private window is still present.
  async reconcile(owner) {
    const key = CrosshairSettings.privateKey
    const saved = (await this.memory.get(key))[key]
    if (!saved && !owner) return
    const windows = (await this.api.windows.getAll()).filter(win => win.incognito).map(win => win.id)
    const continuing = saved?.windows.some(id => windows.includes(id))
    if (saved && !continuing) await this.memory.remove(key)
    if (owner && (!owner.incognito || !windows.includes(owner.windowId))) throw new Error('Private window closed')
    if (!continuing) {
      if (!owner) return
      const items = await this.api.storage.local.get(CrosshairSettings.key)
      const state = CrosshairSettings.defaults()
      state.global = CrosshairSettings.fromStorage(items).global
      return { windows, salt: crypto.randomUUID(), state, fresh: true }
    }
    if (windows.length !== saved.windows.length || !windows.every(id => saved.windows.includes(id))) {
      saved.windows = windows
      await this.memory.set({ [key]: saved })
    }
    return saved
  }

  // Document identities can contain share links or frame parameters. Keep only
  // a session-specific digest in RAM. Include the workbook in the sheet digest.
  async target(salt, context) {
    const digest = async value => {
      if (!value) return null
      const bytes = new TextEncoder().encode(JSON.stringify([salt, value]))
      const hash = await crypto.subtle.digest('SHA-256', bytes)
      return Array.from(new Uint8Array(hash), byte => byte.toString(16).padStart(2, '0')).join('')
    }
    const [bookKey, tabKey] = await Promise.all([
      digest(CrosshairSettings.target('book', context)),
      digest(CrosshairSettings.target('tab', context)),
    ])
    return { bookKey, tabKey }
  }

  async settings(owner, context, edit) {
    const { windows, salt, state, fresh } = await this.reconcile(owner)
    const targets = await this.target(salt, context)
    // A native popup needs a stable session salt even before the first edit.
    const popupIdentity = context?.panel === 'popup' ? targets.tabKey ?? targets.bookKey : null
    if (edit) edit(state, targets)
    if (edit || (popupIdentity && fresh)) {
      await this.memory.set({ [CrosshairSettings.privateKey]: { salt, windows, state } })
    }

    // Only the owning editor receives its two scopes, using the original keys
    // transiently so the regular settings resolver and panel can be reused.
    const view = CrosshairSettings.defaults()
    view.global = state.global
    for (const [scope, field] of [['book', 'books'], ['tab', 'tabs']]) {
      const record = CrosshairSettings.record(state, scope, targets)
      if (record) view[field] = { [CrosshairSettings.target(scope, context)]: record }
    }
    return { state: view, privateEditor: true, popupIdentity }
  }
}
