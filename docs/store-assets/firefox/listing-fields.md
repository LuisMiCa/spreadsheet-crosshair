# Developer Hub field map

**[Firefox 1.2.2](https://addons.mozilla.org/addon/spreadsheet-crosshair/versions/) is public.** The upload details below record that submission. Use the same listing and add-on ID for future versions. [Mozilla instructions](https://extensionworkshop.com/documentation/publish/submitting-an-add-on/)

## 1.2.2 upload and reviewer-only fields

| Field | Entry |
| --- | --- |
| Distribution | On this site (listed). Desktop Firefox 140 or later. |
| Upload Version | `dist/spreadsheet-crosshair-1.2.2-firefox.zip` (unsigned, 273,873 bytes) |
| Source code | The shipped JavaScript and CSS are readable. If requested, upload `.DEV/release-122/spreadsheet-crosshair-1.2.2-source.zip` in the separate source field. [Build instructions](source-build.md) |
| Notes to Reviewer | Paste the local file `.DEV/release-122/AMO-reviewer-notes-PRIVATE.txt`. It includes the six sample links and private-window checks. The [public template](reviewer-notes-en.txt) omits the links. |

Keep sign-in and recovery details private. Reviewer notes and the source submission are for Mozilla. Anyone can read files committed here and the tagged project. Use no personal login, private URL or document key in a project file. The maintainer's identity and support address already appear in the public policy and/or notices.

## Private-window access

Allow Firefox to offer its standard **Run in Private Windows** choice. Users can opt in through Add-ons Manager. Test both permission states on the signed build. Check the listing disclosure and [private test](testing-instructions.md#private-window-check).

The last private window is the lifetime boundary. Only temporary guide preferences are shared among private sheets. Include this behaviour in Notes for Reviewers. The dashboard permission remains a user choice.

## Future updates

Use the existing add-on’s **Upload New Version** action. Check the permissions and private-window choice. Use the private notes before submitting. Update the public privacy policy under Edit Listing and the release notes under Edit Version if those fields are absent from the upload form.

## Public fields

Use [summary-en.txt](summary-en.txt) for the short summary. Optional profile text, avatar, display name and author link are public. Keep personal contact details out of the profile unless intended for publication.

| Field | Paste or select |
| --- | --- |
| Author | LuMiCa Tools (verified on the public AMO record). |
| Language | English (US), en-US if offered. The packaged English catalogue uses en. |
| Name | Spreadsheet Crosshair |
| Summary | Customizable row and column guides for selected and hovered cells in online spreadsheets. |
| Add-on URL | [Public Firefox listing](https://addons.mozilla.org/addon/spreadsheet-crosshair/) |
| Description | [description-en.txt](description-en.txt) |
| Categories | Choose Appearance. The form allows up to three. |
| Homepage | https://luismica.github.io/spreadsheet-crosshair/ |
| Support website | https://github.com/LuisMiCa/spreadsheet-crosshair/issues |
| Support email | lumica.tools@gmail.com (optional public address, verify before use) |
| Licence | MIT. Keep the bundled component and service notices. |
| Experimental | Leave unchecked if comfortable supporting the desktop release. |
| Requires payment, paid service or hardware | Unchecked for this free extension. No purchase is necessary to use the guides. Providers can restrict document access independently. |
| Data collection | Required none, as packaged. Confirm Firefox's displayed data and site permissions. |
| Privacy policy | Tick the policy option and paste [privacy-policy-en.md](privacy-policy-en.md). Check rendered formatting. If a URL is requested use https://luismica.github.io/spreadsheet-crosshair/privacy/ after synchronising it with any fix. |
| Release notes / Version details | [release-notes-en.txt](release-notes-en.txt) |
| Icon | [icon64.png](icons/icon64.png), or [icon128.png](icons/icon128.png) if the uploader requests a larger source. |
| Screenshots | [Three PNGs and captions in order](screenshots/README.md). Check Edit Listing → Media if missing from the first wizard. |

## After publication

- The [1.2.1 signed installation](audit.md#listed-firefox-build) survived restart. Check the interactive site permission prompts and the next listed update. Firefox handles listed updates when automatic updates are enabled. This manifest omits update_url. Future uploads belong on the existing AMO entry with the same ID and a higher version. [Signing and updates](https://extensionworkshop.com/documentation/publish/signing-and-distribution-overview/)
- Use the [verified Firefox listing](https://addons.mozilla.org/addon/spreadsheet-crosshair/) in GitHub release notes. The README, homepage and installation guides link to AMO. Check the deployed site and updated privacy text after pushing.
- If distributing a signed XPI on GitHub, use Mozilla's actual signed download for that listed version, verify it in a clean standard Firefox profile, and label its separate checksum. Never rename an unsigned ZIP as a signed build. Existing tag workflows publish unsigned builds and need a separate approved step for signed assets. An AMO link alone is sufficient.
