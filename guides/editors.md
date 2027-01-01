[Spreadsheet Crosshair](../README.md)

# Supported spreadsheet editors

<img align="right" width="188" src="../docs/assets/screenshots/services.png" alt="Services tab with links to the six supported editors">

For **Google Sheets** and **Microsoft Excel Online**, open or reload your workbook
and click the coloured extension icon. For Excel, allow access to both the workbook
and its embedded editor when prompted. See [workbook links](settings.md#workbook-links-and-access)
for supported link formats and reopening behaviour.

The following editors have additional requirements for site access, embedded
frames or shared links.

[ONLYOFFICE DocSpace](#onlyoffice-docspace) · [CryptPad](#cryptpad) · [Zoho Sheet](#zoho-sheet) · [WPS Sheets](#wps-sheets)

<br clear="right">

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

Data tables, dashboards and application (AirPage) sheets use their own views.
On these tabs the toolbar opens the start page. Switch back to a normal worksheet
to use the guides.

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

See the [full privacy policy](../PRIVACY.md). Credits and a privacy summary are also
available from **About** in the panel.
