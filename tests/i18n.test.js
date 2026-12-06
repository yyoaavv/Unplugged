"use strict";
/* Checks every language file: it has every key, placeholders match, and plural
   keys carry the forms the language needs. Also covers the matcher itself. */
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const LANG_DIR = path.join(__dirname, "..", "js", "lang");
const i18n = require("../js/core/i18n.js");

function load(file) {
  const src = fs.readFileSync(path.join(LANG_DIR, file), "utf8");
  vm.runInNewContext(src, { UP: { i18n } });
}

let KEYS = null;
(function () {
  const src = fs.readFileSync(path.join(LANG_DIR, "keys.js"), "utf8");
  const cap = {};
  vm.runInNewContext(src, {
    UP: {
      i18n: {
        addKeys: function (k) {
          Object.assign(cap, k);
        }
      }
    }
  });
  KEYS = cap;
  i18n.addKeys(cap);
})();

const CODES = i18n.CODES.filter(function (c) {
  return c !== "en";
});
CODES.forEach(function (c) {
  load(c + ".js");
});
/* the dictionaries are registered in i18n above; raw() reads them again for checking */
function raw(code) {
  const src = fs.readFileSync(path.join(LANG_DIR, code + ".js"), "utf8");
  let out = null;
  vm.runInNewContext(src, {
    UP: {
      i18n: {
        addDict: function (c, d) {
          out = d;
        }
      }
    }
  });
  return out;
}
function ph(s) {
  return (String(s).match(/\{\d[^}]*\}/g) || [])
    .map(function (x) {
      return "{" + x.charAt(1) + "}";
    })
    .filter(function (x, i, a) {
      return a.indexOf(x) === i;
    })
    .sort();
}
function first(e) {
  return Array.isArray(e) ? e[0] : e;
}

const REQUIRED = {
  he: ["one", "two", "other"],
  ar: ["zero", "one", "two", "few", "many", "other"],
  ru: ["one", "few", "many", "other"],
  zh: ["other"],
  es: ["one", "other"],
  fr: ["one", "other"],
  pt: ["one", "other"],
  hi: ["one", "other"],
  bn: ["one", "other"]
};

test("keys.js has a plain English string for every id", function () {
  const ids = Object.keys(KEYS);
  assert.ok(ids.length > 700);
  ids.forEach(function (id) {
    assert.ok(first(KEYS[id]), id);
  });
});

CODES.forEach(function (code) {
  test("language file " + code + " covers every key with matching placeholders", function () {
    const d = raw(code);
    assert.ok(d, "addDict was not called");
    const problems = [];
    Object.keys(KEYS).forEach(function (id) {
      const en = KEYS[id],
        v = d[id];
      if (v === undefined) {
        problems.push("missing " + id);
        return;
      }
      if (Array.isArray(en)) {
        if (typeof v !== "object" || Array.isArray(v)) {
          problems.push(id + " must be a plural object");
          return;
        }
        (REQUIRED[code] || ["other"]).forEach(function (f) {
          if (!v[f]) problems.push(id + " lacks form " + f);
        });
        const want = ph(en[1]).join();
        Object.keys(v).forEach(function (f) {
          const got = ph(v[f]).join();
          const optional = (f === "zero" || f === "one" || f === "two") && (got === "" || got === ph(en[0]).join());
          if (got !== want && !optional) problems.push(id + "[" + f + "] placeholders " + got + " vs " + want);
        });
      } else {
        if (typeof v !== "string" || !v) {
          problems.push(id + " must be a non-empty string");
          return;
        }
        if (ph(v).join() !== ph(en).join())
          problems.push(id + " placeholders " + ph(v).join() + " vs " + ph(en).join());
      }
    });
    Object.keys(d).forEach(function (id) {
      if (!(id in KEYS)) problems.push("unknown key " + id);
    });
    assert.deepEqual(problems.slice(0, 10), []);
  });
});

test("language list: Hebrew and Arabic are right-to-left, the rest are not", function () {
  const dirs = {};
  i18n.LANGS.forEach(function (l) {
    dirs[l[0]] = l[2];
  });
  assert.equal(i18n.LANGS.length, 10);
  assert.equal(dirs.he, "rtl");
  assert.equal(dirs.ar, "rtl");
  ["en", "es", "zh", "hi", "fr", "pt", "ru", "bn"].forEach(function (c) {
    assert.equal(dirs[c], "ltr", c);
  });
});

test("detect picks the first supported browser language", function () {
  assert.equal(i18n.detect(["de-DE", "fr-CA", "en"]), "fr");
  assert.equal(i18n.detect(["iw-IL"]), "he");
  assert.equal(i18n.detect(["ja"]), "en");
  assert.equal(i18n.detect([]), "en");
});

test("matcher: exact strings, templates and plurals", function () {
  assert.equal(i18n._tr("es", "Settings"), "Ajustes");
  assert.equal(
    i18n._tr("es", "Cleared 3 days from before the new start."),
    "Se borraron 3 días anteriores al nuevo inicio."
  );
  assert.equal(i18n._tr("fr", "Day 12."), "Jour 12.");
  assert.equal(i18n._tr("ru", "5 days"), "5 дней");
  assert.equal(i18n._tr("ru", "2 days"), "2 дня");
  assert.equal(i18n._tr("ru", "21 days"), "21 день");
  assert.equal(i18n._tr("ar", "2 days"), "يومان");
  assert.equal(i18n._tr("ar", "3 days"), "3 أيام");
  assert.equal(i18n._tr("ar", "11 days"), "11 يومًا");
  assert.equal(i18n._tr("he", "2 days"), "יומיים");
  assert.equal(i18n._tr("he", "1 day"), "יום");
  assert.equal(i18n._tr("zh", "7 days"), "7 天");
});

test("matcher: unknown text stays English", function () {
  assert.equal(i18n._tr("es", "Something nobody translated"), "Something nobody translated");
});
