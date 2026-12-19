/* Challenges: goals you can join, like "one clean week". The built-in ones ship
   with the app. Optionally (Settings, off by default) the app also downloads a
   list of new ones from its own website, challenges.json, at most once a day:
   it only downloads, and sends nothing about you. Progress is worked out here
   from what you already log, on the device. */
(function (root) {
  "use strict";
  var NODE = typeof module === "object" && module.exports;
  var D = NODE ? require("./dates.js") : root.UP.dates;

  /* kinds:
     clean   - target days in a row clean (or within the limit), for one addiction
     urges   - ride out target urges within `days` days
     pledge  - make the daily pledge target days in a row
     journal - log a mood or a note on target of the next `days` days */
  var KINDS = ["clean", "urges", "pledge", "journal"];
  var BUILTIN = [
    {
      id: "clean7",
      kind: "clean",
      target: 7,
      days: 0,
      title: "One clean week",
      desc: "Seven days in a row without a slip."
    },
    {
      id: "clean30",
      kind: "clean",
      target: 30,
      days: 0,
      title: "30 days strong",
      desc: "A full month in a row. Slips restart the count, not the challenge."
    },
    {
      id: "clean90",
      kind: "clean",
      target: 90,
      days: 0,
      title: "The 90-day reset",
      desc: "Ninety days in a row: long enough for new habits to settle in."
    },
    {
      id: "urges10",
      kind: "urges",
      target: 10,
      days: 14,
      title: "Ride out 10 urges",
      desc: "Notice ten urges and let them pass, within two weeks."
    },
    {
      id: "pledge7",
      kind: "pledge",
      target: 7,
      days: 0,
      title: "Seven pledges",
      desc: "Make the daily pledge on the Today tab seven days in a row."
    },
    {
      id: "journal10",
      kind: "journal",
      target: 10,
      days: 14,
      title: "Check in with yourself",
      desc: "Log your mood or a note on 10 of the next 14 days."
    }
  ];

  function obj(x) {
    return x && typeof x === "object" && !Array.isArray(x) ? x : {};
  }
  function int(x, lo, hi, dflt) {
    var n = Math.floor(+x);
    return n >= lo && n <= hi ? n : dflt;
  }
  function str(x, max) {
    return typeof x === "string"
      ? x
          .replace(/[\u0000-\u001f]/g, " ")
          .trim()
          .slice(0, max)
      : "";
  }

  /* one challenge from the website: checked field by field, anything odd dropped */
  function cleanDef(c) {
    c = obj(c);
    var id = typeof c.id === "string" && /^[a-z0-9_-]{1,40}$/.test(c.id) ? "f_" + c.id : "";
    var title = str(c.title, 60),
      desc = str(c.desc, 200);
    if (!id || KINDS.indexOf(c.kind) < 0 || !title) return null;
    var d = {
      id: id,
      kind: c.kind,
      target: int(c.target, 1, 365, 0),
      days: int(c.days, 0, 365, 0),
      title: title,
      desc: desc,
      feed: true
    };
    if (!d.target) return null;
    if (d.days && d.days < (d.kind === "urges" ? 1 : d.target)) return null;
    if (D.isKey(c.starts)) d.starts = c.starts;
    if (D.isKey(c.ends)) d.ends = c.ends;
    var tr = {};
    Object.keys(obj(c.tr))
      .slice(0, 20)
      .forEach(function (lang) {
        if (!/^[a-z]{2}$/.test(lang)) return;
        var t = obj(c.tr[lang]),
          tt = str(t.title, 60);
        if (tt) tr[lang] = { title: tt, desc: str(t.desc, 200) };
      });
    if (Object.keys(tr).length) d.tr = tr;
    return d;
  }
  /* the downloaded file -> a list of definitions (at most 30) */
  function readFeed(json) {
    var o = obj(json),
      seen = {};
    if (o.v !== 1 || !Array.isArray(o.challenges)) return [];
    return o.challenges
      .map(cleanDef)
      .filter(function (d) {
        if (!d || seen[d.id]) return false;
        seen[d.id] = 1;
        return true;
      })
      .slice(0, 30);
  }

  /* saved state: { joined: [{ id, item, from, done }], feed: { at, list } } */
  function normalize(ch) {
    ch = obj(ch);
    var feed = obj(ch.feed),
      out = { joined: [], feed: { at: +feed.at > 0 ? +feed.at : 0, list: [] } };
    out.feed.list = (Array.isArray(feed.list) ? feed.list : [])
      .map(function (d) {
        /* stored ids already have the f_ prefix */
        var c = Object.assign({}, obj(d));
        if (typeof c.id === "string") c.id = c.id.replace(/^f_/, "");
        return cleanDef(c);
      })
      .filter(Boolean)
      .slice(0, 30);
    var seen = {};
    (Array.isArray(ch.joined) ? ch.joined : []).slice(0, 100).forEach(function (j) {
      j = obj(j);
      if (typeof j.id !== "string" || !/^(f_)?[a-z0-9_-]{1,40}$/.test(j.id) || !D.isKey(j.from)) return;
      var e = { id: j.id, from: j.from, item: typeof j.item === "string" ? j.item.slice(0, 40) : "" };
      if (D.isKey(j.done)) e.done = j.done;
      /* one active copy of each challenge; finished ones are kept as history */
      if (!e.done) {
        if (seen[e.id]) return;
        seen[e.id] = 1;
      }
      e.def = obj(j.def).id ? cleanDef(Object.assign({}, j.def, { id: String(j.def.id).replace(/^f_/, "") })) : null;
      if (!e.def) delete e.def;
      out.joined.push(e);
    });
    return out;
  }

  function all(ch) {
    return BUILTIN.concat((ch && ch.feed && ch.feed.list) || []);
  }
  function find(ch, id) {
    var list = all(ch);
    for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i];
    /* a website challenge that has since been taken down: use the copy saved when joining */
    var j = (ch.joined || []).filter(function (x) {
      return x.id === id && x.def;
    })[0];
    return j ? j.def : null;
  }
  /* challenges that can be joined today (website ones only inside their dates) */
  function available(ch, todayK) {
    return all(ch).filter(function (d) {
      if (d.starts && todayK < d.starts) return false;
      if (d.ends && todayK > d.ends) return false;
      return !ch.joined.some(function (j) {
        return j.id === d.id && !j.done;
      });
    });
  }

  /* Progress of one joined challenge: { n, target, done, ended, deadline, left } */
  function progress(j, def, data, todayK) {
    var n = 0,
      it = null,
      from = j.from,
      deadline = def.days ? D.addDays(from, def.days - 1) : "";
    (data.items || []).forEach(function (x) {
      if (x.id === j.item) it = x;
    });
    function inRange(k) {
      return k >= from && k <= todayK && (!deadline || k <= deadline);
    }
    if (def.kind === "clean") {
      if (it) {
        /* today counts once it's logged clean; before that, the run up to yesterday */
        var k = it.log[todayK] === "clean" ? todayK : D.addDays(todayK, -1);
        if (it.log[todayK] === "slip") k = todayK;
        while (k >= from && it.log[k] === "clean") {
          n++;
          k = D.addDays(k, -1);
        }
      }
    } else if (def.kind === "urges") {
      (data.items || []).forEach(function (x) {
        if (j.item && x.id !== j.item) return;
        Object.keys(x.urges || {}).forEach(function (k) {
          if (inRange(k)) n += x.urges[k];
        });
      });
    } else if (def.kind === "pledge") {
      var p = data.pledges || {},
        q = p[todayK] ? todayK : D.addDays(todayK, -1);
      while (q >= from && p[q]) {
        n++;
        q = D.addDays(q, -1);
      }
    } else if (def.kind === "journal") {
      Object.keys(data.notes || {}).forEach(function (k) {
        var e = data.notes[k];
        if (inRange(k) && e && (e.m || (e.t && e.t.trim()))) n++;
      });
    }
    var done = !!j.done || n >= def.target;
    return {
      n: Math.min(n, def.target),
      target: def.target,
      done: done,
      ended: !done && !!deadline && todayK > deadline,
      deadline: deadline,
      left: deadline ? Math.max(0, D.diffDays(todayK, deadline) + 1) : null
    };
  }

  function join(ch, def, itemId, todayK) {
    var e = { id: def.id, from: todayK, item: itemId || "" };
    if (def.feed) e.def = def;
    ch.joined.push(e);
    return e;
  }
  function leave(ch, id) {
    ch.joined = ch.joined.filter(function (j) {
      return j.id !== id || j.done;
    });
  }
  /* mark finished challenges; returns the ones that just finished */
  function settle(ch, data, todayK) {
    var fresh = [];
    ch.joined.forEach(function (j) {
      if (j.done) return;
      var def = find(ch, j.id);
      if (!def) return;
      if (progress(j, def, data, todayK).done) {
        j.done = todayK;
        fresh.push(def);
      }
    });
    return fresh;
  }

  var api = {
    KINDS: KINDS,
    BUILTIN: BUILTIN,
    readFeed: readFeed,
    normalize: normalize,
    all: all,
    find: find,
    available: available,
    progress: progress,
    join: join,
    leave: leave,
    settle: settle
  };
  if (NODE) module.exports = api;
  else {
    root.UP = root.UP || {};
    root.UP.challenges = api;
  }
})(this);
