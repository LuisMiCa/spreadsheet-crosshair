(() => {
  const root = document.documentElement
  const themeToggle = document.getElementById('theme-toggle')
  const themeKey = 'crosshair-site-theme'
  const media = window.matchMedia('(prefers-color-scheme: dark)')
  function storedTheme() {
    try {
      const value = localStorage.getItem(themeKey)
      return ['light', 'dark'].includes(value) ? value : null
    } catch { return null }
  }
  function applyTheme(theme) {
    root.dataset.theme = theme
    themeToggle?.setAttribute('aria-pressed', String(theme === 'dark'))
    themeToggle?.setAttribute('aria-label', theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode')
    const color = document.querySelector('meta[name="theme-color"]')
    if (color) color.content = theme === 'dark' ? '#0a0a0d' : '#f5f5f7'
  }
  applyTheme(storedTheme() ?? (media.matches ? 'dark' : 'light'))
  themeToggle?.addEventListener('click', () => {
    const theme = root.dataset.theme === 'dark' ? 'light' : 'dark'
    applyTheme(theme)
    try { localStorage.setItem(themeKey, theme) } catch {}
  })
  media.addEventListener('change', event => { if (!storedTheme()) applyTheme(event.matches ? 'dark' : 'light') })
  for (const element of document.querySelectorAll('[data-version]')) {
    if (globalThis.CrosshairWebsite?.version) element.textContent = globalThis.CrosshairWebsite.version
  }

  const topbar = document.getElementById('topbar')
  const updateTopbar = () => topbar?.classList.toggle('is-scrolled', window.scrollY > 8)
  window.addEventListener('scroll', updateTopbar, { passive: true })
  updateTopbar()
  const toggle = document.getElementById('section-toggle')
  const menu = document.getElementById('section-menu')
  function closeMenu(focus = false) {
    if (!menu) return
    menu.hidden = true
    toggle.setAttribute('aria-expanded', 'false')
    if (focus) toggle.focus()
  }
  toggle?.addEventListener('click', () => {
    menu.hidden = !menu.hidden
    toggle.setAttribute('aria-expanded', String(!menu.hidden))
    if (!menu.hidden) menu.querySelector('a').focus()
  })
  menu?.addEventListener('click', event => { if (event.target.closest('a')) closeMenu() })
  document.addEventListener('pointerdown', event => {
    if (menu && !menu.hidden && !menu.contains(event.target) && !toggle.contains(event.target)) closeMenu()
  })
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && menu && !menu.hidden) { event.preventDefault(); closeMenu(true) }
  })
  const desktop = window.matchMedia('(min-width: 981px)')
  desktop.addEventListener('change', event => { if (event.matches) closeMenu() })

  const dialog = document.getElementById('image-dialog')
  if (!dialog) return
  const image = document.getElementById('image-full')
  const title = document.getElementById('image-title')
  let opener = null
  for (const link of document.querySelectorAll('[data-lightbox]')) {
    link.addEventListener('click', event => {
      if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey || !dialog.showModal) return
      event.preventDefault()
      opener = link
      image.src = link.href
      image.alt = link.querySelector('img')?.alt ?? link.dataset.title
      title.textContent = link.dataset.title
      dialog.showModal()
      document.getElementById('image-close').focus()
    })
  }
  document.getElementById('image-close').addEventListener('click', () => dialog.close())
  dialog.addEventListener('click', event => {
    if (event.target !== dialog) return
    const box = dialog.getBoundingClientRect()
    if (event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom) dialog.close()
  })
  dialog.addEventListener('close', () => opener?.focus({ preventScroll: true }))
})()
