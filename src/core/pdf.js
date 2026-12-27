// Stamps the laid-out entries onto the official blank form.
import {
  PDFDocument, rgb, beginText, endText, setFontAndSize, setTextMatrix, showText, setFillingGrayscaleColor,
  setStrokingGrayscaleColor, setLineWidth, setLineCap, setLineJoin, moveTo, lineTo, stroke, pushGraphicsState, popGraphicsState,
} from 'pdf-lib';
import fontkit from '@pdf-lib/fontkit';
import { SHEETS } from './map.js';
import { tickPath, contain, photoBox, signatureBox } from './layout.js';

/**
 * @param {{plan: object, placed: object[], geometry: object, blank: Uint8Array, font: Uint8Array,
 *   signature?: {bytes: Uint8Array, type: string}, photo?: {bytes: Uint8Array, type: string}, title: string}} job
 */
export async function makePdf({ plan, placed, geometry, blank, font, signature, photo, title }) {
  const doc = await PDFDocument.create();
  doc.registerFontkit(fontkit);
  const source = await PDFDocument.load(blank);
  const order = SHEETS.map((s) => s.id);
  const pages = await doc.copyPages(source, plan.sheets.map((id) => order.indexOf(id)));
  // Embedded whole: fontkit's subsetter drops most of this font's glyphs.
  const face = await doc.embedFont(font, { subset: false });
  const embed = (img) => img && (img.type === 'image/png' ? doc.embedPng(img.bytes) : doc.embedJpg(img.bytes));
  const signImg = await embed(signature);
  const photoImg = await embed(photo);
  const [, H] = geometry.page;

  plan.sheets.forEach((id, i) => {
    const page = doc.addPage(pages[i]);
    const geo = geometry.sheets[id];
    const key = page.node.newFontDictionary(face.name, face.ref);
    const ops = [pushGraphicsState(), setFillingGrayscaleColor(0)];
    for (const item of placed) {
      if (item.sheet !== id) continue;
      for (const r of item.runs) {
        ops.push(beginText(), setFontAndSize(key, r.size), setTextMatrix(r.k, 0, 0, 1, r.x, H - r.y), showText(face.encodeText(r.text)), endText());
      }
    }
    ops.push(setStrokingGrayscaleColor(0), setLineWidth(0.95), setLineCap(1), setLineJoin(1));
    for (const cell of plan.checks[id] || []) {
      const [a, b, c] = tickPath(geo.checks[cell]);
      ops.push(moveTo(a[0], H - a[1]), lineTo(b[0], H - b[1]), lineTo(c[0], H - c[1]), stroke());
    }
    ops.push(popGraphicsState());
    page.pushOperators(...ops);

    const draw = (img, [x, y, w, h]) => page.drawImage(img, { x, y: H - y - h, width: w, height: h });
    if (signImg) {
      const [x, y, w, h] = geo.sign;
      // Covers the "(e-signature/digital certificate)" hint on the continuation sheets.
      page.drawRectangle({ x: x + 1, y: H - y - h + 1, width: w - 2, height: h - 2, color: rgb(1, 1, 1) });
      draw(signImg, signatureBox(geometry.sheets, id, signImg.width / signImg.height, plan.moved));
    }
    if (photoImg && geo.photo) {
      const box = photoBox(geo.photo);
      const [x, y, w, h] = box;
      page.drawRectangle({ x: x - 1, y: H - y - h, width: w + 2, height: h + 1, color: rgb(1, 1, 1) }); // hides the empty box
      draw(photoImg, contain(box, photoImg.width / photoImg.height));
    }
  });

  doc.setTitle(title, { showInWindowTitleBar: true });
  doc.setSubject('CS Form No. 212 (Revised 2026)');
  doc.setProducer('PDS Generator');
  doc.setCreator('PDS Generator');
  return doc.save();
}
