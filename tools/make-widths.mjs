// Character widths of Arimo Bold (same metrics as Arial Bold), so text can be
// measured without loading the font itself.
import { readFile, writeFile, copyFile } from 'node:fs/promises';
import fontkitModule from '@pdf-lib/fontkit';

const fontkit = fontkitModule.default ?? fontkitModule;
const src = new URL('../node_modules/@expo-google-fonts/arimo/700Bold/Arimo_700Bold.ttf', import.meta.url);
const font = fontkit.create(await readFile(src));
const advance = {};
const add = (a, b) => {
  for (let c = a; c <= b; c++) if (font.hasGlyphForCodePoint(c)) advance[String.fromCodePoint(c)] = Math.round(font.glyphForCodePoint(c).advanceWidth);
};
add(0x20, 0x7e); add(0xa0, 0x24f); add(0x1e00, 0x1eff); add(0x2010, 0x2026); add(0x20a0, 0x20bf); add(0x2116, 0x2122);
await writeFile(new URL('../src/assets/widths.json', import.meta.url), JSON.stringify({ unitsPerEm: font.unitsPerEm, advance }));
await copyFile(src, new URL('../src/assets/arimo-bold.ttf', import.meta.url));
await copyFile(new URL('../node_modules/@expo-google-fonts/arimo/LICENSE_FONT', import.meta.url), new URL('../src/assets/arimo-LICENSE.txt', import.meta.url));
console.log(Object.keys(advance).length, 'widths; peso:', advance['₱'], 'Ñ:', advance['Ñ']);
