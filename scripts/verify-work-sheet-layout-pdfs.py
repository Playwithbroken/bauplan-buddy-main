"""Read-only native PDF QA: price-free worksheet layout and complete pagination."""
from pathlib import Path
import re
import pdfplumber

root = Path(__file__).resolve().parents[1]
scratch = root / 'tmp/pdfs/worksheet-layout-qa'
finals = sorted((root / 'output/pdf').glob('Arbeitszettel-Professionell-*.pdf'))
files = sorted(scratch.glob('*.pdf')) + finals
assert len(finals) == 3 and len(files) == 23
pages = 0
for path in files:
    letterhead = '-letterhead' in path.name or 'Briefpapier' in path.name
    landscape = '-landscape' in path.name or 'Querformat' in path.name
    with pdfplumber.open(path) as document:
        pages += len(document.pages)
        text = '\n'.join(page.extract_text() or '' for page in document.pages)
        compact = re.sub(r'\s+', '', text)
        assert 'Arbeitszettel' in text and 'Leistungsbestätigung' in text and 'Vermerk / Vorbehalt' in text, path.name
        assert 'Unterschrift Auftraggeber / Bauleitung' in text, path.name
        assert '€' not in text and not re.search(r'Einzelpreis|Gesamtpreis|Umsatzsteuer|PRIVATE', text), path.name
        assert 'Beispiel Bau GmbH' in text and 'P-2026-17' in text, path.name
        assert ('Synthetischer Musterbeleg' in text) != letterhead, path.name
        if '-long-' in path.name:
            for marker in ['BESCHREIBUNG-START', 'BESCHREIBUNG-ENDE', 'VORBEHALT-START', 'VORBEHALT-ENDE', 'LANGTEXT-START', 'LANGTEXT-ENDE']:
                assert marker in compact, (path.name, marker)
            assert compact.count('1.000.000.000') == 1, path.name
            assert len(document.pages) >= 2, path.name
        else:
            assert compact.count('2,5Std.') == 1 and compact.count('24km') == 1, path.name
        if '-broken-signature-' in path.name:
            assert 'Unterschrift nicht darstellbar' in text, path.name
        if '-logo-' in path.name:
            assert sum(len(page.images) for page in document.pages) == (1 if letterhead else 2), path.name
        if '-draft-' in path.name or 'Hochformat' in path.name or 'Briefpapier' in path.name:
            assert 'ENTWURF' in text and '(Berlin)' not in text, path.name
        if path.name == 'Arbeitszettel-Professionell-Hochformat.pdf':
            assert len(document.pages) == 1, 'Short printed worksheet must fit one page'
        for index, page in enumerate(document.pages):
            expected = (841.89, 595.28) if landscape else (595.28, 841.89)
            assert abs(page.width - expected[0]) < .1 and abs(page.height - expected[1]) < .1, path.name
            assert all(40 < char['x0'] <= char['x1'] < page.width - 40 and 20 < char['top'] < char['bottom'] < page.height - 30 for char in page.chars), (path.name, index)
            words = page.extract_words(extra_attrs=['fontname'])
            for word in words:
                if 'Türreparatur' in word['text']:
                    assert 'Bold' in word['fontname'], (path.name, word)
            assert re.search(rf'Seite\s+{index + 1}\s+von\s+{len(document.pages)}', page.extract_text() or ''), (path.name, index)
            if letterhead:
                top_limit = (42 if index == 0 else 20) * 72 / 25.4
                assert all(char['top'] >= top_limit - 1 for char in page.chars), (path.name, index, 'letterhead top')
            # Footer must never cover table/confirmation text or a signature image.
            footer_line = min((line['top'] for line in page.lines if line['top'] > page.height - 90), default=page.height - 75)
            body = [word for word in words if word['top'] < footer_line - 1]
            assert all(word['bottom'] <= footer_line - 8 for word in body), (path.name, index, 'body/footer overlap')
            for image in page.images:
                assert image['bottom'] < footer_line - 8, (path.name, index, 'signature/footer overlap')
        last = document.pages[-1]
        assert 'Unterschrift Auftraggeber / Bauleitung' in (last.extract_text() or ''), path.name
print(f'PASS: {len(files)} worksheet PDFs / {pages} pages: complete long texts and reservations, price-free, names/signatures, A4, letterhead reservations, bounds and page counters.')
