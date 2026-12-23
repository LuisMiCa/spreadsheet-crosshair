# Spreadsheet Crosshair

[Website](https://luismica.github.io/spreadsheet-crosshair/) ·
[Chrome Web Store](https://chromewebstore.google.com/detail/spreadsheet-crosshair/gcggdojfkjjdfgmihpbhmgnfhheedljp) ·
[Source code](https://github.com/LuisMiCa/spreadsheet-crosshair) ·
[Report an issue](https://github.com/LuisMiCa/spreadsheet-crosshair/issues) ·
[Email support](mailto:lumica.tools@gmail.com) ·
[Contribute](CONTRIBUTING.md)

Row and column guides for **Google Sheets**, **Microsoft Excel Online**,
**ONLYOFFICE DocSpace**, **CryptPad**, **Zoho Sheet**, and **WPS Sheets**, with
optional mouse-hover markers that work alongside selected-cell highlighting.

Maintained by **Luis Carvalho**. This is an independent fork of
[Sheets Row Highlighter](https://github.com/matsu7089/sheets-row-highlighter)
by [matsu7089](https://addons.mozilla.org/ja/firefox/user/16565021/).
See [NOTICE](NOTICE) for attribution and a description of the changes.

**Version 1.1.1 is available in the
[Chrome Web Store](https://chromewebstore.google.com/detail/spreadsheet-crosshair/gcggdojfkjjdfgmihpbhmgnfhheedljp)**,
published on 21 December 2026. Browser packages are also available from GitHub
Releases. A Firefox Add-ons listing is being prepared; a separate Microsoft Edge
Add-ons listing is planned. Edge and Brave can already use the Chrome Web Store listing.

## Features

- A movable, vertically resizable settings panel inside the spreadsheet, with
  changes applied immediately. CryptPad uses the same controls in the toolbar popup.
- A toolbar helper outside spreadsheets, with links to CryptPad, Excel, Google Sheets, ONLYOFFICE, WPS Sheets, and Zoho Sheet.
  An outlined icon means no workbook is ready; the coloured icon opens settings.
- A shared **Recent / Open** list in the toolbar helper and settings panel. Switch
  to open workbooks or reopen up to 10 recently used spreadsheets.
- Independent Selected and Hovered guides with an interactive selector for
  individual line edges, row highlights, column highlights, or both.
- Six appearances: Solid Lines, Patterned Lines, Highlight, Highlight with solid
  borders, Highlight with patterned borders, and Checkered highlight.
- Independent row/column line positions and thickness; static black-and-white
  patterns with adjustable opacity and spacing or pattern size.
- Overlay, Blend, or Balance, with adjustable opacity or
  effect strength.
- Independent line thickness and optional contrast outlines for coloured lines.
- Global defaults with optional workbook and worksheet overrides.
- Selected guides hide during mouse-drag range selection by default and return
  on release. Turn off **Hide guides while dragging a selection** under Selected
  to keep them visible. Hovered guides stay hidden while a mouse button is held
  over the spreadsheet; settings controls keep the live hover preview visible.
- **Simplify multiple selections**, enabled by default under Selected, limits
  Row + Column guides to the active range when separate ranges are selected.
  The option applies only when both axes are enabled. Pane fragments of one range
  remain together. When an editor has no active-range marker, the
  focused or newly added range is used; ambiguous focus waits for a clear selection.
- Keyboard shortcuts show/hide all guides, show/hide either guide independently,
  and cycle Selected or Hovered through row, column, both, and none.
- Improved clipping around frozen panes, headers, and scrollbars, with rendering
  scheduled around selection and scroll updates.
- Local processing and settings storage. No analytics or data uploads.

## Browser compatibility

Supported desktop browsers are **Chrome**, **Microsoft Edge**, **Brave**, and
**Firefox**. Brave has been manually tested alongside Chrome and Edge. Other
Chromium-based desktop browsers have not been verified.

## Install from the Chrome Web Store

Open the [Spreadsheet Crosshair listing](https://chromewebstore.google.com/detail/spreadsheet-crosshair/gcggdojfkjjdfgmihpbhmgnfhheedljp)
in Chrome, Microsoft Edge or Brave on desktop.

1. Select the store's install button: **Add to Chrome**, **Get** or **Add to Brave**,
   depending on the browser. Edge may ask you to allow extensions from other stores.
2. Review the requested permissions and confirm installation.
3. Open or reload a supported spreadsheet, then click the extension icon to open
   its settings. You can pin the icon using the browser's Extensions menu.

Store installations receive automatic updates. For browser-specific instructions,
see [Microsoft Edge help](https://support.microsoft.com/en-us/edge/add-turn-off-or-remove-extensions-in-microsoft-edge)
and [Brave help](https://support.brave.app/hc/en-us/articles/360017909112-How-can-I-add-extensions-to-Brave).

### Enhanced Safe Browsing warning

With Chrome's Enhanced protection enabled, you may see **"This extension is not
trusted by Enhanced Safe Browsing"** during installation or on the extensions page.
This trust status is separate from store approval. Google says new developers
generally take a few months to become trusted. The warning alone is not a malware
verdict. Review the extension's permissions and source when deciding whether to
install it. See
[Google's explanation](https://support.google.com/chrome/answer/2664769?hl=en#zippy=%2Cinstall-with-enhanced-protection).

## Install from GitHub

Open [GitHub Releases](https://github.com/LuisMiCa/spreadsheet-crosshair/releases)
and expand **Assets** for the version you want to try. Download the package
ending in **`-chrome.zip`** for Chrome, Microsoft Edge or Brave, or
**`-firefox.zip`** for Firefox. These packages are ready to load; Python is only
needed when building from source. GitHub's automatic **Source code (zip)** download is the repository
archive and contains the Chrome manifest, so Firefox users should use the
Firefox release asset.

### Chrome, Microsoft Edge and Brave

1. Extract the `-chrome.zip` package into a folder you intend to keep.
2. Open `chrome://extensions` in Chrome, `edge://extensions` in Edge, or
   `brave://extensions` in Brave.
3. Enable **Developer mode**.
4. Choose **Load unpacked** and select the extracted folder containing
   `manifest.json`.
5. Open or reload a supported spreadsheet, then click the extension icon to
   open its settings. You can pin the icon using the browser's Extensions menu.

The unpacked extension stays installed across browser restarts. Keep its folder
in place: the browser loads the files from that location. To update, extract the
new package into the same folder, click **Reload** on the extensions page, and
reload your spreadsheet tabs. GitHub installations currently update manually.

### Firefox: temporary installation

The current `-firefox.zip` release package is unsigned and can be loaded for
testing in ordinary Firefox:

1. Download the `-firefox.zip` package and leave it zipped.
2. Open `about:debugging#/runtime/this-firefox`.
3. Choose **Load Temporary Add-on** and select the ZIP.
4. Open or reload a supported spreadsheet and click the extension icon.
5. Allow access to the matching spreadsheet sites when Firefox asks. Excel can
   use both `excel.cloud.microsoft` and `officeapps.live.com` for editor frames.

**Firefox removes temporary add-ons when it restarts.** Repeat steps 2–3 after
each restart. Using **Load Temporary Add-on** has this behavior in Developer
Edition and Nightly too. For a persistent installation, use one of the following
methods.

### Firefox: persistent installation for testing

Advanced testers can keep an unsigned build installed in **Firefox Developer
Edition** or **Firefox Nightly**. Use a separate testing profile because the
following preference disables add-on signature enforcement for that profile.
Ordinary Firefox Release does not support this bypass.

1. Open Developer Edition or Nightly with your testing profile.
2. Open `about:config`, find `xpinstall.signatures.required`, and set it to `false`.
3. Make a copy of the `-firefox.zip` package and change the copy's extension to
   `.xpi`, for example `spreadsheet-crosshair-VERSION-firefox-unsigned.xpi`.
   An XPI is a ZIP with a different filename extension; renaming it does not sign it.
4. Open `about:addons`, use the gear menu, and choose **Install Add-on From File**.
5. Select the unsigned XPI and accept the installation prompts, then reload your
   spreadsheet tabs. This installation stays installed after a browser restart.

Use **Install Add-on From File** for this method. Loading the same build through
`about:debugging` still creates a temporary installation. The Firefox package
already includes the fixed add-on ID needed for persistent testing.

### Firefox: signed GitHub releases

A **Mozilla-signed XPI** can stay installed in ordinary Firefox even before the
extension has a public Firefox Add-ons listing. The maintainer can obtain signing
for self-distribution through Mozilla's **unlisted** channel and publish that XPI
as a GitHub release asset.

When a signed XPI is provided, download it, open `about:addons`, and choose
**gear menu → Install Add-on From File**. Select the signed XPI and accept the
prompts. This is the recommended persistent installation for ordinary Firefox;
it uses the browser's normal signature checks. The Firefox ZIP provided here is
unsigned. Updates from GitHub are installed manually.

### Building from source

Chrome, Edge and Brave can load a checkout of this repository directly using
**Load unpacked**. For Firefox, use Python 3.10 or later to build the Firefox-specific
package:

```sh
python tools/package.py --browser firefox
```

Load the resulting `dist/*-firefox.zip` using the relevant Firefox instructions
above. Reload the extension and the spreadsheet tab after making changes. If
Firefox holds a loaded ZIP open, remove the temporary add-on and close Firefox
before rebuilding that same ZIP, then reopen Firefox and load the rebuilt file.

See Mozilla's instructions for [temporary installation](https://extensionworkshop.com/documentation/develop/temporary-installation-in-firefox/),
[persistent development testing](https://extensionworkshop.com/documentation/develop/testing-persistent-and-restart-features/)
and [signing for self-distribution](https://extensionworkshop.com/documentation/publish/signing-and-distribution-overview/).

A separate installation has its own local preferences. Settings from the original
extension do not transfer automatically. Running both extensions on the same page
may cause overlapping highlights; disable the original when trying this fork.

## ONLYOFFICE DocSpace

Hosted DocSpace links such as `https://docspace-example.onlyoffice.com/doceditor?fileId=1234`
are supported. Reload the extension and the spreadsheet tab after
updating. Allow site access to the matching `onlyoffice.com` editor host if the
browser asks. The toolbar becomes coloured when the spreadsheet is ready.

Selected and Hovered guides share the existing appearances, shortcuts, settings
panel, and workbook/worksheet scopes. A page-world bridge reads the editor's
canvas geometry, including frozen panes, merged hover cells, hidden headings,
and zoom. Production SDKs rename internal layout members, so the adapter resolves
them through the exported active-cell getter and numeric geometry schemas rather
than assuming source-code names. It reads document titles and worksheet identifiers but never cell
values, download URLs, or authentication tokens. The top-level DocSpace file ID
identifies workbook settings and the normal reopening link, independently of
temporary editor version keys.

Only hosted editor frames on `*.onlyoffice.com` are included. Self-hosted
ONLYOFFICE and Nextcloud installations need separate host registration and are
not included. Right-to-left worksheets and print preview hide the
guides because they use different coordinate systems. An unrecognized editor
version also leaves guides hidden. The adapter has automated fixture coverage.
The ONLYOFFICE service launcher opens the [public account page](https://www.onlyoffice.com/signup),
where users can sign in to their own accounts or create one.

## CryptPad

Spreadsheets on `https://cryptpad.fr/sheet/` are supported, including the editor
frames hosted on `https://sandbox.cryptpad.info`. Allow these sites if the browser
asks after updating the extension, then refresh the spreadsheet tab. The coloured
toolbar icon opens the settings popup in the browser toolbar.
The same guide appearances, keyboard commands, and workbook/worksheet scopes apply.
The popup reopens at the active scope. It remembers its Hovered/Selected tab and
scroll position for the same workbook and worksheet in the same browser tab.
This temporary interface state uses browser-session memory and clears when the
tab closes or the browser restarts. A worksheet or applied-scope change starts
with the current scope instead of restoring an unrelated view.

CryptPad's editor shares the canvas geometry adapter, including its legacy
`editor` global. The extension does not read spreadsheet values or encryption keys
from CryptPad's application state. Key-free v3 hidden-hash links can appear in
Recents. Older v0-v2 links can contain encryption keys: they appear only in Open,
and their settings use a SHA-256 fingerprint instead of saving the private link.
Opening an existing private-link workbook switches to its tab without retaining
its address. Display flags, version keys, and owner keys are omitted from saved
hidden-hash links. Reopening a hidden-hash link requires CryptPad to still have
the document keys in your account or browser. Other CryptPad instances need
separate host registration and are not included.

## Zoho Sheet

Zoho's native spreadsheet renderer is enabled on the `sheet` and `workdrive`
hosts of `zoho`, `zohopublic`, and `zohoexternal` for the US, EU, India, Australia,
China, Japan, UAE, Canada, and Saudi Arabia. Canada's private service uses
`zohocloud.ca`. The region list follows
[Zoho's WorkDrive data-centre documentation](https://www.zoho.com/workdrive/developer/docs/api/v1/getting-started-multi-dc-support.html).
Only these explicit service hosts are registered; branded custom domains need
separate site registration. Standard Zoho editor frames embedded in another
page can still be detected when their own URL matches.

Recognized document routes include `/sheet/open/<id>`, `/sheet/published/<id>`,
private WorkDrive `/file/<id>`, and external WorkDrive `/external/<id>` or
`/embed/<id>`. A generic WorkDrive or external file is treated as a spreadsheet
only after a live grid is detected, or when an existing recent entry or a
spreadsheet filename identifies a sleeping tab. PDF previews, login prompts,
and unsupported renderers keep the toolbar inactive. The extension does not
change account permissions, password requirements, or OTP checks.

The coloured toolbar icon opens the movable, vertically resizable floating
settings panel. Selection and hover use native cell geometry, including variable
dimensions, merged cells, zoom, scrolling, and frozen panes. RTL grids remain
unsupported. URL-only workbook navigation refreshes the settings scope.

Private Sheet and WorkDrive aliases share a settings identity within their
data centre. Published links retain their existing settings keys. Saved document
and share links omit query parameters and fragments. Unknown editor query
formats can use native document metadata and appear in Open without saving a
temporary reopening URL. Reload the extension and spreadsheet after updating.

Public viewing and floating settings have been checked live in Chrome and
Firefox without an account. Regular, shared, regional, and wrapper routes are
covered by fixtures; authenticated account-only editors still need live account
verification. The launcher opens the general Zoho Sheet service page.

## WPS Sheets

WPS spreadsheet documents on `eu.wps.com` and `global.wps.com` are registered.
The coloured toolbar icon opens the floating settings panel when the native
spreadsheet grid is ready. Both Hovered and Selected guides are available. Use a
Workbook override with Selected off if you prefer WPS's own selection highlighting.
Guides are drawn above the native grid. In same-origin shared viewers, settings
open above the outer toolbar and continue to control the embedded spreadsheet.

The adapter reads WPS's native cell hit test and per-pane layout, including
variable row/column sizes, merged cells, hidden columns, zoom, and frozen panes.
It leaves the native selection and document data alone. A small geometry snapshot
is checked while the page is visible as a fallback. Native scrollbar thumb
updates trigger the next guide frame directly, including during horizontal and
vertical drags and their final paint after release. RTL worksheets, print preview,
and unrecognized renderer versions keep
the guides hidden.

Normal `/l/<share-id>` links, `/docs/view/l/<share-id>` viewers, and the
`/cms/docs/d/<share-id>` and `/cms/docs/preview?sid=<share-id>` wrappers use the
same workbook identity within a region. Saved links reopen the browser editor,
retain explicit read-only mode, and omit tracking, creation options, passwords,
and API tokens. Since WPS uses these routes for multiple document types, a ready
spreadsheet, known recent entry, or spreadsheet filename is needed for Open.
The Services card opens WPS Cloud and uses the native spreadsheet tab icon.

The EU shared spreadsheet is checked live without an account. Global/account-only
views and non-default frozen/merged layouts also have fixture coverage; additional
live account validation is still needed. Other regional hosts and
`docworkspace.com` aliases need a verified editor example before registration.
The Academy site's small HTML-table demo is not treated as the WPS editor.

## Settings panel and scopes

Use the flag button beside **Close** to choose **English**,
**Português (Portugal)**, **Português (Brasil)**, **Español**, **Français**,
**Deutsch**, **Italiano**, **日本語**, **简体中文**, **繁體中文**, **हिन्दी**,
or **Browser language**. The saved choice overrides the
browser language for the extension interface and updates other open panels,
the toolbar popup, and About immediately. It is shared across workbooks and
remains after Reset settings. Browser language selects the matching supported
language and falls back to English. Brazilian Portuguese and both Chinese scripts
are distinguished; Traditional Chinese is also used for Hong Kong and Macau.
The language menu scrolls in short windows. A small notice in the menu and About
explains that translations were made with AI and welcomes corrections.
The browser's own extension listing and
keyboard-command descriptions continue to use its language setting.

Keep the panel open while working in the grid. It follows the active workbook and
worksheet; every change saves and applies immediately.
On every opening, and when switching workbooks or worksheets, the panel opens the
settings group that applies: Worksheet, then Workbook, then Global.
The **Scope** control has a name button and a radio circle for each scope.
Click a name to view its settings without changing which scope applies. Select
its circle to activate that scope and open its editable controls. Other scopes
remain read-only. The blue outline marks the viewed scope; the filled circle
marks the scope in use. When they differ, a short note names both scopes.

The panel initially fits the visible controls and keeps adjusting as you switch
guide tabs or reveal options. Turning guides off leaves their settings visible
but disabled, preserving the panel height and scroll position. It uses the
available window height and scrolls
when the controls cannot all fit. Only the settings below the header scroll;
the title and close button stay visible. Drag the bottom edge to choose a height;
automatic fitting then stops for that page. Drag the header to move the panel.
Use the **×** button or the extension icon to hide it. **Escape** closes the panel
while its controls have focus; if a colour picker is open, Escape closes that first.
Clicking a cell keeps the panel open.

Overlay offers a colour preview and hex field that open a continuous colour
picker. The larger quick-colour swatches mark the current choice with a tick.
Blend and Balance show a keyboard-accessible hue slider instead, since those
modes calculate saturation and brightness automatically. Opacity stays separate.

The panel overlays the page without resizing the spreadsheet. Its position is
kept along with its chosen height while the page remains open. Both are clamped
inside the window when resized.
Each panel belongs to its own browser tab and workbook frame. Switching to
another tab naturally hides it; returning shows it if it was left open. A panel
you closed stays closed. On other pages, the toolbar icon opens a short explanation
with **Google Sheets**, **Excel**, **ONLYOFFICE**, **CryptPad**, **Zoho Sheet**, and **WPS Sheets** links. These open the service in a
new tab. The icon is outlined until a supported workbook is ready, then becomes
coloured and opens the settings panel directly. If a spreadsheet is still loading,
wait for it to finish, then click the toolbar button again to open settings.
After installation, an update or an extension reload, the helper identifies
supported tabs that were already open and explains when they need refreshing.
One status card above Recent / Open contains the explanation and, when needed,
the **Refresh current tab** button. Loading and unsupported pages do not show
that action or a separate bottom hint. These notices use only
temporary session tab IDs; saved guide settings and workbook history are kept.

| Scope | Effect |
| --- | --- |
| Global | Defaults for all workbooks and worksheets without custom settings. |
| Workbook | Custom settings for this workbook. Worksheets without their own settings inherit them. |
| Worksheet | Custom settings for the current worksheet, overriding Workbook and Global. |

First activation copies the current parent settings: a workbook copies Global,
and a worksheet copies Workbook when enabled, otherwise Global. Later
activations restore that scope's saved custom values. Choosing Workbook turns
off the current worksheet override; choosing Global turns off both the current
worksheet and workbook overrides. Other worksheet overrides remain active,
and saved custom values are retained until Reset settings or normal storage
limits remove them. Only the applied scope's guides can be edited.
Arrow keys on a name button change the viewed scope; arrow keys on a radio
change the active scope. Hovered and Selected keep their existing tab navigation.

The **Hovered** and **Selected** tabs are attached to their settings card.
As you scroll, they stick below the scope buttons. A fade appears below the tabs
only while card content is scrolled underneath them.
The selected tab stays visible so you can identify which guide you are editing.
Hovered appears first and opens by default. Switching these tabs preserves their
settings and the chosen scope. Closing and reopening retains the tab you chose
and returns to the active scope.

| Control | Effect |
| --- | --- |
| Guides On / Off | Hide guides while remembering their selection and appearance, including after reopening the panel or reloading. |
| Diagram edges | Hover to preview a line; click to toggle the full line above, below, left, or right of the reference cell. |
| Diagram intersections | Preview or toggle the two meeting lines together. A partially selected pair enables both; a fully selected pair disables both. |
| Diagram cells | Choose a row highlight at either side, a column highlight above or below, or both at the centre. Clicking the centre completes a partial crosshair or turns a complete one off. |
| Line style | Solid, Outlined, or Patterned. Outlined adds a contrast rim in every colour mode. |
| Fill style | Solid or Checkered. |
| Borders | None, Solid, or Patterned; available for solid highlights. |
| Colour mode | Overlay, Blend, or Balance buttons; hidden for black-and-white Checkered highlight and Patterned Lines. |
| Colour / Tint hue | Choose the exact colour for Overlay, or the hue for Blend and Balance. |
| Opacity / Effect strength | Adjust opacity for Overlay, Blend, and black-and-white patterns, or effect strength for Balance fills. All range from 0–100%; 0 hides the whole guide, including borders. |
| Selected area strength / Hovered area strength | Adjust the highlight inside the selected cell or range or inside the hovered cell. Each guide defaults to 40% of its surrounding strength. At 0%, that guide leaves its centre clear. At 100%, the centre matches the surrounding guide. The spreadsheet's own selection indicator stays visible. |
| Line thickness | 1–10 viewport pixels in whole-pixel steps, available for Solid Lines and Patterned Lines. |
| Pattern spacing / Pattern size | 6–32 px in whole-pixel steps. Controls segment spacing for line/border patterns, or repeating tile size for Checkered highlight. Each checker tile contains four alternating squares. |
| Reset settings | Restore guide defaults and remove workbook and worksheet overrides. Recent spreadsheets and the Remember preference are kept. |

Hovered defaults to Crosshair Patterned Lines Below the row and Left of the
column, with 70% opacity, 1 px thickness, and 16 px pattern spacing. Selected
defaults to a row Highlight without borders, using Blend with `#8080ff` tint
and 30% opacity. Use **Reset settings** to apply these defaults
to an existing installation.
Clicking a line target switches to lines; clicking a cell target switches to
highlights. These are mutually exclusive within each guide. Select multiple
edges to combine, for example, Below with Left, or outline both sides of a row
or column. The settings below the diagram follow the selected type. Keyboard
focus previews the same targets; Enter or Space activates them. Previews do not
save changes. Selected and Hovered keep their choices independently, as do the
existing settings scopes.
The diagram uses fixed, visible selection styles rather than matching the real
guide colours and opacity: all selected lines are solid black at 100% opacity
and 5 px thickness, solid highlights use `#38759b` at 50%, and checkered highlights
use 30% opacity with a 12 px pattern. Highlight borders still show their selected
style. The floating panel leaves the spreadsheet available to judge the actual
guide appearance as settings change.
Thin lines retain a minimum thickness of one screen pixel when browser zoom is
reduced, keeping both horizontal and vertical guides visible in Firefox.

Outlined uses a light edge for dark guide colours and a dark edge for light guide
colours in Overlay and Blend, following the guide's opacity. Balance uses a
separate, opaque black-and-white rim around the filtered line. Its white inner
edge and black outer edge stay visible as effect strength changes, with at least
one screen pixel per edge at reduced zoom; 0% hides the whole guide. The rim
never covers the filtered core or crosses another line's core, and stays clipped
to the grid and frozen panes.

**Highlight with solid borders** and **Highlight with patterned borders** add
thin white and black edges inside the highlight's outer boundary. The borders
stay opaque as fill opacity or filter strength changes, so guides remain visible
over matching fills. They stay clipped
to the visible grid, do not cross through the row/column intersection, and work
with every colour mode. Their thickness is fixed, with at least one screen pixel
for each colour when browser zoom is reduced.

Choose **Patterned** under Line style or Borders to use static alternating
black-and-white segments. Patterned Lines
retain the chosen row/column edges, thickness, and opacity. Patterned borders
around a filled highlight stay opaque, independently of the fill's colour mode
and opacity; 0% hides the whole guide. Each segment shares the same grid origin,
keeping the pattern aligned through separate visible pieces.

**Checkered highlight** uses alternating black-and-white squares. It has opacity
and pattern-size controls; colour controls are hidden because the checks use
fixed neutral colours. Lower opacity keeps text clearer. Pattern size controls
the repeating tile, with each square half that width and height. The row/column
union is painted once, so their intersection does not become darker. Patterns
expand at reduced browser zoom to retain visible screen pixels. They are static
and never animate.

Blend combines the chosen hue with the sheet using Hard Light. It keeps 70%
saturation through 50% opacity, then smoothly increases to full saturation at
100%. It keeps opacity adjustable without the uniform grey midpoint of partial
inversion. Balance shifts the underlying red, green, and blue channels around
mid-grey, making the effect more noticeable on white fills. Strengths above 50%
receive a smooth boost, reaching channel shifts of up to 80 percentage points at
100%. Lower strengths retain their existing appearance in both modes.
Both use the hue of the chosen colour, balancing brightness and saturation
automatically. Neutral colours without a hue use purple.

Each guide applies its effect once where its row and column cross. Selected and
Hovered remain independent and combine when they overlap. Balance uses
an SVG backdrop filter over a clipped union of the guide bands. It needs testing
in live spreadsheets, especially in Firefox: Firefox's screenshot APIs omit
backdrop filters, so automated snapshots cannot establish the effect's visibility.

Version 1.1.0 keeps existing compatible guide settings. The new Selected options
default to enabled without resetting saved appearances. Settings from incompatible
older formats reset to defaults; no migration is performed.

Selected-cell guides remain visible while the mouse moves. Moving outside the
grid or using navigation and typing keys clears the hover guides. Holding a
modifier key alone (Ctrl, Shift, Alt, or Meta) keeps hover tracking active;
holding a mouse button over the spreadsheet hides Hovered guides. While editing
the panel, Hovered can stay on the last hovered cell so colour, opacity,
and style changes can be judged without moving the pointer back into the grid.
Clicks, slider adjustments and dragging or resizing the settings window keep
this preview visible while the mouse button is held.
Returning to the grid resumes normal hover tracking.

**Keyboard shortcuts** near the bottom of settings shows the current browser
assignments. Use **Manage shortcuts** to open the browser's shortcut editor.
Firefox opens the editor at this extension; Chrome opens
`chrome://extensions/shortcuts`. No keys are assigned by default.

- **Show/Hide Settings** acts like the toolbar button. Firefox uses this name in
  its shortcut editor; Chrome keeps its own toolbar-activation label.
- **Show/hide all guides** changes visibility without changing either guide's
  saved mode or appearance. Showing them again preserves a guide set to None.
- **Show/hide Selected guides** and **Show/hide Hovered guides** independently
  hide a guide or restore its last row/column mode, keeping its appearance.
- **Cycle Selected guides** and **Cycle Hovered guides** independently follow
  Row → Column → Row + Column → None → Row. Cycling also shows hidden guides,
  and Hovered updates at the stationary mouse pointer.

Cycling or showing an individual guide also restores overall visibility when
Show/hide all guides has hidden them.

Guide actions use the currently effective Global, Workbook, or Worksheet
settings. Key assignments belong to the browser. Reset settings restores guide
visibility and defaults; browser shortcut assignments are kept.

## Recent and open spreadsheets

Outside a spreadsheet, the toolbar popup groups its contents into **Recent**,
**Open**, and **Services** tabs. Use **Recent / Open** in the settings panel's
footer to open the same tabs; **Back to settings** returns to the chosen scope
and guide tab. Recent is selected initially. The chosen tab survives list refreshes
and switching back from settings while the window stays open. Use the left/right
arrow keys, Home, or End to switch tabs from the keyboard. Services includes
CryptPad, Excel, Google Sheets, ONLYOFFICE, WPS Sheets, and Zoho Sheet in
alphabetical order in both windows. Service buttons open a new tab in the window
where you use them, preserving private/incognito browsing. Ctrl-click (Cmd-click
on macOS) or middle-click opens the service in a background tab in that window.
Closing and reopening the floating panel returns to settings, even when
**Recent / Open** was showing. Reopening selects the active scope and retains the
chosen guide tab.

The toolbar popup uses the maximum available height, up to 600 px
([Firefox](https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/user_interface/Popups),
[Chrome](https://developer.chrome.com/docs/extensions/reference/api/action#popup)).
It fits smaller screen areas automatically, keeping the header and footer
visible while the contents scroll. Both interfaces use locally bundled Sheets
and Excel service symbols, plus the spreadsheet browser-tab favicons for
ONLYOFFICE, CryptPad, Zoho, and WPS. No icon requests are sent to those services.

Open spreadsheets includes recognized Google Sheets, Excel, DocSpace, CryptPad, Zoho, and WPS workbook tabs across
browser windows, including sleeping or restored tabs. Multiple tabs for the same
workbook share one entry. Choosing an open workbook focuses its existing tab and
window. Choosing a closed recent workbook opens its saved link in a new tab.
Excel's internal editor URLs and live embedded workbook contexts are recognized
too. Known document identities keep redirected editor tabs together with their
saved recent entry. An editor with no reliable reopening link can still appear
in Open and switch to its existing tab, without being saved as a recent file.

Recents are the last 10 distinct workbooks used with Crosshair, newest first.
Only an active, ready workbook is added; opening the list does not save other tabs.
Already-open recent workbooks appear only in the Open section. Use **×** beside an
entry in Recent to remove it, **Clear** to clear the list, or turn off **Remember
recent spreadsheets** to clear it and stop recording. These controls leave guide
settings intact. Visiting a workbook again can add it back while remembering is on.
**Reset settings** leaves recents and the Remember preference unchanged. Manage
recent spreadsheets from **Recent / Open**.
Private windows show only their open workbooks and never add or show recents.

Google editor, view, and preview links share the same workbook identity. Account
routes such as `/spreadsheets/u/2/d/<id>/edit` retain the selected account when
reopened. Published `/d/e/<published-id>/pubhtml` links use their full publication
ID and keep the published view, including single-sheet options. They are never
rewritten as `/d/e/edit`. Published HTML tables can appear in Open; Crosshair
guides and ready-workbook recording still require the interactive Sheets grid.
CSV/XLSX/PDF export routes are excluded from the workbook list.

The list saves normal document links, rather than Excel's internal editor or WOPI
API URLs. Personal OneDrive's Excel and OneDrive links are recognized as the same
workbook. Temporary session parameters are omitted. Microsoft may ask you to sign
in when reopening a workbook; you must have access to the file. OneDrive links
using `sourcedoc` or `resid` / `cid` share the same workbook identity. Legacy
OneDrive `/edit.aspx`, `/view.aspx`, and `/embed` resource links are recognized
after spreadsheet confirmation or an explicit workbook filename. Their `authkey`
is retained when present, and embed mode is preserved. Redirecting `1drv.ms`
links are handled after the browser resolves them to a recognized editor.
Unsupported or
temporary-only links are omitted instead of saving an unreliable reopening URL.
DocSpace recents retain the tenant origin, numeric `fileId`, optional `share`
access key, and explicit view mode; editor tokens, passwords, session parameters,
and worksheet fragments are not saved. Shared and internal links use the same
file identity. Unresolved ONLYOFFICE short-share or room URLs appear only in
Open when a ready spreadsheet frame confirms them. A room alone is not a
spreadsheet. A generic DocSpace
document is listed only after spreadsheet confirmation, a known recent entry,
or a spreadsheet filename on a sleeping tab. CryptPad private key-bearing links
are excluded from Recents and use opaque fingerprints in Open; key-free v3 links
retain only their channel ID, access mode, and optional password-required marker.

Link formats describe routes, not guaranteed access. Google's
[publishing settings](https://support.google.com/docs/answer/183965) are separate
from file sharing; exports depend on the user's
[download permission](https://developers.google.com/workspace/drive/api/guides/manage-downloads),
not whether the file has been published. Microsoft recommends
[checking sharing metadata](https://learn.microsoft.com/en-us/sharepoint/dev/spfx/shorter-share-link-format)
instead of inferring anonymous access from URL tokens. DocSpace's
[editor link builder](https://github.com/ONLYOFFICE/DocSpace-client/blob/71848af53588a8c7a9cc4837528cb244e24a8e3b/packages/client/src/store/filesStore/itemUrl.helpers.ts)
preserves `share` when opening a file. CryptPad's
[Safe Links](https://docs.cryptpad.org/en/user_guide/user_account.html#security-privacy)
do not grant access to anyone who copies the address bar; passwords and
[access lists](https://docs.cryptpad.org/en/user_guide/share_and_access.html#access-list)
can also restrict documents. Its
[v2 links](https://github.com/cryptpad/cryptpad/blob/f48b74b81d5b43aa396c6a0d6bee008e0985fb2a/src/common/common-hash.js)
use one encoded key segment after
`edit/` or `view/`, while v3 hidden links use a channel ID; use the service's
Share dialog to obtain a working link. Self-hosted domains for ONLYOFFICE and
CryptPad still need explicit host registration.

## Privacy and permissions

Preferences are stored in local extension storage. Custom settings additionally
save document identifiers or URLs, worksheet IDs or names, and timestamps for up
to 250 workbook overrides and 250 worksheet overrides. Disabling an override can
retain its stored entry; reactivating it restores its saved custom options.
**Reset settings** removes all workbook and worksheet overrides. When
enabled, recents additionally save up to 10 workbook names, document links, service identifiers,
and last-used timestamps in local extension storage.

Content scripts run on Google Sheets spreadsheet URLs, Excel Online's
excel.cloud.microsoft and officeapps.live.com/x/ pages, and hosted ONLYOFFICE
spreadsheet-editor frames on onlyoffice.com. A small DocSpace document-host script
supplies the top-level title without drawing guides. CryptPad adds a title script
on cryptpad.fr/sheet/ and geometry scripts in its spreadsheet frames on cryptpad.fr
and sandbox.cryptpad.info. Zoho adds a geometry bridge and app on the explicit
regional editor and WorkDrive routes listed above, with a floating settings panel.
WPS adds native geometry and app scripts on the registered EU/global document
and sharing routes; API endpoints, the Academy demo, and other hosts are excluded.
They inspect spreadsheet layout, including Excel's row and
column size data, and may sample rendered canvas pixels to locate cell boundaries.
No spreadsheet values or formatting are changed, and no data is transmitted by
the extension. The **storage** permission saves settings and recents locally.
The **tabs** permission reads tab URLs and titles to recognize workbook tabs,
including sleeping tabs, and switch to them. Unrelated tab metadata is not saved;
the browser's browsing-history API is not used. The controls run in a
bundled extension page embedded inside the spreadsheet, isolated from the
spreadsheet's scripts and keyboard shortcuts.

See the [full privacy policy](PRIVACY.md). Credits and a privacy summary are also
available from **About** in the panel.

## Support and contributions

Report bugs and suggest features in
[this project's issue tracker](https://github.com/LuisMiCa/spreadsheet-crosshair/issues).
Translation corrections are welcome through the
[translation form](https://github.com/LuisMiCa/spreadsheet-crosshair/issues/new?template=translation.yml).

**Email support:** [lumica.tools@gmail.com](mailto:lumica.tools@gmail.com).
Use this option if you don't have a GitHub account or prefer not to create one
just to report an issue. Bug reports, feature suggestions and translation
corrections are welcome by email too.

See [CONTRIBUTING.md](CONTRIBUTING.md) for local setup, checks, and translation guidelines.
The About page links to this fork's website, source code, GitHub Issues and email
support; the original author remains credited separately.

## Development and checks

The extension uses plain JavaScript and bundled local assets; no compilation or
dependency installation is required.

Run all automated browser fixtures with a locally installed Chrome, Chromium, or
Edge. The runner serves the project on loopback and uses a temporary browser
profile:

```sh
python tools/check_browser.py
python tools/check_browser.py toolbar panel-context
```

Use `--browser PATH` to select an executable. The visual pages and live service
checks below remain useful for browser-specific rendering and current service UIs.

Open [tests/onlyoffice.html](tests/onlyoffice.html) for the ONLYOFFICE adapter
checks: retina scaling, variable cell sizes, independent selection and hover,
merged hover cells, frozen panes, scrolling, hidden headings/columns, zoom,
worksheet changes, stable DocSpace identities, and unsupported-layout handling.
Open `tests/onlyoffice.html?provider=cryptpad` over the local HTTP server to run
the shared adapter checks with CryptPad metadata and popup settings context.
Open [tests/zoho.html](tests/zoho.html) for the Zoho renderer: variable
dimensions, bitmap DPI, hover, merged cells, native scrolling/zoom, frozen panes,
multiple selections, hidden columns, worksheet scopes, malformed requests, and
unsupported-grid recovery. Cell-data accessors throw if accidentally read.
The workbook and packaging fixtures also cover regional hosts, private aliases,
external-share confirmation, URL sanitization, and metadata-only editor tabs.
The same fixture also covers production-style renamed SDK members and range
coordinates, compiled frozen-pane accessors, and print-preview detection.

Open [tests/hover.html](tests/hover.html) in a browser to run the existing
spreadsheet fixtures. The page reports its assertion count or the first failure.
It covers hover borders, Excel with gridlines and headings hidden, separate
canvas layers and headers, split render tiles, transparent grid lines, variable
cell sizes, zoom,
scrollbar exclusion, frozen panes, delayed selection paints, scroll settling,
scheduling, and Excel document IDs when Firefox blocks query-string iterators.
Selection-drag checks cover both toggle values, Excel's captured mouse and pointer
events, late selection paints, and release outside the grid.
They also cover scope inheritance, settings format validation, independent guide
styles, thickness, opacity, blend layers, filter updates, and live panel hover previews.
Content-script lifecycle checks cover extension reloads, synchronous and rejected
API calls, delayed callbacks, cleanup of guides and panels, and recovery from
temporary service-worker connection failures.
Frozen-pane selection checks include Excel's repeated overlays for the active
cell in the top, left, corner, and scrolling panes, before and after scrolling.
Line-position checks cover every row/column combination for selected and hovered
guides, including outlines, thickness, and partially clipped edges.
Open [tests/guide-contrast.html](tests/guide-contrast.html) for a visual comparison
of all three colour modes and all six appearances. The style fixtures also
cover outlined lines over black borders, opaque highlight borders, patterned
Lines, patterned highlight borders, checkered fills, pattern cleanup, and reduced zoom.

To check the panel's worksheet switching and floating host, serve the project locally:

```sh
python -m http.server 8000 --bind 127.0.0.1
```

Open `http://127.0.0.1:8000/tests/panel-context.html` for the real controls with
simulated extension messages. It checks scope selection, displayed options,
manual scope choices, rapid switching, pending saves, and workbook-frame binding.
CryptPad popup checks cover temporary square startup viewports and fitting a
smaller screen area after requesting the full settings height.
It also checks all diagram edge combinations, intersection and highlight
toggles, temporary pointer and keyboard previews, target hit areas, exclusive
line/highlight switching, and restoring an off selection after reopening.
Open `http://127.0.0.1:8000/tests/panel-host.html` for movement, vertical resizing, close,
page interaction, and message-source checks.
Open `http://127.0.0.1:8000/tests/toolbar.html` for toolbar readiness, navigation,
embedded workbook detection, delayed responses, the explanatory fallback, and
popup sizing from narrow initial viewports.
Open `http://127.0.0.1:8000/tests/workbooks.html` for workbook-link recognition,
deduplication, recent-list limits, private browsing, tab reuse, deletion races,
and the shared popup/panel controls, including Firefox's embedded frame without
direct access to the tabs API.
Open `http://127.0.0.1:8000/tests/localization.html` for all eleven languages,
switching, browser-language overrides, persistence across pages, translated
controls and accessibility labels, colour-picker text, and Reset behavior.
Translation catalogs live in `_locales/<locale>/messages.json`. Keep their keys
and substitution tokens aligned with English; the packaging tests check all
catalogs and include their flag assets. Supported locale names, flags and browser
language matching are defined in `scripts/I18n.js`.

Run the release-package checks with Python 3.10 or later:

    python -m unittest discover -s tests -p "test_*.py"

These checks do not verify current live Google Sheets, Excel Online, or ONLYOFFICE interfaces.
Excel hover detection uses its rendered tiles' row and column geometry, including
when gridlines and headings are hidden. Other canvas detection paths need readable
pixels and detectable separators. If neither source is available for an axis,
that hover axis is omitted while selected-cell highlighting remains available.
Split-tile checks cover the 40 px activity rows in Excel's public Gantt planner,
including cells crossing canvas boundaries, scrolling, zoom, and pixel density.
Line-style checks include reduced browser pixel ratios, cell-edge alignment,
and the one-screen-pixel minimum. Open `tests/guide-zoom.html` to inspect the
painted guides while changing browser zoom; both crosshair lines should remain
visible. This checks browser zoom separately from spreadsheet zoom.

## Packaging and publication

    python tools/build_site.py
    python tools/package.py
    python tools/package.py --browser all

Packages appear in dist/. Each contains only runtime assets, privacy information,
and licence notices. The Firefox build uses its own manifest and extension ID.
Text files use UTF-8 with LF line endings inside the ZIP, so Windows and Linux
checkouts produce identical packages. Binary assets are copied unchanged.
See the installation instructions above for GitHub packages and signed Firefox
releases.

## Project website

The GitHub Pages site lives in `docs/`, with a landing page, an extension demo video,
real screenshots, store and GitHub installation instructions, and a public privacy-policy page. Edit
`docs/index.html`, `docs/assets/site.css` and `docs/assets/site.js` for the main
page. Its design follows the TreeX4GD website, with light/dark themes and a
responsive section menu. Fonts are self-hosted under `docs/assets/fonts/` with
their licences. Screenshot provenance is in `docs/assets/screenshots/README.md`;
the approved demo and its capture details are in `docs/assets/videos/README.md`.
The policy page is generated from `PRIVACY.md`; its surrounding layout is
in `tools/site/privacy.html`.

After changing the privacy policy, extension icon or manifest version, run:

```sh
python tools/build_site.py
python tools/build_site.py --check
```

Preview with `python -m http.server 8765 --bind 127.0.0.1 --directory docs`.
Run `python tools/check_browser.py website` for interaction and responsive checks.
To publish, enable **Settings → Pages → Deploy from a branch → main → /docs**
in the GitHub repository.

## Licence and credits

[MIT License](LICENSE). Copyright &copy; 2024 matsu7089; modifications copyright
&copy; 2026 Luis Carvalho. The original licence and attribution are retained.

The bundled colour picker is Coloris by Mohammed Bassit; see
[third-party notices](THIRD_PARTY_NOTICES.md). The extension icons were created
for this fork; their [SVG masters and export instructions](images/source/README.md)
are included. This fork is maintained independently of the original author.
