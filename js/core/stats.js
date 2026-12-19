/* Numbers worked out from an addiction's log: streaks, runs, awards and insights.
   Everything here is a pure function of the data passed in. */
(function (root) {
  "use strict";
  var NODE = typeof module === "object" && module.exports;
  var D = NODE ? require("./dates.js") : root.UP.dates;
  var C = NODE ? require("./content.js") : root.UP.content;
  var M = NODE ? require("./model.js") : root.UP.model;

  function consecutive(a, b) {
    return D.diffDays(a, b) === 1;
  }

  /* current streak, best streak and total clean days */
  function streak(log, todayK) {
    var keys = Object.keys(log).sort(),
      best = 0,
      run = 0,
      total = 0,
      prev = null;
    keys.forEach(function (k) {
      if (log[k] === "clean") {
        total++;
        run = prev && consecutive(prev, k) && log[prev] === "clean" ? run + 1 : 1;
        if (run > best) best = run;
      } else run = 0;
      prev = k;
    });
    var cur = 0,
      d = todayK;
    if (log[d] !== "clean" && log[d] !== "slip") d = D.addDays(d, -1);
    while (log[d] === "clean") {
      cur++;
      d = D.addDays(d, -1);
    }
    return { cur: cur, best: best, total: total };
  }

  function analyze(it, todayK) {
    var log = it.log,
      keys = Object.keys(log).sort(),
      i;
    var A = { clean: 0, slip: 0, logged: 0, runs: [], byDow: [], months: {}, dates: {} },
      run = 0,
      after = false,
      prev = null,
      runStart = null,
      cleanKeys = [];
    for (i = 0; i < 7; i++) A.byDow.push({ c: 0, s: 0 });
    function endRun() {
      if (run > 0) A.runs.push({ len: run, after: after, start: runStart });
      run = 0;
    }
    keys.forEach(function (k) {
      var v = log[k],
        dow = D.parse(k).getDay(),
        ym = k.slice(0, 7),
        m = A.months[ym] || (A.months[ym] = { clean: 0, slip: 0 });
      var consec = prev && consecutive(prev, k);
      if (v === "clean") {
        A.clean++;
        cleanKeys.push(k);
        A.byDow[dow].c++;
        m.clean++;
        if (consec && log[prev] === "clean") run++;
        else {
          endRun();
          run = 1;
          runStart = k;
          after = !!(consec && log[prev] === "slip");
        }
      } else {
        A.slip++;
        A.byDow[dow].s++;
        m.slip++;
        endRun();
      }
      prev = k;
    });
    endRun();
    A.logged = A.clean + A.slip;
    var sum = 0;
    A.best = 0;
    A.runs.forEach(function (r) {
      sum += r.len;
      if (r.len > A.best) A.best = r.len;
    });
    A.avg = A.runs.length ? sum / A.runs.length : 0;
    A.cur = streak(log, todayK).cur;
    /* the day each log-based award was earned */
    function firstRun(f) {
      for (var j = 0; j < A.runs.length; j++) if (f(A.runs[j])) return A.runs[j];
      return null;
    }
    C.MS.forEach(function (m) {
      var r = firstRun(function (x) {
        return x.len >= m[0];
      });
      if (r) A.dates["streak" + m[0]] = D.addDays(r.start, m[0] - 1);
    });
    if (keys.length) A.dates.first = keys[0];
    if (keys.length >= 30) A.dates.logged30 = keys[29];
    [10, 50, 100, 250].forEach(function (n) {
      if (cleanKeys.length >= n) A.dates["total" + n] = cleanKeys[n - 1];
    });
    var rb = firstRun(function (x) {
      return x.after;
    });
    if (rb) A.dates.bounce = rb.start;
    var rc = firstRun(function (x) {
      return x.after && x.len >= 7;
    });
    if (rc) A.dates.comeback = D.addDays(rc.start, 6);
    var months = Object.keys(A.months).sort();
    for (i = 0; i < months.length; i++) {
      var ym = months[i],
        y = +ym.slice(0, 4),
        mo = +ym.slice(5, 7),
        days = new Date(y, mo, 0).getDate(),
        last = ym + "-" + D.pad(days);
      if (A.months[ym].clean === days && last <= todayK) {
        A.dates.cleanmonth = last;
        break;
      }
    }
    return A;
  }

  /* ---------- Awards ---------- */
  var ACH = [];
  C.MS.forEach(function (m) {
    ACH.push({
      id: "streak" + m[0],
      group: "s",
      title: m[1],
      badge: String(m[0]),
      days: m[0],
      desc: m[0] === 1 ? "Stay clean for a full day." : "Reach a " + m[0] + "-day streak.",
      prog: function (A) {
        return [A.best, m[0]];
      }
    });
  });
  ACH.push({ id: "first", group: "m", title: "First check-in", badge: "★", desc: "Log your first day." });
  ACH.push({
    id: "logged30",
    group: "m",
    title: "Showing up",
    badge: "★",
    desc: "Log 30 days, clean or not.",
    prog: function (A) {
      return [A.logged, 30];
    }
  });
  [10, 50, 100, 250].forEach(function (n) {
    ACH.push({
      id: "total" + n,
      group: "m",
      title: n + " clean days",
      badge: String(n),
      desc: "Add up " + n + " clean days in total, streak or not.",
      prog: function (A) {
        return [A.clean, n];
      }
    });
  });
  ACH.push({
    id: "bounce",
    group: "m",
    title: "Bounced back",
    badge: "★",
    desc: "Log a clean day right after a slip."
  });
  ACH.push({
    id: "comeback",
    group: "m",
    title: "Comeback",
    badge: "★",
    desc: "Get a 7-day streak that starts right after a slip."
  });
  ACH.push({
    id: "cleanmonth",
    group: "m",
    title: "Perfect month",
    badge: "★",
    desc: "Finish a whole calendar month with every day clean."
  });
  /* event awards are stored with the day they happened and stay once earned */
  ACH.push({
    id: "reasons",
    group: "m",
    ev: true,
    title: "Know your why",
    badge: "★",
    desc: "Pick or write your reasons.",
    test: function (it) {
      return it.reasons.trim().length > 0 || it.picked.length > 0;
    }
  });
  ACH.push({
    id: "helped",
    group: "m",
    ev: true,
    title: "Asked for help",
    badge: "★",
    desc: "Open the help panel when an urge hits.",
    test: function (it) {
      return it.helped > 0;
    }
  });
  ACH.push({
    id: "rode",
    group: "m",
    ev: true,
    title: "Rode it out",
    badge: "★",
    desc: "Finish a ride-it-out timer of 5 minutes or more.",
    test: function (it) {
      return it.rode > 0;
    }
  });
  [
    [1, "urge1", "Urge beaten", "Ride out an urge and log it."],
    [10, "urge10", "Urge surfer", "Ride out 10 urges."],
    [50, "urge50", "Wave rider", "Ride out 50 urges."]
  ].forEach(function (u) {
    ACH.push({
      id: u[1],
      group: "m",
      ev: true,
      title: u[2],
      badge: "★",
      desc: u[3],
      test: function (it) {
        return M.totalUrges(it) >= u[0];
      },
      prog: function (A, it) {
        return [M.totalUrges(it), u[0]];
      }
    });
  });
  ACH.push({
    id: "themed",
    group: "m",
    ev: true,
    title: "Made it yours",
    badge: "★",
    desc: "Pick a different theme.",
    test: function (it, s) {
      return !!(s && s.themed);
    }
  });

  /* Which awards are unlocked, and on which day. Event awards newly earned are
     written into it.ach (returns changed=true when that happens). */
  function unlocked(it, A, s, todayK) {
    var U = {},
      changed = false;
    ACH.forEach(function (a) {
      var d = null;
      if (a.ev) {
        if (a.test(it, s) && !it.ach[a.id]) {
          it.ach[a.id] = todayK;
          changed = true;
        }
        d = it.ach[a.id] || null;
      } else d = A.dates[a.id] || null;
      if (d) U[a.id] = d;
    });
    return { U: U, changed: changed };
  }

  /* ---------- Insights ---------- */
  function pct(n, of) {
    return of ? Math.round((n / of) * 100) : 0;
  }
  function label(list, id) {
    var x = list.filter(function (y) {
      return y[0] === id;
    })[0];
    return x ? x[1] : id;
  }

  function triggers(it) {
    var cats = [
        { f: "t", title: "Triggers", list: C.TRIG, counts: {}, n: 0 },
        { f: "c", title: "Where", list: C.CTX, counts: {}, n: 0 },
        { f: "w", title: "When", list: C.WHEN, counts: {}, n: 0 }
      ],
      tagged = 0;
    Object.keys(it.slips).forEach(function (k) {
      if (it.log[k] !== "slip") return;
      var r = it.slips[k],
        any = false;
      cats.forEach(function (c) {
        var v = c.f === "w" ? (r.w ? [r.w] : []) : r[c.f];
        if (v.length) {
          c.n++;
          any = true;
          v.forEach(function (id) {
            c.counts[id] = (c.counts[id] || 0) + 1;
          });
        }
      });
      if (any) tagged++;
    });
    cats.forEach(function (c) {
      c.rows = c.list
        .map(function (x) {
          return { id: x[0], label: x[1], n: c.counts[x[0]] || 0 };
        })
        .filter(function (x) {
          return x.n > 0;
        })
        .sort(function (a, b) {
          return b.n - a.n;
        });
    });
    return { tagged: tagged, cats: cats };
  }

  function fade(it) {
    var rated = it.urgeLog.filter(function (e) {
        return e.b > 0 && e.a > 0;
      }),
      sb = 0,
      sa = 0,
      weaker = 0;
    rated.forEach(function (e) {
      sb += e.b;
      sa += e.a;
      if (e.a < e.b) weaker++;
    });
    var n = rated.length;
    return {
      n: n,
      before: n ? Math.round((sb / n) * 10) / 10 : 0,
      after: n ? Math.round((sa / n) * 10) / 10 : 0,
      weaker: weaker
    };
  }

  /* When urges hit: time of day, weekday and what set them off. */
  function urgeInsights(it) {
    var timed = it.urgeLog.filter(function (e) {
        return e.t > 0;
      }),
      buckets = {},
      dows = [0, 0, 0, 0, 0, 0, 0],
      trig = {},
      nt = 0;
    timed.forEach(function (e) {
      var d = new Date(e.t),
        b = D.hourBucket(d.getHours());
      buckets[b] = (buckets[b] || 0) + 1;
      dows[d.getDay()]++;
    });
    it.urgeLog.forEach(function (e) {
      if (e.g) {
        trig[e.g] = (trig[e.g] || 0) + 1;
        nt++;
      }
    });
    var n = timed.length;
    var when = C.WHEN_URGE.map(function (x) {
      return { id: x[0], label: x[1], n: buckets[x[0]] || 0 };
    });
    var top = when.slice().sort(function (a, b) {
      return b.n - a.n;
    })[0];
    var names = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"],
      bd = 0;
    dows.forEach(function (c, i) {
      if (c > dows[bd]) bd = i;
    });
    var trows = C.TRIG.map(function (x) {
      return { id: x[0], label: x[1], n: trig[x[0]] || 0 };
    })
      .filter(function (x) {
        return x.n > 0;
      })
      .sort(function (a, b) {
        return b.n - a.n;
      });
    var lines = [];
    if (n >= 3 && top.n)
      lines.push(
        "Most of your urges hit in the " +
          (top.id === "late" ? "late night" : top.id) +
          " (" +
          pct(top.n, n) +
          "%). Plan something for that time."
      );
    if (n >= 5 && dows[bd] > 1) lines.push("Your busiest day for urges is " + names[bd] + ".");
    if (nt >= 3)
      lines.push("The most common thing that sets off an urge: " + trows[0].label + " (" + pct(trows[0].n, nt) + "%).");
    /* compare with slips */
    var tr = triggers(it),
      sw = tr.cats[2].rows[0];
    if (n >= 3 && sw && tr.cats[2].n >= 3 && sw.id === top.id)
      lines.push("Your slips happen at the same time of day too. That's the window to guard.");
    return { n: n, when: when, dows: dows, trig: trows, nt: nt, lines: lines };
  }

  /* Mood on clean days compared with slip days (notes are shared by all addictions). */
  function moodInsight(it, notes) {
    var c = [],
      s = [];
    Object.keys(notes).forEach(function (k) {
      var m = notes[k].m;
      if (!m) return;
      if (it.log[k] === "clean") c.push(m);
      else if (it.log[k] === "slip") s.push(m);
    });
    function avg(a) {
      return a.length
        ? Math.round(
            (a.reduce(function (x, y) {
              return x + y;
            }, 0) /
              a.length) *
              10
          ) / 10
        : 0;
    }
    return { nc: c.length, ns: s.length, clean: avg(c), slip: avg(s) };
  }

  /* What goes with slips: compares how often you slipped in one situation with
     how often you slipped otherwise, and reports only clear differences (at
     least 1.5 times, with enough days behind it). Everything is worked out here,
     on the device. Returns { n: slips, days: logged days, ready, list } where
     list holds { id, text } sentences, strongest first. */
  function slipPatterns(it, notes, todayK) {
    notes = notes || {};
    var keys = Object.keys(it.log)
      .filter(function (k) {
        return (it.log[k] === "clean" || it.log[k] === "slip") && (!todayK || k <= todayK);
      })
      .sort();
    var days = keys.length,
      slips = keys.filter(function (k) {
        return it.log[k] === "slip";
      }).length,
      out = { n: slips, days: days, ready: slips >= 3 && days >= 14, list: [] };
    if (!out.ready) return out;
    function rate(sel) {
      var n = 0,
        s = 0;
      keys.forEach(function (k) {
        if (!sel(k)) return;
        n++;
        if (it.log[k] === "slip") s++;
      });
      return { n: n, s: s, r: n ? s / n : 0 };
    }
    function pc(x) {
      return Math.round(x * 100);
    }
    var found = [];
    function compare(id, inSel, minN, text) {
      var a = rate(inSel),
        b = rate(function (k) {
          return !inSel(k);
        });
      if (a.n < minN || b.n < 3 || a.s < 2) return;
      var ratio = b.r > 0 ? a.r / b.r : a.r > 0 ? 9 : 0;
      if (ratio < 1.5 || a.r - b.r < 0.1) return;
      found.push({ id: id, w: ratio * Math.min(1, a.s / 4), text: text(pc(a.r), pc(b.r)) });
    }
    /* the hardest weekday */
    var NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"],
      best = null;
    for (var dw = 0; dw < 7; dw++) {
      var r = rate(function (k) {
        return D.parse(k).getDay() === dw;
      });
      if (r.n >= 3 && r.s >= 3 && (!best || r.r > best.r)) best = { d: dw, r: r.r };
    }
    if (best)
      compare(
        "dow",
        function (k) {
          return D.parse(k).getDay() === best.d;
        },
        3,
        function (a, b) {
          return (
            NAMES[best.d] + " is your hardest day: you slipped on " + a + "% of them, against " + b + "% of other days."
          );
        }
      );
    /* mood the same day, and the day before */
    function mood(k) {
      return (notes[k] && notes[k].m) || 0;
    }
    if (
      keys.filter(function (k) {
        return mood(k);
      }).length >= 7
    ) {
      compare(
        "moodSame",
        function (k) {
          return mood(k) > 0 && mood(k) <= 2;
        },
        3,
        function (a, b) {
          return (
            "On days you rated your mood low, you slipped " + a + "% of the time, against " + b + "% on other days."
          );
        }
      );
      compare(
        "moodBefore",
        function (k) {
          var m = mood(D.addDays(k, -1));
          return m > 0 && m <= 2;
        },
        3,
        function (a, b) {
          return "After a low-mood day, you slipped the next day " + a + "% of the time, against " + b + "% otherwise.";
        }
      );
    }
    /* slips that come in a row */
    var after = rate(function (k) {
      return it.log[D.addDays(k, -1)] === "slip";
    });
    if (after.n >= 3) {
      var others = rate(function (k) {
        return it.log[D.addDays(k, -1)] !== "slip";
      });
      if (after.r >= 0.5 && after.r >= others.r * 1.5)
        found.push({
          id: "chain",
          w: (after.r / Math.max(others.r, 0.05)) * Math.min(1, after.s / 4),
          text:
            "After a slip, you slipped again the next day " +
            pc(after.r) +
            "% of the time. The day after a slip deserves a plan of its own."
        });
      else if (after.n >= 4 && after.r <= 0.25)
        found.push({
          id: "bounce",
          w: 1.2,
          text: "After a slip, you were clean the next day " + pc(1 - after.r) + "% of the time. You bounce back."
        });
    }
    /* how far into a streak slips come */
    var early = 0,
      counted = 0;
    keys.forEach(function (k) {
      if (it.log[k] !== "slip") return;
      var run = 0,
        d = D.addDays(k, -1);
      while (it.log[d] === "clean" && run < 400) {
        run++;
        d = D.addDays(d, -1);
      }
      if (!run) return;
      counted++;
      if (run <= 3) early++;
    });
    if (counted >= 4 && early / counted >= 0.6)
      found.push({
        id: "early",
        w: 1.5 * (early / counted),
        text:
          pc(early / counted) +
          "% of your slips came in the first 3 days of a streak. Getting past day 3 is the big step."
      });
    found.sort(function (x, y) {
      return y.w - x.w;
    });
    out.list = found.slice(0, 4).map(function (f) {
      return { id: f.id, text: f.text };
    });
    return out;
  }

  /* summary of a log as of a given day (used by share links) */
  function summ(log, asOf) {
    var s = streak(log, asOf),
      slip = 0;
    Object.keys(log).forEach(function (k) {
      if (log[k] === "slip") slip++;
    });
    return { clean: s.total, slip: slip, logged: s.total + slip, best: s.best, cur: s.cur };
  }

  /* money and minutes saved over the clean days */
  function saved(it, cleanDays) {
    var c = it.cost || { d: 0, m: 0 };
    return {
      money: Math.round(cleanDays * (c.d || 0) * 100) / 100,
      minutes: cleanDays * (c.m || 0),
      has: (c.d || 0) > 0 || (c.m || 0) > 0
    };
  }

  /* The hours when urges and slips tend to hit. Needs a handful of timed events.
     Returns null, or { n, hour, dow } where dow is a weekday number only when
     one day clearly stands out. `now` (ms) defaults to the current time. */
  function riskWindow(it, now) {
    now = now == null ? Date.now() : +now;
    /* Recent events count most: an event loses half its weight every
       HALF_LIFE days, and events older than MAX_AGE days are ignored, so a
       pattern from long ago fades out instead of steering today's nudges. */
    var HALF_LIFE = 45,
      MAX_AGE = 180,
      ev = [];
    function add(ms) {
      var age = (now - ms) / D.DAY;
      if (age < -1 || age > MAX_AGE) return;
      ev.push({ d: new Date(ms), w: Math.pow(0.5, Math.max(0, age) / HALF_LIFE) });
    }
    it.urgeLog.forEach(function (e) {
      if (e.t > 0) add(e.t);
    });
    Object.keys(it.slipAt || {}).forEach(function (k) {
      if (it.log[k] === "slip") add(D.atTime(k, it.slipAt[k]));
    });
    var n = ev.length;
    if (n < 5) return null;
    var h = [],
      i,
      tw = 0,
      dows = [0, 0, 0, 0, 0, 0, 0],
      dowN = [0, 0, 0, 0, 0, 0, 0];
    for (i = 0; i < 24; i++) h.push(0);
    ev.forEach(function (e) {
      h[e.d.getHours()] += e.w;
      dows[e.d.getDay()] += e.w;
      dowN[e.d.getDay()]++;
      tw += e.w;
    });
    var best = -1,
      bv = 0;
    for (i = 0; i < 24; i++) {
      var v = h[i] + (h[(i + 23) % 24] + h[(i + 1) % 24]) * 0.5;
      if (v > bv) {
        bv = v;
        best = i;
      }
    }
    if (best < 0 || bv < tw * 0.3) return null;
    var td = 0;
    dows.forEach(function (c, j) {
      if (c > dows[td]) td = j;
    });
    var dow = dowN[td] >= 3 && dows[td] >= tw * 0.4 ? td : null;
    return { n: n, hour: best, dow: dow };
  }
  /* is `d` inside the warning window (30 minutes before the hour, up to its end)? */
  function inRisk(w, d) {
    if (!w) return false;
    if (w.dow !== null && d.getDay() !== w.dow) return false;
    var m = d.getHours() * 60 + d.getMinutes(),
      a = w.hour * 60 - 30,
      b = w.hour * 60 + 60;
    return m >= a && m < b;
  }

  /* The last 7 days up to and including asOf, against the 7 before. */
  function weekly(data, asOf) {
    var days = [],
      prev = [],
      i;
    for (i = 6; i >= 0; i--) days.push(D.addDays(asOf, -i));
    for (i = 13; i >= 7; i--) prev.push(D.addDays(asOf, -i));
    var out = {
      clean: 0,
      slip: 0,
      unlogged: 0,
      urges: 0,
      prevClean: 0,
      prevSlip: 0,
      mood: 0,
      moodN: 0,
      bestStreak: 0,
      items: []
    };
    data.items
      .filter(function (it) {
        return !it.archived;
      })
      .forEach(function (it) {
        var r = { id: it.id, name: it.name, clean: 0, slip: 0, urges: 0, cur: streak(it.log, asOf).cur };
        days.forEach(function (k) {
          if (it.log[k] === "clean") r.clean++;
          else if (it.log[k] === "slip") r.slip++;
          r.urges += it.urges[k] || 0;
        });
        prev.forEach(function (k) {
          if (it.log[k] === "clean") out.prevClean++;
          else if (it.log[k] === "slip") out.prevSlip++;
        });
        out.clean += r.clean;
        out.slip += r.slip;
        out.urges += r.urges;
        if (r.cur > out.bestStreak) out.bestStreak = r.cur;
        out.items.push(r);
      });
    days.forEach(function (k) {
      var e = (data.notes || {})[k];
      if (e && e.m) {
        out.mood += e.m;
        out.moodN++;
      }
    });
    out.mood = out.moodN ? Math.round((out.mood / out.moodN) * 10) / 10 : 0;
    out.days = days;
    return out;
  }

  var api = {
    riskWindow: riskWindow,
    inRisk: inRisk,
    weekly: weekly,
    streak: streak,
    analyze: analyze,
    ACH: ACH,
    unlocked: unlocked,
    triggers: triggers,
    fade: fade,
    urgeInsights: urgeInsights,
    moodInsight: moodInsight,
    slipPatterns: slipPatterns,
    summ: summ,
    saved: saved,
    pct: pct,
    label: label
  };
  if (NODE) module.exports = api;
  else {
    root.UP = root.UP || {};
    root.UP.stats = api;
  }
})(this);
