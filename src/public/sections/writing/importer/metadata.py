"""Read the shared content publication contract."""
from datetime import date
from pathlib import PurePosixPath
import re
import tomllib

SLUG = re.compile(r"[a-z0-9]+(?:-[a-z0-9]+)*")


def visible_markdown(path):
    parts = PurePosixPath(path).parts
    return len(parts) > 1 and path.endswith(".md") and not any(p.startswith(".") for p in parts)


def read_config(source):
    config = tomllib.loads(source)
    if type(config.get("version")) is not int or config["version"] != 1:
        raise ValueError("Unsupported publishing.toml version")
    categories = config.get("categories")
    articles = config.get("articles", {})
    if not isinstance(categories, dict) or not isinstance(articles, dict):
        raise ValueError("Expected categories and articles tables")
    slugs = set()
    for name, slug in categories.items():
        if not name or name.startswith(".") or "/" in name or "\\" in name:
            raise ValueError(f"Invalid category directory: {name}")
        if not isinstance(slug, str) or not SLUG.fullmatch(slug) or slug in slugs:
            raise ValueError(f"Invalid or duplicate category slug: {slug}")
        slugs.add(slug)
    return config


def load_metadata(source, entries):
    config = read_config(source) if isinstance(source, str) else source
    categories = config["categories"]
    articles = config.get("articles", {})
    paths = set(entries)
    missing = paths - articles.keys()
    extra = articles.keys() - paths
    if missing or extra:
        raise ValueError(f"Content metadata mismatch: missing={sorted(missing)}, extra={sorted(extra)}")
    # A published category must have published Markdown, not just a TOML entry.
    actual_categories = {PurePosixPath(path).parts[0] for path in paths if visible_markdown(path)}
    missing_categories = actual_categories - categories.keys()
    extra_categories = categories.keys() - actual_categories
    if missing_categories or extra_categories:
        raise ValueError(f"Content category mismatch: missing={sorted(missing_categories)}, extra={sorted(extra_categories)}")
    records, routes = [], set()
    for path, body in entries.items():
        p = PurePosixPath(path)
        if not visible_markdown(path) or p.parts[0] not in categories:
            raise ValueError(f"Unknown category: {path}")
        meta = articles[path]
        if not isinstance(meta, dict):
            raise ValueError(f"Invalid article metadata: {path}")
        slug, day = meta.get("slug"), meta.get("date")
        if not isinstance(slug, str) or not SLUG.fullmatch(slug) or type(day) is not date:
            raise ValueError(f"Invalid slug or date: {path}")
        section = categories[p.parts[0]]
        route = (section, slug)
        if route in routes:
            raise ValueError(f"Duplicate article route: {path}")
        routes.add(route)
        records.append((path, {"title": p.stem, "date": day.isoformat()}, body, section, slug))
    return [{"name": name, "slug": slug} for name, slug in categories.items()], records
