// Reads a filled-in 2026 PDS workbook back into form data.
import JSZip from 'jszip';
import { SheetXml, Styles, parseSharedStrings, siText, unesc } from './ooxml.js';
import { SHEETS, FIELDS, TABLES, EDUCATION, EDU_LEVELS, CHECKS, DETAILS, COUNTRY, cellRef } from './map.js';
import { emptyData, emptyRow, hasContent, normalize, set } from './data.js';
import { signatureBox } from './layout.js';

export class NotAPds extends Error {}

/** The photo and signature, found by the names the Excel writer gives them, and where each signature was moved to. */
async function readPictures(zip, parts, geometry) {
  const found = { photo: null, signature: null, moved: {} };
  const beside = async (path) => Object.fromEntries([...(await zip.file(path.replace(/([^/]+)$/, '_rels/$1.rels'))?.async('string') ?? '')
    .matchAll(/<Relationship [^>]*>/g)].map(([r]) => [/\bId="([^"]*)"/.exec(r)[1], /\bTarget="([^"]*)"/.exec(r)[1].replace(/^\/?(xl\/|\.\.\/)?/, 'xl/')]));
  for (const { id } of SHEETS) {
    const drawing = parts[id] && Object.values(await beside(parts[id])).find((t) => /drawings\/drawing\d+\.xml$/.test(t));
    const xml = drawing && await zip.file(drawing)?.async('string');
    if (!xml) continue;
    const links = await beside(drawing);
    for (const [anchor] of xml.matchAll(/<xdr:(oneCell|twoCell)Anchor[\s\S]*?<\/xdr:\1Anchor>/g)) {
      const name = /<xdr:cNvPr [^>]*\bname="(Photo|Signature)"/.exec(anchor)?.[1].toLowerCase();
      const file = name && zip.file(links[/r:embed="([^"]*)"/.exec(anchor)?.[1]] ?? '');
      const type = file && /\.(png|jpe?g)$/i.exec(file.name)?.[1].toLowerCase();
      if (!type) continue;
      found[name] ??= `data:image/${type === 'png' ? 'png' : 'jpeg'};base64,${await file.async('base64')}`;
      if (name !== 'signature' || id === 'C4' || !geometry) continue;
      const n = (tag) => +new RegExp(`<xdr:${tag}>(-?\\d+)</xdr:${tag}>`).exec(anchor)?.[1];
      const [, cx, cy] = /<a:ext cx="(\d+)" cy="(\d+)"/.exec(anchor) ?? [];
      const { grid } = geometry.sheets[id];
      const spot = (cell, off, edges, sizes) => edges[cell] + (off / 12700 / sizes[cell]) * (edges[cell + 1] - edges[cell]);
      const usual = signatureBox(geometry.sheets, id, cx / cy);
      const by = [spot(n('col') - grid.col, n('colOff'), grid.x, grid.cols) - usual[0], spot(n('row') - grid.row, n('rowOff'), grid.y, grid.rows) - usual[1]];
      if (by.every(Number.isFinite) && by.some((v) => Math.abs(v) > 1.5)) found.moved[id] = by.map((v) => Math.round(v * 10) / 10);
    }
  }
  return found;
}

/** Excel stores 85.20 as 85.2. Ratings, and salaries with centavos, get their two decimals back. */
function numberText(n, type) {
  const two = n.toFixed(2);
  return +two === n && (type === 'rating' || (type === 'money' && n % 1)) ? two : String(n);
}

export async function readXlsx(bytes, countries, geometry) {
  let zip;
  try { zip = await JSZip.loadAsync(bytes); } catch { throw new NotAPds('This file is not an Excel workbook (.xlsx).'); }
  const text = async (p) => (zip.file(p) ? zip.file(p).async('string') : '');
  const workbook = await text('xl/workbook.xml');
  const rels = Object.fromEntries([...(await text('xl/_rels/workbook.xml.rels')).matchAll(/<Relationship [^>]*>/g)].map(([r]) => [
    /\bId="([^"]*)"/.exec(r)[1], /\bTarget="([^"]*)"/.exec(r)[1].replace(/^\/?(xl\/)?/, 'xl/')]));
  const parts = {};
  for (const [s] of workbook.matchAll(/<sheet [^>]*>/g)) {
    parts[unesc(/\bname="([^"]*)"/.exec(s)[1]).split('_')[0].trim()] = rels[/r:id="([^"]*)"/.exec(s)[1]];
  }
  if (!parts.C1 || !parts.C4) throw new NotAPds('This workbook has no C1 to C4 sheets, so it does not look like a PDS.');

  const strings = parseSharedStrings(await text('xl/sharedStrings.xml'));
  const styles = new Styles(await text('xl/styles.xml'));
  const sheets = {};
  for (const s of SHEETS) if (parts[s.id]) sheets[s.id] = new SheetXml(await text(parts[s.id]));

  const raw = (sheet, ref) => {
    const c = sheets[sheet]?.cell(ref);
    if (!c?.body) return null;
    const type = /\bt="(\w+)"/.exec(c.attrs)?.[1];
    if (type === 'inlineStr') return siText(c.body);
    const v = /<v>([\s\S]*?)<\/v>/.exec(c.body)?.[1];
    if (v === undefined) return null;
    if (type === 's') return strings[+v] ?? null;
    if (type === 'b') return v === '1';
    return type === 'str' ? unesc(v) : +v;
  };
  if (!/2026/.test(String(raw('C1', 'A3') ?? ''))) {
    throw new NotAPds('Only CS Form No. 212 Revised 2026 can be read. This workbook is a different version.');
  }

  /** A date as the person sees it in Excel, in dd/mm/yyyy order wherever that is possible. */
  const dateText = (serial, sheet, ref) => {
    const d = new Date(Date.UTC(1899, 11, 30) + Math.floor(serial) * 864e5);
    const [dd, mm] = [d.getUTCDate(), d.getUTCMonth() + 1].map((n) => String(n).padStart(2, '0'));
    const fmt = /numFmtId="(\d+)"/.exec(styles.xfs[sheets[sheet].styleOf(ref)] || '')?.[1];
    // Format 14 follows the PC's own order. On a US-style PC a typed 02/01/2000 is stored as
    // February 1 but still shows (and prints) as 02/01/2000, so keep what is shown.
    return fmt === '14' && +dd <= 12 ? `${mm}/${dd}/${d.getUTCFullYear()}` : `${dd}/${mm}/${d.getUTCFullYear()}`;
  };
  const read = (sheet, ref, type) => {
    const v = raw(sheet, ref);
    if (v === null || typeof v === 'boolean') return '';
    if (typeof v === 'number') return type === 'date' && v > 366 ? dateText(v, sheet, ref) : numberText(v, type);
    const t = v.replace(/\s+/g, ' ').trim();
    return /^n\s*\/\s*a\.?$/i.test(t) ? '' : t;
  };

  const data = emptyData();
  for (const [path, [sheet, cell]] of Object.entries(FIELDS)) set(data, path, read(sheet, cell, path.endsWith('birthDate') ? 'date' : ''));
  for (const [path, t] of Object.entries(TABLES)) {
    const rows = [];
    for (const [i, side] of [t.main, t.cont].entries()) {
      if (!side) continue;
      for (let r = side.from; r <= side.to; r++) {
        const row = emptyRow[path]();
        for (const [key, col] of Object.entries(t.cols)) row[key] = read(side.sheet, cellRef(col[i], r), col[2]);
        if (path === 'work') {
          if (/date|present/i.test(row.to)) Object.assign(row, { to: '', present: true });
          row.gov = /^y/i.test(row.gov) ? 'Y' : /^n/i.test(row.gov) ? 'N' : '';
        }
        if (hasContent(row)) rows.push(row);
      }
    }
    set(data, path, rows);
  }
  const eduRow = (level, sheet, side, r) => {
    const row = emptyRow.education(level);
    for (const [key, col] of Object.entries(EDUCATION.cols)) row[key] = read(sheet, cellRef(col[side], r));
    return row;
  };
  data.education = EDU_LEVELS.map((l) => eduRow(l.id, 'C1', 0, l.row));
  for (let r = EDUCATION.cont.from; r <= EDUCATION.cont.to; r++) {
    const label = read('C8', cellRef(EDUCATION.levelCol, r)).toLowerCase();
    const level = EDU_LEVELS.find((l) => label && l.label.toLowerCase().slice(0, 5) === label.slice(0, 5));
    const row = eduRow(level?.id ?? 'college', 'C8', 1, r);
    if (hasContent(row)) data.education.push(row);
  }

  data.personal.citizenship = '';
  for (const [sheet, cells] of Object.entries(CHECKS)) {
    for (const [cell, [path, value]] of Object.entries(cells)) if (raw(sheet, cell) === true) set(data, path, value);
  }
  for (const [path, [sheet, cell]] of Object.entries(DETAILS)) set(data, path, read(sheet, cell));
  if (data.personal.citizenship === 'dual') data.personal.country = countries[raw(COUNTRY.sheet, COUNTRY.cell) - 1] || '';
  const { res, perm } = data.personal;
  data.personal.permSame = Object.values(res).some(Boolean) && Object.keys(res).every((k) => res[k] === perm[k]);
  Object.assign(data.sign, await readPictures(zip, parts, geometry));
  return normalize(data);
}
