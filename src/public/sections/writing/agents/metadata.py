"""Writing 发布契约；Website 使用经过审核的同版校验器，不执行内容仓库代码。"""
from datetime import date
from pathlib import PurePosixPath
import re

import yaml
from yaml.nodes import MappingNode, ScalarNode

SECTIONS = {"随笔": "blog", "研究": "research", "社会": "society", "个人经历": "about"}
FIELDS = {"publish", "date", "slug"}
SLUG = re.compile(r"[a-z0-9]+(?:-[a-z0-9]+){0,5}")
DATE = re.compile(r"\d{4}-\d{2}-\d{2}")
DELIMITER = re.compile(r"^---[ \t]*\r?$")


def visible_markdown(path):
    return path.endswith(".md") and not any(p.startswith(".") for p in PurePosixPath(path).parts)


def parse_article(path, text):
    """Return (metadata, body, errors); never infer publication intent."""
    lines = text.splitlines(keepends=True)
    if not lines or not DELIMITER.fullmatch(lines[0].rstrip("\n")):
        return {}, text, []
    end = next((i for i in range(1, len(lines))
                if DELIMITER.fullmatch(lines[i].rstrip("\n"))), None)
    if end is None:
        return {}, text, [f"{path}:1: Front Matter 缺少结束标记 ---"]
    body = "".join(lines[end+1:])
    errors, meta, seen = [], {}, set()

    def error(line, message):
        errors.append(f"{path}:{line}: {message}")

    try:
        root = yaml.compose("".join(lines[1:end]), Loader=yaml.SafeLoader)
    except yaml.YAMLError as exc:
        mark = getattr(exc, "problem_mark", None)
        error(mark.line + 2 if mark else 2, f"YAML 语法错误：{getattr(exc, 'problem', None) or str(exc)}")
        return {}, body, errors
    if root is None:
        error(2, "空 Front Matter，请删除或填写发布属性")
        return {}, body, errors
    if not isinstance(root, MappingNode) or root.tag != "tag:yaml.org,2002:map":
        error(2, "Front Matter 必须是 YAML 映射")
        return {}, body, errors
    for key, node in root.value:
        line = key.start_mark.line + 2
        if not isinstance(key, ScalarNode) or key.tag != "tag:yaml.org,2002:str" or key.value not in FIELDS:
            error(line, "未知属性，仅允许 publish、date、slug")
            continue
        field = key.value
        if field in seen:
            error(line, f"重复属性 {field}")
            continue
        seen.add(field)
        if not isinstance(node, ScalarNode):
            error(line, f"{field} 必须是单一值")
            continue
        value = node.value
        if field == "publish":
            if node.tag != "tag:yaml.org,2002:bool" or node.style is not None or value not in {"true", "false"}:
                error(line, "publish 必须是未加引号的 true 或 false")
            else:
                meta[field] = value == "true"
        elif field == "date":
            try:
                if node.tag not in {"tag:yaml.org,2002:timestamp", "tag:yaml.org,2002:str"} or not DATE.fullmatch(value):
                    raise ValueError()
                date.fromisoformat(value)
                meta[field] = value
            except ValueError:
                error(line, "date 必须是有效的 YYYY-MM-DD 日期")
        elif field == "slug":
            if node.tag != "tag:yaml.org,2002:str" or not SLUG.fullmatch(value):
                error(line, "slug 必须由小写英文、数字、连字符组成，最多六段")
            else:
                meta[field] = value
    if meta.get("publish") is True:
        if PurePosixPath(path).parts[0] not in SECTIONS:
            error(1, "发布文章必须位于随笔、研究、社会或个人经历")
        for field in ("date", "slug"):
            if field not in seen:
                error(1, f"缺少 {field}")
    return meta, body, errors


def validate_articles(entries):
    """Validate all visible Markdown files, returning published records and all errors."""
    published, errors, routes = [], [], {}
    for path, text in entries:
        if not visible_markdown(path):
            continue
        meta, body, issues = parse_article(path, text)
        errors.extend(issues)
        if issues or meta.get("publish") is not True:
            continue
        p = PurePosixPath(path)
        section = SECTIONS[p.parts[0]]
        route = (section, meta["slug"])
        if route in routes:
            errors.append(f"{path}:1: slug 冲突 /{section}/{meta['slug']}/，另见 {routes[route]}")
        else:
            routes[route] = path
        published.append((path, {"title": p.stem, "date": meta["date"]}, body, section, meta["slug"]))
    return published, errors
