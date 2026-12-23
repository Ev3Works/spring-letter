// bouquet engine: parametric flowers -> point cloud -> z-buffered grid of colored cells.
// Pure JS. No DOM, no Node APIs, no dependencies: the same file runs in Safari and in Node.
export const TAU = Math.PI * 2;
const GOLDEN = Math.PI * (3 - Math.sqrt(5)), DEG = Math.PI / 180;
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = a => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
const shade = (c, k) => [c[0] * k, c[1] * k, c[2] * k];
function random(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

// ---------- point cloud ----------
class Cloud {
  constructor(spacing) { this.spacing = spacing; this.p = []; this.n = []; this.c = []; }
  // point(u,v) -> [x,y,z] and color(u,v) -> [r,g,b], u and v in 0..1.
  // The number of samples follows the real size of the surface, so nothing has holes.
  surface(point, color, frame) {
    const P = (u, v) => { const q = point(u, v); return frame ? [0, 1, 2].map(i => frame.o[i] + q[0] * frame.x[i] + q[1] * frame.y[i] + q[2] * frame.z[i]) : q; };
    const longest = f => { let m = 0; for (let j = 0; j <= 6; j++) { let l = 0, a = f(0, j / 6); for (let i = 1; i <= 24; i++) { const b = f(i / 24, j / 6); l += Math.hypot(...sub(a, b)); a = b; } m = Math.max(m, l); } return m; };
    const nu = Math.max(4, Math.ceil(longest((s, t) => P(s, t)) / this.spacing)), nv = Math.max(4, Math.ceil(longest((s, t) => P(t, s)) / this.spacing)), e = 1e-3;
    for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) {
      const u = (i + 0.5) / nu, v = (j + 0.5) / nv, a = P(u, v), n = norm(cross(sub(P(u + e, v), a), sub(P(u, v + e), a)));
      this.p.push(a[0], a[1], a[2]); this.n.push(n[0], n[1], n[2]); const c = color(u, v); this.c.push(c[0], c[1], c[2]);
    }
  }
  done() { return { count: this.p.length / 3, p: new Float32Array(this.p), n: new Float32Array(this.n), c: new Float32Array(this.c) }; }
}
// local axes for a flower: y points out of the bouquet, spin turns it on its stem
function frameFor(axis, spin, o) {
  const y = norm(axis), x0 = norm(cross(Math.abs(y[1]) < 0.95 ? [0, 1, 0] : [1, 0, 0], y)), z0 = cross(x0, y), c = Math.cos(spin), s = Math.sin(spin);
  return { o, y, x: x0.map((v, i) => v * c + z0[i] * s), z: z0.map((v, i) => v * c - x0[i] * s) };
}
const DOME = [0, -0.42, 0], out = (d, r) => d.map((v, i) => DOME[i] + v * r);

// ---------- flowers: (cloud, frame, colors, size, random) ----------
export const FLOWERS = {
  lily: { radius: 1.6, add(cl, f, col, k) {
    for (let i = 0; i < 6; i++) {
      const a = TAU * i / 6, ca = Math.cos(a), sa = Math.sin(a), wide = i % 2 ? 0.33 : 0.23, len = 1.12 * k;
      cl.surface((u, v) => {
        const t = (v - 0.5) * 2, w = wide * k * Math.pow(Math.sin(Math.PI * Math.pow(0.04 + 0.955 * u, 0.75)), 0.8), bend = 0.25 + 1.55 * u;
        const r = len * (u * 0.35 + Math.sin(bend * u) * 0.65), h = len * (0.52 * Math.sin(Math.PI * 0.72 * u) - 0.18 * u * u) + 0.10 * t * t * k + 0.03 * Math.sin(9 * u + i) * t;
        return [r * ca - t * w * sa, h, r * sa + t * w * ca];
      }, (u, v) => {
        const t = Math.abs(v - 0.5) * 2; let c = mix(mix(col.deep, col.main, smooth(0, 0.5, t)), col.edge, clamp(smooth(0.45, 1, t) + smooth(0.8, 1, u) * 0.6));
        if (u > 0.15 && u < 0.62 && t < 0.7 && Math.sin(u * 61 + v * 37) * Math.sin(v * 53 - u * 29) > 0.72) c = mix(c, col.spot, 0.75);
        return u < 0.12 ? mix(col.throat, c, u / 0.12) : c;
      }, f);
      const cb = Math.cos(a + TAU / 12), sb = Math.sin(a + TAU / 12), stem = s => [cb * (0.05 + 0.34 * s * s) * k, (0.08 + 0.72 * s) * k, sb * (0.05 + 0.34 * s * s) * k];
      cl.surface((u, v) => { const q = stem(u), n = v * TAU, r = 0.018 * k; return [q[0] + r * Math.cos(n), q[1], q[2] + r * Math.sin(n)]; }, () => [224, 226, 172], f);
      cl.surface((u, v) => { const q = stem(1), n = v * TAU, w = 0.036 * k * Math.sin(Math.PI * u), l = (u - 0.5) * 0.22 * k; return [q[0] - sb * l + w * Math.cos(n) * cb, q[1] + w * Math.sin(n), q[2] + cb * l + w * Math.cos(n) * sb]; }, () => [190, 78, 22], f);
    }
  } },
  rose: { radius: 1.5, add(cl, f, col, k) { petals(cl, f, col, k, 17, 0.46, 0) } },
  peony: { radius: 1.42, add(cl, f, col, k) { petals(cl, f, col, k * 1.22, 26, 0.47, 0.05) } },
  tulip: { radius: 1.45, add(cl, f, col, k) {
    for (let i = 0; i < 6; i++) {
      const a = TAU * i / 6, inner = i % 2 ? 1 : 0.9;
      cl.surface((u, v) => { const t = (v - 0.5) * 2, r = 0.40 * k * inner * Math.pow(Math.sin(Math.PI * (0.06 + 0.76 * u)), 0.7), n = a + t * 0.64 * Math.pow(Math.max(0, 1 - Math.pow(u, 3.2)), 0.6); return [r * Math.cos(n), (0.98 * u - 0.05 * t * t) * k, r * Math.sin(n)]; },
        (u, v) => mix(mix(col.deep, col.main, smooth(0, 0.7, u)), col.edge, clamp(smooth(0.6, 1, Math.abs(v - 0.5) * 2) * 0.5 + smooth(0.75, 1, u) * 0.5)), f);
    }
  } },
  sunflower: { radius: 1.55, add(cl, f, col, k) { rays(cl, f, col, k, 17, 2, 0.31, 0.115) } },
  daisy: { radius: 1.58, add(cl, f, col, k) { rays(cl, f, col, k * 0.74, 19, 2, 0.20, 0.085) } },
};
function petals(cl, f, col, k, count, size, ruffle) { // rose and peony: nested petals, each a curve from the heart to a rolled lip, opening outward
  const curve = (a, b, c, u) => (1 - u) * (1 - u) * a + 2 * u * (1 - u) * b + u * u * c, z = k * size / 0.46;
  for (let i = 0; i < count; i++) {
    const open = i / (count - 1), half = 1.2 - 0.5 * open, turn = GOLDEN * i + 0.3 * Math.sin(i * 1.7);
    cl.surface((u, v) => {
      const t = (v - 0.5) * 2, s = (0.14 + 0.86 * u) * (1 - 0.17 * t * t) * (1 + ruffle * Math.sin(t * 9 + i * 2) * u), lip = Math.pow(u, 6) * open;
      const r = curve(0.03 + 0.10 * open, 0.07 + 0.36 * open, 0.05 + 0.44 * open, s) + 0.07 * lip, h = curve(0.02, 0.30 - 0.05 * open, 0.52 - 0.36 * open * open, s) - 0.05 * lip, n = turn + t * half;
      return [r * z * Math.cos(n), h * z, r * z * Math.sin(n)];
    }, (u, v) => mix(col.deep, col.main, clamp(0.12 + 0.95 * Math.pow(u, 1.4) - 0.10 * Math.pow(Math.abs(v - 0.5) * 2, 3) + (i % 3) * 0.04)), f);
  }
}
function rays(cl, f, col, k, count, rings, disc, wide) { // sunflower and daisy: flat petals round a seed disc
  for (let ring = 0; ring < rings; ring++) for (let i = 0; i < count; i++) {
    const a = TAU * (i + ring * 0.5) / count, ca = Math.cos(a), sa = Math.sin(a);
    cl.surface((u, v) => { const t = (v - 0.5) * 2, w = wide * k * Math.pow(Math.sin(Math.PI * (0.08 + 0.915 * u)), 0.8), r = (disc * 0.87 + 0.48 * u) * k; return [r * ca - t * w * sa, (0.10 - ring * 0.05 + 0.10 * Math.sin(Math.PI * u) - 0.12 * u * u + 0.03 * t * t) * k, r * sa + t * w * ca]; },
      (u, v) => mix(col.deep, col.main, smooth(0, 0.6, u + 0.2 * Math.abs(v - 0.5))), f);
  }
  cl.surface((u, v) => { const r = disc * k * u, n = v * TAU; return [r * Math.cos(n), (0.16 - 0.10 * u * u) * k, r * Math.sin(n)]; }, (u, v) => mix(col.seedDark, col.seedLight, smooth(0.2, 1, u) * (0.6 + 0.4 * Math.sin(v * 132 + u * 60))), f);
}

// ---------- the bouquet ----------
function domeDirections(n, maxPolar) { return Array.from({ length: n }, (_, i) => { const y = 1 - (i + 0.5) / n * (1 - Math.cos(maxPolar)), r = Math.sqrt(1 - y * y), a = GOLDEN * i; return [r * Math.cos(a), y, r * Math.sin(a)]; }); }
// spread each kind evenly: the next flower goes where its own kind is farthest away
function assign(dirs, parts) {
  const total = parts.reduce((s, p) => s + p.share, 0), left = parts.map(p => Math.round(p.share / total * dirs.length)), slot = dirs.map(() => -1), used = parts.map(() => []);
  for (let n = 0; n < dirs.length; n++) {
    let k = left.indexOf(Math.max(...left)); left[k]--;
    let best = -1, score = -1; dirs.forEach((d, i) => { if (slot[i] >= 0) return; const s = Math.min(2, ...used[k].map(j => Math.acos(clamp(dot(d, dirs[j]), -1, 1)))); if (s > score) { score = s; best = i; } });
    slot[best] = k; used[k].push(best);
  }
  return slot;
}
export function build(recipe, spacing = 0.022) {
  const cl = new Cloud(spacing), rand = random(recipe.seed ?? 4), dirs = domeDirections(recipe.count, 1.42), slot = assign(dirs, recipe.flowers);
  dirs.forEach((d, i) => { const it = recipe.flowers[slot[i]], F = FLOWERS[it.kind], col = Object.fromEntries(Object.entries(it.colors).map(([a, b]) => [a, hex(b)])); F.add(cl, frameFor(d, rand() * TAU, out(d, F.radius)), col, (it.size ?? 1) * (0.95 + 0.10 * rand())); });
  // leaves go into the widest gaps between flowers
  const taken = [...dirs];
  for (let n = 0; n < 26; n++) {
    let best, score = -1; for (const d of domeDirections(160, 1.55)) { const s = Math.min(...taken.map(t => Math.acos(clamp(dot(d, t), -1, 1)))); if (s > score) { score = s; best = d; } }
    taken.push(best); if (score < 0.27) break; const f = frameFor(best, rand() * TAU, out(best, 1.36));
    cl.surface((u, v) => { const t = (v - 0.5) * 2, w = 0.17 * Math.sin(Math.PI * Math.pow(0.03 + 0.965 * u, 0.8)); return [u * 0.62, 0.30 * Math.sin(u * 2) + 0.05 * t * t, t * w]; }, (u, v) => mix([16, 46, 26], [104, 158, 74], 0.2 + 0.6 * Math.abs(v - 0.5) * 2), f);
  }
  cl.surface((u, v) => { const a = u * 1.8, b = v * TAU; return out([Math.sin(a) * Math.cos(b), Math.cos(a), Math.sin(a) * Math.sin(b)], 1.34); }, (u, v) => mix([14, 38, 22], [30, 66, 36], 0.5 + 0.5 * Math.sin(v * 90) * Math.sin(u * 40)));
  // paper: two pleated layers with pointed corners, then the skirt below the tie
  const dark = hex(recipe.wrap.dark), light = hex(recipe.wrap.light), rib = hex(recipe.wrap.ribbon);
  const folds = (n, L) => 0.6 * Math.cos(n * 13 + L * 2.2) + 0.4 * Math.cos(n * 29 + L);
  for (let L = 0; L < 2; L++) cl.surface((u, v) => {
    const n = v * TAU, rim = 0.965 + 0.065 * Math.cos(n * (5 + 2 * L) + L * 1.3), s = u * rim, r = 0.31 + s * (1.72 + 0.26 * (1 - s)) + L * 0.05 + 0.035 * folds(n, L) * s;
    return [r * Math.cos(n), -3.05 + 2.76 * s, r * Math.sin(n)];
  }, (u, v) => mix(mix(dark, light, clamp(0.52 + 0.14 * folds(v * TAU, L) + 0.34 * u)), [255, 242, 245], u > 0.975 ? 0.65 : 0));
  cl.surface((u, v) => { const n = v * TAU, w = Math.cos(n * 16), r = 0.31 + Math.sqrt(u) * (0.44 + 0.05 * w); return [r * Math.cos(n), -3.05 - 0.70 * u + 0.05 * w * u, r * Math.sin(n)]; }, (u, v) => mix(dark, light, 0.52 + 0.30 * u + 0.15 * Math.cos(v * TAU * 16)));
  // ribbon: band, two loops, two tails
  cl.surface((u, v) => [0.37 * Math.cos(v * TAU), -3.16 + 0.22 * u, 0.37 * Math.sin(v * TAU)], u => mix(shade(rib, 0.7), rib, u));
  for (const s of [-1, 1]) {
    cl.surface((u, v) => { const n = u * TAU, r = 0.66 * Math.sin(n / 2); return [s * (0.05 + r), -3.0 + 0.27 * Math.sin(n) * (0.4 + r) + 0.10 * r, 0.42 + (v - 0.5) * 0.30 + 0.05 * Math.sin(n)]; }, u => mix(shade(rib, 0.62), rib, 0.5 + 0.5 * Math.sin(u * TAU)));
    cl.surface((u, v) => [s * (0.05 + 0.34 * u + 0.05 * Math.sin(u * 6)) + (v - 0.5) * 0.17, -3.08 - 0.80 * u, 0.46 + 0.30 * u + 0.05 * Math.sin(u * 7)], u => mix(rib, shade(rib, 0.7), 0.5 + 0.5 * Math.sin(u * 7)));
  }
  cl.surface((u, v) => { const a = u * Math.PI, b = v * TAU; return [0.10 * Math.sin(a) * Math.cos(b), -3.04 + 0.10 * Math.cos(a), 0.47 + 0.08 * Math.sin(a) * Math.sin(b)]; }, () => rib);
  const c = cl.done(), r2 = random(9); // when each point lands during the intro: bottom to top, with jitter
  c.arrive = new Float32Array(c.count); for (let i = 0; i < c.count; i++) c.arrive[i] = 0.10 + 0.72 * clamp((c.p[i * 3 + 1] + 3.85) / 5.9) + 0.10 * r2();
  return c;
}

// ---------- the butterfly: does not turn with the bouquet, one lap per loop ----------
export function butterflyPosition(phase) { return [1.75 * Math.cos(phase + 1.2), 0.92 + 0.24 * Math.sin(2 * phase), 1.9 * Math.sin(phase + 1.2)]; }
export function butterfly(phase, spacing = 0.022) {
  const cl = new Cloud(spacing), flap = 0.15 + 0.95 * (0.5 + 0.5 * Math.sin(phase * 30)), f = frameFor([0, 0.62, 0.78], phase * 1 + 0.6, butterflyPosition(phase));
  for (const s of [-1, 1]) for (const [len, wid, a] of [[0.60, 0.27, 0.55], [0.44, 0.23, -0.60]]) cl.surface((u, v) => {
    const t = (v - 0.5) * 2, w = wid * Math.pow(Math.sin(Math.PI * Math.pow(0.05 + 0.94 * u, 0.62)), 0.7), x = Math.max(0, u * len * Math.cos(a) - t * w * Math.sin(a)), z = u * len * Math.sin(a) + t * w * Math.cos(a);
    return [s * x * Math.cos(flap), x * Math.sin(flap), z];
  }, (u, v) => mix(mix([140, 228, 255], [30, 126, 246], u), [20, 32, 80], Math.max(smooth(0.88, 0.98, u), smooth(0.84, 0.97, Math.abs(v - 0.5) * 2))), f);
  cl.surface((u, v) => { const r = 0.035 * Math.sin(Math.PI * u), n = v * TAU; return [r * Math.cos(n), 0.02 + r * Math.sin(n), (u - 0.5) * 0.44]; }, () => [40, 34, 48], f);
  return cl.done();
}

// ---------- draw one frame ----------
const KEY = norm([-0.42, 0.70, 0.58]), RIM = norm([0.85, 0.25, 0.2]);
// phase 0..TAU is the turn. t < 1 is the intro (dust from the butterfly builds the bouquet), t = 1 is finished.
// Returns { cols, rows, rgb: Uint8ClampedArray(cols*rows*3), hit: Uint8Array(cols*rows) }. hit = 0 means empty.
export function render(bouquet, fly, { cols, rows, phase = 0, t = 1, start = 20, tilt = 24, distance = 16, fit = 6.45, centerY = -0.98 }) {
  const N = cols * rows, zb = new Float32Array(N).fill(1e9), rgb = new Float32Array(N * 3), hit = new Uint8Array(N);
  const cell = Math.max(fit / rows, 5.45 / cols), F = distance / cell, T = tilt * DEG, ct = Math.cos(T), st = Math.sin(T), yaw = phase + start * DEG;
  const from = t < 1 ? butterflyPosition((t - 1) * 2.6) : null;
  const draw = (k, C, S, intro) => {
    const { p, n, c } = k;
    for (let i = 0; i < k.count; i++) {
      const j = i * 3; let fresh = 0, x0 = p[j], y0 = p[j + 1], z0 = p[j + 2], x = x0 * C + z0 * S, z1 = -x0 * S + z0 * C;
      if (intro) { const age = t - k.arrive[i]; if (age < 0) { if (i % 14 || age < -0.16) continue; const q = 1 + age / 0.16, w = (1 - q) * 0.5, h = Math.sin(i * 12.9898) * 43758.5453, r = h - Math.floor(h) - 0.5; x = from[0] + (x - from[0]) * q + r * w * 2; y0 = from[1] + (y0 - from[1]) * q * q + Math.sin(i) * w * 0.5; z1 = from[2] + (z1 - from[2]) * q; fresh = 1; } else fresh = 1 - smooth(0, 0.14, age); }
      y0 -= centerY; const y = y0 * ct - z1 * st, z = y0 * st + z1 * ct, d = distance - z, g = F / d, X = Math.floor(cols / 2 + g * x), Y = Math.floor(rows / 2 - g * y);
      if (X < 0 || Y < 0 || X >= cols || Y >= rows) continue; const q = Y * cols + X; if (d >= zb[q]) continue;
      let nx = n[j] * C + n[j + 2] * S, nz = -n[j] * S + n[j + 2] * C, ny = n[j + 1] * ct - nz * st; nz = n[j + 1] * st + nz * ct; if (nz < 0) { nx = -nx; ny = -ny; nz = -nz; }
      const key = nx * KEY[0] + ny * KEY[1] + nz * KEY[2], rim = nx * RIM[0] + ny * RIM[1] + nz * RIM[2], l = 0.56 + (key > 0 ? 0.56 * key : 0) + (rim > 0 ? 0.20 * rim * rim : 0);
      const j3 = q * 3, a = l * (1 - fresh * 0.6), b = fresh * 0.6;
      zb[q] = d; hit[q] = 1; rgb[j3] = c[j] * a + 228 * b; rgb[j3 + 1] = c[j + 1] * a + 216 * b; rgb[j3 + 2] = c[j + 2] * a + 236 * b;
    }
  };
  draw(bouquet, Math.cos(yaw), Math.sin(yaw), t < 1); if (fly) draw(fly, 1, 0, false);
  for (let y = 1; y < rows - 1; y++) for (let x = 1; x < cols - 1; x++) { // fill pinholes
    const q = y * cols + x; if (hit[q] || hit[q - 1] !== 1 || hit[q + 1] !== 1 || hit[q - cols] !== 1 || hit[q + cols] !== 1) continue;
    for (let m = 0; m < 3; m++) rgb[q * 3 + m] = (rgb[(q - 1) * 3 + m] + rgb[(q + 1) * 3 + m] + rgb[(q - cols) * 3 + m] + rgb[(q + cols) * 3 + m]) / 4;
    zb[q] = zb[q - 1]; hit[q] = 2;
  }
  const o = new Uint8ClampedArray(N * 3);
  for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) { // darken cells that sit just behind an edge
    const q = y * cols + x; if (!hit[q]) continue; let front = zb[q];
    if (x > 0 && zb[q - 1] < front) front = zb[q - 1]; if (x < cols - 1 && zb[q + 1] < front) front = zb[q + 1];
    if (y > 0 && zb[q - cols] < front) front = zb[q - cols]; if (y < rows - 1 && zb[q + cols] < front) front = zb[q + cols];
    const g = 1.14 * (1 - 0.5 * clamp((zb[q] - front - 0.07) / 0.25));
    o[q * 3] = rgb[q * 3] * g; o[q * 3 + 1] = rgb[q * 3 + 1] * g; o[q * 3 + 2] = rgb[q * 3 + 2] * g;
  }
  return { cols, rows, rgb: o, hit };
}

// ---------- cells -> pixels ----------
// Each cell becomes size x size pixels carrying a tiny code character, which gives the woven "made of code" texture.
const GLYPHS = ['01100 01000 11000 01000 01100', '00110 00010 00011 00010 00110', '00010 00100 00100 00100 00010', '01000 00100 00100 00100 01000', '00000 11111 00000 11111 00000', '00100 00000 00100 00100 01000', '00001 00010 00100 01000 10000', '01110 10001 10001 10001 01110'].map(g => g.split(' ').join('').split('').map(Number));
export function paint(frame, size, background = [5, 5, 5]) {
  const { cols, rows, rgb, hit } = frame, W = cols * size, H = rows * size, data = new Uint8ClampedArray(W * H * 4), S = size * size;
  const masks = GLYPHS.map(g => Float32Array.from({ length: S }, (_, i) => { const x = i % size, y = (i / size) | 0; if (size < 5) return size > 1 && y === size - 1 ? 0.62 : 1; if (x === size - 1 || y === size - 1) return 0.55; return g[Math.floor(y * 5 / (size - 1)) * 5 + Math.floor(x * 5 / (size - 1))] ? 1 : 0.76; }));
  const px = new Uint32Array(data.buffer), [br, bg, bb] = background; px.fill((255 << 24 | bb << 16 | bg << 8 | br) >>> 0);
  for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
    const q = y * cols + x; if (!hit[q]) continue; const m = masks[(x + y * 5) % 8], r = rgb[q * 3], g = rgb[q * 3 + 1], b = rgb[q * 3 + 2];
    for (let j = 0, i = 0; j < size; j++) { let w = (y * size + j) * W + x * size; for (let n = 0; n < size; n++, i++, w++) { const k = m[i]; px[w] = (255 << 24 | Math.max(bb, b * k) << 16 | Math.max(bg, g * k) << 8 | Math.max(br, r * k)) >>> 0; } }
  }
  return { width: W, height: H, data };
}
