/* The data model: settings, addictions ("items"), notes and pledges.
   Each addiction is one plain object that owns all of its own data, and every
   change goes through the functions here. Functions take `now` (ms) so the
   tests can pin the clock. */
(function (root) {
  "use strict";
  var NODE = typeof module === "object" && module.exports;
  var D = NODE ? require("./dates.js") : root.UP.dates;
  var C = NODE ? require("./content.js") : root.UP.content;

  var FOCUS_IDS = C.FOCUS.map(function (f) {
    return f.id;
  });
  var EV_ACH = ["reasons", "helped", "rode", "themed", "urge1", "urge10", "urge50"];
  var SETTING_KEYS = [
    "mode",
    "accent",
    "custom",
    "breathMode",
    "timerMin",
    "breathVib",
    "breathSnd",
    "celebrate",
    "remind",
    "remLast",
    "themed",
    "money",
    "lastBackup",
    "backupNag",
    "iosNag",
    "lang",
    "risk",
    "autoBackup",
    "lastAuto",
    "recapSeen",
    "recapOn",
    "showNames",
    "chFeed"
  ];
  var ITEM_KEYS = [
    "log",
    "reasons",
    "picked",
    "focus",
    "slips",
    "urges",
    "urgeLog",
    "recovery",
    "ach",
    "helped",
    "rode",
    "plans"
  ];

  function obj(x) {
    return x && typeof x === "object" && !Array.isArray(x) ? x : {};
  }
  function int(x, lo, hi, dflt) {
    var n = Math.floor(+x);
    return n >= lo && n <= hi ? n : dflt;
  }
  function ids(a, list) {
    var ok = list.map(function (x) {
      return x[0];
    });
    return Array.isArray(a)
      ? a.filter(function (x, i) {
          return ok.indexOf(x) >= 0 && a.indexOf(x) === i;
        })
      : [];
  }
  function today(now) {
    return D.keyOf(now);
  }
  function newId(now) {
    return "a" + (now || Date.now()).toString(36) + Math.floor(Math.random() * 46656).toString(36);
  }

  /* ---------- Settings ---------- */
  function guessCurrency() {
    var tz = "",
      lang = "";
    try {
      tz = Intl.DateTimeFormat().resolvedOptions().timeZone || "";
    } catch (e) {}
    try {
      lang = (typeof navigator !== "undefined" && navigator.language) || "";
    } catch (e) {}
    var TZ = {
      "Asia/Jerusalem": "ILS",
      "Asia/Tel_Aviv": "ILS",
      "Europe/London": "GBP",
      "Europe/Zurich": "CHF",
      "Europe/Stockholm": "SEK",
      "Europe/Oslo": "NOK",
      "Europe/Copenhagen": "DKK",
      "Europe/Warsaw": "PLN",
      "Europe/Istanbul": "TRY",
      "Asia/Kolkata": "INR",
      "Asia/Calcutta": "INR",
      "Asia/Tokyo": "JPY",
      "Asia/Singapore": "SGD",
      "Asia/Seoul": "KRW",
      "Africa/Johannesburg": "ZAR",
      "America/Sao_Paulo": "BRL",
      "America/Mexico_City": "MXN",
      "America/Toronto": "CAD",
      "America/Vancouver": "CAD",
      "Pacific/Auckland": "NZD"
    };
    if (TZ[tz]) return TZ[tz];
    if (/^Australia\//.test(tz)) return "AUD";
    if (/^Europe\//.test(tz)) return "EUR";
    var region = (lang.split("-")[1] || "").toUpperCase();
    var R = {
      IL: "ILS",
      GB: "GBP",
      CA: "CAD",
      AU: "AUD",
      NZ: "NZD",
      IN: "INR",
      JP: "JPY",
      CH: "CHF",
      SE: "SEK",
      NO: "NOK",
      DK: "DKK",
      PL: "PLN",
      BR: "BRL",
      MX: "MXN",
      ZA: "ZAR",
      SG: "SGD",
      KR: "KRW",
      TR: "TRY",
      DE: "EUR",
      FR: "EUR",
      ES: "EUR",
      IT: "EUR",
      NL: "EUR",
      IE: "EUR",
      PT: "EUR",
      AT: "EUR",
      BE: "EUR",
      FI: "EUR",
      GR: "EUR"
    };
    return R[region] || "USD";
  }
  function normalizeSettings(s) {
    s = obj(s);
    var o = {};
    o.mode = ["system", "light", "dark"].indexOf(s.mode) >= 0 ? s.mode : "system";
    var acc = typeof s.accent === "string" ? s.accent : "sage";
    if (acc === "teal" || acc === "calm" || acc === "slate" || (acc === "indigo" && !s.themed)) acc = "sage";
    o.accent = acc === "custom" || C.THEMES[acc] ? acc : "sage";
    o.custom = { accent: /^#[0-9a-f]{6}$/i.test(obj(s.custom).accent || "") ? s.custom.accent : "#7DA487" };
    if (
      C.BREATHS.some(function (b) {
        return b.id === s.breathMode;
      })
    )
      o.breathMode = s.breathMode;
    o.timerMin = int(s.timerMin, 1, 120, 10);
    o.breathVib = !!s.breathVib;
    o.breathSnd = !!s.breathSnd;
    o.celebrate = s.celebrate !== false;
    var r = obj(s.remind);
    o.remind = { on: !!r.on, t: D.isTime(r.t) ? r.t : "20:00" };
    o.remLast = typeof s.remLast === "string" ? s.remLast : "";
    o.themed = !!s.themed;
    var m = obj(s.money);
    o.money = { on: !!m.on, cur: C.CURRENCIES.indexOf(m.cur) >= 0 ? m.cur : guessCurrency() };
    ["lastBackup", "backupNag", "iosNag", "lastAuto"].forEach(function (k) {
      o[k] = +s[k] > 0 ? +s[k] : 0;
    });
    o.lang = typeof s.lang === "string" && /^(auto|[a-z]{2})$/.test(s.lang) ? s.lang : "auto";
    o.risk = !!s.risk;
    o.autoBackup = s.autoBackup !== false;
    o.recapOn = s.recapOn !== false;
    /* names in notifications and on the widget: off unless the person turns it on */
    o.showNames = s.showNames === true;
    /* download new challenges from the website: off unless turned on */
    o.chFeed = s.chFeed === true;
    o.recapSeen = D.isKey(s.recapSeen) ? s.recapSeen : "";
    return o;
  }

  /* ---------- Notes and pledges (one per day, shared by all addictions) ---------- */
  function normalizeNotes(n) {
    var o = {};
    Object.keys(obj(n)).forEach(function (k) {
      var e = obj(n[k]);
      if (!D.isKey(k)) return;
      var m = int(e.m, 1, 5, 0),
        t = typeof e.t === "string" ? e.t.slice(0, 2000) : "";
      if (m || t.trim()) o[k] = { m: m, t: t };
    });
    return o;
  }
  function normalizePledges(p) {
    var o = {};
    Object.keys(obj(p)).forEach(function (k) {
      if (D.isKey(k) && +p[k] > 0) o[k] = +p[k];
    });
    return o;
  }
  function setNote(notes, k, m, t) {
    var e = notes[k] || { m: 0, t: "" };
    if (m !== undefined) e.m = int(m, 1, 5, 0);
    if (t !== undefined) e.t = String(t).slice(0, 2000);
    if (e.m || e.t.trim()) notes[k] = e;
    else delete notes[k];
  }
  function pledgeRun(pledges, now) {
    var k = today(now),
      n = 0;
    if (!pledges[k]) k = D.addDays(k, -1);
    while (pledges[k]) {
      n++;
      k = D.addDays(k, -1);
    }
    return n;
  }

  /* ---------- Items ---------- */
  function freshItem(name, focus, start, now) {
    now = now || Date.now();
    start = +start > 0 ? +start : now;
    return {
      id: newId(now),
      name: name || "",
      focus: FOCUS_IDS.indexOf(focus) >= 0 ? focus : "general",
      start: start,
      since: start,
      archived: false,
      log: {},
      slipAt: {},
      filledTo: D.addDays(D.keyOf(start), -1),
      reasons: "",
      picked: [],
      slips: {},
      urges: {},
      urgeLog: [],
      recovery: {},
      ach: {},
      helped: 0,
      rode: 0,
      cost: { d: 0, m: 0 },
      plans: {},
      /* Cut down instead of quitting: null, or { limit, every, floor, from }.
         The daily limit starts at `limit` on day `from` and drops by one every
         `every` days (0 = never) down to `floor`. */
      cut: null,
      counts: {} /* "YYYY-MM-DD" -> how many that day (cut-down mode) */,
      lims: {} /* "YYYY-MM-DD" -> the limit that applied when it was counted */
    };
  }

  /* Data from the very first single-habit version becomes one item. */
  function legacyItem(o, log, now) {
    var f = typeof o.focus === "string" && FOCUS_IDS.indexOf(o.focus) >= 0 ? o.focus : "general";
    if (!o.focus && Array.isArray(o.picked) && (o.picked.indexOf("respect") >= 0 || o.picked.indexOf("intimacy") >= 0))
      f = "porn";
    var ks = Object.keys(log || {})
      .filter(D.isKey)
      .sort();
    var st = ks.length ? D.parse(ks[0]).getTime() : now || Date.now();
    var it = freshItem(C.focusObj(f).label, f, st, now);
    it.log = log || {};
    delete it.filledTo; /* let normalizeItem migrate it like any older item */
    ITEM_KEYS.forEach(function (k) {
      if (k !== "log" && k !== "focus" && o[k] !== undefined) it[k] = o[k];
    });
    return it;
  }

  function lastSlip(it) {
    var L = null;
    Object.keys(it.log).forEach(function (k) {
      if (it.log[k] === "slip" && (!L || k > L)) L = k;
    });
    return L;
  }

  /* Remove details that belong to days that are no longer slips. */
  function prune(it) {
    ["slips", "recovery", "slipAt"].forEach(function (f) {
      Object.keys(it[f]).forEach(function (k) {
        if (it.log[k] !== "slip") delete it[f][k];
      });
    });
    ["counts", "lims"].forEach(function (f) {
      Object.keys(it[f] || {}).forEach(function (k) {
        if (!it.log[k]) delete it[f][k];
      });
    });
  }

  /* The timer runs from the start, or from the last slip if that is later.
     A slip with a time restarts the timer at that time; one without a time
     (an older past day) restarts it at the next midnight. */
  /* A slip today always needs a time, or the timer would have nowhere to restart.
     Give one logged without a time the current time. Only the functions that
     log days call this; recomputeSince just reads. */
  function stampToday(it, now) {
    var k = today(now);
    if (it.log[k] === "slip" && !it.slipAt[k]) it.slipAt[k] = D.hhmm(now);
  }

  function recomputeSince(it, now) {
    now = now || Date.now();
    var s = +it.start > 0 ? +it.start : now,
      L = lastSlip(it);
    if (L) {
      var base = it.slipAt[L] ? D.atTime(L, it.slipAt[L]) : D.atTime(D.addDays(L, 1), "00:00");
      s = Math.max(s, Math.min(base, now));
    }
    it.since = s;
    return s;
  }

  /* Days you don't log count as clean: fill unlogged days from the start (or
     where we last filled) up to yesterday. `filledTo` remembers how far we got,
     so a day you clear by hand isn't filled again. */
  function catchUp(it, now) {
    var t = today(now),
      y = D.addDays(t, -1),
      startK = D.keyOf(it.start),
      n = 0;
    var from = it.filledTo ? D.addDays(it.filledTo, 1) : startK;
    if (from < startK) from = startK;
    for (var k = from; k <= y && n < 4000; k = D.addDays(k, 1), n++) if (!it.log[k]) it.log[k] = "clean";
    if (y >= startK && (!it.filledTo || it.filledTo < y)) it.filledTo = y;
    return n;
  }

  function normalizeItem(c, now) {
    now = now || Date.now();
    c = obj(c);
    var it = freshItem("", "general", +c.start > 0 ? +c.start : now, now);
    it.id = typeof c.id === "string" && c.id ? c.id.slice(0, 40) : newId(now);
    it.name = String(c.name || C.focusObj(c.focus).label).slice(0, 40);
    it.focus = FOCUS_IDS.indexOf(c.focus) >= 0 ? c.focus : "general";
    it.archived = !!c.archived;
    Object.keys(obj(c.log)).forEach(function (k) {
      if (D.isKey(k) && (c.log[k] === "clean" || c.log[k] === "slip")) it.log[k] = c.log[k];
    });
    Object.keys(obj(c.slipAt)).forEach(function (k) {
      if (D.isKey(k) && D.isTime(c.slipAt[k])) it.slipAt[k] = c.slipAt[k];
    });
    /* older versions kept one "resetAt" moment for a slip logged today */
    if (+c.resetAt > 0) {
      var rk = D.keyOf(+c.resetAt);
      if (it.log[rk] === "slip" && !it.slipAt[rk]) it.slipAt[rk] = D.hhmm(+c.resetAt);
    }
    it.reasons = typeof c.reasons === "string" ? c.reasons.slice(0, 5000) : "";
    it.picked = Array.isArray(c.picked)
      ? c.picked.filter(function (id, i) {
          return (
            C.ALL_REASONS.some(function (p) {
              return p.id === id;
            }) && c.picked.indexOf(id) === i
          );
        })
      : [];
    Object.keys(obj(c.slips)).forEach(function (k) {
      var r = obj(c.slips[k]);
      if (!D.isKey(k)) return;
      var e = { t: ids(r.t, C.TRIG), c: ids(r.c, C.CTX), w: ids([r.w], C.WHEN)[0] || "" };
      if (e.t.length || e.c.length || e.w) it.slips[k] = e;
    });
    Object.keys(obj(c.urges)).forEach(function (k) {
      var n = Math.floor(+c.urges[k]);
      if (D.isKey(k) && n > 0) it.urges[k] = Math.min(n, 999);
    });
    it.urgeLog = (Array.isArray(c.urgeLog) ? c.urgeLog : [])
      .filter(function (e) {
        return e && typeof e === "object" && D.isKey(e.d);
      })
      .slice(-500)
      .map(function (e) {
        var o = { d: e.d, b: int(e.b, 1, 10, 0), a: int(e.a, 1, 10, 0) };
        if (+e.t > 0) o.t = +e.t;
        if (ids([e.g], C.TRIG)[0]) o.g = e.g;
        return o;
      });
    Object.keys(obj(c.recovery)).forEach(function (k) {
      var r = obj(c.recovery[k]);
      if (!D.isKey(k)) return;
      var d = typeof r.d === "string" ? r.d.slice(0, 200) : "",
        p = typeof r.p === "string" ? r.p.slice(0, 200) : "";
      if (d || p) it.recovery[k] = { d: d, p: p };
    });
    Object.keys(obj(c.ach)).forEach(function (k) {
      if (EV_ACH.indexOf(k) >= 0 && D.isKey(String(c.ach[k]))) it.ach[k] = c.ach[k];
    });
    it.helped = int(c.helped, 0, 1e6, 0);
    it.rode = int(c.rode, 0, 1e6, 0);
    var cost = obj(c.cost);
    it.cost = { d: Math.min(1e6, Math.max(0, Math.round((+cost.d || 0) * 100) / 100)), m: int(cost.m, 0, 1440, 0) };
    Object.keys(obj(c.plans)).forEach(function (k) {
      var t = typeof c.plans[k] === "string" ? c.plans[k].trim().slice(0, 160) : "";
      if (
        C.TRIG.some(function (x) {
          return x[0] === k;
        }) &&
        t
      )
        it.plans[k] = t;
    });
    it.cut = normalizeCut(c.cut, it.start);
    if (it.cut) {
      Object.keys(obj(c.counts)).forEach(function (k) {
        var n = Math.floor(+c.counts[k]);
        if (D.isKey(k) && n >= 0 && n <= 999) it.counts[k] = n;
      });
      Object.keys(obj(c.lims)).forEach(function (k) {
        var n = Math.floor(+c.lims[k]);
        if (D.isKey(k) && n >= 0 && n <= 999 && k in it.counts) it.lims[k] = n;
      });
    }
    prune(it);
    if (D.isKey(c.filledTo)) it.filledTo = c.filledTo;
    else {
      /* first time on this version: fill the gaps of the current run only,
         so older history stays exactly as it was logged */
      var L = lastSlip(it);
      it.filledTo = L ? L : D.addDays(D.keyOf(it.start), -1);
    }
    catchUp(it, now);
    stampToday(it, now);
    recomputeSince(it, now);
    return it;
  }

  /* ---------- Cut down ---------- */
  var CUT_EVERY = [0, 3, 7, 14, 30];
  function normalizeCut(c, start) {
    if (!c || typeof c !== "object") return null;
    var limit = int(c.limit, 0, 999, -1);
    if (limit < 0) return null;
    return {
      limit: limit,
      every: CUT_EVERY.indexOf(+c.every) >= 0 ? +c.every : 0,
      floor: Math.min(limit, int(c.floor, 0, 999, 0)),
      from: D.isKey(c.from) ? c.from : D.keyOf(+start > 0 ? +start : Date.now())
    };
  }
  /* the daily limit on day k (null for an addiction you're quitting) */
  function limitOn(it, k) {
    var c = it.cut;
    if (!c) return null;
    if (k in it.lims) return it.lims[k];
    if (!c.every || k <= c.from) return c.limit;
    var steps = Math.floor(D.diffDays(c.from, k) / c.every);
    return Math.max(c.floor, c.limit - steps);
  }
  /* the next day the limit drops, as { day, limit }, or null */
  function nextDrop(it, k) {
    var c = it.cut;
    if (!c || !c.every) return null;
    var cur = limitOn(it, k);
    if (cur <= c.floor) return null;
    var d = Math.max(0, D.diffDays(c.from, k)),
      next = D.addDays(c.from, (Math.floor(d / c.every) + 1) * c.every);
    return { day: next, limit: Math.max(c.floor, cur - 1) };
  }
  /* Turn cut-down mode on (with settings) or off (null). Days already logged stay. */
  function setCut(it, cfg, now) {
    var k = today(now);
    if (!cfg) {
      it.cut = null;
      it.counts = {};
      it.lims = {};
      return;
    }
    it.cut = normalizeCut({ limit: cfg.limit, every: cfg.every, floor: cfg.floor, from: k }, it.start);
    /* today follows the new limit */
    if (k in it.counts) setCount(it, k, it.counts[k], now);
  }
  /* How many on day k. Over the limit makes it a slip day (at the time it went
     over, if that's today); within the limit, a clean day. */
  function setCount(it, k, n, now) {
    now = now || Date.now();
    if (!it.cut) return;
    n = Math.max(0, Math.min(999, Math.floor(+n) || 0));
    delete it.lims[k];
    var lim = limitOn(it, k);
    it.counts[k] = n;
    it.lims[k] = lim;
    if (n > lim) {
      var was = it.log[k] === "slip";
      it.log[k] = "slip";
      if (!was || !it.slipAt[k]) {
        if (k === today(now)) it.slipAt[k] = D.hhmm(now);
        else delete it.slipAt[k];
      }
    } else {
      it.log[k] = "clean";
      delete it.slipAt[k];
      delete it.slips[k];
    }
    recomputeSince(it, now);
  }
  function countOn(it, k) {
    return it.cut && k in it.counts ? it.counts[k] : 0;
  }

  /* Log a day as "clean", "slip" or null (clear). For a slip, `time` is
     "HH:MM" if known. A slip today with no time is logged at the current time. */
  function setLog(it, k, val, time, now) {
    now = now || Date.now();
    if (val === "clean" || val === "slip") it.log[k] = val;
    else {
      delete it.log[k];
      delete it.counts[k];
      delete it.lims[k];
    }
    if (val === "slip") {
      if (D.isTime(time)) it.slipAt[k] = time;
      else if (k === today(now)) it.slipAt[k] = D.hhmm(now);
      if (it.slipAt[k] && D.atTime(k, it.slipAt[k]) > now) it.slipAt[k] = D.hhmm(now);
    }
    prune(it);
    recomputeSince(it, now);
  }

  /* Set or clear the time of a slip. Returns false if it's in the future, or if
     it would clear the time of a slip today (that one always needs a time). */
  function setSlipTime(it, k, t, now) {
    now = now || Date.now();
    if (it.log[k] !== "slip") return false;
    if (!t) {
      if (k === today(now)) return false;
      delete it.slipAt[k];
    } else {
      if (!D.isTime(t) || D.atTime(k, t) > now) return false;
      it.slipAt[k] = t;
      var r = it.slips[k] || (it.slips[k] = { t: [], c: [], w: "" });
      r.w = D.hourBucket(+t.slice(0, 2));
    }
    recomputeSince(it, now);
    return true;
  }

  /* Check a range before applying it. Returns {error} or {keys, changes}. */
  function checkRange(it, from, to, val, now) {
    var t = today(now);
    if (!D.isKey(from) || !D.isKey(to)) return { error: "missing" };
    if (from > to) return { error: "order" };
    if (to > t) return { error: "future" };
    if (D.diffDays(from, to) >= 1100) return { error: "long" };
    var keys = [];
    for (var k = from; k <= to; k = D.addDays(k, 1)) keys.push(k);
    var changes = keys.filter(function (k) {
      return it.log[k] && it.log[k] !== val;
    }).length;
    return { keys: keys, changes: val === null ? 0 : changes };
  }
  function applyRange(it, keys, val, now) {
    keys.forEach(function (k) {
      if (val === null) delete it.log[k];
      else it.log[k] = val;
    });
    prune(it);
    stampToday(it, now || Date.now());
    recomputeSince(it, now);
  }

  /* Change the start. Earlier: the new days count as clean. Later: days logged
     before the new start (clean or slipped) are cleared, since they weren't part
     of it. `cleared` counts clean days, `slips` counts slip days removed. */
  function setStart(it, ms, now) {
    now = now || Date.now();
    var oldK = D.keyOf(it.start),
      newK = D.keyOf(ms),
      cleared = 0,
      slips = 0,
      filled = 0,
      t = today(now);
    it.start = ms;
    if (newK < oldK) {
      for (var k = newK; k < oldK && k < t && filled < 4000; k = D.addDays(k, 1))
        if (!it.log[k]) {
          it.log[k] = "clean";
          filled++;
        }
    } else if (newK > oldK) {
      Object.keys(it.log).forEach(function (k) {
        if (k >= newK) return;
        if (it.log[k] === "clean") cleared++;
        else if (it.log[k] === "slip") slips++;
        delete it.log[k];
      });
    }
    prune(it);
    recomputeSince(it, now);
    return { cleared: cleared, slips: slips, filled: filled };
  }

  /* ---------- Urges ---------- */
  function urgesOn(it, k) {
    return it.urges[k] || 0;
  }
  function totalUrges(it) {
    var n = 0;
    Object.keys(it.urges).forEach(function (k) {
      n += it.urges[k];
    });
    return n;
  }
  /* Log an urge you rode out. By default it happened now. `o.day` ("YYYY-MM-DD")
     logs it on an earlier day, and `o.time` ("HH:MM") says when it hit; an earlier
     day without a time is counted but left out of time-of-day patterns.
     Returns that day's count, or -1 if the day or time is in the future. */
  function addUrge(it, now, o) {
    now = now || Date.now();
    o = o || {};
    var k = D.isKey(o.day) ? o.day : today(now),
      t = now;
    if (k > today(now)) return -1;
    if (D.isTime(o.time)) {
      t = D.atTime(k, o.time);
      if (t > now) return -1;
    } else if (k !== today(now)) t = 0;
    it.urges[k] = Math.min(urgesOn(it, k) + 1, 999);
    var e = { d: k, b: int(o.b, 1, 10, 0), a: int(o.a, 1, 10, 0) };
    if (t) e.t = t;
    if (ids([o.g], C.TRIG)[0]) e.g = o.g;
    it.urgeLog.push(e);
    if (it.urgeLog.length > 500) it.urgeLog.shift();
    return it.urges[k];
  }
  function undoUrge(it, now, day) {
    var k = D.isKey(day) ? day : today(now),
      n = urgesOn(it, k);
    if (!n) return 0;
    if (n <= 1) delete it.urges[k];
    else it.urges[k] = n - 1;
    for (var i = it.urgeLog.length - 1; i >= 0; i--)
      if (it.urgeLog[i].d === k) {
        it.urgeLog.splice(i, 1);
        break;
      }
    return urgesOn(it, k);
  }

  function toggleSlipTag(it, k, field, id) {
    if (it.log[k] !== "slip") return;
    var r = it.slips[k] || (it.slips[k] = { t: [], c: [], w: "" });
    if (field === "w") r.w = r.w === id ? "" : id;
    else {
      var i = r[field].indexOf(id);
      if (i >= 0) r[field].splice(i, 1);
      else r[field].push(id);
    }
    if (!r.t.length && !r.c.length && !r.w) delete it.slips[k];
  }
  function setRecovery(it, k, d, p) {
    d = String(d || "")
      .trim()
      .slice(0, 200);
    p = String(p || "")
      .trim()
      .slice(0, 200);
    if (d || p) it.recovery[k] = { d: d, p: p };
    else delete it.recovery[k];
  }

  /* "If I feel <trigger>, then I will <plan>" */
  function setPlan(it, trig, text) {
    if (
      !C.TRIG.some(function (x) {
        return x[0] === trig;
      })
    )
      return false;
    text = String(text || "")
      .trim()
      .slice(0, 160);
    if (text) it.plans[trig] = text;
    else delete it.plans[trig];
    return true;
  }

  function clone(x) {
    return JSON.parse(JSON.stringify(x));
  }

  var api = {
    FOCUS_IDS: FOCUS_IDS,
    EV_ACH: EV_ACH,
    SETTING_KEYS: SETTING_KEYS,
    ITEM_KEYS: ITEM_KEYS,
    guessCurrency: guessCurrency,
    normalizeSettings: normalizeSettings,
    normalizeNotes: normalizeNotes,
    normalizePledges: normalizePledges,
    setNote: setNote,
    pledgeRun: pledgeRun,
    freshItem: freshItem,
    legacyItem: legacyItem,
    normalizeItem: normalizeItem,
    lastSlip: lastSlip,
    prune: prune,
    recomputeSince: recomputeSince,
    catchUp: catchUp,
    setLog: setLog,
    setCut: setCut,
    setCount: setCount,
    countOn: countOn,
    limitOn: limitOn,
    nextDrop: nextDrop,
    CUT_EVERY: CUT_EVERY,
    setSlipTime: setSlipTime,
    checkRange: checkRange,
    applyRange: applyRange,
    setStart: setStart,
    urgesOn: urgesOn,
    totalUrges: totalUrges,
    addUrge: addUrge,
    undoUrge: undoUrge,
    toggleSlipTag: toggleSlipTag,
    setRecovery: setRecovery,
    setPlan: setPlan,
    clone: clone,
    newId: newId
  };
  if (NODE) module.exports = api;
  else {
    root.UP = root.UP || {};
    root.UP.model = api;
  }
})(this);
