/* Date helpers. Every day is a local calendar day written as "YYYY-MM-DD".
   Day maths goes through calendar dates, never through 24-hour steps, so
   daylight saving changes can't shift a day. */
(function (root) {
  "use strict";
  var DAY = 86400000;

  function pad(n) {
    return n < 10 ? "0" + n : "" + n;
  }
  function key(d) {
    return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
  }
  function isKey(k) {
    return typeof k === "string" && /^\d{4}-\d{2}-\d{2}$/.test(k);
  }
  function parse(k) {
    var a = k.split("-");
    return new Date(+a[0], +a[1] - 1, +a[2]);
  }
  function keyOf(ms) {
    return key(new Date(ms));
  }
  function addDays(k, n) {
    var d = parse(k);
    d.setDate(d.getDate() + n);
    return key(d);
  }
  /* whole calendar days from a to b (b later = positive) */
  function diffDays(a, b) {
    return Math.round((parse(b) - parse(a)) / DAY);
  }
  function dayStart(ms) {
    var d = new Date(ms);
    return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  }
  function isTime(t) {
    return typeof t === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(t);
  }
  function hhmm(ms) {
    var d = new Date(ms);
    return pad(d.getHours()) + ":" + pad(d.getMinutes());
  }
  /* the moment "HH:MM" happens on day k */
  function atTime(k, t) {
    var d = parse(k),
      p = (t || "00:00").split(":");
    d.setHours(+p[0], +p[1], 0, 0);
    return d.getTime();
  }
  function hourBucket(h) {
    return h >= 5 && h < 12 ? "morning" : h >= 12 && h < 17 ? "afternoon" : h >= 17 && h < 23 ? "evening" : "late";
  }

  /* Time between two moments in years, months, days, hours, minutes, seconds,
     counted on the wall clock like a person would. */
  function elapsed(since, now) {
    now = now == null ? Date.now() : now;
    var n = new Date(now),
      a = new Date(Math.min(since, now));
    var y = n.getFullYear() - a.getFullYear(),
      m = n.getMonth() - a.getMonth(),
      d = n.getDate() - a.getDate(),
      h = n.getHours() - a.getHours(),
      mi = n.getMinutes() - a.getMinutes(),
      s = n.getSeconds() - a.getSeconds();
    if (s < 0) {
      s += 60;
      mi--;
    }
    if (mi < 0) {
      mi += 60;
      h--;
    }
    if (h < 0) {
      h += 24;
      d--;
    }
    if (d < 0) {
      d += new Date(n.getFullYear(), n.getMonth(), 0).getDate();
      m--;
    }
    if (m < 0) {
      m += 12;
      y--;
    }
    var tod = function (x) {
      return x.getHours() * 3600 + x.getMinutes() * 60 + x.getSeconds();
    };
    var days = diffDays(key(a), key(n)) - (tod(n) < tod(a) ? 1 : 0);
    return { y: y, m: m, d: d, h: h, mi: mi, s: s, days: Math.max(0, days) };
  }

  var api = {
    DAY: DAY,
    pad: pad,
    key: key,
    isKey: isKey,
    parse: parse,
    keyOf: keyOf,
    addDays: addDays,
    diffDays: diffDays,
    dayStart: dayStart,
    isTime: isTime,
    hhmm: hhmm,
    atTime: atTime,
    hourBucket: hourBucket,
    elapsed: elapsed
  };
  if (typeof module === "object" && module.exports) module.exports = api;
  else {
    root.UP = root.UP || {};
    root.UP.dates = api;
  }
})(this);
