/* Squeezing data into links: compact day logs, compression and URL-safe base64.
   Transfer links carry a full backup; share links carry a read-only snapshot. */
(function (root) {
  "use strict";
  var NODE = typeof module === "object" && module.exports;
  var D = NODE ? require("./dates.js") : root.UP.dates;
  var M = NODE ? require("./model.js") : root.UP.model;

  function b64enc(u8) {
    var s = "",
      i;
    for (i = 0; i < u8.length; i += 8192) s += String.fromCharCode.apply(null, u8.subarray(i, i + 8192));
    return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  }
  function b64dec(t) {
    t = t.replace(/-/g, "+").replace(/_/g, "/");
    while (t.length % 4) t += "=";
    var s = atob(t),
      u = new Uint8Array(s.length),
      i;
    for (i = 0; i < s.length; i++) u[i] = s.charCodeAt(i);
    return u;
  }
  function streamBytes(st) {
    return new Response(st).arrayBuffer().then(function (b) {
      return new Uint8Array(b);
    });
  }
  function pack(o) {
    var raw = new TextEncoder().encode(JSON.stringify(o));
    if (typeof CompressionStream === "undefined") return Promise.resolve("0" + b64enc(raw));
    var cs = new CompressionStream("deflate-raw"),
      w = cs.writable.getWriter();
    w.write(raw).catch(function () {});
    w.close().catch(function () {});
    return streamBytes(cs.readable).then(function (z) {
      return "1" + b64enc(z);
    });
  }
  function unpack(str) {
    var mode = str.charAt(0),
      u8;
    try {
      u8 = b64dec(str.slice(1));
    } catch (e) {
      return Promise.reject(e);
    }
    if (mode === "0")
      return new Promise(function (res) {
        res(JSON.parse(new TextDecoder().decode(u8)));
      });
    if (mode !== "1" || typeof DecompressionStream === "undefined") return Promise.reject(new Error("unsupported"));
    var ds = new DecompressionStream("deflate-raw"),
      w = ds.writable.getWriter();
    w.write(u8).catch(function () {});
    w.close().catch(function () {});
    return streamBytes(ds.readable).then(function (b) {
      return JSON.parse(new TextDecoder().decode(b));
    });
  }

  /* the day log as one character per day: c = clean, s = slipped, . = not logged */
  function packLog(log) {
    var keys = Object.keys(log).sort();
    if (!keys.length) return { s: "", l: "" };
    var out = "",
      n = 0,
      end = keys[keys.length - 1];
    for (var k = keys[0]; k <= end && n < 4000; k = D.addDays(k, 1), n++)
      out += log[k] === "clean" ? "c" : log[k] === "slip" ? "s" : ".";
    return { s: keys[0], l: out };
  }
  function unpackLog(s0, l) {
    var log = {};
    if (!D.isKey(s0) || typeof l !== "string") return log;
    var k = s0;
    for (var i = 0; i < l.length && i < 4000; i++, k = D.addDays(k, 1)) {
      var c = l.charAt(i);
      if (c === "c") log[k] = "clean";
      else if (c === "s") log[k] = "slip";
    }
    return log;
  }

  var TRANSFER_SETTINGS = [
    "mode",
    "accent",
    "custom",
    "breathMode",
    "timerMin",
    "breathVib",
    "breathSnd",
    "celebrate",
    "remind",
    "themed",
    "money",
    "lang",
    "risk",
    "autoBackup",
    "recapOn",
    "showNames",
    "chFeed"
  ];

  /* full backup for "Move to a new phone" (never the PIN) */
  function transferObj(data) {
    var o = { k: "t", pv: 3, sel: data.sel, notes: data.notes, pledges: data.pledges };
    if (data.ch && data.ch.joined.length) o.ch = { joined: data.ch.joined };
    TRANSFER_SETTINGS.forEach(function (k) {
      if (k in data.s) o[k] = data.s[k];
    });
    o.items = data.items.map(function (it) {
      var c = M.clone(it),
        pl = packLog(it.log);
      delete c.log;
      delete c.since;
      c.ls = pl.s;
      c.ll = pl.l;
      return c;
    });
    return o;
  }
  /* turn a transfer object back into {settings, items, notes, pledges} */
  function readTransfer(o, now) {
    var g = {};
    TRANSFER_SETTINGS.forEach(function (k) {
      if (k in o) g[k] = o[k];
    });
    var items;
    if (Array.isArray(o.items))
      items = o.items.slice(0, 60).map(function (c) {
        var it = Object.assign({}, c);
        it.log = unpackLog(c.ls, c.ll);
        delete it.ls;
        delete it.ll;
        return it;
      });
    else items = [M.legacyItem(o, unpackLog(o.ls, o.ll), now)];
    return { s: g, items: items, notes: o.notes, pledges: o.pledges, sel: o.sel, ch: o.ch };
  }

  /* read-only snapshot for an accountability partner: names, days and urge counts only */
  function shareObj(data, todayK) {
    return {
      k: "s",
      pv: 2,
      t: todayK,
      a: data.items
        .filter(function (it) {
          return !it.archived;
        })
        .slice(0, 12)
        .map(function (it) {
          var pl = packLog(it.log);
          return { n: it.name.slice(0, 40), ls: pl.s, ll: pl.l, u: M.totalUrges(it) };
        })
    };
  }

  /* ---------- Passphrase protection ----------
     AES-GCM with a key made from the passphrase by PBKDF2 (SHA-256). Used for
     protected backup files and protected transfer links. Without the passphrase
     the data can't be read, and a wrong passphrase is detected, not guessed at. */
  var ITER = 310000;
  function subtle() {
    var c = typeof crypto !== "undefined" ? crypto : null;
    return c && c.subtle ? c : null;
  }
  function canSeal() {
    return !!(subtle() && typeof TextEncoder !== "undefined");
  }
  function keyFrom(pass, salt, iter) {
    var c = subtle();
    return c.subtle
      .importKey("raw", new TextEncoder().encode(String(pass).normalize("NFC")), "PBKDF2", false, ["deriveKey"])
      .then(function (k) {
        return c.subtle.deriveKey(
          { name: "PBKDF2", salt: salt, iterations: iter, hash: "SHA-256" },
          k,
          { name: "AES-GCM", length: 256 },
          false,
          ["encrypt", "decrypt"]
        );
      });
  }
  /* bytes -> salt(16) + iv(12) + ciphertext */
  function sealBytes(u8, pass) {
    if (!canSeal()) return Promise.reject(new Error("unsupported"));
    var c = subtle(),
      salt = c.getRandomValues(new Uint8Array(16)),
      iv = c.getRandomValues(new Uint8Array(12));
    return keyFrom(pass, salt, ITER)
      .then(function (key) {
        return c.subtle.encrypt({ name: "AES-GCM", iv: iv }, key, u8);
      })
      .then(function (ct) {
        var out = new Uint8Array(28 + ct.byteLength);
        out.set(salt, 0);
        out.set(iv, 16);
        out.set(new Uint8Array(ct), 28);
        return out;
      });
  }
  /* rejects with Error("wrong") for a wrong passphrase or damaged data */
  function openBytes(u8, pass, iter) {
    if (!canSeal()) return Promise.reject(new Error("unsupported"));
    if (!u8 || u8.length < 29) return Promise.reject(new Error("wrong"));
    var c = subtle();
    return keyFrom(pass, u8.slice(0, 16), iter || ITER)
      .then(function (key) {
        return c.subtle.decrypt({ name: "AES-GCM", iv: u8.slice(16, 28) }, key, u8.slice(28));
      })
      .then(
        function (pt) {
          return new Uint8Array(pt);
        },
        function () {
          throw new Error("wrong");
        }
      );
  }
  /* a protected backup file */
  function isSealed(o) {
    return !!(o && typeof o === "object" && o.unplugged === "protected" && typeof o.data === "string");
  }
  function seal(obj, pass) {
    return sealBytes(new TextEncoder().encode(JSON.stringify(obj)), pass).then(function (u8) {
      return {
        unplugged: "protected",
        v: 1,
        kdf: "PBKDF2-SHA256",
        iter: ITER,
        cipher: "AES-256-GCM",
        data: b64enc(u8)
      };
    });
  }
  function unseal(o, pass) {
    var u8;
    try {
      u8 = b64dec(o.data);
    } catch (e) {
      return Promise.reject(new Error("wrong"));
    }
    var iter = Math.floor(+o.iter);
    if (!(iter >= 100000 && iter <= 5000000)) return Promise.reject(new Error("wrong"));
    return openBytes(u8, pass, iter).then(function (pt) {
      return JSON.parse(new TextDecoder().decode(pt));
    });
  }
  /* a protected link payload: the packed string, sealed */
  function sealLink(packed, pass) {
    return sealBytes(new TextEncoder().encode(packed), pass).then(b64enc);
  }
  function openLink(str, pass) {
    var u8;
    try {
      u8 = b64dec(str);
    } catch (e) {
      return Promise.reject(new Error("wrong"));
    }
    return openBytes(u8, pass).then(function (pt) {
      return new TextDecoder().decode(pt);
    });
  }

  var api = {
    canSeal: canSeal,
    isSealed: isSealed,
    seal: seal,
    unseal: unseal,
    sealLink: sealLink,
    openLink: openLink,
    b64enc: b64enc,
    b64dec: b64dec,
    pack: pack,
    unpack: unpack,
    packLog: packLog,
    unpackLog: unpackLog,
    transferObj: transferObj,
    readTransfer: readTransfer,
    shareObj: shareObj
  };
  if (NODE) module.exports = api;
  else {
    root.UP = root.UP || {};
    root.UP.pack = api;
  }
})(this);
