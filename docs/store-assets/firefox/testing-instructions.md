# Access and test plan for desktop Firefox

**Signed-out access verified on 27 December 2026.** The six samples support cell selection and range dragging with version 1.2.1 in desktop Firefox. [Mozilla requires instructions and credentials for features that require a login](https://extensionworkshop.com/documentation/publish/add-on-policies/). The guide tests below work without accounts.

## Signed-out test

1. In a clean desktop Firefox profile, load the Firefox ZIP temporarily via about:debugging → This Firefox. Grant the relevant sites and reload the Zoho Sheet viewer linked in the private reviewer notes. Wait for the grid and coloured toolbar icon. The published viewer worked signed out on 25 December 2026.
2. Move over a different cell from C7. Look for dashed row and column lines alongside the selected row tint. Open the floating panel. In Selected try **Selected area strength** at 40%, 0% and 100%. Compare the centre with the surrounding fill. In Hovered click the centre cell of the diagram for a filled crosshair, then repeat with **Hovered area strength**. Return to 40%. Each slider controls only its own guide.
3. On a multi-sheet sample such as Google Sheets or Excel, click a new cell, drag a range and scroll. Compare frozen panes, zoom and sheet changes. Check that the guide moves without changing values or formatting. In Scope click the circle to apply Workbook or Worksheet. Change colour, reload, compare another sheet, then Reset settings. Use a normal window.
4. Open Recent / Open and check Open switching. Try Remove, Clear and turning off Remember recent spreadsheets. Use Firefox Add-ons and themes → gear → Manage Extension Shortcuts to assign a guide action and try it. The idle toolbar and Services can be explored on an ordinary tab without signing in.

## Signed-out access checks

In a fresh Firefox profile with the unsigned package, cell selection and dragging a range worked on all six grids. The selection guides followed the range. Testing the extension requires no changes to the samples. For typing checks, entries were cancelled with Escape and the original contents verified.

| Service | Steps and observed limits |
| --- | --- |
| Google Sheets | Use the regular editor. Switch between Orders and Parts inventory. Signed-out typing worked. |
| Excel Online | Wait for the embedded Excel grid in OneDrive. Switch between Sheet1 and Sheet3. Signed-out typing worked. |
| ONLYOFFICE DocSpace | Wait for the grid and cancel the collaboration name prompt. Switch between Parts inventory and Test measurements. Signed-out typing worked. |
| CryptPad | Wait until the embedded editor accepts clicks. Drag a range on Sheet1. Settings use the native toolbar popup. The selection worked after loading. See the [private popup result](#firefox-122-manual-checks) below. |
| WPS Sheets | Use the live /l/ link. Close Sign In and Edit with ×. Drag a range, switch worksheets and toggle Selected guides. Guest typing was blocked. After the profile update the preview and live grid labels both showed Lumica Tools. |
| Zoho Sheet | The published viewer supports selection, dragging and guide controls. It has one worksheet. Use another sample for worksheet switching. |

The maintainer created the five guest workbooks with synthetic data using Codex. Zoho provides the sixth sample as a public viewer. The Firefox gallery shows only the ONLYOFFICE sample.

Keep the copy-ready notes and six URLs in the ignored local folder identified in the [field guide](listing-fields.md). Anyone with an edit link may be able to change a sample. Use disposable data and keep links available through review. Recheck signed out after replacing any link. The [1.2.1 private-session evidence](audit.md#private-browsing) covers reloads, a second private window and cleanup.

## Firefox 1.2.2 manual checks

The maintainer confirmed the following in Firefox:

- **CryptPad:** Reopening the toolbar popup in the same private tab restored both the active guide tab and the scroll position.
- **Keyboard shortcuts:** Guide changes made by shortcut in a private window left regular settings intact, and vice versa.
- **Recent:** Spreadsheets opened in private windows stayed out of the list.
- **Recent / Open:** Switching to an existing workbook tab and then reopening a closed spreadsheet from Recent both worked.

## Private-window check

1. Keep a regular window open. Without private permission, confirm that no guides appear on a private sheet. In Firefox Add-ons and themes, allow **Run in Private Windows** and reload. For Chrome, use the extension's **Details** page and **Allow in incognito**.
2. On the regular sheet, set a Workbook strength distinct from Global, for example 33% against Global 55%. In a private window open the same sheet. Check the temporary-settings note. Expect 55%, with the regular preset ignored.
3. In private, activate Workbook and set 76%. Choose Worksheet and set 67%. Verify that a sibling sheet inherits the workbook unless customised and another workbook inherits private Global. Try hiding guides, a shortcut and the Hovered control. Check that the normal sheet keeps its own values.
4. Reload the sheet. Open it again in a second private window. Both private views should share the overrides. Close the first private window and confirm the second still has them. Private Recent should stay empty. In CryptPad, scroll down in the toolbar popup and reopen it in the same private tab. Check that the guide tab and scroll position return.
5. Close the last private window while the normal window stays open. Open a new private window and repeat the check. Expect 55% and no custom presets. In a separate trial press Reset settings privately and check that only the private session resets. Test the native CryptPad popup as well as a floating panel.
