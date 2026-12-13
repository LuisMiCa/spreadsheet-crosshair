function installLocalizationMock(browserLanguage, rootUrl) {
  const shared = window.parent.localizationHarness
  const localListeners = new Set()
  const api = window.browser = {
    i18n: { getUILanguage: () => browserLanguage },
    storage: {
      onChanged: { addListener(listener) { shared.listeners.add(listener); localListeners.add(listener) } },
      local: {
        async get(key) { return { [key]: structuredClone(shared.data[key]) } },
        async set(items) {
          if (shared.failSave) throw new Error('Storage write failed')
          const changes = {}
          for (const [key, newValue] of Object.entries(items)) {
            changes[key] = { newValue: structuredClone(newValue) }
            shared.data[key] = structuredClone(newValue)
          }
          for (const listener of shared.listeners) listener(changes, 'local')
        },
      },
    },
    runtime: {
      getManifest: () => ({ version: 'test' }),
      getURL: path => new URL(path, rootUrl).href,
      async sendMessage(message) {
        if (message.type === 'preview:hover') return { ok: true }
        if (message.type === 'context:get') return { ok: true, context: shared.context }
        if (message.type === 'panel:open') return { ok: true, opened: false }
        if (message.type === 'workbooks:list') return { ok: true, open: shared.open, ...shared.data.crosshairWorkbooks, privateWindow: false }
        if (message.type === 'settings:update') {
          window.parent.CrosshairSettingsForTest.update(shared.data.crosshairSettings, message.scope, message.context, message.mode, message.patch)
          shared.guideWrites++
        }
        if (message.type === 'settings:reset') {
          shared.data.crosshairSettings = window.parent.CrosshairSettingsForTest.defaults()
          shared.guideWrites++
        }
        return { ok: true, state: structuredClone(shared.data.crosshairSettings) }
      },
    },
    tabs: { query: async () => [{ id: 10 }] },
  }
  window.addEventListener('pagehide', () => { for (const listener of localListeners) shared.listeners.delete(listener) })
  location.hash = 'tabId=10&frameId=0'
}

;(async () => {
  let assertions = 0
  const assert = (condition, message) => { if (!condition) throw new Error(message); assertions++ }
  const tick = () => new Promise(resolve => setTimeout(resolve, 20))
  const until = async (predicate, message) => {
    for (let attempt = 0; attempt < 250; attempt++) { if (predicate()) return; await tick() }
    throw new Error(`Timed out: ${message}`)
  }
  try {
    const rootUrl = new URL('../', location.href).href
    const workerResult = await new Promise((resolve, reject) => {
      const code = `self.chrome={runtime:{getURL:path=>new URL(path,${JSON.stringify(rootUrl)}).href},i18n:{getUILanguage:()=>"en-US"},storage:{local:{get:async()=>({crosshairLanguage:"pt_PT"})},onChanged:{addListener(){}}}};importScripts(${JSON.stringify(rootUrl + 'scripts/I18n.js')});ExtensionI18n.ready.then(()=>postMessage({locale:ExtensionI18n.locale,label:ExtensionI18n.t("panel_close")})).catch(error=>postMessage({error:error.message}));`
      const url = URL.createObjectURL(new Blob([code], { type: 'text/javascript' }))
      const worker = new Worker(url)
      worker.onmessage = event => { worker.terminate(); URL.revokeObjectURL(url); resolve(event.data) }
      worker.onerror = event => { worker.terminate(); URL.revokeObjectURL(url); reject(new Error(event.message)) }
    })
    assert(workerResult.locale === 'pt_PT' && workerResult.label === 'Fechar definições',
      'The translation helper loads catalogs and a saved override in a worker without a document')
    window.CrosshairSettingsForTest = CrosshairSettings
    let closeRequests = 0
    window.addEventListener('message', event => {
      if (event.data?.type === 'spreadsheet-crosshair:panel' && event.data.action === 'close') closeRequests++
    })
    const shared = window.localizationHarness = {
      listeners: new Set(), guideWrites: 0, failSave: false,
      context: { bookKey: 'locale-book', tabKey: 'sheet-1' },
      data: { crosshairSettings: CrosshairSettings.defaults(), crosshairLanguage: 'auto',
        crosshairWorkbooks: { remember: true, recent: [] } },
      open: [{ key: 'sheets:budget', provider: 'sheets', name: 'Budget — 2026', tabId: 10, current: true, tabCount: 2 }],
    }
    const create = async (name, browserLanguage = 'en-US') => {
      const markup = await (await fetch(`../pages/${name}.html`)).text()
      const frame = document.createElement('iframe')
      const host = name === 'panel' ? new PanelTestHost(frame) : null
      frame.srcdoc = markup.replace('<head>', `<head><base href="${rootUrl}pages/"><script>(${installLocalizationMock})(${JSON.stringify(browserLanguage)},${JSON.stringify(rootUrl)})<\/script>`)
      document.body.appendChild(frame)
      if (host) await host.ready
      await until(() => frame.contentDocument?.querySelector('.language-toggle'), `${name} language control`)
      if (name === 'panel') await until(() => frame.contentDocument.querySelector('[data-activate-scope=global]')?.checked, 'panel settings loaded')
      return { frame, doc: frame.contentDocument, win: frame.contentWindow }
    }
    const choose = async (page, language) => {
      page.doc.querySelector('.language-toggle').click()
      page.doc.querySelector(`[data-language="${language}"]`).click()
      await tick()
    }
    const panel = await create('panel')
    assert(panel.doc.documentElement.lang === 'en', 'Browser-default English loads the English interface')
    assert(!panel.doc.getElementById('panel-drag').contains(panel.doc.querySelector('.language-toggle')) &&
      panel.doc.getElementById('language-switcher').nextElementSibling.id === 'panel-close',
      'The flag control sits before Close and outside the draggable header region')
    const guideBeforeLanguage = JSON.stringify(shared.data.crosshairSettings)
    await choose(panel, 'pt_PT')
    assert(shared.data.crosshairLanguage === 'pt_PT' && panel.doc.documentElement.lang === 'pt-PT' &&
      panel.doc.getElementById('guide-tab-hovered').textContent === 'Apontada',
      'Portuguese overrides an English browser immediately and is saved')
    assert(JSON.stringify(shared.data.crosshairSettings) === guideBeforeLanguage && shared.guideWrites === 0,
      'Selecting a language never changes guide settings')
    assert(panel.doc.querySelector('[data-mode="hovered"] [data-guide-target="above"]').getAttribute('aria-label') === 'Linha acima' &&
      panel.doc.getElementById('panel-close').title === 'Fechar definições', 'Tooltips and accessible guide names are translated')
    assert(panel.doc.querySelector('.scope-control legend').textContent === 'Âmbito' &&
      panel.doc.getElementById('scope-book').textContent === 'Livro' &&
      panel.doc.querySelector('[data-activate-scope=tab]').getAttribute('aria-label') === 'Usar definições: Folha' &&
      panel.doc.getElementById('scope-help').textContent.includes('círculo'),
      'Scope names, instructions, and native radio labels use accented Portuguese translations')
    panel.doc.getElementById('guide-tab-selected').click()
    panel.doc.getElementById('selected-colorMode-custom').click()
    await tick()
    const colorInput = panel.doc.getElementById('selected-color')
    colorInput.previousElementSibling.click()
    assert(panel.doc.getElementById('clr-picker').getAttribute('aria-label') === 'Seletor de cor' &&
      panel.doc.querySelector('#clr-picker .clr-close').textContent === 'Concluir', 'The colour picker is translated')
    panel.doc.getElementById('selected-colorMode-balance').click()
    await tick()
    assert(panel.doc.querySelector('[data-mode="selected"] [data-opacity-label]').textContent === 'Intensidade do efeito',
      'Dynamic appearance controls use Portuguese messages')
    const opacity = panel.doc.getElementById('selected-opacity')
    opacity.value = 35; opacity.dispatchEvent(new panel.win.Event('input', { bubbles: true }))
    await tick()
    assert(shared.data.crosshairSettings.global.selected.colorMode === 'balance' &&
      shared.data.crosshairSettings.global.selected.opacity === 0.35, 'Translated controls retain the original setting values')
    panel.doc.querySelector('.language-toggle').click()
    const closeRequestsBeforeMenuEscape = closeRequests
    panel.doc.querySelector('.language-toggle').dispatchEvent(new panel.win.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    await tick()
    assert(panel.doc.querySelector('.language-menu').hidden && closeRequests === closeRequestsBeforeMenuEscape,
      'Escape closes the language menu without closing the settings panel')
    const about = await create('about')
    const start = await create('start')
    assert(about.doc.documentElement.lang === 'pt-PT' && start.doc.documentElement.lang === 'pt-PT' &&
      about.doc.querySelector('h2').textContent === 'Privacidade' && start.doc.querySelector('h1').textContent === 'Disponível apenas em folhas de cálculo',
      'New About and toolbar pages restore the saved Portuguese preference')
    await until(() => start.doc.querySelector('.workbook-open strong'), 'localized workbook row')
    const workbookTabs = [...start.doc.querySelectorAll('[data-workbook-view]')]
    assert(workbookTabs.map(button => button.textContent).join('|') === 'Abertas|Recentes|Serviços',
      'The workbook navigation uses short Portuguese tab labels with correct accents')
    workbookTabs.find(button => button.dataset.workbookView === 'services').click()
    assert(start.doc.querySelector('.workbook-open strong').textContent === 'Budget — 2026' &&
      start.doc.querySelector('.workbook-open small').textContent.includes('2 separadores'),
      'Workbook names remain unchanged while their interface details are translated')
    await choose(about, 'en')
    assert(workbookTabs.map(button => button.textContent).join('|') === 'Open|Recent|Services' &&
      !start.doc.querySelector('[data-workbook-panel="services"]').hidden,
      'Changing language updates all workbook tabs without resetting the chosen view')
    assert(panel.doc.documentElement.lang === 'en' && start.doc.documentElement.lang === 'en' &&
      panel.doc.getElementById('guide-tab-hovered').textContent === 'Hovered', 'Language changes propagate to other open extension pages')
    const portugueseBrowser = await create('panel', 'pt-PT')
    assert(portugueseBrowser.doc.documentElement.lang === 'en', 'Saved English overrides a Portuguese browser on reopening')
    await choose(portugueseBrowser, 'auto')
    assert(portugueseBrowser.doc.documentElement.lang === 'pt-PT' && panel.doc.documentElement.lang === 'en',
      'Browser language restores each window’s browser preference')
    const unsupportedBrowser = await create('panel', 'ja-JP')
    assert(unsupportedBrowser.doc.documentElement.lang === 'en', 'An unsupported browser language falls back to English')
    await choose(panel, 'pt_PT')
    const recentsBeforeReset = JSON.stringify(shared.data.crosshairWorkbooks)
    panel.doc.getElementById('reset-all').click()
    await tick()
    assert(shared.data.crosshairLanguage === 'pt_PT' && panel.doc.documentElement.lang === 'pt-PT' &&
      JSON.stringify(shared.data.crosshairWorkbooks) === recentsBeforeReset &&
      JSON.stringify(shared.data.crosshairSettings) === JSON.stringify(CrosshairSettings.defaults()),
      'Resetting guide settings preserves language and recents')
    shared.failSave = true
    await choose(panel, 'en')
    assert(panel.doc.documentElement.lang === 'pt-PT' && !panel.doc.querySelector('.language-error').hidden,
      'A failed language save keeps the previous choice and reports the error')
    shared.failSave = false
    await choose(about, 'en')
    assert(panel.doc.documentElement.lang === 'en', 'Language selection recovers after a storage error')
    document.getElementById('results').textContent = `PASS: ${assertions} assertions`
    document.title = 'PASS'
  } catch (error) {
    document.getElementById('results').textContent = `FAIL: ${error.message}\n${error.stack}`
    document.title = 'FAIL'
  }
})()
