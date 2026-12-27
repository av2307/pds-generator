"""Prints where the outer border sits on each page of a PDF, in points."""
import sys
import warnings

warnings.filterwarnings("ignore")
import pymupdf  # noqa: E402


def border(page):
    v, h = [], []
    for d in page.get_drawings():
        r = d["rect"]
        if r.width < 4 and r.height > 5:
            v += [r.x0, r.x1]
        if r.height < 4 and r.width > 5:
            h += [r.y0, r.y1]
    return min(v), min(h), max(v), max(h)


if __name__ == "__main__":
    for page in pymupdf.open(sys.argv[1]):
        x0, y0, x1, y1 = border(page)
        w, h = page.rect.width, page.rect.height
        print(f"page {page.number + 1:2}  left {x0:6.2f}  right {w - x1:6.2f}  top {y0:6.2f}  bottom {h - y1:6.2f}   box {x1 - x0:.1f} x {y1 - y0:.1f}")
