import test from 'node:test';
import assert from 'node:assert/strict';
import JSZip from 'jszip';
import { PDFDocument } from 'pdf-lib';
import { sample } from './sample.js';
import { emptyData, normalize, parseDate, parseNumber, typeDate, tidyDate, toIso, fromIso, dateInWords } from '../src/core/data.js';
import { compose } from '../src/core/compose.js';
import { allDataCells, SHEETS, TABLES, DETAILS, SIGN } from '../src/core/map.js';
import { SheetXml, Styles } from '../src/core/ooxml.js';
import { readXlsx, NotAPds } from '../src/core/import.js';
import { photoBox, signatureBox } from '../src/core/layout.js';
import { C4_PICTURE_SCALE } from '../src/core/xlsx.js';
import { generate, geometry, countries, layout, template, blank } from './helpers.mjs';

const at = (plan, sheet, cell) => plan.items.find((i) => i.sheet === sheet && i.cell === cell)?.text;
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');

/** Every table filled to its last row, with long text throughout. */
export function fullData() {
  const d = sample();
  const long = 'Department of the Interior and Local Government - Regional Office for the National Capital Region';
  for (const [path, t] of Object.entries(TABLES)) {
    const count = [t.main, t.cont].filter(Boolean).reduce((n, s) => n + s.to - s.from + 1, 0);
    const rows = Array.from({ length: count }, (_, i) => Object.fromEntries(Object.entries(t.cols).map(([k, c]) => [
      k, c[2] === 'date' ? '30/11/2001' : c[2] ? String(i + 1) : k === 'gov' ? 'Y' : k === 'grade' ? '15-1' : `${i + 1} ${long}`])));
    if (path.startsWith('family.')) d.family[path.slice(7)] = rows; else d[path] = rows;
  }
  for (let i = 0; i < 37; i++) d.education.push({ level: 'graduate', school: long, course: `Course ${i}`, from: '2000', to: '2002', units: '', year: '2002', honors: '' });
  for (const q of Object.values(d.questions)) { q.answer = 'yes'; q.details = long; if ('status' in q) { q.dateFiled = '01/01/2020'; q.status = 'Dismissed'; } }
  Object.assign(d.personal, { citizenship: 'dual', dualBy: 'naturalization', country: 'Japan', civil: 'other', civilOther: 'Annulled' });
  d.sign.date = '27/12/2026';
  return normalize(d);
}

test('every entry cell has a printed position and exists in the template', async () => {
  for (const { sheet, cell } of allDataCells()) assert.ok(geometry.sheets[sheet].cells[cell]?.every((n) => n > 0), `${sheet}!${cell}`);
});

test('blank optional entries become N/A, blank required entries stay blank', () => {
  const plan = compose(emptyData());
  assert.equal(at(plan, 'C1', 'D10'), undefined); // surname
  assert.equal(at(plan, 'C1', 'D27'), 'N/A'); // UMID
  assert.equal(at(plan, 'C2', 'A5'), 'N/A'); // first eligibility row only
  assert.equal(at(plan, 'C2', 'A6'), undefined);
  assert.deepEqual(plan.sheets, ['C1', 'C2', 'C3', 'C4']);
  const off = emptyData(); off.options.fillNA = false;
  assert.equal(compose(off).items.length, 0);
});

test('capital letters follow the option, but e-mail keeps its case', () => {
  const d = sample();
  assert.equal(at(compose(d), 'C1', 'D12'), 'PEÑAFLOR');
  assert.equal(at(compose(d), 'C1', 'I34'), 'juan@example.com');
  d.options.caps = false;
  assert.equal(at(compose(d), 'C1', 'D12'), 'Peñaflor');
});

test('numbers, current job and same address', () => {
  const plan = compose(sample());
  assert.equal(at(plan, 'C2', 'J18'), '₱39,672.00');
  assert.equal(at(plan, 'C2', 'C18'), 'TO DATE');
  assert.equal(at(plan, 'C1', 'I29'), 'QUEZON CITY');
  assert.equal(at(plan, 'C4', 'I29'), 'END OF CONTRACT');
  assert.equal(at(plan, 'C4', 'I25'), undefined); // answered No
});

test('extra rows continue on the right sheet, and too many are reported', () => {
  const d = sample();
  d.work = Array.from({ length: 61 }, (_, i) => ({ ...d.work[1], position: `Job ${i + 1}` }));
  d.education.push({ ...d.education[3], course: 'Second degree' });
  const plan = compose(normalize(d));
  assert.equal(at(plan, 'C2', 'D44'), 'JOB 27');
  assert.equal(at(plan, 'C6', 'D7'), 'JOB 28');
  assert.equal(at(plan, 'C8', 'G6'), 'SECOND DEGREE');
  assert.equal(at(plan, 'C8', 'A6'), 'COLLEGE');
  assert.deepEqual(plan.overflow, [{ path: 'work', room: 60, count: 61 }]);
  assert.deepEqual(plan.sheets, ['C1', 'C2', 'C3', 'C4', 'C6', 'C8']);
});

test('text always stays inside its cell', () => {
  const placed = layout.place(compose(fullData()).items);
  for (const p of placed.filter((x) => x.ok)) {
    const [x, y, w, h] = geometry.sheets[p.sheet].cells[p.cell];
    for (const r of p.runs) assert.ok(r.x >= x - 0.5 && r.y <= y + h + 1.5 && r.y - r.size * 0.72 >= y - 1.5, `${p.sheet}!${p.cell} ${r.text}`);
  }
});

test('left-aligned entries stand clear of the line beside them, in the PDF and in Excel', async () => {
  const { placed, xlsx } = await generate(sample());
  const zip = await JSZip.loadAsync(xlsx);
  const styles = new Styles(await zip.file('xl/styles.xml').async('string'));
  const ws = new SheetXml(await zip.file('xl/worksheets/sheet1.xml').async('string'));
  const beside = placed.filter((i) => ['name', 'nameWrap'].includes(i.style));
  assert.equal(beside.length, 16);
  for (const i of beside) {
    const gap = i.runs[0].x - geometry.sheets.C1.cells[i.cell][0];
    assert.ok(gap > 9 && gap < 10.5, `${i.cell}: ${gap.toFixed(1)} pt`);
    assert.match(styles.xfs[ws.styleOf(i.cell)], /horizontal="left"[^>]* indent="1"/, i.cell);
  }
});

test('PDF: 8.5 x 13 in on every page, only the sheets in use', async () => {
  const pages = async (d) => (await PDFDocument.load((await generate(d)).pdf)).getPages().map((p) => [p.getWidth(), p.getHeight()]);
  assert.deepEqual(await pages(sample()), Array(4).fill([612, 936]));
  assert.deepEqual(await pages(fullData()), Array(11).fill([612, 936]));
});

test('Excel: Folio paper on every sheet, controls kept, and it reads back the same', async () => {
  for (const d of [sample(), fullData()]) {
    d.options.caps = false;
    const { xlsx } = await generate(d);
    const zip = await JSZip.loadAsync(xlsx);
    for (let i = 1; i <= 11; i++) assert.match(await zip.file(`xl/worksheets/sheet${i}.xml`).async('string'), /<pageSetup paperSize="14" orientation="portrait"/);
    assert.equal(Object.keys(zip.files).filter((n) => /ctrlProp\d+\.xml$/.test(n)).length, 37);
    const back = await readXlsx(xlsx, countries);
    d.sign.date = '';
    if (d.personal.permSame) d.personal.perm = { ...d.personal.res };
    assert.deepEqual(back, normalize({ ...d, options: back.options }));
  }
});

test('ratings and salaries always have two decimals: box, PDF and Excel', async () => {
  const typed = [['85.2', '25000'], ['90', '₱1234567.5'], ['85.205', 'PHP 30,100.129'], ['75.', '500.'], ['Passed', '1,000 per day'], ['', '']];
  const boxes = [['85.20', '25,000.00'], ['90.00', '1,234,567.50'], ['85.21', '30,100.13'], ['75.00', '500.00'], ['Passed', '1,000 per day'], ['', '']];
  const printed = [['85.20', '₱25,000.00'], ['90.00', '₱1,234,567.50'], ['85.21', '₱30,100.13'], ['75.00', '₱500.00'], ['Passed', '1,000 per day'], ['N/A', 'N/A']];
  const d = sample();
  d.options.caps = false;
  // Long enough to run on to the extra sheets, so that those cells are checked as well.
  const many = (list, n) => Array.from({ length: n }, (_, i) => list[i % list.length]);
  d.eligibility = many(typed, 18).map(([rating], i) => ({ ...d.eligibility[0], title: `Exam ${i}`, rating }));
  d.work = many(typed, 48).map(([, salary], i) => ({ ...d.work[0], title: `Job ${i}`, salary }));
  const { plan, xlsx } = await generate(d);

  const zip = await JSZip.loadAsync(xlsx);
  const styles = new Styles(await zip.file('xl/styles.xml').async('string'));
  const code = (xf) => { const id = /numFmtId="(\d+)"/.exec(xf)[1]; return id === '2' ? '0.00' : /formatCode="([^"]*)"/.exec(styles.numFmts.find((f) => f.includes(`numFmtId="${id}"`)))[1]; };
  for (const [path, key, col] of [['eligibility', 'rating', 0], ['work', 'salary', 1]]) {
    const t = TABLES[path];
    const cells = [t.main, t.cont].flatMap((s, i) => Array.from({ length: s.to - s.from + 1 }, (_, r) => [s.sheet, `${t.cols[key][i]}${s.from + r}`]));
    const used = cells.slice(0, d[path].length);
    assert.ok(new Set(used.map(([s]) => s)).size === 2, 'reaches the extra sheet');
    for (const [i, [sheet, cell]] of used.entries()) {
      const want = printed[i % printed.length][col];
      assert.equal(at(plan, sheet, cell), want);
      const ws = new SheetXml(await zip.file(`xl/worksheets/${SHEETS.find((s) => s.id === sheet).part}.xml`).async('string'));
      if (!/^₱?[\d,]+\.\d\d$/.test(want)) continue;
      assert.match(code(styles.xfs[ws.styleOf(cell)]), /0\.00$/, `${sheet}!${cell} shows two decimals`);
      assert.equal(+/<v>([^<]*)<\/v>/.exec(ws.cell(cell).body)[1], +want.replace(/[₱,]/g, ''), `${sheet}!${cell} stores what it shows`);
    }
  }
  const back = await readXlsx(xlsx, countries);
  assert.deepEqual(back.eligibility.map((r) => r.rating), many(boxes, 18).map(([r]) => r));
  assert.deepEqual(back.work.map((r) => r.salary), many(boxes, 48).map(([, s]) => s));
  assert.deepEqual(normalize(d).work.map((r) => r.salary), many(boxes, 48).map(([, s]) => s));
});

test('Excel: pictures are added with valid references', async () => {
  const { xlsx, pdf } = await generate(fullData(), { signature: { bytes: png, type: 'image/png', width: 1, height: 1 }, photo: { bytes: png, type: 'image/png', width: 1, height: 1 } });
  const zip = await JSZip.loadAsync(xlsx);
  const ct = await zip.file('[Content_Types].xml').async('string');
  let pics = 0;
  for (const n of Object.keys(zip.files).filter((f) => /drawings\/drawing\d+\.xml$/.test(f))) {
    assert.ok(ct.includes(`/${n}`), n);
    const xml = await zip.file(n).async('string');
    const rels = await zip.file(n.replace('drawings/', 'drawings/_rels/') + '.rels')?.async('string');
    for (const [, id] of xml.matchAll(/r:embed="(\w+)"/g)) { pics++; assert.ok(rels.includes(`Id="${id}"`)); }
  }
  assert.equal(pics, Object.keys(SIGN).length + 1);
  assert.ok(pdf.length > 0);
});

test('photo: always 3.5 x 4.5 cm, covering the word PHOTO, never stretched by cells', async () => {
  const [x, y, w, h] = photoBox(geometry.sheets.C4.photo);
  assert.deepEqual([w, h].map((n) => +(n / 72 * 2.54).toFixed(3)), [3.5, 4.5]);
  const word = geometry.sheets.C4.photoWord;
  assert.ok(y + h > word[3] && y + h < word[3] + 12, 'reaches past the word PHOTO but not the thumbmark box');
  assert.ok(x < word[0] && x + w > word[2]);
  const { xlsx } = await generate(sample(), { photo: { bytes: png, type: 'image/png', width: 350, height: 450 } });
  const zip = await JSZip.loadAsync(xlsx);
  const xml = await zip.file('xl/drawings/drawing2.xml').async('string');
  assert.ok(!xml.includes('Text Box 100'));
  const anchor = xml.split('<xdr:oneCellAnchor>').find((part) => part.includes('name="Photo"'));
  const [, cx, cy] = /<xdr:ext cx="(\d+)" cy="(\d+)"\/>/.exec(anchor);
  assert.ok(Math.abs(cx / cy - 3.5 / 4.5) < 0.001);
  assert.ok(Math.abs((cx / 360000) * C4_PICTURE_SCALE - 3.5) < 0.01);
});

test('signature: one natural size on every page, inside the box only on the last', () => {
  const inside = ([a, b, c, d], [x, y, w, h]) => a >= x && b >= y && a + c <= x + w && b + d <= y + h;
  for (const ratio of [0.7, 1.5, 3, 6]) {
    const last = signatureBox(geometry.sheets, 'C4', ratio);
    assert.ok(inside(last, geometry.sheets.C4.sign));
    for (const id of Object.keys(SIGN)) {
      const [x, y, w, h] = signatureBox(geometry.sheets, id, ratio);
      const [bx, , bw] = geometry.sheets[id].sign;
      assert.ok(Math.abs(w / h - ratio) < 0.001, 'keeps its shape');
      assert.ok(x >= bx && x + w <= bx + bw, `${id} stays off the labels`);
      assert.ok(w === last[2] || w >= bw - 6.01, `${id} matches the last page unless the strip is narrower`);
      assert.ok(y > 0 && y + h < geometry.sheets[id].floor, `${id} stays where Excel still prints`);
    }
  }
});

test('signature: can be moved on any page but the last, and never off the printed form', async () => {
  const at = (id, by) => signatureBox(geometry.sheets, id, 0.7, by && { [id]: by });
  for (const id of Object.keys(SIGN)) {
    const [x, y, w, h] = at(id);
    if (id === 'C4') { assert.deepEqual(at(id, [50, -50]), [x, y, w, h]); continue; }
    const [mx, my] = at(id, [20, -40]);
    assert.ok(Math.abs(mx - x - 20) < 0.01 && Math.abs(my - y + 40) < 0.01, id);
    const { grid, floor } = geometry.sheets[id];
    for (const far of [[-9999, -9999], [9999, 9999]]) {
      const b = at(id, far);
      assert.ok(b[0] >= grid.x[0] && b[1] >= grid.y[0] && b[0] + b[2] <= grid.x.at(-1) && b[1] + b[3] <= floor, `${id} kept on the form`);
    }
  }
  assert.deepEqual(normalize({ sign: { moved: { C1: [5, 6], C4: [1, 1], C2: ['a', 2], C12: [1, 1], C3: [1], C11: [0, NaN] } } }).sign.moved, { C1: [5, 6] });
  const d = sample();
  d.sign.moved = { C1: [100, -300] };
  const { xlsx } = await generate(d, { signature: { bytes: png, type: 'image/png', width: 70, height: 100 } });
  const xml = await (await JSZip.loadAsync(xlsx)).file('xl/drawings/drawing1.xml').async('string');
  const [, col, row] = /<xdr:col>(\d+)<\/xdr:col>[\s\S]*?<xdr:row>(\d+)<\/xdr:row>/.exec(xml.split('<xdr:oneCellAnchor>').find((p) => p.includes('name="Signature"')));
  const { grid } = geometry.sheets.C1;
  const [x, y] = signatureBox(geometry.sheets, 'C1', 0.7, d.sign.moved);
  assert.ok(grid.x[+col - grid.col] <= x && grid.x[+col - grid.col + 1] > x && grid.y[+row - grid.row] <= y && grid.y[+row - grid.row + 1] > y);
});

test('Excel: every entry is stored as ordinary shared text', async () => {
  const zip = await JSZip.loadAsync((await generate(sample())).xlsx);
  for (let i = 1; i <= 11; i++) assert.doesNotMatch(await zip.file(`xl/worksheets/sheet${i}.xml`).async('string'), /inlineStr/);
  assert.match(await zip.file('xl/sharedStrings.xml').async('string'), /DELA CRUZ[\s\S]*<\/sst>$/);
});

test('the photo, signature and its position come back from the Excel file', async () => {
  const d = sample();
  d.sign.moved = { C1: [100, -300], C3: [-20, 9] };
  const { xlsx } = await generate(d, { signature: { bytes: png, type: 'image/png', width: 70, height: 100 }, photo: { bytes: png, type: 'image/png', width: 350, height: 450 } });
  const { sign } = await readXlsx(xlsx, countries, geometry);
  const url = `data:image/png;base64,${png.toString('base64')}`;
  assert.equal(sign.photo, url);
  assert.equal(sign.signature, url);
  assert.deepEqual(Object.keys(sign.moved), ['C1', 'C3']);
  for (const id of ['C1', 'C3']) for (const k of [0, 1]) assert.ok(Math.abs(sign.moved[id][k] - d.sign.moved[id][k]) < 0.5, `${id} ${sign.moved[id]}`);
  const plain = await readXlsx((await generate(sample())).xlsx, countries, geometry);
  assert.deepEqual([plain.sign.photo, plain.sign.signature, plain.sign.moved], [null, null, {}]);
});

test('other files are refused with a clear reason', async () => {
  await assert.rejects(readXlsx(Buffer.from('hello'), countries), NotAPds);
  await assert.rejects(readXlsx(await new JSZip().file('a', 'b').generateAsync({ type: 'nodebuffer' }), countries), NotAPds);
});

test('saved data is cleaned on load', () => {
  const d = normalize({ personal: { surname: 'X', evil: 1, res: null }, work: [{ position: 'A', present: 'yes' }, 7], education: 'no', sign: { photo: 'javascript:alert(1)' } });
  assert.equal(d.personal.surname, 'X');
  assert.equal(d.personal.evil, undefined);
  assert.equal(d.personal.res.city, '');
  assert.equal(d.work.length, 1);
  assert.equal(d.work[0].present, false);
  assert.equal(d.education.length, 5);
  assert.equal(d.sign.photo, null);
});

test('dates and numbers', () => {
  assert.ok(parseDate('29/02/2024'));
  for (const bad of ['29/02/2023', '2024-01-01', '1/1/2024', '31/04/2024', '']) assert.equal(parseDate(bad), null);
  assert.equal(parseNumber('₱12,345.00'), 12345);
  assert.equal(parseNumber('P 1,000'), 1000);
  assert.equal(parseNumber('90.50%'), 90.5);
  assert.equal(parseNumber('N/A'), null);
});

test('dates typed or picked always end up day first', () => {
  const typed = (keys) => [...keys].reduce((v, ch) => typeDate(v + ch), '');
  assert.equal(typed('07052015'), '07/05/2015');
  assert.equal(typed('7/5/2015'), '07/05/2015');
  assert.equal(typed('N/A'), 'N/A');
  assert.equal(typeDate('2015-05-07'), '07/05/2015'); // pasted year first
  for (const s of ['7/5/2015', '07-05-2015', '7.5.2015', '2015-05-07']) assert.equal(tidyDate(s), '07/05/2015');
  assert.equal(fromIso('2015-05-07'), '07/05/2015');
  assert.equal(toIso('07/05/2015'), '2015-05-07');
  assert.equal(toIso('31/02/2019'), '');
  assert.equal(dateInWords('07/05/2015'), '7 May 2015');
  assert.equal(dateInWords('N/A'), '');
});

test('every page has the same border as page 1', async () => {
  const corner = (id) => { const { sign, cells } = geometry.sheets[id]; return [Math.min(...Object.values(cells).map((c) => c[0])), sign[1] + sign[3]]; };
  const right = (id) => Math.max(...Object.values(geometry.sheets[id].cells).map((c) => c[0] + c[2]));
  for (const id of ['C2', 'C3', 'C5', 'C6', 'C7', 'C8', 'C9', 'C10', 'C11']) {
    assert.ok(Math.abs(right(id) - right('C1')) < 1.5, `${id} right edge ${right(id)} vs ${right('C1')}`);
    if (!['C3'].includes(id)) assert.ok(Math.abs(corner(id)[1] - corner('C1')[1]) < 1.5, `${id} bottom`);
  }
  const zip = await JSZip.loadAsync(template);
  for (let i = 1; i <= 11; i++) {
    const xml = await zip.file(`xl/worksheets/sheet${i}.xml`).async('string');
    assert.match(xml.slice(xml.lastIndexOf('<printOptions')), /^<printOptions horizontalCentered="1"\/><pageMargins left="0.16" right="0.16" top="0.36" bottom="0.12"/);
  }
});

test('the published template carries no trace of a real person', async () => {
  const zip = await JSZip.loadAsync(template);
  const { items } = { items: allDataCells() };
  const { SheetXml } = await import('../src/core/ooxml.js');
  const { SHEETS } = await import('../src/core/map.js');
  for (const s of SHEETS) {
    const ws = new SheetXml(await zip.file(`xl/worksheets/${s.part}.xml`).async('string'));
    for (const i of items.filter((x) => x.sheet === s.id)) assert.equal(ws.cell(i.cell).body, '', `${i.sheet}!${i.cell}`);
  }
  for (const n of Object.keys(zip.files).filter((f) => /\.(xml|rels|vml)$/.test(f))) assert.doesNotMatch(await zip.file(n).async('string'), /mailto:|absPath|[A-Z]:\\/i, n);
  assert.match(await zip.file('docProps/core.xml').async('string'), /<cp:lastModifiedBy><\/cp:lastModifiedBy>/);
  assert.doesNotMatch(await zip.file('xl/workbook.xml').async('string'), /customWorkbookView name="(?!Personal View")/);
  const pdf = await PDFDocument.load(blank, { updateMetadata: false });
  assert.ok(!pdf.getAuthor() || /civil service/i.test(pdf.getAuthor()), pdf.getAuthor());
  assert.ok(Object.keys(DETAILS).length > 0);
});
