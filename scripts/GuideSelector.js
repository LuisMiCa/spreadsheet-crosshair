// The diagram edits the same profiles as keyboard shortcuts and the renderer.
// Hover/focus previews live only in this control; only activation saves settings.
class GuideSelector {
  static targets = {
    above: { kind: 'lines', keys: ['above'], label: 'line_above', position: 'horizontal above' },
    below: { kind: 'lines', keys: ['below'], label: 'line_below', position: 'horizontal below' },
    left: { kind: 'lines', keys: ['left'], label: 'line_left', position: 'vertical left' },
    right: { kind: 'lines', keys: ['right'], label: 'line_right', position: 'vertical right' },
    'above-left': { kind: 'lines', keys: ['above', 'left'], label: 'lines_above_left', position: 'junction above left' },
    'above-right': { kind: 'lines', keys: ['above', 'right'], label: 'lines_above_right', position: 'junction above right' },
    'below-left': { kind: 'lines', keys: ['below', 'left'], label: 'lines_below_left', position: 'junction below left' },
    'below-right': { kind: 'lines', keys: ['below', 'right'], label: 'lines_below_right', position: 'junction below right' },
    'row-left': { kind: 'fill', keys: ['row'], label: 'row_highlight', text: 'row', position: 'fill row-left' },
    'row-right': { kind: 'fill', keys: ['row'], label: 'row_highlight', text: 'row', position: 'fill row-right' },
    'column-top': { kind: 'fill', keys: ['column'], label: 'column_highlight', text: 'column', position: 'fill column-top' },
    'column-bottom': { kind: 'fill', keys: ['column'], label: 'column_highlight', text: 'column', position: 'fill column-bottom' },
    crosshair: { kind: 'fill', keys: ['row', 'column'], label: 'crosshair_highlight', text: 'both', position: 'fill crosshair' },
  }

  static isLines(profile) {
    return CrosshairSettings.lineStyles.includes(profile.style)
  }

  static selection(profile) {
    const axes = CrosshairSettings.axes(profile.mode)
    const lines = this.isLines(profile)
    return {
      above: lines && axes.row && profile.rowPosition !== 'below',
      below: lines && axes.row && profile.rowPosition !== 'above',
      left: lines && axes.column && profile.columnPosition !== 'right',
      right: lines && axes.column && profile.columnPosition !== 'left',
      row: !lines && axes.row,
      column: !lines && axes.column,
    }
  }

  static toggle(profile, target) {
    const { kind, keys } = this.targets[target]
    const selection = this.selection(profile)
    const enabled = !keys.every(key => selection[key])
    for (const key of keys) selection[key] = enabled
    if (kind === 'fill') return {
      style: this.isLines(profile) ? 'highlight' : profile.style,
      mode: CrosshairSettings.mode(selection.row, selection.column),
    }
    return {
      style: this.isLines(profile) ? profile.style : 'lines',
      mode: CrosshairSettings.mode(selection.above || selection.below, selection.left || selection.right),
      rowPosition: selection.above && selection.below ? 'both'
        : selection.above ? 'above' : selection.below ? 'below' : profile.rowPosition,
      columnPosition: selection.left && selection.right ? 'both'
        : selection.left ? 'left' : selection.right ? 'right' : profile.columnPosition,
    }
  }

  constructor(element, source, onChange) {
    this.source = source
    this.element = element
    this.onChange = onChange
    this.diagram = element.querySelector('.guide-diagram')
    this.hint = element.querySelector('.guide-preview-hint')
    this.enabled = element.querySelector('[data-guides-enabled]')
    this.hint.id = `${source}-diagram-hint`
    this.diagram.setAttribute('aria-describedby', this.hint.id)
    for (const pattern of element.querySelectorAll('[data-pattern]')) {
      pattern.id = `${source}-pattern-${pattern.dataset.pattern}`
      pattern.setAttribute('viewBox', '0 0 16 16')
    }
    this.checkerId = `${source}-pattern-checks`
    // Keep checker tiles at 12 CSS pixels as the SVG fits the floating panel.
    const checker = element.querySelector('[data-pattern="checks"]')
    this.checkerSizeObserver = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect
      if (width > 0 && height > 0) checker.setAttribute('patternTransform', `scale(${300 / width} ${210 / height})`)
    })
    this.checkerSizeObserver.observe(this.diagram)
    for (const [target, definition] of Object.entries(GuideSelector.targets)) {
      const button = document.createElement('button')
      button.type = 'button'
      button.className = `guide-target ${definition.position}`
      button.dataset.guideTarget = target
      if (definition.text) {
        const label = document.createElement('span')
        label.textContent = ExtensionI18n.t(definition.text)
        button.appendChild(label)
      } else if (definition.keys.length === 1) {
        for (let i = 0; i < 3; i++) button.appendChild(document.createElement('i'))
      }
      button.addEventListener('pointerenter', () => { this.pointerTarget = target; this.preview() })
      button.addEventListener('pointerleave', () => { this.pointerTarget = null; this.preview() })
      button.addEventListener('focus', () => { this.focusTarget = button.matches(':focus-visible') ? target : null; this.preview() })
      button.addEventListener('blur', () => { this.focusTarget = null; this.preview() })
      button.addEventListener('click', () => {
        if (!this.disabled) this.onChange(GuideSelector.toggle(this.profile, target))
      })
      this.diagram.appendChild(button)
    }
    this.enabled.addEventListener('click', () => {
      if (!this.disabled) this.onChange({ mode: this.profile.mode === 'none' ? this.profile.lastMode : 'none' })
    })
    const styles = {
      'line-style': value => ({ style: value === 'patterned' ? 'patterned-lines' : 'lines', contrastOutline: value === 'outlined' }),
      'fill-style': value => ({ style: value === 'checkered' ? 'patterned'
        : CrosshairSettings.borderedStyles.includes(this.profile.style) ? this.profile.style : 'highlight' }),
      'border-style': value => ({ style: { none: 'highlight', solid: 'bordered', patterned: 'patterned-borders' }[value] }),
    }
    for (const [name, patch] of Object.entries(styles)) {
      for (const input of element.querySelectorAll(`[data-${name}]`)) {
        input.name = `${source}-${name}`
        input.id = `${source}-${name}-${input.value}`
        input.addEventListener('change', () => {
          if (!this.disabled && input.checked) this.onChange(patch(input.value))
        })
      }
    }
  }

  localize() {
    if (this.locale === ExtensionI18n.locale) return
    this.locale = ExtensionI18n.locale
    this.enabled.setAttribute('aria-label', ExtensionI18n.t(`guides_${this.source}`))
    this.diagram.setAttribute('aria-label', ExtensionI18n.t(`diagram_${this.source}`))
    for (const button of this.diagram.querySelectorAll('[data-guide-target]')) {
      const definition = GuideSelector.targets[button.dataset.guideTarget]
      const label = ExtensionI18n.t(definition.label)
      button.setAttribute('aria-label', label)
      button.title = ExtensionI18n.t('toggle_target', [label.toLowerCase()])
      if (definition.text) button.querySelector('span').textContent = ExtensionI18n.t(definition.text)
    }
  }

  render(profile, disabled) {
    this.localize()
    this.profile = profile
    this.disabled = disabled
    const lines = GuideSelector.isLines(profile)
    const on = profile.mode !== 'none'
    this.enabled.setAttribute('aria-checked', String(on))
    this.element.querySelector('[data-guides-status]').textContent = ExtensionI18n.t(on ? 'guides_on' : 'guides_off')
    this.diagram.dataset.family = lines ? 'lines' : 'fill'
    this.diagram.dataset.mode = profile.mode
    const selection = GuideSelector.selection(profile)
    for (const button of this.diagram.querySelectorAll('[data-guide-target]')) {
      const keys = GuideSelector.targets[button.dataset.guideTarget].keys
      button.setAttribute('aria-pressed', keys.every(key => selection[key]) ? 'true'
        : keys.some(key => selection[key]) ? 'mixed' : 'false')
    }
    this.element.querySelector('.line-style-field').hidden = !lines
    this.element.querySelector('.fill-style-field').hidden = lines
    this.element.querySelector('.border-style-field').hidden = lines || profile.style === 'patterned'
    const outlined = lines && profile.contrastOutline
    const values = {
      'line-style': profile.style === 'patterned-lines' ? 'patterned' : outlined ? 'outlined' : 'solid',
      'fill-style': profile.style === 'patterned' ? 'checkered' : 'solid',
      'border-style': { bordered: 'solid', 'patterned-borders': 'patterned' }[profile.style] ?? 'none',
    }
    for (const [name, value] of Object.entries(values)) {
      for (const input of this.element.querySelectorAll(`[data-${name}]`)) {
        input.checked = input.value === value
        input.disabled = !on
      }
    }
    this.element.querySelector('.outline-hint').hidden = profile.style !== 'lines' || !outlined || profile.colorMode !== 'balance'
    // Show the selection clearly even when the real guides are white or invisible.
    // The spreadsheet itself remains the live preview of appearance settings.
    this.paint(this.element.querySelector('.selected-guides'), {
      ...profile,
      style: lines ? 'lines' : profile.style,
      color: lines ? '#000000' : '#38759b',
      opacity: lines ? 1 : profile.style === 'patterned' ? 0.3 : 0.5,
      thickness: 5,
      contrastOutline: false,
      patternSpacing: 12,
    })
    this.preview()
  }

  clearPreview() {
    this.pointerTarget = this.focusTarget = null
    this.preview()
  }

  preview() {
    if (!this.profile) return
    const target = this.disabled ? null : this.pointerTarget ?? this.focusTarget
    const group = this.element.querySelector('.preview-guides')
    this.diagram.dataset.preview = target ?? ''
    if (!target) {
      group.replaceChildren()
      this.hint.textContent = ExtensionI18n.t(this.disabled ? 'scope_read_only' : 'diagram_hint')
      return
    }
    const { kind, keys, label } = GuideSelector.targets[target]
    const selected = GuideSelector.selection(this.profile)
    this.hint.textContent = ExtensionI18n.t(keys.every(key => selected[key]) ? 'hide_target' : 'show_target', [ExtensionI18n.t(label).toLowerCase()])
    const profile = { ...this.profile, style: kind === 'lines' ? 'lines' : 'highlight',
      mode: kind === 'lines'
        ? CrosshairSettings.mode(keys.includes('above') || keys.includes('below'), keys.includes('left') || keys.includes('right'))
        : CrosshairSettings.mode(keys.includes('row'), keys.includes('column')),
      rowPosition: keys.includes('above') ? 'above' : 'below',
      columnPosition: keys.includes('left') ? 'left' : 'right',
      color: kind === 'lines' ? '#d83c56' : '#3668da', opacity: kind === 'lines' ? 0.9 : 0.24,
      thickness: 3, contrastOutline: false,
    }
    this.paint(group, profile)
  }

  paint(group, profile) {
    group.replaceChildren()
    if (profile.mode === 'none' || profile.opacity === 0) return
    const append = (tag, attributes) => {
      const node = document.createElementNS('http://www.w3.org/2000/svg', tag)
      for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, value)
      group.appendChild(node)
      return node
    }
    group.setAttribute('opacity', profile.opacity)
    const selection = GuideSelector.selection(profile)
    if (GuideSelector.isLines(profile)) {
      for (const [edge, path] of Object.entries({ above: 'M0 70H300', below: 'M0 140H300', left: 'M100 0V210', right: 'M200 0V210' })) {
        if (!selection[edge]) continue
        const common = { d: path, fill: 'none', 'vector-effect': 'non-scaling-stroke' }
        append('path', { ...common, 'data-line': edge,
          stroke: profile.color,
          'stroke-width': profile.thickness,
        })
      }
      return
    }
    const path = selection.row && selection.column ? 'M100 0H200V70H300V140H200V210H100V140H0V70H100Z'
      : selection.row ? 'M0 70H300V140H0Z' : 'M100 0H200V210H100Z'
    const center = 'M100 70H200V140H100Z'
    const strength = profile.areaStrength
    const fill = profile.style === 'patterned' ? `url(#${this.checkerId})` : profile.color
    const bordered = CrosshairSettings.borderedStyles.includes(profile.style)
    if (bordered) group.removeAttribute('opacity')
    const fillOpacity = bordered ? profile.opacity : 1
    append('path', { d: strength < 1 ? `${path} ${center}` : path, 'fill-rule': 'evenodd',
      'data-fill': profile.mode, fill, ...(bordered ? { opacity: fillOpacity } : {}),
    })
    if (strength > 0 && strength < 1) {
      append('path', { d: center, fill, opacity: fillOpacity * strength })
    }
    if (bordered) {
      // Borders use their own opacity, as they do over the spreadsheet.
      append('path', { d: path, fill: 'none', stroke: '#111', 'stroke-width': 3, 'vector-effect': 'non-scaling-stroke' })
      append('path', { d: path, fill: 'none', stroke: '#fff', 'stroke-width': 1.5,
        'stroke-dasharray': profile.style === 'patterned-borders' ? `${profile.patternSpacing / 2}` : 'none',
        'vector-effect': 'non-scaling-stroke',
      })
    }
  }
}
