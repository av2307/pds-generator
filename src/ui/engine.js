// Loaded only when files are created or opened, so the form itself starts fast.
import { makePdf } from '../core/pdf.js';
import { makeXlsx } from '../core/xlsx.js';
// Packed into this script on purpose. Requested as files, download managers such as
// IDM take the .pdf and .xlsx for themselves: the person gets a blank form and the app gets nothing.
import template from '../assets/template.xlsx';
import blank from '../assets/blank.pdf';
import font from '../assets/arimo-bold.ttf';
export { readXlsx, NotAPds } from '../core/import.js';

const picture = async (dataUrl) => {
  if (!dataUrl) return undefined;
  const type = /^data:([^;]+)/.exec(dataUrl)[1];
  const bytes = Uint8Array.from(atob(dataUrl.slice(dataUrl.indexOf(',') + 1)), (c) => c.charCodeAt(0));
  const img = new Image();
  img.src = dataUrl;
  await img.decode();
  return { bytes, type, width: img.naturalWidth, height: img.naturalHeight };
};

export async function createFiles({ data, plan, placed, geometry, countries, title }) {
  const [signature, photo] = await Promise.all([picture(data.sign.signature), picture(data.sign.photo)]);
  const job = { plan, placed, geometry, countries, template, blank, font, signature, photo, title };
  const [xlsx, pdf] = await Promise.all([makeXlsx(job), makePdf(job)]);
  return {
    xlsx: new Blob([xlsx], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }),
    pdf: new Blob([pdf], { type: 'application/pdf' }),
  };
}
