import { readdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

const directory = process.argv[2];
const commit = process.env.GITHUB_SHA;
if (!directory || !/^[a-f0-9]{40}$/.test(commit ?? '')) {
  throw new Error('Supply the Pages artifact path and its full GITHUB_SHA.');
}

const index = join(directory, 'index.html');
const html = await readFile(index, 'utf8');
const main = '<script type="module" src="js/main.js"></script>';
if (!html.includes(main)) throw new Error('The Pages game entry point has changed.');

const modules = (await readdir(join(directory, 'js'))).filter((name) => name.endsWith('.js')).sort();
const imports = Object.fromEntries(modules.map((name) => [`./js/${name}`, `./js/${name}?v=${commit}`]));
const entry = `<script type="importmap">${JSON.stringify({ imports })}</script>\n`
  + `<script type="module" src="js/main.js?v=${commit}"></script>`;

await Promise.all([
  writeFile(index, html.replace(main, entry)),
  writeFile(join(directory, 'source-version.json'), JSON.stringify({ commit, mode: 'pages', app: 'bachess' }) + '\n'),
]);
