import {createHash} from 'node:crypto';
import {readdir, readFile, mkdir, writeFile} from 'node:fs/promises';
import {extname, join} from 'node:path';
import {fileURLToPath} from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const types = new Map([
  ['.html', 'text/html; charset=utf-8'], ['.js','application/javascript; charset=utf-8'],
  ['.mjs','application/javascript; charset=utf-8'], ['.css','text/css; charset=utf-8'],
  ['.jpg','image/jpeg'], ['.svg','image/svg+xml'], ['.mp3','audio/mpeg'], ['.txt','text/plain; charset=utf-8'],
]);
const assets = {};
async function collect(relative) {
  for (const entry of await readdir(join(root, 'public', relative), {withFileTypes: true})) {
    const name = `${relative}${entry.name}`;
    if (entry.isDirectory()) { await collect(`${name}/`); continue; }
    const bytes = await readFile(join(root, 'public', name));
    const type = types.get(extname(name));
    if (!type) throw new Error(`Unsupported public asset ${name}`);
    const etag = `"${createHash('sha256').update(bytes).digest('hex').slice(0, 22)}"`;
    assets[name === 'index.html' ? '/' : `/${name}`] = [type, bytes.toString('base64'), etag];
  }
}
await collect('');
for (const path of ['/', '/music.js', '/app.js', '/gesture-guide.js', '/scene.js', '/style.css', '/assets/share.jpg', '/assets/three.module.js', '/assets/vision.mjs', '/assets/on-wings-of-song.mp3']) {
  if (!assets[path]) throw new Error(`Missing asset ${path}`);
}
await mkdir(join(root, 'dist/server'), {recursive: true});
const source = await readFile(join(root, 'worker/index.js'), 'utf8');
await writeFile(join(root, 'dist/server/index.js'), `const ASSETS = ${JSON.stringify(assets)};\n${source}`);
const bundle = await import('../dist/server/index.js');
if (typeof bundle.default?.fetch !== 'function') throw new Error('Deployment must export a Worker fetch handler');
console.log(`Built and validated MEMORA (${Object.keys(assets).length} assets).`);
