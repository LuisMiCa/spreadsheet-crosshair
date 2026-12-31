# Firefox desktop 1.2.1 release verification ? 31 December 2026

**Private-window blocker resolved.** [Signed-out access](testing-instructions.md) worked for all six grids on 27 December 2026. The maintainer confirmed that the ONLYOFFICE gallery uses synthetic measurements. The public Zoho viewer is a separate test resource. The Firefox ID, permissions and 140.0 desktop minimum match the published package.

## Private browsing

**1.2.1 candidate with private-session scopes.** Firefox uses spanning and Chrome defaults to spanning. Both require the user to grant private access. The earlier opt-in build that forgot edits on reload has been superseded. This implementation keeps the same controls and applies Global, Workbook and Worksheet settings within an isolated private session.

### What the browser keeps

- scripts/background.js checks the browser's sender and owning tab, including a popup without sender.tab. It serialises settings edits, shortcuts and window cleanup together. Closed owners fail before an ordinary save. The private command path uses the same scope resolver as regular tabs.
- scripts/PrivateGuides.js uses the extension-only storage.session RAM area. The first private change seeds a separate state from regular Global options. No saved normal overrides are applied. The in-memory record holds guide options, edit timestamps, private window numbers and a fresh random salt. Salted SHA-256 keys match the book and its worksheet, avoiding plaintext document names, editor queries, worksheet names or URLs in the snapshot. A digest is a temporary lookup key and is not an anonymity guarantee. Private reads return only the active editor's two applicable records. Private settings never go to local, sync or the network.
- Window creation, removal and worker startup trigger reconciliation. The worker also verifies a live owner and overlap with the recorded window set before every private read or edit. A missed close or rapid reopen cannot make a new disjoint window set inherit old records. The last private window clears the dedicated key, including salt. Browser restart, extension reload, update or disable can clear it sooner. If session access fails, the private path errors without falling back to persistent writes.
- Private content scripts re-resolve scopes on sheet changes. The worker notifies private tabs without broadcasting document identities. The panel disables private popup view caching and explains the lifetime in eleven languages. Recent still excludes private tabs. Open filters private and ordinary tabs separately. Changing the language remains an explicit profile-wide choice.
- [Mozilla's rule](https://extensionworkshop.com/documentation/publish/add-on-policies/) bars storing private-session data. This implementation follows the [last private window boundary](https://support.mozilla.org/en-US/kb/private-browsing-use-firefox-without-history) and the memory-only [Firefox](https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/API/storage/session) and [Chrome](https://developer.chrome.com/docs/extensions/reference/api/storage) API contracts. This is the implementation rationale, subject to Mozilla review. The private-window mechanism is disclosed in the reviewer notes and public policy.

### Candidate browser evidence

Clean profiles and the public Zoho sheet, signed out, on Windows. The same runtime code ran on Firefox 140.0, 153.9.0 ESR, 162.0.2 and Chrome 159.0.8154.113. Temporary access was granted only to isolated profiles. The packages tested on 140 and ESR and the first fixture pass preceded final wording changes to PRIVACY.md. The Firefox 162 and Chrome 159 two-window tests used the preceding private-session ZIPs. The earlier Zoho tests and focused ESR results also predate the Excel fix. Only scripts/ToolbarAction.js changed in the two runtime archives.

| Scenario | Result |
| --- | --- |
| Firefox access denied | Current Firefox reported no permission. A private grid had no injected panel or exposed tabs and storage remained unchanged. |
| Firefox guide isolation | A seeded regular Global of 55% and a 33% regular Workbook override produced 55% in the private floating panel. The actual slider saved 76% temporarily for Workbook. A Worksheet at 67% took priority. Sibling and unrelated scope lookups inherited 76% and 55%. The browser session record had no raw workbook or worksheet identifiers. |
| Firefox continuity | Reload and a second real private window on the same live sheet preserved both guide profiles. The first private window closed and the second retained its presets. An 81% update worked there. Closing the final private window removed the session entry. A new private session had 55% and no overrides. Normal local storage matched its initial snapshot. |
| Chrome incognito | Loaded the unpacked candidate into an isolated Chrome profile with incognito access. Verified the floating panel and independent 56% Workbook and 71% Worksheet settings. Stopping the service worker and confirming its replacement preserved both settings. Reload and a second private window retained them. The last close removed the RAM key, another private window started at 40% with no overrides, and storage.local was unchanged. |
| Coverage limits | Same public sheet was reopened in real windows. The sibling and unrelated contexts were passed to the settings API. Hardware shortcuts, private native CryptPad UI, provider-specific implicit access and store-signed prompts remain manual. Tests cover storage behaviour, not Mozilla approval. |

### Earlier 1.2.0 reproduction

Reproduced on Windows in Firefox 162.0.2 with the unchanged unsigned ZIP and a new profile. Explicitly enabled private access for this isolated temporary install. Used an extension control page to open the signed-out public Zoho sheet and its real panel in a confirmed private tab. Clicked the Workbook activation radio in the panel. Closed the sheet and remaining private window. A normal extension page still found the enabled workbook record in storage.local. A separate synthetic settings:scope probe also retained its dummy identifier. Only booleans were reported. No provider credentials or personal user profile were used.

In 1.2.0 the panel dispatched settings:scope in scripts/panel.js. scripts/background.js:146 accepts scope changes and persists via save at line 73. scripts/Settings.js:121–166 uses the book key, or a book and sheet pair, with a timestamp. Shortcut and visibility changes can also update records. scripts/WorkbookLibrary.js:32,40,93 excludes private visits and isolates Open. That guard only covers the library. Simply disabling Recent or removing a saved entry does not prevent this reproduction.

## 1.2.1 provenance

The release packager reproduced both unsigned browser ZIPs byte for byte from commit b03b451dd4a9a75310b3764cff8560eee1c23c26. The unsigned Firefox ZIP ships 93 entries. Compared with 1.2.0, 20 items changed or were added. These include the manifest, policy, eleven language catalogues, panel markup and code, guide model, editor, background router, ToolbarAction.js and new PrivateGuides.js. The Firefox ID, permissions and minimum stay stable. The Chrome manifest keeps its default private access mode. The shared runtime now treats incognito guide changes as temporary.

Unsigned desktop candidate .DEV/amo121-excel/packages/spreadsheet-crosshair-1.2.1-firefox.zip, 272,879 bytes, SHA-256 bdc6a2286c2fa585e7626c3337c5221538adc0b5c73b5db5cbe5527c0534c770. The [reviewer source](source-build.md) reproduced the Firefox and Chrome archives byte for byte. This checksum identifies the unsigned upload.

## Published 1.2.0 baseline only

- Started on main, HEAD and origin/main `9733a8c951ad1d6a9204cb8f71e7fa55adeb739f`. The only initial status entry was this untracked folder. Read CONTRIBUTING.md and the previous handoff before replacement. The backup resides in ignored `.DEV/amo120-backup/`. No applicable repository AGENTS.md was found. Remote main and the annotated tag object matched local refs. [Four later commits](https://github.com/LuisMiCa/spreadsheet-crosshair/compare/v1.2.0...9733a8c951ad1d6a9204cb8f71e7fa55adeb739f) concern documentation, store materials and website checks. Package inputs have no later changes.
- [GitHub release](https://github.com/LuisMiCa/spreadsheet-crosshair/releases/tag/v1.2.0) is public, final and published on 25 December. The release API asset digest, freshly downloaded asset and ignored release package match. [Chrome Web Store](https://chromewebstore.google.com/detail/spreadsheet-crosshair/gcggdojfkjjdfgmihpbhmgnfhheedljp) also displays 1.2.0. [Homepage](https://luismica.github.io/spreadsheet-crosshair/) and [privacy page](https://luismica.github.io/spreadsheet-crosshair/privacy/) matched the generated HTML allowing for newlines.
- Annotated tag v1.2.0 points to `92e5f5e81e127ef0af323880471790e4a1973651`. [Tagged Firefox manifest](https://github.com/LuisMiCa/spreadsheet-crosshair/blob/v1.2.0/manifest.firefox.json) equals the root manifest in the ZIP after text normalisation. The repository root manifest.json is for Chrome. The unsigned Firefox file is 269,560 bytes. SHA-256 `d128ef96c34354e3d01146caaf093126eeea222f7efc16a4efda756cc57c45ff`. No ZIP CRC errors or duplicate names. Each of the 92 entries matches its Git source with the Firefox manifest substitution and permitted LF conversion. Eleven catalogues. No development history, tests, reports or working profiles. Both fresh builds match all compressed bytes. [Source decision and optional archive](source-build.md).
- AMO review remains separate from package integrity. The upload is unsigned. Standard persistent release installation requires signing. Existing GitHub ZIPs remain temporary test builds.

## Manifest and permissions

MV3, Firefox background.scripts, Gecko ID `{62b8dbd7-d074-4e9d-811c-116690ab5ce9}`, strict_min_version **140.0**, data_collection_permissions.required **["none"]**. Firefox permits user-authorised private operation with temporary guide settings. No gecko_android, custom update_url, broad all-URLs grant, externally_connectable, relaxed CSP or external messaging listener. Declarative site matches scope execution. No new host or API permission relative to the prior Firefox release. AMO must still confirm ID ownership. Select desktop only.

**storage** saves guide profiles, language, identifiers and recents. Session storage holds temporary private guide settings and regular popup position, guide and owner context plus refresh hints. **tabs** allows tab URL and title recognition, deduplication and focus across workbooks even outside the precise injection paths. Recognised links can reopen through a user action. No history, cookies, webRequest or native messaging permission. Content scripts run only on registered routes. all_frames tests each frame URL. Web-accessible pages/panel.html has broader origin matches for framing, distinct from injection. Cross-origin panels exchange layout and visibility signals. Privileged settings use extension messaging.

| Editor | Registered editor boundaries and limitations |
| --- | --- |
| Google Sheets | docs.google.com/spreadsheets/d/* and /spreadsheets/u/*/d/*, normal document IDs. Published /d/e/ links may be recognised by the library without a usable guide context. |
| Microsoft Excel Online | *.officeapps.live.com/x/* and excel.cloud.microsoft/* in matching frames. OneDrive and SharePoint links can wrap these frames. Allow the frame origins. |
| ONLYOFFICE DocSpace | *.onlyoffice.com/doceditor* supplies title and file context. Direct or version-prefixed /web-apps/apps/spreadsheeteditor/main/* supplies the grid. Hosted service only. |
| CryptPad | cryptpad.fr/sheet/* and the common/onlyoffice/dist spreadsheet application on cryptpad.fr or sandbox.cryptpad.info. Native popup respects frame policy. Other deployments excluded. |
| Zoho Sheet | Regional sheet/workdrive pairs for zoho, zohopublic and zohoexternal on com, eu, in, com.au, com.cn, jp, ae, ca and sa. Private Canadian hosts use zohocloud.ca. /sheet/*, WorkDrive /file/*, external /external/* and /embed/* require a ready grid. |
| WPS Sheets | eu.wps.com and global.wps.com under /l/*, /docs/view/l/*, /cms/docs/d/* and /cms/docs/preview*. Generic files require a native grid. The drive launcher alone is insufficient. |

See the [editor guide](../../../guides/editors.md) for frozen panes, RTL, print, embedded routes and provider constraints. Unknown canvases can fail closed. These grants confer no document entitlement. [Test access matrix](testing-instructions.md)

## Data flow and disclosure

- Compared the candidate with [PRIVACY.md](../../../PRIVACY.md), [generated policy](../../privacy/index.html) and [AMO copy](privacy-policy-en.md). The live website still carries the earlier wording. Publish the revised policy alongside the release and verify the live URL before using it as the sole disclosure. Local-only processing still supports the none declaration.
- Geometry uses DOM bounds, selection markers, row/column metrics, pointer coordinates, focused ranges and visible panes. HoverCellLocator samples short canvas strips that may include displayed content, temporarily, for grid detection. No cell value, formula or credential getter was identified in the geometry bridges. Excel returns numeric offsets and dimensions. ONLYOFFICE inspects layout functions via Function.prototype.toString and regular expressions without executing their text. CryptPad uses the same geometry path without reading its keystore. Zoho and WPS pass bounded layout and worksheet metadata. Provider page events can influence apparent geometry. No remote evaluation or adapter request for document contents was found.
- **Identifier caveat.** ExcelActiveCellLocator.js:381 uses WOPISrc or serialises the entire editor query when absent. This is separate from the numeric bridge. The fallback could include sensitive session fields if a provider supplies them. The canonical policy mentions query parameters. Filtering normal reopening links in WorkbookLinks does not filter scoped keys. No real credential was sought or observed. Before release, test synthetic token-shaped parameters and require an allowlisted stable identity or disable persistence for unknown formats. This is a potential exposure, distinct from the 1.2.0 private retention.
- Workbook and worksheet keys include document IDs, native IDs or names, provider origins and timestamps. Up to 250 overrides per scope persist until deletion, trimming or reset. Disabling an override keeps its preset. Guide reset leaves language and Recents alone. The toolbar popup uses storage.session for guide and scroll position in regular Firefox tabs only. It skips private tabs. Temporary DOM geometry and pointer state stay in memory.
- Recent is on by default for up to ten active, ready, regular workbooks with names, service, normalised link and visit time. Share parameters can confer access, including OneDrive authkey, DocSpace share and Google resource keys. Recognised Zoho and WPS identifiers can survive. Legacy CryptPad key-bearing addresses are fingerprinted for identity and excluded from reopening. Hidden links still require browser-held access. Open separates regular and private tabs. Remove, Clear and remembering-off affect the list separately. Provider navigation and support links are user-initiated. No personal links belong in the handoff.
- The explicit runtime fetch in scripts/I18n.js loads local messages. No analytics, beacons, remote code loader, eval, generated functions or extension telemetry transport found. Provider sites perform their own networking. Website hosting and local appearance preferences are separately described on the live page. Static inspection does not guarantee every possible provider response or future page layout.

## Licensing and lint

The distinct MIT fork credits the original maintainer in LICENSE and NOTICE. Changes include new adapters, separate guides, controls, localisation, scopes and workbook navigation. THIRD_PARTY_NOTICES.md retains provider attribution and bundled ONLYOFFICE and CryptPad terms. Unmodified Coloris 0.26.0 JS and CSS match official tagged dist bytes. Links to the tagged readable source and distribution are in [reviewer notes](reviewer-notes-en.txt). Confirm marketing permission for the public sample separately from its accessibility.

web-ext 10.10.0 lint on the actual ZIP produced **0 errors, 2 warnings, 0 notices**. No checks suppressed. A local web-ext update-cache permission message is unrelated to validation. Unknown minified metadata lists readable scripts/content/main.js, byte-checked against the tag. The AMO upload also passed with two warnings and no errors.

1. **KEY_FIREFOX_ANDROID_UNSUPPORTED_BY_MIN_VERSION** — Android 140 predates built-in data consent on Android 142. Desktop Firefox supports the declaration at 140. Limit this submission to desktop. Reconsider Android separately. [Mozilla baseline](https://extensionworkshop.com/documentation/develop/firefox-builtin-data-consent/)
2. **UNSAFE_VAR_ASSIGNMENT** — scripts/WorkbookList.js:17 sets innerHTML from a bundled template using a numeric ID and static WorkbookServices constants. Workbook names use textContent at line 209. No workbook or arbitrary page input was found in the interpolated HTML. No suppression or change needed for this warning.

## Verification scope

Fresh Windows profiles were created under ignored scratch paths and removed. The first sandboxed launch failed to spawn content processes. Retrying outside that shell sandbox with separate profiles passed. No workbooks timeout in this run.

| Evidence | Outcome |
| --- | --- |
| Direct | All 16 Python tests passed and the generated website is current. Desktop Firefox 162.0.2 and Chrome 159 each passed 12 groups with 7,198 assertions. Firefox 140.0 and 153.9.0 each passed five focused groups with 4,583 assertions. These are local fixtures. |
| Direct packaged checks | [Private session tests](#private-browsing). Current desktop Firefox also loaded the public Zoho grid signed out in a normal window, opened the floating panel and verified both sliders at 0, 100 and 40. The current Firefox ZIP supplied the three [ONLYOFFICE gallery captures](screenshots/README.md) on 27 December 2026. |
| Earlier evidence | Firefox 1.2.0 minimum and ESR settings tests established the 40% defaults, also verified in the candidate's normal current Firefox panel. The maintainer's live account reports and public WPS evidence predate this submission. |
| Outstanding | Additional sharing routes, the full CryptPad popup workflow, non-Windows systems, interactive permission prompts and a future AMO update. See the [field guide](listing-fields.md). |

[Mozilla policy and field sources](mozilla-requirements.md) · [Clean source](source-build.md) · [Machine-readable summary](validation-results.json)



## Excel homepage

In a fresh Firefox 162.0.2 profile, the signed-out Excel homepage redirected to a localised path on the same host. The packaged extension returned the default toolbar state and the start page loaded. Firefox and Chrome fixtures covered the root URL, query strings, fragments, localised homepages, stale reload notices and the transition from a loading editor to a ready grid. Authenticated Excel workbooks were outside this live check.

## Regression evidence

The new toolbar tests cover the three private scopes, shortcuts, reset, invalid owners, raw identifier exclusion, concurrent private windows, session purge and stale snapshots. Panel tests cover supported scopes and disabled popup memory. During the first Chrome pass the privacy fixture failed its combined page-content assertion. Its four expected strings were present in the HTML. The exact cause was not established. It passed in isolation and in a full rerun. The generated copy was then rebuilt and checked independently. The initial full Firefox fixture navigation timed out before completion. A separate clean run passed all 12 groups. No shipped script or assertion was changed between these retries.

Excel checks and the matching source ZIP are under ignored .DEV/amo121-excel/. The earlier materials under .DEV/amo121-session/, .DEV/amo121/ and .DEV/amo120/ are for historical comparison only.


## Listed Firefox build

On 31 December 2026 the maintainer reported tentative approval. Mozilla's [public listing](https://addons.mozilla.org/addon/spreadsheet-crosshair/) and [API](https://addons.mozilla.org/api/v5/addons/addon/spreadsheet-crosshair/) identify LuMiCa Tools, version 1.2.1, desktop Firefox 140.0 or later, three previews and a public file. The stable Gecko ID matches the candidate. The API reports no required data collection.

Mozilla's signed XPI was 301,306 bytes with SHA-256 77a5c6d72fcc799b4a03e51df0131e5364b452a1d62e6b5e86fd855a117fc531. The hash matched the AMO file record. All 93 runtime entries matched the uploaded ZIP, with only serialisation differences in manifest.json. The five additional files were under META-INF.

Marionette installed the signed XPI as a permanent extension in an isolated Windows Firefox 162.0.2 profile with normal signature enforcement. Firefox reported signed state 2 and the expected ID and version. The settings panel displayed 1.2.1 both before and after quitting and relaunching with the same profile. This test did not exercise the store permission dialog or a future update.
