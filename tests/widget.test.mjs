// Runs widget.js against a small stand-in for Scriptable.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const SITE = 'https://example.test/x', code = readFileSync(new URL('../widget.js', import.meta.url), 'utf8').replaceAll('__SITE__', SITE);
const AsyncFunction = (async () => {}).constructor;
const A = 'aaaaaaaaaa', B = 'bbbbbbbbbb';

function phone() { return { files: new Map(), clock: 0, stamp: A, offline: false, missing: () => false, buttons: true, ios: '27.3' }; }
async function run(p, { family = 'small', action = null, inApp = false } = {}) {
  const log = { lines: [], widget: null, urls: [], shown: false, images: 0, warnings: 0, completed: false };
  const fm = {
    joinPath: (a, b) => a + '/' + b, documentsDirectory: () => '/docs', fileExists: f => f === '/docs/bouquet' ? !!p.dir : p.files.has(f),
    createDirectory: () => { p.dir = true; }, listContents: d => [...p.files.keys()].filter(f => f.startsWith(d + '/')).map(f => f.slice(d.length + 1)),
    readString: f => { if (!p.files.has(f)) { log.warnings++; throw new Error('missing'); } return p.files.get(f).data; }, writeString: (f, data) => p.files.set(f, { data, time: ++p.clock }), write: (f, data) => p.files.set(f, { data, time: ++p.clock }),
    readImage: f => { log.images++; if (!p.files.has(f)) log.warnings++; const d = p.files.get(f)?.data; return d?.png ? { name: d.png, size: { width: 540 } } : null; }, remove: f => p.files.delete(f), modificationDate: f => new Date(p.files.get(f).time),
  };
  class Request {
    constructor(url) { this.url = url; log.urls.push(url); }
    async go() { await null; if (p.stuck && this.url.includes(p.stuck === 'state' ? '/state/' : '/stills/')) await new Promise(() => {}); if (p.offline) throw new Error('offline'); }
    async loadJSON() { await this.go(); this.response = { statusCode: p.stateStatus ?? 200 }; if (p.portal) throw new Error('not JSON'); return { flower: 'lily', stamp: p.stamp, frames: 24 }; }
    async load() { await this.go(); const name = this.url.split('/stills/')[1], bad = p.missing(name); this.response = { statusCode: bad ? 404 : 200, mimeType: bad ? 'text/html' : 'image/png' }; return bad ? { html: true } : { png: name }; }
  }
  class Stack { constructor() { this.items = []; if (p.buttons) this.addButton = (t, o) => { this.items.push({ button: t, ...o }); }; } addSpacer() { this.items.push('spacer'); } layoutHorizontally() {} layoutVertically() {} setPadding() {} addStack() { const s = new Stack(); this.items.push(s); return s; } }
  class ListWidget {
    constructor() { this.items = []; }
    addSpacer() { this.items.push('spacer'); } setPadding(...a) { this.padding = a; } addStack() { const s = new Stack(); this.items.push(s); return s; }
    addText(text) { const t = { text, centerAlignText() {} }; this.items.push(t); return t; } async presentSmall() { log.shown = true; }
  }
  const world = { Device: { systemVersion: () => p.ios }, FileManager: { local: () => fm }, Request, ListWidget, Color: class { constructor(h) { this.hex = h; } }, Font: { systemFont: () => ({}) }, Timer: { schedule: (ms, _, f) => setTimeout(f, ms).unref() },
    Script: { setWidget: w => { log.widget = w; }, complete: () => { log.completed = true; } }, config: { runsInApp: inApp, widgetFamily: inApp ? null : family }, args: { widgetAction: action }, console: { log: t => log.lines.push(t) } };
  await new AsyncFunction(...Object.keys(world), code)(...Object.values(world));
  const w = log.widget; assert.ok(w && log.completed); assert.equal(log.warnings, 0, 'Scriptable logs a warning when a missing file is read'); assert.equal(w.url, SITE + '/'); assert.equal(w.backgroundColor.hex, '#050505');
  assert.ok(Math.abs(w.refreshAfterDate - Date.now() - 9e5) < 5000);
  const box = w.items.find(i => i.backgroundImage); log.still = box?.backgroundImage.name ?? null; log.style = w.backgroundStyle ?? null; log.padding = w.padding; log.text = w.items.find(i => i.text)?.text ?? null;
  log.button = box?.items.flatMap(i => i.items ?? []).find(i => i.button) ?? null;
  return log;
}
const turn = { id: 'turn' }, memory = '/docs/bouquet/memory.json';
const cached = p => [...p.files.keys()].filter(f => f.endsWith('.png')).map(f => f.split('/').pop());

test('first run, refresh, tap, wrap round', async () => {
  const p = phone(); let r = await run(p);
  assert.equal(r.still, `${A}/small-00.png`); assert.equal(r.images, 1); assert.deepEqual(r.button, { button: '↻', id: 'turn' });
  assert.deepEqual(cached(p).sort(), ['00', '01', '03', '04', '06'].map(n => `${A}-small-${n}.png`));
  assert.equal((await run(p)).still, `${A}/small-01.png`);
  assert.equal((await run(p, { action: turn })).still, `${A}/small-04.png`);
  for (let i = 0; i < 6; i++) await run(p, { action: turn });
  assert.equal((await run(p, { action: turn })).still, `${A}/small-01.png`);
});
test('small and large keep their own place', async () => {
  const p = phone(); await run(p); await run(p);
  assert.equal((await run(p, { family: 'large' })).still, `${A}/large-00.png`);
  assert.equal((await run(p)).still, `${A}/small-02.png`);
});
test('new stamp starts at 0 for both sizes and clears old stills', async () => {
  const p = phone(); await run(p, { inApp: true }); await run(p); await run(p, { family: 'large' }); p.stamp = B;
  assert.equal((await run(p, { action: turn })).still, `${B}/small-00.png`); assert.ok(cached(p).includes(`${A}-large-00.png`), 'large keeps its old pictures until it has a new one');
  assert.equal((await run(p, { family: 'large' })).still, `${B}/large-00.png`);
  assert.ok(cached(p).every(f => f.startsWith(B)));
});
test('offline: next cached still, then the newest one, never an error', async () => {
  const p = phone(); await run(p); p.offline = true;
  assert.equal((await run(p)).still, `${A}/small-01.png`);
  assert.match((await run(p)).still, /small/); assert.match((await run(p, { action: turn })).still, /small/);
  assert.equal((await run(p, { family: 'large' })).text, 'Open Scriptable once with internet');
  const fresh = phone(); fresh.offline = true; assert.equal((await run(fresh)).text, 'Open Scriptable once with internet');
});
test('new pictures fail: the old bouquet keeps turning, next run recovers', async () => {
  const p = phone(); await run(p, { inApp: true });
  p.stamp = B; p.missing = n => n.startsWith(B);
  for (const n of ['03', '06', '09']) assert.equal((await run(p, { action: turn })).still, `${A}/small-${n}.png`);
  assert.equal((await run(p, { family: 'large' })).still, `${A}/large-00.png`); assert.ok(!cached(p).some(f => f.startsWith(B)));
  p.missing = () => false; assert.equal((await run(p)).still, `${B}/small-00.png`);
});
test('state answers 500 or a Wi-Fi sign-in page: remembered bouquet', async () => {
  const p = phone(); await run(p); p.stateStatus = 500; assert.equal((await run(p)).still, `${A}/small-01.png`);
  p.stateStatus = 200; p.portal = true; assert.equal((await run(p)).still, `${A}/small-02.png`);
});
test('broken memory file and damaged still', async () => {
  for (const data of ['{oops', 'null', '{"stamp":1,"index":7}']) { const p = phone(); await run(p); p.files.get(memory).data = data; assert.equal((await run(p)).still, `${A}/small-00.png`); }
  const p = phone(); await run(p); p.files.get(`/docs/bouquet/${A}-small-01.png`).data = {}; assert.equal((await run(p)).still, `${A}/small-01.png`);
});
test('see-through from iOS 27.2, black before that and for messages', async () => {
  for (const [ios, style] of [['27.2', 'transparent'], ['27.10.1', 'transparent'], ['28.0', 'transparent'], ['27.1', null], ['27', null], ['17.5', null]]) { const p = phone(); p.ios = ios; const r = await run(p); assert.equal(r.style, style, ios); assert.equal(r.still, `${A}/small-00.png`); assert.deepEqual(r.padding, [0, 0, 0, 0]); }
  const p = phone(); p.offline = true; assert.equal((await run(p)).style, null);
});
test('no button on older Scriptable', async () => {
  const p = phone(); p.buttons = false; const r = await run(p); assert.equal(r.button, null); assert.ok(r.still);
});
test('other sizes and running inside the app', async () => {
  const p = phone(); assert.equal((await run(p, { family: 'medium' })).text, 'Use the small or large size');
  const r = await run(p, { inApp: true }); assert.ok(r.shown); assert.equal(r.still, `${A}/small-00.png`); assert.equal(cached(p).length, 48);
});
test('a request that never ends: the widget still finishes in time and turns', async () => {
  await Promise.all(['state', 'stills'].map(async stuck => {
    const p = phone(); await run(p, { inApp: true }); p.stamp = B; p.stuck = stuck; const t = Date.now();
    assert.equal((await run(p, { action: turn })).still, `${A}/small-03.png`, stuck); assert.ok(Date.now() - t < 9500, stuck);
  }));
});
test('memory from the first version is understood', async () => {
  const p = phone(); await run(p, { inApp: true }); p.files.get(memory).data = JSON.stringify({ stamp: A, state: { stamp: A, frames: 24 }, index: { small: 7, large: null } });
  assert.equal((await run(p)).still, `${A}/small-08.png`); assert.equal((await run(p, { family: 'large' })).still, `${A}/large-00.png`);
});
test('the diary stays short and is printed in the app', async () => {
  const p = phone(); for (let i = 0; i < 15; i++) await run(p, { action: turn });
  const r = await run(p, { inApp: true }); assert.equal(r.lines.length, 40); assert.match(r.lines.at(-1), /^small [\d.]+s done$/); assert.match(r.lines.at(-2), /shows a{10} 18$/);
});
