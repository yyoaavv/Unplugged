/* Move to a new phone, share a snapshot, QR codes, and opening those links. */
(function () {
  "use strict";
  var UP = window.UP,
    D = UP.dates,
    S = UP.stats,
    P = UP.pack,
    app = UP.app,
    ui = UP.ui,
    $ = ui.$,
    mk = ui.mk;

  function baseUrl() {
    return location.href.split("#")[0].split("?")[0];
  }
  function canLink() {
    if (/^https?:$/.test(location.protocol) && !UP.native.NATIVE) return true;
    if (UP.native.NATIVE) return true;
    ui.toast("Open Unplugged from its web address to make a link.");
    return false;
  }
  /* the Android app has no web address of its own, so links point at the web app */
  function linkBase() {
    return UP.native.NATIVE ? "https://yyoaavv.github.io/Unplugged/" : baseUrl();
  }
  function buildLink(kind, o) {
    return P.pack(o).then(function (p) {
      return linkBase() + "#" + kind + "=" + p;
    });
  }
  function copyText(t) {
    function fb() {
      window.prompt(UP.i18n.t("Copy this link:"), t);
    }
    if (navigator.clipboard && navigator.clipboard.writeText)
      navigator.clipboard.writeText(t).then(function () {
        ui.toast("Link copied.");
      }, fb);
    else fb();
  }
  function showQR(url, title, sub, warn) {
    var q = UP.QR.encode(Array.prototype.slice.call(new TextEncoder().encode(url)));
    ui.openX(title, sub, function (b) {
      if (!q) b.appendChild(ui.noteEl("This is too much data for a QR code. Use the link instead."));
      else {
        var c = mk("canvas", "qr");
        c.setAttribute("role", "img");
        c.setAttribute("aria-label", "QR code");
        var sc = Math.max(3, Math.floor(360 / (q.size + 8))),
          n = (q.size + 8) * sc,
          g,
          x,
          y;
        c.width = c.height = n;
        g = c.getContext("2d");
        g.fillStyle = "#fff";
        g.fillRect(0, 0, n, n);
        g.fillStyle = "#000";
        for (y = 0; y < q.size; y++)
          for (x = 0; x < q.size; x++) if (q.modules[y][x]) g.fillRect((x + 4) * sc, (y + 4) * sc, sc, sc);
        b.appendChild(c);
      }
      b.appendChild(ui.noteEl(warn));
      var r = ui.xrow();
      r.appendChild(
        ui.btn("Copy link", "ghost", function () {
          copyText(url);
        })
      );
      r.appendChild(ui.btn("Done", "clean", ui.closeX));
      b.appendChild(r);
    });
  }
  function linkFlow(kind, o, then) {
    if (!canLink()) return;
    buildLink(kind, o).then(then, function () {
      ui.toast("Couldn't make the link in this browser.");
    });
  }
  function backedUp() {
    app.data.s.lastBackup = Date.now();
    app.save();
    app.render();
  }
  /* Move to a new phone: ask for an optional passphrase, then make the link.
     With a passphrase the link is encrypted ("#e=") and opens only with it. */
  function transferFlow(then) {
    if (!canLink()) return;
    function make(pass) {
      return P.pack(P.transferObj(app.data))
        .then(function (packed) {
          return pass
            ? P.sealLink(packed, pass).then(function (x) {
                return "e=" + x;
              })
            : "t=" + packed;
        })
        .then(
          function (frag) {
            backedUp();
            then(linkBase() + "#" + frag, !!pass);
          },
          function () {
            ui.toast("Couldn't make the link in this browser.");
          }
        );
    }
    if (!P.canSeal()) return void make("");
    ui.passForm({
      title: "Move to a new phone",
      sub: "The link carries your whole log, notes and reasons.",
      note: ui.PASS_NOTE,
      ok: "Make the link",
      confirm: true,
      optional: true,
      onDone: function (pass) {
        ui.closeX();
        return make(pass);
      }
    });
  }
  $("mvQR").onclick = function () {
    transferFlow(function (url, locked) {
      showQR(
        url,
        "Move to a new phone",
        "On the new phone: scan this with the camera, open the link, then tap Import and replace.",
        locked
          ? "This link is protected with your passphrase. Send the passphrase separately, not with the link."
          : "Anyone who scans this can read your whole log, notes and reasons. Keep it private and don't post a screenshot."
      );
    });
  };
  $("mvLink").onclick = function () {
    transferFlow(function (url) {
      copyText(url);
    });
  };
  $("shQR").onclick = function () {
    linkFlow("s", P.shareObj(app.data, app.today), function (url) {
      showQR(
        url,
        "Share your progress",
        "They scan this to see a read-only snapshot of your progress.",
        "The snapshot shows which days you logged as clean or slipped and how many urges you rode out. It doesn't include your reasons, triggers or notes."
      );
    });
  };
  $("shLink").onclick = function () {
    linkFlow("s", P.shareObj(app.data, app.today), function (url) {
      if (navigator.share)
        navigator
          .share({ title: UP.i18n.t("My Unplugged progress"), text: UP.i18n.t("My progress on Unplugged"), url: url })
          .catch(function () {});
      else copyText(url);
    });
  };

  /* ---------- Opening a link ---------- */
  function offerImport(o) {
    var t = P.readTransfer(o, Date.now()),
      tot = { logged: 0, clean: 0, best: 0 };
    t.items.forEach(function (x) {
      var q = S.summ(x.log || {}, app.today);
      tot.logged += q.logged;
      tot.clean += q.clean;
      if (q.best > tot.best) tot.best = q.best;
    });
    var have = app.data.items.reduce(function (n, x) {
      return n + Object.keys(x.log).length;
    }, 0);
    ui.openX(
      "Import from another device",
      "This link holds a backup. Importing replaces what is on this device.",
      function (b) {
        b.appendChild(
          ui.tilesEl([
            [t.items.length, t.items.length === 1 ? "addiction" : "addictions"],
            [tot.logged, "days logged"],
            [tot.clean, "clean days"],
            [tot.best, "best streak"]
          ])
        );
        if (have)
          b.appendChild(
            ui.noteEl(
              "This device already has " +
                ui.plural(have, "logged day") +
                ". They will be replaced. Back up this device first if you're not sure."
            )
          );
        var r = ui.xrow();
        r.appendChild(
          ui.btn("Import and replace", "clean", function () {
            app.adopt(
              UP.store.fromStored(
                Object.assign({}, t.s, { items: t.items, notes: t.notes, pledges: t.pledges, sel: t.sel, ch: t.ch })
              )
            );
            ui.closeX();
            ui.toast("Imported. Welcome to your new device.");
          })
        );
        if (have)
          r.appendChild(
            ui.btn("Back up this device first", "ghost", function () {
              $("export").click();
            })
          );
        r.appendChild(ui.btn("Cancel", "ghost", ui.closeX));
        b.appendChild(r);
      }
    );
  }
  /* one addiction in a shared snapshot: tiles, last 30 days and a 6-month heatmap */
  function sharedBlock(b, name, log, u, asOf) {
    var Sm = S.summ(log, asOf),
      i,
      c30 = 0,
      s30 = 0,
      k = asOf;
    if (name) b.appendChild(ui.nameEl("h2", "sh-name", name));
    var list = [
      [Sm.cur, "day streak"],
      [Sm.best, "best streak"],
      [Sm.clean, "clean days"],
      [Sm.logged ? Math.round((Sm.clean / Sm.logged) * 100) + "%" : "-", "clean rate"]
    ];
    if (u > 0) list.push([u, "urges ridden out"]);
    b.appendChild(ui.tilesEl(list));
    for (i = 0; i < 30; i++) {
      var v = log[k];
      if (v === "clean") c30++;
      else if (v === "slip") s30++;
      k = D.addDays(k, -1);
    }
    b.appendChild(mk("p", "lbl", "Last 30 days: " + c30 + " clean and " + s30 + " slipped."));
    var wrap = mk("div", "heatwrap"),
      hm = mk("div", "hm"),
      ht = mk("div", "heat");
    UP.statsview.heatmap(hm, ht, log, asOf, 26, 0);
    wrap.appendChild(hm);
    wrap.appendChild(ht);
    b.appendChild(wrap);
    var lg = mk("div", "legend");
    lg.innerHTML = ui.legend("three");
    b.appendChild(lg);
  }
  function showShared(o) {
    var asOf = D.isKey(o.t) ? o.t : app.today,
      pretty = ui.fmtD(asOf, { month: "long", day: "numeric", year: "numeric" });
    ui.openX(
      "Shared progress",
      "A read-only snapshot as of " + pretty + ". It doesn't change anything on your device.",
      function (b) {
        if (Array.isArray(o.a))
          o.a.slice(0, 12).forEach(function (x) {
            var blk = mk("div", "sh-block");
            sharedBlock(blk, String(x.n || "").slice(0, 40), P.unpackLog(x.ls, x.ll), Math.floor(+x.u) || 0, asOf);
            b.appendChild(blk);
          });
        else sharedBlock(b, "", P.unpackLog(o.ls, o.ll), Math.floor(+o.u) || 0, asOf);
      }
    );
  }
  function handleHash() {
    var h = location.hash;
    if (h === "#help") {
      try {
        history.replaceState(null, "", location.pathname + location.search);
      } catch (e) {}
      if (UP.help) setTimeout(UP.help.open, 50);
      return;
    }
    var m = /^#([tse])=([A-Za-z0-9_-]+)$/.exec(h);
    if (!m) return;
    if (m[1] === "e") {
      ui.passForm({
        title: "This link is protected",
        sub: "Enter the passphrase it was made with.",
        ok: "Open",
        onDone: function (pass) {
          return P.openLink(m[2], pass)
            .then(function (packed) {
              return P.unpack(packed);
            })
            .then(function (o) {
              if (!o || o.k !== "t") throw new Error("bad");
              offerImport(o);
            });
        }
      });
      return;
    }
    P.unpack(m[2])
      .then(function (o) {
        if (!o || typeof o !== "object") throw new Error("bad");
        if (m[1] === "t" && o.k === "t") offerImport(o);
        else if (m[1] === "s" && o.k === "s") showShared(o);
        else throw new Error("bad");
      })
      .catch(function () {
        ui.openX(
          "That link didn't work",
          "It may be cut off, or made by a different version of the app. Ask for a fresh link.",
          function (b) {
            var r = ui.xrow();
            r.appendChild(ui.btn("OK", "clean", ui.closeX));
            b.appendChild(r);
          }
        );
      });
  }

  UP.share = { handleHash: handleHash, copyText: copyText };
})();
