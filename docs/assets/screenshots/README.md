# Product screenshots

## Current controls: version 1.1.0

`hovered-guides.png`, `selected-guides.png`, `keyboard-shortcuts.png` and
`services.png` were captured on 19 December 2026 from the packaged Chrome 1.1.0
extension in isolated browser profiles. These are unmodified browser screenshots
of the actual extension pages, in English. A public Zoho workbook supplied a live
workbook and worksheet context so all scope controls were available.

Each settings window measured 360 × 760 CSS pixels. Captures used a device scale
factor of 2, producing 720 × 1520 PNGs for clear enlargement and sharp display.

- `hovered-guides.png`: the Hovered tab at the top, with the scope controls,
  guide selector, patterned line style and opacity.
- `selected-guides.png`: the Selected tab scrolled to appearance and behaviour
  controls. Both row and column highlights are enabled; Hide guides while dragging
  a selection and Simplify multiple selections are checked. The sticky scope and
  guide tabs remain visible.
- `keyboard-shortcuts.png`: the expanded Keyboard shortcuts section with all six
  actions and Manage shortcuts. Assignments are unset in the fresh profile.
- `services.png`: Recent / Open within settings, with the Services tab showing all
  six supported services.

The source package, browser version, capture dimensions and image checksums are
recorded in `capture-manifest.json`. The local capture script is
`.DEV/capture_website_controls_110.py`. These images replace the four 1.0.0
Firefox control screenshots previously used on the homepage.

## Legacy workbook image: version 1.0.0

`google-sheets.png` is an edited version of a screenshot supplied by the
maintainer on 16 December 2026. It shows version 1.0.0 in Chrome on a Google
Sheets workbook containing fictitious order data. AI-assisted image editing
obscured the spreadsheet document ID in the address bar and added a mouse
pointer inside K11, above and to the right of the hovered guide intersection,
matching the Below row / Left of column settings. The edited export is
1705 × 923 pixels. This legacy file is no longer the homepage hero image.

Keep screenshots paired with the extension version used to capture them.
Capture fresh images from the real extension when its interface changes.
