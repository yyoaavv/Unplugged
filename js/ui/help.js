/* "I need help now": breathing, a ride-it-out timer, ideas and your reasons. */
(function () {
  "use strict";
  var UP = window.UP,
    M = UP.model,
    C = UP.content,
    app = UP.app,
    ui = UP.ui,
    $ = ui.$,
    mk = ui.mk,
    N = UP.native;
  var helpItem = null,
    helpPrev = null,
    before = 0,
    after = 0,
    trig = "";

  /* ---------- Opening and closing ---------- */
  function open() {
    if (app.helpActive) return;
    var items = app.items();
    if (items.length < 2) {
      go(items[0] || null);
      return;
    }
    ui.openX("Which one is this urge about?", "Pick one and you'll see its reasons and tips.", function (b) {
      var cur = app.cur();
      items.forEach(function (it) {
        var r = ui.xrow();
        r.appendChild(
          ui.btn(it.name, it === cur ? "clean wide" : "ghost wide", function () {
            ui.closeX();
            go(it);
          })
        );
        b.appendChild(r);
      });
    });
  }
  function go(it) {
    helpItem = it;
    helpPrev = { tab: app.tab, detail: app.detail, sel: app.data.sel };
    if (it) {
      it.helped++;
      app.data.sel = it.id;
      app.save();
      app.sync(it, false);
    }
    fillReasons(it);
    fillTips(it);
    UP.plans.fillHelp(it);
    resetRate();
    $("helpNoItem").hidden = !!it;
    $("rateBox").hidden = !it;
    $("btnRode").hidden = !it;
    app.tab = "help";
    app.showView(true);
    app.scrollTop();
    breathe();
  }
  function close() {
    var p = helpPrev || { tab: "progress", detail: false, sel: app.data.sel };
    app.tab = p.tab === "help" ? "progress" : p.tab;
    app.detail = !!p.detail && app.data.sel === p.sel;
    helpPrev = null;
    app.showView(true);
    app.scrollTop();
    try {
      (getComputedStyle($("panic")).display === "none" ? $("navPanic") : $("panic")).focus({ preventScroll: true });
    } catch (e) {}
  }
  function leave() {
    breathStop();
    stopTimer();
    resetRate();
  }
  $("panic").onclick = open;
  $("navPanic").onclick = open;
  $("closePanic").onclick = close;
  $("closeX").onclick = close;
  document.addEventListener("keydown", function (e) {
    if (e.key !== "Escape" || !$("ask").hidden || !$("cele").hidden) return;
    if ($("xover").classList.contains("open")) ui.closeX();
    else if (UP.tracker && UP.tracker.sheetOpen()) UP.tracker.closeSheet();
    else if (app.helpActive) close();
  });

  /* ---------- Reasons and tips ---------- */
  function fillReasons(it) {
    var box = $("myReasons"),
      rm = $("remind"),
      opts = [];
    box.innerHTML = "";
    box.classList.remove("empty");
    rm.innerHTML = "";
    rm.hidden = true;
    if (it) {
      C.presetsFor(it.focus)
        .filter(function (p) {
          return it.picked.indexOf(p.id) >= 0;
        })
        .forEach(function (p) {
          box.appendChild(app.mkReason(p.name, p.msg));
          opts.push({ h: p.name, t: p.msg });
        });
      var txt = it.reasons.trim();
      if (txt) {
        box.appendChild(app.mkReason("In my own words", txt, "own"));
        opts.push({ h: "In my own words", t: txt.length > 220 ? txt.slice(0, 220) + "..." : txt });
      }
    }
    if (!opts.length) {
      box.classList.add("empty");
      box.textContent = it
        ? "You haven't picked or written any reasons yet. Add them on " +
          it.name +
          "'s Overview while you're feeling calm."
        : "Your reasons will show up here once you add an addiction and pick them.";
      return;
    }
    var o = opts[Math.floor(Math.random() * opts.length)];
    rm.appendChild(mk("b", null, "Remember: " + o.h));
    rm.appendChild(mk("p", null, o.t));
    rm.hidden = false;
  }
  function fillTips(it) {
    var ul = $("actsList");
    ul.innerHTML = "";
    C.focusObj(it ? it.focus : "general").tips.forEach(function (t, i) {
      var li = mk("li", null, t);
      li.style.setProperty("--i", i);
      ul.appendChild(li);
    });
  }

  /* ---------- Urge strength before / after, and what set it off ---------- */
  function chipsFor(boxId, list, pick) {
    list.forEach(function (x) {
      var b = mk("button", "chip", x[1]);
      b.type = "button";
      b.dataset.v = x[0];
      b.onclick = function () {
        pick(x[0]);
      };
      $(boxId).appendChild(b);
    });
  }
  function mark(boxId, v) {
    document.querySelectorAll("#" + boxId + " .chip").forEach(function (b) {
      b.setAttribute("aria-pressed", String(b.dataset.v) === String(v));
    });
  }
  var nums = [];
  for (var n = 1; n <= 10; n++) nums.push([n, String(n)]);
  chipsFor("rateBefore", nums, function (v) {
    before = before === v ? 0 : v;
    mark("rateBefore", before);
  });
  chipsFor("rateAfter", nums, function (v) {
    after = after === v ? 0 : v;
    mark("rateAfter", after);
  });
  chipsFor("urgeTrig", C.TRIG, function (v) {
    trig = trig === v ? "" : v;
    mark("urgeTrig", trig);
  });
  function resetRate() {
    before = 0;
    after = 0;
    trig = "";
    mark("rateBefore", 0);
    mark("rateAfter", 0);
    mark("urgeTrig", "");
    $("afterBox").hidden = true;
    $("rodeRow").hidden = false;
  }
  $("btnRode").onclick = function () {
    if (!helpItem) return;
    $("rodeRow").hidden = true;
    $("afterBox").hidden = false;
    $("afterBox").classList.remove("fade");
    void $("afterBox").offsetWidth;
    $("afterBox").classList.add("fade");
    var f = $("rateAfter").firstChild;
    if (f) f.focus();
  };
  function finish(save) {
    var it = helpItem,
      b = before,
      a = save ? after : 0,
      g = save ? trig : "";
    close();
    if (!it) return;
    var n = M.addUrge(it, Date.now(), { b: b, a: a, g: g });
    app.changed(it);
    ui.toastIfFree(
      (b && a ? "From " + b + " to " + a + ". " : "") + "Urge ridden out. That's " + n + " today. Well done."
    );
  }
  $("rateSave").onclick = function () {
    finish(true);
  };
  $("rateSkip").onclick = function () {
    finish(false);
  };

  /* ---------- Breathing, with optional vibration and soft tones ---------- */
  var breathTO = null,
    breathIV = null,
    curOsc = null,
    actx = null;
  function audio() {
    try {
      if (!actx) {
        var Ctx = window.AudioContext || window.webkitAudioContext;
        if (!Ctx) return null;
        actx = new Ctx();
      }
      if (actx.state === "suspended") actx.resume();
      return actx;
    } catch (e) {
      return null;
    }
  }
  function tone(f1, f2, dur, vol) {
    if (!app.data.s.breathSnd) return;
    var c = audio();
    if (!c) return;
    try {
      var o = c.createOscillator(),
        g = c.createGain(),
        t = c.currentTime,
        v = vol || 0.12;
      o.type = "sine";
      o.frequency.setValueAtTime(f1, t);
      o.frequency.linearRampToValueAtTime(f2, t + dur);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(v, t + Math.min(0.3, dur / 3));
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g);
      g.connect(c.destination);
      o.start(t);
      o.stop(t + dur + 0.05);
      curOsc = o;
    } catch (e) {}
  }
  function buzz(p) {
    N.buzz(p, app.data.s.breathVib);
  }
  function fx(label, secs) {
    if (label.indexOf("out") >= 0) {
      buzz([160]);
      tone(390, 260, secs);
    } else if (label === "Hold") {
      buzz([25, 90, 25]);
      tone(440, 440, 0.35, 0.05);
    } else {
      buzz([30, 40, 50, 40, 70]);
      tone(260, 390, secs);
    }
  }
  function doneCue() {
    buzz([200, 80, 200, 80, 300]);
    tone(523, 523, 1.2, 0.15);
  }
  function breathStop() {
    clearTimeout(breathTO);
    clearInterval(breathIV);
    try {
      if (curOsc) curOsc.stop();
    } catch (e) {}
    curOsc = null;
    N.stopBuzz();
  }
  function breathMode() {
    var id = app.data.s.breathMode;
    return (
      C.BREATHS.filter(function (x) {
        return x.id === id;
      })[0] || C.BREATHS[0]
    );
  }
  function breathe() {
    breathStop();
    var m = breathMode(),
      b = $("breath"),
      i = 0;
    $("breathDesc").textContent = m.desc;
    document.querySelectorAll("#breathModes button").forEach(function (x) {
      x.setAttribute("aria-pressed", x.dataset.id === m.id);
    });
    function phase() {
      var p = m.ph[i % m.ph.length],
        left = p[1];
      fx(p[0], p[1]);
      b.style.transitionDuration = p[1] + "s";
      b.style.transform = "scale(" + p[2] + ")";
      function paint() {
        b.innerHTML = "";
        b.appendChild(document.createTextNode(p[0]));
        b.appendChild(mk("small", null, String(left)));
      }
      paint();
      clearInterval(breathIV);
      breathIV = setInterval(function () {
        if (left > 1) {
          left--;
          paint();
        }
      }, 1000);
      i++;
      breathTO = setTimeout(phase, p[1] * 1000);
    }
    b.style.transform = "scale(.6)";
    phase();
  }
  C.BREATHS.forEach(function (m) {
    var bt = mk("button", "chip", m.name);
    bt.type = "button";
    bt.dataset.id = m.id;
    bt.onclick = function () {
      app.data.s.breathMode = m.id;
      app.save();
      breathe();
    };
    $("breathModes").appendChild(bt);
  });
  function refreshFx() {
    $("fxVib").setAttribute("aria-pressed", !!app.data.s.breathVib);
    $("fxSnd").setAttribute("aria-pressed", !!app.data.s.breathSnd);
  }
  if (!N.canVib()) $("fxVib").hidden = true;
  $("fxVib").onclick = function () {
    var s = app.data.s;
    s.breathVib = !s.breathVib;
    app.save();
    refreshFx();
    if (s.breathVib) buzz([60]);
    else N.stopBuzz();
  };
  $("fxSnd").onclick = function () {
    var s = app.data.s;
    s.breathSnd = !s.breathSnd;
    app.save();
    refreshFx();
    if (s.breathSnd) tone(330, 330, 0.5, 0.1);
  };

  /* ---------- Ride-it-out timer ---------- */
  var TLEN = [5, 10, 15, 20],
    tInt = null,
    left = 0,
    CIRC = 2 * Math.PI * 54,
    ring = $("timerRing");
  ring.style.strokeDasharray = CIRC;
  function tSecs() {
    return app.data.s.timerMin * 60;
  }
  function fmt(s) {
    return UP.dates.pad(Math.floor(s / 60)) + ":" + UP.dates.pad(s % 60);
  }
  /* the ring fills up as the minutes pass, and is full when you're done */
  function isDone() {
    return $("timer").dataset.done === "1";
  }
  function drawRing() {
    ring.style.strokeDashoffset = isDone() ? 0 : CIRC * Math.max(0, Math.min(1, left / tSecs()));
  }
  function stopTimer() {
    clearInterval(tInt);
    tInt = null;
    left = tSecs();
    $("timer").dataset.done = "";
    $("timer").textContent = fmt(left);
    $("rodeHint").hidden = true;
    drawRing();
    refreshTimerUI();
  }
  function refreshTimerUI() {
    var m = app.data.s.timerMin;
    if (!tInt && !isDone()) $("timer").textContent = fmt(left);
    $("tStart").textContent = tInt ? "Keep going" : "Start " + ui.plural(m, "minute");
    $("tStart").disabled = !!tInt;
    document.querySelectorAll("#timerLen .chip").forEach(function (b) {
      b.setAttribute("aria-pressed", +b.dataset.m === m);
    });
    if (document.activeElement !== $("tCustom")) $("tCustom").value = TLEN.indexOf(m) < 0 ? m : "";
  }
  function setTimerMin(m) {
    m = Math.floor(+m);
    if (!(m >= 1 && m <= 120)) {
      refreshTimerUI();
      return;
    }
    if (tInt) {
      ui.toast("Stop the timer first to change its length.");
      refreshTimerUI();
      return;
    }
    app.data.s.timerMin = m;
    app.save();
    stopTimer();
  }
  TLEN.forEach(function (m) {
    var b = mk("button", "chip", m + " min");
    b.type = "button";
    b.dataset.m = m;
    b.onclick = function () {
      setTimerMin(m);
    };
    $("timerLen").appendChild(b);
  });
  $("tCustom").onchange = function (e) {
    setTimerMin(e.target.value);
  };
  $("tStart").onclick = function () {
    if (tInt) return;
    if (left <= 0 || isDone()) left = tSecs();
    $("timer").dataset.done = "";
    $("timer").textContent = fmt(left);
    $("rodeHint").hidden = true;
    var len = app.data.s.timerMin;
    tInt = setInterval(function () {
      left--;
      $("timer").textContent = fmt(left);
      drawRing();
      if (left <= 0) {
        clearInterval(tInt);
        tInt = null;
        $("timer").dataset.done = "1";
        $("timer").textContent = "Done";
        drawRing();
        ui.pop($("timer"), "pop");
        $("rodeHint").hidden = !helpItem;
        try {
          doneCue();
        } catch (e) {}
        left = tSecs();
        if (helpItem && len >= 5) {
          helpItem.rode++;
          app.changed(helpItem);
        }
        refreshTimerUI();
      }
    }, 1000);
    refreshTimerUI();
    drawRing();
  };
  $("tStop").onclick = stopTimer;

  function init() {
    left = tSecs();
    refreshFx();
    stopTimer();
  }

  UP.help = { open: open, go: go, close: close, leave: leave, init: init };
})();
