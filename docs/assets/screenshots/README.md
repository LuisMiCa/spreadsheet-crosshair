# Product screenshots

## Chrome

The **Dragging and multiple selections** screenshot uses a local 1.2.1 build
with the updated pattern spacing hint. The other five use 1.2.0. Image-specific
capture details in the manifest override the gallery defaults.

These six unmodified screenshots show the packaged extension running in English
in isolated Chrome profiles. A public Zoho workbook supplied the workbook and
worksheet context. The images show only the extension panel.

Each capture uses a 360 x 760 CSS pixel viewport at 2x scale (720 x 1520 PNG).
The [capture manifest](capture-manifest.json) records capture dates, browser version,
package checksum and individual image checksums.

| Image | Settings shown |
| --- | --- |
| [Hovered guides](hovered-guides.png) | Default patterned lines below the row and left of the column. |
| [Keep the centre clear](selected-guides.png) | Selected area strength at 0% with an orange Overlay fill at 30% opacity. |
| [Dragging and multiple selections](selection-options.png) | Both selection options enabled with patterned row and column lines. |
| [Colour modes](colour-modes.png) | Outlined Hovered guides with Balance, a purple tint and 70% effect strength. |
| [Keyboard shortcuts](keyboard-shortcuts.png) | All six actions and Manage shortcuts in a new profile. |
| [Recent / Open](services.png) | The Services tab with all six supported editors. |

The local capture scripts are in `.DEV/website-controls-1.2.0/`. Recapture the
controls from the packaged extension when its interface changes. The website's
[demonstration video](../videos/README.md) has its own version and capture notes.
