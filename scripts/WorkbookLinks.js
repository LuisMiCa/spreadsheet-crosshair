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
    const sheet = host === 'docs.google.com' && url.pathname.match(/^\/spreadsheets\/d\/([\w-]+)(?:\/|$)/)
    if (sheet) {
      provider = 'sheets'
      key = `sheets:${sheet[1]}`
      const document = new URL(`https://docs.google.com/spreadsheets/d/${sheet[1]}/edit`)
      for (const name of ['authuser', 'resourcekey']) {
        const value = parameter(name)
        if (value) document.searchParams.set(name, value)
      }
      clean = document.href
    } else if (this.onlyofficeHost(url.href) && /^\/doceditor\/?$/i.test(url.pathname)) {
      const id = parameter('fileId')
      if (!id || !/^\d{1,32}$/.test(id)) return null
      // DocSpace's editor route can also open documents and presentations.
      if (!confirmed && !/\.(xlsx?|xlsm|xlsb|ods|csv|tsv|ots)$/i.test(parameter('fileName') ?? '')) return null
      provider = 'onlyoffice'
      key = `onlyoffice:${url.origin}:file:${id}`
      const document = new URL(`${url.origin}/doceditor`)
      document.searchParams.set('fileId', id)
      clean = document.href
    } else if (host === 'excel.cloud.microsoft' && /^\/open\/onedrive\/?$/i.test(url.pathname)) {
      const doc = parameter('docId'), drive = parameter('driveId')
      if (!doc || !drive || doc.length > 512 || drive.length > 256) return null
      const file = guid(doc.replace(/^[^!]+!s?/i, ''))
      provider = 'excel'
      key = `excel:onedrive:${drive.toLowerCase()}:${file ?? doc}`
      clean = build(['docId', 'driveId'])
    } else if (host === 'onedrive.live.com' && /\/_layouts\/15\/Doc\.aspx$/i.test(url.pathname)) {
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
      ? title.replace(/\s*[-–—]\s*(Google Sheets|Excel(?: Online| for the web)?|OneDrive|ONLYOFFICE(?:\s+DocSpace)?)\s*$/i, '').trim() : ''
    if (text && !/^(?:Excel|Microsoft Excel|OneDrive|ONLYOFFICE(?:\s+DocSpace)?)$/i.test(text)) return text.slice(0, 200)
    const file = link.url ? new URL(link.url).searchParams.get('file') : null
    return (file || (link.provider === 'sheets' ? 'Google spreadsheet'
      : link.provider === 'onlyoffice' ? 'ONLYOFFICE workbook' : 'Excel workbook')).slice(0, 200)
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
