/* Daily mood and note (one per day, shared by every addiction) and the
   journal of past notes. */
(function () {
  "use strict";
  var UP = window.UP,
    D = UP.dates,
    M = UP.model,
    C = UP.content,
    app = UP.app,
    ui = UP.ui,
    $ = ui.$,
    mk = ui.mk;
  var MOUTH = {
    1: "M8 16.6q4-3.6 8 0",
    2: "M8.5 16q3.5-1.8 7 0",
    3: "M8.5 15.3h7",
    4: "M8.5 14.3q3.5 2.6 7 0",
    5: "M7.8 13.6q4.2 4.8 8.4 0"
  };
  function face(m) {
    return ui.svg(
      '<circle cx="12" cy="12" r="9.2"></circle><circle class="eye" cx="9" cy="10" r=".9"></circle><circle class="eye" cx="15" cy="10" r=".9"></circle><path d="' +
        MOUTH[m] +
        '"></path>',
      "face"
    );
  }
  function moodLabel(m) {
    return (C.MOODS.filter(function (x) {
      return x[0] === m;
    })[0] || [0, ""])[1];
  }
  app.face = face;

  /* Build a mood + note editor for day k inside box. */
  var timers = {};
  function editor(box, k, opts) {
    opts = opts || {};
    var note = app.data.notes[k] || { m: 0, t: "" },
      isToday = k === app.today;
    box.innerHTML = "";
    box.dataset.day = k;
    var head = mk("div", "mood-head");
    head.appendChild(
      mk(
        "h2",
        null,
        opts.title ||
          (isToday
            ? "How are you feeling today?"
            : "How you felt on " + ui.fmtD(k, { weekday: "short", month: "short", day: "numeric" }))
      )
    );
    if (opts.journal !== false) head.appendChild(ui.btn("Past notes", "ghost sm", openJournal));
    box.appendChild(head);
    var row = mk("div", "moods");
    row.setAttribute("role", "group");
    row.setAttribute("aria-label", "Mood");
    C.MOODS.forEach(function (x) {
      var b = mk("button", "mood m" + x[0]);
      b.type = "button";
      b.setAttribute("aria-pressed", note.m === x[0]);
      b.innerHTML = face(x[0]) + "<span></span>";
      b.lastChild.textContent = x[1];
      b.onclick = function () {
        var cur = app.data.notes[k] ? app.data.notes[k].m : 0;
        M.setNote(app.data.notes, k, cur === x[0] ? 0 : x[0], undefined);
        app.save();
        Array.prototype.forEach.call(row.children, function (y) {
          y.setAttribute("aria-pressed", y === b && cur !== x[0]);
        });
        if (cur !== x[0]) ui.pop(b, "bounce");
        flash();
        syncOthers(box, k);
      };
      row.appendChild(b);
    });
    box.appendChild(row);
    var ta = mk("textarea", "note-in");
    ta.maxLength = 2000;
    ta.rows = 3;
    ta.placeholder = isToday ? "Anything on your mind? A few words is enough." : "Write about this day...";
    ta.setAttribute("aria-label", "Note for " + ui.fmtD(k));
    ta.value = note.t;
    var st = mk("span", "lbl note-state");
    function flash() {
      st.textContent = "Saved";
      st.classList.remove("on");
      void st.offsetWidth;
      st.classList.add("on");
    }
    function flush() {
      if (!timers[k]) return;
      clearTimeout(timers[k]);
      timers[k] = null;
      M.setNote(app.data.notes, k, undefined, ta.value);
      app.save();
      flash();
      syncOthers(box, k);
    }
    ta.addEventListener("input", function () {
      clearTimeout(timers[k]);
      timers[k] = setTimeout(flush, 700);
      st.textContent = "";
    });
    ta.addEventListener("blur", flush);
    box.appendChild(ta);
    var foot = mk("div", "mood-foot");
    foot.appendChild(mk("span", "lbl", "Private. Notes never leave your device unless you back up or move your data."));
    foot.appendChild(st);
    box.appendChild(foot);
  }
  /* keep other editors for the same day in step (Today tab and Overview) */
  function syncOthers(src, k) {
    document.querySelectorAll(".moodcard[data-day='" + k + "']").forEach(function (b) {
      if (b === src || b.contains(document.activeElement)) return;
      var n = app.data.notes[k] || { m: 0, t: "" };
      b.querySelectorAll(".mood").forEach(function (x, i) {
        x.setAttribute("aria-pressed", n.m === i + 1);
      });
      var ta = b.querySelector("textarea");
      if (ta) ta.value = n.t;
    });
  }

  function render() {
    var tb = $("todayMood");
    if (
      !$("view-today").hidden &&
      (tb.dataset.day !== app.today || !tb.firstChild) &&
      !tb.contains(document.activeElement)
    )
      editor(tb, app.today);
    var db = $("dayMood"),
      k = app.selDay || app.today;
    if (app.detail && !$("view-tracker").hidden && db.dataset.day !== k && !db.contains(document.activeElement))
      editor(db, k);
  }
  window.addEventListener("pagehide", function () {
    document.querySelectorAll(".note-in").forEach(function (t) {
      t.blur();
    });
  });

  /* ---------- Journal ---------- */
  function openJournal() {
    var filter = "all",
      shown = 40;
    ui.openX("Journal", "Your notes and moods, newest first, with what you logged each day.", function (b) {
      var items = app.data.items,
        chips = mk("div", "chips");
      [
        ["all", "Everything"],
        ["notes", "Notes only"]
      ]
        .concat(
          app.items().map(function (it) {
            return [it.id, it.name];
          })
        )
        .forEach(function (x) {
          var c = mk("button", "chip", x[1]);
          c.type = "button";
          c.setAttribute("aria-pressed", x[0] === filter);
          c.onclick = function () {
            filter = x[0];
            shown = 40;
            Array.prototype.forEach.call(chips.children, function (y) {
              y.setAttribute("aria-pressed", y === c);
            });
            draw();
          };
          chips.appendChild(c);
        });
      b.appendChild(chips);
      var list = mk("div", "jlist");
      b.appendChild(list);
      function days() {
        var set = {};
        Object.keys(app.data.notes).forEach(function (k) {
          set[k] = 1;
        });
        if (filter !== "notes")
          items.forEach(function (it) {
            if (filter !== "all" && it.id !== filter) return;
            Object.keys(it.log).forEach(function (k) {
              if (it.log[k] === "slip") set[k] = 1;
            });
            Object.keys(it.recovery).forEach(function (k) {
              set[k] = 1;
            });
          });
        return Object.keys(set).sort().reverse();
      }
      function draw() {
        list.innerHTML = "";
        var ks = days();
        if (!ks.length) {
          list.appendChild(
            ui.noteEl(
              filter === "notes"
                ? "No notes yet. Write one on the Today tab and it'll show up here."
                : "Nothing here yet. Notes, moods and slips will show up here as you log them."
            )
          );
          return;
        }
        ks.slice(0, shown).forEach(function (k, i) {
          list.appendChild(entry(k, i));
        });
        if (ks.length > shown) {
          var more = ui.btn("Show more", "ghost", function () {
            shown += 40;
            draw();
          });
          var f = mk("div", "foot");
          f.appendChild(more);
          list.appendChild(f);
        }
      }
      function entry(k, i) {
        var n = app.data.notes[k],
          e = mk("article", "jday");
        e.style.setProperty("--i", Math.min(i, 12));
        var h = mk("div", "jhead");
        h.appendChild(mk("b", null, ui.fmtD(k, { weekday: "long", month: "long", day: "numeric", year: "numeric" })));
        if (n && n.m) {
          var mf = mk("span", "jmood m" + n.m);
          mf.innerHTML = face(n.m) + "<span></span>";
          mf.lastChild.textContent = moodLabel(n.m);
          h.appendChild(mf);
        }
        e.appendChild(h);
        if (n && n.t.trim()) {
          var jn = mk("p", "jnote", n.t);
          jn.setAttribute("data-notr", "");
          e.appendChild(jn);
        }
        items.forEach(function (it) {
          if (filter !== "all" && filter !== "notes" && it.id !== filter) return;
          var v = it.log[k],
            r = it.recovery[k];
          if (v !== "slip" && !r) return;
          var line = mk("div", "jline"),
            parts = [];
          if (v === "slip") {
            parts.push(
              "slipped" +
                (it.slipAt[k]
                  ? " at " +
                    new Date(D.atTime(k, it.slipAt[k])).toLocaleTimeString(UP.i18n.loc(), {
                      hour: "numeric",
                      minute: "2-digit"
                    })
                  : "")
            );
            var sl = it.slips[k];
            if (sl)
              parts = parts.concat(
                sl.t.map(function (x) {
                  return UP.stats.label(C.TRIG, x);
                }),
                sl.c.map(function (x) {
                  return UP.stats.label(C.CTX, x);
                })
              );
          }
          line.appendChild(ui.nameEl("span", "pill sl", it.name));
          line.appendChild(mk("span", "lbl", parts.join(" · ")));
          e.appendChild(line);
          if (r && r.d) e.appendChild(mk("p", "jrec", "Next time: " + r.d));
          if (r && r.p) e.appendChild(mk("p", "jrec", "Plan: " + r.p));
        });
        var ed = ui.btn(n ? "Edit note" : "Add a note", "ghost sm", function () {
          var box = mk("section", "moodcard inline");
          e.replaceChild(box, ed);
          editor(box, k, { journal: false, title: "Note for this day" });
          var done = ui.btn("Done", "clean sm", function () {
            var p = e.parentNode;
            if (p) {
              p.replaceChild(entry(k, 0), e);
            }
          });
          box.appendChild(done);
          box.querySelector("textarea").focus();
        });
        e.appendChild(ed);
        return e;
      }
      draw();
    });
  }

  app.renderers.push(render);
  UP.mood = { editor: editor, openJournal: openJournal, face: face };
})();
