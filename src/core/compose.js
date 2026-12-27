// Turns a person's data into the exact list of things to put on the form.
// Both writers and the preview consume this, so they always agree.
import { FIELDS, TABLES, EDUCATION, EDU_LEVELS, CHECKS, DETAILS, COUNTRY, SIGN, SHEETS, cellRef } from './map.js';
import { get, hasContent, parseNumber } from './data.js';

// Blank means "missing", not "not applicable", so these never become N/A.
export const REQUIRED = {
  'personal.surname': 'Surname',
  'personal.firstName': 'First name',
  'personal.birthDate': 'Date of birth',
  'personal.birthPlace': 'Place of birth',
  'personal.sex': 'Sex at birth',
  'personal.civil': 'Civil status',
  'personal.height': 'Height',
  'personal.weight': 'Weight',
  'personal.res.brgy': 'Barangay (residential)',
  'personal.res.city': 'City or municipality (residential)',
  'personal.res.prov': 'Province (residential)',
  'personal.res.zip': 'ZIP code (residential)',
  'personal.perm.brgy': 'Barangay (permanent)',
  'personal.perm.city': 'City or municipality (permanent)',
  'personal.perm.prov': 'Province (permanent)',
  'personal.perm.zip': 'ZIP code (permanent)',
  'personal.mobile': 'Mobile number',
  'references.0.name': 'Reference 1: name', 'references.0.address': 'Reference 1: address', 'references.0.contact': 'Reference 1: contact',
  'references.1.name': 'Reference 2: name', 'references.1.address': 'Reference 2: address', 'references.1.contact': 'Reference 2: contact',
  'references.2.name': 'Reference 3: name', 'references.2.address': 'Reference 3: address', 'references.2.contact': 'Reference 3: contact',
  'govId.type': 'Government-issued ID',
  'govId.number': 'ID number',
  'govId.issued': 'Date and place of issuance',
};

const peso = new Intl.NumberFormat('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const NUMBER_TEXT = { money: (n) => `₱${peso.format(n)}`, rating: (n) => n.toFixed(2), hours: (n) => n.toFixed(1) };

/** @returns {{items: object[], checks: Record<string,string[]>, country: string, sheets: string[], overflow: object[]}} */
export function compose(data) {
  const { caps, fillNA } = data.options;
  const items = [];
  const used = new Set(['C1', 'C2', 'C3', 'C4']);
  const overflow = [];

  const clean = (v, keepCase) => {
    const t = String(v ?? '').replace(/\s+/g, ' ').trim();
    return caps && !keepCase ? t.toLocaleUpperCase('en-PH') : t;
  };
  const put = (sheet, cell, style, raw, { type, keepCase, na = fillNA, path } = {}) => {
    let text = clean(raw, keepCase);
    if (!text) { if (!na) return; text = 'N/A'; }
    const item = { sheet, cell, style, text, path };
    const n = NUMBER_TEXT[type] ? parseNumber(text) : null;
    if (n !== null) { item.num = n; item.text = NUMBER_TEXT[type](n); }
    items.push(item);
    used.add(sheet);
  };

  for (const [path, [sheet, cell, style, opt = {}]] of Object.entries(FIELDS)) {
    if (path === 'personal.civilOther' && data.personal.civil !== 'other') continue;
    const from = data.personal.permSame ? path.replace('personal.perm.', 'personal.res.') : path;
    put(sheet, cell, style, get(data, from), { keepCase: opt.keepCase, na: fillNA && !opt.optional && !REQUIRED[path], path: from });
  }

  for (const [path, t] of Object.entries(TABLES)) {
    const rows = get(data, path).map((row, i) => ({ row, i })).filter(({ row }) => hasContent(row));
    const slots = [];
    for (const [i, side] of [t.main, t.cont].entries()) {
      if (side) for (let r = side.from; r <= side.to; r++) slots.push([i, side, r]);
    }
    if (rows.length > slots.length) overflow.push({ path, room: slots.length, count: rows.length });
    if (!rows.length && fillNA && t.main) rows.push({ row: {}, i: 0 });
    rows.slice(0, slots.length).forEach(({ row, i: n }, k) => {
      const [i, side, r] = slots[k];
      for (const [key, col] of Object.entries(t.cols)) {
        const value = path === 'work' && key === 'to' && row.present ? 'to date' : row[key];
        put(side.sheet, cellRef(col[i], r), side.style, value, { type: col[2], path: `${path}.${n}.${key}` });
      }
    });
  }

  let next = EDUCATION.cont.from;
  let extra = 0;
  for (const level of EDU_LEVELS) {
    const rows = data.education.map((row, i) => ({ ...row, i })).filter((r) => r.level === level.id);
    const filled = rows.filter(({ i, ...r }) => hasContent(r));
    const [first = { i: rows[0]?.i }, ...more] = filled;
    for (const [key, col] of Object.entries(EDUCATION.cols)) put('C1', cellRef(col[0], level.row), EDUCATION.main.style, first[key], { path: `education.${first.i}.${key}` });
    for (const row of more) {
      extra++;
      if (next > EDUCATION.cont.to) continue;
      put('C8', cellRef(EDUCATION.levelCol, next), EDUCATION.cont.style, level.label);
      for (const [key, col] of Object.entries(EDUCATION.cols)) put('C8', cellRef(col[1], next), EDUCATION.cont.style, row[key], { path: `education.${row.i}.${key}` });
      next++;
    }
  }
  const eduRoom = EDUCATION.cont.to - EDUCATION.cont.from + 1;
  if (extra > eduRoom) overflow.push({ path: 'education', room: eduRoom + EDU_LEVELS.length, count: extra + EDU_LEVELS.length });

  for (const [path, [sheet, cell, style = 'detail']] of Object.entries(DETAILS)) {
    const q = path.split('.').slice(0, 2).join('.');
    if (get(data, `${q}.answer`) === 'yes') put(sheet, cell, style, get(data, path), { na: false, path });
  }

  const dual = data.personal.citizenship === 'dual';
  const checks = {};
  for (const [sheet, cells] of Object.entries(CHECKS)) {
    checks[sheet] = Object.entries(cells)
      .filter(([, [path, value]]) => get(data, path) === value && (path !== 'personal.dualBy' || dual))
      .map(([cell]) => cell);
  }
  const country = dual ? data.personal.country : '';
  if (country) items.push({ sheet: COUNTRY.sheet, cell: COUNTRY.cell, style: 'mid', text: country, control: true, path: 'personal.country' });

  const sheets = SHEETS.map((s) => s.id).filter((id) => used.has(id));
  for (const id of sheets) put(id, SIGN[id][1], 'date', data.sign.date, { na: false, path: 'sign.date' });

  return { items, checks, country, sheets, overflow, moved: data.sign.moved };
}
