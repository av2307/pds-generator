// Turns a filled-in copy of the official workbook into a clean, blank template:
// clears every entry, unticks every box, removes traces of whoever filled it in,
// evens out the text styles of the entry cells, and sets every sheet to 8.5 x 13 in.
//
//   node tools/make-template.mjs [workbook.xlsx]
import { readFile, writeFile, readdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import JSZip from 'jszip';
import { SheetXml, Styles, siText, colNum, rowNum } from '../src/core/ooxml.js';
import { SHEETS, STYLES, CHECKS, COUNTRY, LAST_RULED_ROW, allDataCells } from '../src/core/map.js';
import { folioDevmode } from './devmode.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));
let src = process.argv[2];
if (!src) {
  const f = (await readdir(`${root}References`)).find((n) => /^CS Form.*\.xlsx$/i.test(n));
  src = `${root}References/${f}`;
}

const zip = await JSZip.loadAsync(await readFile(src));
const text = (p) => zip.file(p).async('string');
const NUMFMT = { money: '"₱"#,##0.00', rating: '0.00', hours: '0.0' };

const styles = new Styles(await text('xl/styles.xml'));
const sheets = {};
for (const s of SHEETS) sheets[s.id] = new SheetXml(await text(`xl/worksheets/${s.part}.xml`));

// 1. Blank and restyle every entry cell.
for (const { sheet, cell, style, type } of allDataCells()) {
  const ws = sheets[sheet];
  ws.set(cell, null, styles.derive(ws.styleOf(cell), STYLES[style], NUMFMT[type] ?? 49)); // 49 = Text
}

// 1b. Some rows in the reference copy lost their merged cells; restore the form's own pattern.
const range = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => a + i);
const MISSING_MERGES = {
  C1: ['I42:L42', 'M42:N42'],
  C2: ['D43:F43', 'J46:M46'],
  C3: [...range(14, 21).map((r) => `A${r}:D${r}`), ...range(13, 21).map((r) => `I${r}:K${r}`)],
};
for (const [id, refs] of Object.entries(MISSING_MERGES)) {
  const ws = sheets[id];
  ws.tail = ws.tail.replace(/<mergeCells count="\d+">([\s\S]*?)<\/mergeCells>/, (_, body) => {
    const all = [...new Set([...body.match(/<mergeCell [^>]*\/>/g), ...refs.map((r) => `<mergeCell ref="${r}"/>`)])];
    return `<mergeCells count="${all.length}">${all.join('')}</mergeCells>`;
  });
}

// 1c. The official C6 sheet is missing a piece of its left border beside the row 3 note.
{
  const xf = sheets.C6.styleOf('A3');
  const cell = sheets.C6.cell('A3');
  const id = styles.withBorder(xf, '<border><left style="medium"><color indexed="64"/></left><right/><top/><bottom/><diagonal/></border>');
  cell.attrs = cell.attrs.replace(/s="\d+"/, `s="${id}"`);
}

// 2. Untick every box.
for (const [id, cells] of Object.entries(CHECKS)) for (const c of Object.keys(cells)) sheets[id].set(c, false);
sheets[COUNTRY.sheet].set(COUNTRY.cell, COUNTRY.blankIndex);
for (const name of Object.keys(zip.files).filter((n) => /ctrlProps\/.+\.xml$/.test(n))) {
  zip.file(name, (await text(name)).replace(' checked="Checked"', ''));
}
for (const name of Object.keys(zip.files).filter((n) => /vmlDrawing\d+\.vml$/.test(n))) {
  // Byte-for-byte: the VML parts are not reliably UTF-8.
  const raw = await zip.file(name).async('binarystring');
  zip.file(name, raw.replace(/\s*<x:Checked>1<\/x:Checked>/g, ''), { binary: true });
}

// 3. Page setup: Folio, 8.5 x 13 in, one page per sheet, every border where page 1's is.
// The official sheets differ in proportion, so columns and rows are scaled by the factors
// that tools/fit-pages.py worked out from Excel's own output.
const pageFit = JSON.parse(await readFile(`${root}tools/page-fit.json`, 'utf8'));

// Rows on C4 whose printed text was cut off, paid for by the roomy ones (points; sums to zero).
const ROW_SHIFT = { C4: { 41: 5, 48: 3, 51: 5.5, 55: 4, 60: 2, 52: -1.5, 53: -1.5, 54: -1.5, 59: -2.25, 67: -3.75, 68: -9 } };

// Where page 1's border ends, and how far down a sheet may print, in points from the top of the page.
const [BORDER_HEIGHT, BORDER_BOTTOM, PRINT_FLOOR] = [866, 892.3, 921];

function resize(ws, s, { x, y }) {
  const [c0, r0, c1] = [...s.area.split(':').flatMap((r) => [colNum(r), rowNum(r)])];
  const base = +(/defaultColWidth="([\d.]+)"/.exec(ws.head)?.[1] ?? 9.140625);
  const cols = [...(/<cols>([\s\S]*?)<\/cols>/.exec(ws.head)?.[1] ?? '').matchAll(/<col ([^>]*)\/>/g)].flatMap(([, a]) => {
    const n = (k) => +(new RegExp(`\\b${k}="([\\d.]+)"`).exec(a)?.[1] ?? NaN);
    const keep = a.replace(/\b(min|max|width|customWidth)="[^"]*" ?/g, '').trim();
    const [min, max] = [n('min'), n('max')];
    const one = (i) => ({ min: i, max: i, width: n('width') || base, keep });
    const inside = Array.from({ length: Math.max(0, Math.min(max, c1) - min + 1) }, (_, i) => one(min + i));
    return max > c1 ? [...inside, { min: Math.max(min, c1 + 1), max, width: n('width') || base, keep }] : inside;
  });
  for (let c = c0; c <= c1; c++) if (!cols.some((k) => k.min <= c && k.max >= c)) cols.push({ min: c, max: c, width: base, keep: '' });
  cols.sort((a, b) => a.min - b.min);
  // Excel rounds widths to whole pixels (1/7 of a character); carry the remainder across.
  let ideal = 0;
  let used = 0;
  for (const k of cols.filter((c) => c.max <= c1)) {
    ideal += k.width * x;
    k.width = Math.round((ideal - used) * 7) / 7;
    used += k.width;
  }
  const xml = `<cols>${cols.map((k) => `<col min="${k.min}" max="${k.max}" width="${+k.width.toFixed(4)}"${k.keep ? ` ${k.keep}` : ''} customWidth="1"/>`).join('')}</cols>`;
  ws.head = /<cols>/.test(ws.head) ? ws.head.replace(/<cols>[\s\S]*?<\/cols>/, xml) : ws.head.replace('<sheetData>', `${xml}<sheetData>`);

  // Rounded to Excel's 0.75 pt steps, carrying the remainder so the total stays exact.
  let want = 0;
  let given = 0;
  for (const row of ws.rows) {
    if (row.n < r0 || row.n > LAST_RULED_ROW[s.id] || /hidden="1"/.test(row.attrs)) continue;
    want += (+(/\bht="([\d.]+)"/.exec(row.attrs)?.[1] ?? 12.75) + (ROW_SHIFT[s.id]?.[row.n] ?? 0)) * y;
    const ht = Math.round((want - given) / 0.75) * 0.75;
    given += ht;
    row.attrs = `${row.attrs.replace(/ ?\b(ht|customHeight)="[^"]*"/g, '').trim()} ht="${ht}" customHeight="1"`;
  }

  // Blank room under the footer line, down to about 5 mm from the paper's edge. Excel cuts off
  // anything outside its print area, and people sign past the box.
  const last = rowNum(s.area.split(':')[1]);
  if (s.id === 'C4') return;
  const perPoint = BORDER_HEIGHT / given; // printed points per point of row height
  const footer = last - 1 > LAST_RULED_ROW[s.id] ? +(/\bht="([\d.]+)"/.exec(ws.byRow.get(last - 1)?.attrs)?.[1] ?? 12.75) : 0;
  const room = Math.floor((PRINT_FLOOR - BORDER_BOTTOM - footer * perPoint) / perPoint / 0.75) * 0.75;
  let row = ws.byRow.get(last);
  if (!row) {
    row = { n: last, attrs: `r="${last}"`, cells: new Map() };
    ws.byRow.set(last, row);
    ws.rows.push(row);
    ws.rows.sort((a, b) => a.n - b.n);
  }
  row.attrs = `${row.attrs.replace(/ ?\b(ht|customHeight)="[^"]*"/g, '').trim()} ht="${room}" customHeight="1"`;
}

for (const s of SHEETS) {
  const ws = sheets[s.id];
  ws.head = ws.head
    .replace(/topLeftCell="[^"]*" ?/g, '')
    .replace(/ tabSelected="1"/, '')
    .replace(/<selection [^>]*\/>/g, '<selection activeCell="A1" sqref="A1"/>');
  if (s.id === 'C1') ws.head = ws.head.replace('<sheetView ', '<sheetView tabSelected="1" ');
  if (!ws.head.includes('fitToPage="1"')) {
    const attrs = /<sheetPr([^>]*)\/>/.exec(ws.head)?.[1] ?? '';
    ws.head = ws.head.replace(/<sheetPr[^>]*\/>/, '')
      .replace('<dimension', `<sheetPr${attrs}><pageSetUpPr fitToPage="1"/></sheetPr><dimension`);
  }
  // The last <pageSetup> is the sheet's own; earlier ones belong to saved custom views.
  const at = ws.tail.lastIndexOf('<pageSetup ');
  const end = ws.tail.indexOf('/>', at) + 2;
  const rid = /r:id="(\w+)"/.exec(ws.tail.slice(at, end))[1];
  ws.tail = `${ws.tail.slice(0, at)}<pageSetup paperSize="14" orientation="portrait" r:id="${rid}"/>${ws.tail.slice(end)}`;
  // Identical margins, centred across the page. Any print options come right before the margins.
  const m = ws.tail.lastIndexOf('<pageMargins ');
  const own = ws.tail.slice(0, m).replace(/<printOptions [^>]*\/>$/, '');
  ws.tail = `${own}<printOptions horizontalCentered="1"/><pageMargins left="0.16" right="0.16" top="0.36" bottom="0.12" header="0.12" footer="0.12"/>${ws.tail.slice(ws.tail.indexOf('/>', m) + 2)}`;
  resize(ws, s, pageFit[s.id]);
}
for (const name of Object.keys(zip.files).filter((n) => /printerSettings\d+\.bin$/.test(n))) {
  zip.file(name, folioDevmode());
}

// 4. Remove traces of the person who filled in the copy.
{
  const relsPath = 'xl/worksheets/_rels/sheet1.xml.rels';
  let rels = await text(relsPath);
  for (const [rel, id] of [...rels.matchAll(/<Relationship Id="(\w+)"[^>]*Target="mailto:[^>]*>/g)].map((m) => [m[0], m[1]])) {
    rels = rels.replace(rel, '');
    sheets.C1.tail = sheets.C1.tail.replace(new RegExp(`<hyperlink [^>]*r:id="${id}"[^>]*/>`), '');
  }
  zip.file(relsPath, rels);
}
const used = new Set();
for (const ws of Object.values(sheets)) {
  for (const r of ws.rows) for (const c of r.cells.values()) if (/t="s"/.test(c.attrs)) used.add(+/<v>(\d+)<\/v>/.exec(c.body)[1]);
}
const dropped = [];
let n = -1;
zip.file('xl/sharedStrings.xml', (await text('xl/sharedStrings.xml')).replace(/<si\s*\/>|<si>[\s\S]*?<\/si>/g, (si) => {
  if (used.has(++n)) return si;
  dropped.push(siText(si));
  return '<si><t/></si>';
}));
zip.file('xl/workbook.xml', (await text('xl/workbook.xml'))
  .replace(/<mc:AlternateContent[\s\S]*?<\/mc:AlternateContent>/, '')
  .replace(/ activeTab="\d+"/, '')
  .replace(/(<customWorkbookView name=")[^"]*/g, '$1Personal View')
  // C8 had no print area, so it printed the blank strip above its border.
  .replace(/(?=<definedName name="_xlnm\.Print_Area" localSheetId="8">)/, '<definedName name="_xlnm.Print_Area" localSheetId="7">C8</definedName>')
  .replace(/(<definedName name="_xlnm\.Print_Area" localSheetId="(\d+)">)[^<]*/g, (_, open, i) => {
    const { name, area } = SHEETS[+i];
    return `${open}'${name.replace('&', '&amp;')}'!${area.replace(/([A-Z]+)(\d+)/g, '$$$1$$$2')}`;
  }));
zip.file('docProps/core.xml', (await text('docProps/core.xml'))
  .replace(/<cp:lastModifiedBy>[\s\S]*?<\/cp:lastModifiedBy>/, '<cp:lastModifiedBy></cp:lastModifiedBy>')
  .replace(/<cp:lastPrinted>[\s\S]*?<\/cp:lastPrinted>/, ''));

for (const s of SHEETS) zip.file(`xl/worksheets/${s.part}.xml`, sheets[s.id].toString());
zip.file('xl/styles.xml', styles.toString());
await writeFile(`${root}src/assets/template.xlsx`, await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE', compressionOptions: { level: 9 } }));

// The country list, in drop-down order.
const strings = (await text('xl/sharedStrings.xml')).match(/<si\s*\/>|<si>[\s\S]*?<\/si>/g).map(siText);
const countries = [];
for (let r = 11; r <= 217; r++) {
  const c = sheets.C1.cell(`Q${r}`);
  const v = c && /<v>(\d+)<\/v>/.exec(c.body);
  countries.push(v ? strings[+v[1]].replace(/\u00a0/g, ' ').trim() : '');
}
await writeFile(`${root}src/assets/countries.json`, JSON.stringify(countries));
console.log(`template.xlsx written; ${dropped.filter(Boolean).length} leftover strings removed`);
