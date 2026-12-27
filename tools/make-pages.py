"""Draws the viewer's page backgrounds from the blank PDF, as lines and letter shapes.

    python tools/make-pages.py

They stay as sharp as the PDF at any zoom. Writes src/assets/page-*.svg.
"""
import json
import re
import warnings
from pathlib import Path

warnings.filterwarnings("ignore")
import pymupdf  # noqa: E402

assets = Path(__file__).resolve().parent.parent / "src" / "assets"
sheets = json.loads((assets / "geometry.json").read_text(encoding="utf-8"))["sheets"]
pdf = pymupdf.open(assets / "blank.pdf")
assert len(pdf) == len(sheets), "one PDF page for each sheet"
for page, sid in zip(pdf, sheets):
    svg = page.get_svg_image(text_as_path=True)
    svg = re.sub(r' data-text="[^"]*"', "", svg)  # only names the letters; nothing is drawn from it
    svg = re.sub(r">\s+<", "><", svg)
    (assets / f"page-{sid}.svg").write_text(svg, encoding="utf-8", newline="\n")
    print(sid, len(svg) // 1024, "KB")
