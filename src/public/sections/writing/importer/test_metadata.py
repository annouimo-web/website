import unittest
from metadata import load_metadata, visible_markdown

CONFIG = """version = 1
[categories]
"随笔" = "blog"
"技术" = "technology"
[articles."技术/标题.md"]
slug = "my-title"
date = 2026-12-11
"""

class MetadataTests(unittest.TestCase):
    def test_dynamic_categories_and_body(self):
        categories, records = load_metadata(CONFIG, {"技术/标题.md": "正文\n"})
        self.assertEqual(categories, [{"name": "随笔", "slug": "blog"}, {"name": "技术", "slug": "technology"}])
        self.assertEqual(records, [("技术/标题.md", {"title": "标题", "date": "2026-12-11"}, "正文\n", "technology", "my-title")])

    def test_missing_or_extra(self):
        for entries in ({}, {"技术/标题.md": "正文", "随笔/新文章.md": "正文"}):
            with self.assertRaises(ValueError):
                load_metadata(CONFIG, entries)

    def test_invalid_routes_and_date(self):
        for config in (CONFIG.replace('"technology"', '"blog"'), CONFIG.replace('"my-title"', '"../bad"'), CONFIG.replace('2026-12-11', '"2026-12-11"'), CONFIG.replace('"技术" = "technology"\n', '')):
            with self.assertRaises(ValueError):
                load_metadata(config, {"技术/标题.md": "正文"})

    def test_duplicate_article_route(self):
        config = CONFIG + '\n[articles."技术/另一个标题.md"]\nslug = "my-title"\ndate = 2026-12-11\n'
        with self.assertRaisesRegex(ValueError, "Duplicate article route"):
            load_metadata(config, {"技术/标题.md": "正文", "技术/另一个标题.md": "正文"})

    def test_scope(self):
        for path in ("AGENTS.md", ".hidden/a.md", "随笔/.private/a.md"):
            self.assertFalse(visible_markdown(path))
        self.assertTrue(visible_markdown("新分类/a.md"))

    def test_empty_collection(self):
        self.assertEqual(load_metadata('version = 1\n[categories]\n', {}), ([], []))

if __name__ == "__main__":
    unittest.main()
