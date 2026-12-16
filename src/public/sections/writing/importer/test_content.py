import tempfile
import unittest
from pathlib import Path
from import_content import import_sources, load_articles, MODULE
from links import process_body
from types import SimpleNamespace

def source(root, name, category="研究", category_slug="research", slug="example"):
    folder = root / name / category / "文章"
    folder.mkdir(parents=True)
    (folder / "文章.md").write_text("![图](assets/p.png)\n![实验](assets/demo.html)\n", encoding="utf-8")
    assets = folder / "assets"
    assets.mkdir()
    (assets / "p.png").write_bytes(b"image")
    (assets / "demo.html").write_text('<html><head></head><body><script src="demo.js"></script></body></html>', encoding="utf-8")
    (assets / "demo.js").write_text("console.log(1)", encoding="utf-8")
    (root / name / "publishing.toml").write_text(
        f'version = 1\n[categories]\n"{category}" = "{category_slug}"\n'
        f'[articles."{category}/文章/文章.md"]\nslug = "{slug}"\ndate = 2026-12-16\n', encoding="utf-8")
    return root / name

class ContentTests(unittest.TestCase):
    def test_same_format_merge_and_resources(self):
        import json
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            a = source(root, "writing", slug="one")
            b = source(root, "notes", slug="two")
            counts, images = import_sources({"writing": a, "notes": b}, "/website/public", root/"out", root/"assets")
            self.assertEqual(counts, {"writing": 1, "notes": 1})
            self.assertEqual(images, 2)
            self.assertEqual(json.loads((root/"out/categories.json").read_text()), [{"name":"研究","slug":"research"}])
            for name, slug in (("writing","one"),("notes","two")):
                text=(root/f"out/research/{slug}.md").read_text()
                self.assertIn(f'/website/public/content-assets/{name}/research/{slug}/assets/demo.html', text)
                self.assertIn(f'source: "{name}"',text)
                html=(root/f"assets/{name}/research/{slug}/assets/demo.html").read_text()
                self.assertIn('/website/public/content-assets/_shared/theme.css',html)
                self.assertTrue((root/f"assets/{name}/research/{slug}/assets/demo.js").is_file())

    def test_only_declared_categories_are_published(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            repo = source(root, "notes")
            for folder in ("records", "docs", "tests"):
                (repo / folder).mkdir()
                (repo / folder / "未发表.md").write_text("不属于正文", encoding="utf-8")
            (repo / "README.md").write_text("仓库说明", encoding="utf-8")
            (repo / "研究" / ".draft.md").write_text("草稿", encoding="utf-8")
            categories, articles = load_articles(repo)
            self.assertEqual(categories, [{"name": "研究", "slug": "research"}])
            self.assertEqual(len(articles), 1)
            self.assertEqual(articles[0]["slug"], "example")
            extra = repo / "研究" / "未登记.md"
            extra.write_text("分类内正文必须登记", encoding="utf-8")
            with self.assertRaisesRegex(ValueError, "metadata mismatch"):
                load_articles(repo)
            extra.unlink()
            cfg = repo / "publishing.toml"
            with cfg.open("a", encoding="utf-8") as f:
                f.write('\n[articles."records/未发表.md"]\nslug = "outside"\ndate = 2026-12-16\n')
            with self.assertRaisesRegex(ValueError, "metadata mismatch"):
                load_articles(repo)

    def test_invalid_category_rejected_before_scanning(self):
        with tempfile.TemporaryDirectory() as tmp:
            repo = Path(tmp)
            (repo / "publishing.toml").write_text('version = 1\n[categories]\n"../outside" = "outside"\n', encoding="utf-8")
            with self.assertRaisesRegex(ValueError, "Invalid category directory"):
                load_articles(repo)

    def test_conflicts(self):
        for cat, cat_slug, slug, error in (("研究","other","two","Conflicting category"),
                                          ("其他","research","two","Conflicting category"),
                                          ("研究","research","one","Duplicate article route")):
            with tempfile.TemporaryDirectory() as tmp:
                root=Path(tmp)
                a=source(root,"writing",slug="one")
                b=source(root,"notes",cat,cat_slug,slug)
                with self.assertRaisesRegex(ValueError,error):
                    import_sources({"writing":a,"notes":b},"",root/"out",root/"assets")

    def test_code_examples_unchanged(self):
        text="```markdown\n![demo](assets/missing.html)\n```\n`![demo](assets/missing.html)`\n"
        body, assets, warnings=process_body(text,{"src":Path("/tmp/example.md")},{},{},
            SimpleNamespace(obsidian_dir=Path("/tmp"),image_url_prefix="/assets/",article_url_prefix="/writing",md_ext=".md"))
        self.assertEqual((body,assets,warnings),(text,[],[]))

    def test_standard_fixture(self):
        with tempfile.TemporaryDirectory() as tmp:
            root=Path(tmp)
            counts,_=import_sources({"notes":MODULE/"fixtures/content"},"",root/"out",root/"assets")
            self.assertEqual(counts,{"notes":1})
            self.assertTrue((root/"out/research/html-embed-preview.md").is_file())

if __name__ == "__main__":
    unittest.main()
