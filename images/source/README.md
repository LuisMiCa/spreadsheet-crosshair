# Extension icon sources

The editable SVG masters generate the active and idle extension icons:

| PNG sizes | Active master | Idle master |
| --- | --- | --- |
| 16, 32 px | `icon-compact.svg` | `icon-idle-compact.svg` |
| 48, 128 px | `icon.svg` | `icon-idle.svg` |

The compact artwork keeps the pointer and selected cell clear at toolbar sizes.
The detailed artwork adds the dotted hover crosshair.

Regenerate all eight transparent PNGs from the project root:

```sh
python tools/render_icons.py
```

The renderer uses a locally installed Chrome, Chromium, or Edge without extra
Python dependencies. Use `--browser PATH` to select an executable. Only the PNGs
in the parent directory are included in extension packages; the SVG masters
remain editable source files.
