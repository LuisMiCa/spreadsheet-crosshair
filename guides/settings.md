[Spreadsheet Crosshair](../README.md)

# Guide settings

[Scopes](#global-workbook-and-worksheet-settings) · [Guide controls](#guide-controls) · [Appearance](#colours-and-patterns) · [Shortcuts](#keyboard-shortcuts) · [Recent and open spreadsheets](#recent-and-open-spreadsheets)

## Adjust the highlight inside a cell

Open a spreadsheet and click the coloured extension icon. Choose **Selected** for
the active cell or range, or **Hovered** for the cell under your pointer. Click
inside a diagram cell to choose a filled highlight. Clicking an edge selects a
line instead and hides the area strength slider.

Use **Selected area strength** or **Hovered area strength** to adjust the centre
of that guide. Both start at **40%**. Set one to **0%** to leave the centre clear
or **100%** to match the rest of the highlight. The other guide and the editor's
own selection indicator remain independent.

[![Selected settings showing the area strength slider beside a highlighted spreadsheet](../docs/store-assets/chrome/screenshots/02-selected-settings.png)](../docs/store-assets/chrome/screenshots/02-selected-settings.png)

The Selected screenshot shows a custom value of 38%. [Compare the Hovered line settings](../docs/store-assets/chrome/screenshots/03-hovered-settings.png).

## Global, Workbook and Worksheet settings

Keep the panel open while working in the grid. It follows the active workbook and
worksheet; every change saves and applies immediately.
On every opening, and when switching workbooks or worksheets, the panel opens the
settings group that applies: Worksheet, then Workbook, then Global.
The **Scope** control has a name button and a radio circle for each scope.
Click a name to view its settings without changing which scope applies. Select
its circle to activate that scope and open its editable controls. Other scopes
remain read-only. The blue outline marks the viewed scope; the filled circle
marks the scope in use. When they differ, a short note names both scopes.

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

## Moving and resizing the panel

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

The panel overlays the page without resizing the spreadsheet. Its position is
kept along with its chosen height while the page remains open. Both are clamped
inside the window when resized.
Each panel belongs to its own browser tab and workbook frame. Switching to
another tab naturally hides it; returning shows it if it was left open. A panel
you closed stays closed.

### Toolbar icon and refresh notices

On other pages, the toolbar icon opens a short explanation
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

## Guide controls

Choose a row, a column or both. Each guide can use solid or patterned lines,
a plain highlight, a highlight with solid or patterned borders, or a checkered fill.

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

## Colours and patterns

Overlay offers a colour preview and hex field that open a continuous colour
picker. The larger quick-colour swatches mark the current choice with a tick.
Blend and Balance show a keyboard-accessible hue slider instead, since those
modes calculate saturation and brightness automatically. Opacity stays separate.

### Outlines and borders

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

### Blend and Balance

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

### Saved settings

Version 1.2.0 keeps compatible saved appearances. Each guide starts with 40%
area strength when it has no saved value for this setting. Settings from incompatible
older formats reset to defaults; no migration is performed.

## Selection and pointer behaviour

- Selected guides hide during mouse-drag range selection by default and return
  on release. Turn off **Hide guides while dragging a selection** under Selected
  to keep them visible. Hovered guides stay hidden while a mouse button is held
  over the spreadsheet; settings controls keep the live hover preview visible.
- **Simplify multiple selections**, enabled by default under Selected, limits
  Row + Column guides to the active range when separate ranges are selected.
  The option applies only when both axes are enabled. Pane fragments of one range
  remain together. When an editor has no active-range marker, the
  focused or newly added range is used; ambiguous focus waits for a clear selection.

Selected-cell guides remain visible while the mouse moves. Moving outside the
grid or using navigation and typing keys clears the hover guides. Holding a
modifier key alone (Ctrl, Shift, Alt, or Meta) keeps hover tracking active;
holding a mouse button over the spreadsheet hides Hovered guides. While editing
the panel, Hovered can stay on the last hovered cell so colour, opacity,
and style changes can be judged without moving the pointer back into the grid.
Clicks, slider adjustments and dragging or resizing the settings window keep
this preview visible while the mouse button is held.
Returning to the grid resumes normal hover tracking.

## Keyboard shortcuts

<img align="right" width="220" src="../docs/assets/screenshots/keyboard-shortcuts.png" alt="Keyboard shortcuts panel with six actions and the Manage shortcuts button">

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

<br clear="right">

## Interface language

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

## Recent and open spreadsheets

[View the Services tab](../docs/store-assets/chrome/screenshots/05-spreadsheet-services.png)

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

### Private windows

After you allow private access in Firefox or Chrome, the guides start with your
regular **Global** settings. Private windows ignore normal Workbook and Worksheet
overrides. Use the same three circles to set temporary preferences. **Global**
covers private sheets, **Workbook** covers a single workbook, and **Worksheet**
applies to a single sheet. Shortcuts and **Reset settings** stay private too.

Reloading or reopening the same workbook restores its temporary preferences while any
private window in that profile remains open. Closing the last private window
clears them, even if a regular window stays open. Restarting the browser or
reloading the extension also clears them. Recent is unavailable, Open lists
only private tabs. In CryptPad, reopening the toolbar popup on the same sheet
and scope restores its guide tab and scroll position. Closing the browser tab
clears that view.

## Workbook links and access

### Google Sheets

Google editor, view, and preview links share the same workbook identity. Account
routes such as `/spreadsheets/u/2/d/<id>/edit` retain the selected account when
reopened. Published `/d/e/<published-id>/pubhtml` links use their full publication
ID and keep the published view, including single-sheet options. They are never
rewritten as `/d/e/edit`. Published HTML tables can appear in Open; Crosshair
guides and ready-workbook recording still require the interactive Sheets grid.
CSV/XLSX/PDF export routes are excluded from the workbook list.

### Excel and OneDrive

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

### ONLYOFFICE DocSpace

DocSpace recents retain the tenant origin, numeric `fileId`, optional `share`
access key, and explicit view mode; editor tokens, passwords, session parameters,
and worksheet fragments are not saved. Shared and internal links use the same
file identity. Unresolved ONLYOFFICE short-share or room URLs appear only in
Open when a ready spreadsheet frame confirms them. A room alone is not a
spreadsheet. A generic DocSpace
document is listed only after spreadsheet confirmation, a known recent entry,
or a spreadsheet filename on a sleeping tab.

### CryptPad

CryptPad private key-bearing links
are excluded from Recents and use opaque fingerprints in Open; key-free v3 links
retain only their channel ID, access mode, and optional password-required marker.

### Sharing permissions

A supported link still requires access to the workbook. Google's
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
