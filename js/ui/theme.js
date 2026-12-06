/* Themes: one main color each, checked for contrast in light and dark mode. */
(function () {
  "use strict";
  var UP = window.UP,
    C = UP.content,
    app = UP.app,
    ui = UP.ui,
    $ = ui.$;
  var BASE = {
    light: { bg: "#f2f6f1", card: "#ffffff", ink: "#17201a", mute: "#65706a", line: "#dde6da", onslip: "#ffffff" },
    dark: { bg: "#0c0d0c", card: "#171918", ink: "#f3f4f2", mute: "#9ca09d", line: "#2b2d2c", onslip: "#0c0d0c" }
  };
  function hex2hsl(hx) {
    var n = parseInt(hx.slice(1), 16),
      r = ((n >> 16) & 255) / 255,
      g = ((n >> 8) & 255) / 255,
      b = (n & 255) / 255,
      mx = Math.max(r, g, b),
      mn = Math.min(r, g, b),
      d = mx - mn,
      h = 0,
      s = 0,
      l = (mx + mn) / 2;
    if (d) {
      s = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn);
      h = mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
      h *= 60;
    }
    return [h, s * 100, l * 100];
  }
  function hsl2hex(h, s, l) {
    s /= 100;
    l /= 100;
    var a = s * Math.min(l, 1 - l);
    function f(n) {
      var k = (n + h / 30) % 12;
      return Math.round(255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1))))
        .toString(16)
        .padStart(2, "0");
    }
    return "#" + f(0) + f(8) + f(4);
  }
  function lum(hx) {
    var n = parseInt(hx.slice(1), 16),
      w = [0.2126, 0.7152, 0.0722],
      sum = 0;
    [(n >> 16) & 255, (n >> 8) & 255, n & 255].forEach(function (v, i) {
      v /= 255;
      sum += w[i] * (v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4));
    });
    return sum;
  }
  function ratio(a, b) {
    var x = lum(a),
      y = lum(b);
    return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
  }
  function onFor(a) {
    return ratio(a, "#ffffff") >= ratio(a, "#111111") ? "#ffffff" : "#111111";
  }
  /* nudge a color lighter (dir 1) or darker (dir -1) until it stands out enough */
  function fit(hx, against, min, dir) {
    var x = hex2hsl(hx),
      l = x[2],
      out = hx;
    while (ratio(out, against) < min && (dir > 0 ? l < 96 : l > 4)) {
      l += dir * 2;
      out = hsl2hex(x[0], x[1], l);
    }
    return out;
  }
  /* mid-tones can't carry readable black or white text: shift them until one works */
  function legible(hx, card, minCard) {
    var x = hex2hsl(hx),
      i,
      j,
      c,
      l,
      dirs = [-1, 1];
    function ok(v) {
      return Math.max(ratio(v, "#ffffff"), ratio(v, "#111111")) >= 4.5 && ratio(v, card) >= minCard;
    }
    if (ok(hx)) return hx;
    for (i = 1; i <= 48; i++)
      for (j = 0; j < 2; j++) {
        l = x[2] + dirs[j] * i * 2;
        if (l < 2 || l > 98) continue;
        c = hsl2hex(x[0], x[1], l);
        if (ok(c)) return c;
      }
    return hx;
  }
  function buildTheme(name, c, cd) {
    var L = BASE.light,
      Dk = BASE.dark,
      lf = legible(fit(c, L.card, 1.9, -1), L.card, 1.9),
      lt = fit(c, L.card, 4.5, -1),
      ll = fit(lf, L.bg, 2.4, -1),
      df = legible(fit(cd || c, Dk.card, 4.5, 1), Dk.card, 4.5);
    function slipFor(fill, B, gray, ongray) {
      return ratio(fill, B.ink) < 2.2 ? { s: gray, o: ongray } : { s: B.ink, o: B.onslip };
    }
    var ls = slipFor(lf, L, "#9a9f9c", "#111111"),
      ds = slipFor(df, Dk, "#6f7471", "#ffffff");
    return {
      name: name,
      light: {
        accent: lf,
        atext: lt,
        logo: ll,
        slip: ls.s,
        bg: L.bg,
        card: L.card,
        ink: L.ink,
        mute: L.mute,
        line: L.line,
        on: onFor(lf),
        onslip: ls.o
      },
      dark: {
        accent: df,
        atext: df,
        logo: df,
        slip: ds.s,
        bg: Dk.bg,
        card: Dk.card,
        ink: Dk.ink,
        mute: Dk.mute,
        line: Dk.line,
        on: onFor(df),
        onslip: ds.o
      }
    };
  }
  function getTheme(k) {
    var s = app.data.s;
    return k === "custom"
      ? buildTheme("Custom", s.custom.accent)
      : buildTheme(C.THEMES[k].name, C.THEMES[k].c, C.THEMES[k].cd);
  }

  var mq = window.matchMedia("(prefers-color-scheme:dark)");
  function apply() {
    var s = app.data.s,
      mode = s.mode || "system",
      dark = mode === "dark" || (mode === "system" && mq.matches);
    var th = getTheme(s.accent),
      p = dark ? th.dark : th.light,
      root = document.documentElement;
    root.setAttribute("data-theme", dark ? "dark" : "light");
    ["accent", "atext", "logo", "slip", "bg", "card", "ink", "mute", "line", "on", "onslip"].forEach(function (k) {
      root.style.setProperty("--" + k, p[k]);
    });
    root.style.setProperty("--clean", p.accent);
    var tc = document.querySelector("meta[name=theme-color]");
    if (tc) tc.setAttribute("content", p.bg);
    $("themeName").textContent = th.name;
    $("customBox").hidden = s.accent !== "custom";
    if ($("cAcc").value.toLowerCase() !== s.custom.accent.toLowerCase()) $("cAcc").value = s.custom.accent;
    document.querySelectorAll("#modeSeg button").forEach(function (b) {
      b.setAttribute("aria-pressed", b.dataset.mode === mode);
    });
    document.querySelectorAll("#accSeg button").forEach(function (b) {
      var q = dark ? getTheme(b.dataset.acc).dark : getTheme(b.dataset.acc).light;
      b.querySelector(".dots").innerHTML = '<i style="background:' + q.accent + '"></i>';
      b.setAttribute("aria-pressed", b.dataset.acc === s.accent);
    });
    if (UP.native) UP.native.statusBar(p.bg, dark);
  }
  function themed() {
    app.data.s.themed = true;
    app.save();
    apply();
    var it = app.cur();
    if (it) app.sync(it, true);
    app.items().forEach(function (x) {
      if (x !== it) app.sync(x, false);
    });
    app.render();
  }

  C.ORDER.forEach(function (k) {
    var b = ui.mk("button", "theme");
    b.type = "button";
    b.dataset.acc = k;
    b.innerHTML = '<span class="dots"></span><span class="nm"></span>';
    b.querySelector(".nm").textContent = k === "custom" ? "Custom" : C.THEMES[k].name;
    b.onclick = function () {
      app.data.s.accent = k;
      themed();
    };
    $("accSeg").appendChild(b);
  });
  var colorT = null;
  $("cAcc").oninput = function (e) {
    app.data.s.custom.accent = e.target.value;
    apply();
    clearTimeout(colorT);
    colorT = setTimeout(themed, 400);
  };
  $("cReset").onclick = function () {
    app.data.s.custom = { accent: "#7DA487" };
    app.save();
    apply();
  };
  document.querySelectorAll("#modeSeg button").forEach(function (b) {
    b.onclick = function () {
      app.data.s.mode = b.dataset.mode;
      app.save();
      apply();
    };
  });
  if (mq.addEventListener) mq.addEventListener("change", apply);

  UP.theme = { apply: apply };
})();
