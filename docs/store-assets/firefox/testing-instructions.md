# Access and test plan for desktop Firefox

**Hold before submission.** Mozilla requires test instructions and credentials for any part that needs an account. There is no extension login. The policy does not prescribe one account per provider. Give a working route to each advertised integration, including editing gestures unavailable in viewers. [Submission guidelines](https://extensionworkshop.com/documentation/publish/add-on-policies/)

## Signed-out test

1. In a clean desktop Firefox profile, load the Firefox ZIP temporarily via about:debugging → This Firefox. Grant the relevant sites and reload the Zoho Sheet viewer linked in the private reviewer notes. Wait for the grid and coloured toolbar icon. The published viewer worked signed out on 25 December 2026.
2. Move over a different cell from C7. Look for dashed row and column lines alongside the selected row tint. Open the floating panel. In Selected try **Selected area strength** at 40%, 0% and 100%. Compare the centre with the surrounding fill. In Hovered click the centre cell of the diagram for a filled crosshair, then repeat with **Hovered area strength**. Return to 40%. Each slider controls only its own guide.
3. On a disposable editable sheet, click a new cell, drag a range and scroll. Compare frozen panes, zoom and sheet changes. Check that the guide moves without changing values or formatting. In Scope click the circle to apply Workbook or Worksheet. Change colour, reload, compare another sheet, then Reset settings. Use a normal window.
4. Open Recent / Open and check Open switching. Try Remove, Clear and turning off Remember recent spreadsheets. Use Firefox Add-ons and themes → gear → Manage Extension Shortcuts to assign a guide action and try it. The idle toolbar and Services can be explored on an ordinary tab without signing in.

The public viewer worked signed out. The [private-session evidence](audit.md#private-browsing) includes live workbook controls, scope changes, reload, a second private window and cleanup. Live editing, private keyboard dispatch and the full Recent / Open sequence still need reviewer checks. The public sample can change. Replace a missing sample before submission.

## Access to prepare

| Editor | Route to supply or verify in a fresh signed-out profile |
| --- | --- |
| Google Sheets | Use a synthetic ordinary docs.google.com/spreadsheets/d/ workbook with anonymous selection if permitted. Published /d/e/ pages lack the supported editor. Supply a dedicated test login if needed. |
| Microsoft Excel Online | Prepare a sample .xlsx via OneDrive or SharePoint. Confirm the share opens the actual Excel editor and permits selection in its frame. Provide a disposable Microsoft test account for sign-in gates. |
| ONLYOFFICE DocSpace | Use a hosted tenant on *.onlyoffice.com and an editable sample via /doceditor?fileId=… with a guest role or test account. Confirm the spreadsheet frame loads. |
| CryptPad | Try creating a guest sheet on cryptpad.fr/sheet/ and opening its sandbox. Check the native popup and scroll restoration. If necessary use a separate test account with access via its drive. Keep document keys out of notes and reports. |
| Zoho Sheet | Use the public sample above. Supply a dedicated editable workbook if the viewer restricts selection or editing checks. Test the specific regional host offered. |
| WPS Sheets | Try a disposable shared sheet on eu.wps.com or global.wps.com. Confirm the live grid opens after redirects. A launcher or generic preview alone is insufficient. Supply test access when required. |

The extension can operate without a provider login wherever a supported live grid is accessible. Prior service reports do not establish that each guest path works today. For each gap, use provider-permitted least-privilege test access with synthetic data, no billing or personal files. Verify from a second clean profile without a maintainer approval prompt, one-time code or existing session. Use private AMO Notes for Reviewers for test details only. If a provider forbids shared logins, arrange a permitted guest route or ask Mozilla how to proceed. Keep access available through review, then retire it. Recheck access on updates.


## Private-window check

1. Keep a regular window open. Without private permission, confirm that no guides appear on a private sheet. In Firefox Add-ons and themes, allow **Run in Private Windows** and reload. For Chrome, use the extension's **Details** page and **Allow in incognito**.
2. On the regular sheet, set a Workbook strength distinct from Global, for example 33% against Global 55%. In a private window open the same sheet. Check the temporary-settings note. Expect 55%, with the regular preset ignored.
3. In private, activate Workbook and set 76%. Choose Worksheet and set 67%. Verify that a sibling sheet inherits the workbook unless customised and another workbook inherits private Global. Try hiding guides, a shortcut and the Hovered control. Check that the normal sheet keeps its own values.
4. Reload the sheet. Open it again in a second private window. Both private views should share the overrides. Close the first private window and confirm the second still has them. Private Recent and popup view memory should remain empty.
5. Close the last private window while the normal window stays open. Open a new private window and repeat the check. Expect 55% and no custom presets. In a separate trial press Reset settings privately and check that only the private session resets. Test the native CryptPad popup as well as a floating panel.
