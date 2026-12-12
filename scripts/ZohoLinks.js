// Shared, explicit Zoho URL rules for content scripts and the workbook library.
class ZohoLinks {
  static regions = ['com', 'eu', 'in', 'com.au', 'com.cn', 'jp', 'ae', 'ca', 'sa']
  static hosts = new Map(this.regions.flatMap(region => ['zoho', 'zohopublic', 'zohoexternal'].flatMap(family => {
    const domain = family === 'zoho' && region === 'ca' ? 'zohocloud.ca' : `${family}.${region}`
    return ['sheet', 'workdrive'].map(service => [`${service}.${domain}`, { service, family, region, domain }])
  })))
  static id = /^[A-Za-z0-9_-]{16,256}$/

  static inspect(value) {
    if (typeof value !== 'string' || value.length > 8192) return null
    let url
    try { url = new URL(value) } catch { return null }
    if (url.protocol !== 'https:' || url.username || url.password || url.port) return null
    const host = this.hosts.get(url.hostname)
    return host ? { url, ...host } : null
  }

  static isEditorURL(value) {
    const site = this.inspect(value)
    if (!site) return false
    const path = site.url.pathname
    return path.startsWith('/sheet/') || site.service === 'workdrive' &&
      (site.family === 'zoho' && path.startsWith('/file/') ||
       site.family === 'zohoexternal' && /^\/(?:external|embed)\//.test(path))
  }

  static document(value) {
    const site = this.inspect(value)
    if (!site) return null
    const { url, service, family, domain } = site
    let match = url.pathname.match(/^\/sheet\/(open|published)\/([A-Za-z0-9_-]{16,256})\/?$/)
    let kind, id, confirmed = false
    if (match) { kind = match[1] === 'published' ? 'published' : 'file'; id = match[2] }
    else if (service === 'workdrive' && family === 'zoho' &&
      (match = url.pathname.match(/^\/file\/([A-Za-z0-9_-]{16,256})\/?$/))) {
      kind = 'file'; id = match[1]; confirmed = true
    } else if (service === 'workdrive' && family === 'zohoexternal' &&
      (match = url.pathname.match(/^\/(external|embed)\/([A-Za-z0-9_-]{16,256})\/?$/))) {
      kind = 'shared'; id = match[2]; confirmed = true
    } else return null
    if (family === 'zohoexternal') kind = 'shared'
    // Keep existing published-sheet settings keys; private Sheet/WorkDrive
    // links with the same file ID share a key within their data centre.
    const origin = `https://${kind === 'file' ? 'sheet' : 'workdrive'}.${domain}`
    return { key: `zoho:${origin}:${kind}:${id}`, kind, id, confirmed,
      url: `${url.origin}${url.pathname.replace(/\/$/, '')}` }
  }

  static parse(value, confirmed = false) {
    const document = this.document(value)
    if (!document || document.confirmed && !confirmed) return null
    return { key: document.key, provider: 'zoho', url: document.url }
  }

  static editorKey(value, documentId) {
    const document = this.document(value)
    if (document) return document.key
    // Unrecognized editor query formats can work from native metadata, but
    // their potentially temporary URLs are never turned into reopening links.
    const site = this.inspect(value)
    return site && this.isEditorURL(value) && typeof documentId === 'string' && this.id.test(documentId)
      ? `zoho:https://sheet.${site.domain}:editor:${documentId}` : ''
  }
}
