# Spreadsheet Crosshair 1.2.1 · Firefox Add-ons

**Hold for reviewer access.** On Firefox and Chrome, private presets survive reloads and clear when the final private window closes. [See the multi-window checks](audit.md#private-browsing). The signed-out Zoho viewer works. Confirm reviewer access to restricted workflows across all six editors using the [access matrix](testing-instructions.md). Add any required dummy credentials only in the private AMO form.

This is an unsigned local candidate. The published GitHub and Chrome release is still 1.2.0. The stable Firefox ID and minimum version are unchanged. [Audit and private-window regression checks](audit.md#private-browsing)

The public privacy page still describes the published version. Update it with the revised [privacy policy](../../../PRIVACY.md) when 1.2.1 goes live.

## First listed submission

1. Confirm guest or permitted test access and the right to publish the example screenshots. Review the [matching build and checksums](source-build.md). An AMO submission does not require a GitHub release. A clean build from commit b03b451 matched both ZIPs. Repeat the check if the release inputs change.
2. Use a verified Mozilla account with two-factor authentication. Review the public author profile, contact details and distribution agreement. Open [Developer Hub](https://addons.mozilla.org/developers/) → Submit a New Add-on → **On this site**.
3. Choose the [unsigned Firefox ZIP](../../../.DEV/amo121-excel/packages/spreadsheet-crosshair-1.2.1-firefox.zip) and desktop Firefox only. Check AMO validation, ID and permissions. See [source decision and rebuild](source-build.md) for the optional reviewer archive.
4. Follow [field values and visibility](listing-fields.md). Check [screenshots and captions](screenshots/README.md), public privacy text, version notes, private reviewer instructions and access details. Recheck the signed-out sample before the final click.
5. Treat **Submit Version** as permission to publish. Monitor email and status. Follow the [post-publication checklist](listing-fields.md#after-publication) only once the real listing is available.

[Audit and checksums](audit.md) · [Mozilla rules](mozilla-requirements.md) · [Validation summary](validation-results.json)

The prior untracked materials are backed up in ignored `.DEV/amo120-backup/`. Raw evidence, the source ZIP and scratch builds are in ignored `.DEV/amo121/`. The earlier blocked-access candidate is superseded. Use only the ZIPs linked in the field guide. Keep the superseded ZIPs under .DEV/amo121/ out of the submission. Keep these directories local. Reviewer notes in this folder are a sanitised template and may become public with the repository.


Use the candidate under .DEV/amo121-excel/packages/ for this exact revision. Earlier 1.2.1 candidates in .DEV/amo121/ and .DEV/amo121-private/ are superseded. The [Chrome candidate](../../../.DEV/amo121-excel/packages/spreadsheet-crosshair-1.2.1-chrome.zip) shares this runtime. Its hash is in the [build guide](source-build.md). Mozilla must assess this candidate independently.
