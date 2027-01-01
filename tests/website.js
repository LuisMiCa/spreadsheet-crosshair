;(async () => {
  let assertions = 0
  const assert = (condition, message) => { if (!condition) throw new Error(message); assertions++ }
  const tick = () => new Promise(resolve => setTimeout(resolve, 30))
  const until = async predicate => {
    for (let attempt = 0; attempt < 200; attempt++) { if (predicate()) return; await tick() }
    throw new Error('Website did not finish loading')
  }
  try {
    const frame = document.querySelector('iframe')
    const home = new URL('../docs/index.html', location.href).href
    await until(() => frame.contentDocument?.querySelector('#image-dialog'))
    let doc = frame.contentDocument, win = frame.contentWindow
    await doc.fonts.ready
    const savedTheme = win.localStorage.getItem('crosshair-site-theme')
    const otherStorage = () => JSON.stringify(Object.fromEntries(Object.entries(win.localStorage).filter(([key]) => key !== 'crosshair-site-theme')))
    const storageBefore = otherStorage()
    assert(!doc.querySelector('#demo-grid') && !doc.querySelector('#selected-mode') &&
      doc.querySelectorAll('.screenshot-card').length === 6, 'Real product images replace the spreadsheet simulation')
    doc.getElementById('screenshots').scrollIntoView()
    await until(() => [...doc.querySelectorAll('.image-link img')].every(image => image.complete && image.naturalWidth === 720 && image.naturalHeight === 1520))
    assert([...doc.querySelectorAll('.image-link img')].every(image => image.src.includes('/assets/screenshots/') && image.alt.length > 20),
      'All real screenshots load and have descriptive alternative text')
    const photo = doc.querySelector('.screenshot-card .image-link')
    photo.click()
    const dialog = doc.getElementById('image-dialog')
    await until(() => doc.getElementById('image-full').complete)
    assert(dialog.open && doc.getElementById('image-full').src === photo.href &&
      doc.getElementById('image-title').textContent === photo.dataset.title, 'A screenshot opens in the full-size image viewer')
    assert(doc.activeElement.id === 'image-close', 'The image viewer focuses its close button')
    doc.getElementById('image-close').click()
    await until(() => !dialog.open && doc.activeElement === photo)
    assert(!dialog.open && doc.activeElement === photo, 'Closing the viewer restores focus to the screenshot')
    assert(otherStorage() === storageBefore, 'Viewing screenshots does not save visitor data')

    const initialTheme = doc.documentElement.dataset.theme
    const nextTheme = initialTheme === 'dark' ? 'light' : 'dark'
    doc.getElementById('theme-toggle').click()
    assert(doc.documentElement.dataset.theme === nextTheme && win.localStorage.getItem('crosshair-site-theme') === nextTheme,
      'The light/dark switch applies and saves the chosen theme')
    assert(doc.getElementById('theme-toggle').getAttribute('aria-pressed') === String(nextTheme === 'dark'),
      'The theme switch reports its current state accessibly')
    frame.src = home
    await until(() => frame.contentDocument !== doc && frame.contentDocument?.querySelector('#image-dialog'))
    doc = frame.contentDocument; win = frame.contentWindow
    await doc.fonts.ready
    assert(doc.documentElement.dataset.theme === nextTheme, 'The saved theme is restored on reopening')
    const primary = doc.querySelector('.nav-links')
    const menuButton = doc.getElementById('section-toggle'), menu = doc.getElementById('section-menu')
    const destinations = [...primary.children, ...menu.children].map(link => link.href)
    const verifyNav = (page, width) => {
      const row = page.querySelector('.nav-links'), overflow = page.getElementById('section-menu')
      const button = page.getElementById('section-toggle')
      const links = [...row.children, ...overflow.children]
      assert(links.length === 5 && new Set(links.map(link => link.href)).size === 5 &&
        links.every((link, index) => link.href === destinations[index] || page !== doc),
        width + 'px: each destination appears once in navigation order')
      assert(button.hidden === !overflow.children.length &&
        [...row.children].every(link => link.getBoundingClientRect().right <=
          page.querySelector('.topbar-actions').getBoundingClientRect().left),
        width + 'px: the overflow control is reserved only for hidden links')
      assert(links.filter(link => link.querySelector('svg[aria-hidden="true"]')).map(link => link.textContent).join() === 'Privacy,GitHub',
        'Only Privacy and GitHub carry a decorative outbound icon')
    }
    for (const field of ['google-site-verification', 'msvalidate.01']) {
      assert(doc.head.querySelector('meta[name="' + field + '"]')?.content, field + ' is present on the homepage')
    }
    for (const [width, columns] of [[320, 1], [375, 1], [768, 2], [1280, 3]]) {
      frame.style.width = width + 'px'
      await tick()
      assert(doc.documentElement.scrollWidth <= win.innerWidth, width + 'px: the website fits the viewport')
      verifyNav(doc, width)
      const grid = doc.querySelector('.screenshot-grid')
      assert(win.getComputedStyle(grid).gridTemplateColumns.split(' ').length === columns,
        width + 'px: screenshots use ' + columns + ' columns')
      const themeButton = doc.getElementById('theme-toggle').getBoundingClientRect()
      assert(themeButton.left >= 0 && themeButton.right <= win.innerWidth && themeButton.height >= 38,
        width + 'px: header controls remain visible and usable')
    }
    assert(win.getComputedStyle(doc.getElementById('topbar')).position === 'fixed', 'The template-style header stays fixed')
    assert(menuButton.hidden && primary.children.length === 5, 'All links fit on desktop')
    frame.style.width = '768px'
    await until(() => menu.children.length && primary.children.length)
    const visible = [...primary.children]
    menuButton.click()
    assert(!menu.hidden && visible.every(link => link.offsetWidth && !menu.contains(link)),
      'Opening overflow keeps the links that fit in the primary navigation')
    frame.style.width = '1280px'
    await until(() => menuButton.hidden && menu.hidden && primary.children.length === 5)
    frame.style.width = '375px'
    await tick()
    menuButton.click()
    const bounds = menu.getBoundingClientRect()
    assert(!menu.hidden && menuButton.getAttribute('aria-expanded') === 'true' &&
      bounds.left >= 0 && bounds.right <= win.innerWidth, 'The mobile section menu opens within the viewport')
    doc.dispatchEvent(new win.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    assert(menu.hidden && doc.activeElement === menuButton, 'Escape closes the menu and restores focus')
    menuButton.click()
    menu.querySelector('[href="#screenshots"]').click()
    assert(menu.hidden, 'Selecting a section closes the mobile menu')
    const firefoxListing = 'https://addons.mozilla.org/addon/spreadsheet-crosshair/'
    for (const section of ['.hero-actions', '.setup-actions', '.installation-guide']) {
      assert(doc.querySelector(section + ' a[href="' + firefoxListing + '"]'), 'Firefox listing linked from ' + section)
    }
    for (const details of doc.querySelectorAll('.installation-guide')) details.querySelector('summary').click()
    assert([...doc.querySelectorAll('.installation-guide')].every(details => details.open) &&
      doc.getElementById('install').textContent.includes('Load Temporary Add-on') &&
      doc.getElementById('install').textContent.includes('Load unpacked'), 'Both GitHub installation guides expand')
    assert(win.performance.getEntriesByType('resource').every(entry => new URL(entry.name).origin === location.origin),
      'Screenshots, scripts and self-hosted fonts load without external requests')
    doc.querySelector('.privacy-link').click()
    await until(() => frame.contentDocument?.querySelector('.policy-content'))
    const privacy = frame.contentDocument
    assert(privacy.querySelector('h1').textContent === 'Spreadsheet Crosshair privacy policy' &&
      privacy.querySelector('.policy-content').textContent.includes('Storage and deletion') &&
      privacy.querySelector('.website-privacy').textContent.includes('IP addresses') &&
      privacy.querySelector('.website-privacy').textContent.includes('crosshair-site-theme'),
      'The privacy page includes the extension policy, local theme preference and hosting disclosure')
    assert(privacy.documentElement.dataset.theme === nextTheme, 'The privacy page uses the same saved theme')
    for (const width of [320, 1280]) {
      frame.style.width = width + 'px'
      await tick()
      verifyNav(privacy, width)
      assert(privacy.documentElement.scrollWidth <= frame.contentWindow.innerWidth, width + 'px: the privacy page fits the viewport')
    }
    if (savedTheme === null) win.localStorage.removeItem('crosshair-site-theme')
    else win.localStorage.setItem('crosshair-site-theme', savedTheme)
    document.getElementById('results').textContent = 'PASS: ' + assertions + ' assertions'
    document.title = 'PASS'
  } catch (error) {
    document.getElementById('results').textContent = 'FAIL: ' + error.message + '\n' + error.stack
    document.title = 'FAIL'
  }
})()
