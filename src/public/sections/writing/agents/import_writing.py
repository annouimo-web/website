"""Import explicitly published Markdown articles into the Astro build."""
import argparse
from datetime import datetime
from pathlib import Path
import shutil
import json
import os
import subprocess
import tempfile
from types import SimpleNamespace

import yaml

from obsidian_links import process_body
from metadata import visible_markdown, validate_articles

ROOT = Path(__file__).resolve().parents[5]
MODULE = Path(__file__).resolve().parent
WRITING_URL = "https://github.com/annouimo-web/writing.git"
# Writing is data, never executable code. Keep the reviewed validator local.
def load_articles(source):
    entries, errors = [], []
    for path in sorted(source.rglob("*.md")):
        relative = path.relative_to(source).as_posix()
        if not visible_markdown(relative):
            continue
        if path.is_symlink() or not path.resolve().is_relative_to(source):
            errors.append(f"{relative}: unsupported symbolic link")
            continue
        try:
            entries.append((relative, path.read_text(encoding="utf-8-sig")))
        except (OSError, UnicodeError) as exc:
            errors.append(f"{relative}: {exc}")
    records, problems = validate_articles(entries)
    errors.extend(problems)
    if errors:
        raise ValueError("Writing 元数据检查失败（" + str(len(errors)) + " 项）：\n" + "\n".join(errors))
    if not records:
        raise ValueError("No publishable articles")
    return [dict(src=source / path, meta=meta, body=body.lstrip("\n"), section=section, slug=slug)
            for path, meta, body, section, slug in records]


def import_articles(source, prefix):
    articles = load_articles(source)
    index = {a["src"]: (a["section"], a["slug"]) for a in articles}
    names = {}
    for path in index:
        if path.stem in names:
            raise ValueError(f"Ambiguous article filename: {path.stem}")
        names[path.stem] = path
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
        keep = ("title", "date")
        front = yaml.safe_dump({**{k: meta[k] for k in keep if k in meta}, "category": article["section"], "slug": article["slug"]}, allow_unicode=True)
        filename = Path(article["section"]) / f"{article['slug']}.md"
        outputs[filename] = f"---\n{front}---\n{body}"
    content = MODULE / "generated"
    assets = ROOT / "src/public/assets/writing-assets"
    for directory in (content, assets):
        shutil.rmtree(directory, ignore_errors=True)
        directory.mkdir(parents=True)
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
    parser = argparse.ArgumentParser(description="Import explicitly published writing for each build")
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
    build_info = {
        "website": git_sha(ROOT),
        "writing": writing_sha,
        "articles": article_count,
        "images": image_count,
        "builtAt": datetime.now().astimezone().isoformat(),
    }
    (ROOT / "src/public/assets" / "build-info.json").write_text(json.dumps(build_info, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"Imported {article_count} articles and {image_count} images from writing {writing_sha}")


if __name__ == "__main__":
    main()
