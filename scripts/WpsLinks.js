// WPS shares can contain any document type. A ready grid or spreadsheet filename
// must confirm them before the library presents them as workbooks.
class WpsLinks {
  static hosts = new Set(['eu.wps.com', 'global.wps.com'])
  static id = /^[A-Za-z0-9_-]{6,128}$/

  static document(value) {
    if (typeof value !== 'string' || value.length > 8192) return null
    let url
    try { url = new URL(value) } catch { return null }
    if (url.protocol !== 'https:' || url.username || url.password || url.port || !this.hosts.has(url.hostname)) return null
    const match = url.pathname.match(/^\/(?:l|docs\/view\/l|cms\/docs\/d)\/([A-Za-z0-9_-]{6,128})\/?$/)
    const preview = /^\/cms\/docs\/preview\/?$/.test(url.pathname)
    const id = match?.[1] ?? (preview ? url.searchParams.get('sid') : null)
    if (!id || !this.id.test(id)) return null
    const clean = new URL(`${url.origin}/l/${id}`)
    if (preview || /^(?:true|1)$/i.test(url.searchParams.get('readonly') ?? '')) clean.searchParams.set('readonly', 'true')
    return { key: `wps:${url.origin}:share:${id}`, provider: 'wps', url: clean.href }
  }

  static isEditorURL(value) { return !!this.document(value) }
  static parse(value, confirmed = false) { return confirmed ? this.document(value) : null }
}
