function runExcelScrollbarTests() {
  const root = document.createElement('div')
  root.className = 'ewa-grid-ltr'
  Object.assign(root.style, {
    position: 'absolute', left: '40px', top: '60px', width: '500px',
    height: '300px', overflow: 'hidden', backgroundColor: 'white',
  })
  const scroller = document.createElement('div')
  scroller.className = 'ewr-grdcontarea-grid ewr-all-native-scroll'
  Object.assign(scroller.style, {
    position: 'absolute', left: '5px', top: '7px', width: '480px',
    height: '280px', boxSizing: 'border-box', border: '2px solid transparent',
    overflow: 'scroll',
  })
  const content = document.createElement('div')
  Object.assign(content.style, {
    position: 'relative', width: '900px', height: '700px',
  })
  const canvas = document.createElement('canvas')
  canvas.width = 900
  canvas.height = 700
  Object.assign(canvas.style, {
    position: 'absolute', width: '900px', height: '700px',
  })
  const selected = document.createElement('div')
  selected.className = 'ewr-cell-selection-highlight-all'
  Object.assign(selected.style, {
    position: 'absolute', left: '100px', top: '70px', width: '80px',
    height: '20px', pointerEvents: 'none',
  })
  const cell = document.createElement('div')
  cell.setAttribute('role', 'gridcell')
  Object.assign(cell.style, {
    position: 'absolute', left: '250px', top: '100px', width: '140px', height: '30px',
  })
  content.append(canvas, selected, cell)
  scroller.appendChild(content)
  root.appendChild(scroller)
  document.body.appendChild(root)
  const container = document.createElement('div')
  document.body.appendChild(container)
  const locator = new ExcelActiveCellLocator()
  locator.getSheetContainer = () => root
  const renderer = new RowHighlighterApp(container, locator)
  renderer.options.selected.mode = renderer.options.hovered.mode = 'crosshair'
  try {
    for (const zoom of [1, 0.8, 1.25]) {
      root.style.zoom = String(zoom)
      for (const scroll of [0, 25]) {
        scroller.scrollTop = scroller.scrollLeft = scroll
        const bounds = scroller.getBoundingClientRect()
        const scaleX = bounds.width / scroller.offsetWidth
        const scaleY = bounds.height / scroller.offsetHeight
        const left = bounds.left + scroller.clientLeft * scaleX
        const top = bounds.top + scroller.clientTop * scaleY
        const right = left + scroller.clientWidth * scaleX
        const bottom = top + scroller.clientHeight * scaleY
        const rect = cell.getBoundingClientRect()
        renderer.hoverPoint = { x: rect.left + 5, y: rect.top + 5 }
        renderer.update()
        const visible = [...container.querySelectorAll('[data-source]')].filter(e => e.style.display !== 'none')
        assert(visible.filter(e => e.dataset.source === 'active' || e.dataset.source === 'hover').length === 4,
          'Excel keeps both selected and hovered axes with inner scrollbars')
        for (const element of visible) {
          const band = element.getBoundingClientRect()
          assert(band.left >= left - 0.1 && band.right <= right + 0.1,
            `Excel ${element.dataset.source} ${element.dataset.axis} avoids the vertical scrollbar`)
          assert(band.top >= top - 0.1 && band.bottom <= bottom + 0.1,
            `Excel ${element.dataset.source} ${element.dataset.axis} avoids the horizontal scrollbar`)
          // clientWidth/clientHeight are integers even at fractional zoom.
          assert(Math.abs(element.dataset.axis === 'row'
            ? band.width - (right - left) : band.height - (bottom - top)) < 1,
            `Excel ${element.dataset.axis} spans the visible cell area at zoom ${zoom}: ` +
            `${band.width}x${band.height}, expected ${right - left}x${bottom - top}`)
        }
        for (const point of [
          { x: (right + bounds.right) / 2, y: top + 50 * scaleY },
          { x: left + 50 * scaleX, y: (bottom + bounds.bottom) / 2 },
        ]) {
          renderer.hoverPoint = point
          renderer.update()
          assert([...container.querySelectorAll('[data-source]')].every(e =>
            e.style.display === 'none' || e.dataset.source === 'active' || e.dataset.source === 'active-center'),
          'Moving onto an Excel scrollbar clears hover guides')
        }
      }
    }
  } finally {
    container.remove()
    root.remove()
  }
}
