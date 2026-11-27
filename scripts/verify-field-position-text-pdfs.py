"""Check native field-document text/fonts and collect rendered pages for visual QA."""
from pathlib import Path
import re
import pdfplumber
from PIL import Image, ImageDraw

root = Path(__file__).resolve().parents[1]
scratch = root / 'tmp/pdfs/field-position-text-qa'
finals = [root / 'output/pdf/Arbeitszettel-Positionsmuster-portrait.pdf', root / 'output/pdf/Lieferschein-Positionsmuster-portrait.pdf']
files = sorted(scratch.glob('*.pdf')) + finals
page_count = 0
for path in files:
    worksheet = path.name.startswith('Arbeitszettel')
    priced = path.name.endswith('-prices.pdf')
    with pdfplumber.open(path) as document:
        page_count += len(document.pages)
        content = '\n'.join(page.extract_text() or '' for page in document.pages)
        compact = re.sub(r'\s+', '', content)
        words = [word for page in document.pages for word in page.extract_words(extra_attrs=['fontname'])]
        headings = [word for word in words if 'Türreparatur' in word['text']]
        assert headings and all('Bold' in word['fontname'] for word in headings), path.name
        bodies = [word for word in words if word['text'] in ['Zuschnitt', 'Schließmechanismus']]
        assert bodies and all('Bold' not in word['fontname'] for word in bodies), path.name
        assert 'BestandspositionohneÜberschrift.' in compact, path.name
        if '-long-' in path.name:
            assert 'ENDE-LANGTEXT' in compact, path.name
            assert len(document.pages) >= 2, path.name
        if worksheet:
            assert 'Leistungsbestätigung' in content and 'Unterschrift' in content, path.name
            assert compact.count('2,5Std.') == 1, path.name
        else:
            assert sum(word['text'] in ['ART-MUSTER-1', 'MUSTER-1'] for word in words) == 1, path.name
            assert compact.count('8Stk.') == 1 and compact.count('5Stk.') == 1 and compact.count('3Stk.') == 1, path.name
        assert ('185,57' in content) == priced, path.name
        assert '185,5678' not in content, path.name
        if priced:
            assert content.count('185,57') == 1 and content.count('927,84') == 1, path.name
        for index, page in enumerate(document.pages):
            expected = (841.89, 595.28) if '-landscape' in path.name else (595.28, 841.89)
            assert abs(page.width - expected[0]) < .1 and abs(page.height - expected[1]) < .1, path.name
            assert all(10 < char['x0'] <= char['x1'] < page.width - 10 and 10 < char['top'] < char['bottom'] < page.height - 10 for char in page.chars), (path.name, index)
            # Field row text must stay above the footer on every continuation page.
            for word in page.extract_words():
                if word['text'] in ['Zuschnitt', 'ENDE-LANGTEXT', 'Schließmechanismus']:
                    assert word['bottom'] < page.height - 99, (path.name, index, word['text'])
            assert re.search(rf'Seite\s+{index+1}\s*(?:von\s+|/\s*){len(document.pages)}', page.extract_text() or ''), (path.name, index)

pages = sorted(path for path in scratch.glob('*.png') if not path.name.startswith('sheet-'))
for offset in range(0, len(pages), 4):
    canvas = Image.new('RGB', (2120, 2200), '#e5e7eb'); drawing = ImageDraw.Draw(canvas)
    for index, path in enumerate(pages[offset:offset+4]):
        page = Image.open(path).convert('RGB'); page.thumbnail((1024, 1024))
        x, y = (index % 2) * 1060, (index // 2) * 1100
        drawing.text((x + 12, y + 8), path.name, fill='black'); canvas.paste(page, (x + (1060-page.width)//2, y + 32))
    canvas.save(scratch / f'sheet-{offset//4+1:02}.png')
print(f'PASS: {len(files)} PDFs / {page_count} pages: bold headings, regular body, complete text, quantities once, price-free defaults, two-decimal optional prices, A4, bounds and page counters. {len(pages)} pages in {(len(pages)+3)//4} review sheets.')
