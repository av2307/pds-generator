// Builds the static site into dist/. Everything is served as plain files: no server code.
import { build } from 'esbuild';
import { cp, mkdir, rm } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
process.chdir(root);
await rm('dist', { recursive: true, force: true });
await mkdir('dist/assets', { recursive: true });
await build({
  entryPoints: { app: 'src/ui/app.js' }, outdir: 'dist', bundle: true, format: 'esm', splitting: true, minify: true,
  target: ['es2022'], chunkNames: 'assets/[name]-[hash]', legalComments: 'linked',
  loader: { '.xlsx': 'binary', '.pdf': 'binary', '.ttf': 'binary' }, logLevel: 'warning',
});
await build({ entryPoints: ['src/ui/app.css'], outfile: 'dist/app.css', bundle: true, minify: true, external: ['assets/*'], logLevel: 'warning' });
await cp('src/index.html', 'dist/index.html');
const inlined = new Set(['geometry.json', 'widths.json', 'countries.json', 'template.xlsx', 'blank.pdf', 'arimo-bold.ttf']);
await cp('src/assets', 'dist/assets', { recursive: true, filter: (p) => !inlined.has(p.split(/[\\/]/).pop()) });
for (const [pkg, name] of [
  ['@fontsource-variable/public-sans', 'public-sans-latin-wght-normal.woff2'], ['@fontsource-variable/public-sans', 'public-sans-latin-ext-wght-normal.woff2'], ['@fontsource-variable/public-sans', 'public-sans-latin-wght-italic.woff2'],
  ['@fontsource/arimo', 'arimo-latin-700-normal.woff2'], ['@fontsource/arimo', 'arimo-latin-ext-700-normal.woff2'],
]) await cp(`node_modules/${pkg}/files/${name}`, `dist/assets/${name}`);
await cp('node_modules/@fontsource-variable/public-sans/LICENSE', 'dist/assets/public-sans-LICENSE.txt');
console.log('Built dist/');
