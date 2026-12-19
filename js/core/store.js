/* Reading and writing the saved data. Everything lives in localStorage under one
   key. The saved shape keeps settings at the top level (as older versions did),
   with the addictions in `items`, so old backups still import. */
(function (root) {
  "use strict";
  var NODE = typeof module === "object" && module.exports;
  var M = NODE ? require("./model.js") : root.UP.model;
  var CH = NODE ? require("./challenges.js") : root.UP.challenges;
  var KEY = "reset-tracker-v1",
    VERSION = 5;

  function normalizeLock(L) {
    if (L && typeof L === "object" && typeof L.h === "string" && L.h && typeof L.s === "string" && L.n >= 4 && L.n <= 8)
      return {
        h: L.h,
        s: L.s,
        n: L.n | 0,
        a: [0, 60, 300].indexOf(L.a) >= 0 ? L.a : 0,
        f: Math.max(0, L.f | 0),
        u: +L.u > 0 ? +L.u : 0
      };
    return null;
  }

  function empty() {
    return { s: M.normalizeSettings({}), lock: null, items: [], sel: "", notes: {}, pledges: {}, ch: CH.normalize({}) };
  }

  /* any saved or backed-up object -> the in-memory data */
  function fromStored(p, now) {
    now = now || Date.now();
    if (!p || typeof p !== "object") return empty();
    var d = empty(),
      raw;
    d.s = M.normalizeSettings(p);
    d.lock = normalizeLock(p.lock);
    if (Array.isArray(p.items))
      raw = p.items.filter(function (x) {
        return x && typeof x === "object";
      });
    else if (p.log && typeof p.log === "object") raw = [M.legacyItem(p, p.log, now)];
    else raw = [];
    var seen = {};
    d.items = raw.slice(0, 60).map(function (c) {
      var it = M.normalizeItem(c, now);
      if (seen[it.id]) it.id = M.newId(now) + Object.keys(seen).length;
      seen[it.id] = 1;
      return it;
    });
    d.notes = M.normalizeNotes(p.notes);
    d.pledges = M.normalizePledges(p.pledges);
    d.ch = CH.normalize(p.ch);
    d.sel = d.items.some(function (it) {
      return it.id === p.sel;
    })
      ? p.sel
      : d.items[0]
        ? d.items[0].id
        : "";
    return d;
  }

  function toStored(d, withLock) {
    var o = {};
    M.SETTING_KEYS.forEach(function (k) {
      if (k in d.s) o[k] = d.s[k];
    });
    if (withLock && d.lock) o.lock = d.lock;
    o.items = d.items.map(function (it) {
      var c = M.clone(it);
      delete c.since;
      return c;
    });
    o.sel = d.sel;
    o.notes = d.notes;
    o.pledges = d.pledges;
    o.ch = d.ch || CH.normalize({});
    o.v = VERSION;
    return o;
  }

  /* a backup file: everything except the PIN and device-only bits */
  function exportObj(d) {
    var o = toStored(d, false);
    delete o.remLast;
    delete o.lastBackup;
    delete o.backupNag;
    delete o.iosNag;
    delete o.lastAuto;
    delete o.recapSeen;
    /* the downloaded challenge list can be fetched again; keep only what you joined */
    o.ch = { joined: (d.ch && d.ch.joined) || [] };
    return o;
  }

  function load() {
    try {
      var raw = localStorage.getItem(KEY);
      return raw ? fromStored(JSON.parse(raw)) : empty();
    } catch (e) {
      return empty();
    }
  }
  function save(d) {
    try {
      localStorage.setItem(KEY, JSON.stringify(toStored(d, true)));
      return true;
    } catch (e) {
      return false;
    }
  }
  function erase() {
    try {
      localStorage.removeItem(KEY);
    } catch (e) {}
  }

  var api = {
    KEY: KEY,
    VERSION: VERSION,
    empty: empty,
    fromStored: fromStored,
    toStored: toStored,
    exportObj: exportObj,
    normalizeLock: normalizeLock,
    load: load,
    save: save,
    erase: erase
  };
  if (NODE) module.exports = api;
  else {
    root.UP = root.UP || {};
    root.UP.store = api;
  }
})(this);
