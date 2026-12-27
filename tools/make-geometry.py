"""Works out where each entry cell and tick box sits on the printed form.

    python tools/make-geometry.py <blank.pdf> <ticked.pdf> <excel-geometry.json> <cells.json> [debug.png]

Excel reports cell positions in screen points; the PDF is laid out with printer
metrics. Each column and row edge is therefore snapped to the ruled line that was
actually drawn, and edges without a line are interpolated between their neighbours.
Writes src/assets/{blank.pdf,geometry.json,page-*.png}.
"""
import json
import re
import shutil
import sys
import warnings
from pathlib import Path

warnings.filterwarnings("ignore")
import pymupdf  # noqa: E402

blank_path, ticked_path, excel_path, cells_path, *rest = sys.argv[1:]
assets = Path(__file__).resolve().parent.parent / "src" / "assets"
blank, ticked = pymupdf.open(blank_path), pymupdf.open(ticked_path)
excel = json.loads(Path(excel_path).read_text(encoding="utf-8"))
need = json.loads(Path(cells_path).read_text(encoding="utf-8"))


def split(ref):
    col, row = re.match(r"([A-Z]+)(\d+)", ref).groups()
    n = 0
    for ch in col:
        n = n * 26 + ord(ch) - 64
    return n, int(row)


def lines(page):
    v, h = [], []
    for d in page.get_drawings():
        r = d["rect"]
        if r.width < 3 and r.height > 5:
            v.append((r.x0 + r.x1) / 2)
        if r.height < 3 and r.width > 5:
            h.append((r.y0 + r.y1) / 2)
    return sorted(v), sorted(h)


def snap(edges, drawn, lo, hi, tol):
    """edges: Excel positions; lo/hi: indexes of the print area's outer edges."""
    first, last = drawn[0], drawn[-1]
    scale = (last - first) / (edges[hi] - edges[lo])
    guess = {i: first + (edges[i] - edges[lo]) * scale for i in range(lo, hi + 1)}
    hit = {}
    for i, g in guess.items():
        near = min(drawn, key=lambda d: abs(d - g))
        if abs(near - g) <= tol:
            hit[i] = near
    hit[lo], hit[hi] = first, last
    known = sorted(hit)
    out = {}
    for i in guess:
        if i in hit:
            out[i] = hit[i]
            continue
        a = max(k for k in known if k < i)
        b = min(k for k in known if k > i)
        out[i] = hit[a] + (edges[i] - edges[a]) / (edges[b] - edges[a]) * (hit[b] - hit[a])
    return out, scale


def ticks(i, s):
    """Tick marks: the dark pixels that only the ticked export has, one group per box."""
    z = 4
    m = pymupdf.Matrix(z, z)
    a = blank[i].get_pixmap(matrix=m, colorspace=pymupdf.csGRAY)
    b = ticked[i].get_pixmap(matrix=m, colorspace=pymupdf.csGRAY)
    w = a.width
    sa, sb = a.samples, b.samples
    found = []
    for p, (x, y) in enumerate(zip(sa, sb)):
        if x - y > 90:
            px, py = p % w / z, p // w / z
            for f in found:
                if f[0] - 4 < px < f[2] + 4 and f[1] - 4 < py < f[3] + 4:
                    f[0], f[1], f[2], f[3] = min(f[0], px), min(f[1], py), max(f[2], px), max(f[3], py)
                    break
            else:
                found.append([px, py, px, py])
    return found


out = {}
for i, (name, g) in enumerate(excel.items()):
    sid = name.split("_")[0]
    page = blank[i]
    v, h = lines(page)
    area = need[sid]["area"]
    (c0, r0), (c1, r1) = map(split, area.split(":"))
    # The footer line ("CS FORM 212 ...") may sit below the last ruled line.
    ruled_last = need[sid]["lastRuledRow"]
    X, sx = snap(g["cols"], v, c0 - 1, c1, 4)
    Y, sy = snap(g["rows"], h, r0 - 1 if sid != "C1" else need[sid]["firstRuledRow"] - 1, ruled_last, 2.5)
    merged = {}
    for m in g["merges"]:
        merged[m.split(":")[0]] = m

    def rect(ref):
        rng = ref if ":" in ref else merged.get(ref, ref)
        a, b = (rng.split(":") + [rng])[:2]
        (ca, ra), (cb, rb) = split(a), split(b)
        x, y = X[ca - 1], Y[ra - 1]
        return [round(n, 2) for n in (x, y, X[cb] - x, Y[rb] - y)]

    boxes = {}
    marks = ticks(i, g) if need[sid]["checks"] else []
    for s in g["shapes"]:
        if s["linked"] in need[sid]["checks"]:
            x = X[c0 - 1] + (s["x"] - g["cols"][c0 - 1]) * sx
            y0 = min(Y)
            y = Y[y0] + (s["y"] - g["rows"][y0]) * sy
            cx, cy = x + 7, y + s["h"] * sy / 2
            best = min(marks, key=lambda t: abs((t[0] + t[2]) / 2 - cx) + abs((t[1] + t[3]) / 2 - cy))
            boxes[s["linked"]] = [round(best[0], 2), round(best[1], 2), round(best[2] - best[0], 2), round(best[3] - best[1], 2)]
    if len({tuple(b) for b in boxes.values()}) != len(boxes) or set(boxes) != set(need[sid]["checks"]):
        raise SystemExit(f"{sid}: tick boxes not matched one to one: {boxes}")

    out[sid] = {
        "scale": round(sy, 4),  # row heights are exact, so this is the true print scale
        "cells": {ref: rect(ref) for ref in need[sid]["cells"]},
        "sign": rect(need[sid]["sign"]),
        "checks": boxes,
        # Excel prints nothing below the last row of the print area.
        "floor": round(Y[ruled_last] + (g["rows"][r1] - g["rows"][ruled_last]) * sy, 2),
    }
    # Where each column and row edge prints, beside its size in Excel: turns a spot on the
    # page into a cell and an offset, for placing pictures in the workbook.
    x0, y0 = min(X), min(Y)
    edges_y = [Y[i] for i in sorted(Y)] + [Y[ruled_last] + (g["rows"][i] - g["rows"][ruled_last]) * sy for i in range(ruled_last + 1, r1 + 1)]
    out[sid]["grid"] = {
        "col": x0, "row": y0,
        "x": [round(X[i], 2) for i in sorted(X)], "y": [round(v, 2) for v in edges_y],
        "cols": [round(g["cols"][i + 1] - g["cols"][i], 2) for i in range(x0, max(X))],
        "rows": [round(g["rows"][i + 1] - g["rows"][i], 2) for i in range(y0, y0 + len(edges_y) - 1)],
    }
    if sid == "C1":  # the country list is a control laid over J16:M16, with its arrow at the right
        out[sid]["cells"]["J16"] = rect("J16:M16")
    if sid == "C4":
        s = next(s for s in g["shapes"] if s["name"] == "Text Box 100")
        y0 = min(Y)
        out[sid]["photo"] = [round(n, 2) for n in (
            X[0] + s["x"] * sx, Y[y0] + (s["y"] - g["rows"][y0]) * sy, s["w"] * sx, s["h"] * sy)]
        out[sid]["photoWord"] = [round(n, 2) for n in page.search_for("PHOTO")[-1]]  # x0, y0, x1, y1
    print(sid, "scale", round(sx, 4), round(sy, 4), "ticks", len(boxes))

shutil.copy(blank_path, assets / "blank.pdf")
(assets / "geometry.json").write_text(json.dumps({"page": [612, 936], "sheets": out}, separators=(",", ":")), encoding="utf-8")
for i, sid in enumerate(out):
    blank[i].get_pixmap(dpi=130, colorspace=pymupdf.csRGB).save(assets / f"page-{sid}.png")

if rest:
    sheets = list(out)
    canvas = pymupdf.open()
    for i, sid in enumerate(sheets):
        blank[i].wrap_contents()
        for r in out[sid]["cells"].values():
            blank[i].draw_rect(pymupdf.Rect(r[0] + 1, r[1] + 1, r[0] + r[2] - 1, r[1] + r[3] - 1), color=(1, 0, 0), width=.6)
        for r in out[sid]["checks"].values():
            blank[i].draw_rect(pymupdf.Rect(r[0], r[1], r[0] + r[2], r[1] + r[3]), color=(0, 0, 1), fill=(0, .4, 1), width=.2)
        for r in filter(None, [out[sid]["sign"], out[sid].get("photo")]):
            blank[i].draw_rect(pymupdf.Rect(r[0] + 1, r[1] + 1, r[0] + r[2] - 1, r[1] + r[3] - 1), color=(0, .6, 0), width=1)
    pg = canvas.new_page(width=612 * 4, height=936)
    for k in range(4):
        pg.show_pdf_page(pymupdf.Rect(612 * k, 0, 612 * k + 612, 936), blank, k)
    pg.get_pixmap(dpi=72).save(rest[0])
    pg = canvas.new_page(width=612 * 4, height=936 * 2)
    for k in range(4, len(sheets)):
        c, r = (k - 4) % 4, (k - 4) // 4
        pg.show_pdf_page(pymupdf.Rect(612 * c, 936 * r, 612 * c + 612, 936 * r + 936), blank, k)
    pg.get_pixmap(dpi=60).save(rest[0].replace(".png", "-2.png"))
