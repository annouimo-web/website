import tempfile
import unittest
from pathlib import Path
from import_notes import import_notes, rewrite_assets, MODULE

class NotesTest(unittest.TestCase):
    def test_fixture_import_and_asset_paths(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            content, assets = root / "content", root / "assets"
            count = import_notes(MODULE / "fixtures/notes", "/website/public", content, assets)
            self.assertEqual(count, 1)
            text = (content / "notes/html-embed-preview.md").read_text()
            self.assertIn("/website/public/notes-assets/html-embed-preview/wave.html", text)
            page = (assets / "html-embed-preview/wave.html").read_text()
            self.assertIn("/website/public/notes-assets/_shared/theme.css", page)
            self.assertIn('src="wave.js"', page)
            self.assertTrue((assets / "html-embed-preview/wave.js").is_file())
            self.assertTrue((assets / "_shared/theme.css").is_file())

    def test_preserve_examples(self):
        folder = MODULE / "fixtures/notes/html-embed-preview"
        text = "```markdown\n![demo](assets/missing.html)\n```\n`![demo](assets/missing.html)`\n"
        self.assertEqual(rewrite_assets(text, folder, "/assets"), text)

    def test_missing_asset_fails(self):
        folder = MODULE / "fixtures/notes/html-embed-preview"
        with self.assertRaises(ValueError):
            rewrite_assets("![demo](assets/missing.html)", folder, "/assets")

if __name__ == "__main__":
    unittest.main()
