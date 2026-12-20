"use strict";
/* Checks that keep the files in step with each other: every script is loaded by
   the page and cached for offline use, the pre-lock script reads the same storage
   key as the app, and every message written in the UI code has a translation. */
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const ROOT = path.join(__dirname, "..");
const read = (f) => fs.readFileSync(path.join(ROOT, f), "utf8");
const list = (dir) =>
  fs
    .readdirSync(path.join(ROOT, dir))
    .filter((f) => f.endsWith(".js"))
    .map((f) => dir + "/" + f);

const html = read("index.html");
const sw = read("sw.js");
const scripts = [...html.matchAll(/<script src="([^"]+)"/g)].map((m) => m[1]);
const core = vm.runInNewContext(sw.replace(/self\.addEventListener[\s\S]*$/, "") + ";CORE", {
  self: {},
  Map: Map
});

test("index.html loads every script in js/core and js/ui, plus keys.js", () => {
  const want = list("js/core").concat(list("js/ui"), ["js/lang/keys.js", "js/main.js", "js/prelock.js"]);
  want.forEach((f) => assert.ok(scripts.includes(f), f + " is not loaded by index.html"));
  scripts.forEach((f) => assert.ok(fs.existsSync(path.join(ROOT, f)), f + " is loaded but doesn't exist"));
});

test("the core scripts load before the screens, and main.js loads last", () => {
  const pos = (f) => scripts.indexOf(f);
  list("js/core").forEach((c) => assert.ok(pos(c) < pos("js/ui/base.js"), c + " must load before js/ui/base.js"));
  assert.equal(scripts[scripts.length - 1], "js/main.js");
  assert.ok(pos("js/core/i18n.js") < pos("js/lang/keys.js"), "i18n.js must load before keys.js");
});

test("the service worker caches every script, language file, font and icon the app uses", () => {
  const want = list("js/core").concat(list("js/ui"), list("js/lang"), ["js/main.js", "js/prelock.js"]);
  fs.readdirSync(path.join(ROOT, "assets/fonts"))
    .filter((f) => f.endsWith(".woff2"))
    .forEach((f) => want.push("assets/fonts/" + f));
  want.forEach((f) => assert.ok(core.includes(f), f + " is missing from CORE in sw.js"));
  core.forEach((f) => assert.ok(f === "./" || fs.existsSync(path.join(ROOT, f)), f + " is in CORE but doesn't exist"));
});

test("the pre-lock script reads the same storage key as the app", () => {
  const ST = require("../js/core/store.js");
  assert.ok(read("js/prelock.js").includes('"' + ST.KEY + '"'), "js/prelock.js must use " + ST.KEY);
});

test("the page has a Content Security Policy that blocks requests to other sites", () => {
  const m = /<meta http-equiv="Content-Security-Policy" content="([^"]+)"/.exec(html);
  assert.ok(m, "no CSP meta tag");
  /* only the app's own site (for the optional challenge list) */
  assert.match(m[1], /connect-src 'self'(;|$)/);
  assert.match(m[1], /script-src 'self'(;|$)/);
});

/* ---------- every finished message in the UI code is translatable ---------- */
const i18n = require("../js/core/i18n.js");
(function () {
  const cap = {};
  vm.runInNewContext(read("js/lang/keys.js"), { UP: { i18n: { addKeys: (k) => Object.assign(cap, k) } } });
  i18n.addKeys(cap);
  vm.runInNewContext(read("js/lang/he.js"), { UP: { i18n } });
})();

/* Calls that show a message, where the message is one whole string literal
   (not glued to a name or number with +). */
const CALLS = /\b(?:toast|ask|noteEl|openX|btn|lblEl)\(\s*"((?:[^"\\]|\\.){4,})"\s*[,)]/g;
const SETS = /\.textContent = "((?:[^"\\]|\\.){4,})";/g;
const PROPS = /\b(?:title|sub|note|ok):\s*"((?:[^"\\]|\\.){4,})"\s*[,}\n]/g;

test("every message written in js/ui has a translation", () => {
  const missing = [];
  list("js/ui").forEach((f) => {
    const src = read(f);
    for (const re of [CALLS, SETS, PROPS]) {
      for (const m of src.matchAll(re)) {
        const s = JSON.parse('"' + m[1] + '"');
        if (!/[a-z]{3}/i.test(s)) continue;
        if (s === "Unplugged" || /^[a-z]+$/.test(s)) continue; /* the app's name, and code ids */
        if (i18n._tr("he", s) === s) missing.push(f + ': "' + s + '"');
      }
    }
  });
  assert.deepEqual(missing, [], "add these to js/lang/keys.js and every language file:\n" + missing.join("\n"));
});

test("the Android widget layout only uses views a home screen widget may contain", () => {
  const src = read("scripts/patch-android.js");
  const m = /unplugged_widget\.xml"\),\s*`([\s\S]*?)`/.exec(src);
  assert.ok(m, "widget layout not found");
  const ALLOWED = [
    "LinearLayout",
    "FrameLayout",
    "RelativeLayout",
    "GridLayout",
    "TextView",
    "ImageView",
    "Button",
    "ImageButton",
    "ProgressBar",
    "Chronometer",
    "AdapterViewFlipper",
    "ListView",
    "StackView",
    "ViewFlipper",
    "GridView"
  ];
  const tags = [...m[1].matchAll(/<([A-Za-z.]+)[\s>/]/g)].map((x) => x[1]);
  tags.forEach((t) =>
    assert.ok(ALLOWED.includes(t), "<" + t + "> isn't allowed in a widget; Android rejects the whole widget")
  );
});
