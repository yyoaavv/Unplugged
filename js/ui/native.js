/* Bridges to the Android app's native features (Capacitor plugins), with web
   fallbacks so the same code runs in the browser. */
(function () {
  "use strict";
  var UP = window.UP,
    Cap = window.Capacitor;
  var NATIVE = !!(Cap && Cap.isNativePlatform && Cap.isNativePlatform());
  function plugin(name) {
    return (Cap && Cap.Plugins && Cap.Plugins[name]) || null;
  }

  function canVib() {
    return !!navigator.vibrate || (NATIVE && !!plugin("Haptics"));
  }
  /* vibrate a pattern. Callers decide whether the user wants vibration. */
  var buzzed = false;
  function buzz(pat, ok) {
    if (!ok) return;
    try {
      if (navigator.vibrate) {
        navigator.vibrate(pat);
        buzzed = true;
      } else {
        var H = plugin("Haptics");
        if (H) H.vibrate({ duration: Array.isArray(pat) ? pat[0] : pat });
      }
    } catch (e) {}
  }
  function stopBuzz() {
    try {
      if (buzzed && navigator.vibrate) navigator.vibrate(0);
      buzzed = false;
    } catch (e) {}
  }
  /* a light tap, for the pledge button */
  function tick(strong) {
    try {
      var H = plugin("Haptics");
      if (NATIVE && H) {
        H.impact({ style: strong ? "HEAVY" : "LIGHT" });
        return;
      }
      if (navigator.vibrate) navigator.vibrate(strong ? 40 : 10);
    } catch (e) {}
  }
  function statusBar() {}

  /* Save a text file. The browser downloads it; the Android app writes it to
     the cache and opens the share sheet so it can go to Drive, Files or email. */
  function saveFile(name, text) {
    var FS = plugin("Filesystem"),
      SH = plugin("Share");
    if (NATIVE && FS && SH) {
      return FS.writeFile({ path: name, data: text, directory: "CACHE", encoding: "utf8" })
        .then(function (r) {
          return SH.share({ title: name, url: r.uri, dialogTitle: "Save your backup" });
        })
        .then(
          function () {
            return true;
          },
          function (e) {
            /* closing the share sheet counts as a cancel, not an error */
            return !/cancel/i.test(String(e && (e.message || e))) ? Promise.reject(e) : false;
          }
        );
    }
    try {
      var a = document.createElement("a");
      a.href = URL.createObjectURL(new Blob([text], { type: "application/json" }));
      a.download = name;
      document.body.appendChild(a);
      a.click();
      setTimeout(function () {
        URL.revokeObjectURL(a.href);
        a.remove();
      }, 1000);
      return Promise.resolve(true);
    } catch (e) {
      return Promise.reject(e);
    }
  }

  /* links that open the app (home screen shortcut: unplugged://help) */
  function onOpenUrl(fn) {
    var A = plugin("App");
    if (!NATIVE || !A) return;
    try {
      A.getLaunchUrl()
        .then(function (r) {
          if (r && r.url) fn(r.url);
        })
        .catch(function () {});
      A.addListener("appUrlOpen", function (e) {
        if (e && e.url) fn(e.url);
      });
    } catch (e) {}
  }
  function onResume(fn) {
    var A = plugin("App");
    if (!NATIVE || !A) return;
    try {
      A.addListener("appStateChange", function (s) {
        if (s && s.isActive) fn();
      });
    } catch (e) {}
  }

  UP.native = {
    NATIVE: NATIVE,
    plugin: plugin,
    canVib: canVib,
    buzz: buzz,
    stopBuzz: stopBuzz,
    tick: tick,
    statusBar: statusBar,
    saveFile: saveFile,
    onOpenUrl: onOpenUrl,
    onResume: onResume
  };
})();
