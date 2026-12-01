/* Runs before the page paints: if an app lock is set, cover the app right away
   so nothing shows for a split second before the lock screen. */
try {
  var _s = JSON.parse(localStorage.getItem("reset-tracker-v1"));
  if (_s && _s.lock && _s.lock.h) document.documentElement.classList.add("locked");
} catch (e) {}
