/* "Your body is recovering": the published health timeline for stopping
   smoking or drinking, counted from the last slip. Only for addictions that
   have one, and not in cut-down mode. */
(function () {
  "use strict";
  var UP = window.UP,
    C = UP.content,
    ui = UP.ui,
    $ = ui.$,
    mk = ui.mk;

  /* "in 3 days", "in 5 hours", "in 12 minutes" */
  function until(min) {
    if (min >= 1440 * 2) return "in " + ui.plural(Math.ceil(min / 1440), "day");
    if (min >= 120) return "in " + ui.plural(Math.ceil(min / 60), "hour");
    return "in " + ui.plural(Math.max(1, Math.ceil(min)), "minute");
  }

  function render(it) {
    var R = it && !it.cut ? C.RECOVERY[it.focus] : null;
    $("recSec").hidden = !R;
    if (!R) return;
    var mins = (Date.now() - it.since) / 60000,
      list = $("recList"),
      next = -1;
    list.innerHTML = "";
    R.steps.forEach(function (s, i) {
      var done = mins >= s[0];
      if (!done && next < 0) next = i;
      var li = mk("li", done ? "done" : next === i ? "next" : "");
      var head = mk("div", "rhead");
      head.appendChild(mk("b", null, s[1]));
      if (next === i) head.appendChild(mk("span", "rwhen", until(s[0] - mins)));
      li.appendChild(head);
      li.appendChild(mk("p", null, s[2]));
      list.appendChild(li);
    });
    var reached = next < 0 ? R.steps.length : next;
    $("recNote").textContent =
      (reached
        ? reached + " of " + R.steps.length + " milestones reached since your last slip. "
        : "Counted from your last slip. ") +
      "A general guide from health services: everyone's body is different." +
      (R.note ? " " + R.note : "");
    $("recWarn").hidden = !R.warn;
    $("recWarn").textContent = R.warn || "";
    $("recSrc").textContent = R.src;
  }
  UP.recovery = { render: render };
})();
