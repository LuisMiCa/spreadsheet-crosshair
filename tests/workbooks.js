function installWorkbookPageMock(ownerId, embedded) {
  const shared = window.parent.workbookHarness
  window.browser = { ...shared.api, runtime: {
    getManifest: () => ({ version: 'test' }),
    sendMessage: message => window.parent.workbookRequest(message),
  }, tabs: { ...shared.api.tabs,
    query: options => options.active ? Promise.resolve([shared.tabs.get(ownerId)]) : shared.api.tabs.query(options),
  } }
  // Firefox exposes a reduced extension API inside a web-page iframe.
  if (embedded) delete window.browser.tabs
  location.hash = `tabId=${ownerId}&frameId=0`
  window.close = () => { window.closedByList = true }
}

;(async () => {
  await ExtensionI18n.ready
  let assertions = 0
  const assert = (condition, message) => { if (!condition) throw new Error(message); assertions++ }
  const equal = (actual, expected, message) => assert(JSON.stringify(actual) === JSON.stringify(expected), message)
  const tick = () => new Promise(resolve => setTimeout(resolve, 20))
  const until = async (predicate, message) => {
    for (let attempt = 0; attempt < 250; attempt++) { if (predicate()) return; await tick() }
    throw new Error(`Timed out: ${message}`)
  }
  const event = () => ({ listeners: [], addListener(fn) { this.listeners.push(fn) },
    emit(...args) { this.listeners.forEach(fn => fn(...args)) } })
  const sheet = id => `https://docs.google.com/spreadsheets/d/${id}/edit`
  const cloud = 'https://excel.cloud.microsoft/open/onedrive/?docId=0123456789ABCDEF%21s0123456789abcdef0123456789abcdef&driveId=0123456789ABCDEF'
  const onedrive = 'https://onedrive.live.com/personal/0123456789abcdef/_layouts/15/Doc.aspx?sourcedoc=%7B01234567-89AB-CDEF-0123-456789ABCDEF%7D&file=Budget.xlsx&action=default&mobileredirect=true'
  const resourceLink = 'https://onedrive.live.com/personal/0123456789abcdef/_layouts/15/doc.aspx?resid=01234567-89ab-cdef-0123-456789abcdef&cid=0123456789abcdef'
  const resourceLink2 = resourceLink.replace('/doc.aspx', '/doc2.aspx')
  const sharepoint = 'https://example.sharepoint.com/sites/Team/_layouts/15/Doc.aspx?sourcedoc=%7B01234567-89AB-CDEF-0123-456789ABCDEF%7D&file=Budget.xlsx&action=default'
  const createHarness = () => {
    const h = { tabs: new Map(), ready: new Set(), data: { crosshairSettings: { sentinel: true } },
      created: [], focused: [], updates: [], reads: [], contextKeys: new Map(), contextGate: null, createGate: null, rejectOpen: false, rejectCreate: false,
      reloadRequests: [], reloaded: [], reloadGate: null, rejectReload: false }
    h.add = (id, url, extra = {}) => {
      const tab = { id, url, title: `Workbook ${id}`, windowId: 1, active: false, incognito: false,
        lastAccessed: id, ...extra }
      h.tabs.set(id, tab)
      return tab
    }
    h.api = {
      tabs: {
        onActivated: event(), onUpdated: event(), onCreated: event(), onRemoved: event(),
        async get(id) { if (!h.tabs.has(id)) throw new Error('Tab closed'); return structuredClone(h.tabs.get(id)) },
        async query() { return structuredClone([...h.tabs.values()]) },
        async reload(id) {
          h.reloadRequests.push(id)
          if (h.reloadGate) await h.reloadGate
          if (h.rejectReload || !h.tabs.has(id)) throw new Error('Tab reload failed')
          h.reloaded.push(id)
        },
        async update(id, change) {
          if (h.rejectOpen) throw new Error('Browser could not switch tabs.')
          const tab = h.tabs.get(id)
          if (!tab) throw new Error('Tab closed')
          h.updates.push({ id, change })
          if (change.active) for (const other of h.tabs.values()) if (other.windowId === tab.windowId) other.active = false
          Object.assign(tab, change)
          h.api.tabs.onActivated.emit({ tabId: id })
        },
        async create(detail) {
          if (h.createGate) await h.createGate
          if (h.rejectCreate) throw new Error('Browser could not open a tab.')
          h.created.push(detail)
          const id = Math.max(100, ...h.tabs.keys()) + 1
          const windowId = detail.windowId ?? 1
          const owner = [...h.tabs.values()].find(tab => tab.windowId === windowId)
          h.add(id, detail.url, { active: detail.active !== false, windowId, incognito: owner?.incognito === true })
          h.api.tabs.onCreated.emit(h.tabs.get(id))
          return h.tabs.get(id)
        },
      },
      windows: { async update(id, change) { h.focused.push({ id, change }) } },
      storage: { onChanged: event(), local: {
        async get(key) { return structuredClone(key ? { [key]: h.data[key] } : h.data) },
        async set(items) {
          const changes = {}
          for (const [key, newValue] of Object.entries(items)) {
            changes[key] = { oldValue: h.data[key], newValue: structuredClone(newValue) }
            h.data[key] = structuredClone(newValue)
          }
          h.api.storage.onChanged.emit(changes, 'local')
        },
      } },
      runtime: {
        async sendMessage(message) { return h.request(message) },
      },
    }
    let writes = Promise.resolve()
    const serialize = work => { const result = writes.then(work); writes = result.catch(() => {}); return result }
    const context = async id => { h.reads.push(id); if (h.contextGate) await h.contextGate; return h.ready.has(id) ? { bookKey: h.contextKeys.get(id) ?? 'ready' } : null }
    h.library = new WorkbookLibrary(h.api, context, serialize)
    h.request = async message => {
      const action = message.type.slice('workbooks:'.length)
      try {
        const result = action === 'list' ? await h.library.list(message.tabId)
          : action === 'open' ? await h.library.open(message.key, message.tabId)
          : action === 'service' ? await h.library.openService(message.provider, message.tabId, message.active)
          : await h.library.change(action, action === 'remember' ? message.enabled : message.key, message.tabId)
        return { ok: true, ...result }
      } catch (error) { return { ok: false, error: error.message } }
    }
    h.add(0, 'https://example.org/', { active: true })
    return h
  }
  try {
    const wps = 'https://eu.wps.com/l/shared-workbook-1234'
    const wpsLink = WorkbookLinks.parse(`${wps}?from=docs&startTime=123&createDirect=true&newFile=true&access_token=secret`, true)
    equal(wpsLink, { key: 'wps:https://eu.wps.com:share:shared-workbook-1234', provider: 'wps', url: wps },
      'WPS recents keep the share address without creation options, session tokens or tracking')
    assert(!WorkbookLinks.parse(wps), 'WPS shares require spreadsheet confirmation')
    for (const path of ['/cms/docs/d/shared-workbook-1234?platform=web&sa=tracking', '/docs/view/l/shared-workbook-1234']) {
      equal(WorkbookLinks.parse(`https://eu.wps.com${path}`, true), wpsLink, 'WPS landing and viewer aliases share a browser reopening link')
    }
    equal(WorkbookLinks.parse('https://eu.wps.com/cms/docs/preview?sid=shared-workbook-1234', true).url,
      `${wps}?readonly=true`, 'Preview wrappers preserve read-only opening mode')
    equal(WorkbookLinks.parse(`${wps}?readonly=true&disablePlugins=true&lang=en`, true).url,
      `${wps}?readonly=true`, 'Explicit WPS read-only mode survives URL cleanup')
    assert(WorkbookLinks.parse(wps.replace('eu.wps.com', 'global.wps.com'), true), 'The global WPS document host is recognized')
    for (const url of [wps.replace('https:', 'http:'), wps.replace('eu.wps.com', 'eu.wps.com.evil.example'),
      wps.replace('eu.wps.com', 'sg.docworkspace.com'), wps.replace('eu.wps.com', 'www.wps.com'),
      wps.replace('/l/', '/office/docs/api/'), wps.replace('shared-workbook-1234', 'short'), `${wps}/extra`]) {
      assert(!WorkbookLinks.parse(url, true), 'Unverified WPS hosts, API routes and malformed shares are excluded')
    }
    equal(WorkbookLinks.name('Budget.xlsx - WPS Sheets', wpsLink), 'Budget.xlsx', 'WPS service names are omitted from workbook titles')
    const wpsTabs = createHarness()
    wpsTabs.add(1, `${wps}?readonly=true`, { active: true, title: 'Budget.xlsx - WPS Sheets' }); wpsTabs.ready.add(1)
    await wpsTabs.library.visit(1)
    equal((await wpsTabs.library.read()).recent[0].url, `${wps}?readonly=true`, 'Ready WPS workbooks record their clean browser link')
    wpsTabs.add(2, 'https://eu.wps.com/cms/docs/d/shared-workbook-1234?sa=tracking', { discarded: true, title: 'Budget.xlsx' })
    wpsTabs.add(3, 'https://eu.wps.com/l/non-spreadsheet-1234', { title: 'Letter.docx' })
    const wpsState = await wpsTabs.library.list(0)
    assert(wpsState.open.length === 1 && wpsState.open[0].tabCount === 2, 'WPS aliases deduplicate without listing unrelated document types')
    const zoho = 'https://workdrive.zohopublic.com/sheet/published/test-public-workbook-1234'
    const zohoLink = WorkbookLinks.parse(`${zoho}?sheetid=0&range=C7&session=private#temporary`)
    equal(zohoLink, { key: 'zoho:https://workdrive.zohopublic.com:published:test-public-workbook-1234',
      provider: 'zoho', url: zoho }, 'Published Zoho links use the stable public document ID and omit navigation/session options')
    equal(WorkbookLinks.parse(`${zoho}/?sheetid=7&range=A1`), zohoLink,
      'Worksheet, range and trailing-slash changes identify the same published workbook')
    for (const url of [zoho.replace('zohopublic.com', 'zohopublic.com.evil.example'), zoho.replace('https:', 'http:'),
      zoho.replace('/sheet/published/', '/file/'), zoho.replace('workdrive.zohopublic.com', 'documents.example.com'),
      zoho.replace('test-public-workbook-1234', 'short'), `${zoho}/extra`]) {
      assert(!WorkbookLinks.parse(url), 'Malformed routes, custom domains and lookalike Zoho hosts are not recognized')
    }
    equal(WorkbookLinks.name('Budget — Zoho Sheet', zohoLink), 'Budget', 'Zoho service suffixes are removed')
    const zohoTabs = createHarness()
    zohoTabs.add(1, `${zoho}?sheetid=0&range=C7`, { active: true, title: 'Budget - Zoho Sheet' }); zohoTabs.ready.add(1)
    await zohoTabs.library.visit(1)
    equal((await zohoTabs.library.read()).recent[0].url, zoho, 'Ready public Zoho workbooks are saved as clean recents')
    zohoTabs.add(2, `${zoho}?sheetid=7&range=D9`, { title: 'Budget - Zoho Sheet', discarded: true })
    equal((await zohoTabs.library.list(0)).open.length, 1, 'Published worksheets, including sleeping tabs, deduplicate as one Zoho workbook')
    const fileId = 'private-file-resource-1234'
    for (const region of ['com', 'eu', 'in', 'com.au', 'com.cn', 'jp', 'ae', 'ca', 'sa']) {
      const domain = region === 'ca' ? 'zohocloud.ca' : `zoho.${region}`
      const direct = `https://sheet.${domain}/sheet/open/${fileId}`
      const workdrive = `https://workdrive.${domain}/file/${fileId}`
      const privateLink = WorkbookLinks.parse(`${direct}?sheetid=7&range=C7&access_token=secret#session`)
      equal(privateLink, { key: `zoho:https://sheet.${domain}:file:${fileId}`, provider: 'zoho', url: direct },
        'Regular regional Zoho editors retain only the canonical file link')
      equal(WorkbookLinks.parse(workdrive), null, 'A generic WorkDrive file needs spreadsheet confirmation')
      equal(WorkbookLinks.parse(workdrive, true).key, privateLink.key, 'WorkDrive and Sheet aliases share private workbook settings')
      equal(WorkbookLinks.parse(`https://workdrive.${domain}/sheet/open/${fileId}`).key, privateLink.key,
        'WorkDrive-hosted editors share the same file identity')
      const publicAlias = `https://sheet.zohopublic.${region}/sheet/published/${fileId}`
      equal(WorkbookLinks.parse(publicAlias).key, `zoho:https://workdrive.zohopublic.${region}:published:${fileId}`,
        'Published Sheet and WorkDrive aliases share a key without changing existing public settings')
      const shared = `https://workdrive.zohoexternal.${region}/external/${fileId}`
      equal(WorkbookLinks.parse(shared), null, 'Generic external shares require a ready spreadsheet')
      equal(WorkbookLinks.parse(`${shared}?password=private&otp=1234`, true).url, shared,
        'External-share reopening links omit passwords, OTPs and session options')
      equal(WorkbookLinks.parse(`https://sheet.zohoexternal.${region}/sheet/open/${fileId}`).key,
        WorkbookLinks.parse(shared, true).key, 'Shared editor and share-link aliases use the shared namespace')
    }
    equal(WorkbookLinks.name('Budget — Zoho WorkDrive', zohoLink), 'Budget', 'Outer WorkDrive titles omit the service suffix')
    const privateSheets = createHarness()
    const driveFile = `https://workdrive.zoho.eu/file/${fileId}`
    privateSheets.add(1, 'https://workdrive.zoho.eu/file/non-sheet-resource-1234', { title: 'Invoice.pdf' })
    equal((await privateSheets.library.list(0)).open.length, 0, 'Non-spreadsheet WorkDrive files stay out of Open')
    privateSheets.add(2, driveFile, { active: true, title: 'Budget - Zoho WorkDrive' }); privateSheets.ready.add(2)
    await privateSheets.library.visit(2)
    equal((await privateSheets.library.read()).recent[0].url, driveFile, 'A ready WorkDrive spreadsheet keeps its normal reopening link')
    privateSheets.add(4, `https://sheet.zoho.eu/sheet/open/${fileId}`, { title: 'Budget - Zoho Sheet', discarded: true })
    equal((await privateSheets.library.list(0)).open.length, 1, 'Private WorkDrive and Sheet tabs deduplicate by file ID and region')
    const unknownEditor = 'https://sheet.zoho.eu/sheet/editor.do?doc=temporary-secret#private-fragment'
    privateSheets.add(3, unknownEditor, { active: true, title: 'Integrated workbook - Zoho Sheet' })
    const readPrivateContext = privateSheets.library.readContext
    privateSheets.library.readContext = async tabId => tabId === 3
      ? { provider: 'zoho', bookKey: 'zoho:https://sheet.zoho.eu:editor:native-document-1234' } : readPrivateContext(tabId)
    const unknownEntry = (await privateSheets.library.list(0)).open.find(entry => entry.tabId === 3)
    assert(unknownEntry?.url === null && unknownEntry.provider === 'zoho', 'Native metadata can expose unknown editor formats in Open without saving their URL')
    await privateSheets.library.visit(3)
    assert(!JSON.stringify(privateSheets.data).includes('temporary-secret'), 'Unknown editor session URLs never enter Recents')
    for (const url of ['http://sheet.zoho.com/sheet/open/'+fileId, 'https://user:password@sheet.zoho.com/sheet/open/'+fileId,
      'https://sheet.zoho.com:8443/sheet/open/'+fileId, 'https://sheet.zoho.com.evil.example/sheet/open/'+fileId,
      'https://documents.example.com/file/'+fileId, 'https://sheet.zoho.invalid/sheet/open/'+fileId]) {
      assert(!ZohoLinks.isEditorURL(url) && !WorkbookLinks.parse(url, true), 'Zoho host checks reject unsafe schemes, credentials, ports and unregistered domains')
    }
    const cryptpad = 'https://cryptpad.fr/sheet/#/3/sheet/edit/0123456789abcdef0123456789abcdef/'
    const cryptpadLink = WorkbookLinks.parse(cryptpad)
    equal(cryptpadLink, { key: 'cryptpad:https://cryptpad.fr:channel:0123456789abcdef0123456789abcdef',
      provider: 'cryptpad', url: cryptpad }, 'CryptPad hidden-hash links keep only the key-free channel identity')
    equal(WorkbookLinks.parse(cryptpad.replace('/edit/', '/view/')).key, cryptpadLink.key,
      'CryptPad edit and view hidden links identify the same workbook')
    equal(WorkbookLinks.parse(`${cryptpad}embed/present/hash=private-version-key/ownerKey=private-owner-key/`).url, cryptpad,
      'CryptPad recents drop version keys, owner keys and display options')
    equal(WorkbookLinks.parse(`${cryptpad}p/embed/`).url, `${cryptpad}p/`, 'CryptPad retains the password-required marker without a password')
    const secret = 'privateKeyValue0123456789abcdef0123'
    const privatePad = `https://cryptpad.fr/sheet/#/2/sheet/edit/${secret}/`
    assert(!WorkbookLinks.parse(privatePad), 'Key-bearing CryptPad links are never accepted as saved recents')
    const privateKey = await WorkbookLinks.cryptpadKey(privatePad)
    assert(/^cryptpad:sha256:[\da-f]{64}$/.test(privateKey) && !privateKey.includes(secret),
      'Key-bearing settings identities use an opaque SHA-256 fingerprint')
    equal(await WorkbookLinks.cryptpadKey(`${privatePad}embed/present/`), privateKey, 'Display flags do not change private-link settings identities')
    const privateView = privatePad.replace('/edit/', '/view/') + 'p/embed/'
    assert(!WorkbookLinks.parse(privateView) && WorkbookLinks.cryptpad(privateView)?.version === 2,
      'Password-protected v2 view/embed links remain open-only, like editing links')
    equal(await WorkbookLinks.cryptpadKey(cryptpad), cryptpadLink.key, 'The sandbox metadata and workbook list share the hidden-link identity')
    for (const url of [cryptpad.replace('cryptpad.fr', 'cryptpad.fr.evil.example'), cryptpad.replace('https:', 'http:'),
      cryptpad.replace('/sheet/#', '/doc/#'), cryptpad.replace('0123456789abcdef0123456789abcdef', 'not-a-channel'),
      'https://cryptpad.fr/sheet/#/4/sheet/', 'https://sandbox.cryptpad.info/sheet/inner.html#private-settings']) {
      assert(!WorkbookLinks.cryptpad(url), 'Non-document, unsafe and sandbox URLs are rejected as CryptPad links')
    }
    equal(WorkbookLinks.name('Budget — CryptPad', cryptpadLink), 'Budget', 'CryptPad titles omit the service suffix')
    const cryptpadTabs = createHarness()
    cryptpadTabs.add(1, cryptpad, { active: true, title: 'Budget - CryptPad' }); cryptpadTabs.ready.add(1)
    await cryptpadTabs.library.visit(1)
    equal((await cryptpadTabs.library.read()).recent[0].url, cryptpad, 'Ready hidden-hash CryptPad links can be saved as recents')
    cryptpadTabs.add(2, privatePad, { active: true, title: 'Private budget - CryptPad' }); cryptpadTabs.ready.add(2)
    await cryptpadTabs.library.visit(2)
    const cryptpadList = await cryptpadTabs.library.list(0)
    assert(cryptpadList.open.length === 2 && cryptpadList.open.find(item => item.tabId === 2).url === null &&
      cryptpadList.recent.length === 1 && !JSON.stringify(cryptpadTabs.data).includes(secret),
      'Private CryptPad links appear in Open without saving their encryption keys')
    await cryptpadTabs.library.open(privateKey, 0)
    assert(cryptpadTabs.created.length === 0 && cryptpadTabs.updates.at(-1).id === 2,
      'A private CryptPad workbook switches to its existing tab without reopening its secret URL')

    const docspace = 'https://docspace-example.onlyoffice.com/doceditor?fileId=1234'
    const onlyoffice = WorkbookLinks.parse(docspace, true)
    equal(onlyoffice, { key: 'onlyoffice:https://docspace-example.onlyoffice.com:file:1234',
      provider: 'onlyoffice', url: docspace }, 'DocSpace uses the tenant and stable file ID')
    assert(!WorkbookLinks.parse(docspace), 'A generic DocSpace document needs spreadsheet confirmation')
    equal(WorkbookLinks.parse(`${docspace}&token=temporary&sessionid=secret#sheet=17`, true), onlyoffice,
      'ONLYOFFICE recents exclude editor tokens, sessions and worksheet fragments')
    assert(WorkbookLinks.parse(docspace.replace('fileId', 'fileid'), true), 'DocSpace file ID parameter names are case insensitive')
    assert(WorkbookLinks.parse(`${docspace}&fileName=Budget.xlsx`), 'An explicit DocSpace spreadsheet file name is recognized')
    assert(!WorkbookLinks.parse(`${docspace}&fileName=Letter.docx`), 'A DocSpace Word document is not a spreadsheet')
    const sharedDocspace = `${docspace}&share=shared-file-key&action=view`
    const sharedOfficeLink = WorkbookLinks.parse(`${sharedDocspace}&token=session&password=private#sheet=7`, true)
    equal(sharedOfficeLink, { ...onlyoffice, url: sharedDocspace },
      'Shared DocSpace reopening links retain share access and view mode without session tokens or passwords')
    assert(!WorkbookLinks.parse(docspace.replace('onlyoffice.com', 'onlyoffice.com.evil.example'), true), 'A lookalike DocSpace host is rejected')
    assert(!WorkbookLinks.parse(docspace.replace('1234', '../secret'), true), 'A malformed DocSpace file ID is rejected')
    assert(!WorkbookLinks.parse(docspace.replace('https:', 'http:'), true), 'DocSpace links require HTTPS')
    assert(WorkbookLinks.onlyofficeHost('https://docs-example.onlyoffice.com/9.4.0/web-apps/apps/spreadsheeteditor/main/index.html', true),
      'Versioned ONLYOFFICE spreadsheet editor frames are recognized')
    assert(!WorkbookLinks.onlyofficeHost('https://docs-example.onlyoffice.com/web-apps/apps/documenteditor/main/index.html', true),
      'ONLYOFFICE document editors do not supply spreadsheet metadata')
    equal(WorkbookLinks.name('Budget.xlsx — ONLYOFFICE DocSpace', onlyoffice), 'Budget.xlsx', 'DocSpace service suffixes are removed')
    const docspaceTabs = createHarness()
    docspaceTabs.add(1, docspace, { active: true, title: 'Budget.xlsx — ONLYOFFICE DocSpace' })
    docspaceTabs.ready.add(1)
    await docspaceTabs.library.visit(1)
    equal((await docspaceTabs.library.read()).recent[0].provider, 'onlyoffice', 'Ready DocSpace workbooks are saved as ONLYOFFICE recents')
    docspaceTabs.add(2, 'https://docspace-example.onlyoffice.com/doceditor?fileId=5678', { title: 'Letter.docx — ONLYOFFICE DocSpace' })
    docspaceTabs.tabs.get(1).discarded = true
    const docspaceState = await docspaceTabs.library.list(0)
    equal(docspaceState.open.length, 1, 'A sleeping DocSpace spreadsheet is listed without an unrelated Word document')
    equal(docspaceState.open[0].key, onlyoffice.key, 'The DocSpace open workbook matches its recent entry')
    docspaceTabs.tabs.get(1).url = sharedDocspace
    docspaceTabs.tabs.get(1).discarded = false
    await docspaceTabs.library.visit(1)
    equal((await docspaceTabs.library.read()).recent[0].url, sharedDocspace,
      'Recents retain a working DocSpace shared-file URL after storage validation')
    const roomUrl = 'https://docspace-example.onlyoffice.com/rooms/share?key=room-share-key'
    docspaceTabs.add(3, roomUrl, { title: 'Public room' })
    docspaceTabs.add(4, 'https://docspace-example.onlyoffice.com/s/shared-sheet-key', { active: true, title: 'Shared sheet' })
    const officeContext = docspaceTabs.library.readContext
    const nativeOfficeKey = 'onlyoffice:editor:https://docs-example.onlyoffice.com:native-sheet-1'
    docspaceTabs.library.readContext = id => id === 4
      ? Promise.resolve({ provider: 'onlyoffice', bookKey: nativeOfficeKey }) : officeContext(id)
    const sharedOfficeState = await docspaceTabs.library.list(0)
    assert(!sharedOfficeState.open.some(item => item.tabId === 3) &&
      sharedOfficeState.open.some(item => item.tabId === 4 && item.key === nativeOfficeKey),
      'A confirmed spreadsheet in a share wrapper appears in Open with its native identity; a room alone is excluded')
    docspaceTabs.tabs.delete(1)
    const wrapper = (await docspaceTabs.library.list(0)).open.find(item => item.tabId === 4)
    assert(wrapper?.url === null && wrapper.provider === 'onlyoffice', 'Unresolved ONLYOFFICE share wrappers are Open-only')
    await docspaceTabs.library.visit(4)
    assert(!JSON.stringify(docspaceTabs.data).includes('shared-sheet-key'), 'Room and short-share wrapper URLs are not saved as workbook recents')

    // Reopening links are independent of Excel's internal WOPI identifiers.
    const google = WorkbookLinks.parse(`${sheet('alpha')}?usp=sharing#gid=20`)
    equal(google.url, sheet('alpha'), 'Sheets uses a stable workbook link, without a worksheet or session')
    equal(WorkbookLinks.parse(`${sheet('alpha')}?authuser=1&resourcekey=sharing&usp=sharing#gid=20`).url,
      `${sheet('alpha')}?authuser=1&resourcekey=sharing`, 'Sheets preserves the working account and shared-file access parameters')
    const preview = sheet('alpha').replace('/edit', '/preview')
    equal(WorkbookLinks.parse(preview), { ...google, url: preview }, 'Sheets previews keep their view mode and original document identity')
    equal(WorkbookLinks.parse('https://docs.google.com/spreadsheets/u/2/d/alpha/edit').url,
      `${sheet('alpha')}?authuser=2`, 'Account-scoped Google editor routes retain the selected account')
    const published = 'https://docs.google.com/spreadsheets/d/e/2PACX-published-one/pubhtml'
    const publishedLink = WorkbookLinks.parse(`${published}?gid=7&single=true&sessionid=private#gid=8`)
    equal(publishedLink, { key: 'sheets:published:2PACX-published-one', provider: 'sheets', url: `${published}?gid=7&single=true` },
      'Published Google IDs and single-sheet views retain valid public links instead of becoming /d/e/edit')
    assert(WorkbookLinks.parse(published.replace('one', 'two')).key !== publishedLink.key,
      'Different published Google workbooks never collide on the reserved e path segment')
    const publicGoogleTabs = createHarness()
    publicGoogleTabs.add(1, published)
    publicGoogleTabs.add(2, published.replace('one', 'two'), { active: true })
    publicGoogleTabs.add(3, `${published}?gid=17`, { discarded: true })
    const publicGoogleState = await publicGoogleTabs.library.list(0)
    assert(publicGoogleState.open.length === 2 && publicGoogleState.open.some(item => item.tabCount === 2),
      'The Open list groups published sheets by the full publication ID')
    await publicGoogleTabs.library.visit(2)
    equal((await publicGoogleTabs.library.read()).recent.length, 0,
      'A published HTML page without an interactive grid is not recorded as a ready workbook')
    for (const url of [sheet('alpha').replace('/edit', '/export?format=csv'),
      published.replace('/pubhtml', '/pub?output=csv'), 'https://docs.google.com/spreadsheets/d/e/edit',
      'https://docs.google.com/spreadsheets/d/e/other-id/export?format=xlsx']) {
      assert(!WorkbookLinks.parse(url, true), 'Export URLs and malformed publication links are excluded even with stale confirmation')
    }
    const oldPublicEntry = createHarness()
    oldPublicEntry.data.crosshairWorkbooks = { recent: [{ url: 'https://docs.google.com/spreadsheets/d/e/edit', visitedAt: 1 }] }
    equal((await oldPublicEntry.library.read()).recent.length, 0, 'Invalid e/edit recents from older versions are discarded')
    equal(WorkbookLinks.parse(`${cloud}&ct=123&wdOrigin=recent&wdPreviousSession=temporary`).url, cloud,
      'Cloud links retain document and drive IDs without temporary parameters')
    equal(WorkbookLinks.parse(cloud).key, WorkbookLinks.parse(onedrive).key,
      'Excel cloud and personal OneDrive links identify the same workbook')
    equal(WorkbookLinks.parse(resourceLink, true).key, WorkbookLinks.parse(onedrive).key,
      'OneDrive resid/cid links identify the same workbook as sourcedoc and cloud links')
    equal(WorkbookLinks.parse(resourceLink, true).url, resourceLink,
      'OneDrive resid and cid are preserved in the working reopening URL')
    equal(WorkbookLinks.parse(resourceLink2, true)?.key, WorkbookLinks.parse(resourceLink, true).key,
      'OneDrive doc2 and Doc routes identify the same workbook')
    equal(WorkbookLinks.parse(`${resourceLink2}&access_token=secret&sessionid=temporary#activeCell=C7`, true)?.url, resourceLink2,
      'OneDrive doc2 reopening links preserve document parameters without transient editor data')
    assert(!WorkbookLinks.parse(resourceLink2) && WorkbookLinks.parse(`${resourceLink2}&file=Budget.xlsx`) &&
      !WorkbookLinks.parse(`${resourceLink2}&file=Letter.docx`, true),
      'OneDrive doc2 links still require a confirmed spreadsheet or an explicit workbook filename')
    const legacy = 'https://onedrive.live.com/edit.aspx?resid=0123456789ABCDEF%21123&authkey=%21shared-access'
    const numericCloud = 'https://excel.cloud.microsoft/open/onedrive/?docId=0123456789ABCDEF%21123&driveId=0123456789ABCDEF'
    const legacyLink = WorkbookLinks.parse(legacy, true)
    equal(legacyLink, { key: WorkbookLinks.parse(numericCloud).key, provider: 'excel', url: legacy },
      'Legacy personal OneDrive resource IDs match modern cloud links and retain sharing access')
    assert(!WorkbookLinks.parse(legacy) && WorkbookLinks.parse(`${legacy}&filename=Budget.xlsx`),
      'Generic legacy OneDrive viewers need spreadsheet confirmation or an explicit workbook filename')
    equal(WorkbookLinks.parse(legacy.replace('&authkey=%21shared-access', ''), true).key, legacyLink.key,
      'Private OneDrive links do not require an anonymous authkey')
    const embed = legacy.replace('/edit.aspx', '/embed') + '&em=2'
    equal(WorkbookLinks.parse(embed, true).url, embed, 'Legacy OneDrive embeds preserve embed mode and access')
    equal(WorkbookLinks.parse(`${embed}&access_token=secret&sessionid=temporary#activeCell=C7`, true).url, embed,
      'Legacy reopening URLs omit API access tokens and transient editor state')
    equal(WorkbookLinks.parse(legacy.replace('%21123', '%21s0123456789abcdef0123456789abcdef'), true).key, WorkbookLinks.parse(cloud).key,
      'Legacy GUID-based resource IDs also deduplicate with current OneDrive editors')
    equal(WorkbookLinks.editor('https://wopi.onedrive.com/wopi/files/0123456789ABCDEF!123').key, legacyLink.key,
      'Numeric WOPI document IDs match legacy links regardless of CID letter case')
    for (const url of [legacy.replace('0123456789ABCDEF', 'not-a-drive'), legacy.replace('%21123', '%21invalid'),
      legacy.replace('/edit.aspx', '/download'), `${legacy}&file=Letter.docx`, `${legacy}&filename=Slides.pptx`,
      legacy.replace('onedrive.live.com', 'onedrive.live.com.evil.example')]) {
      assert(!WorkbookLinks.parse(url, true), 'Invalid resource IDs, downloads, unrelated hosts and non-spreadsheets are excluded')
    }
    const legacyTabs = createHarness()
    legacyTabs.add(1, embed, { active: true, title: 'Legacy budget - Excel' }); legacyTabs.ready.add(1)
    await legacyTabs.library.visit(1)
    equal((await legacyTabs.library.read()).recent[0].url, embed, 'Confirmed legacy embeds are saved with their working access link')
    legacyTabs.add(2, numericCloud, { discarded: true })
    legacyTabs.add(3, `${legacy}&filename=Slides.pptx`, { title: 'Slides' })
    const legacyState = await legacyTabs.library.list(0)
    assert(legacyState.open.length === 1 && legacyState.open[0].tabCount === 2,
      'Legacy and current OneDrive tabs deduplicate without listing other Office file types')
    const resourceTabs = createHarness()
    resourceTabs.add(1, onedrive, { active: true }); resourceTabs.ready.add(1)
    await resourceTabs.library.visit(1)
    resourceTabs.tabs.get(1).url = resourceLink
    resourceTabs.tabs.get(1).discarded = true
    const resourceState = await resourceTabs.library.list(0)
    assert(resourceState.open.length === 1 && resourceState.open[0].key === resourceState.recent[0].key,
      'A sleeping OneDrive resid tab appears under Open and matches its saved Recent entry')
    resourceTabs.tabs.get(1).discarded = false
    await resourceTabs.library.visit(1)
    equal((await resourceTabs.library.read()).recent[0].url, resourceLink,
      'Visiting a resid/cid workbook saves its current normal document link')
    resourceTabs.add(2, resourceLink.replace('01234567-89ab-cdef-0123-456789abcdef', 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee'), { active: true })
    resourceTabs.ready.add(2)
    await resourceTabs.library.visit(2)
    const separateResources = await resourceTabs.library.list(0)
    assert(separateResources.open.length === 2 && new Set(separateResources.open.map(item => item.key)).size === 2,
      'Two resid workbooks from the same OneDrive account remain separate Open entries')
    const sleepingResources = createHarness()
    sleepingResources.data.crosshairWorkbooks = { remember: false, recent: [] }
    sleepingResources.add(1, resourceLink, { discarded: true, title: 'Budget.xlsx - Excel' })
    sleepingResources.add(2, resourceLink.replace('01234567-89ab-cdef-0123-456789abcdef', 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee'),
      { discarded: true, title: 'Letter.docx - Word' })
    const sleepingState = await sleepingResources.library.list(0)
    assert(sleepingState.open.length === 1 && sleepingState.open[0].tabId === 1,
      'A sleeping Excel resid tab is recognized by its file name even with recents off, without listing Word documents')
    equal(WorkbookLinks.parse(`${onedrive}&access_token=secret`).url, onedrive, 'OneDrive never retains an editor access token')
    equal(WorkbookLinks.parse(`${sharepoint}&wdPreviousSession=secret`).url, sharepoint, 'SharePoint keeps its document link without session parameters')
    assert(WorkbookLinks.parse('https://example.sharepoint.com/sites/Team/Budget.xlsx?web=1'), 'Direct SharePoint workbook links are recognized')
    equal(WorkbookLinks.parse('https://example.sharepoint.com/sites/Team/Budget.xlsx?web=1').key,
      WorkbookLinks.parse('https://example.sharepoint.com/sites/Team/Budget.xlsx?action=edit').key,
      'SharePoint file identity is independent of viewing options')
    assert(WorkbookLinks.parse('https://example.sharepoint.com/:x:/r/sites/Team/Budget?e=sharing'), 'Excel SharePoint sharing links are recognized')
    const ambiguous = onedrive.replace('&file=Budget.xlsx', '')
    assert(!WorkbookLinks.parse(ambiguous) && WorkbookLinks.parse(ambiguous, true), 'Generic document links require a confirmed workbook')
    const publicLink = 'https://view.officeapps.live.com/op/embed.aspx?src=https%3A%2F%2Fexample.org%2FBudget.xlsx'
    assert(WorkbookLinks.parse(publicLink), 'Public Excel viewer links with stable sources are recognized')
    for (const url of [
      'javascript:alert(1)', 'http://docs.google.com/spreadsheets/d/a/edit',
      'https://docs.google.com.evil.example/spreadsheets/d/a/edit',
      'https://user:password@docs.google.com/spreadsheets/d/a/edit',
      'https://docs.google.com:444/spreadsheets/d/a/edit',
      'https://excel.cloud.microsoft/', 'https://excel.cloud.microsoft/open/onedrive/?docId=one',
      'https://excel.officeapps.live.com/x/_layouts/xlviewerinternal.aspx?WOPISrc=https://example.org/api',
      'https://example.org/wopi/files/123', onedrive.replace('Budget.xlsx', 'Letter.docx'),
      sharepoint.replace('Budget.xlsx', 'Letter.docx'), publicLink.replace('Budget.xlsx', 'Letter.docx'),
      `${publicLink}%3Faccess_token%3Dsecret`,
    ]) assert(!WorkbookLinks.parse(url), `Unsafe, unsupported, or non-workbook URL excluded: ${url}`)
    equal(WorkbookLinks.name('Budget — Excel', WorkbookLinks.parse(cloud)), 'Budget', 'Excel service suffix is omitted from workbook name')
    equal(WorkbookLinks.name('Excel', WorkbookLinks.parse(onedrive)), 'Budget.xlsx', 'A generic page title falls back to the file name')

    const source = 'https://wopi.onedrive.com/wopi/files/0123456789ABCDEF!s0123456789abcdef0123456789abcdef'
    const editor = `https://excel.cloud.microsoft/x/_layouts/xlviewerinternal.aspx?WOPISrc=${encodeURIComponent(source)}&access_token=temporary`
    equal(WorkbookLinks.editor(editor).key, WorkbookLinks.parse(cloud).key, 'Excel editor redirects retain the OneDrive workbook identity')
    assert(!WorkbookLinks.parse(editor) && WorkbookLinks.editor(editor).url === cloud,
      'Editor URLs and access tokens never become saved reopening links')
    equal(WorkbookLinks.editor(`WOPISrc=${encodeURIComponent(source)}&action=edit`).key, WorkbookLinks.parse(cloud).key,
      'Excel frame context can supply the workbook identity independently of its container URL')
    equal(WorkbookLinks.editor('https://example.sharepoint.com/sites/Team/_vti_bin/wopi.ashx/files/01234567-89AB-CDEF-0123-456789ABCDEF').key,
      WorkbookLinks.parse(sharepoint).key, 'SharePoint WOPI identities match normal document links')
    assert(!WorkbookLinks.editor('https://unrelated.example/wopi/files/0123456789ABCDEF!s0123456789abcdef0123456789abcdef'),
      'Unrelated API URLs cannot manufacture Excel reopening links')
    const redirects = createHarness()
    redirects.add(1, onedrive, { active: true, title: 'Budget.xlsx' }); redirects.ready.add(1)
    await redirects.library.visit(1)
    redirects.tabs.get(1).url = editor
    let redirectedState = await redirects.library.list(0)
    assert(redirectedState.open.length === 1 && redirectedState.open[0].key === redirectedState.recent[0].key,
      'An open Excel editor replaces its saved Recent entry in the shared list')
    await redirects.library.open(redirectedState.recent[0].key, 0)
    assert(redirects.created.length === 0 && redirects.updates.at(-1).id === 1,
      'Clicking a recent workbook already open through an editor redirect reuses that tab')
    await redirects.library.visit(1)
    assert((await redirects.library.read()).recent[0].url === onedrive,
      'Editor activation preserves the last working document link')
    redirects.add(2, 'https://excel.cloud.microsoft/workbook', { title: 'Container workbook', active: true })
    redirects.ready.add(2); redirects.contextKeys.set(2, source)
    redirectedState = await redirects.library.list(0)
    assert(redirectedState.open.length === 1 && redirectedState.open[0].tabCount === 2,
      'An embedded Excel workbook is detected and deduplicated using its live frame context')
    redirects.add(3, 'https://excel.cloud.microsoft/x/new-editor-format', { discarded: true, title: 'Sleeping Excel' })
    redirects.add(4, 'https://excel.cloud.microsoft/')
    redirectedState = await redirects.library.list(0)
    assert(redirectedState.open.some(item => item.tabId === 3) && !redirectedState.open.some(item => item.tabId === 4),
      'Sleeping Excel editor tabs appear without treating the Excel home page as a workbook')
    const savedBeforeScan = JSON.stringify(redirects.data)
    await redirects.library.list(0)
    equal(JSON.stringify(redirects.data), savedBeforeScan, 'Detection of redirected Excel tabs does not record extra visits')

    const launchers = createHarness()
    launchers.add(1, 'https://example.org/', { windowId: 7 })
    launchers.add(2, 'https://example.org/', { windowId: 8, incognito: true })
    launchers.add(3, 'https://example.org/', { windowId: undefined })
    const beforeLaunch = JSON.stringify(launchers.data)
    for (const ownerId of [1, 2]) for (const service of WorkbookServices) {
      await launchers.library.openService(service.provider, ownerId)
      equal(launchers.created.at(-1), { url: service.url, windowId: ownerId === 1 ? 7 : 8, active: true },
        'Each service opens in its requesting window rather than the background default window')
      assert([...launchers.tabs.values()].at(-1).incognito === (ownerId === 2),
        'Service tabs inherit the private/normal state of the requesting window')
    }
    const launchesBeforeInvalid = launchers.created.length
    for (const [provider, owner] of [['unknown', 1], ['https://evil.example/', 1],
      ['sheets', undefined], ['sheets', 999], ['sheets', 3]]) {
      let failed = false
      try { await launchers.library.openService(provider, owner) } catch { failed = true }
      assert(failed && launchers.created.length === launchesBeforeInvalid,
        'Invalid services and missing or closed owners cannot fall back to a regular window')
    }
    equal(JSON.stringify(launchers.data), beforeLaunch, 'Service launchers do not save history or alter preferences')

    const h = createHarness(), library = h.library
    equal(await library.read(), { remember: true, recent: [] }, 'Remembering defaults on without needing a migration')
    h.add(1, sheet('alpha'), { active: true, title: 'Alpha - Google Sheets' }); h.ready.add(1)
    await library.visit(1)
    let state = await library.read()
    assert(state.recent.length === 1 && state.recent[0].name === 'Alpha', 'Only a ready active workbook is remembered with its name')
    const stamp = state.recent[0].visitedAt
    await library.visit(1)
    equal((await library.read()).recent[0].visitedAt, stamp, 'Repeated availability signals do not constantly rewrite history')
    h.add(2, sheet('inactive')); h.ready.add(2); await library.visit(2)
    h.add(3, sheet('unready'), { active: true }); await library.visit(3)
    h.add(4, sheet('private'), { active: true, incognito: true, windowId: 4 }); h.ready.add(4); await library.visit(4)
    h.add(5, sheet('sleeping'), { active: true, discarded: true }); h.ready.add(5); await library.visit(5)
    equal((await library.read()).recent.length, 1, 'Inactive, unready, private, and sleeping tabs are not recorded')
    h.add(6, cloud, { active: true }); h.ready.add(6); await library.visit(6)
    h.tabs.get(6).url = onedrive; await library.visit(6)
    state = await library.read()
    assert(state.recent.length === 2 && state.recent[0].url === onedrive, 'Equivalent OneDrive routes update the saved working URL, without a duplicate')
    h.tabs.get(6).url = ambiguous
    await library.visit(6)
    assert((await library.read()).recent[0].url === ambiguous, 'A live Excel context confirms an otherwise ambiguous Doc.aspx link')
    h.add(7, sheet('alpha'), { title: 'Another Alpha', windowId: 2, discarded: true })
    h.add(8, onedrive.replace('Budget.xlsx', 'Letter.docx'))
    h.add(9, 'https://example.sharepoint.com/sites/Team/_layouts/15/Doc.aspx?sourcedoc={FFFFFFFF-FFFF-FFFF-FFFF-FFFFFFFFFFFF}', { discarded: true })
    const beforeList = JSON.stringify(h.data)
    state = await library.list(1)
    assert(state.open[0].current && state.open[0].tabCount === 2 && state.open[0].tabId === 1,
      'Current tab wins deduplication over another window or sleeping copy')
    assert(state.open.some(item => item.key === 'sheets:sleeping'), 'Sleeping workbook tabs remain in the Open list')
    assert(!state.open.some(item => item.tabId === 4 || item.tabId === 8 || item.tabId === 9),
      'Normal Open list excludes private tabs, other document types, and unknown sleeping generic documents')
    equal(JSON.stringify(h.data), beforeList, 'Listing tabs never records visits')
    const privateState = await library.list(4)
    assert(privateState.privateWindow && !privateState.remember && privateState.recent.length === 0 && privateState.open.length === 1,
      'Private list sees only its private open workbook and no normal history')
    let rejected = false
    try { await library.change('clear', null, 4) } catch { rejected = true }
    assert(rejected, 'Private list cannot mutate normal recents')
    await library.open('sheets:alpha', 0)
    assert(h.updates.at(-1).id === 7 && h.focused.at(-1).id === 2 && h.created.length === 0,
      'Selecting an open workbook focuses its existing tab and window, including a sleeping tab')
    await library.open('sheets:alpha', 1)
    assert(h.updates.at(-1).id === 1, 'A current matching workbook is reused before other copies')
    rejected = false
    try { await library.open('https://evil.example/', 0) } catch { rejected = true }
    assert(rejected && h.created.length === 0, 'A caller cannot open arbitrary URLs through the library')
    rejected = false
    try { await library.open('sheets:alpha', 4) } catch { rejected = true }
    assert(rejected, 'A private list cannot open normal-window recents')

    for (let index = 10; index < 23; index++) {
      h.add(index, sheet(`book-${index}`), { active: true }); h.ready.add(index)
      await library.visit(index)
      await new Promise(resolve => setTimeout(resolve, 2))
    }
    state = await library.read()
    assert(state.recent.length === 10 && state.recent[0].key === 'sheets:book-22' && state.recent.at(-1).key === 'sheets:book-13',
      'Recents keep the 10 most recently used distinct workbooks')
    const savedKey = state.recent[0].key
    h.tabs.delete(22)
    let releaseCreate
    h.createGate = new Promise(resolve => { releaseCreate = resolve })
    const firstOpen = library.open(savedKey, 0), secondOpen = library.open(savedKey, 0)
    await tick(); releaseCreate(); await Promise.all([firstOpen, secondOpen]); h.createGate = null
    assert(h.created.length === 1 && h.created[0].url === sheet('book-22') && h.created[0].windowId === 1,
      'Concurrent clicks on a closed recent workbook create one tab in the requesting window')
    const reopened = new WorkbookLibrary(h.api, async () => null, work => work())
    equal(await reopened.read(), await library.read(), 'Recent data survives a new background instance')
    await library.change('remove', savedKey)
    assert(!(await library.read()).recent.some(item => item.key === savedKey), 'Remove deletes one recent without closing its open tab')
    assert([...h.tabs.values()].some(tab => tab.url === sheet('book-22')), 'Remove leaves the workbook tab open')
    equal(h.data.crosshairSettings, { sentinel: true }, 'List mutations leave guide settings untouched')

    let releaseContext
    h.contextGate = new Promise(resolve => { releaseContext = resolve })
    const visiting = library.visit(21)
    await tick()
    await library.change('clear')
    releaseContext(); await visiting; h.contextGate = null
    equal((await library.read()).recent, [], 'Clear invalidates a visit already waiting for workbook readiness')
    h.contextGate = new Promise(resolve => { releaseContext = resolve })
    const stopping = library.visit(21)
    await tick(); await library.change('remember', false); releaseContext(); await stopping; h.contextGate = null
    await library.visit(20)
    equal(await library.read(), { remember: false, recent: [] }, 'Turning Remember off clears data and blocks pending and future visits')
    await library.change('remember', true); await library.visit(20)
    assert((await library.read()).recent.length === 1, 'Turning Remember on permits new genuine visits')
    h.contextGate = new Promise(resolve => { releaseContext = resolve })
    const navigating = library.visit(21)
    await tick(); h.tabs.get(21).url = sheet('different-book'); releaseContext(); await navigating; h.contextGate = null
    assert(!(await library.read()).recent.some(item => item.key === 'sheets:book-21'), 'A response from before navigation cannot remember the wrong document')
    h.data.crosshairWorkbooks = { remember: true, recent: [
      { url: 'javascript:alert(1)', visitedAt: 999 }, { url: sheet('valid'), name: '<img src=x onerror=alert(1)>', visitedAt: 123 },
      { url: sheet('valid'), name: 'duplicate', visitedAt: 122 }, { url: sheet('invalid-time'), visitedAt: 'bad' },
    ] }
    state = await library.read()
    assert(state.recent.length === 1 && state.recent[0].key === 'sheets:valid', 'Stored records are revalidated and deduplicated before use')

    // Both components receive updates from the same local state, not runtime broadcasts.
    window.browser = h.api
    await ExtensionI18n.select('en')
    const one = new WorkbookList(document.getElementById('first'), { tabId: 0 })
    const two = new WorkbookList(document.getElementById('second'), { tabId: 0 })
    one.show(); two.show()
    await until(() => document.querySelectorAll('.workbook-recent .workbook-row').length === 2, 'shared recent rendering')
    const tab = (list, view) => list.mount.querySelector(`[data-workbook-view="${view}"]`)
    const panelFor = (list, view) => list.mount.querySelector(`[data-workbook-panel="${view}"]`)
    const expectView = (list, view) => {
      assert(list.mount.querySelectorAll('[role="tab"][aria-selected="true"]').length === 1 &&
        tab(list, view).getAttribute('aria-selected') === 'true', 'Exactly one workbook tab is selected')
      assert([...list.mount.querySelectorAll('[role="tab"]')].filter(button => button.tabIndex === 0).length === 1 &&
        tab(list, view).tabIndex === 0, 'Only the selected workbook tab is in the Tab key sequence')
      assert([...list.mount.querySelectorAll('[role="tabpanel"]')].filter(panel => !panel.hidden).length === 1 &&
        !panelFor(list, view).hidden, 'Only the selected workbook panel is visible')
      assert(tab(list, view).getAttribute('aria-controls') === panelFor(list, view).id &&
        panelFor(list, view).getAttribute('aria-labelledby') === tab(list, view).id,
        'Each workbook tab and panel have reciprocal accessible labels')
    }
    expectView(one, 'recent'); expectView(two, 'recent')
    equal([...one.mount.querySelectorAll('[role="tab"]')].map(button => button.textContent), ['Recent', 'Open', 'Services'],
      'The library uses short, clear tab names')
    const ids = [...document.querySelectorAll('.workbook-library [id]')].map(element => element.id)
    assert(new Set(ids).size === ids.length, 'Multiple workbook lists never duplicate tab or panel IDs')
    tab(one, 'services').click(); expectView(one, 'services')
    assert([...one.mount.querySelectorAll('.services strong')].map(name => name.textContent).join('|') ===
      'CryptPad|Excel|Google Sheets|ONLYOFFICE|WPS Sheets|Zoho Sheet' && panelFor(one, 'services').contains(one.mount.querySelector('.services')),
      'All six service launchers appear alphabetically in their own tab')
    for (const [key, expected] of [['ArrowRight', 'recent'], ['End', 'services'], ['ArrowLeft', 'open'], ['Home', 'recent']]) {
      one.mount.querySelector('[role="tab"][aria-selected="true"]').dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }))
      expectView(one, expected)
      assert(document.activeElement === tab(one, expected), 'Arrow, Home and End navigation moves focus with the selected tab')
    }
    tab(one, 'recent').click(); tab(two, 'recent').click()
    expectView(one, 'recent')
    await one.refresh(); expectView(one, 'recent')
    one.show(false); one.show(); expectView(one, 'recent')
    assert(!document.querySelector('.workbook-recent .workbook-label img') && document.querySelector('.workbook-recent strong').textContent.startsWith('<img'),
      'Workbook names are text, never interpreted as HTML')
    const remove = document.querySelector('#first .workbook-recent .workbook-remove')
    remove.focus(); remove.click()
    await until(() => !document.querySelector('#second .workbook-recent .workbook-row'), 'second list updates after removal')
    expectView(two, 'recent')
    assert(!one.busy && !document.getElementById('first').querySelector('.workbook-error').textContent,
      'Remove completes cleanly and updates the shared interface')
    one.remember.click()
    await until(() => !two.remember.checked, 'Remember updates the other view')
    assert(!two.mount.querySelector('.workbook-recent-empty').hidden, 'Empty state explains that remembering is off')
    const privateMount = document.createElement('div'); document.body.append(privateMount)
    let privateOpens = 0
    const privateList = new WorkbookList(privateMount, { tabId: 4, onOpen: () => { privateOpens++ } }); privateList.show()
    await until(() => !privateMount.querySelector('.workbook-private').hidden, 'private interface')
    expectView(privateList, 'recent')
    tab(privateList, 'recent').click(); expectView(privateList, 'recent')
    assert(privateMount.querySelector('.workbook-history').hidden && privateMount.querySelectorAll('.workbook-remove').length === 0,
      'Private interface has neither history controls nor remove actions')
    tab(privateList, 'services').click()
    assert(!panelFor(privateList, 'services').hidden && privateMount.querySelectorAll('.services a').length === 6,
      'Private browsing can still use the Services tab')
    const beforeServiceClicks = JSON.stringify(h.data)
    for (const list of [one, privateList]) for (const [index, link] of [...list.mount.querySelectorAll('.services a')].entries()) {
      const count = h.created.length
      const click = new MouseEvent('click', { bubbles: true, cancelable: true, button: 0 })
      assert(!link.dispatchEvent(click), 'Service clicks cancel the browser default navigation')
      await until(() => !list.busy && h.created.length === count + 1, 'service launcher completion')
      equal(h.created.at(-1), { url: WorkbookServices[index].url, windowId: list === one ? 1 : 4, active: true },
        'Normal and private service buttons use their owning tab window')
    }
    const privateLink = privateMount.querySelector('.services a')
    const privateOpensBeforeModifiers = privateOpens
    for (const detail of [{ type: 'click', button: 0, ctrlKey: true }, { type: 'click', button: 0, metaKey: true },
      { type: 'auxclick', button: 1 }]) {
      const count = h.created.length
      const click = new MouseEvent(detail.type, { ...detail, bubbles: true, cancelable: true })
      assert(!privateLink.dispatchEvent(click), 'Modified and middle service clicks also cancel default navigation')
      await until(() => !privateList.busy && h.created.length === count + 1, 'background service tab')
      equal(h.created.at(-1), { url: WorkbookServices[0].url, windowId: 4, active: false },
        'Ctrl, Cmd, and middle clicks keep background service tabs in the private window')
    }
    assert(privateOpens === privateOpensBeforeModifiers, 'Background-tab service clicks keep the controls open')
    privateLink.href = 'https://evil.example/'
    const beforeBusyClick = h.created.length
    h.createGate = new Promise(resolve => { releaseCreate = resolve })
    privateLink.click()
    const duplicate = new MouseEvent('click', { bubbles: true, cancelable: true })
    assert(!privateLink.dispatchEvent(duplicate), 'A busy service button still prevents normal-window navigation')
    releaseCreate(); h.createGate = null
    await until(() => !privateList.busy, 'busy service completion')
    assert(h.created.length === beforeBusyClick + 1 && h.created.at(-1).url === WorkbookServices[0].url,
      'Busy clicks open only one approved destination, independent of the link href')
    h.rejectCreate = true
    privateLink.click()
    await until(() => !privateList.busy && !privateList.error.hidden, 'service opening failure feedback')
    assert(privateList.error.textContent.includes('could not open a tab') && h.created.length === beforeBusyClick + 1,
      'A failed service launch shows an error without a regular-window fallback')
    h.rejectCreate = false
    equal(JSON.stringify(h.data), beforeServiceClicks, 'Service clicks leave history and guide settings untouched')
    tab(one, 'open').click()
    h.rejectOpen = true
    one.mount.querySelector('.workbook-open-button').click()
    await until(() => !one.error.hidden && !one.busy, 'opening failure feedback')
    assert(one.error.textContent.includes('could not switch'), 'A failed open retains an actionable error after refreshing')
    h.rejectOpen = false
    one.mount.querySelector('.workbook-refresh').click()
    await until(() => one.error.hidden, 'refresh clears an old error')
    one.show(false); two.show(false); privateList.show(false)

    // Real popup and panel markup use the same component and preserve settings navigation.
    h.add(900, docspace, { title: 'Budget.xlsx — ONLYOFFICE DocSpace', discarded: true })
    h.add(901, cryptpad, { title: 'Budget — CryptPad', discarded: true })
    h.add(902, zoho, { title: 'Budget — Zoho Sheet', discarded: true })
    h.add(903, wps, { title: 'Budget.xlsx - WPS Sheets', discarded: true })
    window.workbookHarness = h
    const settings = CrosshairSettings.defaults()
    const current = { bookKey: 'book-ui', bookName: 'UI workbook', tabKey: 'worksheet-ui', tabName: 'Sheet UI' }
    window.workbookRequest = async message => {
      if (message.type.startsWith('workbooks:')) return h.request(message)
      if (message.type === 'settings:get') return { ok: true, state: settings }
      if (message.type === 'context:get') return { ok: true, context: current }
      if (message.type === 'panel:open') return { ok: true, opened: false, idleState: h.idleState ?? 'default' }
      if (message.type === 'preview:hover') return { ok: true }
      throw new Error(`Unexpected UI message: ${message.type}`)
    }
    const makePage = async (name, owner) => {
      const markup = await (await fetch(`../pages/${name}.html`)).text()
      const base = new URL('../pages/', location.href).href
      const frame = document.createElement('iframe')
      const host = name === 'panel' ? new PanelTestHost(frame) : null
      const loaded = new Promise(resolve => { frame.onload = resolve })
      frame.srcdoc = markup.replace('<head>', `<head><base href="${base}"><script>(${installWorkbookPageMock})(${owner},${name === 'panel'})<\/script>`)
      document.body.append(frame); await loaded
      if (host) await host.ready
      return { frame, doc: frame.contentDocument, win: frame.contentWindow, host }
    }
    const idleCatalog = await (await fetch('../_locales/en/messages.json')).json()
    for (const state of ['update', 'install', 'loading', 'default']) {
      h.idleState = state
      const idle = await makePage('start', 0)
      const titleKey = ['update', 'install'].includes(state) ? 'start_reload_title' : state === 'loading' ? 'start_loading_title' : 'start_title'
      const descriptionKey = state === 'update' ? 'start_reload_description' : state === 'install' ? 'start_install_description' : state === 'loading' ? 'start_loading_description' : 'start_description'
      const reconnect = ['update', 'install'].includes(state)
      await until(() => idle.doc.querySelector('h1')?.dataset.i18n === titleKey && idle.doc.querySelector('.workbook-tabs'), `idle ${state} message`)
      assert(idle.doc.querySelector('h1').textContent === idleCatalog[titleKey].message &&
        idle.doc.querySelector('.description').textContent === idleCatalog[descriptionKey].message &&
        idle.doc.querySelector('.hint').textContent === (reconnect ? idleCatalog.start_reload_hint.message : ''),
        `The real idle popup explains ${state} without changing workbook navigation`)
      const card = idle.doc.getElementById('idle-status')
      const button = idle.doc.getElementById('refresh-tab')
      assert(card.nextElementSibling.id === 'workbooks' && card.contains(button) &&
        card.contains(idle.doc.querySelector('.hint')) && card.contains(idle.doc.getElementById('refresh-tab-error')) &&
        card.getAttribute('aria-labelledby') === idle.doc.querySelector('h1').id,
        `All ${state} information and feedback stays in one named card above the workbook tabs`)
      assert(button.hidden === !reconnect && button.disabled === !reconnect && !idle.win.closedByList && !h.reloadRequests.length &&
        idle.doc.querySelector('.hint').hidden === !reconnect,
        `The ${state} state only offers refresh when a reconnection is needed`)
      assert((idle.win.getComputedStyle(idle.doc.querySelector('[data-status-icon="attention"]')).display !== 'none') === reconnect &&
        (idle.win.getComputedStyle(idle.doc.querySelector('[data-status-icon="info"]')).display !== 'none') === !reconnect,
        `The ${state} card shows an appropriate decorative state icon`)
      if (reconnect) {
        const description = idle.doc.querySelector('.description').getBoundingClientRect()
        const action = button.getBoundingClientRect()
        const range = idle.doc.createRange()
        range.selectNodeContents(button)
        assert(action.left >= description.right + 8 && range.getClientRects().length === 2,
          'Refresh sits to the right of the description with an English label on two lines')
      } else {
        button.dispatchEvent(new idle.win.Event('click'))
        await tick()
        assert(!h.reloadRequests.length, 'Loading and unsupported states cannot invoke the hidden refresh action')
      }
      idle.frame.remove()
    }
    h.idleState = 'default'
    const panel = await makePage('panel', 1)
    assert(!panel.win.browser.tabs, 'Embedded-panel fixture uses Firefox\'s restricted API surface')
    await until(() => panel.doc.querySelector('[data-activate-scope=global]')?.checked, 'panel scope ready')
    panel.doc.getElementById('scope-book').click()
    panel.doc.getElementById('guide-tab-selected').click()
    panel.doc.getElementById('workbooks-show').click()
    await until(() => panel.doc.querySelector('.workbook-open .workbook-row'), 'panel shared list')
    const panelTabs = [...panel.doc.querySelectorAll('[data-workbook-view]')]
    panelTabs.find(button => button.dataset.workbookView === 'services').click()
    assert(!panel.doc.querySelector('[data-workbook-panel="services"]').hidden && panel.doc.querySelectorAll('.services a').length === 6,
      'The floating settings panel offers the same Services tab as the toolbar window')
    panelTabs.find(button => button.dataset.workbookView === 'open').click()
    assert(panel.doc.getElementById('settings-view').hidden && !panel.doc.getElementById('workbooks-view').hidden,
      'Recent / Open replaces the settings view without leaving the panel')
    assert(panel.doc.activeElement.id === 'workbooks-title', 'List navigation focuses its heading')
    const panelState = (open, visible) => panel.host.post({ open, visible })
    panelState(true, true)
    await tick()
    panel.doc.getElementById('scope-book').click()
    panelState(true, false)
    panelState(true, true)
    await tick()
    assert(!panel.doc.getElementById('workbooks-view').hidden,
      'Temporarily hiding an open panel preserves Recent / Open')
    panel.doc.getElementById('panel-scroll').scrollTop = 64
    panelState(false, false)
    panelState(true, true)
    await tick()
    assert(!panel.doc.getElementById('settings-view').hidden && panel.doc.getElementById('workbooks-view').hidden,
      'Closing and reopening Recent / Open returns to settings')
    assert(panel.doc.getElementById('scope-global').getAttribute('aria-pressed') === 'true' &&
      panel.doc.getElementById('guide-tab-selected').getAttribute('aria-selected') === 'true',
      'Reopening selects the active scope and preserves the Selected guide tab')
    assert(panel.doc.getElementById('panel-scroll').scrollTop === 0,
      'Returning from a closed list starts at the settings controls')
    panel.doc.getElementById('workbooks-show').click()
    assert(panel.doc.getElementById('workbooks-back').getBoundingClientRect().height >= 36,
      'Back to settings uses a full-sized navigation button')
    panel.doc.getElementById('workbooks-back').click()
    assert(panel.doc.getElementById('scope-global').getAttribute('aria-pressed') === 'true' &&
      panel.doc.getElementById('guide-tab-selected').getAttribute('aria-selected') === 'true', 'Back preserves the edited scope and Selected guide tab')
    assert(panel.doc.activeElement.id === 'workbooks-show', 'Back returns keyboard focus to the list button')
    panel.doc.getElementById('workbooks-show').click()
    panel.doc.querySelector('.workbook-open-button').click()
    await until(() => panel.doc.getElementById('workbooks-view').hidden, 'opening from panel returns its view to settings')
    h.idleState = 'update'
    const popup = await makePage('start', 0)
    await until(() => popup.doc.querySelector('.workbook-open .workbook-row'), 'popup shared list')
    h.idleState = 'default'
    const refreshTab = popup.doc.getElementById('refresh-tab')
    assert(!refreshTab.hidden && !refreshTab.disabled && !h.reloadRequests.length &&
      refreshTab.previousElementSibling.classList.contains('description'),
      'The refresh action accompanies the status description and never reloads automatically')
    const reloadData = JSON.stringify(h.data)
    h.rejectReload = true
    refreshTab.click()
    await until(() => !popup.doc.getElementById('refresh-tab-error').hidden && !refreshTab.disabled, 'reload failure feedback')
    assert(!popup.win.closedByList && !h.reloaded.length && popup.doc.getElementById('refresh-tab-error').getAttribute('role') === 'alert',
      'A failed reload leaves the popup open with accessible feedback and an enabled retry')
    h.rejectReload = false
    let finishReload
    h.reloadGate = new Promise(resolve => { finishReload = resolve })
    const reloadAttempts = h.reloadRequests.length
    popup.win.browser.tabs.query = async () => [h.tabs.get(4)]
    refreshTab.click(); refreshTab.click()
    await tick()
    assert(refreshTab.disabled && h.reloadRequests.length === reloadAttempts + 1 && !popup.win.closedByList,
      'Double clicks issue one reload and the popup waits for the browser to accept it')
    finishReload(); h.reloadGate = null
    await until(() => popup.win.closedByList, 'popup closes after reload')
    equal(h.reloaded, [0], 'Refresh targets the popup owner even if the active tab changes')
    assert(popup.doc.getElementById('refresh-tab-error').hidden && JSON.stringify(h.data) === reloadData,
      'A successful retry clears the error and preserves local settings and recents')
    popup.win.closedByList = false
    await until(() => [...popup.doc.querySelectorAll('.workbook-icon img')].every(image => image.complete && image.naturalWidth > 0), 'bundled service icons')
    assert(popup.doc.querySelector('.workbook-sheets img').src.endsWith('/sheets.svg') &&
      popup.doc.querySelector('.workbook-excel img').src.endsWith('/excel.svg'), 'Sheets and Excel use distinct recognizable local service symbols')
    assert(popup.doc.querySelector('.workbook-onlyoffice img').src.endsWith('/onlyoffice.ico') &&
      popup.doc.querySelector('.workbook-onlyoffice').closest('.workbook-row').textContent.includes('ONLYOFFICE'),
      'ONLYOFFICE workbooks have their own bundled symbol and service label')
    equal(popup.doc.querySelector('.service-icon.onlyoffice').closest('a').href,
      'https://www.onlyoffice.com/signup', 'The ONLYOFFICE service launcher opens the public account page rather than a fixed tenant')
    assert(popup.doc.querySelector('.workbook-cryptpad img').src.endsWith('/cryptpad.png'), 'CryptPad workbooks use their bundled spreadsheet favicon')
    equal(popup.doc.querySelector('.service-icon.cryptpad').closest('a').href, 'https://cryptpad.fr/drive/',
      'The CryptPad launcher opens CryptDrive')
    assert(popup.doc.querySelector('.workbook-zoho img').src.endsWith('/zoho.ico') &&
      popup.doc.querySelector('.workbook-zoho').closest('.workbook-row').textContent.includes('Zoho Sheet'),
      'Published Zoho workbooks use their own bundled symbol and service label')
    equal(popup.doc.querySelector('.service-icon.zoho').closest('a').href, 'https://sheet.zoho.com/',
      'The Zoho service launcher uses the general service URL')
    assert(popup.doc.querySelector('.workbook-wps img').src.endsWith('/wps.png'), 'WPS workbooks use their bundled spreadsheet tab icon')
    equal(popup.doc.querySelector('.service-icon.wps').closest('a').href, 'https://drive.wps.com/', 'The WPS service launcher opens WPS Cloud')
    equal([...popup.doc.querySelectorAll('.workbook-open-button')].map(node => node.dataset.key).sort(),
      [...panel.doc.querySelectorAll('.workbook-open-button')].map(node => node.dataset.key).sort(), 'Popup and settings show the same open workbooks')
    assert(popup.doc.body.getBoundingClientRect().width === 340 && popup.doc.body.getBoundingClientRect().height === 600,
      'The popup uses its full native height while keeping its fixed width')
    popup.doc.querySelector('[data-workbook-view="open"]').click()
    assert(popup.doc.querySelector('main').scrollHeight > popup.doc.querySelector('main').clientHeight,
      'Long popup contents scroll within the main area')
    popup.frame.style.height = '420px'
    await until(() => popup.doc.body.getBoundingClientRect().height === 420, 'popup fits the smaller available height')
    assert(popup.doc.querySelector('footer').getBoundingClientRect().bottom <= 420,
      'The footer remains visible when the browser provides less than maximum height')
    popup.frame.style.height = '900px'
    await until(() => popup.doc.body.getBoundingClientRect().height === 600, 'popup returns to its maximum height')
    popup.doc.querySelector('.workbook-open-button').click()
    await until(() => popup.win.closedByList, 'popup closes after switching workbooks')
    const privatePanel = await makePage('panel', 4)
    await until(() => privatePanel.doc.querySelector('[data-activate-scope=global]')?.checked, 'private panel ready')
    privatePanel.doc.getElementById('workbooks-show').click()
    await until(() => !privatePanel.doc.querySelector('.workbook-private').hidden, 'private panel library')
    privatePanel.doc.querySelector('[data-workbook-view="services"]').click()
    const beforePrivatePanel = h.created.length
    privatePanel.doc.querySelector('.service-icon.excel').closest('a').click()
    await until(() => h.created.length === beforePrivatePanel + 1 && privatePanel.doc.getElementById('workbooks-view').hidden,
      'private embedded panel service launch')
    equal(h.created.at(-1), { url: 'https://excel.cloud.microsoft/', windowId: 4, active: true },
      'The real embedded panel preserves its private window without access to the tabs API')
    h.idleState = 'update'
    const privatePopup = await makePage('start', 4)
    await until(() => privatePopup.doc.querySelector('.workbook-private')?.hidden === false, 'private toolbar popup library')
    h.idleState = 'default'
    privatePopup.doc.getElementById('refresh-tab').click()
    await until(() => privatePopup.win.closedByList, 'private popup closes after reload')
    assert(h.reloaded.at(-1) === 4 && h.tabs.get(4).incognito, 'Refresh reloads the owning private tab without crossing into a regular window')
    privatePopup.win.closedByList = false
    privatePopup.doc.querySelector('[data-workbook-view="services"]').click()
    const beforePrivatePopup = h.created.length
    privatePopup.doc.querySelector('.service-icon.sheets').closest('a').click()
    await until(() => h.created.length === beforePrivatePopup + 1 && privatePopup.win.closedByList, 'private popup service launch')
    equal(h.created.at(-1), { url: 'https://docs.google.com/spreadsheets/', windowId: 4, active: true },
      'The real toolbar popup opens a service in its private window and closes after success')
    h.add(990, 'https://example.org/')
    h.idleState = 'update'
    const closedPopup = await makePage('start', 990)
    await until(() => !closedPopup.doc.getElementById('refresh-tab').disabled, 'closed-owner popup ready')
    h.idleState = 'default'
    h.tabs.delete(990)
    closedPopup.win.browser.tabs.query = async () => [h.tabs.get(0)]
    const reloadsBeforeClose = h.reloaded.length
    closedPopup.doc.getElementById('refresh-tab').click()
    await until(() => !closedPopup.doc.getElementById('refresh-tab-error').hidden, 'closed owner reload error')
    assert(h.reloaded.length === reloadsBeforeClose && !closedPopup.win.closedByList,
      'A closed owner fails visibly rather than reloading a different tab')
    document.getElementById('results').textContent = `PASS: ${assertions} assertions`
    document.title = 'PASS'
  } catch (error) {
    document.getElementById('results').textContent = `FAIL: ${error.message}\n${error.stack}`
    document.title = 'FAIL'
  }
})()
