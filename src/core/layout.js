// Fits text into cells. Sizes are in Excel points so the same answer serves the
// workbook (font size) and the PDF (font size x print scale).
import { STYLES } from './map.js';

// Arial Narrow is Arial drawn at 82% width; Arimo has Arial's metrics.
export const NARROW = 0.82;
const ASCENT = 0.905;
const DESCENT = 0.212;
const LINE = 1.225; // Excel's line pitch for Arial Narrow
const lineRoom = (sz) => sz * 1.15 + 1.6; // height Excel needs per wrapped line before it clips
const PAD_X = 2.5; // Excel's inner cell margin, in points
const INDENT = 10.4; // one step of Excel's own indent, in points (measured from its PDF export)
const SLACK = 1.08; // screen and printer metrics differ slightly between machines
const MIN_SIZE = 4.5;

export function createLayout(geometry, widths) {
  const unknown = widths.advance.M;
  const em = (text) => { let w = 0; for (const ch of text) w += widths.advance[ch] ?? unknown; return w / widths.unitsPerEm; };
  const squeeze = (style) => (style.font === 'Arial Narrow' ? NARROW : 1);

  function wrap(text, room, k) {
    const lines = [];
    let line = '';
    for (const word of text.split(' ')) {
      const joined = line ? `${line} ${word}` : word;
      if (!line || em(joined) * k <= room) line = joined;
      else { lines.push(line); line = word; }
    }
    lines.push(line);
    return lines;
  }

  /** Largest size (stepping down from the style's own) at which the text fits the box. */
  function fit(text, styleId, w, h) {
    const style = STYLES[styleId];
    const k = squeeze(style) * SLACK;
    const room = w - PAD_X * 2 - (style.indent ?? 0) * INDENT;
    for (let sz = style.sz; ; sz -= 0.5) {
      const lines = style.wrap ? wrap(text, room / sz, k) : [text];
      const wide = lines.some((l) => em(l) * k * sz > room);
      // A single line may touch the cell edges, as it does in Excel.
      const tall = lines.length > 1 ? lines.length * lineRoom(sz) > h : sz > h;
      if (!wide && !tall) return { sz, lines, ok: true };
      if (sz <= MIN_SIZE) return { sz, lines, ok: false };
    }
  }

  /** Adds size, lines and page positions to each composed item. */
  function place(items) {
    return items.map((item) => {
      const sheet = geometry.sheets[item.sheet];
      const [x, y, w, h] = sheet.cells[item.cell];
      const s = sheet.scale;
      const style = STYLES[item.style];
      const { sz, lines, ok } = fit(item.text, item.style, w / s, h / s);
      const size = sz * s;
      const k = squeeze(style);
      const pitch = size * LINE;
      const block = pitch * lines.length;
      const top = style.v === 'bottom' ? y + h - block - 0.6 : y + (h - block) / 2;
      const drop = (pitch - (ASCENT + DESCENT) * size) / 2 + ASCENT * size;
      const runs = lines.map((text, i) => {
        const tw = em(text) * k * size;
        const pad = PAD_X * s * 0.8;
        const left = style.h === 'center' ? x + (w - tw) / 2 : style.h === 'right' ? x + w - pad - tw : x + pad + (style.indent ?? 0) * INDENT * s;
        return { text, x: left, y: top + i * pitch + drop, size, k };
      });
      return { ...item, sz, ok, shrunk: sz < style.sz, runs };
    });
  }

  return { place, fit };
}

/** A tick drawn to fill the given box: [x, y] points, top-left origin. */
export function tickPath([x, y, w, h]) {
  return [[x - 0.2, y + h * 0.5], [x + w * 0.35, y + h + 0.1], [x + w + 0.3, y - 0.3]];
}

/** Largest box of the given proportions centred in `box`, inset by `pad`. */
export function contain([x, y, w, h], ratio, pad = 0) {
  const W = w - pad * 2;
  const H = h - pad * 2;
  const iw = Math.min(W, H * ratio);
  const ih = iw / ratio;
  return [x + (w - iw) / 2, y + (h - ih) / 2, iw, ih];
}

const CM = 72 / 2.54;
/** Passport size, 3.5 x 4.5 cm, in points. Always printed at exactly this size. */
export const PHOTO_SIZE = [3.5 * CM, 4.5 * CM];

/** The photo starts at the top of the form's box and runs down over the word PHOTO. */
export function photoBox([x, y, w]) {
  const [pw, ph] = PHOTO_SIZE;
  return [x + (w - pw) / 2, y, pw, ph];
}

/**
 * Where the signature prints on a sheet, in page points. C4 has a box made for signing, so it
 * fits inside. Every other sheet has only a thin strip: there it keeps the same size as on C4 and
 * runs over the lines above and below, as ink would, but never sideways into the labels. It can
 * be moved anywhere inside the printed area, which ends about 5 mm from the paper's edge.
 * `moved` holds how far the person dragged it on each sheet: { C1: [dx, dy], ... }.
 */
export function signatureBox(sheets, id, ratio, moved = {}) {
  const signed = contain(sheets.C4.sign, ratio, 1.5);
  if (id === 'C4') return signed;
  const [x, y, w, h] = sheets[id].sign;
  const width = Math.min(signed[2], w - 6);
  const height = width / ratio;
  const { grid, floor } = sheets[id];
  const [dx, dy] = moved[id] ?? [0, 0];
  const keep = (v, lo, hi) => Math.max(lo, Math.min(v, hi));
  const left = x + (w - width) / 2;
  const top = y + (h - height) / 2;
  return [keep(left + dx, grid.x[0] + 1, grid.x.at(-1) - 1 - width), keep(top + dy, grid.y[0] + 1, floor - 1 - height), width, height];
}
