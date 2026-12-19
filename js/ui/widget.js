/* Android home-screen widget. The app shares a small summary through the
   Preferences plugin (Android SharedPreferences); the widget's Clean and Slipped
   buttons write to a pending list that the app applies the next time it opens. */
(function () {
  "use strict";
  var UP = window.UP,
    D = UP.dates,
    M = UP.model,
    app = UP.app,
    ui = UP.ui,
    N = UP.native;
  function P() {
    return N.plugin("Preferences");
  }
  var t = null;

  /* Names are only shared with the widget when the person chose to show them;
     otherwise the widget says "Unplugged" and uses neutral button labels. */
  function summary() {
    var show = !!app.data.s.showNames;
    var items = app.items().map(function (it) {
      var o = { id: it.id, name: show ? it.name : "", since: it.since, today: it.log[app.today] || "" };
      /* cut down: today's count and limit, shown instead of the buttons */
      if (it.cut) o.cut = [M.countOn(it, app.today), M.limitOn(it, app.today)];
      return o;
    });
    return JSON.stringify({ day: app.today, sel: app.data.sel, names: show ? 1 : 0, items: items });
  }
  /* save the summary, then ask Android to redraw the widget right away */
  function push() {
    var p = P();
    if (!N.NATIVE || !p) return Promise.resolve();
    clearTimeout(t);
    return Promise.resolve(p.set({ key: "up_widget", value: summary() }))
      .then(function () {
        var w = N.plugin("WidgetBridge");
        return w && w.refresh ? w.refresh() : null;
      })
      .catch(function () {});
  }
  function pushSoon() {
    if (!N.NATIVE) return;
    clearTimeout(t);
    t = setTimeout(push, 600);
  }

  /* apply anything logged from the widget */
  function consume() {
    var p = P();
    if (!N.NATIVE || !p) return Promise.resolve(0);
    return Promise.resolve(p.get({ key: "up_pending" }))
      .then(function (r) {
        var list = [];
        try {
          list = JSON.parse((r && r.value) || "[]");
        } catch (e) {}
        if (!Array.isArray(list) || !list.length) return 0;
        return Promise.resolve(p.remove({ key: "up_pending" })).then(function () {
          var n = 0,
            undo = [];
          list.forEach(function (e) {
            var it = app.byId(e && e.id);
            if (
              !it ||
              it.archived ||
              !D.isKey(e.day) ||
              e.day > app.today ||
              (e.s !== "clean" && e.s !== "slip") ||
              it.log[e.day]
            )
              return;
            var before = M.clone(it);
            M.setLog(it, e.day, e.s, e.s === "slip" && +e.at > 0 ? D.hhmm(+e.at) : null, Date.now());
            undo.push(before);
            n++;
          });
          if (n) {
            app.items().forEach(function (it) {
              app.sync(it, true);
            });
            app.save();
            app.render();
            ui.toast(n === 1 ? "Logged from your widget." : "Logged " + ui.plural(n, "day") + " from your widget.", {
              action: "Undo",
              fn: function () {
                undo.forEach(function (b) {
                  var i = app.data.items.findIndex(function (x) {
                    return x.id === b.id;
                  });
                  if (i >= 0) app.data.items[i] = b;
                });
                app.items().forEach(function (it) {
                  app.sync(it, true);
                });
                app.save();
                app.render();
              }
            });
          }
          return n;
        });
      })
      .catch(function () {
        return 0;
      });
  }
  app.onSave(pushSoon);
  /* leaving the app: don't wait for the delay, so the widget is current */
  document.addEventListener("visibilitychange", function () {
    if (document.hidden && N.NATIVE) push();
  });
  UP.widget = { push: push, consume: consume };
})();
