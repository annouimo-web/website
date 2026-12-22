"""从仓库根目录运行。分别检查预览与生产构建，保留公开站和管理端的隔离约束。"""
import argparse
import json
import os
import re
import subprocess
import xml.etree.ElementTree as ET
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import urlsplit, unquote


def check_catalog(root):
    catalog = json.loads(Path("src/public/sections/catalog.json").read_text())
    assert set(catalog) == {"software", "research"}
    for section, projects in catalog.items():
        assert isinstance(projects, list), section
        names, repos = set(), set()
        for project in projects:
            fields = {"name", "description", "repository"}
            assert fields <= project.keys() <= fields | {"release", "path", "download"}, project
            assert all(isinstance(project[k], str) and project[k].strip() for k in fields), project
            if "release" in project:
                assert section == "software" and project["release"] == "all", project
            if "path" in project:
                assert section == "research" and re.fullmatch(r"research/[a-z0-9-]+/", project["path"]), project
                assert (root / project["path"] / "index.html").is_file(), project
            if "download" in project:
                assert section == "research" and "path" in project, project
                assert re.fullmatch(re.escape(project["path"]) + r"[a-z0-9-]+\.html", project["download"]), project
                assert (root / project["download"]).is_file(), project
            repo = project["repository"].lower()
            assert re.fullmatch(r"[a-z0-9-]+/[a-z0-9_.-]+", repo) and repo.split("/")[1] not in (".", ".."), repo
            assert project["name"] not in names and repo not in repos, project
            names.add(project["name"])
            repos.add(repo)
        html = (root / section / "index.html").read_text()
        for project in projects:
            url = "https://github.com/" + project["repository"]
            count = 2 if section == "research" and not project.get("path") else 1
            if project.get("path"):
                prefix = "/website/public/" if root == Path("dist/preview/public") else "/"
                assert html.count(f'href="{prefix}{project["path"]}"') == 1, project
            if project.get("download"):
                assert html.count(f'href="{prefix}{project["download"]}"') == 1, project
            assert html.count(f'href="{url}"') == count, (root, url)
            if section == "software":
                release = "releases" if project.get("release") == "all" else "releases/latest"
                assert html.count(f'href="{url}/{release}"') == 2, (root, url)


def verify_content_assets(root, prefix, items):
    class Assets(HTMLParser):
        def __init__(self):
            super().__init__()
            self.urls = []
        def handle_starttag(self, tag, attrs):
            value = dict(attrs).get("src", "")
            if tag in ("img", "script", "source", "video", "audio") and value.startswith(prefix + "/content-assets/"):
                self.urls.append(value)
    for item in items:
        route = urlsplit(item.findtext("link")).path.removeprefix(prefix).strip("/")
        parser = Assets()
        html = (root / route / "index.html").read_text()
        assert 'class="ann-embed"' not in html, route
        parser.feed(html)
        for url in parser.urls:
            asset = root / unquote(urlsplit(url).path.removeprefix(prefix).lstrip("/"))
            assert asset.is_file(), url
            if asset.suffix == ".svg":
                ET.parse(asset)
    for asset in (root / "content-assets").rglob("*.svg"):
        ET.parse(asset)
    for key in os.environ.get("WEBSITE_CONTENT_SOURCES", "writing,notes").split(","):
        info = json.loads((root / "build-info.json").read_text())
        assert re.fullmatch(r"[a-f0-9]{40}", info[key]), key


def preview():
    revision = os.getenv("GITHUB_SHA") or subprocess.check_output(["git", "rev-parse", "HEAD"], text=True).strip()
    branch = os.getenv("GITHUB_REF_NAME") or subprocess.check_output(["git", "branch", "--show-current"], text=True).strip() or "detached HEAD"
    check_catalog(Path("dist/preview/public"))
    dist = Path("dist/preview")
    for route in ("", "public", "admin", "design", "public/software", "public/research", "public/writing"):
        assert (dist / route / "index.html").is_file(), route
    entry = (dist / "index.html").read_text()
    for route in ("public", "admin", "design", "design/gallery-progress"):
        assert f'href="/website/{route}/"' in entry, route
    assert 'aria-label="应用预览"' in entry and 'aria-label="设计预览"' in entry
    assert 'data-preview-return' not in entry
    for route in ('public','admin','public/gallery','public/software','public/research','admin/gallery/library','admin/gallery/collections/item','design','design/gallery-progress'):
        html=(dist / route / 'index.html').read_text()
        assert 'data-preview-return' in html and 'href="/website/"' in html, route
    assert f'https://github.com/annouimo-web/website/commit/{revision}' in entry
    for route in ("design", "design/gallery-progress"):
        html = (dist / route / "index.html").read_text()
        assert 'aria-label="栏目导航"' in html, route
        for link in ("design", "design/gallery-progress"):
            assert f'href="/website/{link}/"' in html, (route, link)
    assert not (dist / "public/design/index.html").exists()
    for route in ("", "public", "admin", "public/software", "public/research"):
        html = (dist / route / "index.html").read_text()
        class Icons(HTMLParser):
            hrefs = []
            def handle_starttag(self, tag, attrs):
                a = dict(attrs)
                if tag == "link" and a.get("rel") == "icon": self.hrefs.append(a.get("href"))
        parser = Icons()
        parser.hrefs = []
        parser.feed(html)
        assert len(parser.hrefs) == 1, route
        icon = parser.hrefs[0]
        assert icon.startswith("/website/"), icon
        assert (dist / icon.removeprefix("/website/")).is_file(), icon
    assert not (dist / "writing/index.html").exists()
    info = json.loads((dist / "build-info.json").read_text())
    archive = (dist / "public/writing/index.html").read_text()
    assert 'aria-label="RSS 订阅"' in archive and "page-footer" not in archive
    items = ET.parse(dist / "public/writing/index.xml").findall("./channel/item")
    assert len(items) == info["articles"]
    categories = json.loads(Path("src/public/sections/writing/generated/categories.json").read_text())
    writing_routes = ["public/writing/" + category["slug"] for category in categories]
    for item in items:
        path = urlsplit(item.findtext("link")).path
        assert path.startswith("/website/public/writing/")
        assert (dist / path.removeprefix("/website/") / "index.html").is_file(), path
    verify_content_assets(dist / "public", "/website/public", items)
    assert info["website"] == revision
    assert info["branch"] == branch
    assert (dist / "revision.txt").read_text().strip() == revision
    assert (dist / "admin/deployment/index.html").is_file()
    assert "data-preview=\"true\"" in (dist / "admin/deployment/index.html").read_text()
    assert not (dist / "public/deployment/index.html").exists()
    assert not (dist / "admin/writing/index.html").exists()
    assert not (dist / "public/admin/index.html").exists()
    collection = (dist / "admin/gallery/collections/item/index.html").read_text()
    assert "data-collection-content" in collection and "data-collection-form" in collection
    assert not (dist / "public/gallery/collections/item/index.html").exists()
    detail = (dist / "admin/gallery/work/index.html").read_text()
    assert "data-work-detail" in detail
    assert not (dist / "public/gallery/work/index.html").exists()
    home = (dist / "admin/gallery/index.html").read_text()
    assert "data-progress-template" in home and "data-home-works" in home
    assert "gallery-scenario" not in home
    assert "/website/admin/gallery/collections/" in home
    assert "/website/public/gallery/" in home
    directory = (dist / "admin/gallery/collections/index.html").read_text()
    assert "data-collection-active" in directory
    assert "/website/admin/gallery/collections/" in collection
    boundary = (dist / "design/gallery-progress/index.html").read_text()
    assert "gallery-scenario" in boundary and "progress-control" in boundary
    assert not (dist / "public/gallery/collections/index.html").exists()
    library = (dist / "admin/gallery/library/index.html").read_text()
    assert "data-library" in library and "data-search" in library
    assert re.search(r'<ann-select[^>]*id="library-type"', library)
    assert re.search(r'<ann-select[^>]*id="library-experience"', library)
    assert "<select" not in library
    for page in (home, library, detail, collection, directory):
        assert len(re.findall(r"<main\b", page)) == 1, "one shared main layout"
        assert "topbar-inner" in page and "管理端" in page
        assert "topbar-breadcrumb" in page and 'aria-label="栏目导航"' in page
    maintenance = (dist / "admin/gallery/maintenance/index.html").read_text()
    assert "data-maintenance" in maintenance and "data-review" in maintenance
    assert "/website/admin/gallery/maintenance/" in home
    assert not (dist / "public/gallery/maintenance/index.html").exists()
    assert "/website/admin/gallery/library/" in home
    assert not (dist / "public/gallery/library/index.html").exists()
    public_gallery = (dist / "public/gallery/index.html").read_text()
    assert "data-public-gallery" in public_gallery and "work-index" in public_gallery
    assert 'aria-label="栏目导航"' in public_gallery
    assert "data-nav-value" in public_gallery and "gallery-filters" not in public_gallery
    assert "gallery-root-crumb" in public_gallery
    for route in ("public/writing", *writing_routes, "design"):
        html = (dist / route / "index.html").read_text()
        assert 'aria-label="栏目导航"' in html, route
        assert len(re.findall(r"<main\b", html)) == 1, route
    for item in items:
        path = urlsplit(item.findtext("link")).path
        html = (dist / path.removeprefix("/website/") / "index.html").read_text()
        assert 'aria-label="栏目导航"' in html
    for route in ("public", "admin"):
        html = (dist / route / "index.html").read_text()
        assert all(name in html for name in ("home-identity", "home-sections", "home-entry-description")), route
        assert "topbar-inner" not in html, route
    assert "/website/admin/gallery/" in (dist / "admin/index.html").read_text()
    for route in ("admin/gallery", "admin/gallery/library", "admin/gallery/collections", "public/gallery", "public/writing", *writing_routes, "public/software", "public/research", "design", "design/gallery-progress"):
        html = (dist / route / "index.html").read_text()
        assert "page-heading" in html and "navigation-title" not in html, route
    assert re.search(r'<div\b[^>]* data-groups(?:=""|\s)*[^>]*>\s*</div>', public_gallery)
    assert "data-work-detail" not in public_gallery and "data-experiences" not in public_gallery
    assert "data-group-template" in public_gallery and "data-work-template" in public_gallery
    assert "demo-stress-" not in public_gallery
    assert "/website/public/gallery/" in (dist / "public/index.html").read_text()
    print(f"Verified preview entry, {len(items)} published routes, RSS, build info and compiled collection")


def production():
    assert not Path("dist/public/design").exists()
    info = json.loads(Path("dist/public/build-info.json").read_text())
    items = ET.parse(Path("dist/public/writing/index.xml")).findall("./channel/item")
    assert len(items) == info["articles"]
    verify_content_assets(Path("dist/public"), "", items)
    check_catalog(Path("dist/public"))
    html = Path("dist/admin/index.html").read_text()
    assert 'href="/deployment/"' in html
    for target in ('public','admin'):
        for path in Path('dist',target).rglob('*.html'):
            assert 'data-preview-return' not in path.read_text(), path
    assert 'data-preview="false"' in Path("dist/admin/deployment/index.html").read_text()
    assert 'href="/gallery/"' in html, "production admin must link to Gallery"
    assert "管理应用尚未接入正式服务" not in html


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("target", choices=["preview", "production"])
    args = parser.parse_args()
    preview() if args.target == "preview" else production()
