/* Automatic weekly backup (Android app): saves a copy of your data in the
   phone's Documents/Unplugged folder and keeps the latest eight. */
(function () {
  "use strict";
  var UP = window.UP,
    D = UP.dates,
    app = UP.app,
    ui = UP.ui,
    $ = ui.$,
    N = UP.native;
  var WEEK = 7 * 864e5,
    KEEP = 8,
    running = false;
  function FS() {
    return N.plugin("Filesystem");
  }
  function can() {
    return N.NATIVE && !!FS();
  }

  function name(now) {
    var d = new Date(now);
    return "backup-" + D.key(d) + "-" + D.pad(d.getHours()) + D.pad(d.getMinutes()) + ".json";
  }
  function run(force) {
    var s = app.data.s,
      fs = FS(),
      now = Date.now();
    if (!can() || running || !app.items().length) return Promise.resolve(false);
    if (!force && (!s.autoBackup || now - s.lastAuto < WEEK)) return Promise.resolve(false);
    running = true;
    var text = JSON.stringify(UP.store.exportObj(app.data), null, 1),
      dir = "Unplugged";
    return Promise.resolve(fs.requestPermissions ? fs.requestPermissions().catch(function () {}) : null)
      .then(function () {
        return fs.writeFile({
          path: dir + "/" + name(now),
          data: text,
          directory: "DOCUMENTS",
          encoding: "utf8",
          recursive: true
        });
      })
      .then(function () {
        s.lastAuto = now;
        UP.store.save(app.data);
        return fs
          .readdir({ path: dir, directory: "DOCUMENTS" })
          .then(function (r) {
            var files = ((r && r.files) || [])
              .map(function (f) {
                return typeof f === "string" ? f : f.name;
              })
              .filter(function (n) {
                return /^backup-.*\.json$/.test(n);
              })
              .sort();
            return Promise.all(
              files.slice(0, Math.max(0, files.length - KEEP)).map(function (n) {
                return fs.deleteFile({ path: dir + "/" + n, directory: "DOCUMENTS" }).catch(function () {});
              })
            );
          })
          .catch(function () {});
      })
      .then(
        function () {
          running = false;
          app.render();
          return true;
        },
        function () {
          running = false;
          return false;
        }
      );
  }

  function render() {
    var s = app.data.s;
    $("autoBox").hidden = !can();
    if (!can()) return;
    document.querySelectorAll("#autoSeg button").forEach(function (b) {
      b.setAttribute("aria-pressed", (b.dataset.on === "1") === s.autoBackup);
    });
    $("autoNote").textContent = s.lastAuto
      ? "Last automatic backup: " +
        ui.fmtD(new Date(s.lastAuto), { month: "short", day: "numeric", year: "numeric" }) +
        "."
      : "No automatic backup yet. The first one is made the next time you open the app.";
  }
  document.querySelectorAll("#autoSeg button").forEach(function (b) {
    b.onclick = function () {
      app.data.s.autoBackup = b.dataset.on === "1";
      app.save();
      app.render();
      if (app.data.s.autoBackup)
        run(false).then(function (ok) {
          if (ok) ui.toast("Backup saved to Documents/Unplugged.");
        });
    };
  });
  app.renderers.push(render);
  UP.backup = { run: run };
})();
