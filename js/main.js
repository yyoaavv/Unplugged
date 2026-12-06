/* Start-up: load the data, wire the clocks, and show the first screen. */
(function () {
  "use strict";
  var UP = window.UP,
    D = UP.dates,
    M = UP.model,
    app = UP.app,
    N = UP.native;

  app.data = UP.store.load();
  app.today = D.key(new Date());
  app.selDay = app.today;
  app.viewMonth = new Date();
  app.viewMonth.setDate(1);
  UP.store.save(app.data); /* keep anything migrated on load */

  UP.theme.apply();
  UP.lock.boot();
  UP.help.init();
  app.items().forEach(function (it) {
    app.sync(it, false);
  });

  /* keep "today" right when the app stays open, or comes back, past midnight */
  app.rollDay = function () {
    var nk = D.key(new Date());
    if (nk === app.today) return false;
    var old = app.today;
    app.today = nk;
    var now = Date.now();
    app.data.items.forEach(function (it) {
      M.catchUp(it, now);
      M.recomputeSince(it, now);
    });
    if (app.selDay === old) app.selDay = nk;
    var od = D.parse(old);
    if (app.viewMonth.getFullYear() === od.getFullYear() && app.viewMonth.getMonth() === od.getMonth()) {
      app.viewMonth = new Date();
      app.viewMonth.setDate(1);
    }
    var rf = document.getElementById("rFrom"),
      rt = document.getElementById("rTo");
    rf.max = rt.max = nk;
    if (rt.value === old) rt.value = nk;
    app.save();
    app.items().forEach(function (it) {
      app.sync(it, true);
    });
    app.render();
    return true;
  };
  function wake() {
    app.rollDay();
    UP.notify.check();
    UP.widget.consume().then(function () {
      UP.widget.push();
    });
    UP.backup.run(false);
    if (N.NATIVE) UP.notify.schedule();
  }
  setInterval(function () {
    app.rollDay();
    app.tick();
  }, 1000);
  setInterval(UP.notify.check, 30000);
  document.addEventListener("visibilitychange", function () {
    if (document.hidden) {
      if (UP.tracker) UP.tracker.flushReasons();
      document.querySelectorAll(".note-in").forEach(function (t) {
        if (document.activeElement === t) t.blur();
      });
    } else wake();
  });
  N.onResume(wake);

  /* home screen shortcut on Android (unplugged://help) */
  N.onOpenUrl(function (url) {
    if (/help/.test(url)) setTimeout(UP.help.open, 80);
  });
  UP.notify.listen();
  if (N.NATIVE) UP.notify.schedule();
  UP.widget.consume().then(function () {
    UP.widget.push();
  });
  setTimeout(function () {
    UP.backup.run(false);
  }, 4000);

  /* offline support, and ask the browser not to clear our storage */
  if (
    "serviceWorker" in navigator &&
    !N.NATIVE &&
    (location.protocol === "https:" || location.hostname === "localhost" || location.hostname === "127.0.0.1")
  ) {
    window.addEventListener("load", function () {
      navigator.serviceWorker.register("sw.js").catch(function () {});
    });
  }
  try {
    if (!N.NATIVE && navigator.storage && navigator.storage.persist)
      navigator.storage.persisted().then(function (p) {
        if (!p) navigator.storage.persist();
      });
  } catch (e) {}

  UP.i18n.set(app.data.s.lang);
  app.showView();
  app.tick();
  UP.notify.check();
  UP.share.handleHash();
  window.addEventListener("hashchange", UP.share.handleHash);
  document.documentElement.classList.add("ready");
})();
