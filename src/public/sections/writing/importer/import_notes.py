"""Import independently authored notes and their self-contained HTML resources."""
from datetime import date
from pathlib import Path
from tempfile import TemporaryDirectory
from urllib.parse import quote, unquote, urlsplit
import json
import os
import re
import shutil
import subprocess
import tomllib

from metadata import SLUG

URL = "https://github.com/annouimo-web/notes.git"
MODULE = Path(__file__).resolve().parent
ROOT = MODULE.parents[4]

# Only actual Markdown asset references are rewritten; fenced examples are left alone.
def rewrite_assets(body, folder, prefix):
    fence = None
    result = []
    pattern = re.compile(r"(!?\[[^\]\n]*\]\()(assets/[^\s)]+)(\))")
    for line in body.splitlines(keepends=True):
        marker = re.match(r"^ {0,3}(`{3,}|~{3,})(.*)$", line)
        if marker:
            token, rest = marker.groups()
            if fence is None:
                fence = token
            elif token[0] == fence[0] and len(token) >= len(fence) and not rest.strip():
                fence = None
            result.append(line)
            continue
        if fence is not None:
            result.append(line)
            continue
        def replace(match):
            url = urlsplit(match[2])
            asset = (folder / unquote(url.path)).resolve()
            if not asset.is_relative_to(folder / "assets") or not asset.is_file():
                raise ValueError(f"Missing notes asset: {match[2]}")
            target = prefix + "/" + quote(asset.relative_to(folder / "assets").as_posix())
            if url.query:
                target += "?" + url.query
            if url.fragment:
                target += "#" + url.fragment
            return match[1] + target + match[3]
        # Preserve inline code examples, including multi-backtick spans.
        parts = re.split(r"(`+.*?`+)", line)
        result.append("".join(part if i % 2 else pattern.sub(replace, part) for i, part in enumerate(parts)))
    return "".join(result)


def prepare_assets(folder, target, theme_url):
    assets = folder / "assets"
    if not assets.exists():
        return
    for src in sorted(assets.rglob("*")):
        if src.is_symlink():
            raise ValueError(f"Unsupported symlink: {src}")
        if not src.is_file():
            continue
        dst = target / src.relative_to(assets)
        dst.parent.mkdir(parents=True, exist_ok=True)
        if src.suffix.lower() in {".html", ".htm"}:
            html = src.read_text(encoding="utf-8")
            # Inject the shared theme before local styles, keeping local HTML independently runnable.
            head = re.search(r"<head\b[^>]*>", html, re.I)
            if not head:
                raise ValueError(f"Embedded HTML needs a head: {src}")
            shared = f'\n<link rel="stylesheet" href="{theme_url}/theme.css">\n<link rel="stylesheet" href="{theme_url}/controls.css">\n<link rel="stylesheet" href="{theme_url}/embed.css">\n'
            dst.write_text(html[:head.end()] + shared + html[head.end():], encoding="utf-8")
        else:
            shutil.copyfile(src, dst)


def import_notes(source, prefix, content, assets):
    config = tomllib.loads((source / "publishing.toml").read_text(encoding="utf-8"))
    if type(config.get("version")) is not int or config["version"] != 1 or not isinstance(config.get("notes"), dict):
        raise ValueError("Notes publishing.toml needs version = 1 and a [notes] table")
    records = config["notes"]
    theme_url = prefix + "/notes-assets/_shared"
    for slug, meta in records.items():
        if not SLUG.fullmatch(slug) or not isinstance(meta, dict):
            raise ValueError(f"Invalid note: {slug}")
        title, day = meta.get("title"), meta.get("date")
        if not isinstance(title, str) or not title.strip() or type(day) is not date:
            raise ValueError(f"Invalid note title/date: {slug}")
        folder = source / slug
        body = (folder / "index.md").read_text(encoding="utf-8")
        body = rewrite_assets(body, folder, prefix + "/notes-assets/" + slug)
        dest = content / "notes" / (slug + ".md")
        if dest.exists():
            raise ValueError(f"Duplicate article route: notes/{slug}")
        dest.parent.mkdir(parents=True, exist_ok=True)
        fields = dict(title=title, date=day.isoformat(), category="notes", slug=slug, source="notes")
        front = "".join(f"{key}: {json.dumps(value, ensure_ascii=False)}\n" for key, value in fields.items())
        dest.write_text(f"---\n{front}---\n{body}", encoding="utf-8")
        prepare_assets(folder, assets / slug, theme_url)
    if records:
        shared = assets / "_shared"
        shared.mkdir(parents=True, exist_ok=True)
        design = ROOT / "src/shared/design"
        shutil.copyfile(design / "theme.css", shared / "theme.css")
        shutil.copyfile(design / "controls/controls.css", shared / "controls.css")
        shutil.copyfile(design / "content/agents/embed.css", shared / "embed.css")
    return len(records)


def sync_notes(prefix, content, assets, preview):
    with TemporaryDirectory(prefix="annouimo-notes-") as temp:
        local = os.environ.get("WEBSITE_NOTES_SOURCE")
        if local:
            source = Path(local).resolve(strict=True)
        else:
            source = Path(temp) / "notes"
            subprocess.run(["git", "clone", "--quiet", "--depth", "1", "--single-branch", "--branch", "main", URL, str(source)], check=True)
        sha = subprocess.check_output(["git", "-C", str(source), "rev-parse", "HEAD"], text=True).strip()
        if local and subprocess.check_output(["git", "-C", str(source), "status", "--porcelain"], text=True).strip():
            raise ValueError("Local notes checkout must be clean")
        # The current notes/main is the old Astro project. Only preview may use the example
        # until the new content contract lands; never publish fixture content.
        fixture = False
        if not (source / "publishing.toml").is_file():
            if not (source / "src/content/notes").is_dir():
                raise ValueError("Missing notes publishing.toml")
            if not preview:
                return sha, 0, False
            source = MODULE / "fixtures/notes"
            fixture = True
        count = import_notes(source, prefix, content, assets)
        return sha, count, fixture
