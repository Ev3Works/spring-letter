// Makes dist/: the page, the two setup pages, the widget script and 48 stills of the current bouquet.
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
// Empty cells become see-through, so a widget can show the wallpaper around the flowers.
export function clearBackground({ width, height, data }, { cols, hit }, cell) {
  const out = data.slice();
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) if (!hit[Math.floor(y / cell) * cols + Math.floor(x / cell)]) out.fill(0, (y * width + x) * 4, (y * width + x) * 4 + 4);
  return { width, height, data: out };
}
export function png({ width, height, data }) {
  const chunk = (type, body) => { const b = Buffer.alloc(body.length + 12); b.writeUInt32BE(body.length); b.write(type, 4, 'latin1'); body.copy(b, 8); b.writeUInt32BE(crc32(b.subarray(4, body.length + 8)), body.length + 8); return b; };
  const head = Buffer.from([0, 0, 0, 0, 0, 0, 0, 0, 8, 6, 0, 0, 0]); head.writeUInt32BE(width); head.writeUInt32BE(height, 4);
  const raw = Buffer.alloc((width * 4 + 1) * height);
  for (let y = 0; y < height; y++) raw.set(data.subarray(y * width * 4, (y + 1) * width * 4), y * (width * 4 + 1) + 1);
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}
export function repoName(env = process.env) {
  if (env.GITHUB_REPOSITORY) return env.GITHUB_REPOSITORY;
  try { return execFileSync('git', ['remote', 'get-url', 'origin'], { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).match(/github\.com[/:](.+?)(?:\.git)?\s*$/)?.[1]; } catch {}
}
export function siteAddress(env = process.env) {
  if (env.SITE) return env.SITE.replace(/\/+$/, '');
  const repo = repoName(env);
  if (!repo) return 'http://localhost:8080';
  const [owner, name] = repo.split('/'), host = `${owner.toLowerCase()}.github.io`;
  return name.toLowerCase() === host ? `https://${host}` : `https://${host}/${name}`;
}
const ROOT = fileURLToPath(new URL('..', import.meta.url));

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const read = f => readFileSync(ROOT + f, 'utf8').replaceAll('\r\n', '\n'), hash = s => createHash('sha256').update(s).digest('hex').slice(0, 10);
  const { flower, note = '' } = JSON.parse(read('state/current.json'));
  if (!Object.hasOwn(RECIPES, flower)) { console.error(`state/current.json asks for "${flower}", which is not in recipes.mjs. Use one of: ${Object.keys(RECIPES).join(', ')}`); process.exit(1); }
  const code = read('engine.mjs') + read('recipes.mjs'), stamp = hash('see-through' + flower + code), version = hash(code + read('worker.mjs')), site = siteAddress(), repo = repoName() ?? 'owner/name';
  const out = ROOT + 'dist/', stills = `${out}stills/${stamp}/`;
  rmSync(out, { recursive: true, force: true }); mkdirSync(stills, { recursive: true }); mkdirSync(out + 'state');
  const bouquet = build(RECIPES[flower], SPACING); let largest = 0;
  for (const size of Object.keys(SIZES)) for (let i = 0; i < FRAMES; i++) {
    const { cell } = SIZES[size], frame = still(bouquet, size, i), pixels = paint(frame, cell), file = png(clearBackground(pixels, frame, cell)); largest = Math.max(largest, file.length);
    writeFileSync(`${stills}${size}-${String(i).padStart(2, '0')}.png`, file);
    if (size === 'large' && i === 0) writeFileSync(stills + 'share.png', png(pixels)); // black background, for message previews
  }
  writeFileSync(out + 'state/current.json', JSON.stringify({ flower, label: RECIPES[flower].label, note, stamp, frames: FRAMES }) + '\n');
  const fill = s => s.replaceAll('__SITE__', site).replaceAll('__STAMP__', stamp).replaceAll('__REPO__', repo), escape = s => s.replaceAll('&', '&amp;').replaceAll('<', '&lt;');
  const widget = fill(read('widget.js')), setup = read('setup.html');
  const switcher = fill(read('switch.js')).replace('__FLOWERS__', () => JSON.stringify(Object.fromEntries(Object.entries(RECIPES).map(([key, r]) => [key, r.label]))));
  const [owner, name] = repo.split('/'), part = tag => setup.match(new RegExp(`<${tag}>[^]*</${tag}>`))[0]; // the switcher page looks and copies like the setup page
  writeFileSync(out + 'widget.js', widget);
  writeFileSync(out + 'index.html', fill(read('index.html')).replace(/(['"])\.\/(engine|recipes|worker)\.mjs\1/g, `$1./$2.mjs?v=${version}$1`));
  writeFileSync(out + 'setup.html', fill(setup).replace('__WIDGET__', () => escape(widget)));
  writeFileSync(out + 'switch.html', fill(read('switch.html')).replaceAll('__OWNER__', owner).replaceAll('__NAME__', name).replace('__STYLE__', () => part('style')).replace('__COPY__', () => part('script')).replace('__SWITCH__', () => escape(switcher)));
  for (const f of ['engine.mjs', 'recipes.mjs', 'worker.mjs']) copyFileSync(ROOT + f, out + f);
  console.log(`dist/ ready: ${flower}, stamp ${stamp}, ${site}, largest still ${Math.round(largest / 1024)} KB`);
}
