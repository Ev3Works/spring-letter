// Makes dist/: the page, the setup page, the widget script and 48 stills of the current bouquet.
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { copyFileSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { deflateSync, crc32 } from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { build, butterfly, render, paint, TAU } from '../engine.mjs';
import { RECIPES } from '../recipes.mjs';

export const FRAMES = 24, SPACING = 0.022, SIZES = { small: { cols: 108, rows: 108, cell: 5 }, large: { cols: 185, rows: 195, cell: 6 } };
export function still(bouquet, size, i) {
  const phase = i / FRAMES * TAU, { cols, rows } = SIZES[size];
  return render(bouquet, butterfly(phase, SPACING), { cols, rows, phase, t: 1 });
}
export function png({ width, height, data }) {
  const chunk = (type, body) => { const b = Buffer.alloc(body.length + 12); b.writeUInt32BE(body.length); b.write(type, 4, 'latin1'); body.copy(b, 8); b.writeUInt32BE(crc32(b.subarray(4, body.length + 8)), body.length + 8); return b; };
  const head = Buffer.from([0, 0, 0, 0, 0, 0, 0, 0, 8, 2, 0, 0, 0]); head.writeUInt32BE(width); head.writeUInt32BE(height, 4);
  const raw = Buffer.alloc((width * 3 + 1) * height);
  for (let y = 0, w = 0, r = 0; y < height; y++) { w++; for (let x = 0; x < width; x++, r += 4) { raw[w++] = data[r]; raw[w++] = data[r + 1]; raw[w++] = data[r + 2]; } }
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}
export function siteAddress(env = process.env) {
  let repo = env.GITHUB_REPOSITORY;
  if (env.SITE) return env.SITE.replace(/\/+$/, '');
  if (!repo) try { repo = execFileSync('git', ['remote', 'get-url', 'origin'], { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).match(/github\.com[/:](.+?)(?:\.git)?\s*$/)?.[1]; } catch {}
  if (!repo) return 'http://localhost:8080';
  const [owner, name] = repo.split('/'), host = `${owner.toLowerCase()}.github.io`;
  return name.toLowerCase() === host ? `https://${host}` : `https://${host}/${name}`;
}
const ROOT = fileURLToPath(new URL('..', import.meta.url));

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const read = f => readFileSync(ROOT + f, 'utf8').replaceAll('\r\n', '\n'), hash = s => createHash('sha256').update(s).digest('hex').slice(0, 10);
  const { flower, note = '' } = JSON.parse(read('state/current.json'));
  if (!Object.hasOwn(RECIPES, flower)) { console.error(`state/current.json asks for "${flower}", which is not in recipes.mjs. Use one of: ${Object.keys(RECIPES).join(', ')}`); process.exit(1); }
  const code = read('engine.mjs') + read('recipes.mjs'), stamp = hash(flower + code), version = hash(code + read('worker.mjs')), site = siteAddress();
  const out = ROOT + 'dist/', stills = `${out}stills/${stamp}/`;
  rmSync(out, { recursive: true, force: true }); mkdirSync(stills, { recursive: true }); mkdirSync(out + 'state');
  const bouquet = build(RECIPES[flower], SPACING); let largest = 0;
  for (const size of Object.keys(SIZES)) for (let i = 0; i < FRAMES; i++) {
    const file = png(paint(still(bouquet, size, i), SIZES[size].cell)); largest = Math.max(largest, file.length);
    writeFileSync(`${stills}${size}-${String(i).padStart(2, '0')}.png`, file);
  }
  writeFileSync(out + 'state/current.json', JSON.stringify({ flower, label: RECIPES[flower].label, note, stamp, frames: FRAMES }) + '\n');
  const fill = s => s.replaceAll('__SITE__', site).replaceAll('__STAMP__', stamp);
  const widget = fill(read('widget.js')), escaped = widget.replaceAll('&', '&amp;').replaceAll('<', '&lt;');
  writeFileSync(out + 'widget.js', widget);
  writeFileSync(out + 'index.html', fill(read('index.html')).replace(/(['"])\.\/(engine|recipes|worker)\.mjs\1/g, `$1./$2.mjs?v=${version}$1`));
  writeFileSync(out + 'setup.html', fill(read('setup.html')).replace('__WIDGET__', () => escaped));
  for (const f of ['engine.mjs', 'recipes.mjs', 'worker.mjs']) copyFileSync(ROOT + f, out + f);
  console.log(`dist/ ready: ${flower}, stamp ${stamp}, ${site}, largest still ${Math.round(largest / 1024)} KB`);
}
