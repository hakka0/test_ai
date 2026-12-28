import { readdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

const directory = process.argv[2];
const commit = process.env.GITHUB_SHA;
if (!directory || !/^[a-f0-9]{40}$/.test(commit ?? '')) {
  throw new Error('Supply the Pages artifact path and its full GITHUB_SHA.');
}

const modules = (await readdir(join(directory, 'js'))).filter((name) => name.endsWith('.js')).sort();
const imports = Object.fromEntries(modules.map((name) => [`./js/${name}`, `./js/${name}?v=${commit}`]));
async function versionEntry(page, script) {
  const file = join(directory, page);
  const html = await readFile(file, 'utf8');
  const original = `<script type="module" src="js/${script}"></script>`;
  if (!html.includes(original)) throw new Error(`The Pages entry point for ${page} has changed.`);
  const entry = `<script type="importmap">${JSON.stringify({ imports })}</script>\n`
    + `<script type="module" src="js/${script}?v=${commit}"></script>`;
  await writeFile(file, html.replace(original, entry)
    .replace('href="css/ex-lab.css"', `href="css/ex-lab.css?v=${commit}"`));
}

await Promise.all([
  versionEntry('index.html', 'main.js'),
  versionEntry('ex-lab.html', 'ex-lab.js'),
  writeFile(join(directory, 'source-version.json'), JSON.stringify({ commit, mode: 'pages', app: 'bachess' }) + '\n'),
]);
