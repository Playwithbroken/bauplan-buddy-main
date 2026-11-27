"""Combine already-rendered native PDF pages for visual QA; never alter the PDFs."""
from pathlib import Path
from PIL import Image, ImageDraw

directory = Path(__file__).resolve().parents[1] / "tmp/pdfs/document-template-qa"
pages = sorted(path for path in directory.glob("*.png") if not path.name.startswith("sheet-"))
for offset in range(0, len(pages), 4):
    batch = pages[offset:offset + 4]
    canvas = Image.new("RGB", (2120, 2200), "#e5e7eb")
    drawing = ImageDraw.Draw(canvas)
    for index, path in enumerate(batch):
        page = Image.open(path).convert("RGB")
        x, y = (index % 2) * 1060, (index // 2) * 1100
        drawing.text((x + 12, y + 8), path.name, fill="black")
        canvas.paste(page, (x + (1060 - page.width) // 2, y + 32))
    canvas.save(directory / f"sheet-{offset // 4 + 1:02}.png")
print(f"{len(pages)} rendered pages combined into {(len(pages)+3)//4} visual QA sheets.")
