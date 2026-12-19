/* Shared app state and small UI helpers used by every screen. */
(function () {
  "use strict";
  var UP = window.UP,
    D = UP.dates,
    M = UP.model,
    S = UP.stats,
    C = UP.content;

  var app = (UP.app = {
    data: null,
    today: D.key(new Date()),
    tab: "progress",
    detail: false,
    sub: "tracker",
    selDay: null,
    viewMonth: null,
    renderers: [],
    prevU: {},
    reduced: !!(window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches)
  });
  if (window.matchMedia) {
    var rq = matchMedia("(prefers-reduced-motion: reduce)");
    if (rq.addEventListener)
      rq.addEventListener("change", function () {
        app.reduced = rq.matches;
      });
  }

  /* ---------- Data access ---------- */
  app.items = function () {
    return app.data.items.filter(function (it) {
      return !it.archived;
    });
  };
  app.byId = function (id) {
    return (
      app.data.items.filter(function (it) {
        return it.id === id;
      })[0] || null
    );
  };
  app.cur = function () {
    var it = app.byId(app.data.sel);
    return it && !it.archived ? it : app.items()[0] || null;
  };
  app.select = function (id) {
    if (app.data.sel === id) return;
    app.data.sel = id;
    app.selDay = app.today;
    app.viewMonth = new Date();
    app.viewMonth.setDate(1);
    app.save();
  };
  var saveHooks = [];
  app.onSave = function (fn) {
    saveHooks.push(fn);
  };
  /* If the browser refuses to save (storage full or blocked), say so once a
     minute at most: losing data quietly is the worst thing this app could do. */
  var saveWarnAt = 0;
  app.save = function () {
    if (!UP.store.save(app.data) && Date.now() - saveWarnAt > 60000) {
      saveWarnAt = Date.now();
      setTimeout(function () {
        toast("Your last change couldn't be saved on this device. Export a backup from Settings now.");
      }, 0);
    }
    saveHooks.forEach(function (f) {
      try {
        f();
      } catch (e) {}
    });
  };
  app.render = function () {
    app.renderers.forEach(function (f) {
      try {
        f();
      } catch (e) {
        if (window.console) console.error(e);
      }
    });
    if (app.tick) app.tick();
  };
  /* after changing an item: save, check awards (announcing new ones), redraw */
  app.changed = function (it, quiet) {
    app.save();
    if (it) app.sync(it, !quiet);
    app.render();
  };

  /* Snapshot an item, run a change, and offer Undo in the toast. */
  app.undoable = function (it, msg, fn) {
    var snap = M.clone(it);
    fn();
    app.changed(it);
    toast(typeof msg === "function" ? msg() : msg, {
      action: "Undo",
      fn: function () {
        Object.keys(it).forEach(function (k) {
          if (!(k in snap)) delete it[k];
        });
        Object.keys(snap).forEach(function (k) {
          it[k] = snap[k];
        });
        app.changed(it, true);
        toast("Undone.");
      }
    });
  };

  /* ---------- Awards: work out what's unlocked and announce anything new ---------- */
  app.sync = function (it, announce) {
    var A = S.analyze(it, app.today),
      r = S.unlocked(it, A, app.data.s, app.today),
      U = r.U;
    if (r.changed) UP.store.save(app.data);
    var prev = app.prevU[it.id],
      fresh = [];
    if (prev)
      S.ACH.forEach(function (a) {
        if (U[a.id] && !prev[a.id]) fresh.push(a);
      });
    app.prevU[it.id] = U;
    if (fresh.length && announce) {
      var pick = null,
        i;
      for (i = fresh.length - 1; i >= 0; i--)
        if (fresh[i].group === "s") {
          pick = fresh[i];
          break;
        }
      if (!pick) {
        pick = fresh[0];
        fresh.forEach(function (a) {
          if (U[a.id] >= U[pick.id]) pick = a;
        });
      }
      app.awardAt = Date.now();
      app.lastAward = {
        id: it.id,
        ids: fresh.map(function (a) {
          return a.id;
        }),
        at: Date.now()
      };
      toast(
        "Award unlocked: " +
          pick.title +
          (fresh.length > 1 ? " (+" + (fresh.length - 1) + " more)" : "") +
          (app.items().length > 1 ? " for " + it.name : "")
      );
      if (pick.group === "s") celebrate(pick.days, pick.title);
    }
    return { A: A, U: U };
  };

  /* ---------- DOM helpers ---------- */
  function $(id) {
    return document.getElementById(id);
  }
  function mk(tag, cls, txt) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (txt != null) e.textContent = txt;
    return e;
  }
  /* An addiction's name. Built-in names ("Smoking or vaping") are translated
     like the rest of the app; a name the person typed is left exactly as written. */
  function presetName(n) {
    return C.FOCUS.some(function (f) {
      return f.name === n || f.label === n;
    });
  }
  function markName(el, n) {
    if (presetName(n)) el.removeAttribute("data-notr");
    else el.setAttribute("data-notr", "");
    return el;
  }
  function nameEl(tag, cls, n) {
    return markName(mk(tag, cls, n), n);
  }
  function svg(paths, cls) {
    return '<svg viewBox="0 0 24 24" aria-hidden="true"' + (cls ? ' class="' + cls + '"' : "") + ">" + paths + "</svg>";
  }
  function btn(label, cls, fn) {
    var b = mk("button", cls || null, label);
    b.type = "button";
    b.onclick = fn;
    return b;
  }
  function iconBtn(label, cls, paths, fn) {
    var b = mk("button", (cls || "") + " ic");
    b.type = "button";
    b.innerHTML = svg(paths) + "<span></span>";
    b.lastChild.textContent = label;
    b.onclick = fn;
    return b;
  }
  function noteEl(t) {
    return mk("div", "note", t);
  }
  function xrow() {
    return mk("div", "xrow");
  }
  function fmtD(d, opts) {
    return (typeof d === "string" ? D.parse(d) : d).toLocaleDateString(
      UP.i18n.loc(),
      opts || { month: "short", day: "numeric", year: "numeric" }
    );
  }
  function plural(n, one, many) {
    return n + " " + (n === 1 ? one : many || one + "s");
  }

  /* a number that counts up when its screen opens */
  function setNum(el, v) {
    el.textContent = v;
    var m = /^(-?\d+(?:\.\d+)?)(%?)$/.exec(String(v));
    if (m) {
      el.dataset.count = m[1];
      el.dataset.suffix = m[2];
    } else {
      delete el.dataset.count;
    }
  }
  function tilesEl(list, cls) {
    var t = mk("div", "tiles" + (cls ? " " + cls : ""));
    list.forEach(function (x, i) {
      var d = mk("div", "tile"),
        b = mk("b"),
        s = mk("span", null, x[1]);
      setNum(b, x[0]);
      d.style.setProperty("--i", i);
      d.appendChild(b);
      d.appendChild(s);
      t.appendChild(d);
    });
    return t;
  }
  function legend(type) {
    var parts = [
      ["var(--clean)", "Clean", ""],
      ["var(--tint,var(--bg))", "Slipped", "slip"]
    ];
    if (type === "three") parts.push(["var(--line)", "Not logged", ""]);
    return parts
      .map(function (p) {
        return '<span><i class="lg ' + p[2] + '" style="background:' + p[0] + '"></i>' + p[1] + "</span>";
      })
      .join("");
  }

  /* count numbers up and fade cards in, staggered, when a screen opens */
  app.animateIn = function (root) {
    if (!root) return;
    var cards = root.querySelectorAll("section, .acard, .asr, .trw, .tile");
    Array.prototype.forEach.call(cards, function (c, i) {
      c.classList.remove("rise");
      void c.offsetWidth;
      c.style.setProperty("--d", Math.min(i, 10) * 35 + "ms");
      c.classList.add("rise");
    });
    if (app.reduced) return;
    var nums = root.querySelectorAll("[data-count]"),
      t0 = performance.now(),
      dur = 700;
    var list = Array.prototype.map
      .call(nums, function (el) {
        return {
          el: el,
          to: +el.dataset.count,
          suf: el.dataset.suffix || "",
          dec: (el.dataset.count.split(".")[1] || "").length
        };
      })
      .filter(function (x) {
        return x.to > 0 && x.el.offsetParent !== null;
      });
    if (!list.length) return;
    function frame(t) {
      var p = Math.min(1, (t - t0) / dur),
        e = 1 - Math.pow(1 - p, 3);
      list.forEach(function (x) {
        x.el.textContent = (x.to * e).toFixed(x.dec) + x.suf;
      });
      if (p < 1) requestAnimationFrame(frame);
      else
        list.forEach(function (x) {
          x.el.textContent = x.to.toFixed(x.dec) + x.suf;
        });
    }
    requestAnimationFrame(frame);
  };
  /* a little pop on an element that just changed */
  function pop(el, cls) {
    if (!el) return;
    cls = cls || "pop";
    el.classList.remove(cls);
    void el.offsetWidth;
    el.classList.add(cls);
    setTimeout(function () {
      el.classList.remove(cls);
    }, 700);
  }

  /* ---------- Toast (with an optional action button, like Undo) ---------- */
  var toastT = null,
    toastFn = null;
  function toast(t, o) {
    o = o || {};
    var el = $("toast"),
      act = $("toastAct");
    $("toastMsg").textContent = t;
    toastFn = o.fn || null;
    act.hidden = !o.action;
    act.textContent = o.action || "";
    el.classList.toggle("has-act", !!o.action);
    el.classList.remove("show");
    void el.offsetWidth;
    el.classList.add("show");
    clearTimeout(toastT);
    toastT = setTimeout(
      function () {
        el.classList.remove("show");
        toastFn = null;
      },
      o.ms || (o.action ? 7000 : 4500)
    );
  }
  $("toastAct").onclick = function () {
    var f = toastFn;
    toastFn = null;
    $("toast").classList.remove("show");
    if (f) f();
  };
  function toastShowing() {
    return $("toast").classList.contains("show");
  }
  /* a normal message, unless an award was just announced (that one wins) */
  function toastIfFree(t, o) {
    if (Date.now() - (app.awardAt || 0) > 1500) toast(t, o);
  }

  /* ---------- Yes/no dialog ---------- */
  var askYesFn = null,
    askBack = null;
  function ask(msg, yes, danger, fn) {
    askYesFn = fn;
    askBack = document.activeElement;
    $("askMsg").textContent = msg;
    $("askYes").textContent = yes || "OK";
    $("askYes").className = danger ? "danger" : "";
    $("ask").hidden = false;
    $("askNo").focus();
  }
  function askDone(ok) {
    var f = askYesFn;
    askYesFn = null;
    $("ask").hidden = true;
    try {
      if (askBack && askBack.focus) askBack.focus({ preventScroll: true });
    } catch (e) {}
    if (ok && f) f();
  }
  $("askYes").onclick = function () {
    askDone(true);
  };
  $("askNo").onclick = function () {
    askDone(false);
  };
  $("ask").addEventListener("click", function (e) {
    if (e.target === $("ask")) askDone(false);
  });
  document.addEventListener(
    "keydown",
    function (e) {
      if ($("ask").hidden) return;
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopImmediatePropagation();
        askDone(false);
      } else if (e.key === "Tab") {
        e.preventDefault();
        (document.activeElement === $("askNo") ? $("askYes") : $("askNo")).focus();
      }
    },
    true
  );

  /* ---------- Full-page overlay for forms, links and the journal ---------- */
  var xBack = null;
  function openX(title, sub, fill) {
    if (!$("xover").classList.contains("open")) xBack = document.activeElement;
    $("xTitle").textContent = title;
    $("xSub").textContent = sub || "";
    var b = $("xBody");
    b.innerHTML = "";
    fill(b);
    $("xover").classList.add("open");
    $("xover").scrollTop = 0;
    document.body.classList.add("noscroll");
    $("xClose").focus({ preventScroll: true });
  }
  function closeX() {
    if (!$("xover").classList.contains("open")) return;
    $("xover").classList.remove("open");
    document.body.classList.remove("noscroll");
    if (/^#(t|s|e)=/.test(location.hash)) {
      try {
        history.replaceState(null, "", location.pathname + location.search);
      } catch (e) {}
    }
    try {
      if (xBack && xBack.focus && document.contains(xBack)) xBack.focus({ preventScroll: true });
    } catch (e) {}
    xBack = null;
  }
  $("xover").addEventListener("click", function (e) {
    if (e.target === $("xover")) closeX();
  });
  $("xClose").onclick = closeX;

  /* A passphrase form in the sheet. o: { title, sub, note, ok, confirm (ask twice,
     for a new passphrase), optional (empty means no passphrase), onDone(pass) }.
     onDone may return a promise; if it rejects with Error("wrong") the form says
     the passphrase isn't right and stays open. */
  function passForm(o) {
    openX(o.title, o.sub || "", function (b) {
      function field(label, auto) {
        var i = mk("input", "pass-in");
        i.type = "password";
        i.autocomplete = auto;
        i.placeholder = label;
        i.setAttribute("aria-label", label);
        i.maxLength = 200;
        b.appendChild(i);
        return i;
      }
      var p1 = field("Passphrase", o.confirm ? "new-password" : "current-password"),
        p2 = o.confirm ? field("Repeat passphrase", "new-password") : null;
      if (o.note) b.appendChild(noteEl(o.note));
      var msg = mk("p", "lbl pass-msg");
      msg.setAttribute("role", "alert");
      b.appendChild(msg);
      var busy = false,
        okB;
      function run(pass) {
        busy = true;
        okB.disabled = true;
        Promise.resolve()
          .then(function () {
            return o.onDone(pass);
          })
          .then(
            function () {
              busy = false;
              okB.disabled = false;
            },
            function (e) {
              busy = false;
              okB.disabled = false;
              msg.textContent =
                e && e.message === "wrong" ? "That passphrase isn't right." : "Something went wrong. Try again.";
              try {
                p1.select();
              } catch (x) {}
            }
          );
      }
      function go() {
        if (busy) return;
        msg.textContent = "";
        var a = p1.value;
        if (o.confirm) {
          if (!a && !p2.value && o.optional) return run("");
          if (a.length < 8) return void (msg.textContent = "Use at least 8 characters.");
          if (a !== p2.value) return void (msg.textContent = "The two passphrases don't match.");
        } else if (!a) return;
        run(a);
      }
      [p1, p2].forEach(function (i) {
        if (i)
          i.onkeydown = function (e) {
            if (e.key === "Enter") go();
          };
      });
      var r = xrow();
      okB = btn(o.ok || "Continue", "clean", go);
      r.appendChild(okB);
      r.appendChild(btn("Cancel", "ghost", closeX));
      b.appendChild(r);
      setTimeout(function () {
        try {
          p1.focus();
        } catch (e) {}
      }, 60);
    });
  }
  var PASS_NOTE =
    "Optional. With a passphrase, nobody can read it without the passphrase. If you forget it, it can't be opened.";

  /* ---------- Celebrations ---------- */
  var confAnim = 0;
  function confetti() {
    var cv = $("confetti"),
      cx = cv.getContext("2d");
    cancelAnimationFrame(confAnim);
    if (app.reduced) {
      cx.clearRect(0, 0, cv.width, cv.height);
      return;
    }
    var W = (cv.width = window.innerWidth),
      H = (cv.height = window.innerHeight),
      cs = getComputedStyle(document.documentElement),
      cols = [
        cs.getPropertyValue("--accent"),
        cs.getPropertyValue("--slip"),
        cs.getPropertyValue("--on"),
        "#e8c24a",
        "#ffffff"
      ].map(function (c) {
        return c.trim() || "#888";
      }),
      P = [],
      i;
    for (i = 0; i < 140; i++)
      P.push({
        x: Math.random() * W,
        y: -Math.random() * H * 0.6 - 10,
        vx: Math.random() * 4 - 2,
        vy: Math.random() * 3 + 2,
        s: Math.random() * 7 + 5,
        r: Math.random() * 6,
        vr: Math.random() * 0.3 - 0.15,
        c: cols[i % cols.length]
      });
    var t0 = performance.now();
    function frame(t) {
      cx.clearRect(0, 0, W, H);
      var alive = false;
      P.forEach(function (q) {
        q.x += q.vx;
        q.y += q.vy;
        q.vy += 0.04;
        q.r += q.vr;
        if (q.y < H + 20) {
          alive = true;
          cx.save();
          cx.translate(q.x, q.y);
          cx.rotate(q.r);
          cx.fillStyle = q.c;
          cx.fillRect(-q.s / 2, -q.s / 4, q.s, q.s / 2);
          cx.restore();
        }
      });
      if (alive && t - t0 < 6000) confAnim = requestAnimationFrame(frame);
      else cx.clearRect(0, 0, W, H);
    }
    confAnim = requestAnimationFrame(frame);
  }
  function celebrate(days, title, force) {
    if (!force && app.data.s.celebrate === false) return;
    $("celeNum").textContent = days;
    $("celeUnit").textContent = days === 1 ? "day in a row" : "days in a row";
    $("celeTitle").textContent = title;
    $("celeMsg").textContent = C.CM[days] || "Keep going. You're doing it.";
    $("cele").hidden = false;
    if (UP.native) UP.native.buzz([100, 60, 100, 60, 200], app.data.s.breathVib);
    confetti();
    try {
      $("celeOk").focus({ preventScroll: true });
    } catch (e) {}
  }
  function closeCele() {
    cancelAnimationFrame(confAnim);
    $("cele").hidden = true;
  }
  $("celeOk").onclick = closeCele;
  $("cele").addEventListener("click", function (e) {
    if (e.target === $("cele")) closeCele();
  });
  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape" && !$("cele").hidden) closeCele();
  });

  /* ---------- Money and time ---------- */
  function money(v) {
    var cur = app.data.s.money.cur;
    try {
      return new Intl.NumberFormat(UP.i18n.loc(), {
        style: "currency",
        currency: cur,
        maximumFractionDigits: v >= 100 ? 0 : 2,
        minimumFractionDigits: 0
      }).format(v);
    } catch (e) {
      return cur + " " + Math.round(v);
    }
  }
  function duration(min) {
    if (min < 60) return plural(Math.round(min), "min", "min");
    if (min < 48 * 60) return plural(Math.round(min / 60), "hour");
    return plural(Math.round(min / 1440), "day");
  }
  /* "Saved $120 and 8 hours" for an item, or "" when the option is off */
  function savedText(it, cleanDays) {
    /* cutting down still uses some, so "saved" by clean days would overstate it */
    if (it.cut) return "";
    if (!app.data.s.money.on) return "";
    var sv = S.saved(it, cleanDays),
      p = [];
    if (!sv.has) return "";
    if (it.cost.d > 0) p.push(money(sv.money));
    if (it.cost.m > 0) p.push(duration(sv.minutes));
    return "Saved " + p.join(" and ");
  }

  UP.ui = {
    passForm: passForm,
    PASS_NOTE: PASS_NOTE,
    markName: markName,
    nameEl: nameEl,
    $: $,
    mk: mk,
    svg: svg,
    btn: btn,
    iconBtn: iconBtn,
    noteEl: noteEl,
    xrow: xrow,
    fmtD: fmtD,
    plural: plural,
    setNum: setNum,
    tilesEl: tilesEl,
    legend: legend,
    pop: pop,
    toast: toast,
    toastShowing: toastShowing,
    toastIfFree: toastIfFree,
    ask: ask,
    openX: openX,
    closeX: closeX,
    celebrate: celebrate,
    closeCele: closeCele,
    money: money,
    duration: duration,
    savedText: savedText
  };
})();
