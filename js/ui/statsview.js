/* One addiction's Stats and Awards screens. */
(function () {
  "use strict";
  var UP = window.UP,
    D = UP.dates,
    M = UP.model,
    S = UP.stats,
    C = UP.content,
    app = UP.app,
    ui = UP.ui,
    $ = ui.$,
    mk = ui.mk;

  function barRow(cls, label, pctW, num) {
    var r = mk("div", cls);
    r.innerHTML = '<span class="tl"></span><div class="bar"><i></i></div><span class="tn"></span>';
    r.querySelector(".tl").textContent = label;
    r.querySelector("i").style.width = Math.max(0, Math.min(100, pctW)) + "%";
    r.querySelector(".tn").textContent = num;
    return r;
  }
  function insight(t) {
    return mk("div", "insight", t);
  }

  function renderStats() {
    var it = app.cur();
    if (!it || !app.detail || $("view-stats").hidden) return;
    var A = S.analyze(it, app.today),
      i,
      today = app.today;
    renderTiles(it, A);
    renderTop(A);

    var c30 = 0,
      s30 = 0,
      u30 = 0,
      k = today;
    for (i = 0; i < 30; i++) {
      var v = it.log[k];
      if (v === "clean") c30++;
      else if (v === "slip") s30++;
      u30 += it.urges[k] || 0;
      k = D.addDays(k, -1);
    }
    var l30 = c30 + s30;
    ui.setNum($("l30"), l30 ? Math.round((c30 / l30) * 100) + "%" : "-");
    $("l30t").textContent = l30
      ? c30 + " clean and " + s30 + " slipped, out of " + l30 + " days logged in the last 30."
      : "No days logged in the last 30 days yet.";
    $("l30bar").style.width = (l30 ? (c30 / l30) * 100 : 0) + "%";
    $("l30u").textContent = u30
      ? "Urges ridden out in the last 30 days: " + u30 + "."
      : "No urges logged in the last 30 days yet.";

    var names = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"],
      full = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"],
      max = 1,
      worst = -1,
      wv = 0,
      wk = $("wk");
    A.byDow.forEach(function (x, j) {
      var tt = x.c + x.s;
      if (tt > max) max = tt;
      if (x.s > wv) {
        wv = x.s;
        worst = j;
      }
    });
    wk.innerHTML = "";
    A.byDow.forEach(function (x, j) {
      var tt = x.c + x.s,
        w = mk("div", "wd");
      w.innerHTML =
        '<div class="n">' +
        tt +
        '</div><div class="stack grow" style="height:' +
        Math.round((tt / max) * 110) +
        "px;--i:" +
        j +
        '"><div class="sc" style="flex:' +
        x.c +
        ' 0 0"></div><div class="ss" style="flex:' +
        x.s +
        ' 0 0"></div></div><div class="dl">' +
        names[j] +
        "</div>";
      wk.appendChild(w);
    });
    $("wkNote").textContent =
      A.logged === 0
        ? "Log a few days and your weekly pattern will show up here."
        : worst >= 0
          ? "You slip most often on " + full[worst] + "s (" + wv + " so far). Plan something for that day."
          : "No slips logged. Nice.";

    var mo = $("months"),
      now = D.parse(today);
    mo.innerHTML = "";
    for (i = 5; i >= 0; i--) {
      var dd = new Date(now.getFullYear(), now.getMonth() - i, 1),
        ym = dd.getFullYear() + "-" + D.pad(dd.getMonth() + 1),
        m = A.months[ym] || { clean: 0, slip: 0 },
        tot = m.clean + m.slip;
      var r = mk("div", "mrow");
      r.innerHTML = '<span class="ml"></span><div class="bar"><i></i></div><span class="mt"></span>';
      r.querySelector(".ml").textContent = dd.toLocaleDateString(UP.i18n.loc(), { month: "short" });
      r.querySelector("i").style.width = (tot ? (m.clean / tot) * 100 : 0) + "%";
      r.querySelector(".mt").textContent = tot ? m.clean + " clean, " + m.slip + " slipped" : "no data";
      mo.appendChild(r);
    }
    renderTriggers(it);
    renderUrges(it);
    renderFade(it);
    renderMood(it);
    renderPatterns(it);
    heatmap($("hm"), $("heat"), it.log, today, 53, 27);
  }

  function renderTiles(it, A) {
    var t = $("tiles"),
      list = [
        [A.clean, "clean days"],
        [A.slip, "slipped days"],
        [A.logged, "days logged"],
        [A.logged ? Math.round((A.clean / A.logged) * 100) + "%" : "-", "clean rate"],
        [A.cur, "current streak"],
        [A.best, "best streak"],
        [A.runs.length ? Math.round(A.avg * 10) / 10 : "-", "average streak"],
        [A.runs.length, "streaks so far"],
        [M.totalUrges(it), "urges ridden out"]
      ];
    if (app.data.s.money.on) {
      var sv = S.saved(it, A.clean);
      if (it.cost.d > 0) list.push([ui.money(sv.money), "money saved"]);
      if (it.cost.m > 0) list.push([ui.duration(sv.minutes), "time saved"]);
    }
    var tl = ui.tilesEl(list);
    t.innerHTML = "";
    while (tl.firstChild) t.appendChild(tl.firstChild);
  }

  function renderTop(A) {
    var box = $("topRuns"),
      runs = A.runs.map(function (r, idx) {
        return { r: r, last: idx === A.runs.length - 1 };
      });
    box.innerHTML = "";
    runs.sort(function (a, b) {
      return b.r.len - a.r.len || (a.r.start < b.r.start ? 1 : -1);
    });
    var top = runs.slice(0, 5),
      max = top.length ? top[0].r.len : 1;
    top.forEach(function (x, i) {
      var en = D.addDays(x.r.start, x.r.len - 1),
        row = mk("div", "srow");
      row.innerHTML =
        '<span class="sk"></span><div><div class="sd"><span class="sdt"></span></div><div class="bar"><i></i></div></div><span class="sn"></span>';
      row.querySelector(".sk").textContent = "#" + (i + 1);
      row.querySelector(".sdt").textContent = ui.fmtD(x.r.start) + " to " + ui.fmtD(en);
      row.querySelector("i").style.width = Math.max(4, (x.r.len / max) * 100) + "%";
      row.querySelector(".sn").textContent = ui.plural(x.r.len, "day");
      if (x.last && A.cur > 0 && x.r.len === A.cur) row.querySelector(".sd").appendChild(mk("span", "stag", "now"));
      box.appendChild(row);
    });
    $("topNote").textContent = top.length
      ? "Your five longest runs of clean days in a row."
      : "Your longest streaks will show up here once you log a few clean days.";
  }

  function renderTriggers(it) {
    var T = S.triggers(it),
      ins = $("trigInsights"),
      bars = $("trigBars"),
      note = $("trigNote");
    ins.innerHTML = "";
    bars.innerHTML = "";
    if (!T.tagged) {
      note.textContent =
        "Next time you log a slip, tap what was going on. Your patterns will show up here. It stays on your device.";
      return;
    }
    note.textContent =
      T.tagged < 3
        ? "Based on " + ui.plural(T.tagged, "tagged slip") + " so far. Tag a few more to see real patterns."
        : "Based on " + T.tagged + " tagged slips.";
    var SAY = {
      t: "Top trigger: %l, in %p% of slips where you tagged a trigger.",
      c: "Most common setting: %l (%p% of slips with a setting tagged).",
      w: "Most common time: %l (%p% of slips with a time tagged)."
    };
    T.cats.forEach(function (c) {
      if (!c.rows.length) return;
      if (c.n >= 3)
        ins.appendChild(insight(SAY[c.f].replace("%l", c.rows[0].label).replace("%p", S.pct(c.rows[0].n, c.n))));
      bars.appendChild(mk("p", "tg", c.title));
      c.rows.forEach(function (x) {
        bars.appendChild(barRow("trow", x.label, S.pct(x.n, c.n), x.n + " (" + S.pct(x.n, c.n) + "%)"));
      });
    });
  }

  function renderUrges(it) {
    var U = S.urgeInsights(it),
      ins = $("urgeInsights"),
      bars = $("urgeBars"),
      note = $("urgeNote");
    ins.innerHTML = "";
    bars.innerHTML = "";
    if (!U.n && !U.nt) {
      note.textContent =
        "Every urge you log records the time it hit. After a few, you'll see when they come and what sets them off.";
      return;
    }
    note.textContent =
      U.n < 3
        ? "Based on " + ui.plural(U.n, "urge") + " so far. Log a few more to see a pattern."
        : "Based on " + U.n + " logged urges.";
    U.lines.forEach(function (l) {
      ins.appendChild(insight(l));
    });
    if (U.n) {
      bars.appendChild(mk("p", "tg", "Time of day"));
      U.when.forEach(function (x) {
        bars.appendChild(barRow("trow", x.label, S.pct(x.n, U.n), x.n + " (" + S.pct(x.n, U.n) + "%)"));
      });
      var names = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"],
        mx = Math.max.apply(null, U.dows) || 1,
        row = mk("div", "udows");
      bars.appendChild(mk("p", "tg", "Day of the week"));
      U.dows.forEach(function (n, j) {
        var c = mk("div", "ud");
        c.innerHTML =
          '<div class="ub"><i class="grow" style="height:' +
          Math.round((n / mx) * 100) +
          "%;--i:" +
          j +
          '"></i></div><span></span>';
        c.lastChild.textContent = names[j];
        c.title = n + " on " + names[j];
        row.appendChild(c);
      });
      bars.appendChild(row);
    }
    if (U.nt) {
      bars.appendChild(mk("p", "tg", "What set them off"));
      U.trig.forEach(function (x) {
        bars.appendChild(barRow("trow", x.label, S.pct(x.n, U.nt), x.n + " (" + S.pct(x.n, U.nt) + "%)"));
      });
    }
  }

  function renderFade(it) {
    var F = S.fade(it),
      box = $("fadeBars"),
      ins = $("fadeInsight"),
      note = $("fadeNote");
    box.innerHTML = "";
    ins.innerHTML = "";
    if (!F.n) {
      note.textContent =
        "In the help panel, rate how strong an urge is when it hits and again after you ride it out. Here you'll see how much urges fade.";
      return;
    }
    note.textContent =
      "Based on " + ui.plural(F.n, "rated urge") + (F.n < 3 ? ". Rate a few more to see a pattern." : ".");
    if (F.n >= 3)
      ins.appendChild(
        insight(
          F.after < F.before
            ? "On average your urges drop from " +
                F.before +
                " to " +
                F.after +
                " out of 10 after you ride them out. " +
                F.weaker +
                " of " +
                F.n +
                " got weaker."
            : "Your urges haven't dropped yet on average (" +
                F.before +
                " to " +
                F.after +
                "). Keep riding them out. They usually fade with time."
        )
      );
    [
      ["Before", F.before],
      ["After", F.after]
    ].forEach(function (x) {
      box.appendChild(barRow("trow", x[0], x[1] * 10, x[1] + " / 10"));
    });
  }

  /* links between slips and the day of the week, mood and streaks */
  function renderPatterns(it) {
    var P = S.slipPatterns(it, app.data.notes, app.today),
      box = $("patList"),
      note = $("patNote");
    box.innerHTML = "";
    if (!P.ready) {
      note.textContent =
        "After two weeks of check-ins and a few slips, this shows what tends to go with them: the day of the week, your mood, how far into a streak. It's all worked out on your device.";
      return;
    }
    if (!P.list.length) {
      note.textContent =
        "Based on " +
        ui.plural(P.days, "logged day") +
        ". No clear pattern yet: your slips don't line up with a weekday, your mood or a stage of your streak.";
      return;
    }
    note.textContent = "Based on " + ui.plural(P.days, "logged day") + ". Patterns, not rules: use them to plan ahead.";
    P.list.forEach(function (x) {
      box.appendChild(insight(x.text));
    });
  }

  function renderMood(it) {
    var Mi = S.moodInsight(it, app.data.notes),
      box = $("moodBars"),
      ins = $("moodInsight"),
      note = $("moodNote");
    box.innerHTML = "";
    ins.innerHTML = "";
    if (!Mi.nc && !Mi.ns) {
      note.textContent =
        "Pick how you feel each day on the Today tab. Here you'll see how your mood lines up with clean days and slips.";
      return;
    }
    note.textContent = "Based on " + ui.plural(Mi.nc + Mi.ns, "day") + " with a mood.";
    if (Mi.nc >= 3 && Mi.ns >= 2) {
      var diff = Math.round((Mi.clean - Mi.slip) * 10) / 10;
      ins.appendChild(
        insight(
          diff > 0
            ? "On clean days your mood averages " +
                Mi.clean +
                " out of 5, compared with " +
                Mi.slip +
                " on days you slipped."
            : diff < 0
              ? "Your mood has been lower on clean days so far (" +
                Mi.clean +
                " vs " +
                Mi.slip +
                "). Early days are often the hardest. It gets easier."
              : "Your mood is about the same on clean days and slip days so far."
        )
      );
    }
    if (Mi.nc) box.appendChild(barRow("trow", "Clean days", Mi.clean * 20, Mi.clean + " / 5"));
    if (Mi.ns) box.appendChild(barRow("trow", "Slip days", Mi.slip * 20, Mi.slip + " / 5"));
  }

  /* a year (or less) of days as little squares, newest on the right */
  function heatmap(hm, ht, log, asOf, weeks, oldBefore) {
    hm.innerHTML = "";
    ht.innerHTML = "";
    var end = D.parse(asOf),
      s0 = new Date(end.getFullYear(), end.getMonth(), end.getDate() - end.getDay() - (weeks - 1) * 7),
      lastM = -1,
      lastW = -9,
      w,
      dow;
    for (w = 0; w < weeks; w++) {
      var first = new Date(s0.getFullYear(), s0.getMonth(), s0.getDate() + w * 7),
        sp = mk("span");
      /* label each month once, and skip a label that would crowd the one before it */
      var soon = new Date(first.getFullYear(), first.getMonth(), first.getDate() + 14).getMonth() !== first.getMonth();
      if (first.getMonth() !== lastM) {
        if (w - lastW >= 3 && !(w === 0 && soon)) {
          sp.textContent = first.toLocaleDateString(UP.i18n.loc(), { month: "short" });
          lastW = w;
        }
        lastM = first.getMonth();
      }
      if (oldBefore && w < oldBefore) sp.className = "old";
      hm.appendChild(sp);
      for (dow = 0; dow < 7; dow++) {
        var cd = new Date(first.getFullYear(), first.getMonth(), first.getDate() + dow),
          k = D.key(cd),
          cell = mk("i");
        if (k > asOf) cell.className = "x";
        else {
          if (log[k]) cell.className = log[k];
          cell.title = ui.fmtD(cd) + (log[k] ? " - " + (log[k] === "clean" ? "clean" : "slipped") : "");
        }
        if (oldBefore && w < oldBefore) cell.className += " old";
        ht.appendChild(cell);
      }
    }
  }

  /* ---------- Awards ---------- */
  function renderAwards() {
    var it = app.cur();
    if (!it || !app.detail || $("view-achievements").hidden) return;
    var r = app.sync(it, false),
      A = r.A,
      U = r.U,
      n = Object.keys(U).length,
      box = { s: $("achStreak"), m: $("achMore") };
    var fresh =
      app.lastAward && app.lastAward.id === it.id && Date.now() - app.lastAward.at < 60000 ? app.lastAward.ids : [];
    box.s.innerHTML = "";
    box.m.innerHTML = "";
    S.ACH.forEach(function (a, i) {
      var date = U[a.id],
        el = mk("div", "badge" + (date ? "" : " locked") + (fresh.indexOf(a.id) >= 0 ? " shine" : "")),
        med = mk("div", "medal", a.badge),
        tx = mk("div");
      el.style.setProperty("--i", i);
      tx.appendChild(mk("b", null, a.title));
      tx.appendChild(mk("small", null, a.desc));
      var st = mk("small", "st");
      if (date) st.textContent = "Unlocked " + ui.fmtD(date);
      else if (a.prog) {
        var p = a.prog(A, it);
        st.textContent = Math.min(p[0], p[1]) + " of " + p[1];
        var pb = mk("div", "bar mini"),
          pi = mk("i");
        pi.style.width = Math.min(100, (p[0] / p[1]) * 100) + "%";
        pb.appendChild(pi);
        tx.appendChild(st);
        tx.appendChild(pb);
        st = null;
      } else st.textContent = "Locked";
      if (st) tx.appendChild(st);
      el.appendChild(med);
      el.appendChild(tx);
      box[a.group].appendChild(el);
    });
    ui.setNum($("achCount"), n);
    $("achOf").textContent = "of " + S.ACH.length + " unlocked";
    $("achBar").style.width = (n / S.ACH.length) * 100 + "%";
  }

  app.renderers.push(renderStats, renderAwards);
  UP.statsview = { heatmap: heatmap, barRow: barRow };
})();
