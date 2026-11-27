"""Read-only layout assertions against native synthetic PDFs; no app or document data is changed."""
from pathlib import Path
import pdfplumber

directory = Path(__file__).resolve().parents[1] / "tmp/pdfs/document-template-qa"
files = sorted(directory.glob("*.pdf"))
assert len(files) == 18, f"Expected 18 render cases, found {len(files)}"
count = 0
for path in files:
    letterhead = path.stem.endswith("letterhead")
    local = "-local-" in path.stem
    with pdfplumber.open(path) as pdf:
        text = "\n".join(page.extract_text() or "" for page in pdf.pages)
        assert "Guten Tag" in text, path.name
        assert "Vielen Dank" in text, path.name
        assert "Beispiel Bau GmbH" in text, path.name
        assert "Muster Metallbau GmbH" not in text if letterhead else "Muster Metallbau GmbH" in text, path.name
        if local:
            units = [word for page in pdf.pages for word in page.extract_words() if word["text"] == "Stk."]
            assert len(units) == 14, (path.name, "all quantities preserved")
            # Right-aligned values must use their own column edge, not the description edge.
            width = pdf.pages[0].width
            expected = 20 * 72 / 25.4 + (width - 32 * 72 / 25.4) * .64 - 2 * 72 / 25.4
            assert all(abs(word["x1"] - expected) < 1 for word in units), (path.name, "numeric column anchor")
        for index, page in enumerate(pdf.pages):
            count += 1
            width_mm = page.width * 25.4 / 72
            height_mm = page.height * 25.4 / 72
            assert abs(width_mm - (297 if "landscape" in path.name else 210)) < .2, path.name
            assert abs(height_mm - (210 if "landscape" in path.name else 297)) < .2, path.name
            chars = [char for char in page.chars if char.get("text", "").strip()]
            assert chars, (path.name, index, "blank page")
            assert min(char["x0"] for char in chars) >= 20 * 72 / 25.4 - 2, (path.name, index, "left margin")
            assert max(char["x1"] for char in chars) <= page.width - 12 * 72 / 25.4 + 2, (path.name, index, "right margin")
            if letterhead:
                top = 45 if index == 0 else 30
                assert min(char["top"] for char in chars) >= top * 72 / 25.4 - (8 if local else 2), (path.name, index, "header reservation")
                assert max(char["bottom"] for char in chars) <= page.height - 37 * 72 / 25.4 + 2, (path.name, index, "footer reservation")
        print(f"PASS {path.name}: {len(pdf.pages)} pages")
print(f"PASS: {len(files)} PDFs / {count} pages, all orientations, reserved letterhead regions and native text/geometry.")
