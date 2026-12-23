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

function readMemory() {
  const empty = { stamp: null, state: null, index: { small: null, large: null } };
  try {
    if (!fm.fileExists(MEMORY)) return empty; // asking first keeps Scriptable's log clean
    const m = JSON.parse(fm.readString(MEMORY));
    if (!goodState(m.state)) return empty;
    const index = {};
    for (const s of SIZES) index[s] = m.index && Number.isInteger(m.index[s]) ? m.index[s] : null;
    return { stamp: m.stamp, state: m.state, index };
  } catch (e) { return empty; }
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

function newestStill(size) {
  try {
    const files = fm.listContents(DIR).filter(f => f.includes(`-${size}-`) && f.endsWith(".png"))
      .map(f => { const path = fm.joinPath(DIR, f); return { path, time: Number(fm.modificationDate(path)) || 0 }; })
      .sort((a, b) => b.time - a.time);
    for (const f of files) { const image = readStill(f.path); if (image) return image; }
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

function save(size, i, state) {
  const m = readMemory(); // read again: the other size may have saved meanwhile
  const index = m.stamp === state.stamp ? m.index : { small: null, large: null };
  index[size] = i;
  fm.writeString(MEMORY, JSON.stringify({ stamp: state.stamp, state, index }));
}

function forgetOld(stamp) {
  for (const f of fm.listContents(DIR)) if (f.endsWith(".png") && !f.startsWith(stamp + "-")) { try { fm.remove(fm.joinPath(DIR, f)); } catch (e) {} }
}

async function fetchAhead(state, size, i) {
  const wait = new Promise(done => Timer.schedule(4000, false, done));
  await Promise.race([wait, Promise.all([1, 3, 4, 6].map(n => download(state.stamp, size, (i + n) % state.frames, 4)))]);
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

async function run() {
  const size = config.runsInApp ? "small" : config.widgetFamily;
  if (!SIZES.includes(size)) return show(message("Use the small or large size"));
  let widget, chosen = null;
  try {
    if (!fm.fileExists(DIR)) fm.createDirectory(DIR, true);
    const memory = readMemory();
    const state = (await fetchState()) || memory.state;
    if (state) {
      const before = memory.stamp === state.stamp ? memory.index[size] : null;
      const step = args.widgetAction && args.widgetAction.id === "turn" ? 3 : 1;
      const i = before === null ? 0 : (before + step) % state.frames;
      let image = null;
      if (await download(state.stamp, size, i, 10)) image = readStill(pathOf(state.stamp, size, i));
      // a damaged copy was just deleted: fetch it once more
      if (!image && await download(state.stamp, size, i, 10)) image = readStill(pathOf(state.stamp, size, i));
      if (image) { widget = picture(image); chosen = { state, i }; }
    }
  } catch (e) {}
  if (!widget) {
    const old = newestStill(size);
    widget = old ? picture(old) : message("Open Scriptable once with internet");
  }
  show(widget);
  if (chosen) {
    try {
      save(size, chosen.i, chosen.state);
      forgetOld(chosen.state.stamp);
      if (config.runsInApp) await fetchAll(chosen.state);
      else await fetchAhead(chosen.state, size, chosen.i);
    } catch (e) {}
  }
  if (config.runsInApp) await widget.presentSmall();
}

await run();
Script.complete();
