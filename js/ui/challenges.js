/* Challenges on the Progress tab: what you've joined, with progress, and what
   you can join. Also the optional daily download of new challenges from the
   website (Settings > New challenges). */
(function () {
  "use strict";
  var UP = window.UP,
    CH = UP.challenges,
    app = UP.app,
    ui = UP.ui,
    $ = ui.$,
    mk = ui.mk;

  /* The list lives next to the app on its website. The Android app isn't served
     from there, so it uses the full address. */
  var FEED_URL = UP.native.NATIVE ? "https://yyoaavv.github.io/Unplugged/challenges.json" : "challenges.json";
  var DAY = 864e5;

  function ch() {
    return app.data.ch;
  }
  /* a website challenge can carry its own translations */
  function text(def, f) {
    var lang = UP.i18n.lang ? UP.i18n.lang() : "en";
    return def.tr && def.tr[lang] ? def.tr[lang][f] : def[f];
  }
  function textEl(tag, cls, def, f) {
    var el = mk(tag, cls, text(def, f));
    /* text from the website is shown as written, not run through the translator */
    if (def.feed) el.setAttribute("data-notr", "");
    return el;
  }
  function itemName(id) {
    var it = app.byId(id);
    return it ? it.name : "";
  }

  var showAll = false;
  function render() {
    var sec = $("chSec");
    if (!sec) return;
    var items = app.items();
    sec.hidden = !items.length;
    if (!items.length) return;
    var fresh = CH.settle(ch(), app.data, app.today);
    if (fresh.length) {
      app.save();
      ui.toast("Challenge complete: " + text(fresh[0], "title") + ". Well done.");
    }
    var act = $("chActive"),
      av = $("chAvail");
    act.innerHTML = "";
    av.innerHTML = "";
    ch()
      .joined.filter(function (j) {
        return !j.done;
      })
      .forEach(function (j) {
        var def = CH.find(ch(), j.id);
        if (!def) return;
        var p = CH.progress(j, def, app.data, app.today),
          c = mk("div", "chcard on");
        c.appendChild(textEl("b", null, def, "title"));
        var sub = j.item && def.kind === "clean" ? itemName(j.item) : "";
        if (sub) c.appendChild(ui.nameEl("span", "chfor", sub));
        var bar = mk("div", "bar"),
          fill = mk("i");
        fill.style.width = Math.round((p.n / p.target) * 100) + "%";
        bar.appendChild(fill);
        c.appendChild(bar);
        var line = p.n + " of " + p.target;
        if (p.ended) line += ". Time's up. Try it again any time.";
        else if (p.left !== null) line += ", " + ui.plural(p.left, "day") + " left.";
        else line += ".";
        c.appendChild(mk("p", "lbl", line));
        var r = mk("div", "chrow");
        if (p.ended)
          r.appendChild(
            ui.btn("Try again", "ghost", function () {
              CH.leave(ch(), j.id);
              CH.join(ch(), def, j.item, app.today);
              app.save();
              app.render();
            })
          );
        r.appendChild(
          ui.btn(p.ended ? "Remove" : "Give up", "ghost", function () {
            ui.ask("Leave " + text(def, "title") + "? Your log stays as it is.", "Leave", false, function () {
              CH.leave(ch(), j.id);
              app.save();
              app.render();
            });
          })
        );
        c.appendChild(r);
        act.appendChild(c);
      });
    var avail = CH.available(ch(), app.today),
      /* new ones from the website first; the rest folded away until asked for */
      shown = showAll ? avail : avail.slice(0, 2);
    avail.sort(function (a, b) {
      return (b.feed ? 1 : 0) - (a.feed ? 1 : 0);
    });
    shown = showAll ? avail : avail.slice(0, 2);
    $("chAvailT").hidden = !avail.length;
    shown.forEach(function (def) {
      var c = mk("div", "chcard");
      c.appendChild(textEl("b", null, def, "title"));
      if (def.feed) c.appendChild(mk("span", "chnew", "New"));
      c.appendChild(textEl("p", "lbl", def, "desc"));
      c.appendChild(
        ui.btn("Join", "clean", function () {
          joinFlow(def);
        })
      );
      av.appendChild(c);
    });
    if (avail.length > shown.length)
      av.appendChild(
        ui.btn("Show all " + avail.length + " challenges", "ghost chmore", function () {
          showAll = true;
          render();
        })
      );
    var done = ch().joined.filter(function (j) {
      return j.done;
    });
    $("chDone").hidden = !done.length;
    if (done.length)
      $("chDone").textContent =
        "Completed: " +
        done
          .map(function (j) {
            var def = CH.find(ch(), j.id);
            return def ? text(def, "title") : "";
          })
          .filter(Boolean)
          .join(", ") +
        ".";
    renderSettings();
  }

  /* a "days in a row" challenge is for one addiction: ask which, if there are several */
  function joinFlow(def) {
    var items = app.items();
    function go(itemId) {
      CH.join(ch(), def, itemId, app.today);
      app.save();
      app.render();
      ui.toast("Joined " + text(def, "title") + ". It starts today.");
    }
    if (def.kind !== "clean") return go("");
    if (items.length === 1) return go(items[0].id);
    ui.openX(text(def, "title"), "Which addiction is this challenge for?", function (b) {
      var r = mk("div", "chpick");
      items.forEach(function (it) {
        var x = ui.btn(it.name, "ghost", function () {
          ui.closeX();
          go(it.id);
        });
        ui.markName(x, it.name);
        r.appendChild(x);
      });
      b.appendChild(r);
      var c = ui.xrow();
      c.appendChild(ui.btn("Cancel", "ghost", ui.closeX));
      b.appendChild(c);
    });
  }

  /* ---------- The optional download ---------- */
  var busy = false;
  function fetchFeed(force) {
    var s = app.data.s;
    if (!s.chFeed || busy || typeof fetch !== "function") return Promise.resolve(false);
    if (!force && Date.now() - ch().feed.at < DAY * 0.9) return Promise.resolve(false);
    busy = true;
    return fetch(FEED_URL, { cache: "no-cache", credentials: "omit", referrerPolicy: "no-referrer" })
      .then(function (r) {
        if (!r.ok) throw new Error("http");
        return r.json();
      })
      .then(function (j) {
        ch().feed = { at: Date.now(), list: CH.readFeed(j) };
        app.save();
        app.render();
        return true;
      })
      .catch(function () {
        return false;
      })
      .then(function (ok) {
        busy = false;
        return ok;
      });
  }
  function renderSettings() {
    var s = app.data.s;
    document.querySelectorAll("#feedSeg button").forEach(function (b) {
      b.setAttribute("aria-pressed", String((b.dataset.on === "1") === !!s.chFeed));
    });
    var f = ch().feed;
    $("feedNote").textContent = !s.chFeed
      ? "Only the built-in challenges are shown."
      : f.at
        ? "Last checked " +
          new Date(f.at).toLocaleString(UP.i18n.loc(), {
            month: "short",
            day: "numeric",
            hour: "numeric",
            minute: "2-digit"
          }) +
          ". Website challenges available: " +
          f.list.length +
          "."
        : "Not checked yet.";
  }
  document.querySelectorAll("#feedSeg button").forEach(function (b) {
    b.onclick = function () {
      app.data.s.chFeed = b.dataset.on === "1";
      if (!app.data.s.chFeed) ch().feed = { at: 0, list: [] };
      app.save();
      app.render();
      if (app.data.s.chFeed) fetchFeed(true);
    };
  });
  document.addEventListener("visibilitychange", function () {
    if (!document.hidden) fetchFeed(false);
  });
  setTimeout(function () {
    fetchFeed(false);
  }, 4000);

  app.renderers.push(render);
  UP.challengesUI = { render: render, fetchFeed: fetchFeed };
})();
