# Spreadsheet Crosshair privacy policy

Last updated: 7 December 2026

Maintainer: Luis Carvalho

Spreadsheet Crosshair processes information on your device to draw guides in Google
Sheets and Microsoft Excel Online. The extension contains no analytics, advertising,
telemetry, accounts, or remote code, and makes no network requests of its own.
It does not transmit data to the maintainer or other third parties.

## Information used

- **Spreadsheet layout:** the extension reads selection elements, cell bounds,
  and Excel's rendered row heights and column widths, even when gridlines and
  headings are hidden. Where needed, it samples grid and header canvas pixels,
  which can include visible cell content. Measurements and samples are used
  temporarily to position guides; they are not saved or sent away. The Excel
  geometry bridge passes only numeric boundaries to the extension.
- **Pointer position:** mouse coordinates are used temporarily for hover guides.
- **Preferences:** independent Selected and Hovered guide directions, styles,
  row and column line positions, colours, opacity, and line thickness are saved in
  the browser's local extension storage, not its sync storage. Settings can be
  global or overridden for a book or worksheet.
- **Document and worksheet identifiers:** custom settings identify a book using its
  Google Sheets document ID or Excel's `WOPISrc` value (falling back to the Excel
  frame's query string). These identifiers can contain document URLs or query
  parameters. Worksheets use their sheet ID or, when one is unavailable, their
  name. Each saved entry also has a timestamp. Up to 250 book overrides and 250
  worksheet overrides are retained; older entries are removed when the limits
  are enforced.

The extension draws overlays and does not edit spreadsheet values or formatting.
Google Sheets and Microsoft Excel Online have their own privacy policies for
information handled by those services.

## Storage and deletion

Preferences and saved document identifiers stay in the current browser profile
until you press **Reset all settings**, remove the extension, or clear its
extension storage. Disabling a book or worksheet override restores inherited
settings and keeps the disabled custom entry. Re-enabling custom settings
replaces its options with a fresh copy of the current parent settings. There is
no automatic time-based expiry. Beta updates may restore defaults when the settings format changes.
**Reset all settings** restores defaults and removes all saved book and worksheet
entries.
There is no developer-operated server holding a copy.

## Permissions

- **storage:** saves preferences and document-specific settings locally.
- **Google Sheets and Excel Online site access:** runs the bundled content scripts
  on `https://docs.google.com/spreadsheets/d/*`,
  `https://*.officeapps.live.com/x/*`, and `https://excel.cloud.microsoft/*`.
  Excel uses embedded frames, so scripts run in matching frames as well as
  matching top-level pages.

Only these matching pages are inspected. No browsing-history permission is requested.
The toolbar checks whether a supported workbook is ready in a tab to choose its
icon and click behaviour. Other pages show an explanatory popup; its service
links open Google Sheets or Excel only when you choose them. No recent-file list
or browsing history is saved.

The bundled settings page is available to supported spreadsheet origins so it
can be embedded as a floating panel. Only panel state and refresh signals pass
between its controls and the spreadsheet page. Document identifiers and saved
preferences remain in extension messaging and local storage.

## Questions

For privacy questions, contact Luis Carvalho through the support contact on this
fork's store listing once published. This fork is independently maintained; the
original author's contact details are not its support channel.
