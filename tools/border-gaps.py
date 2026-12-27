"""Lists breaks in the outer border of each page of a PDF."""
import sys
from importlib import import_module

import pymupdf

border = import_module("measure-borders").border
clean = True
for page in pymupdf.open(sys.argv[1]):
    x0, y0, x1, y1 = border(page)
    sides = {"left": [], "right": [], "top": [], "bottom": []}
    for d in page.get_drawings():
        r = d["rect"]
        if r.width < 4 and r.height > 1:
            if r.x0 < x0 + 2.5:
                sides["left"].append((r.y0, r.y1))
            if r.x1 > x1 - 2.5:
                sides["right"].append((r.y0, r.y1))
        if r.height < 4 and r.width > 1:
            if r.y0 < y0 + 2.5:
                sides["top"].append((r.x0, r.x1))
            if r.y1 > y1 - 2.5:
                sides["bottom"].append((r.x0, r.x1))
    for side, spans in sides.items():
        at, end = (y0, y1) if side in ("left", "right") else (x0, x1)
        for a, b in sorted(spans) + [(end, end)]:
            if a - at > 2:
                clean = False
                print(f"page {page.number + 1}: {side} border has a gap from {at:.1f} to {a:.1f}")
            at = max(at, b)
print("no gaps" if clean else "gaps found")
sys.exit(not clean)
