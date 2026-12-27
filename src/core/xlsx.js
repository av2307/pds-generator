// Fills the official workbook, keeping its form controls, formatting and print setup.
import JSZip from 'jszip';
import { SheetXml, SharedStrings, Styles } from './ooxml.js';
import { SHEETS, STYLES, COUNTRY, SIGN } from './map.js';
import { contain, PHOTO_SIZE, signatureBox } from './layout.js';

const EMU = 12700; // per point
/** How much Excel shrinks pictures on sheet C4 to fit it on one 8.5 x 13 page (measured from its own PDF export). */
export const C4_PICTURE_SCALE = 0.9504;
/** Pictures shrink a little less than rows do; the ratio is the same on every sheet. */
const pictureScale = (sheets, id) => sheets[id].scale * (C4_PICTURE_SCALE / sheets.C4.scale);
const NS = 'http://schemas.openxmlformats.org';
const REL = `${NS}/officeDocument/2006/relationships`;

/** @param {{plan, placed, geometry, countries: string[], template: Uint8Array, signature?, photo?, title: string}} job */
export async function makeXlsx({ plan, placed, geometry, countries, template, signature, photo, title }) {
  const zip = await JSZip.loadAsync(template);
  const text = (p) => zip.file(p).async('string');
  const styles = new Styles(await text('xl/styles.xml'));
  const strings = new SharedStrings(await text('xl/sharedStrings.xml'));
  const sheets = {};
  for (const s of SHEETS) sheets[s.id] = { part: s.part, xml: new SheetXml(await text(`xl/worksheets/${s.part}.xml`), strings) };

  for (const item of placed) {
    if (item.control) continue;
    const ws = sheets[item.sheet].xml;
    let xf = ws.styleOf(item.cell);
    if (item.shrunk) xf = styles.derive(xf, { ...STYLES[item.style], sz: item.sz });
    ws.set(item.cell, item.num ?? item.text, xf);
  }

  // Tick boxes: the linked cell, the control's own state, and the legacy drawing copy.
  for (const [id, cells] of Object.entries(plan.checks)) {
    const { part, xml } = sheets[id];
    const rels = await text(`xl/worksheets/_rels/${part}.xml.rels`);
    const vmlPath = `xl/drawings/${/vmlDrawing\d+\.vml/.exec(rels)[0]}`;
    let vml = await zip.file(vmlPath).async('binarystring');
    const controls = await Promise.all([...rels.matchAll(/ctrlProps\/ctrlProp\d+\.xml/g)].map(async ([p]) => [`xl/${p}`, await text(`xl/${p}`)]));
    for (const cell of cells) {
      xml.set(cell, true);
      const [path, body] = controls.find(([, b]) => b.includes(`fmlaLink="${cell}"`));
      zip.file(path, body.replace('objectType="CheckBox"', 'objectType="CheckBox" checked="Checked"'));
      vml = vml.replace(`<x:FmlaLink>${cell}</x:FmlaLink>`, `<x:Checked>1</x:Checked>\r\n   <x:FmlaLink>${cell}</x:FmlaLink>`);
    }
    if (id === COUNTRY.sheet && plan.country) {
      const n = countries.indexOf(plan.country) + 1;
      if (n > 0) {
        xml.set(COUNTRY.cell, n);
        const [path, body] = controls.find(([, b]) => b.includes('objectType="Drop"'));
        zip.file(path, body.replace(/ sel="\d+"/, ` sel="${n}"`).replace(/ val="\d+"/, ` val="${n - 1}"`));
        vml = vml.replace(/<x:Sel>\d+<\/x:Sel>/, `<x:Sel>${n}</x:Sel>`).replace(/<x:Val>\d+<\/x:Val>/, `<x:Val>${n - 1}</x:Val>`);
      }
    }
    zip.file(vmlPath, vml, { binary: true });
  }

  const pictures = new Pictures(zip, sheets);
  if (signature) {
    const media = pictures.media('signature', signature);
    for (const id of plan.sheets) {
      const cell = SIGN[id][0].split(':')[0];
      sheets[id].xml.set(cell, null);
      const box = signatureBox(geometry.sheets, id, signature.width / signature.height, plan.moved);
      await pictures.place(id, media, geometry.sheets[id].grid, box, pictureScale(geometry.sheets, id), 'Signature');
    }
  }
  if (photo) {
    sheets.C4.xml.set('L56', null); // the word PHOTO, which the picture covers
    // Sized so that it measures 3.5 x 4.5 cm once Excel applies the sheet's print scale.
    const size = PHOTO_SIZE.map((n) => n / C4_PICTURE_SCALE);
    await pictures.replace('C4', pictures.media('photo', photo), 'Text Box 100', size, photo, 'Photo');
  }
  await pictures.finish();

  for (const { part, xml } of Object.values(sheets)) zip.file(`xl/worksheets/${part}.xml`, xml.toString());
  zip.file('xl/styles.xml', styles.toString());
  zip.file('xl/sharedStrings.xml', strings.toString());
  const now = new Date().toISOString().replace(/\.\d+Z/, 'Z');
  const safe = title.replace(/&/g, '&amp;').replace(/</g, '&lt;');
  zip.file('docProps/core.xml', (await text('docProps/core.xml'))
    .replace('<dc:subject>', `<dc:title>${safe}</dc:title><dc:subject>`)
    .replace(/(<dcterms:modified[^>]*>)[^<]*/, `$1${now}`));
  return zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE', mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
}

/** Adds pictures to sheets, creating a drawing part where a sheet has none. */
class Pictures {
  constructor(zip, sheets) {
    this.zip = zip;
    this.sheets = sheets;
    this.types = new Set();
    this.newDrawings = [];
    this.id = 9000;
  }

  media(name, { bytes, type }) {
    const ext = type === 'image/png' ? 'png' : 'jpeg';
    this.types.add(ext);
    this.zip.file(`xl/media/${name}.${ext}`, bytes);
    return `${name}.${ext}`;
  }

  async #drawing(sheetId) {
    const { part, xml } = this.sheets[sheetId];
    const relsPath = `xl/worksheets/_rels/${part}.xml.rels`;
    const rels = await this.zip.file(relsPath).async('string');
    const found = /drawings\/(drawing\d+)\.xml/.exec(rels);
    if (found) return found[1];
    const name = `drawing${100 + this.newDrawings.length}`;
    this.newDrawings.push(name);
    this.zip.file(`xl/drawings/${name}.xml`, `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<xdr:wsDr xmlns:xdr="${NS}/drawingml/2006/spreadsheetDrawing" xmlns:a="${NS}/drawingml/2006/main"></xdr:wsDr>`);
    this.zip.file(relsPath, rels.replace('</Relationships>', `<Relationship Id="rIdPic" Type="${REL}/drawing" Target="../drawings/${name}.xml"/></Relationships>`));
    // <drawing> follows page setup, headers and breaks, and precedes everything after it.
    const at = Math.max(...['<pageSetup ', '<headerFooter', '<rowBreaks', '<colBreaks', '<ignoredErrors'].map((t) => {
      const i = xml.tail.lastIndexOf(t);
      if (i < 0) return -1;
      const close = xml.tail.indexOf('>', i);
      if (xml.tail[close - 1] === '/') return close + 1;
      const end = `</${/^<(\w+)/.exec(t)[1]}>`;
      return xml.tail.indexOf(end, i) + end.length;
    }));
    xml.tail = `${xml.tail.slice(0, at)}<drawing r:id="rIdPic"/>${xml.tail.slice(at)}`;
    return name;
  }

  async #link(drawing, media, id) {
    const relsPath = `xl/drawings/_rels/${drawing}.xml.rels`;
    const rels = this.zip.file(relsPath) ? await this.zip.file(relsPath).async('string')
      : `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="${NS}/package/2006/relationships"></Relationships>`;
    this.zip.file(relsPath, rels.replace('</Relationships>', `<Relationship Id="rIdImg${id}" Type="${REL}/image" Target="../media/${media}"/></Relationships>`));
  }

  async #append(drawing, xml) {
    const path = `xl/drawings/${drawing}.xml`;
    this.zip.file(path, (await this.zip.file(path).async('string')).replace('</xdr:wsDr>', `${xml}</xdr:wsDr>`));
  }

  #pic(id, name, w, h) {
    return `<xdr:pic><xdr:nvPicPr><xdr:cNvPr id="${id}" name="${name}"/><xdr:cNvPicPr><a:picLocks noChangeAspect="1" noResize="1"/></xdr:cNvPicPr></xdr:nvPicPr>`
      + `<xdr:blipFill><a:blip xmlns:r="${REL}" r:embed="rIdImg${id}"/><a:stretch><a:fillRect/></a:stretch></xdr:blipFill>`
      + `<xdr:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${w}" cy="${h}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></xdr:spPr></xdr:pic><xdr:clientData/>`;
  }

  /** Puts a picture where a placeholder shape is, at a fixed size that cells cannot stretch. */
  async replace(sheetId, media, shapeName, [boxW, boxH], image, name) {
    const drawing = await this.#drawing(sheetId);
    const path = `xl/drawings/${drawing}.xml`;
    const xml = await this.zip.file(path).async('string');
    const start = xml.lastIndexOf('<xdr:twoCellAnchor', xml.indexOf(`name="${shapeName}"`));
    const end = xml.indexOf('</xdr:twoCellAnchor>', start) + '</xdr:twoCellAnchor>'.length;
    const from = /<xdr:from>[\s\S]*?<\/xdr:from>/.exec(xml.slice(start, end))[0];
    this.zip.file(path, xml.slice(0, start) + xml.slice(end));
    const id = ++this.id;
    await this.#link(drawing, media, id);
    const [, , w, h] = contain([0, 0, boxW, boxH], image.width / image.height).map((n) => Math.round(n * EMU));
    await this.#append(drawing, `<xdr:oneCellAnchor>${from}<xdr:ext cx="${w}" cy="${h}"/>${this.#pic(id, name, w, h)}</xdr:oneCellAnchor>`);
  }

  /** Puts a picture at a spot given in printed page points. */
  async place(sheetId, media, grid, [x, y, w, h], scale, name) {
    const drawing = await this.#drawing(sheetId);
    const id = ++this.id;
    await this.#link(drawing, media, id);
    // The cell that prints under the picture's corner, and how far into that cell it falls.
    const locate = (at, edges, sizes) => {
      let i = edges.findLastIndex((e) => e <= at);
      i = Math.max(0, Math.min(i, sizes.length - 1));
      return [i, Math.round(((at - edges[i]) / (edges[i + 1] - edges[i])) * sizes[i] * EMU)];
    };
    const [col, cx] = locate(x, grid.x, grid.cols);
    const [row, cy] = locate(y, grid.y, grid.rows);
    const [ew, eh] = [w, h].map((n) => Math.round((n / scale) * EMU));
    await this.#append(drawing,
      `<xdr:oneCellAnchor><xdr:from><xdr:col>${grid.col + col}</xdr:col><xdr:colOff>${cx}</xdr:colOff><xdr:row>${grid.row + row}</xdr:row><xdr:rowOff>${cy}</xdr:rowOff></xdr:from>`
      + `<xdr:ext cx="${ew}" cy="${eh}"/>${this.#pic(id, name, ew, eh)}</xdr:oneCellAnchor>`);
  }

  async finish() {
    if (!this.types.size) return;
    let ct = await this.zip.file('[Content_Types].xml').async('string');
    for (const ext of this.types) {
      if (!ct.includes(`Extension="${ext}"`)) ct = ct.replace(/(<Types[^>]*>)/, `$1<Default Extension="${ext}" ContentType="image/${ext}"/>`);
    }
    for (const d of this.newDrawings) {
      ct = ct.replace('</Types>', `<Override PartName="/xl/drawings/${d}.xml" ContentType="application/vnd.openxmlformats-officedocument.drawing+xml"/></Types>`);
    }
    this.zip.file('[Content_Types].xml', ct);
  }
}
