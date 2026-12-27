"""Corrects tools/page-fit.json so every sheet's border matches the size of page 1's.

    python tools/fit-pages.py <blank.pdf exported from the current template>

Run make-template, excel-export and this in turn until it reports no change (two or
three rounds: Excel only prints at whole-percent scales, so the first guess can shift).
"""
import json
import sys
from pathlib import Path

import pymupdf

from importlib import import_module

border = import_module("measure-borders").border
path = Path(__file__).with_name("page-fit.json")
fit = json.loads(path.read_text())
WIDTH, HEIGHT = 587.6, 866.4  # page 1's own border, in points
worst = 0
for page, (sheet, f) in zip(pymupdf.open(sys.argv[1]), fit.items()):
    x0, y0, x1, y1 = border(page)
    w, h = x1 - x0, y1 - y0
    worst = max(worst, abs(w - WIDTH), abs(h - HEIGHT))
    print(f"{sheet:4} left {x0:5.1f} right {612 - x1:5.1f} top {y0:5.1f} bottom {936 - y1:6.1f}  box {w:.1f} x {h:.1f}")
    if abs(w - WIDTH) > 0.6:
        f["x"] = round(f["x"] * WIDTH / w, 5)
    if abs(h - HEIGHT) > 0.8:
        f["y"] = round(f["y"] * HEIGHT / h, 5)
path.write_text(json.dumps(fit, indent=1) + "\n")
print(f"largest difference from page 1: {worst:.1f} pt")
