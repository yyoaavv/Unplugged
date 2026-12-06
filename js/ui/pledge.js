/* The morning pledge: press and hold for 5 seconds to commit to today. */
(function () {
  "use strict";
  var UP = window.UP,
    M = UP.model,
    app = UP.app,
    ui = UP.ui,
    $ = ui.$;
  var HOLD = 5000,
    LETGO = 900,
    CIRC = 2 * Math.PI * 54;
  var p = 0,
    holding = false,
    raf = 0,
    last = 0,
    secs = 0;
  var btn = $("pledgeBtn"),
    ring = $("pledgeRing"),
    card = $("pledgeCard");
  ring.style.strokeDasharray = CIRC;
  ring.style.strokeDashoffset = CIRC;

  function done() {
    return !!app.data.pledges[app.today];
  }
  function text() {
    var items = app.items(),
      generic = { "My habit": 1, "": 1 };
    if (items.length === 1 && !generic[items[0].name])
      return "Just for today, I choose to stay free of " + items[0].name.toLowerCase().replace(/^i /, "I ") + ".";
    return "Just for today, I choose to stay clean.";
  }
  function render() {
    if ($("view-today").hidden && card.dataset.day === app.today) return;
    var d = done(),
      run = M.pledgeRun(app.data.pledges, Date.now());
    card.dataset.day = app.today;
    card.classList.toggle("done", d);
    $("pledgeText").textContent = text();
    if (!holding) {
      $("pledgeHint").textContent = d
        ? "Pledged for today" + (run > 1 ? ". " + run + " days in a row." : ". See you tomorrow.")
        : "Press and hold for 5 seconds to make your pledge." +
          (run ? " You've pledged " + ui.plural(run, "day") + " in a row." : "");
      $("pledgeLbl").textContent = d ? "Done" : "Hold";
      $("pledgeNum").textContent = "";
      if (d) draw(1);
      else if (!raf) draw(0);
    }
    btn.setAttribute("aria-label", d ? "Pledged for today" : "Hold for 5 seconds to pledge for today");
  }
  function draw(v) {
    ring.style.strokeDashoffset = CIRC * (1 - v);
    btn.style.setProperty("--p", v.toFixed(3));
  }
  function loop(t) {
    var dt = Math.min(64, t - last);
    last = t;
    p += holding ? dt / HOLD : -dt / LETGO;
    p = Math.max(0, Math.min(1, p));
    draw(p);
    var s = Math.floor(p * 5);
    if (holding && s > secs) {
      secs = s;
      if (s < 5) {
        UP.native.tick(false);
        ui.pop($("pledgeNum"), "tickpop");
      }
    }
    if (holding) $("pledgeNum").textContent = p < 1 ? String(5 - Math.floor(p * 5)) : "";
    if (p >= 1 && holding) {
      complete();
      return;
    }
    if (!holding && p <= 0) {
      raf = 0;
      card.classList.remove("holding");
      $("pledgeNum").textContent = "";
      render();
      return;
    }
    raf = requestAnimationFrame(loop);
  }
  function start(e) {
    if (e) e.preventDefault();
    if (done()) {
      ui.toast("You've already pledged today. Keep going.");
      return;
    }
    if (holding) return;
    holding = true;
    secs = Math.floor(p * 5);
    card.classList.add("holding");
    $("pledgeLbl").textContent = "Keep holding";
    $("pledgeHint").textContent = "Breathe. Picture getting through today.";
    UP.native.tick(false);
    if (!raf) {
      last = performance.now();
      raf = requestAnimationFrame(loop);
    }
  }
  function release() {
    if (!holding) return;
    holding = false;
    if (p < 1) {
      $("pledgeLbl").textContent = "Hold";
      $("pledgeHint").textContent =
        p > 0.04 ? "Keep holding for the full 5 seconds." : "Press and hold for 5 seconds to make your pledge.";
    }
  }
  function complete() {
    holding = false;
    raf = 0;
    p = 0;
    app.data.pledges[app.today] = Date.now();
    app.save();
    card.classList.remove("holding");
    ui.pop(card, "pledged");
    UP.native.tick(true);
    var run = M.pledgeRun(app.data.pledges, Date.now());
    ui.toast(run > 1 ? "Pledge made. That's " + run + " days in a row." : "Pledge made. One day at a time.");
    render();
  }

  btn.addEventListener("pointerdown", function (e) {
    if (e.button !== undefined && e.button !== 0) return;
    try {
      btn.setPointerCapture(e.pointerId);
    } catch (x) {}
    start(e);
  });
  ["pointerup", "pointercancel", "lostpointercapture"].forEach(function (ev) {
    btn.addEventListener(ev, release);
  });
  btn.addEventListener("contextmenu", function (e) {
    e.preventDefault();
  });
  btn.addEventListener("keydown", function (e) {
    if ((e.key === " " || e.key === "Enter") && !e.repeat) start(e);
    else if (e.key === " " || e.key === "Enter") e.preventDefault();
  });
  btn.addEventListener("keyup", function (e) {
    if (e.key === " " || e.key === "Enter") {
      e.preventDefault();
      release();
    }
  });
  btn.addEventListener("blur", release);
  btn.addEventListener("click", function (e) {
    e.preventDefault();
  });

  app.renderers.push(render);
  UP.pledge = { render: render };
})();
