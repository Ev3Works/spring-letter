import test from 'node:test';
import assert from 'node:assert/strict';
import { cleanNote, nextState } from '../scripts/set-state.mjs';

test('blank keeps, none clears', () => {
  for (const blank of ['', '   ', undefined, '\n\t']) assert.equal(cleanNote(blank, 'old'), 'old');
  for (const none of ['none', ' None ', 'NONE']) assert.equal(cleanNote(none, 'old'), '');
  assert.equal(cleanNote('none of them'), 'none of them');
});
test('keeps emoji, quotes and anything that looks like code as plain text', () => {
  for (const s of ['Hi 🌷👩‍❤️‍👩🇺🇸', `"It's" ‘you’`, '$(whoami)', '`id`; rm -rf /', '<script>alert(1)</script>']) assert.equal(cleanNote(s), s);
});
test('strips control characters', () => {
  assert.equal(cleanNote('  a\nb\u0000\u001b[31mc\u202e  '), 'a b[31mc');
  assert.equal(cleanNote('a\ud83c'), 'a');
});
test('cuts at 110 without splitting an emoji', () => {
  assert.equal(cleanNote('x'.repeat(500)).length, 110);
  const family = '👩‍👩‍👧‍👦';
  assert.equal(cleanNote('x'.repeat(109) + family + 'yyy'), 'x'.repeat(109) + family);
  assert.equal(cleanNote(family.repeat(500)), family.repeat(110));
});
test('flower must be a recipe', () => {
  assert.deepEqual(nextState({ flower: 'lily', note: 'old' }, 'tulip', ''), { flower: 'tulip', note: 'old' });
  for (const bad of ['', 'cactus', 'constructor']) assert.throws(() => nextState({ note: '' }, bad, ''), /Unknown flower/);
});
