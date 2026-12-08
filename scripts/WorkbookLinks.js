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
    } else if (host === 'excel.cloud.microsoft' && /^\/open\/onedrive\/?$/i.test(url.pathname)) {
      const doc = parameter('docId'), drive = parameter('driveId')
      if (!doc || !drive || doc.length > 512 || drive.length > 256) return null
      const file = guid(doc.replace(/^[^!]+!s?/i, ''))
      provider = 'excel'
      key = `excel:onedrive:${drive.toLowerCase()}:${file ?? doc}`
      clean = build(['docId', 'driveId'])
    } else if (host === 'onedrive.live.com' && /\/_layouts\/15\/Doc\.aspx$/i.test(url.pathname)) {
      const drive = url.pathname.match(/^\/personal\/([\da-f]+)\//i)?.[1]
      const file = guid(parameter('sourcedoc'))
      if (!drive || !file || (parameter('file') ? !spreadsheetFile(parameter('file')) : !confirmed)) return null
      provider = 'excel'
      key = `excel:onedrive:${drive.toLowerCase()}:${file}`
      clean = build(['sourcedoc', 'file', 'action', 'mobileredirect', 'web', 'authkey'])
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
      ? title.replace(/\s*[-–—]\s*(Google Sheets|Excel(?: Online| for the web)?|OneDrive)\s*$/i, '').trim() : ''
    if (text && !/^(?:Excel|Microsoft Excel|OneDrive)$/i.test(text)) return text.slice(0, 200)
    const url = new URL(link.url)
    return (url.searchParams.get('file') || (link.provider === 'sheets' ? 'Google spreadsheet' : 'Excel workbook')).slice(0, 200)
  }
}
