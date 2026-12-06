/* Languages. The app is written in English; every other language is a
   dictionary (js/lang/<code>.js) of translations keyed by an id from keys.js.
   The page is translated in place: text and a few attributes are looked up as
   whole strings, as templates with {0} {1} placeholders (numbers, names), or
   sentence by sentence. Anything without a translation stays English. */
(function (root) {
  "use strict";
  var NODE = typeof module === "object" && module.exports;

  var LANGS = [
    ["en", "English", "ltr", "en"],
    ["he", "עברית", "rtl", "he"],
    ["es", "Español", "ltr", "es"],
    ["zh", "中文（简体）", "ltr", "zh-CN"],
    ["hi", "हिन्दी", "ltr", "hi-u-nu-latn"],
    ["ar", "العربية", "rtl", "ar-u-nu-latn"],
    ["fr", "Français", "ltr", "fr"],
    ["pt", "Português", "ltr", "pt"],
    ["ru", "Русский", "ltr", "ru"],
    ["bn", "বাংলা", "ltr", "bn-u-nu-latn"]
  ];
  var CODES = LANGS.map(function (l) {
    return l[0];
  });
  var LOCALE = {};
  LANGS.forEach(function (l) {
    LOCALE[l[0]] = l[3];
  });
  function info(code) {
    return (
      LANGS.filter(function (l) {
        return l[0] === code;
      })[0] || LANGS[0]
    );
  }

  /* the best supported language for a list of browser language tags */
  function detect(tags) {
    tags = tags || [];
    for (var i = 0; i < tags.length; i++) {
      var b = String(tags[i] || "")
        .toLowerCase()
        .split("-")[0];
      if (b === "iw") b = "he";
      if (CODES.indexOf(b) >= 0) return b;
    }
    return "en";
  }

  var KEYS = {},
    DICTS = {};
  function addKeys(k) {
    Object.keys(k).forEach(function (id) {
      KEYS[id] = k[id];
    });
    built = {};
  }
  function addDict(code, d) {
    DICTS[code] = d;
    delete built[code];
  }

  /* ---------- Matching ---------- */
  var built = {},
    cache = {},
    lang = "en";
  function esc(s) {
    return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  }
  function forms(e) {
    return Array.isArray(e) ? e : [e];
  }
  function compile(code) {
    if (built[code]) return built[code];
    var d = DICTS[code] || {},
      exact = {},
      lower = {},
      pats = [];
    Object.keys(d).forEach(function (id) {
      if (!(id in KEYS)) return;
      forms(KEYS[id]).forEach(function (en) {
        if (en.indexOf("{") < 0) {
          exact[en] = d[id];
          if (typeof d[id] === "string") lower[en.toLowerCase()] = d[id];
          return;
        }
        var lit = 0,
          plural = Array.isArray(KEYS[id]),
          idx = [],
          re =
            "^" +
            en
              .split(/(\{\d[#d]?\})/)
              .map(function (part) {
                var m = /^\{(\d)([#d]?)\}$/.exec(part);
                if (!m) {
                  lit += part.length;
                  return esc(part);
                }
                idx.push(+m[1]);
                if (plural || m[2] === "#") return "(\\d+(?:[.,]\\d+)?)";
                if (m[2] === "d") return "((?=.*\\d)(?:(?!\\.\\s).)+?)";
                return "((?:(?!\\.\\s).)+?)";
              })
              .join("") +
            "$";
        pats.push({ re: new RegExp(re, "s"), idx: idx, v: d[id], lit: lit });
      });
    });
    pats.sort(function (a, b) {
      return b.lit - a.lit;
    });
    return (built[code] = { code: code, exact: exact, lower: lower, pats: pats, pr: plural(code) });
  }
  function plural(code) {
    try {
      return new Intl.PluralRules(code);
    } catch (e) {
      return null;
    }
  }

  var HASLETTER = /[A-Za-zÀ-ɏͰ-῿֐-ۿऀ-෿぀-鿿]/;
  function fill(v, vals, c) {
    if (v && typeof v === "object") {
      var n = parseFloat(String(vals[0]).replace(/[^\d.\-]/g, "")),
        cat = "other";
      if (c.pr && !isNaN(n)) cat = c.pr.select(n);
      v = v[cat] || v.other || v.many || v.one;
    }
    return String(v).replace(/\{(\d)\}/g, function (m, i) {
      return vals[+i] !== undefined ? vals[+i] : m;
    });
  }
  function lookup(core, c, depth) {
    var e = c.exact[core];
    if (typeof e === "string") return e;
    /* names inside a sentence may have been lowercased ("stay free of smoking / vaping") */
    if (depth > 0 && typeof c.lower[core.toLowerCase()] === "string" && core === core.toLowerCase())
      return c.lower[core.toLowerCase()].toLocaleLowerCase(LOCALE[c.code] || "en");
    var i, m, p, j;
    for (i = 0; i < c.pats.length; i++) {
      p = c.pats[i];
      m = p.re.exec(core);
      if (!m) continue;
      var vals = [];
      for (j = 0; j < p.idx.length; j++) vals[p.idx[j]] = depth < 3 ? tr(m[j + 1], c, depth + 1) : m[j + 1];
      return fill(p.v, vals, c);
    }
    return null;
  }
  /* whole string, then sentence by sentence, then "Name: rest" */
  function tr(s, c, depth) {
    var core = s.trim();
    if (!core || !HASLETTER.test(core)) return s;
    var lead = s.slice(0, s.indexOf(core)),
      trail = s.slice(lead.length + core.length),
      out = lookup(core, c, depth);
    if (out === null) {
      var parts = core.split(/(?<=[.!?])\s+/);
      if (parts.length > 1) {
        var hit = false,
          res = parts.map(function (x) {
            var y = lookup(x, c, depth);
            if (y === null) return x;
            hit = true;
            return y;
          });
        if (hit) out = res.join(" ");
      }
    }
    if (out === null && core.indexOf(" · ") > 0) {
      var segs = core.split(" · "),
        got = false,
        rs = segs.map(function (x) {
          var y = lookup(x, c, depth);
          if (y === null) return x;
          got = true;
          return y;
        });
      if (got) out = rs.join(" · ");
    }
    if (out === null) {
      var k = core.indexOf(": ");
      if (k > 0 && k < 45) {
        var rest = lookup(core.slice(k + 2), c, depth);
        if (rest !== null) {
          var pre = lookup(core.slice(0, k), c, depth);
          out = (pre === null ? core.slice(0, k) : pre) + ": " + rest;
        }
      }
    }
    return out === null ? s : lead + out + trail;
  }
  /* translate a finished English string */
  function t(s) {
    if (lang === "en" || typeof s !== "string") return s;
    var key = lang + "|" + s;
    if (key in cache) return cache[key];
    var r = tr(s, compile(lang), 0);
    if (Object.keys(cache).length > 4000) cache = {};
    return (cache[key] = r);
  }

  /* ---------- The page ---------- */
  var ATTRS = ["placeholder", "aria-label", "title", "alt"];
  var orig,
    last,
    obs = null;
  function skipEl(el) {
    return !el || !el.closest || !!el.closest("[data-notr],script,style,textarea,svg,noscript");
  }
  function doText(n) {
    if (!n.parentNode || skipEl(n.parentNode)) return;
    var cur = n.nodeValue,
      base = orig.has(n) && last.get(n) === cur ? orig.get(n) : cur;
    orig.set(n, base);
    var out = lang === "en" ? base : t(base);
    last.set(n, out);
    if (out !== cur) n.nodeValue = out;
  }
  function doAttr(el, a) {
    if (skipEl(el)) return;
    var v = el.getAttribute(a);
    if (v === null) return;
    var st = el.__i18n || (el.__i18n = {}),
      rec = st[a];
    var base = rec && rec.last === v ? rec.orig : v;
    var out = lang === "en" ? base : t(base);
    st[a] = { orig: base, last: out };
    if (out !== v) el.setAttribute(a, out);
  }
  function walk(node) {
    if (node.nodeType === 3) {
      doText(node);
      return;
    }
    if (node.nodeType !== 1) return;
    var w = document.createTreeWalker(node, 5),
      n = node;
    do {
      if (n.nodeType === 3) doText(n);
      else if (n.nodeType === 1)
        ATTRS.forEach(function (a) {
          if (n.hasAttribute(a)) doAttr(n, a);
        });
    } while ((n = w.nextNode()));
  }
  function onMut(list) {
    list.forEach(function (r) {
      if (r.type === "childList") r.addedNodes.forEach(walk);
      else if (r.type === "characterData") doText(r.target);
      else if (r.type === "attributes") doAttr(r.target, r.attributeName);
    });
  }
  function startPage() {
    if (obs || typeof document === "undefined") return;
    orig = new WeakMap();
    last = new WeakMap();
    obs = new MutationObserver(onMut);
    obs.observe(document.documentElement, {
      childList: true,
      subtree: true,
      characterData: true,
      attributes: true,
      attributeFilter: ATTRS
    });
  }

  function loc() {
    return info(lang)[3];
  }
  function setDir(code) {
    var l = info(code),
      h = document.documentElement;
    h.setAttribute("lang", l[3].split("-")[0] === "zh" ? "zh-Hans" : code);
    h.setAttribute("dir", l[2]);
  }

  /* switch language: load its dictionary if needed, then retranslate everything */
  function set(code, done) {
    if (code === "auto" || CODES.indexOf(code) < 0)
      code = detect(
        typeof navigator !== "undefined"
          ? navigator.languages && navigator.languages.length
            ? navigator.languages
            : [navigator.language]
          : []
      );
    function apply() {
      lang = code;
      cache = {};
      setDir(code);
      startPage();
      walk(document.documentElement);
      document.title = lang === "en" ? "Unplugged" : t("Unplugged");
      if (root.UP.app && root.UP.app.render && root.UP.app.data) root.UP.app.render();
      if (done) done(code);
    }
    if (code === "en" || DICTS[code]) {
      apply();
      return;
    }
    var s = document.createElement("script");
    s.src = "js/lang/" + code + ".js";
    s.onload = apply;
    s.onerror = function () {
      code = "en";
      apply();
    };
    document.head.appendChild(s);
  }

  var api = {
    LANGS: LANGS,
    CODES: CODES,
    info: info,
    detect: detect,
    addKeys: addKeys,
    addDict: addDict,
    compile: compile,
    t: t,
    set: set,
    loc: loc,
    lang: function () {
      return lang;
    },
    _tr: function (code, s) {
      return tr(s, compile(code), 0);
    }
  };
  if (NODE) module.exports = api;
  else {
    root.UP = root.UP || {};
    root.UP.i18n = api;
  }
})(this);
