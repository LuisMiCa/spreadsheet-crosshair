# Spreadsheet Crosshair privacy policy

Last updated: 1 December 2026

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
- **Preferences:** color, opacity, row, column, hover, and Auto settings are saved
  in the browser's local extension storage, not its sync storage.
- **Document identifiers:** Auto mode saves settings per spreadsheet using its
  Google Sheets document ID or Excel's `WOPISrc` value (falling back to the Excel
  frame's query string). These identifiers can contain document URLs or query
  parameters. Each saved entry also has a last-access timestamp. Up to 250 entries
  are retained; older entries are removed when this limit is enforced on saving.

The extension draws overlays and does not edit spreadsheet values or formatting.
Google Sheets and Microsoft Excel Online have their own privacy policies for
information handled by those services.

## Storage and deletion

Preferences and saved document identifiers stay in the current browser profile
until you press **Reset**, remove the extension, or clear its extension storage.
Turning off **Auto** stops applying and saving document-specific preferences;
existing saved entries remain until reset or removal. There is no automatic
time-based expiry. **Reset** restores the default settings and removes all saved
document entries. There is no developer-operated server holding a copy.

## Permissions

- **storage:** saves preferences and document-specific settings locally.
- **Google Sheets and Excel Online site access:** runs the bundled content scripts
  on `https://docs.google.com/spreadsheets/d/*`,
  `https://*.officeapps.live.com/x/*`, and `https://excel.cloud.microsoft/*`.
  Excel uses embedded frames, so scripts run in matching frames as well as
  matching top-level pages.

Only these matching pages are inspected. No browsing-history permission is requested.

## Questions

For privacy questions, contact Luis Carvalho through the support contact on this
fork's store listing once published. This fork is independently maintained; the
original author's contact details are not its support channel.
