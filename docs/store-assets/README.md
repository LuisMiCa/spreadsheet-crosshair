# Browser-store submission materials

This folder holds version-controlled materials for browser-store listings.
Keep assets in a subfolder for their target store. These files are separate from
the website's product screenshots and are excluded from extension ZIPs by the
packager's runtime-file list.

Publisher: **LuMiCa Tools**. Product: **Spreadsheet Crosshair**.

## Release preparation: 1.1.0

The interface is frozen for this release. The store icon below is ready; fresh
screenshots and promotional exports still need to be prepared before submission.
Capture the actual 1.1.0 interface, showing the sticky Hovered/Selected tabs and
the new Selected options. The website's existing captures show 1.0.0 and should
not be submitted as current 1.1.0 screenshots.

After the final assets are ready, rebuild both browser packages from the intended
release commit and record their hashes. A version bump and local commits do not
publish a GitHub release or submit either package to a browser store.

## Chrome Web Store

| File | Purpose | Specification |
| --- | --- | --- |
| [chrome/icon128.png](chrome/icon128.png) | Upload to the listing's Store icon field | 128 × 128 px RGBA PNG; centered 96 × 96 px artwork with 16 px transparent margins |
| [chrome/icon128.svg](chrome/icon128.svg) | Editable source for the store icon | 128 × 128 px transparent canvas with the existing detailed icon artwork scaled uniformly |

The icon retains the design, colours and outline from
[`images/source/icon.svg`](../../images/source/icon.svg). Its original artwork
occupies a 120 × 120 px raster bounding box at coordinates 4–123. The store SVG
maps that region into a 96 × 96 px area at coordinates 16–111. The PNG is rendered
directly from this vector source rather than resampling the runtime PNG.

The hover crosshair uses alternating black and white, square-ended segments to
match the extension's Patterned Lines appearance.
The arms have a shared white center, and their black end segments meet the frame.

Export the store SVG at **128 × 128 px**, with a transparent background, when
regenerating its PNG. If the main icon changes, update the store SVG from the
same artwork and regenerate the PNG. The runtime icons and website icon have
their own exports; `tools/render_icons.py` does not regenerate this store asset.

See Google's [store icon guidance](https://developer.chrome.com/docs/webstore/images#icons).
Future store-sized screenshots and promotional tiles belong in this subfolder;
check their current dimensions and content requirements before adding them.
