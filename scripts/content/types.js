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
 * @property {() => Array<{key: string, rects: Array<HighlightRect>, active?: boolean, stable?: boolean}>} [getSelectionGroups]
 * @property {() => HTMLElement | undefined | null} getSheetContainer
 * @property {(element: Element) => HighlightRect} [getClipRect]
 * @property {(canvas: HTMLCanvasElement, point: { x: number, y: number }, axes: { row?: boolean, column?: boolean }) => HighlightRect | undefined} [getHoverCanvasRect]
 * @property {() => Partial<CSSStyleDeclaration>} getSheetContainerStyle
 * @property {() => string} getSheetKey
 * @property {() => HighlightRect} [getViewport]
 * @property {(point: { x: number, y: number }) => HighlightRect | undefined} [getHoverRect]
 * @property {() => HTMLElement | null} [getTabRoot]
 * @property {() => any} [getContext]
 * @property {() => Window} [getPanelWindow]
 * @property {string} [changeEvent]
 */
