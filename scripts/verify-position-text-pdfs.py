"""Verify native PDF text/fonts and assemble rendered pages for visual review."""
from pathlib import Path
import re
import pdfplumber
from PIL import Image, ImageDraw

root = Path(__file__).resolve().parents[1]
scratch = root / 'tmp/pdfs/position-text-qa'
final = root / 'output/pdf/Auftragsbestaetigung-Muster-portrait.pdf'
files = sorted(scratch.glob('*.pdf')) + [final]
page_count = 0
for path in files:
    with pdfplumber.open(path) as document:
        page_count += len(document.pages)
        content = '\n'.join(page.extract_text() or '' for page in document.pages)
        compact = re.sub(r'\s+', '', content)
        words = [word for page in document.pages for word in page.extract_words(extra_attrs=['fontname'])]
        headings = [word for word in words if 'Stahlgeländer' in word['text']]
        assert headings and all('Bold' in word['fontname'] for word in headings), path.name
        bodies = [word for word in words if word['text'] == 'Zuschnitt']
        assert bodies and all('Bold' not in word['fontname'] for word in bodies), path.name
        if path != final:
            assert 'BestandspositionohneÜberschrift.' in compact, path.name
            assert content.count('19,88') == 1, path.name
            if '-long-' in path.name:
                assert 'ENDE-LANGTEXT' in compact, path.name
                assert len(document.pages) >= 2, path.name
        else:
            for value in ['15.657,60', '2.974,92', '18.632,52', 'K-BEST-2026-0042']:
                assert value in content, path.name
            assert content.count('185,57') == 6 and '185,5678' not in content
        for page in document.pages:
            expected = (841.89, 595.28) if '-landscape-' in path.name else (595.28, 841.89)
            assert abs(page.width - expected[0]) < .1 and abs(page.height - expected[1]) < .1, path.name
            assert all(10 < char['x0'] <= char['x1'] < page.width - 10 and 10 < char['top'] < char['bottom'] < page.height - 10 for char in page.chars), path.name

pages = sorted(path for path in scratch.glob('*.png') if not path.name.startswith(('sheet-', 'Final-')))
for offset in range(0, len(pages), 4):
    canvas = Image.new('RGB', (2120, 2200), '#e5e7eb'); drawing = ImageDraw.Draw(canvas)
    for index, path in enumerate(pages[offset:offset + 4]):
        page = Image.open(path).convert('RGB'); x, y = (index % 2) * 1060, (index // 2) * 1100
        drawing.text((x + 12, y + 8), path.name, fill='black'); canvas.paste(page, (x + (1060 - page.width) // 2, y + 32))
    canvas.save(scratch / f'sheet-{offset // 4 + 1:02}.png')
print(f'PASS: {len(files)} PDFs / {page_count} pages: bold headings, regular body, complete long text, unchanged totals, one financial row per position, A4 and printable bounds. {len(pages)} scratch pages / {(len(pages)+3)//4} review sheets.')
