function installLocalizationMock(browserLanguage, rootUrl) {
  const shared = window.parent.localizationHarness
  const localListeners = new Set()
  window.testCloseCount = 0
  window.close = () => { window.testCloseCount++ }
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
        if (message.type === 'panel:open') return { ok: true, opened: false, idleState: 'update' }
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
    tabs: {
      query: async () => [{ id: 10 }],
      async create(options) {
        shared.aboutCalls.push(options)
        if (shared.failAbout) throw new Error('Tab creation failed')
        if (shared.deferAbout) await new Promise(resolve => shared.aboutResolvers.push(resolve))
        return { id: 99, ...options }
      },
    },
  }
  window.addEventListener('pagehide', () => { for (const listener of localListeners) shared.listeners.delete(listener) })
  location.hash = 'tabId=10&frameId=0'
}

;(async () => {
  let assertions = 0
  const assert = (condition, message) => { if (!condition) throw new Error(message); assertions++ }
  const tick = () => new Promise(resolve => setTimeout(resolve, 20))
  const layoutTick = () => new Promise(resolve => requestAnimationFrame(() =>
    requestAnimationFrame(() => setTimeout(resolve, 0))))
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
      aboutCalls: [], aboutResolvers: [], deferAbout: false, failAbout: false,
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
    const portugueseCatalog = await (await fetch('../_locales/pt_PT/messages.json')).json()
    assert(about.doc.documentElement.lang === 'pt-PT' && start.doc.documentElement.lang === 'pt-PT' &&
      about.doc.querySelector('h2').textContent === 'Privacidade e segurança' && start.doc.querySelector('h1').textContent === portugueseCatalog.start_reload_title.message,
      'New About and toolbar pages restore the saved Portuguese preference')
    const aboutLink = start.doc.getElementById('about-link')
    shared.deferAbout = true
    aboutLink.click()
    await until(() => shared.aboutResolvers.length === 1, 'About tab request')
    assert(shared.aboutCalls.length === 1 && shared.aboutCalls[0].url === new URL('pages/about.html', rootUrl).href &&
      start.win.testCloseCount === 0, 'About opens exactly one extension tab and waits for it before closing the toolbar popup')
    shared.aboutResolvers.shift()()
    await until(() => start.win.testCloseCount === 1, 'toolbar popup closes after About opens')
    shared.deferAbout = false
    shared.failAbout = true
    aboutLink.click()
    await tick()
    assert(start.win.testCloseCount === 1, 'A failed About tab request leaves the popup available for retry')
    shared.failAbout = false
    aboutLink.click()
    await until(() => start.win.testCloseCount === 2, 'About retry closes popup')
    assert(shared.aboutCalls.length === 3, 'About can be retried after a tab-creation failure')
    const projectLinks = [...about.doc.querySelectorAll('.project-links a')]
    assert(projectLinks.map(link => link.href).join('|') ===
      'https://luismica.github.io/spreadsheet-crosshair/|https://github.com/LuisMiCa/spreadsheet-crosshair|https://github.com/LuisMiCa/spreadsheet-crosshair/issues|mailto:lumica.tools@gmail.com' &&
      projectLinks.filter(link => link.protocol === 'https:').every(link => link.target === '_blank' && link.relList.contains('noopener')),
      'Project links open this fork safely in a new tab or offer support through the configured email handler')
    await until(() => start.doc.querySelector('.workbook-open strong'), 'localized workbook row')
    const workbookTabs = [...start.doc.querySelectorAll('[data-workbook-view]')]
    assert(workbookTabs.map(button => button.textContent).join('|') === 'Recentes|Abertas|Serviços',
      'The workbook navigation uses short Portuguese tab labels with correct accents')
    workbookTabs.find(button => button.dataset.workbookView === 'services').click()
    assert(start.doc.querySelector('.workbook-open strong').textContent === 'Budget — 2026' &&
      start.doc.querySelector('.workbook-open small').textContent.includes('2 separadores'),
      'Workbook names remain unchanged while their interface details are translated')
    await choose(about, 'en')
    assert(workbookTabs.map(button => button.textContent).join('|') === 'Recent|Open|Services' &&
      !start.doc.querySelector('[data-workbook-panel="services"]').hidden,
      'Changing language updates all workbook tabs without resetting the chosen view')
    assert(panel.doc.documentElement.lang === 'en' && start.doc.documentElement.lang === 'en' &&
      panel.doc.getElementById('guide-tab-hovered').textContent === 'Hovered', 'Language changes propagate to other open extension pages')
    const portugueseBrowser = await create('panel', 'pt-PT')
    assert(portugueseBrowser.doc.documentElement.lang === 'en', 'Saved English overrides a Portuguese browser on reopening')
    await choose(portugueseBrowser, 'auto')
    assert(portugueseBrowser.doc.documentElement.lang === 'pt-PT' && panel.doc.documentElement.lang === 'en',
      'Browser language restores each window’s browser preference')
    const unsupportedBrowser = await create('panel', 'uk-UA')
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
    const translations = [
      ['en', 'Close settings'], ['pt_PT', 'Fechar definições'], ['pt_BR', 'Fechar configurações'],
      ['es', 'Cerrar ajustes'], ['fr', 'Fermer les paramètres'], ['de', 'Einstellungen schließen'],
      ['it', 'Chiudi impostazioni'], ['ja', '設定を閉じる'], ['zh_CN', '关闭设置'],
      ['zh_TW', '關閉設定'], ['hi', 'सेटिंग बंद करें'],
    ]
    assert(panel.doc.querySelectorAll('.language-options button').length === translations.length + 1,
      'The picker offers all eleven languages and the browser-language option')
    for (const [locale, closeLabel] of translations) {
      await choose(panel, locale)
      assert(shared.data.crosshairLanguage === locale && panel.doc.documentElement.lang === locale.replace('_', '-') &&
        panel.doc.getElementById('panel-close').title === closeLabel, `${locale}: selecting a language saves and applies it`)
      assert(about.doc.documentElement.lang === locale.replace('_', '-') && start.doc.documentElement.lang === locale.replace('_', '-'),
        `${locale}: the choice updates other open pages`)
      const catalog = await (await fetch(`../_locales/${locale}/messages.json`)).json()
      assert(start.doc.getElementById('refresh-tab').textContent === catalog.refresh_current_tab.message &&
        start.doc.getElementById('refresh-tab-error').textContent === catalog.refresh_tab_error.message,
        `${locale}: the idle helper refresh action and failure message are translated`)
      assert(start.doc.querySelector('h1').textContent === catalog.start_reload_title.message &&
        start.doc.querySelector('.description').textContent === catalog.start_reload_description.message &&
        start.doc.querySelector('.hint').textContent === catalog.start_reload_hint.message,
        `${locale}: an open reload notice follows live language changes`)
      const idleCard = start.doc.getElementById('idle-status').getBoundingClientRect()
      const refreshAction = start.doc.getElementById('refresh-tab').getBoundingClientRect()
      assert(start.doc.body.scrollWidth <= 340 && refreshAction.height >= 48 &&
        refreshAction.left >= idleCard.left && refreshAction.right <= idleCard.right &&
        [...start.doc.querySelectorAll('.status-heading, .description, .hint')].every(element => {
          const bounds = element.getBoundingClientRect()
          return bounds.left >= idleCard.left && bounds.right <= idleCard.right && element.scrollWidth <= Math.ceil(bounds.width)
        }), `${locale}: the status card and translated refresh action fit the native popup width`)
      assert(about.doc.querySelector('.summary').textContent === catalog.about_summary.message &&
        about.doc.querySelector('[data-i18n="about_supported_services"]').textContent === catalog.about_supported_services.message &&
        about.doc.querySelector('#privacy-heading').textContent === catalog.privacy.message &&
        about.doc.querySelector('[data-i18n="privacy_security"]').textContent === catalog.privacy_security.message &&
        about.doc.querySelector('[data-i18n="project_email_support"]').textContent === catalog.project_email_support.message &&
        about.doc.querySelector('.support-note').textContent === catalog.email_support_hint.message &&
        about.doc.querySelector('[data-i18n="privacy_storage"]').closest('section').getAttribute('aria-labelledby') === 'saved-data-heading',
        `${locale}: About explains the purpose, supported services, email support, privacy/security and saved data in the correct sections`)
      const note = panel.doc.querySelector('.language-note').textContent
      const correctionUrl = 'https://github.com/LuisMiCa/spreadsheet-crosshair/issues/new?template=translation.yml'
      assert(note && about.doc.querySelector('.translation-note').textContent === note && !note.includes('translation_note') &&
        panel.doc.querySelector('.language-note').href === correctionUrl &&
        about.doc.querySelector('.translation-note a').href === correctionUrl,
        `${locale}: both translated AI notices link to this fork's correction form`)
      for (const width of [260, 340]) {
        panel.frame.style.width = `${width}px`
        panel.frame.style.height = '420px'
        await layoutTick()
        const footer = panel.doc.querySelector('footer')
        assert(panel.doc.body.scrollWidth <= width && footer.getBoundingClientRect().height <= 60 &&
          [...footer.querySelectorAll('button, a')].every(control => {
            const rect = control.getBoundingClientRect()
            return rect.left >= 0 && rect.right <= width &&
              panel.doc.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2) === control
          }), `${locale}: the ${width}px layout fits and the thin footer controls remain usable`)
        const scroller = panel.doc.getElementById('panel-scroll')
        scroller.scrollTop = scroller.scrollHeight
        await layoutTick()
        const scopeBounds = panel.doc.querySelector('.scopes').getBoundingClientRect()
        const tabsBounds = panel.doc.getElementById('guide-tabs').getBoundingClientRect()
        const activeTab = panel.doc.querySelector('#guide-tabs [aria-selected="true"]')
        const activeBounds = activeTab.getBoundingClientRect()
        assert(Math.abs(scopeBounds.top - panel.doc.querySelector('.app-header').getBoundingClientRect().bottom) < 1 &&
          Math.abs(tabsBounds.top - scopeBounds.bottom) < 1 &&
          panel.doc.elementFromPoint(activeBounds.x + activeBounds.width / 2, activeBounds.y + activeBounds.height / 2) === activeTab,
          `${locale}: the ${width}px sticky headers fit translated labels without overlap or lost guide controls`)
        about.frame.style.width = `${width}px`
        await layoutTick()
        const languageButton = about.doc.querySelector('.language-toggle').getBoundingClientRect()
        assert(about.doc.documentElement.scrollWidth <= width && languageButton.left >= 0 && languageButton.right <= width,
          `${locale}: the ${width}px About page and language control fit without horizontal overflow`)
      }
      const reopened = await create('panel')
      assert(reopened.doc.getElementById('panel-close').title === closeLabel, `${locale}: reopening restores the saved choice`)
      reopened.frame.remove()
    }
    await choose(panel, 'auto')
    for (const [browserLanguage, locale] of [
      ['ja-JP', 'ja'], ['es-MX', 'es'], ['fr-CA', 'fr'], ['de-AT', 'de'], ['it-IT', 'it'], ['hi-IN', 'hi'],
      ['pt-BR', 'pt_BR'], ['pt-AO', 'pt_PT'], ['zh-CN', 'zh_CN'], ['zh-SG', 'zh_CN'],
      ['zh-TW', 'zh_TW'], ['zh-HK', 'zh_TW'], ['zh-MO', 'zh_TW'],
      ['zh-Hans-HK', 'zh_CN'], ['zh-Hant-CN', 'zh_TW'], ['zh_Hant', 'zh_TW'],
    ]) {
      const page = await create('panel', browserLanguage)
      assert(page.doc.documentElement.lang === locale.replace('_', '-'), `${browserLanguage}: browser language resolves to ${locale}`)
      page.frame.remove()
    }
    panel.frame.style.width = '260px'
    panel.frame.style.height = '320px'
    await choose(panel, 'hi')
    panel.doc.querySelector('.language-toggle').click()
    await tick()
    const menu = panel.doc.querySelector('.language-menu')
    const bounds = menu.getBoundingClientRect()
    assert(bounds.left >= 0 && bounds.right <= panel.win.innerWidth && bounds.bottom <= panel.win.innerHeight,
      'The full language picker stays within a narrow, short settings window')
    const options = panel.doc.querySelector('.language-options')
    assert(options.scrollHeight > options.clientHeight && options.scrollTop > 0,
      'The language list scrolls and brings the active language into view')
    panel.doc.activeElement.dispatchEvent(new panel.win.KeyboardEvent('keydown', { key: 'End', bubbles: true }))
    assert(panel.doc.activeElement.dataset.language === 'auto', 'End reaches the browser-language choice')
    panel.doc.activeElement.dispatchEvent(new panel.win.KeyboardEvent('keydown', { key: 'Home', bubbles: true }))
    assert(panel.doc.activeElement.dataset.language === 'en', 'Home reaches the first language')
    const noteBounds = panel.doc.querySelector('.language-note').getBoundingClientRect()
    assert(noteBounds.top >= bounds.top && noteBounds.bottom <= bounds.bottom,
      'The AI translation note stays visible while the language list scrolls')
    document.getElementById('results').textContent = `PASS: ${assertions} assertions`
    document.title = 'PASS'
  } catch (error) {
    document.getElementById('results').textContent = `FAIL: ${error.message}\n${error.stack}`
    document.title = 'FAIL'
  }
})()
