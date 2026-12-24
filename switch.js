const SITE = "__SITE__";
const REPO = "__REPO__";
const FLOWERS = __FLOWERS__;

// Changes the bouquet from the phone. Runs in Scriptable. The key stays in this phone's keychain.
const KEY = "bouquet-switch-key";

async function ask(title, message, buttons, cancel, setup) {
  const a = new Alert();
  a.title = title;
  a.message = message;
  if (setup) setup(a);
  for (const b of buttons) a.addAction(b);
  if (cancel) a.addCancelAction(cancel);
  return { choice: await a.presentAlert(), text: () => a.textFieldValue(0) };
}
const tell = (title, message) => ask(title, message, ["OK"]);

// What she sees now, or null when it can't be read.
async function current() {
  try {
    const r = new Request(`${SITE}/state/current.json?t=${Date.now()}`);
    r.timeoutInterval = 5;
    const s = await r.loadJSON();
    return r.response.statusCode === 200 && s && typeof s.flower === "string" ? { flower: s.flower, note: String(s.note || "") } : null;
  } catch (e) { return null; }
}

async function getKey() {
  if (Keychain.contains(KEY)) return Keychain.get(KEY);
  let message = "Paste the key you made on GitHub. It stays on this iPhone.";
  while (true) {
    const a = await ask("Add your key", message, ["Save"], "Cancel", x => x.addSecureTextField("Key", ""));
    if (a.choice === -1) return null;
    const key = a.text().trim();
    if (/^github_pat_\w+$/.test(key)) return key;
    message = "That isn't the key. It starts with github_pat_. Copy it on GitHub and paste it here.";
  }
}

async function send(key, flower, note) {
  try {
    const r = new Request(`https://api.github.com/repos/${REPO}/actions/workflows/bouquet.yml/dispatches`);
    r.method = "POST";
    r.timeoutInterval = 20;
    r.headers = { Authorization: `Bearer ${key}`, Accept: "application/vnd.github+json", "Content-Type": "application/json", "User-Agent": "bouquet-switch" };
    r.body = JSON.stringify({ ref: "main", inputs: { flower, note } });
    await r.loadString();
    return r.response.statusCode;
  } catch (e) { return 0; }
}

async function run() {
  let key = await getKey();
  if (!key) return;
  const now = await current();
  const names = Object.keys(FLOWERS);
  const pick = await ask("Which flowers?", "", names.map(n => FLOWERS[n] + (now && now.flower === n ? " ✓" : "")), "Cancel");
  if (pick.choice === -1) return;
  const flower = names[pick.choice];
  const hint = now ? "This is what the page will show. Leave it blank for no note." : "Leave it blank to keep the note that is there now.";
  const n = await ask(FLOWERS[flower], `${hint} Anyone can read notes, even old ones.`, ["Send"], "Cancel", a => a.addTextField("Note", now ? now.note : ""));
  if (n.choice === -1) return;
  // the workflow keeps the old note when it gets a blank one, and removes it when it gets "none"
  const note = n.text().trim() || (now ? "none" : "");
  while (true) {
    const status = await send(key, flower, note);
    if (status === 200 || status === 204) {
      Keychain.set(KEY, key);
      return tell("Sent", `${FLOWERS[flower]} will be on the page in a few minutes. The widget follows when it next refreshes, or with a tap on ↻.`);
    }
    if (![401, 403, 404].includes(status)) {
      return tell("Not sent", status ? `GitHub answered with error ${status}. Please try again in a minute.` : "GitHub didn't answer. Check your internet and try again.");
    }
    if (Keychain.contains(KEY)) Keychain.remove(KEY);
    const again = await ask("The key didn't work", "It may have run out, or it isn't set for this project. Make a new one with the setup page.", ["Add a new key", "Open setup page"], "Cancel");
    if (again.choice === 1) { Safari.open(`${SITE}/switch.html`); return; }
    if (again.choice === -1) return;
    key = await getKey();
    if (!key) return;
  }
}

await run();
Script.complete();
