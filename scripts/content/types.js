// @ts-check

/**
 * @typedef {Object} HighlightRect
 * @property {number} x
 * @property {number} y
 * @property {number} width
 * @property {number} height
 * @property {{ x: number, y: number, width: number, height: number }} [clip]
 */

/**
 * @typedef {Object} ActiveCellLocator
 * @property {() => Array<HighlightRect>} getHighlightRectList
 * @property {() => HTMLElement | undefined | null} getSheetContainer
 * @property {(element: Element) => HighlightRect} [getClipRect]
 * @property {() => Partial<CSSStyleDeclaration>} getSheetContainerStyle
 * @property {() => string} getSheetKey
 */
