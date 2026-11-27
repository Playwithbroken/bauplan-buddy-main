"""Read-only checks and Poppler rendering of native synthetic revision PDFs."""
from pathlib import Path
import subprocess
import pdfplumber
from PIL import Image, ImageDraw

root = Path(__file__).resolve().parents[1]
directory = root / 'tmp/pdfs/quote-revision-qa-20261009'
render_dir = directory / 'rendered'
render_dir.mkdir(parents=True, exist_ok=True)
files = sorted(directory.glob('*.pdf'))
assert len(files) == 14, len(files)
rendered = []
pages = 0
for path in files:
    with pdfplumber.open(path) as pdf:
        text = '\n'.join(page.extract_text() or '' for page in pdf.pages)
        first = pdf.pages[0].extract_text() or ''
        assert not any(secret in text for secret in ['INTERN', 'SECRET-SOURCE-ID', 'SECRET-ACTOR', 'Preisuntergrenze']), path.name
        if path.name.startswith('legacy'):
            assert 'Überarbeitetes Angebot' not in text and 'Revision angelegt' not in text, path.name
        elif path.name.startswith('replaced'):
            assert 'ERSETZTES ORIGINAL' in first and 'ANG-2026-0043' in first, path.name
            assert 'Überarbeitetes Angebot' not in text, path.name
            assert 'Dieses Angebot ist gültig' not in text and 'Ursprüngliche Bindefrist' in text, path.name
        else:
            references_text = ' '.join((text if path.name.startswith('chain') else first).split())
            assert 'Überarbeitetes Angebot' in references_text and 'Revision angelegt am 9.10.2026.' in references_text, (path.name, references_text)
            if path.name.startswith('chain'):
                assert 'ERSETZTES ORIGINAL' in first, path.name
                assert 'Muster Metallbau GmbH' not in text, path.name  # reserved preprinted issuer/footer
            elif 'draft' in path.name:
                assert 'ENTWURF' in first and 'ENTWURF' in text, path.name
        long = 'long' in path.name
        assert text.count('Werkstattfertigung nach freigegebener Zeichnung.') == (24 if long else 1), (path.name, 'lost/duplicated position text')
        for value in (['4.320,00', '-216,00', '4.104,00', '779,76', '4.883,76'] if long else ['292,50', '-14,63', '277,87', '52,80', '330,67']):
            assert value in text, (path.name, value)
        assert text.count('Projekt-Nachlass') == 1, (path.name, 'duplicate adjustment')
        for index, page in enumerate(pdf.pages):
            pages += 1
            landscape = 'landscape' in path.name
            assert abs(page.width * 25.4 / 72 - (297 if landscape else 210)) < .2, path.name
            assert abs(page.height * 25.4 / 72 - (210 if landscape else 297)) < .2, path.name
            chars = [char for char in page.chars if char['text'].strip()]
            assert chars, (path.name, index, 'blank page')
            assert min(char['x0'] for char in chars) > 40, (path.name, index, 'left overflow')
            assert max(char['x1'] for char in chars) < page.width - 40, (path.name, index, 'right overflow')
            assert min(char['top'] for char in chars) > 40, (path.name, index, 'top overflow')
            assert max(char['bottom'] for char in chars) < page.height - 28, (path.name, index, 'bottom overflow')
            page_text = page.extract_text() or ''
            if 'Pos.' in page_text and 'Bezeichnung' in page_text:
                assert 'Werkstattfertigung nach freigegebener Zeichnung.' in page_text or 'Montage auf der Baustelle' in page_text, (path.name, index, 'orphaned table header')
            assert 'ANG-2026-0043' in page_text or path.name.startswith('replaced'), (path.name, index, 'missing document identity')
            if index and not path.name.startswith('legacy'):
                assert ('ERSETZTES ANGEBOT' if path.name.startswith(('chain', 'replaced')) else 'Angebotsrevision' if 'local' in path.name else 'Überarbeitetes Angebot') in page_text, (path.name, index, 'missing continuation label')
                if 'draft' in path.name:
                    assert 'ENTWURF' in page_text, (path.name, index, 'missing draft warning')
        print(f'PASS {path.name}: {len(pdf.pages)} pages, reference/privacy, positions, net/VAT/totals, geometry')
    subprocess.run(['pdftoppm', '-r', '90', '-png', str(path), str(render_dir / path.stem)], check=True, capture_output=True)
    rendered.extend((image, path.stem) for image in sorted(render_dir.glob(path.stem + '-*.png')) if int(image.stem.rsplit('-', 1)[-1]) <= len(pdf.pages))

# Contact sheets are intermediate QA previews, not customer-facing images or final outputs.
assert len(rendered) == pages, (len(rendered), pages)
for orientation in ['portrait', 'landscape']:
    final = root / f'output/pdf/Angebot-Revision-Muster-{orientation}.pdf'
    assert final.read_bytes() == (directory / f'revision-central-short-{orientation}.pdf').read_bytes(), final
    with pdfplumber.open(final) as pdf:
        assert 'Überarbeitetes Angebot' in (pdf.pages[0].extract_text() or ''), final
        assert len(pdf.pages) == (1 if orientation == 'portrait' else 2), final
for start in range(0, len(rendered), 12):
    group = rendered[start:start + 12]
    sheet = Image.new('RGB', (1200, 4 * 440), 'white')
    draw = ImageDraw.Draw(sheet)
    for slot, (path, label) in enumerate(group):
        x, y = (slot % 3) * 400, (slot // 3) * 440
        draw.text((x + 4, y + 4), label, fill='black')
        draw.text((x + 4, y + 19), path.stem.rsplit('-', 1)[-1], fill='black')
        with Image.open(path) as image:
            image.thumbnail((388, 395))
            sheet.paste(image, (x + 4, y + 36))
    sheet.save(render_dir / f'contact-{start // 12 + 1:02d}.png')
print(f'PASS: 14 native QA PDFs / {pages} pages; every page rendered, {len(rendered)} page images for visual inspection.')
