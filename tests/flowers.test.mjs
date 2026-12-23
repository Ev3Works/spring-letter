import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { Worker } from 'node:worker_threads';
import { RECIPES } from '../recipes.mjs';

const check = flower => new Promise((ok, no) => new Worker(new URL('./stills-worker.mjs', import.meta.url), { workerData: flower }).once('message', ok).once('error', no));

test('every flower: builds, keeps a black border, loops without a jump', { concurrency: Math.max(1, Math.min(4, availableParallelism() - 1)) }, async t => {
  await Promise.all(Object.keys(RECIPES).map(flower => t.test(flower, async () => {
    const r = await check(flower);
    assert.ok(r.points > 10000, 'has points');
    assert.deepEqual(r.border, []);
    assert.deepEqual(r.clear, { small: true, large: true }, 'only empty cells are see-through');
    for (const [size, j] of Object.entries(r.jumps)) assert.ok(j.loop <= j.largest * 1.15, `${size}: loop step ${j.loop}, largest other step ${j.largest}`);
  })));
});

test('the dropdown lists exactly the recipes', () => {
  const yml = readFileSync(new URL('../.github/workflows/bouquet.yml', import.meta.url), 'utf8').replaceAll('\r\n', '\n');
  const options = yml.match(/options:\n((?:\s+- \w+\n)+)/)[1].match(/\w+/g);
  assert.deepEqual(options, Object.keys(RECIPES));
  assert.ok(Object.hasOwn(RECIPES, yml.match(/default: (\w+)/)[1]));
  for (const run of yml.matchAll(/run: (?:\|\n((?: {10}.*\n)+)|(.*))/g)) assert.doesNotMatch(run[1] ?? run[2], /\$\{\{/, 'inputs never go straight into a command');
});
