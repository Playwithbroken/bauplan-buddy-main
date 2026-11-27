"""Check native PDF output, stationery images and safe text regions."""
from pathlib import Path
import re
import pdfplumber
from pypdf import PdfReader
from PIL import Image, ImageDraw

root = Path(__file__).resolve().parents[1]
directory = root / 'tmp/pdfs/company-letterhead'
files = sorted(path for path in directory.glob('*.pdf') if re.search(r'-(portrait|landscape)-(3|40)\.pdf$', path.name))
assert len(files) == 40, len(files)
pages = 0
for path in files:
    reader = PdfReader(path)
    text = '\n'.join(page.extract_text() or '' for page in reader.pages)
    assert 'SHOULD NOT BE PRINTED' not in text, path.name
    if path.stem.endswith('-40'):
        assert re.search(r'\b40\b', text), f'Missing final position: {path.name}'
    with pdfplumber.open(path) as pdf:
        for number, page in enumerate(pdf.pages, 1):
            pages += 1
            expected = (841.89, 595.28) if 'landscape' in path.name else (595.28, 841.89)
            assert abs(page.width - expected[0]) < 1 and abs(page.height - expected[1]) < 1, (path.name, number, page.width, page.height)
            assert len(page.images) >= 2, (path.name, number, 'Missing header/footer')
            words = page.extract_words()
            assert words, (path.name, number, 'Blank page')
            for word in words:
                assert word['x0'] >= 14 * 72 / 25.4 and word['x1'] <= page.width - 14 * 72 / 25.4, (path.name, number, 'Horizontal overflow', word)
                assert word['top'] >= 40 * 72 / 25.4, (path.name, number, 'Header overlap', word)
                assert word['bottom'] <= page.height - 29 * 72 / 25.4, (path.name, number, 'Footer overlap', word)

images = sorted(directory.glob('*-Briefpapier-Muster-*.png'))
images += sorted(directory.glob('*-continuation-*.png'))
for offset in range(0, len(images), 6):
    canvas = Image.new('RGB', (1800, 1760), '#e5e7eb')
    draw = ImageDraw.Draw(canvas)
    for index, path in enumerate(images[offset:offset + 6]):
        page = Image.open(path).convert('RGB')
        page.thumbnail((574, 812))
        x, y = (index % 3) * 600, (index // 3) * 880
        draw.text((x + 10, y + 8), path.name, fill='black')
        canvas.paste(page, (x + (600 - page.width) // 2, y + 35))
    canvas.save(directory / f'review-{offset // 6 + 1:02}.png')
print(f'PASS: {len(files)} PDFs / {pages} A4 pages; embedded header/footer, positions, text bounds and page numbering.')
