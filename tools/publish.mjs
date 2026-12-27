// Puts the built site online: tests, builds, and pushes dist/ to the gh-pages branch,
// which GitHub Pages serves. The main branch is left as it is.
//
//   npm run publish-site
import { execFileSync } from 'node:child_process';
import { rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

process.chdir(fileURLToPath(new URL('..', import.meta.url)));
const index = join(tmpdir(), `pds-pages-index-${process.pid}`);
const git = (args, env = {}) => execFileSync('git', args, { encoding: 'utf8', env: { ...process.env, ...env }, stdio: ['ignore', 'pipe', 'inherit'] }).trim();
const run = (...args) => execFileSync(process.execPath, args, { stdio: 'inherit' });

run('--test', 'tests/core.test.mjs');
run('tools/build.mjs');
writeFileSync('dist/.nojekyll', ''); // serve the files exactly as they are

const site = { GIT_INDEX_FILE: index };
git(['--work-tree=dist', 'add', '--all', '--force', '.'], site);
const tree = git(['write-tree'], site);
rmSync(index, { force: true });
let parent = [];
try { git(['fetch', '--quiet', 'origin', 'gh-pages']); parent = ['-p', git(['rev-parse', 'FETCH_HEAD'])]; } catch { /* first time */ }
const commit = git(['commit-tree', tree, ...parent, '-m', `Publish site from ${git(['rev-parse', '--short', 'HEAD'])}`]);
git(['push', 'origin', `${commit}:refs/heads/gh-pages`]);
console.log('Published. The live site updates in about a minute.');
