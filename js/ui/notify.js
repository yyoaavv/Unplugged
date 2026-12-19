/* Daily check-in reminder. In the browser it shows while the app is open. The
   Android app schedules real notifications, one per addiction that isn't
   logged yet, each with "I stayed clean" and "I slipped" buttons. Logging
   cancels that day's notification. */
(function () {
  "use strict";
  var UP = window.UP,
    D = UP.dates,
    M = UP.model,
    app = UP.app,
    ui = UP.ui,
    $ = ui.$,
    N = UP.native;
  var T = function (x) {
      return UP.i18n.t(x);
    },
    NATIVE = N.NATIVE,
    DAYS_AHEAD = 14,
    MAX_ITEMS = 20,
    BASE_ID = 1000,
    RECAP_ID = 4000,
    RISK_ID = 5000,
    TAIL_ID = 3000,
    TAIL_DAYS = 45,
    MAX_PENDING = 400,
    S = UP.stats;
  function LN() {
    return N.plugin("LocalNotifications");
  }

  function remTime() {
    return app.data.s.remind.t;
  }
  function due() {
    var R = app.data.s.remind;
    if (!R.on) return false;
    var p = R.t.split(":"),
      d = new Date();
    return d.getHours() * 60 + d.getMinutes() >= +p[0] * 60 + +p[1];
  }
  function unlogged() {
    return app.items().filter(function (it) {
      return !it.log[app.today];
    });
  }
  /* names only when the person chose to show them (Settings > Privacy on your lock screen) */
  function names() {
    return !!app.data.s.showNames;
  }
  function waiting(n) {
    return T(n === 1 ? "You have 1 check-in waiting." : "You have " + n + " check-ins waiting.");
  }
  function bodyFor(list) {
    if (list.length <= 1) return T("Time for today's check-in. How did it go?");
    if (!names()) return waiting(list.length);
    return T(
      "Not logged yet: " +
        list
          .map(function (it) {
            return it.name;
          })
          .join(", ") +
        "."
    );
  }

  /* ---------- Browser ---------- */
  function webNotify(t, b) {
    try {
      if (!("Notification" in window) || Notification.permission !== "granted") return;
      var fb = function () {
        try {
          new Notification(t, { body: b, icon: "assets/images/icon-192.png" });
        } catch (e) {}
      };
      if (navigator.serviceWorker && navigator.serviceWorker.getRegistration) {
        navigator.serviceWorker
          .getRegistration()
          .then(function (r) {
            if (r && r.showNotification)
              r.showNotification(t, { body: b, icon: "assets/images/icon-192.png", tag: "unplugged-remind" });
            else fb();
          })
          .catch(fb);
      } else fb();
    } catch (e) {}
  }
  function check() {
    if (document.documentElement.classList.contains("locked")) return;
    var list = unlogged();
    if (due() && list.length && app.data.s.remLast !== app.today) {
      app.data.s.remLast = app.today;
      UP.store.save(app.data);
      if (!NATIVE) webNotify("Unplugged", bodyFor(list));
      ui.toast(list.length > 1 ? bodyFor(list) : "Time for today's check-in.");
      app.render();
    }
  }
  function askPerm() {
    var n = LN();
    if (NATIVE && n)
      return Promise.resolve(n.requestPermissions())
        .then(function (r) {
          return !!(r && r.display === "granted");
        })
        .catch(function () {
          return false;
        });
    if (!("Notification" in window)) return Promise.resolve(false);
    if (Notification.permission === "granted") return Promise.resolve(true);
    if (Notification.permission === "denied") return Promise.resolve(false);
    try {
      return Promise.resolve(Notification.requestPermission()).then(function (r) {
        return r === "granted";
      });
    } catch (e) {
      return Promise.resolve(false);
    }
  }

  /* ---------- Android ---------- */
  var typesReady = false,
    schedT = null;
  function registerTypes(n) {
    if (typesReady) return Promise.resolve();
    typesReady = true;
    /* Two channels: names hidden on a secure lock screen (private), or shown.
       Android fixes a channel's lock-screen setting once it's made, so each
       setting gets its own channel. */
    var ch = [
      { id: "up_private", name: T("Reminders"), importance: 4, visibility: 0 },
      { id: "up_public", name: T("Reminders (with names)"), importance: 4, visibility: 1 }
    ];
    return Promise.all(
      ch
        .map(function (c) {
          return n.createChannel ? Promise.resolve(n.createChannel(c)).catch(function () {}) : null;
        })
        .concat([
          Promise.resolve(
            n.registerActionTypes({
              types: [
                {
                  id: "checkin",
                  actions: [
                    { id: "clean", title: T("I stayed clean") },
                    { id: "slip", title: T("I slipped") }
                  ]
                },
                /* the private wording, for a lock screen */
                {
                  id: "checkinP",
                  actions: [
                    { id: "clean", title: T("Good day") },
                    { id: "slip", title: T("Hard day") }
                  ]
                }
              ]
            })
          ).catch(function () {})
        ])
    );
  }
  function channel() {
    return names() ? "up_public" : "up_private";
  }
  function schedule() {
    var n = LN();
    if (!NATIVE || !n) return Promise.resolve(false);
    return registerTypes(n)
      .then(function () {
        return n.getPending();
      })
      .then(function (p) {
        var ids = ((p && p.notifications) || [])
          .map(function (x) {
            return { id: x.id };
          })
          .filter(function (x) {
            return x.id === 1 || x.id === 999 || (x.id >= BASE_ID && x.id < RISK_ID + 1000);
          });
        if (
          !ids.some(function (x) {
            return x.id === 1;
          })
        )
          ids.push({ id: 1 }); /* the old repeating reminder */
        return n.cancel({ notifications: ids }).catch(function () {});
      })
      .then(function () {
        var items = app.items().slice(0, MAX_ITEMS),
          now = Date.now(),
          list = [],
          d,
          i;
        /* a gentle heads-up before the hour your urges usually hit */
        if (app.data.s.risk) {
          items.forEach(function (it, idx) {
            var w = S.riskWindow(it);
            if (!w) return;
            for (d = 0; d < DAYS_AHEAD; d++) {
              var day = D.addDays(app.today, d),
                at = D.atTime(day, D.pad(w.hour) + ":00") - 30 * 60000;
              if (at <= now + 30000 || (w.dow !== null && D.parse(day).getDay() !== w.dow)) continue;
              list.push({
                id: RISK_ID + d * MAX_ITEMS + idx,
                title: items.length > 1 && names() ? it.name : "Unplugged",
                body: names()
                  ? T("Urges often hit around this time. Your reasons and plans are one tap away.")
                  : T("A heads-up from Unplugged. Your plan is one tap away."),
                schedule: { at: new Date(at), allowWhileIdle: true },
                autoCancel: true,
                extra: { help: true, item: it.id },
                group: "nudge"
              });
            }
          });
        }
        /* the weekly recap, Sunday evening, while reminders are on */
        if (app.data.s.remind.on && app.data.s.recapOn && items.length) {
          for (d = 0, i = 0; d < DAYS_AHEAD && i < 2; d++) {
            var sd = D.addDays(app.today, d),
              sat = D.atTime(sd, "19:00");
            if (D.parse(sd).getDay() !== 0 || sat <= now + 30000) continue;
            list.push({
              id: RECAP_ID + i,
              title: "Unplugged",
              body: T("Your weekly recap is ready. Tap to see how your week went."),
              schedule: { at: new Date(sat), allowWhileIdle: true },
              autoCancel: true,
              extra: { recap: true },
              group: "recap"
            });
            i++;
          }
        }
        for (d = 0; d < (app.data.s.remind.on ? DAYS_AHEAD : 0); d++) {
          var day = D.addDays(app.today, d),
            at = D.atTime(day, remTime());
          if (at <= now + 30000) continue;
          var pend = items.filter(function (it) {
            return !it.log[day];
          });
          /* private, with several addictions: one reminder saying how many are
             waiting, which opens the Today tab */
          if (!names() && pend.length > 1) {
            list.push({
              id: BASE_ID + d * MAX_ITEMS,
              title: "Unplugged",
              body: waiting(pend.length),
              schedule: { at: new Date(at), allowWhileIdle: true },
              autoCancel: true,
              extra: { day: day },
              group: "checkin"
            });
            continue;
          }
          pend.forEach(function (it) {
            i = items.indexOf(it);
            list.push({
              id: BASE_ID + d * MAX_ITEMS + i,
              title: items.length > 1 && names() ? it.name : "Unplugged",
              body:
                items.length > 1
                  ? T("How did today go? Tap a button to check in.")
                  : T("Time for today's check-in. How did it go?"),
              schedule: { at: new Date(at), allowWhileIdle: true },
              autoCancel: true,
              /* cut-down addictions have no Clean / Slipped buttons: tap to count */
              actionTypeId: it.cut ? undefined : names() ? "checkin" : "checkinP",
              extra: { item: it.id, day: day },
              group: "checkin"
            });
          });
        }
        /* Past the first two weeks, one plain reminder a day, so someone who
           hasn't opened the app in a while still gets a nudge. */
        if (app.data.s.remind.on && items.length) {
          for (d = DAYS_AHEAD; d < TAIL_DAYS; d++) {
            var tday = D.addDays(app.today, d);
            list.push({
              id: TAIL_ID + d,
              title: "Unplugged",
              body: T("Time for today's check-in. How did it go?"),
              schedule: { at: new Date(D.atTime(tday, remTime())), allowWhileIdle: true },
              autoCancel: true,
              group: "checkin"
            });
          }
        }
        /* Android allows an app about 500 pending alarms: keep the soonest */
        list.sort(function (a, b) {
          return a.schedule.at - b.schedule.at;
        });
        list = list.slice(0, MAX_PENDING);
        var chId = channel();
        list.forEach(function (x) {
          x.channelId = chId;
        });
        return list.length
          ? n.schedule({ notifications: list }).then(function () {
              return true;
            })
          : false;
      })
      .catch(function () {
        return false;
      });
  }
  function scheduleSoon() {
    if (!NATIVE) return;
    clearTimeout(schedT);
    schedT = setTimeout(schedule, 800);
  }
  app.onSave(scheduleSoon);

  function onAction(e) {
    var nt = e && e.notification,
      x = (nt && nt.extra) || {};
    app.rollDay && app.rollDay();
    if (x.test) {
      ui.toast("That was a test. Nothing was logged.");
      return;
    }
    if (x.recap) {
      app.detail = false;
      app.goTab("stats");
      return;
    }
    if (x.help) {
      app.detail = false;
      setTimeout(function () {
        UP.help.open();
      }, 80);
      return;
    }
    var it = app.byId(x.item);
    if (!it || it.archived || e.actionId === "tap" || (e.actionId !== "clean" && e.actionId !== "slip")) {
      app.detail = false;
      app.goTab("today");
      return;
    }
    var day = D.isKey(x.day) && x.day <= app.today ? x.day : app.today;
    if (it.log[day]) {
      ui.toast(it.name + " is already logged for " + (day === app.today ? "today." : UI_DAY(day) + "."));
      app.goTab("today");
      return;
    }
    M.setLog(it, day, e.actionId, null, Date.now());
    app.changed(it);
    app.detail = false;
    app.goTab("today");
    ui.toast(
      it.name +
        (e.actionId === "clean"
          ? ": logged as clean. Keep going."
          : ": slip logged. Your best streak is still saved. You can add details from its calendar.")
    );
  }
  function UI_DAY(k) {
    return ui.fmtD(k, { weekday: "long", month: "short", day: "numeric" });
  }
  function listen() {
    if (NATIVE && LN()) {
      try {
        LN().addListener("localNotificationActionPerformed", onAction);
      } catch (e) {}
    }
  }

  /* ---------- Settings UI ---------- */
  function renderUI() {
    var R = app.data.s.remind;
    document.querySelectorAll("#remSeg button").forEach(function (b) {
      b.setAttribute("aria-pressed", (b.dataset.on === "1") === R.on);
    });
    if ($("remTime").value !== R.t) $("remTime").value = R.t;
    $("remNote").textContent = NATIVE
      ? "Reminders arrive even when the app is closed, one for each addiction you haven't logged, with buttons to check in right from the notification."
      : "In the browser, reminders only show while Unplugged is open. The Android app can remind you in the background.";
    checkExact();
    document.querySelectorAll("#namesSeg button").forEach(function (b) {
      b.setAttribute("aria-pressed", String((b.dataset.on === "1") === !!app.data.s.showNames));
    });
  }
  document.querySelectorAll("#namesSeg button").forEach(function (b) {
    b.onclick = function () {
      app.data.s.showNames = b.dataset.on === "1";
      app.save();
      app.render();
      schedule();
      if (UP.widget) UP.widget.push();
    };
  });
  /* Android 12+: without the exact alarm permission, reminders can arrive late.
     Android 14 turns it off for new installs, so offer to open the setting. */
  var exactState = "";
  function checkExact() {
    var n = LN(),
      R = app.data.s.remind;
    var need = NATIVE && n && n.checkExactNotificationSetting && (R.on || app.data.s.risk);
    if (!need) {
      $("exactBox").hidden = true;
      return;
    }
    if (exactState) {
      $("exactBox").hidden = exactState !== "denied";
      return;
    }
    exactState = "checking";
    Promise.resolve(n.checkExactNotificationSetting())
      .then(function (r) {
        exactState = (r && r.exact_alarm) || "granted";
      })
      .catch(function () {
        exactState = "granted";
      })
      .then(function () {
        $("exactBox").hidden = exactState !== "denied";
      });
  }
  $("exactGo").onclick = function () {
    var n = LN();
    if (!n || !n.changeExactNotificationSetting) return;
    Promise.resolve(n.changeExactNotificationSetting())
      .then(function (r) {
        exactState = (r && r.exact_alarm) || "";
        $("exactBox").hidden = exactState !== "denied";
        schedule();
      })
      .catch(function () {});
  };
  N.onResume(function () {
    exactState = "";
    if (NATIVE) checkExact();
  });
  document.querySelectorAll("#remSeg button").forEach(function (b) {
    b.onclick = function () {
      var R = app.data.s.remind;
      if (b.dataset.on !== "1") {
        R.on = false;
        app.data.s.remLast = "";
        app.save();
        schedule();
        app.render();
        return;
      }
      askPerm().then(function (ok) {
        R.on = true;
        app.save();
        schedule();
        app.render();
        ui.toast(
          ok ? "Daily reminder is on." : "Notifications are blocked, so you'll see the reminder inside the app only."
        );
      });
    };
  });
  $("remTime").onchange = function (e) {
    if (D.isTime(e.target.value)) {
      app.data.s.remind.t = e.target.value;
      app.data.s.remLast = "";
      app.save();
      schedule();
      app.render();
    }
  };
  $("remTest").onclick = function () {
    askPerm().then(function (ok) {
      var n = LN();
      if (NATIVE && n && ok) {
        registerTypes(n)
          .then(function () {
            return n.schedule({
              notifications: [
                {
                  id: 999,
                  title: "Unplugged",
                  body: T("This is how your daily reminder will look."),
                  schedule: { at: new Date(Date.now() + 2000) },
                  actionTypeId: "checkin",
                  extra: { test: true }
                }
              ]
            });
          })
          .then(
            function () {
              ui.toast("Test coming in 2 seconds.");
            },
            function () {
              ui.toast("Couldn't send a test.");
            }
          );
        return;
      }
      webNotify("Unplugged", T("This is how your daily reminder will look."));
      ui.toast(ok ? "Test sent." : "Notifications are blocked. Allow them in your browser or phone settings.");
    });
  };

  app.renderers.push(renderUI);
  UP.notify = { due: due, check: check, schedule: schedule, listen: listen, ask: askPerm };
})();
