/* Smart nudges (a heads-up when your urges usually hit) and the weekly recap. */
(function () {
  "use strict";
  var UP = window.UP,
    D = UP.dates,
    S = UP.stats,
    app = UP.app,
    ui = UP.ui,
    $ = ui.$,
    mk = ui.mk;

  /* ---------- Smart nudge banner ---------- */
  function riskNow() {
    if (!app.data.s.risk || document.documentElement.classList.contains("locked")) return [];
    var now = new Date();
    return app.items().filter(function (it) {
      return S.inRisk(S.riskWindow(it, now.getTime()), now);
    });
  }
  var riskKey = "";
  function renderRisk() {
    var bar = $("riskBar"),
      hit = riskNow(),
      key = hit
        .map(function (it) {
          return it.id;
        })
        .join(",");
    if (key === riskKey && bar.hidden === !hit.length) return;
    riskKey = key;
    bar.innerHTML = "";
    bar.hidden = !hit.length;
    if (!hit.length) return;
    bar.appendChild(mk("b", null, "This is often a hard time for you"));
    bar.appendChild(
      mk(
        "span",
        null,
        hit.length > 1
          ? "Your urges tend to hit around now. Tap for your reasons and plans."
          : "Urges for " + hit[0].name + " tend to hit around now. Tap for your reasons and plans."
      )
    );
  }
  $("riskBar").onclick = function () {
    UP.help.open();
  };
  setInterval(renderRisk, 30000);

  /* ---------- Weekly recap ---------- */
  function lines(w) {
    var out = [];
    if (!w.clean && !w.slip) return ["Log a few days and your recap will show up here."];
    if (w.slip === 0) out.push("No slips this week. That's a real week of choosing yourself.");
    else if (w.clean > w.prevClean && w.prevClean + w.prevSlip > 0)
      out.push("That's " + ui.plural(w.clean - w.prevClean, "more clean day") + " than the week before.");
    else out.push("One slip doesn't erase your progress. Look at the days you stayed clean.");
    if (w.urges) out.push("You rode out " + ui.plural(w.urges, "urge") + ".");
    if (w.moodN >= 2) out.push("Your mood averaged " + w.mood + " out of 5.");
    return out;
  }
  function tiles(w) {
    return ui.tilesEl([
      [w.clean, "clean days"],
      [w.slip, "slipped days"],
      [w.urges, "urges ridden out"],
      [w.bestStreak, "longest run now (days)"]
    ]);
  }

  function showCard(w) {
    var c = $("recapCard");
    c.innerHTML = "";
    c.hidden = false;
    c.appendChild(mk("h2", null, "Your week in review"));
    c.appendChild(tiles(w));
    lines(w).forEach(function (l) {
      c.appendChild(mk("p", "lbl", l));
    });
    var row = mk("div", "foot");
    row.appendChild(
      ui.btn("See your stats", "ghost", function () {
        app.detail = false;
        app.goTab("stats");
      })
    );
    row.appendChild(
      ui.btn("Close", "clean", function () {
        app.data.s.recapSeen = app.today;
        app.save();
        c.hidden = true;
      })
    );
    c.appendChild(row);
  }
  function due() {
    var s = app.data.s,
      items = app.items();
    if (!s.recapOn || !items.length) return false;
    var first = items.reduce(function (m, it) {
      var k = D.keyOf(it.start);
      return !m || k < m ? k : m;
    }, "");
    if (D.diffDays(first, app.today) < 6) return false;
    return !s.recapSeen || D.diffDays(s.recapSeen, app.today) >= 7;
  }
  var shown = "";
  function renderRecap() {
    var c = $("recapCard");
    if (!due()) {
      c.hidden = true;
      shown = "";
      return;
    }
    var w = S.weekly(app.data, app.today),
      key = app.today + JSON.stringify([w.clean, w.slip, w.urges, w.mood]);
    if (key === shown && !c.hidden) return;
    shown = key;
    showCard(w);
  }
  function renderStats() {
    var items = app.items(),
      box = $("recapBody");
    box.innerHTML = "";
    $("recapStats").hidden = !items.length;
    if (!items.length) return;
    var w = S.weekly(app.data, app.today);
    box.appendChild(tiles(w));
    lines(w).forEach(function (l) {
      box.appendChild(mk("p", "lbl", l));
    });
    if (w.items.length > 1)
      w.items.forEach(function (r) {
        var row = mk("p", "lbl rrow");
        row.appendChild(mk("b", null, r.name + " "));
        row.appendChild(mk("span", null, ui.plural(r.clean, "clean day") + " · " + ui.plural(r.slip, "slip")));
        box.appendChild(row);
      });
  }

  /* ---------- Settings ---------- */
  function renderSettings() {
    var s = app.data.s;
    document.querySelectorAll("#riskSeg button").forEach(function (b) {
      b.setAttribute("aria-pressed", (b.dataset.on === "1") === s.risk);
    });
    document.querySelectorAll("#recapSeg button").forEach(function (b) {
      b.setAttribute("aria-pressed", (b.dataset.on === "1") === s.recapOn);
    });
    var ready = app.items().filter(function (it) {
      return S.riskWindow(it);
    }).length;
    $("riskNote").textContent = ready
      ? "Ready for " + ui.plural(ready, "addiction") + "."
      : "Not enough data yet. Log a few urges with the help button and it will start to learn.";
  }
  document.querySelectorAll("#riskSeg button").forEach(function (b) {
    b.onclick = function () {
      app.data.s.risk = b.dataset.on === "1";
      app.save();
      app.render();
      if (app.data.s.risk && UP.notify && UP.notify.ask) UP.notify.ask();
    };
  });
  document.querySelectorAll("#recapSeg button").forEach(function (b) {
    b.onclick = function () {
      app.data.s.recapOn = b.dataset.on === "1";
      app.save();
      app.render();
    };
  });

  app.renderers.push(function () {
    renderRisk();
    renderRecap();
    renderStats();
    renderSettings();
  });
})();
