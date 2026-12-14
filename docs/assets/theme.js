(() => {
  try {
    const stored = localStorage.getItem('crosshair-site-theme')
    document.documentElement.dataset.theme = ['light', 'dark'].includes(stored)
      ? stored : matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
  } catch {}
})()
