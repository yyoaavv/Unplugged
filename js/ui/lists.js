/* Navigation, the Progress list, the Today list, the combined Stats tab,
   and the add / edit form for an addiction. */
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
  var ICON = {
    check: '<path d="M20 6L9 17l-5-5"></path>',
    slip: '<path d="M3 12a9 9 0 1 0 3-6.7L3 8"></path><path d="M3 3v5h5"></path>',
    shield: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"></path><path d="M9 12l2 2 4-4"></path>',
    grip: '<circle cx="9" cy="6" r="1.7"/><circle cx="15" cy="6" r="1.7"/><circle cx="9" cy="12" r="1.7"/><circle cx="15" cy="12" r="1.7"/><circle cx="9" cy="18" r="1.7"/><circle cx="15" cy="18" r="1.7"/>'
  };
  app.ICON = ICON;

  /* ---------- Navigation ---------- */
  var ALLV = [
    "view-progress",
    "detailBar",
    "view-tracker",
    "view-stats",
    "view-achievements",
    "view-today",
    "view-allstats",
    "view-settings",
    "view-help"
  ];
  function scrollTop() {
    var mn = document.querySelector("main");
    if (mn) mn.scrollTop = 0;
    window.scrollTo(0, 0);
  }
  app.scrollTop = scrollTop;
  app.showView = function (anim) {
    var on,
      cur = app.cur();
    if (app.tab === "progress") on = app.detail && cur ? ["detailBar", "view-" + app.sub] : ["view-progress"];
    else
      on = { today: ["view-today"], stats: ["view-allstats"], settings: ["view-settings"], help: ["view-help"] }[
        app.tab
      ] || ["view-progress"];
    if (!cur) app.detail = false;
    var wasHelp = app.helpActive;
    app.helpActive = app.tab === "help";
    if (wasHelp && !app.helpActive && UP.help) UP.help.leave();
    $("navPanic").setAttribute("aria-pressed", app.helpActive);
    ALLV.forEach(function (id) {
      $(id).hidden = on.indexOf(id) < 0;
    });
    document.querySelectorAll("[data-tab]").forEach(function (x) {
      x.setAttribute("aria-pressed", x.dataset.tab === app.tab);
    });
    document.querySelectorAll("#subtabs button").forEach(function (x) {
      x.setAttribute("aria-pressed", x.dataset.sub === app.sub);
    });
    app.render();
    var v = $(on[on.length - 1]);
    if (anim) {
      v.classList.remove("fade");
      void v.offsetWidth;
      v.classList.add("fade");
      app.animateIn(v);
    }
    if (on.indexOf("view-stats") >= 0) {
      var hw = $("heatwrap");
      hw.scrollLeft = hw.scrollWidth;
    }
  };
  app.goTab = function (t) {
    if (t === "progress" && app.tab === "progress" && app.detail) app.detail = false;
    app.tab = t;
    app.showView(true);
    scrollTop();
  };
  app.openDetail = function (id, sub) {
    app.select(id);
    app.detail = true;
    app.tab = "progress";
    app.sub = sub || "tracker";
    app.showView(true);
    scrollTop();
  };
  document.querySelectorAll("[data-tab]").forEach(function (b) {
    b.onclick = function () {
      app.goTab(b.dataset.tab);
    };
  });
  document.querySelectorAll("#subtabs button").forEach(function (b) {
    b.onclick = function () {
      app.sub = b.dataset.sub;
      app.showView(true);
      scrollTop();
    };
  });
  $("dBack").onclick = function () {
    app.detail = false;
    app.showView(true);
    scrollTop();
  };
  $("dEdit").onclick = function () {
    var it = app.cur();
    if (it) openForm(it);
  };
  $("pAdd").onclick = function () {
    openForm(null);
  };

  /* ---------- Live timers ---------- */
  function bigText(e) {
    var p = [];
    var T = UP.i18n.t;
    if (e.y) p.push(T(ui.plural(e.y, "year")));
    if (e.m) p.push(T(ui.plural(e.m, "month")));
    p.push(T(ui.plural(e.d, "day")));
    return p.join(" ");
  }
  app.tick = function () {
    var now = Date.now();
    document.querySelectorAll("[data-live]").forEach(function (el) {
      var it = app.byId(el.dataset.id);
      if (!it) return;
      var e = D.elapsed(it.since, now),
        t = el.dataset.live === "big" ? bigText(e) : D.pad(e.h) + ":" + D.pad(e.mi) + ":" + D.pad(e.s);
      if (el.textContent !== t) el.textContent = t;
    });
  };
  function live(cls, kind, it) {
    var e = mk("div", cls);
    e.dataset.live = kind;
    e.dataset.id = it.id;
    return e;
  }
  function statusOf(it) {
    var v = it.log[app.today];
    if (it.cut) {
      var n = M.countOn(it, app.today),
        l = M.limitOn(it, app.today);
      return n > l ? "Over the limit today" : n + " of " + l + " today";
    }
    return v === "clean" ? "Clean today" : v === "slip" ? "Slipped today" : "Not logged today";
  }
  app.statusOf = statusOf;

  /* ---------- Quick actions (Progress card, Today tab, notifications) ---------- */
  app.quick = function (it, what, from) {
    var k = app.today;
    if (what === "plus") {
      var before = M.countOn(it, k),
        lim = M.limitOn(it, k);
      M.setCount(it, k, before + 1, Date.now());
      app.changed(it);
      ui.toast(
        (app.items().length > 1 ? it.name + ": " : "") +
          (before + 1 > lim ? "That's over your limit for today." : before + 1 + " of " + lim + " today."),
        {
          action: "Undo",
          fn: function () {
            M.setCount(it, k, Math.max(0, M.countOn(it, k) - 1), Date.now());
            app.changed(it, true);
          }
        }
      );
      return;
    }
    if (what === "clean") {
      M.setLog(it, k, "clean", null, Date.now());
      app.changed(it);
      var c = S.streak(it.log, k).cur;
      ui.toastIfFree(
        (app.items().length > 1 ? it.name + ": " : "") +
          (c > 1 ? "Day " + c + ". Keep going." : "Day 1 is done. That's how every streak starts.")
      );
    } else if (what === "slip") {
      app.undoable(
        it,
        (app.items().length > 1 ? it.name + ": slip" : "Slip") + " logged. Your best streak is still saved.",
        function () {
          M.setLog(it, k, "slip", null, Date.now());
        }
      );
      if (UP.tracker && !from) UP.tracker.openSheet(it, k, true);
    } else {
      var n = M.addUrge(it, Date.now());
      app.changed(it);
      ui.toast("Logged. That's " + n + " today. You felt it and didn't act on it.", {
        action: "Undo",
        fn: function () {
          M.undoUrge(it, Date.now());
          app.changed(it, true);
        }
      });
    }
  };

  /* ---------- Progress ---------- */
  function renderProgress() {
    var box = $("progList"),
      items = app.items();
    box.innerHTML = "";
    $("dragHint").hidden = items.length < 2;
    if (!items.length) {
      var s0 = mk("section", "empty-card");
      s0.appendChild(mk("h2", null, "Start with one"));
      s0.appendChild(
        mk(
          "p",
          "lbl",
          "Add something you want to stop. You can add as many as you like and each one is tracked on its own."
        )
      );
      s0.appendChild(
        ui.iconBtn("Add an addiction", "clean", '<path d="M12 5v14M5 12h14"></path>', function () {
          openForm(null);
        })
      );
      box.appendChild(s0);
    }
    items.forEach(function (it, i) {
      var c = mk("div", "acard");
      c.tabIndex = 0;
      c.setAttribute("role", "button");
      c.setAttribute("aria-label", it.name + ", open");
      c.dataset.id = it.id;
      c.style.setProperty("--i", i);
      c.appendChild(ui.nameEl("div", "an", it.name));
      c.appendChild(live("tbig", "big", it));
      c.appendChild(live("tsmall", "small", it));
      var sv = ui.savedText(it, S.streak(it.log, app.today).total);
      if (sv) c.appendChild(mk("div", "saved", sv));
      var ar = mk("div", "ast-row"),
        v = it.log[app.today];
      ar.appendChild(mk("div", "lbl ast", statusOf(it)));
      if (it.cut) {
        var qp = mk("button", "clean qclean", "+");
        qp.type = "button";
        qp.title = "Count one more";
        qp.setAttribute("aria-label", "Count one more for " + it.name);
        qp.onclick = function (e) {
          e.stopPropagation();
          app.quick(it, "plus");
          ui.pop(qp);
        };
        ar.appendChild(qp);
      } else if (!v) {
        var qc = mk("button", "clean qclean");
        qc.type = "button";
        qc.title = "Mark clean today";
        qc.setAttribute("aria-label", "Mark " + it.name + " clean today");
        qc.innerHTML = ui.svg(ICON.check);
        qc.onclick = function (e) {
          e.stopPropagation();
          app.quick(it, "clean");
        };
        ar.appendChild(qc);
      } else ar.appendChild(mk("span", "pill" + (v === "clean" ? " ok" : " sl"), v === "clean" ? "✓" : "↺"));
      c.appendChild(ar);
      if (items.length > 1) {
        var gr = mk("button", "grip");
        gr.type = "button";
        gr.setAttribute("aria-label", "Reorder " + it.name + ". Drag it, or use the arrow keys.");
        gr.innerHTML = ui.svg(ICON.grip);
        gr.onclick = function (e) {
          e.stopPropagation();
        };
        gr.onkeydown = function (e) {
          e.stopPropagation();
          var d =
            e.key === "ArrowUp" || e.key === "ArrowLeft" ? -1 : e.key === "ArrowDown" || e.key === "ArrowRight" ? 1 : 0;
          if (d) {
            e.preventDefault();
            moveItem(it.id, d);
            var nb = document.querySelector('.acard[data-id="' + it.id + '"] .grip');
            if (nb) nb.focus();
          }
        };
        gr.onpointerdown = function (e) {
          startDrag(e, c, gr);
        };
        c.appendChild(gr);
      }
      c.onclick = function () {
        app.openDetail(it.id);
      };
      c.onkeydown = function (e) {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          app.openDetail(it.id);
        }
      };
      box.appendChild(c);
    });
  }
  function setOrder(ids) {
    var act = app
      .items()
      .slice()
      .sort(function (a, b) {
        return ids.indexOf(a.id) - ids.indexOf(b.id);
      });
    app.data.items = act.concat(
      app.data.items.filter(function (it) {
        return it.archived;
      })
    );
    app.save();
    app.render();
  }
  function moveItem(id, d) {
    var ids = app.items().map(function (x) {
        return x.id;
      }),
      i = ids.indexOf(id),
      j = i + d;
    if (j < 0 || j >= ids.length) return;
    ids[i] = ids[j];
    ids[j] = id;
    setOrder(ids);
  }
  function startDrag(e, card, h) {
    if (app.items().length < 2 || (e.button !== undefined && e.button !== 0)) return;
    e.preventDefault();
    var box = $("progList");
    try {
      h.setPointerCapture(e.pointerId);
    } catch (x) {}
    card.classList.add("drag");
    function move(ev) {
      var els = document.elementsFromPoint(ev.clientX, ev.clientY),
        over = null;
      for (var k = 0; k < els.length; k++) {
        var c = els[k].closest && els[k].closest(".acard");
        if (c && c !== card && c.parentNode === box) {
          over = c;
          break;
        }
      }
      if (!over) return;
      /* move the neighbour, not the dragged card, so the pointer capture survives */
      if (card.compareDocumentPosition(over) & Node.DOCUMENT_POSITION_FOLLOWING) box.insertBefore(over, card);
      else box.insertBefore(over, card.nextSibling);
    }
    function up() {
      h.removeEventListener("pointermove", move);
      h.removeEventListener("pointerup", up);
      h.removeEventListener("pointercancel", up);
      try {
        h.releasePointerCapture(e.pointerId);
      } catch (x) {}
      card.classList.remove("drag");
      setOrder(
        Array.prototype.map.call(box.querySelectorAll(".acard"), function (c) {
          return c.dataset.id;
        })
      );
    }
    h.addEventListener("pointermove", move);
    h.addEventListener("pointerup", up);
    h.addEventListener("pointercancel", up);
  }

  /* ---------- Today ---------- */
  function renderToday() {
    var box = $("todayList"),
      items = app.items();
    box.innerHTML = "";
    var done = items.filter(function (it) {
      return it.log[app.today];
    }).length;
    $("todayDate").textContent = D.parse(app.today).toLocaleDateString(UP.i18n.loc(), {
      weekday: "long",
      month: "long",
      day: "numeric"
    });
    $("todaySub").textContent = items.length
      ? done + " of " + items.length + " checked in today." + (done === items.length ? " Nice work." : "")
      : "Add an addiction to start checking in.";
    items.forEach(function (it, i) {
      var s0 = mk("section", "trw"),
        h = mk("div", "trh"),
        v = it.log[app.today];
      s0.style.setProperty("--i", i);
      h.appendChild(ui.nameEl("h2", null, it.name));
      h.appendChild(mk("span", "pill" + (v === "clean" ? " ok" : v === "slip" ? " sl" : ""), statusOf(it)));
      s0.appendChild(h);
      var line = mk("div", "tline");
      line.appendChild(live("tsmall", "big", it));
      var r = mk("div", "tact"),
        u = M.urgesOn(it, app.today);
      function ib(label, cls, what, paths, badge) {
        var x = ui.iconBtn(badge || "", cls + " tib", paths, function () {
          app.quick(it, what);
          ui.pop(x);
        });
        x.title = label;
        x.setAttribute("aria-label", label + " (" + it.name + ")");
        return x;
      }
      if (it.cut) {
        /* cut down: one tap per time, with today's count against the limit */
        var cn = M.countOn(it, app.today),
          cl = M.limitOn(it, app.today),
          cb = ib("Count one more", "tib-count" + (cn > cl ? " slip on" : " clean"), "plus", ICON.plus || [], "");
        cb.textContent = cn + " / " + cl + "  +";
        cb.setAttribute("aria-label", cn + " of " + cl + " today. Count one more (" + it.name + ")");
        r.appendChild(cb);
      } else {
        r.appendChild(ib("I stayed clean", "clean" + (v === "clean" ? " on" : ""), "clean", ICON.check));
        r.appendChild(ib("I slipped", "slip" + (v === "slip" ? " on" : ""), "slip", ICON.slip));
      }
      r.appendChild(
        ib("Rode out an urge" + (u ? ", " + u + " today" : ""), "ghost", "urge", ICON.shield, u ? String(u) : "")
      );
      line.appendChild(r);
      s0.appendChild(line);
      box.appendChild(s0);
    });
  }

  /* ---------- Stats tab: everything together ---------- */
  function renderAllStats() {
    var box = $("asList"),
      t = $("asTiles"),
      items = app.items();
    box.innerHTML = "";
    t.innerHTML = "";
    $("asEmpty").hidden = items.length > 0;
    $("asMain").hidden = !items.length;
    if (!items.length) return;
    var tc = 0,
      ts = 0,
      tu = 0,
      best = 0,
      run = 0,
      money = 0,
      mins = 0;
    items.forEach(function (it) {
      var A = S.analyze(it, app.today),
        days = D.elapsed(it.since).days,
        rate = A.logged ? Math.round((A.clean / A.logged) * 100) : null,
        u = M.totalUrges(it);
      tc += A.clean;
      ts += A.slip;
      tu += u;
      if (A.best > best) best = A.best;
      if (days > run) run = days;
      var sv = S.saved(it, A.clean);
      money += sv.money;
      mins += sv.minutes;
      var c = mk("div", "asr");
      c.tabIndex = 0;
      c.setAttribute("role", "button");
      c.setAttribute("aria-label", it.name + ", open stats");
      c.appendChild(ui.nameEl("div", "an", it.name));
      c.appendChild(
        ui.tilesEl([
          [days, "days since last slip"],
          [A.best, "best streak"],
          [rate === null ? "-" : rate + "%", "clean rate"],
          [u, "urges ridden out"]
        ])
      );
      var st = ui.savedText(it, A.clean);
      if (st) c.appendChild(mk("div", "saved", st));
      var bar = mk("div", "bar"),
        fill = mk("i");
      fill.style.width = (rate || 0) + "%";
      bar.appendChild(fill);
      c.appendChild(bar);
      c.onclick = function () {
        app.openDetail(it.id, "stats");
      };
      c.onkeydown = function (e) {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          app.openDetail(it.id, "stats");
        }
      };
      box.appendChild(c);
    });
    var all = tc + ts,
      list = [
        [items.length, items.length === 1 ? "addiction" : "addictions"],
        [tc, "clean days"],
        [ts, "slipped days"],
        [all ? Math.round((tc / all) * 100) + "%" : "-", "clean rate"],
        [best, "best streak"],
        [run, "longest run now (days)"],
        [tu, "urges ridden out"]
      ];
    if (app.data.s.money.on && money > 0) list.push([ui.money(money), "money saved"]);
    if (app.data.s.money.on && mins > 0) list.push([ui.duration(mins), "time saved"]);
    var tl = ui.tilesEl(list);
    while (tl.firstChild) t.appendChild(tl.firstChild);
  }

  /* ---------- Add / edit form ---------- */
  function toLocalInput(ms) {
    var d = new Date(ms);
    return D.key(d) + "T" + D.pad(d.getHours()) + ":" + D.pad(d.getMinutes());
  }
  function numInput(v, step, max) {
    var n = mk("input");
    n.type = "number";
    n.min = "0";
    n.max = String(max);
    n.step = step;
    n.inputMode = "decimal";
    n.value = v > 0 ? String(v) : "";
    return n;
  }
  function openForm(it) {
    var edit = !!it,
      type = edit ? it.focus : "general",
      s = app.data.s;
    ui.openX(
      edit ? "Edit addiction" : "Add an addiction",
      edit ? "" : "Pick one or name your own. Each one is tracked on its own.",
      function (b) {
        var nm = mk("input");
        nm.type = "text";
        nm.maxLength = 40;
        nm.value = edit ? it.name : "";
        nm.id = "fName";
        if (!edit) {
          var chips = mk("div", "chips");
          C.FOCUS.forEach(function (f) {
            var c = mk("button", "chip", f.id === "general" ? "Something else" : f.name);
            c.type = "button";
            c.setAttribute("aria-pressed", f.id === type);
            c.onclick = function () {
              type = f.id;
              Array.prototype.forEach.call(chips.children, function (x) {
                x.setAttribute("aria-pressed", x === c);
              });
              nm.value = f.id === "general" ? "" : f.name;
              nm.focus();
            };
            chips.appendChild(c);
          });
          b.appendChild(chips);
        }
        var l1 = mk("label", "fld", "Name");
        l1.appendChild(nm);
        b.appendChild(l1);
        var dt = mk("input");
        dt.type = "datetime-local";
        dt.value = toLocalInput(edit ? it.start : Date.now());
        dt.max = toLocalInput(Date.now());
        var l2 = mk("label", "fld", "Sober since (date and time)");
        l2.appendChild(dt);
        b.appendChild(l2);
        b.appendChild(
          mk(
            "p",
            "lbl hint",
            "Starting in the past counts the days since then as clean. After that, days you don't log count as clean too. You can fix any day from the calendar."
          )
        );
        /* quit completely, or cut down to a daily limit that can taper */
        var cut = edit && it.cut ? { limit: it.cut.limit, every: it.cut.every, floor: it.cut.floor } : null;
        var modeSeg = mk("div", "seg"),
          modeSet = mk("span", "segset"),
          cutBox = mk("div", "cutform");
        [
          ["quit", "Quit completely"],
          ["cut", "Cut down"]
        ].forEach(function (m) {
          var mb = mk("button", "ghost", m[1]);
          mb.type = "button";
          mb.dataset.m = m[0];
          mb.onclick = function () {
            if (m[0] === "cut" && !cut) cut = { limit: 5, every: 7, floor: 0 };
            if (m[0] === "quit") cut = null;
            showMode();
          };
          modeSet.appendChild(mb);
        });
        modeSeg.appendChild(modeSet);
        var lFld = mk("label", "fld", "Daily limit"),
          lIn = numInput(cut ? cut.limit : 5, "1", 999);
        lIn.inputMode = "numeric";
        lFld.appendChild(lIn);
        var eFld = mk("label", "fld", "Lower it by 1"),
          eSel = mk("select");
        [
          [0, "Never, keep it the same"],
          [3, "Every 3 days"],
          [7, "Every week"],
          [14, "Every 2 weeks"],
          [30, "Every 30 days"]
        ].forEach(function (o) {
          var op = mk("option", null, o[1]);
          op.value = String(o[0]);
          eSel.appendChild(op);
        });
        eFld.appendChild(eSel);
        var fFld = mk("label", "fld", "Down to"),
          fIn = numInput(cut ? cut.floor : 0, "1", 999);
        fIn.inputMode = "numeric";
        if (!fIn.value) fIn.value = "0";
        fFld.appendChild(fIn);
        cutBox.appendChild(lFld);
        cutBox.appendChild(eFld);
        cutBox.appendChild(fFld);
        cutBox.appendChild(
          mk(
            "p",
            "lbl hint",
            "Count each one as it happens. A day within your limit counts as a good day; going over counts as a slip."
          )
        );
        function showMode() {
          Array.prototype.forEach.call(modeSet.children, function (x) {
            x.setAttribute("aria-pressed", String((x.dataset.m === "cut") === !!cut));
          });
          cutBox.hidden = !cut;
          if (cut) {
            if (!lIn.value) lIn.value = String(cut.limit);
            eSel.value = String(cut.every);
          }
        }
        b.appendChild(mk("p", "tg", "Your goal"));
        b.appendChild(modeSeg);
        b.appendChild(cutBox);
        showMode();
        function readCut() {
          if (!cut) return null;
          var lim = Math.floor(+lIn.value);
          if (!(lim >= 0 && lim <= 999)) return false;
          var fl = Math.max(0, Math.min(lim, Math.floor(+fIn.value) || 0));
          return { limit: lim, every: +eSel.value || 0, floor: fl };
        }
        var cd = null,
          cm = null;
        if (s.money.on) {
          var mb = mk("div", "moneybox");
          cd = numInput(edit ? it.cost.d : 0, "0.01", 1000000);
          cm = numInput(edit ? it.cost.m : 0, "1", 1440);
          var l3 = mk("label", "fld", "Money it cost you per day (" + s.money.cur + ")");
          l3.appendChild(cd);
          var l4 = mk("label", "fld", "Time it took per day (minutes)");
          l4.appendChild(cm);
          mb.appendChild(l3);
          mb.appendChild(l4);
          b.appendChild(mb);
          b.appendChild(
            mk("p", "lbl hint", "Leave either one empty to hide it. Every clean day adds to what you've saved.")
          );
        }
        var r = ui.xrow();
        r.appendChild(
          ui.btn(edit ? "Save" : "Add", "clean", function () {
            var name = nm.value.trim().slice(0, 40),
              ms = new Date(dt.value).getTime(),
              now = Date.now();
            if (!name) {
              ui.toast("Give it a name.");
              nm.focus();
              return;
            }
            if (!(ms > 0) || ms > now + 60000) {
              ui.toast("Pick a start that isn't in the future.");
              return;
            }
            ms = Math.min(ms, now);
            var cutCfg = readCut();
            if (cutCfg === false) {
              ui.toast("Set a daily limit between 0 and 999.");
              lIn.focus();
              return;
            }
            var cutChanged =
              JSON.stringify(cutCfg) !==
              JSON.stringify(edit && it.cut ? { limit: it.cut.limit, every: it.cut.every, floor: it.cut.floor } : null);
            var cost = cd
              ? {
                  d: Math.min(1e6, Math.max(0, Math.round((+cd.value || 0) * 100) / 100)),
                  m: Math.min(1440, Math.max(0, Math.floor(+cm.value || 0)))
                }
              : null;
            if (edit) {
              var msg = "Saved.",
                newStart = dt.value !== toLocalInput(it.start);
              var applyEdit = function () {
                it.name = name;
                if (cost) it.cost = cost;
                if (cutChanged) M.setCut(it, cutCfg, now);
                if (newStart) {
                  var res = M.setStart(it, ms, now);
                  if (res.slips)
                    msg =
                      "Saved. Cleared " +
                      ui.plural(res.cleared + res.slips, "logged day") +
                      " from before the new start.";
                  else if (res.cleared)
                    msg = "Saved. Cleared " + ui.plural(res.cleared, "clean day") + " from before the new start.";
                }
              };
              ui.closeX();
              /* moving the start can clear days, so offer Undo for it */
              if (newStart || cutChanged)
                app.undoable(
                  it,
                  function () {
                    return msg;
                  },
                  applyEdit
                );
              else {
                applyEdit();
                app.changed(it);
                ui.toast(msg);
              }
            } else {
              var n = M.freshItem(name, type, ms, now);
              if (cost) n.cost = cost;
              if (cutCfg) M.setCut(n, cutCfg, now);
              M.catchUp(n, now);
              M.recomputeSince(n, now);
              app.data.items.push(n);
              ui.closeX();
              app.prevU[n.id] = null;
              app.openDetail(n.id);
              app.changed(n, true);
              ui.toast("Added " + name + ".");
            }
          })
        );
        if (edit) {
          r.appendChild(
            ui.btn("Archive", "ghost", function () {
              ui.closeX();
              archive(it);
            })
          );
          r.appendChild(
            ui.btn("Delete", "ghost danger-text", function () {
              ui.ask("Delete " + it.name + " and everything tracked for it?", "Delete", true, function () {
                ui.closeX();
                removeItem(it);
              });
            })
          );
        }
        r.appendChild(ui.btn("Cancel", "ghost", ui.closeX));
        b.appendChild(r);
        setTimeout(function () {
          nm.focus();
        }, 30);
      }
    );
  }
  function leaveIfShowing(it) {
    if (app.detail && app.data.sel === it.id) {
      app.detail = false;
    }
    if (app.data.sel === it.id) {
      var nx = app.items().filter(function (x) {
        return x !== it;
      })[0];
      app.data.sel = nx ? nx.id : "";
    }
  }
  function archive(it) {
    leaveIfShowing(it);
    it.archived = true;
    app.save();
    app.showView(true);
    ui.toast("Archived " + it.name + ". It's in Settings if you want it back.", {
      action: "Undo",
      fn: function () {
        it.archived = false;
        app.save();
        app.render();
      }
    });
  }
  function removeItem(it) {
    var i = app.data.items.indexOf(it);
    if (i < 0) return;
    leaveIfShowing(it);
    app.data.items.splice(i, 1);
    delete app.prevU[it.id];
    app.save();
    app.showView(true);
    ui.toast("Deleted " + it.name + ".", {
      action: "Undo",
      fn: function () {
        app.data.items.splice(Math.min(i, app.data.items.length), 0, it);
        if (!app.data.sel) app.data.sel = it.id;
        app.save();
        app.render();
      }
    });
  }
  app.openForm = openForm;
  app.archive = archive;
  app.removeItem = removeItem;

  app.renderers.push(renderProgress, renderToday, renderAllStats);
})();
