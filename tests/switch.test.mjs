// Runs switch.js against a small stand-in for Scriptable.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { RECIPES } from '../recipes.mjs';

const read = f => readFileSync(new URL('../' + f, import.meta.url), 'utf8').replaceAll('\r\n', '\n');
const names = Object.keys(RECIPES), code = read('switch.js').replaceAll('__SITE__', 'https://example.test/x').replaceAll('__REPO__', 'me/x').replace('__FLOWERS__', () => JSON.stringify(Object.fromEntries(names.map(n => [n, RECIPES[n].label]))));
const AsyncFunction = (async () => {}).constructor, OLD = 'github_pat_old', NEW = 'github_pat_new';

// answers: one per question, { tap: button title or null for Cancel, type: text }. A field left alone keeps its first text.
async function run({ key, state = { flower: 'lily', note: 'Hi' }, statuses = [200], answers }) {
  const log = { sent: [], alerts: [], opened: null, key, done: false }; answers = [...answers]; statuses = [...statuses];
  class Alert {
    constructor() { this.actions = []; this.field = null; }
    addAction(t) { this.actions.push(t); } addCancelAction() { this.cancel = true; }
    addTextField(_, text) { this.field = { text }; } addSecureTextField(_, text) { this.field = { text, secret: true }; }
    textFieldValue(i) { assert.equal(i, 0); return this.field.text; }
    async presentAlert() {
      log.alerts.push(this); const a = answers.shift(); assert.ok(a, `unexpected question: ${this.title}`);
      if (a.type !== undefined) this.field.text = a.type;
      if (a.tap === null) { assert.ok(this.cancel); return -1; }
      const i = this.actions.findIndex(t => t.replace(' ✓', '') === a.tap); assert.ok(i >= 0, `no button ${a.tap} in ${this.title}`); return i;
    }
  }
  class Request {
    constructor(url) { this.url = url; }
    async loadJSON() { if (!state) throw new Error('offline'); this.response = { statusCode: 200 }; return state; }
    async loadString() { log.sent.push(this); const s = statuses.shift(); if (!s) throw new Error('offline'); this.response = { statusCode: s }; return ''; }
  }
  const Keychain = { contains: () => log.key !== undefined, get: () => { if (log.key === undefined) throw new Error('missing'); return log.key; }, set: (_, v) => { log.key = v; }, remove: () => { log.key = undefined; } };
  const world = { Alert, Request, Keychain, Safari: { open: u => { log.opened = u; } }, Script: { complete: () => { log.done = true; } } };
  await new AsyncFunction(...Object.keys(world), code)(...Object.values(world));
  assert.ok(log.done); assert.equal(answers.length, 0, 'every answer was used');
  log.inputs = log.sent.map(r => JSON.parse(r.body).inputs); log.last = log.alerts.at(-1).title; return log;
}
const tulip = { tap: 'Tulips' }, send = type => ({ tap: 'Send', type }), ok = { tap: 'OK' };

test('pick a flower, type a note, send', async () => {
  const note = `Tulips for you 🌷 "it's" $(id)`, r = await run({ key: OLD, answers: [tulip, send(note), ok] });
  assert.deepEqual(r.inputs, [{ flower: 'tulip', note }]); assert.equal(r.last, 'Sent');
  const q = r.sent[0]; assert.equal(q.url, 'https://api.github.com/repos/me/x/actions/workflows/bouquet.yml/dispatches'); assert.equal(q.method, 'POST'); assert.equal(q.headers.Authorization, `Bearer ${OLD}`); assert.equal(JSON.parse(q.body).ref, 'main');
  assert.deepEqual(r.alerts[0].actions, names.map(n => RECIPES[n].label + (n === 'lily' ? ' ✓' : '')));
});
test('the note starts as the current one; blank removes it', async () => {
  assert.equal((await run({ key: OLD, answers: [tulip, send(), ok] })).inputs[0].note, 'Hi');
  assert.equal((await run({ key: OLD, answers: [tulip, send('  '), ok] })).inputs[0].note, 'none');
});
test('when the current note is unknown, blank keeps it', async () => {
  const r = await run({ key: OLD, state: null, answers: [tulip, send(), ok] });
  assert.equal(r.inputs[0].note, ''); assert.match(r.alerts[1].message, /keep/);
});
test('first use: the key is hidden, checked, and saved only once it works', async () => {
  const r = await run({ answers: [{ tap: 'Save', type: 'hello' }, { tap: 'Save', type: ` ${NEW}\n` }, tulip, send(), ok] });
  assert.ok(r.alerts[0].field.secret); assert.equal(r.key, NEW); assert.equal(r.sent.length, 1);
  assert.equal((await run({ statuses: [0], answers: [{ tap: 'Save', type: NEW }, tulip, send(), ok] })).key, undefined);
});
test('a key that ran out is replaced without choosing again', async () => {
  for (const bad of [401, 403, 404]) {
    const r = await run({ key: OLD, statuses: [bad, 204], answers: [tulip, send('Yo'), { tap: 'Add a new key' }, { tap: 'Save', type: NEW }, ok] });
    assert.deepEqual(r.inputs, [{ flower: 'tulip', note: 'Yo' }, { flower: 'tulip', note: 'Yo' }]); assert.equal(r.key, NEW);
  }
  assert.equal((await run({ key: OLD, statuses: [401], answers: [tulip, send(), { tap: 'Open setup page' }] })).opened, 'https://example.test/x/switch.html');
});
test('no internet or a GitHub fault: says so and keeps the key', async () => {
  for (const s of [0, 422, 500]) { const r = await run({ key: OLD, statuses: [s], answers: [tulip, send(), ok] }); assert.equal(r.last, 'Not sent'); assert.equal(r.key, OLD); }
});
test('cancel never sends anything', async () => {
  for (const [key, answers] of [[undefined, [{ tap: null }]], [OLD, [{ tap: null }]], [OLD, [tulip, { tap: null }]]]) assert.equal((await run({ key, answers })).sent.length, 0);
});
