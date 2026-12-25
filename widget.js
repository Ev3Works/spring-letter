const SITE = "__SITE__";

// A bouquet for the Home Screen. Runs in Scriptable, small or large size.
const fm = FileManager.local();
const DIR = fm.joinPath(fm.documentsDirectory(), "bouquet");
const MEMORY = fm.joinPath(DIR, "memory.json");
const SIZES = ["small", "large"];
const pad = n => String(n).padStart(2, "0");
const nameOf = (stamp, size, i) => `${stamp}-${size}-${pad(i)}.png`;
const pathOf = (stamp, size, i) => fm.joinPath(DIR, nameOf(stamp, size, i));

function goodState(s) {
  return !!s && /^[0-9a-f]{10}$/.test(s.stamp) && Number.isInteger(s.frames) && s.frames > 0 && s.frames <= 100;
}

// Memory: the newest bouquet known, and the picture each size showed last.
function readMemory() {
  const memory = { state: null, shown: { small: null, large: null } };
  try {
    if (!fm.fileExists(MEMORY)) return memory; // asking first keeps Scriptable's log clean
    const m = JSON.parse(fm.readString(MEMORY));
    if (goodState(m.state)) memory.state = m.state;
    for (const s of SIZES) {
      const last = m.shown ? m.shown[s] : m.index && { stamp: m.stamp, i: m.index[s] }; // the second form is from the first version
      if (last && /^[0-9a-f]{10}$/.test(last.stamp) && Number.isInteger(last.i)) memory.shown[s] = { stamp: last.stamp, i: last.i };
    }
  } catch (e) {}
  return memory;
}

// A short diary of the last widget runs. It stays on the phone and is printed when the script is played in the app.
const started = Date.now(), DIARY = fm.joinPath(DIR, "diary.txt");
function readDiary() { try { return fm.fileExists(DIARY) ? fm.readString(DIARY).split("\n") : []; } catch (e) { return []; } }
function note(text) {
  if (config.runsInApp) return;
  try { fm.writeString(DIARY, readDiary().concat(`${config.widgetFamily} ${((Date.now() - started) / 1000).toFixed(1)}s ${text}`).slice(-40).join("\n")); } catch (e) {}
}

// Gives up waiting after some seconds, because a widget that runs too long is stopped by iOS and keeps its old picture.
function within(seconds, job) {
  return Promise.race([job, new Promise(done => Timer.schedule(seconds * 1000, false, () => done(null)))]);
}

async function fetchState() {
  try {
    const r = new Request(`${SITE}/state/current.json?t=${Date.now()}`);
    r.timeoutInterval = 5;
    const s = await r.loadJSON();
    return r.response.statusCode === 200 && goodState(s) ? { stamp: s.stamp, frames: s.frames } : null;
  } catch (e) { return null; }
}

// Downloads one still to the phone. True when it is there.
async function download(stamp, size, i, seconds) {
  const path = pathOf(stamp, size, i);
  try {
    if (fm.fileExists(path)) return true;
    const r = new Request(`${SITE}/stills/${stamp}/${size}-${pad(i)}.png`);
    r.timeoutInterval = seconds;
    const data = await r.load();
    const type = r.response.mimeType;
    if (r.response.statusCode !== 200 || (type && !/^image\//.test(type))) return false;
    fm.write(path, data);
    return true;
  } catch (e) { return false; }
}

function readStill(path) {
  try {
    const image = fm.readImage(path);
    if (image && image.size.width > 0) return image;
  } catch (e) {}
  try { fm.remove(path); } catch (e) {}
  return null;
}

// Without the picture we want: the next one of the same bouquet that is on the phone, so the widget still turns.
function nextSaved(size, last, step) {
  try {
    const saved = fm.listContents(DIR).map(f => f.match(/^([0-9a-f]{10})-(small|large)-(\d\d)\.png$/)).filter(m => m && m[2] === size).map(m => ({ stamp: m[1], i: Number(m[3]) }));
    const stamp = last && saved.some(s => s.stamp === last.stamp) ? last.stamp : saved.length ? saved[0].stamp : null;
    const from = last && last.stamp === stamp ? last.i + step : 0, distance = s => (s.i - from + 200) % 100;
    for (const s of saved.filter(s => s.stamp === stamp).sort((a, b) => distance(a) - distance(b))) {
      const image = readStill(pathOf(s.stamp, size, s.i));
      if (image) return { image, last: s };
    }
  } catch (e) {}
  return null;
}

function base() {
  const w = new ListWidget();
  w.backgroundColor = new Color("#050505");
  w.url = `${SITE}/`;
  w.refreshAfterDate = new Date(Date.now() + 15 * 60 * 1000);
  return w;
}

function message(text) {
  const w = base(), t = w.addText(text);
  t.textColor = new Color("#ffffff", 0.7);
  t.font = Font.systemFont(13);
  t.centerAlignText();
  return w;
}

// iOS 27.2 and later can show the wallpaper around the flowers. Older versions keep the black background.
function canBeClear() {
  try {
    const [major, minor = 0] = Device.systemVersion().split(".").map(Number);
    return major > 27 || (major === 27 && minor >= 2);
  } catch (e) { return false; }
}

function picture(image) {
  const w = base();
  w.setPadding(0, 0, 0, 0);
  if (canBeClear()) { try { w.backgroundStyle = "transparent"; } catch (e) {} }
  // the picture sits in a stack that fills the widget, because a transparent widget has no background image
  const box = w.addStack();
  box.layoutVertically();
  box.backgroundImage = image;
  box.addSpacer();
  const row = box.addStack();
  row.layoutHorizontally();
  row.setPadding(0, 10, 10, 10);
  row.addSpacer();
  try { if (typeof row.addButton === "function") row.addButton("↻", { id: "turn" }); } catch (e) {}
  return w;
}

function save(size, last, state) {
  const m = readMemory(); // read again: the other size may have saved meanwhile
  m.shown[size] = last;
  fm.writeString(MEMORY, JSON.stringify({ state: state || m.state, shown: m.shown }));
}

// Only this size: the other one may still need its old pictures.
function forgetOld(stamp, size) {
  for (const f of fm.listContents(DIR)) if (f.endsWith(".png") && f.includes(`-${size}-`) && !f.startsWith(stamp + "-")) { try { fm.remove(fm.joinPath(DIR, f)); } catch (e) {} }
}

// One at a time and for a few seconds at most: the pictures for the next tap and the next refresh.
async function fetchAhead(state, size, i) {
  const end = Date.now() + 4000;
  await within(4, (async () => { for (const n of [3, 1, 6, 4]) if (Date.now() < end) await download(state.stamp, size, (i + n) % state.frames, 4); })());
}

async function fetchAll(state) {
  const jobs = [];
  for (const size of SIZES) for (let i = 0; i < state.frames; i++) jobs.push([size, i]);
  const worker = async () => { while (jobs.length) { const [size, i] = jobs.shift(); await download(state.stamp, size, i, 15); } };
  await Promise.all([worker(), worker(), worker(), worker()]);
}

function show(widget) {
  Script.setWidget(widget);
}

async function wanted(state, size, i) {
  // a damaged copy is deleted by readStill, then fetched once more
  for (let go = 0; go < 2; go++) if (await download(state.stamp, size, i, 6)) { const image = readStill(pathOf(state.stamp, size, i)); if (image) return image; }
  return null;
}

async function run() {
  const size = config.runsInApp ? "small" : config.widgetFamily;
  if (!SIZES.includes(size)) return show(message("Use the small or large size"));
  if (config.runsInApp) for (const line of readDiary()) console.log(line);
  let widget, state = null, isNew = false, last = null;
  try {
    if (!fm.fileExists(DIR)) fm.createDirectory(DIR, true);
    const memory = readMemory(), before = memory.shown[size];
    const step = args.widgetAction && args.widgetAction.id === "turn" ? 3 : 1;
    note(step === 3 ? "tap" : "refresh");
    const fresh = await within(5, fetchState());
    state = fresh || memory.state;
    note(fresh ? "found " + fresh.stamp : "no answer");
    if (state) {
      const i = before && before.stamp === state.stamp ? (before.i + step) % state.frames : 0;
      const image = await within(8, wanted(state, size, i));
      if (image) { widget = picture(image); last = { stamp: state.stamp, i }; isNew = true; }
    }
    if (!widget) {
      const saved = nextSaved(size, before, step);
      if (saved) { widget = picture(saved.image); last = saved.last; }
    }
    note(last ? `${isNew ? "shows" : "falls back to"} ${last.stamp} ${last.i}` : "has no picture");
  } catch (e) { note("problem: " + e); }
  show(widget || message("Open Scriptable once with internet"));
  try {
    if (last) save(size, last, isNew ? state : null);
    if (isNew) {
      forgetOld(state.stamp, size);
      if (config.runsInApp) { await fetchAll(state); forgetOld(state.stamp, "large"); }
      else await fetchAhead(state, size, last.i);
    }
  } catch (e) { note("problem: " + e); }
  note("done");
  if (config.runsInApp) await (widget || message("Open Scriptable once with internet")).presentSmall();
}

await run();
Script.complete();
