# Spreadsheet Crosshair privacy policy

Last updated: 25 December 2026

Maintainer: Luis Carvalho

Project website: https://luismica.github.io/spreadsheet-crosshair/

Source code and support: https://github.com/LuisMiCa/spreadsheet-crosshair

Spreadsheet Crosshair processes information on your device to draw guides in Google
Sheets, Microsoft Excel Online, hosted ONLYOFFICE DocSpace, cryptpad.fr, Zoho, and WPS spreadsheets.
The extension contains no analytics, advertising,
telemetry, accounts, or remote code. It reads its bundled interface translations
locally and does not make external requests to collect or upload user data.
It does not transmit spreadsheet information or preferences to the maintainer or
other third parties. Choosing a workbook, service or support link opens that
website normally, as described below.

Private access is optional. The same document can have different guides in regular and private windows. The private guide session ends when the last private window closes.

## Information used

- **Spreadsheet layout:** the extension reads selection elements, cell bounds,
  and Excel's rendered row heights and column widths, even when gridlines and
  headings are hidden. Where needed, it samples grid and header canvas pixels,
  which can include visible cell content. Measurements and samples are used
  temporarily to position guides; they are not saved or sent away. The Excel
  geometry bridge passes only numeric boundaries to the extension.
  ONLYOFFICE's bridge reads render geometry and document/worksheet identifiers
  and titles. It never reads cell values, document download URLs, or tokens.
  It enables the editor's view-position notifications to follow canvas scrolling;
  this does not change document data or formatting.
  CryptPad uses the same geometry bridge. Its application keystore and encrypted
  document contents are not read. Legacy key-bearing tab addresses are processed
  temporarily to calculate a SHA-256 document fingerprint and are never saved.
  Zoho's bridge reads native selection ranges, cell dimensions, pane bounds, and
  document/worksheet identifiers and worksheet names. It subscribes to view notifications and does not
  read cell values, fetch document data, or change the native selection.
  WPS's bridge reads native hit-test cell indices, selection ranges, cell
  dimensions, pane bounds, and worksheet identifiers/names. It checks a small
  geometry snapshot while the page is visible. It does not retrieve cell values,
  make document-data requests, or change the selection, values, or formatting.
- **Pointer position:** mouse coordinates are used temporarily for hover guides.
- **Temporary popup view:** native toolbar settings popups remember their
  Hovered/Selected tab and scroll position in the browser's in-memory
  session storage. A browser tab ID, editor frame ID, document/worksheet identifiers
  and applied scope keep this view tied to the same workbook and worksheet.
  This state is not written to local or sync storage and is not transmitted.
  It is removed when the browser tab closes or the browser restarts. Private windows skip this feature.
- **Preferences:** independent Selected and Hovered guide directions, styles,
  row and column line positions, colours, opacity, area strength for filled guides, and line thickness are saved in
  the browser's local extension storage, not its sync storage. Settings can be
  global or overridden for a workbook or worksheet.
  The Selected guide preferences to hide guides during a mouse-drag selection
  and simplify multiple selections are also saved locally and can follow the
  same scopes. Temporary selection geometry and focus are used to identify the
  active range; this interaction state is not saved or sent away.
- **Document and worksheet identifiers:** custom settings identify a workbook
  using its Google Sheets document ID or Excel's `WOPISrc` value (falling back to the Excel
  frame's query string). These identifiers can contain document URLs or query
  parameters. DocSpace uses the tenant origin and numeric file ID. If the editor
  has no recognized DocSpace document link, its origin and document version key
  identify settings for that editor session. CryptPad v3 hidden links use their
  origin and channel ID. Legacy v0-v2 links use an opaque SHA-256 fingerprint,
  with no plaintext key or private link saved. Zoho uses a normalized service/data-centre
  origin and file, published-document, or share-link ID. Private Sheet and WorkDrive
  aliases share a file identity. Unknown editor query formats use native document
  identifiers rather than session URLs. WPS uses the registered regional origin
  and share-link ID, plus the native worksheet ID. Worksheets use their sheet ID or, when one is unavailable, their
  name. Each saved entry also has a timestamp. Up to 250 workbook overrides and 250
  worksheet overrides are retained; older entries are removed when the limits
  are enforced.
- **Open and recent workbooks:** tab URLs and titles are read to recognize Google
  Sheets, Excel, DocSpace, CryptPad, Zoho, and WPS workbooks, including sleeping tabs, and switch to an existing
  workbook tab. Other tab metadata is not retained. With **Remember recent
  spreadsheets** enabled (the default), up to 10 distinct active, ready workbooks
  are saved locally with their name, document link, service, and last-used time.
  Opening the list does not record tabs. Temporary session parameters are removed
  from recognized document links; internal Excel editor and WOPI API links are
  not saved as reopening links. In a private window, Open shows only private tabs. Recent is unavailable in private windows.
  For an Excel editor, a known WOPI document identity can match an existing saved
  document link or construct a normal OneDrive/SharePoint document link. Access
  tokens are not copied into these links. Unresolved editor tabs can be shown
  in Open without saving their editor URL in Recents.
  DocSpace recents keep its normal `/doceditor?fileId=…` link, including the
  optional `share` access key and explicit view mode needed to reopen shared
  files. OneDrive document links likewise retain an `authkey` when present.
  These sharing parameters stay in local extension storage with the document
  link; API access tokens, passwords, editor sessions, and worksheet fragments
  are not copied into these links. Unresolved ONLYOFFICE short-share and room
  wrappers can appear in Open after a ready spreadsheet confirms them, without
  saving a reopening address.
  CryptPad v3 hidden-hash links can be saved because they contain a channel ID
  rather than encryption keys. Only the channel, access mode, and optional
  password-required marker are retained; version keys, owner keys, and other
  options are removed. Key-bearing v0-v2 links appear only in Open, with no
  reopening address saved. CryptPad must still hold the document keys in your
  account or browser to reopen a hidden-hash link.
  Zoho recents retain recognized normal document/share addresses, omitting all
  query parameters and fragments, including worksheet/range options, passwords,
  OTPs, and session fields. A share-link ID may be part of the saved address.
  Generic WorkDrive/external files need spreadsheet confirmation before being
  recorded. Unknown editor query formats appear only in Open, with no reopening
  URL saved. An account login or share permission is still required by Zoho.
  WPS recents keep the normal regional `/l/<share-id>` browser link and explicit
  read-only mode. Tracking fields, file-creation options, passwords, and API
  tokens are omitted. Generic WPS links require spreadsheet confirmation.

- **Private windows:** when you allow access in Firefox or Chrome, guides start
  from your regular Global settings and ignore saved Workbook and Worksheet
  overrides. Global changes, workbook and worksheet overrides, resets and guide
  shortcuts are shared only among private windows in this browser profile.
  They survive reloading or reopening a sheet while a private window remains open.
  The extension uses the browser's memory-only extension session area for these
  guide settings, their last edit times, the open private window numbers and a
  fresh random salt. It
  matches books and sheets by salted digests rather than saving their names,
  addresses or raw identifiers in this area. It removes this entry when the last
  private window closes. Restarting the browser or reloading, updating or
  disabling the extension can also clear the preferences. No private guide edits
  are written to local or sync storage. Private tabs are excluded from Recent,
  Open shows only private tabs there, and private popups skip view memory.

The extension draws overlays and does not edit spreadsheet values or formatting.
Google Sheets, Microsoft Excel Online, ONLYOFFICE, CryptPad, Zoho, and WPS have their own privacy policies for
information handled by those services.

## Storage and deletion

Regular-window preferences and saved document identifiers stay in the current browser profile
until you press **Reset settings**, remove the extension, or
clear its extension storage. Disabling a workbook or worksheet override restores inherited
settings and keeps the disabled custom entry. The first activation copies the
current parent settings; re-enabling an existing entry restores its saved custom
settings. There is no automatic time-based expiry. Settings from an incompatible
older format reset to defaults when loaded.
In a regular window, **Reset settings** restores guide defaults and removes saved workbook and
worksheet overrides. It leaves recent workbooks and the Remember preference unchanged.
In either window type, the language selected with the flag button is saved locally and kept when
guide settings are reset. It is used only to choose the extension's interface language.
The **Recent / Open** view also offers individual **Remove** buttons, **Clear**, and
**Remember recent spreadsheets**. Turning remembering off clears recents and
stops recording them. These list controls do not remove guide settings. Removing
an entry does not prevent a later visit from adding it again when remembering is on.
There is no developer-operated server holding a copy.

## Permissions

- **storage:** saves preferences, document-specific settings, and recents locally,
  and keeps private guide presets and regular popup views in browser-session memory.
- **tabs:** reads tab URLs and titles to recognize open workbook tabs and focus
  them instead of opening duplicates. No browser-history API access is requested.
- **Google Sheets and Excel Online site access:** runs the bundled content scripts
  on `https://docs.google.com/spreadsheets/d/*`,
  `https://*.officeapps.live.com/x/*`, and `https://excel.cloud.microsoft/*`.
  Excel uses embedded frames, so scripts run in matching frames as well as
  matching top-level pages.
- **Hosted ONLYOFFICE site access:** runs the geometry bridge and app in
  `https://*.onlyoffice.com/web-apps/apps/spreadsheeteditor/main/*` and version-prefixed
  equivalents. The small script on `https://*.onlyoffice.com/doceditor*` supplies
  the top-level document title. Other ONLYOFFICE pages and document/presentation
  editor frames do not have spreadsheet geometry inspected. Self-hosted servers
  and other domains are not included.
- **CryptPad site access:** a title script runs on `https://cryptpad.fr/sheet/*`.
  Geometry scripts run only in spreadsheet-editor frames under
  `/common/onlyoffice/dist/` on cryptpad.fr and sandbox.cryptpad.info. CryptPad's
  frame policy is respected by opening settings in the extension's native toolbar
  popup, without embedding extension pages into CryptPad. Other instances and
  non-spreadsheet CryptPad applications are not included.
- **Zoho site access:** geometry scripts run on `/sheet/*` routes of the explicit
  regional `sheet` and `workdrive` hosts of `zoho`, `zohopublic`, and `zohoexternal`.
  Private WorkDrive `/file/*` and external `/external/*` and `/embed/*` routes
  are also candidates; guides appear only when a native spreadsheet grid is ready.
  Regions are com, eu, in, com.au, com.cn, jp, ae, ca, and sa; Canada's private
  hosts use zohocloud.ca. The bundled settings frame is available to these origins
  for the floating panel. Other Zoho apps and branded custom hosts are not registered.
- **WPS site access:** geometry scripts and the app run on `/l/*`,
  `/docs/view/l/*`, `/cms/docs/d/*`, and `/cms/docs/preview*` on the explicit
  eu.wps.com and global.wps.com hosts, including matching embedded frames.
  They inspect layout only after a native spreadsheet grid is ready. The bundled
  settings frame is available for floating settings on those origins. Other WPS
  hosts, the Academy demo, and API routes are not registered.

Only these matching pages have spreadsheet layout inspected. No browsing-history permission is requested.
The toolbar checks whether a supported workbook is ready in a tab to choose its
icon and click behaviour. Other pages show an explanatory popup; its service
links open Google Sheets, Excel, the public ONLYOFFICE account page,
CryptDrive, Zoho Sheet, or WPS Cloud only when you choose them. Service buttons
open a tab in the requesting window, preserving private browsing.
The shared **Recent / Open**
list opens a saved document link only when you select it. Opening a link
uses the service normally, including any sign-in it requires.

The bundled settings page is available to Google Sheets, Excel, ONLYOFFICE, and
the registered Zoho and WPS service origins so it can be embedded as a floating panel. CryptPad uses
the native toolbar popup instead. Only panel state and refresh signals pass
between its controls and the spreadsheet page. Document identifiers and saved
preferences remain in extension messaging and local storage.

## Questions

For privacy questions, email Luis Carvalho at `lumica.tools@gmail.com` or use the project's
[GitHub issues](https://github.com/LuisMiCa/spreadsheet-crosshair/issues).
Email support is available if you don't have a GitHub account or prefer not to create one.
The email link uses your configured email app; you choose what to include and send.
The website, source-code, support and translation-correction links open external
pages only when you choose them. The extension does not attach spreadsheet data
or saved settings to these links. GitHub and the spreadsheet services handle
visits to their sites under their own privacy policies.

This fork is independently maintained; the original author's contact details are
not its support channel.
