import os
import re
from urllib.parse import quote, unquote, urlsplit
from pathlib import Path


def find_image(name: str, current_file: Path, config):
    name = unquote(urlsplit(name).path)
    p = (current_file.parent / name).resolve()
    if p.is_file():
        return p
    target = Path(name).name
    for root, _, files in os.walk(config.obsidian_dir):
        if target in files:
            return (Path(root) / target).resolve()
    return None


def process_body(body: str, info: dict, slug_index: dict, name_index: dict, config):
    warnings = []
    images = []
    src_file = info["src"]
    prefix = config.image_url_prefix
    md_ext = config.md_ext

    def asset_url(asset, original):
        if not asset.is_relative_to(src_file.parent):
            warnings.append(f"资源不在文章目录内: {original}")
            return original
        url = urlsplit(original)
        return prefix + quote(asset.relative_to(src_file.parent).as_posix()) + ('?' + url.query if url.query else '') + ('#' + url.fragment if url.fragment else '')

    def repl_md_img(m):
        alt, path = m.group(1), m.group(2)
        if path.startswith(("http://", "https://", "/")):
            return m.group(0)
        img = find_image(path, src_file, config)
        if not img:
            warnings.append(f"图片未找到: {path}")
            return m.group(0)
        images.append(img)
        return f"![{alt}]({asset_url(img, path)})"

    def repl_wiki_img(m):
        path = m.group(1).split("|")[0].strip()
        if path.startswith(("http://", "https://", "/")):
            return m.group(0)
        img = find_image(path, src_file, config)
        if not img:
            warnings.append(f"图片未找到: {path}")
            return m.group(0)
        images.append(img)
        return f"![]({asset_url(img, path)})"



    def make_ref(target_file: Path, text: str):
        if target_file not in slug_index:
            warnings.append(f"链接目标不在同步范围: {target_file.name}")
            return None
        sec, slug = slug_index[target_file]
        return f'[{text}]({config.article_url_prefix}/{sec}/{slug}/)'

    def repl_md_link(m):
        text, path = m.group(1), m.group(2)
        if path.startswith(("http://", "https://", "mailto:", "#", "/")):
            return m.group(0)
        if not path.endswith(md_ext):
            return m.group(0)
        target = (src_file.parent / unquote(path)).resolve()
        if target not in slug_index:
            target_name = Path(unquote(path)).name
            matches = [k for k in slug_index if k.name == target_name]
            if len(matches) == 1:
                target = matches[0]
            elif len(matches) > 1:
                warnings.append(f"链接目标不唯一: {path}")
                return m.group(0)
        ref = make_ref(target, text)
        return ref if ref else m.group(0)

    def repl_wiki_link(m):
        inner = m.group(1)
        parts = inner.split("|", 1)
        name = parts[0].split("#")[0].strip()
        text = parts[1].strip() if len(parts) > 1 else name
        if name.endswith(md_ext):
            name = name[: -len(md_ext)]
        matches = name_index.get(name, [])
        if len(matches) == 1:
            ref = make_ref(matches[0], text)
            return ref if ref else m.group(0)
        if len(matches) > 1:
            warnings.append(f"wikilink 目标不唯一: {name}")
            return m.group(0)
        warnings.append(f"wikilink 目标未找到: {name}")
        return m.group(0)

    def rewrite(text):
        text = re.sub(r"!\[([^\]]*)\]\(([^)]+)\)", repl_md_img, text)
        text = re.sub(r"!\[\[([^\]]+)\]\]", repl_wiki_img, text)
        text = re.sub(r"(?<!!)\[([^\]]+)\]\(([^)]+)\)", repl_md_link, text)
        return re.sub(r"(?<!!)\[\[([^\]]+)\]\]", repl_wiki_link, text)

    fence = None
    output = []
    for line in body.splitlines(keepends=True):
        marker = re.match(r"^ {0,3}(`{3,}|~{3,})(.*)$", line)
        if marker:
            token, rest = marker.groups()
            if fence is None:
                fence = token
            elif token[0] == fence[0] and len(token) >= len(fence) and not rest.strip():
                fence = None
            output.append(line)
        elif fence is not None:
            output.append(line)
        else:
            parts = re.split(r"(`+.*?`+)", line)
            output.append("".join(part if i % 2 else rewrite(part) for i, part in enumerate(parts)))
    return "".join(output), images, warnings
