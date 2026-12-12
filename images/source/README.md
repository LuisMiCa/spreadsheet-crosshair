# Spreadsheet Crosshair icon sources

Selected artwork: **A1 / Clean**, refined and approved on 12 December 2026.
The editable SVGs use the blue selection guides, outlined selected cell, and
navy pointer from the approved design.

| PNG sizes | Active master | Idle master |
| --- | --- | --- |
| 16, 32 px | `icon-compact.svg` | `icon-idle-compact.svg` |
| 48, 128 px | `icon.svg` | `icon-idle.svg` |

The detailed artwork follows the latest sketch: a pale-cyan selected cell,
a 26-unit blue column band and 24-unit row band, and 3.6-unit dotted hover
guides. The cleaned-up pointer follows the latest edit: smaller, rotated
12 degrees counterclockwise, and fully inset from the frame. The dots are
spaced at 7.2-unit intervals and aligned at the intersection. Its idle
counterpart uses the same geometry and outline weights, with slate outlines
and a muted cyan cell. The compact artwork omits the dotted hover crosshair
and moves the pointer nearer the centre, enlarged about 18 percent, with an outlined slate
idle variant for when no workbook is ready.

To regenerate all eight transparent PNGs from the project root, run:

```sh
python tools/render_icons.py
```

The renderer uses a locally installed Chrome, Chromium, or Edge with no extra
Python dependencies. Use `--browser PATH` to select an executable. It renders
the SVGs directly at 16, 32, 48, and 128 px. Only the PNGs in the parent directory
are included in browser-store ZIPs; source artwork and design studies are excluded.

## Previous artwork

`pointer-guides.png` preserves the previous 1280 x 1280 **Pointer Guides** master,
created with the built-in **imagegen** tool on 29 November 2026. Its production
exports were resized with high-quality bicubic interpolation using .NET
System.Drawing. The master and original generation prompt remain here for history.

### Original generation prompt

Use case: logo-brand. Asset type: Chrome browser extension icon concept for Spreadsheet Crosshair, a tool that highlights the hovered or selected spreadsheet row and column. Primary request: create ONE polished original app icon emphasizing the mouse-hover function: a bold clearly recognizable arrow pointer at the intersection of one horizontal blue guide and one vertical blue guide, with a minimal active square cell at their intersection. Composition: one centered white or very pale-blue rounded-square tile, with a strong blue edge, occupying approximately 85 percent of a square canvas; transparent outside tile. The guides suggest spreadsheet row and column tracking; the dark-navy arrow is the dominant detail, points up-left, and uses a white separation edge so it stays distinct. Style: clean geometric flat graphic, crisp vector-like shapes, professional productivity tool. Palette: existing extension blue #0e65eb, dark navy, white, pale blue. Sparse composition designed to read at 16 x 16 pixels; thick forms, generous spacing, strong contrast. No words, letters, numbers, captions, watermarks, more than one cursor, elaborate grid, tiny detail, 3D, gradients, shadows, glossy effects, screen/device mockup or surrounding UI. One icon only; not a comparison sheet.
