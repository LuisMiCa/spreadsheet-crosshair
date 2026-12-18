// @ts-check
/// <reference path="./RowHighlighterApp.js" />

class HighlightScheduler {
  /**
   * @param {RowHighlighterApp} app
   * @param {boolean} [trackSheetPaints] Follow Sheets' delayed selection paints.
   * @param {boolean} [observeSelectionChanges] Follow DOM selection paints, including Excel's mouse drags.
   * @param {() => boolean} [isAvailable] Stop work when the owning extension context expires.
   */
  constructor(app, trackSheetPaints = false, observeSelectionChanges = trackSheetPaints, isAvailable = () => true) {
    this.app = app
    this.trackSheetPaints = trackSheetPaints
    this.isAvailable = isAvailable
    /** @type {number | null} */
    this.frame = null
    this.scrollUntil = 0
    this.needsRender = false
    this.generation = 0
    /** @type {HTMLElement | null | undefined} */
    this.sheet = null
    this.observer = observeSelectionChanges
      ? new MutationObserver((records) => this._sheetChanged(records))
      : null
  }

  request() {
    if (!this.isAvailable()) return
    this.needsRender = true
    this._queue()
  }

  _queue() {
    if (this.frame !== null) return
    const generation = this.generation
    this.frame = window.requestAnimationFrame((time) => {
      if (generation !== this.generation) return
      this.frame = null
      if (!this.isAvailable() || document.hidden) return
      this._observeSheet()
      // During a thumb drag, selection mutations render immediately below.
      // Avoid measuring the old DOM again before Sheets applies its paint.
      if (
        this.needsRender ||
        (this.app.isHoverEnabled && this.app.hoverPoint) ||
        time >= this.scrollUntil
      ) this._render()
      // Native thumb drags can stop emitting DOM pointer events while Sheets
      // is still applying the last scroll. Follow those paints, then stop.
      if (this.trackSheetPaints && time < this.scrollUntil) this._queue()
    })
  }

  scroll() {
    if (!this.isAvailable()) return
    if (this.trackSheetPaints) {
      this.scrollUntil = performance.now() + 80
      this._queue()
    } else this.request()
  }

  stop() {
    this.generation++
    if (this.frame !== null) window.cancelAnimationFrame(this.frame)
    this.frame = null
    this.scrollUntil = 0
    this.needsRender = false
    this.observer?.disconnect()
    this.sheet = null
  }

  _observeSheet() {
    if (!this.observer) return
    const sheet = this.app.locator.getSheetContainer()
    if (sheet === this.sheet) return
    this.observer.disconnect()
    this.sheet = sheet
    if (sheet) {
      this.observer.observe(sheet, {
        subtree: true,
        childList: true,
        attributes: true,
        attributeFilter: ['style', 'class', 'width', 'height'],
      })
    }
  }

  _render() {
    this.needsRender = false
    this.app.update()
  }

  /** @param {Array<MutationRecord>} records */
  _sheetChanged(records) {
    if (!this.isAvailable() || document.hidden) return
    const relevant = records.some(({ type, target }) =>
      type === 'childList' || this.app.geometryDependencies.has(target) ||
      (target instanceof Element && target.matches(
        '.active-cell-border, .selection, ' +
        '[class*="ewr-cell-selection"], [class*="ewr-discontinuous-selection"]'
      ))
    )
    if (!relevant) return
    // Mutation observers run after the editor updates the selection DOM and before
    // that frame is painted. Waiting for another RAF adds a visible frame of lag.
    this._observeSheet()
    this._render()
  }
}
