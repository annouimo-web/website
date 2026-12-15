"""Import the published Writing snapshot into the Astro build."""
import argparse
from datetime import datetime
from pathlib import Path
import shutil
import json
import os
import subprocess
import tempfile
from types import SimpleNamespace

from links import process_body
from metadata import visible_markdown, load_metadata
from import_notes import sync_notes

ROOT = Path(__file__).resolve().parents[5]
MODULE = Path(__file__).resolve().parent
WRITING_URL = "https://github.com/annouimo-web/writing.git"
# Writing is data, never executable code. Keep the reviewed validator local.
def load_articles(source):
    entries = {}
    for path in sorted(source.rglob("*.md")):
        relative = path.relative_to(source).as_posix()
        if not visible_markdown(relative):
            continue
        if path.is_symlink() or not path.resolve().is_relative_to(source):
            raise ValueError(f"{relative}: unsupported symbolic link")
        entries[relative] = path.read_text(encoding="utf-8-sig")
    config = source / "publishing.toml"
    if config.is_symlink():
        raise ValueError("publishing.toml must be a regular file")
    categories, records = load_metadata(config.read_text(encoding="utf-8"), entries)
    return categories, [dict(src=source / path, meta=meta, body=body, section=section, slug=slug)
                        for path, meta, body, section, slug in records]


def import_articles(source, prefix):
    categories, articles = load_articles(source)
    index = {a["src"]: (a["section"], a["slug"]) for a in articles}
    names = {}
    for path in index:
        names.setdefault(path.stem, []).append(path)
    config = SimpleNamespace(obsidian_dir=source, image_url_prefix=f"{prefix}/writing-assets/", article_url_prefix=f"{prefix}/writing", md_ext=".md")
    images = {}
    outputs = {}
    for article in articles:
        body, used, warnings = process_body(article["body"], article, index, names, config)
        if warnings:
            raise ValueError(f"{article['src'].relative_to(source)}: {'; '.join(warnings)}")
        for image in used:
            if image.suffix.lower() not in {".png", ".jpg", ".jpeg", ".webp", ".gif", ".svg", ".avif"}:
                raise ValueError(f"Unsupported image type: {image.name}")
            if not image.is_relative_to(article["src"].parent) or not image.is_relative_to(source):
                raise ValueError(f"Image outside article directory: {image.name}")
            if images.setdefault(image.name, image) != image:
                raise ValueError(f"Duplicate image filename: {image.name}")
        meta = article["meta"]
        fields = {**meta, "category": article["section"], "slug": article["slug"], "source": "writing"}
        # JSON string literals are valid YAML scalars for Astro’s generated Markdown.
        front = "".join(f"{key}: {json.dumps(value, ensure_ascii=False)}\n" for key, value in fields.items())
        filename = Path(article["section"]) / f"{article['slug']}.md"
        outputs[filename] = f"---\n{front}---\n{body}"
    content = MODULE.parent / "generated"
    assets = ROOT / "src/public/assets/writing-assets"
    for directory in (content, assets):
        shutil.rmtree(directory, ignore_errors=True)
        directory.mkdir(parents=True)
    (content / "categories.json").write_text(json.dumps(categories, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    for filename, text in outputs.items():
        destination = content / filename
        destination.parent.mkdir(exist_ok=True)
        destination.write_text(text, encoding="utf-8")
    for name, image in images.items():
        shutil.copyfile(image, assets / name)
    return len(articles), len(images)


def git_sha(directory):
    return subprocess.check_output(["git", "-C", str(directory), "rev-parse", "HEAD"], text=True).strip()


def main():
    parser = argparse.ArgumentParser(description="Import writing/main for each build")
    parser.add_argument("--source", type=Path, default=os.environ.get("WEBSITE_WRITING_SOURCE"), help="Optional clean local Git checkout (or WEBSITE_WRITING_SOURCE); default fetches writing/main")
    args = parser.parse_args()
    prefix = "/website/public" if os.environ.get("WEBSITE_PAGES_PREVIEW") == "1" else ""
    with tempfile.TemporaryDirectory(prefix="annouimo-writing-") as temp:
        if args.source:
            source = args.source.resolve(strict=True)
            if subprocess.check_output(["git", "-C", str(source), "status", "--porcelain"], text=True).strip():
                raise ValueError("Local writing checkout must be clean")
        else:
            source = Path(temp) / "writing"
            subprocess.run(["git", "clone", "--quiet", "--depth", "1", "--single-branch", "--branch", "main", WRITING_URL, str(source)], check=True)
        writing_sha = git_sha(source)
        article_count, image_count = import_articles(source, prefix)
    content = MODULE.parent / "generated"
    notes_assets = ROOT / "src/public/assets/notes-assets"
    shutil.rmtree(notes_assets, ignore_errors=True)
    notes_sha, note_count, fixture = sync_notes(prefix, content, notes_assets, os.environ.get("WEBSITE_PAGES_PREVIEW") == "1")
    if note_count:
        path = content / "categories.json"
        categories = json.loads(path.read_text(encoding="utf-8"))
        if any(category["slug"] == "notes" for category in categories):
            raise ValueError("Writing category slug notes is reserved for Notes")
        categories.append({"name": "笔记", "slug": "notes"})
        path.write_text(json.dumps(categories, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    build_info = {
        "website": git_sha(ROOT),
        "writing": writing_sha,
        "articles": article_count + note_count,
        "notes": notes_sha,
        "noteCount": note_count,
        "notesFixture": fixture,
        "images": image_count,
        "builtAt": datetime.now().astimezone().isoformat(),
    }
    (ROOT / "src/public/assets" / "build-info.json").write_text(json.dumps(build_info, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"Imported {article_count} articles and {image_count} images from writing {writing_sha}; {note_count} notes from {notes_sha}" + (" (preview fixture)" if fixture else ""))


if __name__ == "__main__":
    main()
