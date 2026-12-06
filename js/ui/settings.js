/* Settings: money, celebrations, backups, archive and install, plus the
   reminders about backing up shown on the Progress tab. */
(function () {
  "use strict";
  var UP = window.UP,
    D = UP.dates,
    M = UP.model,
    C = UP.content,
    app = UP.app,
    ui = UP.ui,
    $ = ui.$,
    mk = ui.mk;
  var DAY = 86400000;

  function seg(id, on) {
    document.querySelectorAll("#" + id + " button").forEach(function (b) {
      b.setAttribute("aria-pressed", (b.dataset.on === "1") === !!on);
    });
  }

  /* Replace all data (import, transfer link, erase) */
  app.adopt = function (d) {
    var keep = app.data.lock,
      dev = { lastBackup: app.data.s.lastBackup, iosNag: app.data.s.iosNag, backupNag: app.data.s.backupNag };
    app.data = d;
    app.data.lock = keep;
    Object.keys(dev).forEach(function (k) {
      if (!app.data.s[k]) app.data.s[k] = dev[k];
    });
    app.prevU = {};
    app.detail = false;
    app.tab = "progress";
    app.selDay = app.today;
    app.viewMonth = new Date();
    app.viewMonth.setDate(1);
    app.items().forEach(function (it) {
      app.sync(it, false);
    });
    document.querySelectorAll(".moodcard").forEach(function (b) {
      b.dataset.day = "";
    });
    UP.store.save(app.data);
    UP.theme.apply();
    if (UP.help) UP.help.init();
    app.save();
    app.showView();
  };

  /* ---------- Money ---------- */
  C.CURRENCIES.forEach(function (c) {
    var o = mk("option", null, c);
    o.value = c;
    $("curSel").appendChild(o);
  });
  document.querySelectorAll("#moneySeg button").forEach(function (b) {
    b.onclick = function () {
      var on = b.dataset.on === "1",
        s = app.data.s;
      s.money.on = on;
      app.save();
      app.render();
      if (
        on &&
        !app.items().some(function (it) {
          return it.cost.d > 0 || it.cost.m > 0;
        }) &&
        app.items().length
      )
        ui.toast("Now set what each one cost you. Open it and tap the edit button.");
    };
  });
  $("curSel").onchange = function (e) {
    app.data.s.money.cur = e.target.value;
    app.save();
    app.render();
  };

  /* ---------- Celebrations ---------- */
  document.querySelectorAll("#celeSeg button").forEach(function (b) {
    b.onclick = function () {
      app.data.s.celebrate = b.dataset.on === "1";
      app.save();
      app.render();
    };
  });
  $("celePrev").onclick = function () {
    ui.celebrate(7, "One week", true);
  };

  /* ---------- Backups ---------- */
  /* Export asks for an optional passphrase first. With one, the file is
     encrypted and can only be opened with it. */
  function exportNow() {
    if (!UP.pack.canSeal()) return saveBackup("");
    ui.passForm({
      title: "Export backup",
      sub: "Your log, notes, reasons and settings, in one file.",
      note: ui.PASS_NOTE,
      ok: "Export",
      confirm: true,
      optional: true,
      onDone: function (pass) {
        ui.closeX();
        return saveBackup(pass);
      }
    });
  }
  function saveBackup(pass) {
    var o = UP.store.exportObj(app.data),
      name = "unplugged-backup-" + app.today + (pass ? "-protected" : "") + ".json";
    return (pass ? UP.pack.seal(o, pass) : Promise.resolve(o))
      .then(function (out) {
        return UP.native.saveFile(name, JSON.stringify(out, null, 1));
      })
      .then(
        function (ok) {
          if (ok === false) return;
          app.data.s.lastBackup = Date.now();
          app.data.s.backupNag = 0;
          app.save();
          app.render();
          ui.toast(
            UP.native.NATIVE
              ? "Backup ready. Save it somewhere safe, like Drive or Files."
              : "Backup saved to your downloads."
          );
        },
        function () {
          ui.toast("Couldn't save the backup. Try Move to a new phone > Copy link instead.");
        }
      );
  }
  $("export").onclick = exportNow;
  $("import").onclick = function () {
    $("file").click();
  };
  function importObj(p) {
    if (!p || typeof p !== "object" || !(Array.isArray(p.items) || p.log)) throw new Error("bad");
    var d = UP.store.fromStored(p),
      have = app.data.items.length;
    function go() {
      app.adopt(d);
      ui.toast("Backup imported.");
    }
    if (have)
      ui.ask(
        "Importing replaces everything on this device with the backup (" +
          ui.plural(d.items.length, "addiction") +
          "). Continue?",
        "Import",
        false,
        go
      );
    else go();
  }
  $("file").onchange = function (e) {
    var f = e.target.files[0];
    if (!f) return;
    var r = new FileReader();
    r.onload = function () {
      try {
        var p = JSON.parse(r.result);
        if (UP.pack.isSealed(p)) {
          ui.passForm({
            title: "This backup is protected",
            sub: "Enter the passphrase it was made with.",
            ok: "Open",
            onDone: function (pass) {
              return UP.pack.unseal(p, pass).then(function (o) {
                ui.closeX();
                try {
                  importObj(o);
                } catch (x) {
                  ui.toast("That file couldn't be read.");
                }
              });
            }
          });
          return;
        }
        importObj(p);
      } catch (x) {
        ui.toast("That file couldn't be read.");
      }
    };
    r.readAsText(f);
    e.target.value = "";
  };
  $("reset").onclick = function () {
    ui.ask("Erase all your data? This can't be undone.", "Erase everything", true, function () {
      var d = UP.store.empty();
      d.s.lastBackup = 0;
      app.adopt(d);
      app.data.s.lastBackup = 0;
      app.save();
      ui.toast("Everything was erased.");
    });
  };
  function ago(ms) {
    var days = Math.floor((Date.now() - ms) / DAY);
    return days <= 0 ? "today" : days === 1 ? "yesterday" : days + " days ago";
  }

  /* ---------- Banners on the Progress tab ---------- */
  var isIOS =
    /iphone|ipad|ipod/i.test(navigator.userAgent) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  var standalone =
    (window.matchMedia && matchMedia("(display-mode: standalone)").matches) || navigator.standalone === true;
  function banner(title, text, actions) {
    var b = mk("div", "banner");
    b.appendChild(mk("b", null, title));
    b.appendChild(mk("p", null, text));
    var r = mk("div", "banner-act");
    actions.forEach(function (a) {
      r.appendChild(ui.btn(a[0], a[1], a[2]));
    });
    b.appendChild(r);
    return b;
  }
  function renderBanners() {
    var box = $("banners"),
      s = app.data.s,
      now = Date.now(),
      items = app.items();
    box.innerHTML = "";
    if (!items.length) return;
    if (isIOS && !standalone && !UP.native.NATIVE && now - s.iosNag > 14 * DAY) {
      box.appendChild(
        banner(
          "Keep your data safe on iPhone",
          "Safari can erase data for websites you haven't opened in a week. Add Unplugged to your Home Screen to keep it: tap Share, then Add to Home Screen.",
          [
            [
              "Got it",
              "ghost sm",
              function () {
                s.iosNag = Date.now();
                app.save();
                renderBanners();
              }
            ]
          ]
        )
      );
    }
    var logged = app.data.items.reduce(function (n, it) {
      return n + Object.keys(it.log).length;
    }, 0);
    var oldest = Math.min.apply(
      null,
      items.map(function (it) {
        return it.start;
      })
    );
    var due = s.lastBackup ? now - s.lastBackup > 30 * DAY : now - oldest > 14 * DAY;
    if (logged >= 7 && due && now - s.backupNag > 7 * DAY) {
      box.appendChild(
        banner(
          s.lastBackup ? "Time for a backup" : "Back up your progress",
          (s.lastBackup ? "Your last backup was " + ago(s.lastBackup) + ". " : "You haven't made a backup yet. ") +
            "Your log only lives on this device, so a backup keeps it safe if something happens to it.",
          [
            ["Back up now", "clean sm", exportNow],
            [
              "Later",
              "ghost sm",
              function () {
                s.backupNag = Date.now();
                app.save();
                renderBanners();
              }
            ]
          ]
        )
      );
    }
  }

  /* ---------- Archive ---------- */
  function renderArchive() {
    var arch = app.data.items.filter(function (it) {
        return it.archived;
      }),
      box = $("archList");
    $("archBox").hidden = !arch.length;
    box.innerHTML = "";
    arch.forEach(function (it) {
      var r = mk("div", "mrw"),
        g = mk("span", "mb");
      r.appendChild(ui.nameEl("span", "mn", it.name));
      g.appendChild(
        ui.btn("Restore", "ghost sm", function () {
          it.archived = false;
          app.save();
          app.render();
          ui.toast("Restored " + it.name + ".");
        })
      );
      g.appendChild(
        ui.btn("Delete", "ghost sm danger-text", function () {
          ui.ask("Delete " + it.name + " and everything tracked for it?", "Delete", true, function () {
            app.removeItem(it);
          });
        })
      );
      r.appendChild(g);
      box.appendChild(r);
    });
  }

  /* ---------- Language ---------- */
  (function () {
    var sel = $("langSel");
    function option(v, text) {
      var o = mk("option", null, text);
      o.value = v;
      sel.appendChild(o);
    }
    option("auto", "Automatic");
    UP.i18n.LANGS.forEach(function (l) {
      option(l[0], l[1]);
    });
    sel.onchange = function () {
      app.data.s.lang = sel.value;
      app.save();
      UP.i18n.set(sel.value);
    };
    app.renderers.push(function () {
      if (document.activeElement !== sel && sel.value !== app.data.s.lang) sel.value = app.data.s.lang;
    });
  })();

  /* ---------- Install ---------- */
  var deferred = null;
  $("installBox").hidden = standalone || UP.native.NATIVE;
  $("installHint").textContent = isIOS
    ? "On iPhone or iPad: open this page in Safari, tap the Share button, then Add to Home Screen."
    : "Or use your browser menu and choose Install app or Add to Home screen.";
  window.addEventListener("beforeinstallprompt", function (e) {
    e.preventDefault();
    deferred = e;
    $("install").hidden = false;
    $("installHint").hidden = true;
  });
  $("install").onclick = function () {
    if (!deferred) return;
    deferred.prompt();
    deferred.userChoice.then(function () {
      deferred = null;
      $("install").hidden = true;
      $("installHint").hidden = false;
    });
  };
  window.addEventListener("appinstalled", function () {
    $("installBox").hidden = true;
    ui.toast("Installed. Find Unplugged on your home screen.");
  });

  function render() {
    var s = app.data.s;
    seg("moneySeg", s.money.on);
    $("curBox").hidden = !s.money.on;
    $("curSel").value = s.money.cur;
    seg("celeSeg", s.celebrate !== false);
    $("backupLine").textContent = s.lastBackup
      ? "Last backup: " + ago(s.lastBackup) + "."
      : "You haven't made a backup on this device yet.";
    renderArchive();
    renderBanners();
  }
  app.renderers.push(render);
  UP.settings = { exportNow: exportNow, isIOS: isIOS, standalone: standalone };
})();
