"""Build extension ZIPs from an explicit list of runtime files. Python 3.10+."""

import argparse
import json
import re
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo

ROOT = Path(__file__).resolve().parents[1]
TEXT_SUFFIXES = {'.json', '.js', '.css', '.html', '.svg', '.md', '.txt'}


def runtime_bytes(path):
    """Use UTF-8/LF for text so Windows and Linux checkouts ship identical ZIPs."""
    if path.suffix.lower() in TEXT_SUFFIXES or path.name in {'LICENSE', 'NOTICE'}:
        return path.read_text(encoding='utf-8').encode('utf-8')
    return path.read_bytes()


def validate_locale_text(messages, source):
    for key, entry in messages.items():
        message = entry['message']
        # A lossy shell conversion can produce valid UTF-8 containing literal
        # question marks inside words. Keep normal questions and URL queries.
        prose = re.sub(r'https?://\S+', '', message)
        if (re.search(r'[^\W\d_]\?+[^\W\d_]', prose) or
                re.search(r'\ufffd|\u00c3[\u0080-\u00bf]|\u00c2[\u0080-\u00bf]|\u00e2\u20ac', message)):
            raise ValueError(f'Possible text encoding corruption in {source}: {key}')


def build(browser, tag=None, output_dir=None):
    manifest_file = "manifest.json" if browser == "chrome" else "manifest.firefox.json"
    manifest = json.loads((ROOT / manifest_file).read_text(encoding="utf-8"))
    version = manifest["version"]
    if tag is not None and tag != f"v{version}":
        raise ValueError(f"Tag {tag!r} does not match {manifest_file} version {version}")

    # Only shipped assets belong here. Tests, tooling, Git files, and past ZIPs
    # cannot enter a release just because someone added a file to the repository.
    files = ["LICENSE", "NOTICE", "PRIVACY.md", "THIRD_PARTY_NOTICES.md",
             "images/services/ONLYOFFICE-LICENSE.txt", "images/services/CRYPTPAD-LICENSE.txt"]
    for pattern in (
        "_locales/*/messages.json",
        "images/icon*.png",
        "images/services/*.svg",
        "images/services/*.png",
        "images/services/*.ico",
        "images/flags/*.svg",
        "pages/*.html",
        "styles/*.css",
        "scripts/*.js",
        "scripts/content/*.js",
        "libraries/coloris@0.26.0/*.js",
        "libraries/coloris@0.26.0/*.css",
        "libraries/coloris@0.26.0/LICENSE",
    ):
        # JSDoc type declarations are used by editors, not by the extension.
        files.extend(path.relative_to(ROOT).as_posix() for path in ROOT.glob(pattern)
                     if path.relative_to(ROOT).as_posix() != 'scripts/content/types.js')

    payload = {"manifest.json": runtime_bytes(ROOT / manifest_file)}
    for name in sorted(set(files)):
        source = ROOT / name
        if source.is_symlink():
            raise ValueError(f"Refusing to package a symbolic link: {name}")
        data = runtime_bytes(source)
        if name.startswith('_locales/') and name.endswith('/messages.json'):
            validate_locale_text(json.loads(data.decode('utf-8')), name)
        payload[name] = data

    references = list(manifest["icons"].values())
    action_icons = manifest.get("action", {}).get("default_icon", {})
    references.extend(action_icons.values() if isinstance(action_icons, dict) else [action_icons])
    if manifest.get("action", {}).get("default_popup"):
        references.append(manifest["action"]["default_popup"])
    for registration in manifest.get("web_accessible_resources", []):
        references.extend(registration["resources"])
    for content_script in manifest["content_scripts"]:
        references.extend(content_script.get("js", []))
        references.extend(content_script.get("css", []))
    background = manifest["background"]
    references.extend(background.get("scripts", []))
    if "service_worker" in background:
        references.append(background["service_worker"])
    for name in references:
        if name not in payload:
            raise ValueError(f"Manifest references an unpackaged file: {name}")

    slug = re.sub(r"[^a-z0-9]+", "-", manifest["name"].lower()).strip("-")
    destination = Path(output_dir or ROOT / "dist") / f"{slug}-{version}-{browser}.zip"
    destination.parent.mkdir(exist_ok=True)
    with ZipFile(destination, "w", compression=ZIP_DEFLATED) as archive:
        for name, data in sorted(payload.items()):
            # Fixed metadata makes repeated builds byte-for-byte reproducible.
            info = ZipInfo(name, date_time=(2026, 1, 1, 0, 0, 0))
            info.create_system = 3
            info.external_attr = 0o100644 << 16
            archive.writestr(info, data, compress_type=ZIP_DEFLATED)
    print(f"Built {destination.name}: {len(payload)} files")
    return destination


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--browser", choices=("chrome", "firefox", "all"), default="chrome")
    parser.add_argument("--tag", help="Require a release tag matching the manifest version")
    args = parser.parse_args()
    browsers = ("chrome", "firefox") if args.browser == "all" else (args.browser,)
    for browser in browsers:
        build(browser, args.tag)
