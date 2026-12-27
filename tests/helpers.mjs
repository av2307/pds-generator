import { readFile } from 'node:fs/promises';
import { createLayout } from '../src/core/layout.js';
import { compose } from '../src/core/compose.js';
import { makePdf } from '../src/core/pdf.js';
import { makeXlsx } from '../src/core/xlsx.js';

const asset = (n) => new URL(`../src/assets/${n}`, import.meta.url);
const json = async (n) => JSON.parse(await readFile(asset(n), 'utf8'));
export const geometry = await json('geometry.json');
export const countries = await json('countries.json');
export const layout = createLayout(geometry, await json('widths.json'));
export const template = await readFile(asset('template.xlsx'));
export const blank = await readFile(asset('blank.pdf'));
export const font = await readFile(asset('arimo-bold.ttf'));

export async function generate(data, images = {}) {
  const plan = compose(data);
  const placed = layout.place(plan.items);
  const job = { plan, placed, geometry, countries, template, blank, font, title: 'PDS', ...images };
  const [pdf, xlsx] = await Promise.all([makePdf(job), makeXlsx(job)]);
  return { plan, placed, pdf, xlsx };
}
