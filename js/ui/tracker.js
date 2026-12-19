/* One addiction's Overview: timer, streak, check-in, urges, week, calendar,
   reasons, and the slip follow-up sheet. */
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
  var popKey = null;

  function selDay() {
    if (!app.selDay || app.selDay > app.today) app.selDay = app.today;
    return app.selDay;
  }
  function viewMonth() {
    if (!app.viewMonth) {
      app.viewMonth = new Date();
      app.viewMonth.setDate(1);
    }
    return app.viewMonth;
  }

  /* ---------- Render ---------- */
  function render() {
    var it = app.cur();
    if (!it || !app.detail) return;
    var k = selDay(),
      st = it.log[k],
      s = S.streak(it.log, app.today),
      multi = app.items().length > 1;
    $("dName").textContent = it.name;
    ui.markName($("dName"), it.name);
    $("tcBig").dataset.id = it.id;
    $("tcSmall").dataset.id = it.id;
    $("tcSince").textContent =
      "Since " +
      new Date(it.since).toLocaleString(UP.i18n.loc(), {
        month: "short",
        day: "numeric",
        year: "numeric",
        hour: "numeric",
        minute: "2-digit"
      });
    var sv = ui.savedText(it, s.total);
    $("tcSaved").hidden = !sv;
    $("tcSaved").textContent = sv;
    ui.setNum($("cur"), s.cur);
    ui.setNum($("best"), s.best);
    ui.setNum($("total"), s.total);
    renderNext(s.cur);
    $("logTitle").textContent = k === app.today ? "Today" : "Editing a past day";
    $("btnToday").disabled = k === app.today;
    $("btnClear").disabled = !st;
    $("btnDetails").disabled = st !== "slip";
    $("btnClean").classList.toggle("on", st === "clean");
    $("btnSlip").classList.toggle("on", st === "slip");
    var slipT =
      st === "slip" && it.slipAt[k]
        ? " at " +
          new Date(D.atTime(k, it.slipAt[k])).toLocaleTimeString(UP.i18n.loc(), { hour: "numeric", minute: "2-digit" })
        : "";
    var dayText = D.parse(k).toLocaleDateString(UP.i18n.loc(), {
      weekday: "long",
      month: "long",
      day: "numeric",
      year: "numeric"
    });
    $("todayLabel").textContent = it.cut
      ? dayText
      : dayText + (st ? " - logged as " + (st === "clean" ? "clean" : "slipped" + slipT) : " - not logged yet");
    renderCut(it, k);
    if (UP.recovery) UP.recovery.render(it);
    /* urges follow the day picked in the calendar, so you can add ones you forgot */
    var n = M.urgesOn(it, k),
      isToday = k === app.today;
    $("urgeMsg").textContent = isToday
      ? n
        ? ui.plural(n, "urge") + " ridden out today."
        : "None logged today yet."
      : n
        ? ui.plural(n, "urge") + " ridden out that day."
        : "None logged that day.";
    $("btnUrge").lastChild.textContent = isToday ? "I rode out an urge" : "Add an urge for this day";
    $("btnUrgeUndo").style.visibility = n ? "visible" : "hidden";
    renderWeek(it);
    renderCal(it);
    renderPlan(it);
    renderReasons(it);
    $("remBanner").hidden = !(UP.notify && UP.notify.due() && !it.log[app.today]);
  }
  /* ---------- Cut down: today's count against the limit ---------- */
  function renderCut(it, k) {
    var cut = !!it.cut;
    $("cutBox").hidden = !cut;
    $("cutMsg").hidden = !cut;
    $("logRow").hidden = cut;
    $("curLbl").textContent = cut ? "days within your limit" : "days in a row";
    if (!cut) return;
    var n = M.countOn(it, k),
      lim = M.limitOn(it, k),
      isToday = k === app.today,
      msg;
    $("cutN").textContent = n;
    $("cutL").textContent = lim;
    $("cutBox").classList.toggle("over", n > lim);
    $("cutMinus").disabled = n <= 0;
    if (n > lim) msg = "Over your limit by " + (n - lim) + ".";
    else if (n === lim) msg = isToday ? "Right at your limit for today." : "Right at the limit that day.";
    else msg = isToday ? lim - n + " left today within your limit." : "Within the limit that day.";
    var nd = M.nextDrop(it, app.today);
    if (isToday && nd)
      msg +=
        " Your limit drops to " +
        nd.limit +
        " on " +
        D.parse(nd.day).toLocaleDateString(UP.i18n.loc(), { weekday: "long", month: "short", day: "numeric" }) +
        ".";
    $("cutMsg").textContent = msg;
  }
  function stepCount(d) {
    var it = app.cur();
    if (!it || !it.cut) return;
    var k = selDay(),
      before = M.countOn(it, k),
      lim = M.limitOn(it, k);
    if (before + d < 0) return;
    M.setCount(it, k, before + d, Date.now());
    app.changed(it);
    ui.pop($(d > 0 ? "cutPlus" : "cutMinus"));
    if (d > 0 && before + d === lim + 1)
      ui.toast("That's over your limit for " + (k === app.today ? "today" : "that day") + ". Tomorrow is a new count.");
  }
  $("cutPlus").onclick = function () {
    stepCount(1);
  };
  $("cutMinus").onclick = function () {
    stepCount(-1);
  };

  function renderNext(cur) {
    var next = null,
      prev = 0,
      i;
    for (i = 0; i < C.MS.length; i++) {
      if (C.MS[i][0] > cur) {
        next = C.MS[i][0];
        break;
      }
      prev = C.MS[i][0];
    }
    if (next) {
      $("nextLbl").textContent = "Next milestone: " + ui.plural(next, "day") + " (" + (next - cur) + " to go)";
      $("nextBar").style.width = ((cur - prev) / (next - prev)) * 100 + "%";
    } else {
      $("nextLbl").textContent = "You've reached every streak milestone. Keep going.";
      $("nextBar").style.width = "100%";
    }
  }
  function renderWeek(it) {
    var row = $("weekRow"),
      days = [],
      c = 0,
      sl = 0,
      nl = 0,
      u = 0,
      i,
      k = app.today;
    for (i = 0; i < 7; i++) {
      days.unshift(k);
      k = D.addDays(k, -1);
    }
    row.innerHTML = "";
    days.forEach(function (k) {
      var v = it.log[k];
      if (v === "clean") c++;
      else if (v === "slip") sl++;
      else nl++;
      u += it.urges[k] || 0;
      var b = mk(
        "button",
        "w7" +
          (v ? (v === "clean" ? " ok" : " sl") : "") +
          (k === app.today ? " now" : "") +
          (k === app.selDay ? " sel" : "") +
          (k === popKey ? " pop" : "")
      );
      b.type = "button";
      b.innerHTML = "<span></span><b></b>";
      b.firstChild.textContent = D.parse(k).toLocaleDateString(UP.i18n.loc(), { weekday: "short" });
      b.lastChild.textContent = D.parse(k).getDate();
      b.setAttribute(
        "aria-label",
        D.parse(k).toLocaleDateString(UP.i18n.loc(), { weekday: "long", month: "long", day: "numeric" }) +
          (v ? ", " + (v === "clean" ? "clean" : "slipped") : ", not logged")
      );
      b.onclick = function () {
        app.selDay = k;
        render();
      };
      row.appendChild(b);
    });
    var t = c + " clean" + (sl ? ", " + sl + " slipped" : "") + (nl ? ", " + nl + " not logged" : "") + " this week.";
    if (u) t += " " + ui.plural(u, "urge") + " ridden out.";
    $("weekNote").textContent = t;
  }
  function renderCal(it) {
    var vm = viewMonth(),
      cal = $("cal");
    $("monthLabel").textContent = vm.toLocaleDateString(UP.i18n.loc(), { month: "long", year: "numeric" });
    cal.innerHTML = "";
    var first = vm.getDay(),
      days = new Date(vm.getFullYear(), vm.getMonth() + 1, 0).getDate(),
      i;
    for (i = 0; i < first; i++) cal.appendChild(mk("div"));
    for (i = 1; i <= days; i++) {
      var k = vm.getFullYear() + "-" + D.pad(vm.getMonth() + 1) + "-" + D.pad(i),
        v = it.log[k];
      var c = mk(
        "button",
        "d" +
          (v ? " " + v : "") +
          (k === app.today ? " now" : "") +
          (k === app.selDay ? " sel" : "") +
          (k === popKey ? " pop" : ""),
        String(i)
      );
      c.type = "button";
      c.disabled = k > app.today;
      c.setAttribute(
        "aria-label",
        D.parse(k).toLocaleDateString(UP.i18n.loc(), { month: "long", day: "numeric", year: "numeric" }) +
          (v ? ", " + (v === "clean" ? "clean" : "slipped") : "")
      );
      (function (kk) {
        c.onclick = function () {
          app.selDay = kk;
          render();
        };
      })(k);
      cal.appendChild(c);
    }
    popKey = null;
  }
  function renderPlan(it) {
    var r = it.recovery[D.addDays(app.today, -1)],
      box = $("planCard");
    box.innerHTML = "";
    if (!r || !r.p || it.log[app.today]) {
      box.hidden = true;
      return;
    }
    box.appendChild(mk("b", null, "Your plan for today"));
    box.appendChild(mk("p", null, r.p));
    if (r.d) {
      var sp = mk("span", "lbl", "You said you'd do differently: " + r.d);
      sp.style.display = "block";
      sp.style.marginTop = "8px";
      box.appendChild(sp);
    }
    box.hidden = false;
  }

  /* ---------- Reasons ---------- */
  var builtFor = null;
  function renderReasons(it) {
    var key = it.id + ":" + it.focus;
    if (builtFor !== key) {
      buildFocus(it);
      buildChips(it);
      builtFor = key;
    }
    document.querySelectorAll("#reasonChips button").forEach(function (b) {
      b.setAttribute("aria-pressed", it.picked.indexOf(b.dataset.id) >= 0);
    });
    document.querySelectorAll("#focusChips button").forEach(function (b) {
      b.setAttribute("aria-pressed", b.dataset.id === it.focus);
    });
    var list = $("pickedList");
    list.innerHTML = "";
    C.presetsFor(it.focus)
      .filter(function (p) {
        return it.picked.indexOf(p.id) >= 0;
      })
      .forEach(function (p) {
        list.appendChild(mkReason(p.name, p.msg));
      });
    if (document.activeElement !== $("reasons") && $("reasons").value !== it.reasons) $("reasons").value = it.reasons;
    var fo = C.focusObj(it.focus),
      n = $("focusNote");
    n.textContent = fo.note || "";
    n.hidden = !fo.note;
  }
  function mkReason(title, text, cls) {
    var d = mk("div", "rsn" + (cls ? " " + cls : ""));
    d.appendChild(mk("b", null, title));
    var sp = mk("span", null, text);
    if (cls === "own") sp.setAttribute("data-notr", "");
    d.appendChild(sp);
    return d;
  }
  app.mkReason = mkReason;
  function buildFocus(it) {
    var box = $("focusChips");
    box.innerHTML = "";
    C.FOCUS.forEach(function (f) {
      var b = mk("button", "chip", f.name);
      b.type = "button";
      b.dataset.id = f.id;
      b.onclick = function () {
        var c = app.cur();
        if (!c) return;
        c.focus = f.id;
        app.save();
        builtFor = null;
        render();
      };
      box.appendChild(b);
    });
  }
  function buildChips(it) {
    var box = $("reasonChips");
    box.innerHTML = "";
    C.presetsFor(it.focus).forEach(function (p) {
      var b = mk("button", "chip", p.name);
      b.type = "button";
      b.dataset.id = p.id;
      b.onclick = function () {
        var c = app.cur();
        if (!c) return;
        var i = c.picked.indexOf(p.id);
        if (i >= 0) c.picked.splice(i, 1);
        else {
          c.picked.push(p.id);
          ui.pop(b);
        }
        app.changed(c);
      };
      box.appendChild(b);
    });
  }
  /* save typing after a short pause instead of on every key */
  var reasonsT = null,
    reasonsItem = null;
  function flushReasons() {
    clearTimeout(reasonsT);
    reasonsT = null;
    if (reasonsItem) {
      var it = reasonsItem;
      reasonsItem = null;
      app.save();
      app.sync(it, true);
    }
  }
  $("reasons").addEventListener("input", function (e) {
    var it = app.cur();
    if (!it) return;
    it.reasons = e.target.value.slice(0, 5000);
    reasonsItem = it;
    clearTimeout(reasonsT);
    reasonsT = setTimeout(flushReasons, 700);
  });
  $("reasons").addEventListener("blur", flushReasons);
  window.addEventListener("pagehide", flushReasons);

  /* ---------- Check-in buttons ---------- */
  function logSel(val) {
    var it = app.cur();
    if (!it) return;
    var k = selDay(),
      past = k !== app.today;
    popKey = k;
    if (val === "slip") {
      app.undoable(it, past ? "Day updated." : "Slip logged. Your best streak is still saved.", function () {
        M.setLog(it, k, "slip", null, Date.now());
      });
      openSheet(it, k, !past);
    } else {
      M.setLog(it, k, "clean", null, Date.now());
      app.changed(it);
      var c = S.streak(it.log, app.today).cur;
      ui.pop($("btnClean"), "burst");
      ui.toastIfFree(
        past ? "Day updated." : c > 1 ? "Day " + c + ". Keep going." : "Day 1 is done. That's how every streak starts."
      );
    }
  }
  $("btnClean").onclick = function () {
    logSel("clean");
  };
  $("btnSlip").onclick = function () {
    logSel("slip");
  };
  $("btnClear").onclick = function () {
    var it = app.cur();
    if (!it) return;
    var k = selDay();
    popKey = k;
    app.undoable(it, "Day cleared.", function () {
      M.setLog(it, k, null, null, Date.now());
    });
  };
  $("btnDetails").onclick = function () {
    var it = app.cur();
    if (it) openSheet(it, selDay(), false);
  };
  $("btnToday").onclick = function () {
    app.selDay = app.today;
    app.viewMonth = new Date();
    app.viewMonth.setDate(1);
    render();
  };
  $("prev").onclick = function () {
    viewMonth().setMonth(viewMonth().getMonth() - 1);
    render();
  };
  $("next").onclick = function () {
    viewMonth().setMonth(viewMonth().getMonth() + 1);
    render();
  };
  $("btnUrge").onclick = function () {
    var it = app.cur();
    if (!it) return;
    var k = selDay(),
      tm = $("urgeTime").value;
    var n = M.addUrge(it, Date.now(), { day: k, time: tm });
    if (n < 0) {
      ui.toast("That time hasn't happened yet.");
      return;
    }
    $("urgeTime").value = "";
    app.changed(it);
    ui.pop($("btnUrge"), "burst");
    if (k === app.today) ui.toastIfFree("Logged. That's " + n + " today. You felt it and didn't act on it.");
    else ui.toastIfFree("Added to that day. You felt it and didn't act on it.");
  };
  $("btnUrgeUndo").onclick = function () {
    var it = app.cur();
    if (!it) return;
    M.undoUrge(it, Date.now(), selDay());
    app.changed(it, true);
  };

  /* ---------- Range ---------- */
  $("btnRangeToggle").onclick = function () {
    var b = $("rangeBox");
    b.hidden = !b.hidden;
    this.setAttribute("aria-expanded", String(!b.hidden));
    if (!b.hidden) {
      b.classList.remove("fade");
      void b.offsetWidth;
      b.classList.add("fade");
    }
  };
  function initRange() {
    $("rFrom").max = $("rTo").max = app.today;
    $("rTo").value = app.today;
    $("rFrom").value = D.addDays(app.today, -6);
  }
  initRange();
  function applyRange(val) {
    var it = app.cur();
    if (!it) return;
    var r = M.checkRange(it, $("rFrom").value, $("rTo").value, val, Date.now());
    var ERR = {
      missing: "Pick both a start and an end date.",
      order: "The start date has to come before the end date.",
      future: "You can't log days in the future.",
      long: "That range is too long. Try 3 years or less."
    };
    if (r.error) {
      ui.toast(ERR[r.error]);
      return;
    }
    function go() {
      app.undoable(
        it,
        (val === null ? "Cleared " : "Marked ") +
          ui.plural(r.keys.length, "day") +
          (val === null ? "" : " as " + (val === "clean" ? "clean" : "slipped")) +
          ".",
        function () {
          M.applyRange(it, r.keys, val, Date.now());
        }
      );
    }
    if (r.changes > 0)
      ui.ask(
        "This will change " + ui.plural(r.changes, "day") + " you already logged. Continue?",
        "Change them",
        false,
        go
      );
    else go();
  }
  $("rClean").onclick = function () {
    applyRange("clean");
  };
  $("rSlip").onclick = function () {
    applyRange("slip");
  };
  $("rClear").onclick = function () {
    applyRange(null);
  };

  /* ---------- Slip sheet: survey (with time) and recovery plan ---------- */
  var ctx = null,
    sheetFrom = null;
  function buildSv(boxId, list, field) {
    list.forEach(function (x) {
      var b = mk("button", "chip", x[1]);
      b.type = "button";
      b.dataset.id = x[0];
      b.dataset.f = field;
      b.onclick = function () {
        if (!ctx) return;
        M.toggleSlipTag(ctx.it, ctx.k, field, x[0]);
        app.save();
        renderSurvey();
      };
      $(boxId).appendChild(b);
    });
  }
  buildSv("svTrig", C.TRIG, "t");
  buildSv("svCtx", C.CTX, "c");
  buildSv("svWhen", C.WHEN, "w");
  function renderSurvey() {
    if (!ctx) return;
    var it = ctx.it,
      k = ctx.k,
      r = it.slips[k] || { t: [], c: [], w: "" };
    $("svTitle").textContent = (app.items().length > 1 ? it.name + ": " : "") + "What was going on?";
    document.querySelectorAll("#survey .chip").forEach(function (b) {
      var f = b.dataset.f;
      b.setAttribute("aria-pressed", f === "w" ? r.w === b.dataset.id : r[f].indexOf(b.dataset.id) >= 0);
    });
    var t = $("svTime");
    if (document.activeElement !== t) t.value = it.slipAt[k] || "";
    t.max = k === app.today ? D.hhmm(Date.now()) : "";
    var last = M.lastSlip(it) === k;
    $("svTimeNote").textContent = !it.slipAt[k]
      ? "Not sure? Leave it empty."
      : last
        ? "The timer restarts from this time."
        : "";
  }
  $("svTime").addEventListener("change", function (e) {
    if (!ctx) return;
    if (!M.setSlipTime(ctx.it, ctx.k, e.target.value, Date.now())) {
      ui.toast(
        e.target.value
          ? "That time hasn't happened yet."
          : "A slip today needs a time, so the timer knows where to restart."
      );
      e.target.value = ctx.it.slipAt[ctx.k] || "";
      return;
    }
    app.changed(ctx.it, true);
    renderSurvey();
  });
  function openSheet(it, k, recoverAfter) {
    ctx = { it: it, k: k, recover: recoverAfter && k === app.today };
    $("survey").hidden = false;
    $("recover").hidden = true;
    renderSurvey();
    showSheet(true);
  }
  function openRecover() {
    var it = ctx.it,
      r = it.recovery[ctx.k] || { d: "", p: "" },
      b = S.streak(it.log, app.today).best;
    $("recDo").value = r.d;
    $("recPlan").value = r.p;
    $("recMsg").textContent =
      "One slip doesn't erase your progress. " +
      (b
        ? "Your best streak of " + ui.plural(b, "day") + " is still saved, and checking in honestly is what counts."
        : "Checking in honestly is what counts.");
    $("survey").hidden = true;
    $("recover").hidden = false;
    var p = $("sheetPanel");
    p.classList.remove("swap");
    void p.offsetWidth;
    p.classList.add("swap");
  }
  $("svDone").onclick = function () {
    if (!ctx) return;
    if (ctx.recover) {
      openRecover();
      return;
    }
    var tagged = !!ctx.it.slips[ctx.k];
    closeSheet();
    ui.toast(tagged ? "Saved. Patterns show up in Stats." : "No problem. You can add details any time.");
  };
  $("recSkip").onclick = function () {
    closeSheet();
  };
  $("recSave").onclick = function () {
    if (!ctx) return;
    var p = $("recPlan").value.trim();
    M.setRecovery(ctx.it, ctx.k, $("recDo").value, p);
    app.save();
    closeSheet();
    app.render();
    ui.toast(p ? "Saved. I'll show your plan tomorrow." : "Saved.");
  };
  function showSheet(open) {
    var was = $("sheet").classList.contains("open");
    if (open === was) return;
    $("sheet").classList.toggle("open", open);
    if (open) {
      sheetFrom = document.activeElement;
      setTimeout(function () {
        $("sheetPanel").focus({ preventScroll: true });
      }, 30);
    } else {
      try {
        if (sheetFrom && sheetFrom.focus && document.contains(sheetFrom)) sheetFrom.focus({ preventScroll: true });
      } catch (e) {}
      sheetFrom = null;
    }
  }
  function closeSheet() {
    ctx = null;
    showSheet(false);
    setTimeout(function () {
      if (!ctx) {
        $("survey").hidden = true;
        $("recover").hidden = true;
      }
    }, 260);
    app.render();
  }
  $("sheet").addEventListener("click", function (e) {
    if (e.target === $("sheet")) closeSheet();
  });
  $("sheet").addEventListener("keydown", function (e) {
    if (e.key === "Escape") {
      e.preventDefault();
      closeSheet();
      return;
    }
    if (e.key !== "Tab") return;
    var f = [].slice.call($("sheetPanel").querySelectorAll("button,textarea,input")).filter(function (x) {
      return x.offsetParent !== null;
    });
    if (!f.length) return;
    var first = f[0],
      last = f[f.length - 1],
      cur = document.activeElement;
    if (e.shiftKey && (cur === first || cur === $("sheetPanel"))) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && cur === last) {
      e.preventDefault();
      first.focus();
    }
  });

  var dows = $("dows");
  [0, 1, 2, 3, 4, 5, 6].forEach(function (i) {
    dows.appendChild(
      mk("div", "dow", new Date(2023, 0, 1 + i).toLocaleDateString(UP.i18n.loc(), { weekday: "narrow" }))
    );
  });
  document.querySelectorAll("[data-legend]").forEach(function (el) {
    el.innerHTML = ui.legend(el.dataset.legend);
  });

  app.renderers.push(render);
  UP.tracker = {
    render: render,
    openSheet: openSheet,
    closeSheet: closeSheet,
    sheetOpen: function () {
      return $("sheet").classList.contains("open");
    },
    initRange: initRange,
    flushReasons: flushReasons
  };
})();
