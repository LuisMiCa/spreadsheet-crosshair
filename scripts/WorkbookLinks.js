// Document links are separate from the editor's WOPI settings identifiers.
class WorkbookLinks {
  static transient = /^(?:access_token(?:_ttl)?|wdPreviousSession(?:Src)?|wdOrigin|ct|session(?:id)?|correlationid|requestid)$/i

  static parse(value, confirmed = false) {
    if (typeof value !== 'string' || value.length > 8192) return null
    let url
    try { url = new URL(value) } catch { return null }
    if (url.protocol !== 'https:' || url.username || url.password || url.port) return null
    const host = url.hostname.toLowerCase()
    const parameter = name => [...url.searchParams].find(([key]) => key.toLowerCase() === name.toLowerCase())?.[1]
    const spreadsheetFile = value => /\.(xlsx?|xlsm|xlsb)$/i.test(value ?? '')
    const guid = value => /^[{]?[\da-f]{8}-?[\da-f]{4}-?[\da-f]{4}-?[\da-f]{4}-?[\da-f]{12}[}]?$/i.test(value ?? '')
      ? value.replace(/[{}-]/g, '').toLowerCase() : null
    const build = names => {
      const clean = new URL(url.origin + url.pathname)
      for (const name of names) { const value = parameter(name); if (value) clean.searchParams.set(name, value) }
      return clean.href
    }
    let key, provider, clean
    if (host === 'docs.google.com') {
      // Published IDs are not internal file IDs. In particular, /d/e/... must
      // never become /d/e/edit or collide with other published workbooks.
      const published = url.pathname.match(/^\/spreadsheets\/d\/e\/([\w-]+)\/pubhtml\/?$/)
      const sheet = url.pathname.match(/^\/spreadsheets\/(?:u\/(\d+)\/)?d\/(?!e(?:\/|$))([\w-]+)(?:\/(edit|view|preview|htmlview|pubhtml))?\/?$/)
      if (!published && !sheet) return null
      const id = published?.[1] ?? sheet[2]
      const mode = published ? 'pubhtml' : sheet[3] ?? 'edit'
      const publishedView = mode === 'pubhtml'
      const document = new URL(`https://docs.google.com/spreadsheets/d/${published ? 'e/' : ''}${id}/${mode}`)
      for (const name of ['authuser', 'resourcekey', ...(publishedView ? ['gid', 'single', 'range', 'headers', 'widget'] : [])]) {
        const value = parameter(name) ?? (name === 'authuser' ? sheet?.[1] : null)
        if (value) document.searchParams.set(name, value)
      }
      return { key: `sheets:${publishedView ? 'published:' : ''}${id}`, provider: 'sheets', url: document.href }
    }
    const cryptpad = this.cryptpad(url.href)
    const wps = WpsLinks.parse(value, confirmed)
    if (wps) return wps
    const zoho = ZohoLinks.parse(value, confirmed)
    if (zoho) {
      provider = 'zoho'
      key = zoho.key
      clean = zoho.url
    } else if (cryptpad?.version === 3) {
      provider = 'cryptpad'
      key = `cryptpad:${url.origin}:channel:${cryptpad.channel}`
      clean = cryptpad.url
    } else if (this.onlyofficeHost(url.href) && /^\/doceditor\/?$/i.test(url.pathname)) {
      const id = parameter('fileId')
      if (!id || !/^\d{1,32}$/.test(id)) return null
      // DocSpace's editor route can also open documents and presentations.
      if (!confirmed && !/\.(xlsx?|xlsm|xlsb|ods|csv|tsv|ots)$/i.test(parameter('fileName') ?? '')) return null
      provider = 'onlyoffice'
      key = `onlyoffice:${url.origin}:file:${id}`
      const document = new URL(`${url.origin}/doceditor`)
      document.searchParams.set('fileId', id)
      // DocSpace redirects shared files to /doceditor?fileId=...&share=... .
      // The share key is part of the reopening link, not an editor session.
      const share = parameter('share')
      if (share && share.length > 2048) return null
      if (share) document.searchParams.set('share', share)
      if (parameter('action')?.toLowerCase() === 'view') document.searchParams.set('action', 'view')
      clean = document.href
    } else if (host === 'excel.cloud.microsoft' && /^\/open\/onedrive\/?$/i.test(url.pathname)) {
      const doc = parameter('docId'), drive = parameter('driveId')
      if (!doc || !drive || doc.length > 512 || drive.length > 256) return null
      const file = guid(doc.replace(/^[^!]+!s?/i, ''))
      provider = 'excel'
      const item = doc.replace(/^([\da-f]{16})!(\d+)$/i, (_match, cid, id) => `${cid.toLowerCase()}!${id}`)
      key = `excel:onedrive:${drive.toLowerCase()}:${file ?? item}`
      clean = build(['docId', 'driveId'])
    } else if (host === 'onedrive.live.com' && /^\/(?:(?:edit|view)\.aspx|embed)\/?$/i.test(url.pathname)) {
      const resource = parameter('resid')
      const item = resource?.match(/^([\da-f]{16})!(s?[\da-f-]{32,36}|\d+)$/i)
      const name = parameter('file') ?? parameter('filename')
      // OneDrive embeds and legacy viewers also open Word/PowerPoint files.
      if (!item || resource.length > 512 || (name ? !spreadsheetFile(name) : !confirmed)) return null
      const file = guid(item[2].replace(/^s/i, ''))
      if (!file && !/^\d+$/.test(item[2])) return null
      provider = 'excel'
      const drive = item[1].toLowerCase()
      key = `excel:onedrive:${drive}:${file ?? `${drive}!${item[2]}`}`
      clean = build(['resid', 'authkey', 'cid', 'file', 'filename', 'em'])
    } else if (host === 'onedrive.live.com' && /\/_layouts\/15\/Doc2?\.aspx$/i.test(url.pathname)) {
      const drive = url.pathname.match(/^\/personal\/([\da-f]+)\//i)?.[1]
      const file = guid(parameter('sourcedoc')) ?? guid(parameter('resid'))
      if (!drive || !file || (parameter('file') ? !spreadsheetFile(parameter('file')) : !confirmed)) return null
      provider = 'excel'
      key = `excel:onedrive:${drive.toLowerCase()}:${file}`
      clean = build(['sourcedoc', 'resid', 'cid', 'file', 'action', 'mobileredirect', 'web', 'authkey'])
    } else if (host.endsWith('.sharepoint.com') &&
      (guid(parameter('sourcedoc')) || /\.(xlsx?|xlsm|xlsb)$/i.test(url.pathname) || /^\/:x:\//i.test(url.pathname))) {
      provider = 'excel'
      const file = guid(parameter('sourcedoc'))
      if (file) {
        if (parameter('file') ? !spreadsheetFile(parameter('file')) : !confirmed && !/^\/:x:\//i.test(url.pathname)) return null
        clean = build(['sourcedoc', 'file', 'action', 'mobileredirect', 'web'])
        key = `excel:sharepoint:${host}:${file}`
      } else {
        if ([...url.searchParams.keys()].some(name => /^access_token(?:_ttl)?$/i.test(name))) return null
        for (const name of [...url.searchParams.keys()]) if (this.transient.test(name)) url.searchParams.delete(name)
        url.hash = ''
        clean = url.href
        key = `excel:sharepoint:${url.origin}${url.pathname}`
      }
    } else if (host.endsWith('.officeapps.live.com') && /^\/op\/(?:view|embed)\.aspx$/i.test(url.pathname)) {
      const source = parameter('src')
      let file
      try { file = new URL(source) } catch { return null }
      // Signed download URLs expire; only keep public, parameter-free sources.
      if (file.protocol !== 'https:' || file.username || file.password || file.search || file.hash || !spreadsheetFile(file.pathname)) return null
      provider = 'excel'
      key = `excel:public:${file.href}`
      clean = build(['src'])
    } else return null
    return { key, provider, url: clean }
  }

  static name(title, link) {
    const text = typeof title === 'string'
      ? title.replace(/\s*[-–—]\s*(Google Sheets|Excel(?: Online| for the web)?|OneDrive|ONLYOFFICE(?:\s+DocSpace)?|CryptPad|Zoho (?:Sheet|WorkDrive)|WPS(?:\s+(?:Office|Sheets|Spreadsheet))?)\s*$/i, '').trim() : ''
    if (text && !/^(?:Excel|Microsoft Excel|OneDrive|ONLYOFFICE(?:\s+DocSpace)?|CryptPad|Zoho (?:Sheet|WorkDrive)|WPS(?:\s+(?:Office|Sheets|Spreadsheet))?)$/i.test(text)) return text.slice(0, 200)
    const params = link.url ? new URL(link.url).searchParams : null
    const file = params?.get('file') || params?.get('filename')
    return (file || (link.provider === 'sheets' ? 'Google spreadsheet'
      : link.provider === 'onlyoffice' ? 'ONLYOFFICE workbook'
      : link.provider === 'cryptpad' ? 'CryptPad spreadsheet'
      : link.provider === 'zoho' ? 'Zoho spreadsheet'
      : link.provider === 'wps' ? 'WPS spreadsheet' : 'Excel workbook')).slice(0, 200)
  }

  static cryptpadHost(value, editorOnly = false) {
    let url
    try { url = new URL(value) } catch { return false }
    if (url.protocol !== 'https:' || url.username || url.password || url.port) return false
    if (editorOnly) return ['cryptpad.fr', 'sandbox.cryptpad.info'].includes(url.hostname) &&
      /^\/common\/onlyoffice\/dist\/[^/]+\/web-apps\/apps\/spreadsheeteditor\/main\//.test(url.pathname)
    return url.hostname === 'cryptpad.fr' && /^\/sheet\/?$/.test(url.pathname)
  }

  // v3 is CryptPad's hidden-hash format: it contains a channel ID, not keys.
  // v0-v2 links are recognized only for open tabs and opaque settings IDs.
  static cryptpad(value) {
    if (typeof value !== 'string' || value.length > 8192 || !this.cryptpadHost(value)) return null
    const url = new URL(value)
    let hash
    try { hash = decodeURIComponent(url.hash.slice(1)) } catch { return null }
    let match = hash.match(/^\/([23])\/sheet\/(edit|view)\/([A-Za-z0-9+_=-]+)\/(.*)$/)
    if (match) {
      const version = Number(match[1]), mode = match[2], id = match[3]
      if (version === 3 ? !/^[\da-f]{32}$/i.test(id) : !/^[A-Za-z0-9+_-]{20,128}={0,2}$/.test(id)) return null
      const password = match[4].split('/').includes('p') ? 'p/' : ''
      return { version, channel: version === 3 ? id.toLowerCase() : null,
        url: `${url.origin}/sheet/#/${version}/sheet/${mode}/${version === 3 ? id.toLowerCase() : id}/${password}` }
    }
    match = hash.match(/^\/1\/(edit|view)\/([A-Za-z0-9+_-]{16,64})\/([A-Za-z0-9+_-]{20,128}={0,2})\/(.*)$/)
    if (match) return { version: 1, channel: null,
      url: `${url.origin}/sheet/#/1/${match[1]}/${match[2]}/${match[3]}/${match[4].split('/').includes('p') ? 'p/' : ''}` }
    if (/^[\da-f]{32}[A-Za-z0-9+/=_-]{24}$/i.test(hash)) return { version: 0, channel: null, url: `${url.origin}/sheet/#${hash}` }
    return null
  }

  static async cryptpadKey(value) {
    const document = this.cryptpad(value)
    if (!document) return null
    if (document.version === 3) return `cryptpad:${new URL(document.url).origin}:channel:${document.channel}`
    const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(document.url))
    return `cryptpad:sha256:${Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('')}`
  }

  static onlyofficeHost(value, editorOnly = false) {
    let url
    try { url = new URL(value) } catch { return false }
    if (url.protocol !== 'https:' || url.username || url.password || url.port) return false
    if (url.hostname !== 'onlyoffice.com' && !url.hostname.endsWith('.onlyoffice.com')) return false
    return !editorOnly || /\/web-apps\/apps\/spreadsheeteditor\/main\//i.test(url.pathname)
  }

  static excelHost(value, editorOnly = false) {
    let url
    try { url = new URL(value) } catch { return false }
    if (url.protocol !== 'https:' || url.username || url.password || url.port) return false
    const editorHost = url.hostname === 'excel.cloud.microsoft' || url.hostname.endsWith('.officeapps.live.com')
    return editorOnly ? editorHost && /^\/x\//i.test(url.pathname)
      : editorHost || url.hostname === 'onedrive.live.com' || url.hostname.endsWith('.sharepoint.com')
  }

  // Extract a document identity from an Excel editor or its WOPI source. The
  // API/editor URL itself is never returned as a link for reopening a file.
  static editor(value) {
    if (typeof value !== 'string' || value.length > 8192) return null
    let url
    try { url = new URL(value) } catch {
      const source = [...new URLSearchParams(value)].find(([name]) => name.toLowerCase() === 'wopisrc')?.[1]
      try { url = new URL(source) } catch { return null }
    }
    if (url.protocol !== 'https:' || url.username || url.password || url.port) return null
    if (this.excelHost(url.href, true)) {
      const source = [...url.searchParams].find(([name]) => name.toLowerCase() === 'wopisrc')?.[1]
      try { url = new URL(source) } catch { return null }
    }
    if (url.protocol !== 'https:' || url.username || url.password || url.port) return null
    let pathname
    try { pathname = decodeURIComponent(url.pathname) } catch { return null }
    if (url.hostname === 'wopi.onedrive.com' || url.hostname.endsWith('.wopi.onedrive.com')) {
      const document = pathname.match(/\/(?:files|items)\/([\da-f]{16})!(s?(?:[\da-f]{32}|[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12})|\d+)(?:\/|$)/i)
      if (!document) return null
      const link = new URL('https://excel.cloud.microsoft/open/onedrive/')
      link.searchParams.set('docId', `${document[1]}!${document[2]}`)
      link.searchParams.set('driveId', document[1])
      return this.parse(link.href)
    }
    if (url.hostname.endsWith('.sharepoint.com')) {
      const document = pathname.match(/^(.*?)\/_vti_bin\/wopi\.ashx\/files\/([{]?[\da-f]{8}-?[\da-f]{4}-?[\da-f]{4}-?[\da-f]{4}-?[\da-f]{12}[}]?)(?:\/|$)/i)
      if (!document) return null
      const link = new URL(`${url.origin}${document[1]}/_layouts/15/Doc.aspx`)
      link.searchParams.set('sourcedoc', document[2])
      link.searchParams.set('action', 'default')
      return this.parse(link.href, true)
    }
    return null
  }
}
