;(async () => {
  await ExtensionI18n.ready
  ExtensionI18n.apply(document)
  ExtensionI18n.mountSwitcher(document.getElementById('language-switcher'))
  document.getElementById('version').textContent = `v${(globalThis.browser ?? chrome).runtime.getManifest().version}`
})()
