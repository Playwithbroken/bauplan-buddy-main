"""Read native synthetic PDFs and combine their rendered pages for visual QA."""
from pathlib import Path
import re
import pdfplumber
from PIL import Image, ImageDraw

root = Path(__file__).resolve().parents[1]
scratch = root / 'tmp/pdfs/customer-reference-qa'
final = root / 'output/pdf/Auftragsbestaetigung-Muster-portrait.pdf'
files = sorted(scratch.glob('*.pdf')) + [final]
page_count = 0
for path in files:
    with pdfplumber.open(path) as document:
        page_count += len(document.pages)
        content = '\n'.join(page.extract_text() or '' for page in document.pages)
        compact = re.sub(r'\s+', '', content)
        if '-empty-' in path.name:
            assert 'IhreBestellnummer' not in compact and 'IhrZeichen/Ansprechpartner' not in compact, path.name
        else:
            assert 'IhreBestellnummer' in compact and 'IhrZeichen/Ansprechpartner' in compact, path.name
            number = 'BESTELLNUMMER-'.ljust(100, '9') if '-long-' in path.name else 'K-BEST-2026-0042'
            reference = ('Ansprechpartner ' * 9).strip().ljust(150, 'x') if '-long-' in path.name else 'Max Mustermann / Bauleitung'
            first = document.pages[0]
            reference_text = first.crop((first.width * 0.60, 0, first.width, first.height)).extract_text() or ''
            reference_compact = re.sub(r'\s+', '', reference_text)
            assert number in reference_compact and re.sub(r'\s+', '', reference) in reference_compact, path.name
        amounts = re.findall(r'[\d.]+,(\d+)\s*€', content)
        assert amounts and all(len(fraction) == 2 for fraction in amounts), path.name
        for page in document.pages:
            expected = (841.89, 595.28) if '-landscape-' in path.name else (595.28, 841.89)
            assert abs(page.width - expected[0]) < 0.1 and abs(page.height - expected[1]) < 0.1, path.name
            assert all(10 < c['x0'] <= c['x1'] < page.width - 10 and 10 < c['top'] < c['bottom'] < page.height - 10 for c in page.chars), path.name
        if path == final:
            assert len(document.pages) >= 2
            for amount in ['15.657,60', '2.974,92', '18.632,52']:
                assert amount in content
            assert content.count('185,57') == 6 and '185,5678' not in content

pages = sorted(p for p in scratch.glob('*.png') if not p.name.startswith(('sheet-', 'Final-')))
for offset in range(0, len(pages), 4):
    canvas = Image.new('RGB', (2120, 2200), '#e5e7eb')
    drawing = ImageDraw.Draw(canvas)
    for index, path in enumerate(pages[offset:offset+4]):
        page = Image.open(path).convert('RGB')
        x, y = (index % 2) * 1060, (index // 2) * 1100
        drawing.text((x+12, y+8), path.name, fill='black')
        canvas.paste(page, (x+(1060-page.width)//2, y+32))
    canvas.save(scratch / f'sheet-{offset//4+1:02}.png')
print(f'PASS: {len(files)} PDFs / {page_count} pages: reference values, optional omissions, A4, printable bounds and two-decimal money; final totals unchanged. {len(pages)} scratch pages on {(len(pages)+3)//4} sheets.')
