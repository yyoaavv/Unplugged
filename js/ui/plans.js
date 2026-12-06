/* If-then plans: "when this trigger hits, I will do this". Edited on an
   addiction's Overview, shown in the help panel. */
(function () {
  "use strict";
  var UP = window.UP,
    M = UP.model,
    C = UP.content,
    app = UP.app,
    ui = UP.ui,
    $ = ui.$,
    mk = ui.mk;
  var builtFor = null;

  function build() {
    var box = $("planRows");
    box.innerHTML = "";
    C.TRIG.forEach(function (x) {
      var row = mk("label", "planrow");
      row.appendChild(mk("span", "pl", x[1]));
      var inp = document.createElement("input");
      inp.type = "text";
      inp.maxLength = 160;
      inp.dataset.t = x[0];
      inp.placeholder = "If this happens, I will...";
      inp.addEventListener("change", function () {
        var c = app.cur();
        if (!c) return;
        M.setPlan(c, x[0], inp.value);
        app.save();
        ui.toastIfFree("Plan saved.");
      });
      row.appendChild(inp);
      box.appendChild(row);
    });
  }
  function render() {
    var it = app.cur();
    if (!it) return;
    if (builtFor === null) build();
    builtFor = it.id;
    $("planRows")
      .querySelectorAll("input")
      .forEach(function (i) {
        var v = it.plans[i.dataset.t] || "";
        if (document.activeElement !== i && i.value !== v) i.value = v;
      });
  }

  /* in the help panel */
  function fillHelp(it) {
    var box = $("planHelpList");
    box.innerHTML = "";
    var rows = it
      ? C.TRIG.filter(function (x) {
          return it.plans[x[0]];
        })
      : [];
    $("planHelp").hidden = !rows.length;
    rows.forEach(function (x) {
      var d = mk("div", "rsn plan");
      d.appendChild(mk("b", null, x[1]));
      var ps = mk("span", null, it.plans[x[0]]);
      ps.setAttribute("data-notr", "");
      d.appendChild(ps);
      box.appendChild(d);
    });
  }

  app.renderers.push(render);
  UP.plans = { fillHelp: fillHelp };
})();
