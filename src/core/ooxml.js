// Small, targeted edits on the workbook's XML. The official form relies on
// form-control tick boxes that spreadsheet libraries drop on save, so the
// original parts are edited in place and everything else is left untouched.

const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  // Control characters are not legal in XML 1.0.
  .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '');

export const unesc = (s) => s
  .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
  .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(+d))
  .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');

export function colNum(ref) {
  let n = 0;
  for (const ch of ref.match(/^[A-Z]+/)[0]) n = n * 26 + ch.charCodeAt(0) - 64;
  return n;
}
export const rowNum = (ref) => +ref.match(/\d+$/)[0];

const CELL = /<c r="([A-Z]+\d+)"([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g;

/** A worksheet whose cells can be read and replaced by reference. */
export class SheetXml {
  constructor(xml, strings = null) {
    this.strings = strings;
    const a = xml.indexOf('<sheetData>') + '<sheetData>'.length;
    const b = xml.indexOf('</sheetData>');
    this.head = xml.slice(0, a);
    this.tail = xml.slice(b);
    this.rows = [];
    for (const m of xml.slice(a, b).matchAll(/<row ([^>]*?)(?:\/>|>([\s\S]*?)<\/row>)/g)) {
      const cells = new Map();
      for (const c of (m[2] || '').matchAll(CELL)) cells.set(c[1], { attrs: c[2], body: c[3] || '' });
      this.rows.push({ n: +/\br="(\d+)"/.exec(m[1])[1], attrs: m[1], cells });
    }
    this.byRow = new Map(this.rows.map((r) => [r.n, r]));
  }

  cell(ref) {
    return this.byRow.get(rowNum(ref))?.cells.get(ref);
  }

  styleOf(ref) {
    return +(/\bs="(\d+)"/.exec(this.cell(ref)?.attrs || '')?.[1] ?? 0);
  }

  /** value: string | number | boolean | null (blank) */
  set(ref, value, style = this.styleOf(ref)) {
    const row = this.byRow.get(rowNum(ref));
    if (!row) throw new Error(`Template has no row for ${ref}`);
    let attrs = ` s="${style}"`;
    let body = '';
    if (typeof value === 'number') body = `<v>${value}</v>`;
    else if (typeof value === 'boolean') { attrs += ' t="b"'; body = `<v>${+value}</v>`; }
    else if (value) { attrs += ' t="s"'; body = `<v>${this.strings.add(value)}</v>`; }
    const isNew = !row.cells.has(ref);
    row.cells.set(ref, { attrs, body });
    if (isNew) row.cells = new Map([...row.cells].sort((x, y) => colNum(x[0]) - colNum(y[0])));
  }

  toString() {
    const rows = this.rows.map((r) => {
      const cells = [...r.cells].map(([ref, c]) => `<c r="${ref}"${c.attrs}${c.body ? `>${c.body}</c>` : '/>'}`).join('');
      return `<row ${r.attrs.trim()}${cells ? `>${cells}</row>` : '/>'}`;
    });
    return this.head + rows.join('') + this.tail;
  }
}

/** styles.xml, with the ability to derive a new cell format from an existing one. */
export class Styles {
  constructor(xml) {
    this.xml = xml;
    this.fonts = this.#list('fonts', 'font');
    this.xfs = this.#list('cellXfs', 'xf');
    this.numFmts = this.#list('numFmts', 'numFmt');
    this.borders = this.#list('borders', 'border');
    this.memo = new Map();
  }

  #list(outer, inner) {
    const m = new RegExp(`<${outer}[ >][\\s\\S]*?</${outer}>`).exec(this.xml);
    return m ? m[0].slice(m[0].indexOf('>') + 1).match(new RegExp(`<${inner}(?:\\s[^>]*)?/>|<${inner}(?:\\s[^>]*)?>[\\s\\S]*?</${inner}>`, 'g')) || [] : [];
  }

  #push(list, xml) {
    const i = list.indexOf(xml);
    return i >= 0 ? i : list.push(xml) - 1;
  }

  fontOf(xf) {
    const x = this.fonts[+/fontId="(\d+)"/.exec(this.xfs[xf])[1]];
    return { font: /<name val="([^"]*)"/.exec(x)?.[1], sz: +/<sz val="([^"]*)"/.exec(x)?.[1], b: /<b\/>/.test(x) ? 1 : 0, i: /<i\/>/.test(x) ? 1 : 0 };
  }

  numFmtId(code) {
    const e = code.replace(/&/g, '&amp;').replace(/"/g, '&quot;');
    const hit = this.numFmts.find((x) => x.includes(`formatCode="${e}"`));
    if (hit) return +/numFmtId="(\d+)"/.exec(hit)[1];
    const id = Math.max(163, ...this.numFmts.map((x) => +/numFmtId="(\d+)"/.exec(x)[1])) + 1;
    this.numFmts.push(`<numFmt numFmtId="${id}" formatCode="${e}"/>`);
    return id;
  }

  /** Same format as `xf`, with a different border. */
  withBorder(xf, border) {
    const id = this.#push(this.borders, border);
    return this.#push(this.xfs, this.xfs[xf].replace(/borderId="\d+"/, `borderId="${id}"`).replace(/ applyBorder="\d"/, '').replace('<xf ', '<xf applyBorder="1" '));
  }

  /** Same borders and fill as `xf`, with the given font, alignment and number format. */
  derive(xf, { font, sz, b, i, h, v, wrap, indent }, numFmt) {
    const key = JSON.stringify([xf, font, sz, b, i, h, v, wrap, indent, numFmt]);
    if (this.memo.has(key)) return this.memo.get(key);
    const fontId = this.#push(this.fonts,
      `<font>${b ? '<b/>' : ''}${i ? '<i/>' : ''}<sz val="${sz}"/><name val="${font}"/><family val="2"/></font>`);
    const open = /^<xf ([^>]*?)\/?>/.exec(this.xfs[xf])[1];
    const attrs = Object.fromEntries([...open.matchAll(/(\w+)="([^"]*)"/g)].map((m) => [m[1], m[2]]));
    Object.assign(attrs, { fontId, applyFont: 1, applyAlignment: 1 });
    if (numFmt !== undefined) Object.assign(attrs, { numFmtId: typeof numFmt === 'number' ? numFmt : this.numFmtId(numFmt), applyNumberFormat: 1 });
    const align = `<alignment horizontal="${h}" vertical="${v}"${wrap ? ' wrapText="1"' : ''}${indent ? ` indent="${indent}"` : ''}/>`;
    const prot = /<protection[^>]*\/>/.exec(this.xfs[xf])?.[0] || '';
    const id = this.#push(this.xfs, `<xf ${Object.entries(attrs).map(([k, val]) => `${k}="${val}"`).join(' ')}>${align}${prot}</xf>`);
    this.memo.set(key, id);
    return id;
  }

  toString() {
    let out = this.xml;
    for (const [tag, list] of [['numFmts', this.numFmts], ['fonts', this.fonts], ['borders', this.borders], ['cellXfs', this.xfs]]) {
      if (!list.length) continue;
      out = out.replace(new RegExp(`<${tag}[ >][\\s\\S]*?</${tag}>`), () => `<${tag} count="${list.length}">${list.join('')}</${tag}>`);
    }
    return out;
  }
}

/** The workbook's text table; cells refer to entries by number. */
export class SharedStrings {
  constructor(xml) {
    this.xml = xml;
    this.size = (xml.match(/<si\s*\/>|<si>/g) || []).length;
    this.added = new Map();
  }

  add(text) {
    if (!this.added.has(text)) this.added.set(text, this.size + this.added.size);
    return this.added.get(text);
  }

  toString() {
    const items = [...this.added.keys()].map((t) => `<si><t xml:space="preserve">${esc(t)}</t></si>`).join('');
    return this.xml.replace(/(<sst [^>]*?)( count="\d+")?( uniqueCount="\d+")?>/, (_, open) => `${open.replace(/ (?:uniqueC|c)ount="\d+"/g, '')}>`)
      .replace('</sst>', () => `${items}</sst>`);
  }
}

/** Shared strings as plain text, joining rich-text runs and skipping phonetic hints. */
export function parseSharedStrings(xml) {
  return (xml.match(/<si\s*\/>|<si>[\s\S]*?<\/si>/g) || []).map(siText);
}
export function siText(si) {
  return [...si.replace(/<rPh[\s\S]*?<\/rPh>/g, '').matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g)].map((m) => unesc(m[1])).join('');
}
