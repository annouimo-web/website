import unittest
from metadata import parse_article, validate_articles

def md(header, body="## 正文\n"):
    return "---\n" + header + "\n---\n" + body

class MetadataTests(unittest.TestCase):
    def test_published_filename_and_body(self):
        rows, errors = validate_articles([("随笔/真实标题.md", md("publish: true\ndate: 2024-02-29\nslug: actual-title"))])
        self.assertEqual(errors, [])
        self.assertEqual(rows, [("随笔/真实标题.md", {"title": "真实标题", "date": "2024-02-29"}, "## 正文\n", "blog", "actual-title")])

    def test_unpublished(self):
        rows, errors = validate_articles([("随笔/a.md", "正文"), ("转载/b.md", md("publish: false")), (".publishing/README.md", md("invalid: field"))])
        self.assertEqual((rows, errors), ([], []))

    def test_strict_fields(self):
        for header in [
            "publish: true\ndate: 2026-12-11",
            "publish: true\nslug: a",
            "publish: 'true'",
            "publish: yes",
            "publish: TRUE",
            "publish：true",
            "publish: false\ntitle: bad",
            "publish: false\npublish: false",
            "publish: false\ndate: 2026-02-30",
            "publish: false\ndate: 2026-1-1",
            "publish: false\nslug: ABC",
            "publish: false\nslug: a-b-c-d-e-f-g",
            "publish: false\nslug: [a]",
            "publish: false\nslug: null",
            "publish: false\nslug:",
            "publish: [",
        ]:
            with self.subTest(header=header):
                self.assertTrue(parse_article("随笔/a.md", md(header))[2])
        self.assertTrue(parse_article("随笔/a.md", "---\npublish: true\n")[2])

    def test_collision_and_category_and_batch(self):
        valid = md("publish: true\ndate: 2026-12-11\nslug: same")
        rows, errors = validate_articles([("随笔/a.md", valid), ("随笔/b.md", valid), ("研究/a.md", valid), ("转载/a.md", valid), ("随笔/c.md", md("publish: true"))])
        self.assertEqual(len(rows), 3)
        self.assertEqual(len(errors), 4)
        self.assertIn("slug 冲突", errors[0])
        self.assertIn("转载/a.md", errors[1])
        self.assertTrue(any("缺少 date" in error for error in errors))
        self.assertTrue(any("缺少 slug" in error for error in errors))

if __name__ == "__main__":
    unittest.main()
