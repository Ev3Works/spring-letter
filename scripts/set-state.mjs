// Checks the flower and note, then writes state/current.json. Used by the "Change bouquet" workflow (FLOWER and NOTE in env).
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { RECIPES } from '../recipes.mjs';

export const LIMIT = 110;
export function cleanNote(raw, current = '') {
  const text = String(raw ?? '').toWellFormed().replaceAll('\uFFFD', '')
    .replace(/[\t\n\v\f\r\u0085\u2028\u2029]+/g, ' ').replace(/[\p{Cc}\u202A-\u202E\u2066-\u2069]/gu, '').trim();
  if (!text) return current;
  if (text.toLowerCase() === 'none') return '';
  const letters = [...new Intl.Segmenter('en', { granularity: 'grapheme' }).segment(text)]; // an emoji counts as one and is never split
  return letters.slice(0, LIMIT).map(s => s.segment).join('').trim();
}
export function nextState(current, flower, note) {
  if (!Object.hasOwn(RECIPES, flower)) throw new Error(`Unknown flower "${flower}". Use one of: ${Object.keys(RECIPES).join(', ')}`);
  return { flower, note: cleanNote(note, current.note ?? '') };
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const file = new URL('../state/current.json', import.meta.url);
  const next = nextState(JSON.parse(readFileSync(file, 'utf8')), process.env.FLOWER ?? '', process.env.NOTE);
  writeFileSync(file, `{ "flower": ${JSON.stringify(next.flower)}, "note": ${JSON.stringify(next.note)} }\n`);
  console.log('Bouquet set to', next.flower);
}
