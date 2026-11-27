"""Read-only assertions on six native synthetic document-term renderings."""
from pathlib import Path
import subprocess
import pdfplumber

root = Path(__file__).resolve().parents[1]
directory = root / 'output/pdf/gesamtbeleg-qa'
render_dir = root / 'tmp/pdfs/gesamtbeleg-qa'
render_dir.mkdir(parents=True, exist_ok=True)
files = sorted(directory.glob('*.pdf'))
assert len(files) == 6, len(files)
pages = 0
for path in files:
    with pdfplumber.open(path) as pdf:
        text = '\n'.join(page.extract_text() or '' for page in pdf.pages)
        for required in ['Positionssumme', '6.075,00', '-303,75', '5.771,25', '1.096,54', '6.867,79', 'Projekt-Nachlass', '5 %']:
            assert required in text, (path.name, required)
        assert text.count('Projekt-Nachlass') == 1, path.name
        assert text.count('Werkstattfertigung nach freigegebener Zeichnung.') == 24, path.name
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
        last = len(pdf.pages)
        # Inspect the page containing the financial summary, not an empty trailing page.
        summary_page = next(i + 1 for i, page in enumerate(pdf.pages) if 'Projekt-Nachlass' in (page.extract_text() or ''))
        subprocess.run(['pdftoppm', '-f', str(summary_page), '-l', str(summary_page), '-r', '100', '-singlefile', '-png', str(path), str(render_dir / path.stem)], check=True, capture_output=True)
        print(f'PASS {path.name}: {last} pages, all positions, terms/totals, geometry; summary rendered')
print(f'PASS: 6 native PDFs / {pages} pages. No application data written.')
