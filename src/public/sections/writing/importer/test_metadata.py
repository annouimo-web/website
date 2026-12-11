import unittest
from metadata import load_metadata, visible_markdown

CONFIG = """version = 1
[categories]
"技术" = "technology"
[articles."技术/标题.md"]
slug = "my-title"
date = 2026-12-11
"""
ENTRIES = {"技术/标题.md": "正文\n"}

class MetadataTests(unittest.TestCase):
    def test_dynamic_categories_and_body(self):
        config = CONFIG.replace('[categories]\n', '[categories]\n"随笔" = "blog"\n')
        config += '\n[articles."随笔/另一篇.md"]\nslug = "another"\ndate = 2026-12-11\n'
        categories, records = load_metadata(config, {**ENTRIES, "随笔/另一篇.md": "另一篇\n"})
        self.assertEqual(categories, [{"name": "随笔", "slug": "blog"}, {"name": "技术", "slug": "technology"}])
        self.assertEqual(records[0], ("技术/标题.md", {"title": "标题", "date": "2026-12-11"}, "正文\n", "technology", "my-title"))

    def test_category_without_published_article(self):
        config = CONFIG.replace('[categories]\n', '[categories]\n"社会" = "society"\n')
        with self.assertRaisesRegex(ValueError, "category mismatch.*社会"):
            load_metadata(config, ENTRIES)

    def test_missing_category(self):
        with self.assertRaisesRegex(ValueError, "category mismatch.*技术"):
            load_metadata(CONFIG.replace('"技术" = "technology"\n', ''), ENTRIES)

    def test_missing_or_extra_article_metadata(self):
        for entries in ({}, {**ENTRIES, "技术/新文章.md": "正文"}):
            with self.assertRaisesRegex(ValueError, "metadata mismatch"):
                load_metadata(CONFIG, entries)

    def test_invalid_routes_and_date(self):
        for config in (CONFIG.replace('[categories]\n', '[categories]\n"随笔" = "technology"\n'), CONFIG.replace('"my-title"', '"../bad"'), CONFIG.replace('2026-12-11', '"2026-12-11"')):
            with self.assertRaises(ValueError):
                load_metadata(config, ENTRIES)

    def test_duplicate_article_route(self):
        config = CONFIG + '\n[articles."技术/另一个标题.md"]\nslug = "my-title"\ndate = 2026-12-11\n'
        with self.assertRaisesRegex(ValueError, "Duplicate article route"):
            load_metadata(config, {**ENTRIES, "技术/另一个标题.md": "正文"})

    def test_scope(self):
        for path in ("AGENTS.md", ".hidden/a.md", "随笔/.private/a.md"):
            self.assertFalse(visible_markdown(path))
        self.assertTrue(visible_markdown("新分类/a.md"))

    def test_empty_collection(self):
        self.assertEqual(load_metadata('version = 1\n[categories]\n', {}), ([], []))

if __name__ == "__main__":
    unittest.main()
