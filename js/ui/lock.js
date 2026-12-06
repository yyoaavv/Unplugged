/* App lock: a PIN privacy screen. It isn't encryption. */
(function () {
  "use strict";
  var UP = window.UP,
    app = UP.app,
    ui = UP.ui,
    $ = ui.$;
  var lockT = null,
    hiddenAt = 0,
    pinMode = "",
    busy = false;

  function on() {
    return !!(app.data.lock && app.data.lock.h);
  }
  function hex(b) {
    return Array.from(new Uint8Array(b))
      .map(function (x) {
        return ("0" + x.toString(16)).slice(-2);
      })
      .join("");
  }
  function kdf(pin, salt) {
    try {
      if (window.crypto && crypto.subtle && window.TextEncoder) {
        var enc = new TextEncoder();
        return crypto.subtle
          .importKey("raw", enc.encode(pin), "PBKDF2", false, ["deriveBits"])
          .then(function (k) {
            return crypto.subtle.deriveBits(
              { name: "PBKDF2", salt: enc.encode(salt), iterations: 100000, hash: "SHA-256" },
              k,
              256
            );
          })
          .then(hex);
      }
    } catch (e) {}
    var h = 5381,
      t = salt + ":" + pin;
    for (var i = 0; i < t.length; i++) h = ((h << 5) + h + t.charCodeAt(i)) | 0;
    return Promise.resolve("w" + h);
  }
  function newSalt() {
    var a = new Uint8Array(16);
    try {
      crypto.getRandomValues(a);
    } catch (e) {
      for (var i = 0; i < 16; i++) a[i] = Math.floor(Math.random() * 256);
    }
    return hex(a.buffer);
  }
  function lockTick() {
    clearInterval(lockT);
    var L = app.data.lock,
      pin = $("lockPin"),
      go = $("lockGo");
    function free() {
      pin.disabled = false;
      go.disabled = false;
    }
    if (!L || !L.u || Date.now() >= L.u) {
      free();
      return;
    }
    function up() {
      var sec = Math.ceil((L.u - Date.now()) / 1000);
      if (sec <= 0) {
        clearInterval(lockT);
        free();
        $("lockMsg").textContent = "";
        try {
          pin.focus();
        } catch (e) {}
        return;
      }
      pin.disabled = true;
      go.disabled = true;
      $("lockMsg").textContent = "Too many tries. Try again in " + sec + " seconds.";
    }
    up();
    lockT = setInterval(up, 1000);
  }
  function show() {
    document.documentElement.classList.add("locked");
    $("lockPin").value = "";
    $("lockMsg").textContent = "";
    lockTick();
    setTimeout(function () {
      try {
        $("lockPin").focus();
      } catch (e) {}
    }, 60);
  }
  function hide() {
    document.documentElement.classList.remove("locked");
  }
  function tryUnlock() {
    var L = app.data.lock;
    if (!L) return;
    if (L.u && Date.now() < L.u) {
      lockTick();
      return;
    }
    var pin = $("lockPin").value;
    if (!pin || busy) return;
    busy = true;
    kdf(pin, L.s).then(function (h) {
      busy = false;
      if (h === L.h) {
        L.f = 0;
        L.u = 0;
        app.save();
        $("lockPin").value = "";
        $("lockMsg").textContent = "";
        hide();
        if (UP.notify) UP.notify.check();
      } else {
        L.f = (L.f || 0) + 1;
        $("lockPin").value = "";
        if (L.f >= 5) L.u = Date.now() + Math.min(30 * Math.pow(2, L.f - 5), 300) * 1000;
        app.save();
        $("lockMsg").textContent = "That PIN isn't right.";
        ui.pop($("lockPin"), "shake");
        lockTick();
      }
    });
  }
  $("lockPin").oninput = function (e) {
    e.target.value = e.target.value.replace(/\D/g, "").slice(0, 8);
    if (app.data.lock && e.target.value.length === app.data.lock.n) tryUnlock();
  };
  $("lockPin").onkeydown = function (e) {
    if (e.key === "Enter") tryUnlock();
  };
  $("lockGo").onclick = tryUnlock;
  $("lockForgot").onclick = function () {
    ui.ask(
      "The only way back in without your PIN is to erase everything in this app: your log, notes, reasons and settings. Erase everything and start over?",
      "Erase everything",
      true,
      function () {
        UP.store.erase();
        location.reload();
      }
    );
  };
  document.addEventListener("visibilitychange", function () {
    if (document.hidden) {
      hiddenAt = Date.now();
      if (on() && (app.data.lock.a | 0) === 0) show();
    } else if (
      on() &&
      hiddenAt &&
      Date.now() - hiddenAt >= (app.data.lock.a | 0) * 1000 &&
      !document.documentElement.classList.contains("locked")
    )
      show();
  });

  /* ---------- Settings ---------- */
  function render() {
    var o = on();
    $("lockSet").hidden = o || !!pinMode;
    $("lockChange").hidden = !o || !!pinMode;
    $("lockOff").hidden = !o || !!pinMode;
    $("lockAfterBox").hidden = !o;
    $("lockStatus").textContent = o
      ? "App lock is on. Unplugged asks for your PIN when you open it."
      : "Protect Unplugged with a PIN. It asks for the PIN every time you open the app.";
    document.querySelectorAll("#lockAfter button").forEach(function (b) {
      b.setAttribute("aria-pressed", o && +b.dataset.a === (app.data.lock.a | 0));
    });
    $("pinForm").hidden = !pinMode;
    $("pinCurW").hidden = !(pinMode === "change" || pinMode === "off");
    $("pinNewW").hidden = $("pinNew2W").hidden = !(pinMode === "set" || pinMode === "change");
  }
  function openPin(m) {
    pinMode = m;
    ["pinCur", "pinNew", "pinNew2"].forEach(function (i) {
      $(i).value = "";
    });
    $("pinMsg").textContent = "";
    render();
    var f = $(m === "set" ? "pinNew" : "pinCur");
    setTimeout(function () {
      f.focus();
    }, 30);
  }
  function pinClose() {
    pinMode = "";
    render();
  }
  ["pinCur", "pinNew", "pinNew2"].forEach(function (i) {
    $(i).oninput = function (e) {
      e.target.value = e.target.value.replace(/\D/g, "").slice(0, 8);
    };
  });
  $("lockSet").onclick = function () {
    openPin("set");
  };
  $("lockChange").onclick = function () {
    openPin("change");
  };
  $("lockOff").onclick = function () {
    openPin("off");
  };
  $("pinCancel").onclick = pinClose;
  $("pinSave").onclick = function () {
    var msg = $("pinMsg");
    msg.textContent = "";
    function saveNew() {
      var a = $("pinNew").value,
        b = $("pinNew2").value;
      if (!/^\d{4,8}$/.test(a)) {
        msg.textContent = "Use 4 to 8 digits.";
        return;
      }
      if (a !== b) {
        msg.textContent = "The two PINs don't match.";
        return;
      }
      var salt = newSalt(),
        keep = app.data.lock ? app.data.lock.a : 0;
      kdf(a, salt).then(function (h) {
        app.data.lock = { h: h, s: salt, n: a.length, a: keep, f: 0, u: 0 };
        app.save();
        pinClose();
        toastOk("App lock is on.");
      });
    }
    function toastOk(t) {
      msg.textContent = "";
      ui.toast(t);
    }
    if (pinMode === "set") {
      saveNew();
      return;
    }
    var cur = $("pinCur").value;
    if (!cur) {
      msg.textContent = "Enter your current PIN.";
      return;
    }
    kdf(cur, app.data.lock.s).then(function (h) {
      if (h !== app.data.lock.h) {
        msg.textContent = "That's not your current PIN.";
        return;
      }
      if (pinMode === "off") {
        app.data.lock = null;
        app.save();
        hide();
        pinClose();
        toastOk("App lock is off.");
      } else saveNew();
    });
  };
  document.querySelectorAll("#lockAfter button").forEach(function (b) {
    b.onclick = function () {
      if (!on()) return;
      app.data.lock.a = +b.dataset.a;
      app.save();
      render();
    };
  });

  function boot() {
    render();
    if (on()) show();
    else hide();
  }
  app.renderers.push(render);
  UP.lock = { boot: boot, on: on };
})();
