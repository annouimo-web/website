"""Import identically structured content sources into the shared Writing archive."""
import argparse
from datetime import datetime
from pathlib import Path
from types import SimpleNamespace
from urllib.parse import quote
import json
import os
import re
import shutil
import subprocess
import tempfile

from links import process_body
from metadata import SLUG, visible_markdown, read_config, load_metadata

ROOT = Path(__file__).resolve().parents[5]
MODULE = Path(__file__).resolve().parent
IMAGE_TYPES = {".png", ".jpg", ".jpeg", ".webp", ".gif", ".svg", ".avif"}
HTML_TYPES = {".html", ".htm"}


def load_articles(source):
    config_path = source / "publishing.toml"
    if config_path.is_symlink():
        raise ValueError("publishing.toml must be a regular file")
    config = read_config(config_path.read_text(encoding="utf-8"))
    entries = {}
    # Only declared category directories contain published Markdown. Other material
    # (research records, documentation, experiments) belongs to the repository, not the site.
    for name in config["categories"]:
        category = source / name
        if category.is_symlink():
            raise ValueError(f"{name}: unsupported symbolic link")
        for path in sorted(category.rglob("*.md")):
            relative = path.relative_to(source).as_posix()
            if not visible_markdown(relative):
                continue
            if path.is_symlink() or not path.resolve().is_relative_to(source):
                raise ValueError(f"{relative}: unsupported symbolic link")
            entries[relative] = path.read_text(encoding="utf-8-sig")
    categories, records = load_metadata(config, entries)
    return categories, [dict(src=source / path, meta=meta, body=body, section=section, slug=slug)
                        for path, meta, body, section, slug in records]


def merge_categories(merged, categories):
    for category in categories:
        for existing in merged:
            if existing == category:
                break
            if existing["name"] == category["name"] or existing["slug"] == category["slug"]:
                raise ValueError(f"Conflicting category: {existing} vs {category}")
        else:
            merged.append(category)


def copy_asset(src, dst, theme_url):
    dst.parent.mkdir(parents=True, exist_ok=True)
    if src.suffix.lower() in HTML_TYPES:
        html = src.read_text(encoding="utf-8")
        head = re.search(r"<head\b[^>]*>", html, re.I)
        if not head:
            raise ValueError(f"Embedded HTML needs a head: {src}")
        shared = "".join(f'\n<link rel="stylesheet" href="{theme_url}/{name}.css">' for name in ("theme", "controls", "embed")) + "\n"
        dst.write_text(html[:head.end()] + shared + html[head.end():], encoding="utf-8")
    else:
        shutil.copyfile(src, dst)


def article_assets(used, folder, source):
    result = set()
    for path in used:
        if not path.is_relative_to(folder) or not path.is_relative_to(source):
            raise ValueError(f"Asset outside article directory: {path.name}")
        suffix = path.suffix.lower()
        if suffix not in IMAGE_TYPES | HTML_TYPES:
            raise ValueError(f"Unsupported embedded asset: {path.name}")
        if suffix in HTML_TYPES:
            relative = path.relative_to(folder)
            # A nested HTML resource owns its first-level resource directory, preserving
            # relative JS, CSS and data references. A sibling HTML can be self-contained.
            if len(relative.parts) > 1:
                bundle = folder / relative.parts[0]
                for item in bundle.rglob("*"):
                    if item.is_symlink():
                        raise ValueError(f"Unsupported symlink: {item}")
                    if item.is_file():
                        result.add(item)
            else:
                result.add(path)
        else:
            result.add(path)
    return result


def import_sources(sources, prefix, content, assets):
    categories, outputs, resources = [], {}, {}
    counts = {}
    for name, source in sources.items():
        if not SLUG.fullmatch(name) or name == "shared":
            raise ValueError(f"Invalid source name: {name}")
        source = source.resolve()
        source_categories, articles = load_articles(source)
        merge_categories(categories, source_categories)
        index = {a["src"]: (a["section"], a["slug"]) for a in articles}
        names = {}
        for path in index:
            names.setdefault(path.stem, []).append(path)
        for article in articles:
            route = Path(article["section"]) / article["slug"]
            filename = route.with_suffix(".md")
            if filename in outputs:
                raise ValueError(f"Duplicate article route: {route}")
            asset_root = Path(name) / route
            folder = article["src"].parent
            config = SimpleNamespace(
                obsidian_dir=source,
                image_url_prefix=f"{prefix}/content-assets/{asset_root.as_posix()}/",
                article_url_prefix=f"{prefix}/writing", md_ext=".md",
            )
            body, used, warnings = process_body(article["body"], article, index, names, config)
            if warnings:
                raise ValueError(f"{name}/{article['src'].relative_to(source)}: {'; '.join(warnings)}")
            for item in article_assets(used, folder, source):
                resources[asset_root / item.relative_to(folder)] = item
            fields = {**article["meta"], "category": article["section"], "slug": article["slug"], "source": name}
            front = "".join(f"{key}: {json.dumps(value, ensure_ascii=False)}\n" for key, value in fields.items())
            outputs[filename] = f"---\n{front}---\n{body}"
        counts[name] = len(articles)
    for directory in (content, assets):
        shutil.rmtree(directory, ignore_errors=True)
        directory.mkdir(parents=True)
    (content / "categories.json").write_text(json.dumps(categories, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    for filename, text in outputs.items():
        destination = content / filename
        destination.parent.mkdir(parents=True, exist_ok=True)
        destination.write_text(text, encoding="utf-8")
    theme_url = prefix + "/content-assets/_shared"
    for relative, src in resources.items():
        copy_asset(src, assets / relative, theme_url)
    if any(src.suffix.lower() in HTML_TYPES for src in resources.values()):
        shared = assets / "_shared"
        shared.mkdir(parents=True, exist_ok=True)
        design = ROOT / "src/shared/design"
        for src, name in ((design / "theme.css", "theme.css"), (design / "controls/controls.css", "controls.css"),
                          (design / "content/agents/embed.css", "embed.css")):
            shutil.copyfile(src, shared / name)
    return counts, sum(src.suffix.lower() in IMAGE_TYPES for src in resources.values())


def git_sha(directory):
    return subprocess.check_output(["git", "-C", str(directory), "rev-parse", "HEAD"], text=True).strip()


def clean_checkout(directory):
    if subprocess.check_output(["git", "-C", str(directory), "status", "--porcelain"], text=True).strip():
        raise ValueError(f"Local content checkout must be clean: {directory}")


def main():
    parser = argparse.ArgumentParser(description="Import configured content repositories")
    parser.add_argument("--fixture", action="append", default=[], metavar="NAME=PATH",
                        help="Explicit development-only content source")
    args = parser.parse_args()
    preview = os.environ.get("WEBSITE_PAGES_PREVIEW") == "1"
    if args.fixture and not preview:
        parser.error("Fixtures are only permitted in preview builds")
    prefix = "/website/public" if preview else ""
    names = os.environ.get("WEBSITE_CONTENT_SOURCES", "writing").split(",")
    if len(names) != len(set(names)) or not all(SLUG.fullmatch(name) for name in names):
        parser.error("Invalid or duplicate content source names")
    with tempfile.TemporaryDirectory(prefix="annouimo-content-") as temp:
        sources, versions = {}, {}
        for name in names:
            local = os.environ.get(f"WEBSITE_{name.upper().replace('-', '_')}_SOURCE")
            if local:
                source = Path(local).resolve(strict=True)
                clean_checkout(source)
            else:
                source = Path(temp) / name
                url = f"https://github.com/annouimo-web/{name}.git"
                subprocess.run(["git", "clone", "--quiet", "--depth", "1", "--single-branch", "--branch", "main", url, str(source)], check=True)
            sources[name] = source
            versions[name] = git_sha(source)
        fixtures = []
        for spec in args.fixture:
            name, separator, path = spec.partition("=")
            if not separator or name in sources or not SLUG.fullmatch(name):
                parser.error(f"Invalid or duplicate fixture: {spec}")
            sources[name] = Path(path).resolve(strict=True)
            fixtures.append(name)
        counts, images = import_sources(sources, prefix, MODULE.parent / "generated",
                                        ROOT / "src/public/assets/content-assets")
    build_info = {
        "website": git_sha(ROOT),
        **versions,
        "fixtures": fixtures,
        "articles": sum(counts.values()),
        "images": images,
        "builtAt": datetime.now().astimezone().isoformat(),
    }
    (ROOT / "src/public/assets/build-info.json").write_text(json.dumps(build_info, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"Imported {counts}; sources {versions}; fixtures {fixtures}")


if __name__ == "__main__":
    main()
