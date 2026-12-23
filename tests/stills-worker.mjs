// Checks one flower on its own thread, so six flowers can be checked side by side.
import { parentPort, workerData } from 'node:worker_threads';
import { build, paint } from '../engine.mjs';
import { RECIPES } from '../recipes.mjs';
import { still, clearBackground, FRAMES, SIZES, SPACING } from '../scripts/build-site.mjs';

const bouquet = build(RECIPES[workerData], SPACING), report = { points: bouquet.count, border: [], clear: {}, jumps: {} };
for (const size of Object.keys(SIZES)) {
  let first, before; const steps = [];
  const step = (a, b) => { let s = 0; for (let i = 0; i < a.length; i++) s += Math.abs(a[i] - b[i]); return s / a.length; };
  for (let n = 0; n < FRAMES; n++) {
    const { cols, rows, rgb, hit } = still(bouquet, size, n);
    let touched = 0, filled = 0;
    for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) if (hit[y * cols + x]) { filled++; if (!x || !y || x === cols - 1 || y === rows - 1) touched++; }
    if (touched || filled < cols * rows * 0.2) report.border.push(`${size}-${n}: ${touched} border cells, ${filled} filled`);
    if (n === 0) { const { cell } = SIZES[size], px = paint(still(bouquet, size, 0), cell), d = clearBackground(px, { cols, hit }, cell).data; let clear = 0; for (let i = 3; i < d.length; i += 4) if (d[i] === 0) clear++; report.clear[size] = clear === hit.reduce((s, h) => s + (h ? 0 : 1), 0) * cell * cell && d[3] === 0; }
    if (before) steps.push(step(before, rgb)); else first = rgb;
    before = rgb;
  }
  report.jumps[size] = { loop: step(before, first), largest: Math.max(...steps) };
}
parentPort.postMessage(report);
