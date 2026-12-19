/* Tests for the date, streak, timer and range logic.
   Run with `npm test`, which repeats them in several time zones. */
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const D = require("../js/core/dates.js");
const M = require("../js/core/model.js");
const S = require("../js/core/stats.js");
const P = require("../js/core/pack.js");
const ST = require("../js/core/store.js");

const at = (k, t) => D.atTime(k, t || "12:00");
const log = (o) => Object.assign({}, o);

test("day keys survive daylight saving changes", () => {
  /* Israel springs forward on 2026-03-27, the US on 2026-03-08, both fall back in late Oct / early Nov */
  for (const k of ["2026-03-07", "2026-03-26", "2026-10-24", "2026-10-31"]) {
    assert.equal(D.addDays(k, 1), D.key(new Date(+k.slice(0, 4), +k.slice(5, 7) - 1, +k.slice(8) + 1)));
    assert.equal(D.diffDays(k, D.addDays(k, 3)), 3);
    assert.equal(D.addDays(D.addDays(k, 40), -40), k);
  }
  assert.equal(D.addDays("2026-12-31", 1), "2027-01-01");
  assert.equal(D.addDays("2028-02-28", 1), "2028-02-29");
});

test("elapsed counts whole days by the calendar, even across a clock change", () => {
  for (const [a, b] of [
    ["2026-03-26", "2026-03-28"],
    ["2026-03-07", "2026-03-09"],
    ["2026-10-24", "2026-10-26"],
    ["2026-10-31", "2026-11-02"]
  ]) {
    assert.equal(D.elapsed(D.atTime(a, "00:00"), D.atTime(b, "00:00")).days, 2, a + " to " + b);
    assert.equal(D.elapsed(D.atTime(a, "22:00"), D.atTime(b, "21:00")).days, 1);
    assert.equal(D.elapsed(D.atTime(a, "22:00"), D.atTime(b, "22:30")).days, 2);
  }
  const e = D.elapsed(D.atTime("2025-01-15", "08:00"), D.atTime("2026-03-17", "09:30"));
  assert.deepEqual([e.y, e.m, e.d, e.h, e.mi], [1, 2, 2, 1, 30]);
});

test("current streak counts from yesterday when today isn't logged yet", () => {
  const l = log({ "2026-05-01": "clean", "2026-05-02": "clean", "2026-05-03": "clean" });
  assert.equal(S.streak(l, "2026-05-04").cur, 3);
  assert.equal(S.streak(l, "2026-05-03").cur, 3);
  assert.equal(S.streak(Object.assign({ "2026-05-04": "slip" }, l), "2026-05-04").cur, 0);
  assert.equal(S.streak(l, "2026-05-05").cur, 0, "a missing day breaks the streak");
  assert.equal(S.streak(l, "2026-05-05").best, 3);
});

test("streaks run straight through a daylight saving change", () => {
  const l = {};
  for (let k = "2026-03-20"; k <= "2026-04-05"; k = D.addDays(k, 1)) l[k] = "clean";
  const s = S.streak(l, "2026-04-05");
  assert.equal(s.cur, 17);
  assert.equal(s.best, 17);
  assert.equal(s.total, 17);
});

test("a new addiction started in the past counts those days as clean, and today waits for a check-in", () => {
  const now = at("2026-06-10", "15:00");
  const it = M.normalizeItem(M.freshItem("Test", "general", D.atTime("2026-06-03", "09:00"), now), now);
  assert.equal(Object.keys(it.log).length, 7); /* the 3rd to the 9th */
  assert.equal(it.log["2026-06-10"], undefined);
  assert.equal(S.streak(it.log, "2026-06-10").cur, 7);
  assert.equal(D.elapsed(it.since, now).days, 7);
});

test("unlogged days are filled in as clean when the app catches up, so the streak matches the timer", () => {
  const t0 = at("2026-06-01", "10:00");
  const it = M.normalizeItem(M.freshItem("X", "general", t0, t0), t0);
  const later = at("2026-06-08", "20:00");
  M.catchUp(it, later);
  assert.equal(S.streak(it.log, "2026-06-08").cur, 7);
  assert.equal(D.elapsed(it.since, later).days, 7);
});

test("a day cleared by hand isn't filled in again", () => {
  const t0 = at("2026-06-01", "10:00"),
    now = at("2026-06-10");
  const it = M.normalizeItem(M.freshItem("X", "general", t0, now), now);
  M.setLog(it, "2026-06-05", null, null, now);
  M.catchUp(it, now);
  M.catchUp(it, at("2026-06-11"));
  assert.equal(it.log["2026-06-05"], undefined);
  assert.equal(it.log["2026-06-10"], "clean");
});

test("a slip today restarts the timer at the time it happened", () => {
  const now = at("2026-06-10", "18:00");
  const it = M.normalizeItem(M.freshItem("X", "general", at("2026-06-01"), now), now);
  M.setLog(it, "2026-06-10", "slip", "14:30", now);
  assert.equal(it.since, D.atTime("2026-06-10", "14:30"));
  M.setLog(it, "2026-06-10", "slip", "23:00", now); /* in the future: becomes now */
  assert.equal(it.since, now);
  M.setLog(it, "2026-06-10", "clean", null, now);
  assert.equal(it.slipAt["2026-06-10"], undefined);
  assert.equal(it.since, it.start);
});

test("a slip on a past day without a time restarts the timer at the next midnight; with a time, at that time", () => {
  const now = at("2026-06-10", "18:00");
  const it = M.normalizeItem(M.freshItem("X", "general", at("2026-06-01"), now), now);
  M.setLog(it, "2026-06-07", "slip", null, now);
  assert.equal(it.since, D.atTime("2026-06-08", "00:00"));
  assert.ok(M.setSlipTime(it, "2026-06-07", "21:15", now));
  assert.equal(it.since, D.atTime("2026-06-07", "21:15"));
  assert.equal(it.slips["2026-06-07"].w, "evening");
  assert.equal(M.setSlipTime(it, "2026-06-10", "10:00", now), false, "only slips get a time");
  M.setLog(it, "2026-06-10", "slip", null, now);
  assert.equal(M.setSlipTime(it, "2026-06-10", "19:00", now), false, "not in the future");
});

test("a slip today keeps its time: clearing it is refused instead of moving the timer to now", () => {
  const now = at("2026-06-10", "15:00");
  const it = M.normalizeItem(M.freshItem("X", "general", at("2026-06-01"), now), now);
  M.setLog(it, "2026-06-10", "slip", "09:00", now);
  assert.equal(M.setSlipTime(it, "2026-06-10", "", now), false);
  assert.equal(it.slipAt["2026-06-10"], "09:00");
  assert.equal(it.since, D.atTime("2026-06-10", "09:00"));
  /* recomputing never invents a time on its own */
  delete it.slipAt["2026-06-10"];
  M.recomputeSince(it, now);
  assert.equal(it.slipAt["2026-06-10"], undefined);
  /* but loading data with an untimed slip today still gives it one, once */
  const back = M.normalizeItem(JSON.parse(JSON.stringify(it)), now);
  assert.equal(back.slipAt["2026-06-10"], "15:00");
});

test("moving the start later clears every logged day before it; earlier fills them in", () => {
  const now = at("2026-06-20");
  const it = M.normalizeItem(M.freshItem("X", "general", at("2026-06-01"), now), now);
  M.setLog(it, "2026-06-03", "slip", null, now);
  let r = M.setStart(it, at("2026-06-10"), now);
  assert.equal(r.cleared, 8); /* the 1st to the 9th except the slip on the 3rd */
  assert.equal(r.slips, 1, "the slip before the new start goes too");
  assert.equal(it.log["2026-06-05"], undefined);
  assert.equal(it.log["2026-06-03"], undefined);
  assert.equal(it.slipAt["2026-06-03"], undefined);
  assert.equal(S.analyze(it, "2026-06-20").clean, 10);
  r = M.setStart(it, at("2026-05-28"), now);
  assert.equal(r.filled, 13); /* the 28th to the 9th */
  assert.equal(it.log["2026-05-28"], "clean");
});

test("range checks catch mistakes and count overwritten days", () => {
  const now = at("2026-06-20");
  const it = M.normalizeItem(M.freshItem("X", "general", at("2026-06-15"), now), now);
  assert.equal(M.checkRange(it, "", "2026-06-01", "clean", now).error, "missing");
  assert.equal(M.checkRange(it, "2026-06-10", "2026-06-01", "clean", now).error, "order");
  assert.equal(M.checkRange(it, "2026-06-10", "2026-06-21", "clean", now).error, "future");
  assert.equal(M.checkRange(it, "2020-01-01", "2026-06-01", "clean", now).error, "long");
  const r = M.checkRange(it, "2026-06-10", "2026-06-17", "slip", now);
  assert.equal(r.keys.length, 8);
  assert.equal(r.changes, 3); /* 15th, 16th, 17th were clean */
  M.applyRange(it, r.keys, "slip", now);
  assert.equal(it.since, D.atTime("2026-06-18", "00:00"));
});

test("older saved data migrates: resetAt becomes a slip time, and only the current run's gaps are filled", () => {
  const now = at("2026-06-10", "12:00");
  const old = {
    v: 4,
    mode: "dark",
    accent: "sky",
    items: [
      {
        id: "a1",
        name: "Old",
        start: at("2026-05-01"),
        focus: "porn",
        log: { "2026-05-01": "clean", "2026-05-04": "clean", "2026-06-05": "slip", "2026-06-07": "clean" },
        resetAt: D.atTime("2026-06-05", "22:10"),
        picked: ["respect", "nope"]
      }
    ],
    sel: "a1"
  };
  const d = ST.fromStored(old, now);
  const it = d.items[0];
  assert.equal(d.s.mode, "dark");
  assert.equal(d.s.accent, "sky");
  assert.equal(it.slipAt["2026-06-05"], "22:10");
  assert.equal(it.since, D.atTime("2026-06-05", "22:10"));
  assert.equal(it.log["2026-05-02"], undefined, "older gaps stay as logged");
  assert.equal(it.log["2026-06-06"], "clean");
  assert.equal(it.log["2026-06-09"], "clean");
  assert.deepEqual(it.picked, ["respect"]);
  /* loading again changes nothing */
  const again = ST.fromStored(JSON.parse(JSON.stringify(ST.toStored(d, true))), now);
  assert.deepEqual(again.items[0].log, it.log);
});

test("the very first single-habit format still imports", () => {
  const now = at("2026-06-10");
  const d = ST.fromStored(
    { log: { "2026-06-01": "clean", "2026-06-02": "slip" }, reasons: "my why", focus: "alcohol" },
    now
  );
  assert.equal(d.items.length, 1);
  assert.equal(d.items[0].name, "Alcohol");
  assert.equal(d.items[0].reasons, "my why");
  assert.equal(d.items[0].log["2026-06-02"], "slip");
});

test("urges: logging, undo and insights", () => {
  const now = at("2026-06-10", "21:00");
  const it = M.normalizeItem(M.freshItem("X", "general", at("2026-06-01"), now), now);
  M.addUrge(it, D.atTime("2026-06-10", "21:00"), { b: 8, a: 3, g: "stress" });
  M.addUrge(it, D.atTime("2026-06-10", "22:00"), { g: "stress" });
  M.addUrge(it, D.atTime("2026-06-10", "08:00"), { g: "boredom" });
  assert.equal(M.urgesOn(it, "2026-06-10"), 3);
  const u = S.urgeInsights(it);
  assert.equal(u.n, 3);
  assert.equal(u.when.find((x) => x.id === "evening").n, 2);
  assert.equal(u.trig[0].id, "stress");
  assert.ok(u.lines[0].indexOf("evening") > 0);
  assert.equal(S.fade(it).n, 1);
  assert.equal(M.undoUrge(it, now), 2);
});

test("urges can be added to an earlier day, with or without a time", () => {
  const now = at("2026-06-10", "18:00");
  const it = M.normalizeItem(M.freshItem("X", "general", at("2026-06-01"), now), now);
  assert.equal(M.addUrge(it, now, { day: "2026-06-08", time: "22:30" }), 1);
  assert.equal(it.urgeLog[0].t, D.atTime("2026-06-08", "22:30"));
  assert.equal(M.addUrge(it, now, { day: "2026-06-08" }), 2);
  assert.equal(it.urgeLog[1].t, undefined, "no made-up time for an earlier day");
  assert.equal(M.addUrge(it, now, { day: "2026-06-11" }), -1, "not in the future");
  assert.equal(M.addUrge(it, now, { time: "19:00" }), -1, "not later today");
  assert.equal(M.addUrge(it, now, { time: "07:15" }), 1);
  assert.equal(it.urgeLog[2].t, D.atTime("2026-06-10", "07:15"));
  assert.equal(M.undoUrge(it, now, "2026-06-08"), 1);
  assert.equal(M.urgesOn(it, "2026-06-10"), 1, "undo only touches the day it's given");
});

test("achievement dates come from the log", () => {
  const it = M.freshItem("X", "general", at("2026-01-01"), at("2026-01-01"));
  for (let k = "2026-01-01"; k <= "2026-01-10"; k = D.addDays(k, 1)) it.log[k] = "clean";
  const A = S.analyze(it, "2026-01-10");
  assert.equal(A.dates.streak7, "2026-01-07");
  assert.equal(A.dates.total10, "2026-01-10");
  assert.equal(A.dates.first, "2026-01-01");
  const r = S.unlocked(it, A, { themed: true }, "2026-01-10");
  assert.ok(r.U.streak3 && r.U.themed && !r.U.streak14);
});

test("money and time saved", () => {
  const it = M.freshItem("X", "nicotine", at("2026-01-01"));
  it.cost = { d: 12.5, m: 30 };
  assert.deepEqual(S.saved(it, 10), { money: 125, minutes: 300, has: true });
});

test("share and transfer links round-trip", async () => {
  const now = at("2026-06-10");
  const it = M.normalizeItem(M.freshItem("Smoking", "nicotine", at("2026-05-20"), now), now);
  M.setLog(it, "2026-05-25", "slip", "13:00", now);
  const pl = P.packLog(it.log);
  assert.deepEqual(P.unpackLog(pl.s, pl.l), it.log);
  const data = {
    s: M.normalizeSettings({ mode: "dark", lang: "he", risk: true, autoBackup: false, recapOn: false }),
    items: [it],
    sel: it.id,
    notes: { "2026-06-09": { m: 4, t: "ok" } },
    pledges: { "2026-06-09": 1 }
  };
  const str = await P.pack(P.transferObj(data));
  const back = P.readTransfer(await P.unpack(str), now);
  const d2 = ST.fromStored(
    Object.assign({}, back.s, { items: back.items, notes: back.notes, pledges: back.pledges, sel: back.sel }),
    now
  );
  assert.deepEqual(d2.items[0].log, it.log);
  assert.equal(d2.items[0].slipAt["2026-05-25"], "13:00");
  assert.equal(d2.s.lang, "he", "language moves with the transfer");
  assert.equal(d2.s.risk, true);
  assert.equal(d2.s.autoBackup, false);
  assert.equal(d2.s.recapOn, false);
  assert.equal(d2.notes["2026-06-09"].t, "ok");
  assert.equal(d2.s.mode, "dark");
  const sh = P.shareObj(data, "2026-06-10");
  assert.equal(sh.a[0].n, "Smoking");
  assert.equal(S.summ(P.unpackLog(sh.a[0].ls, sh.a[0].ll), "2026-06-10").slip, 1);
});

test("protected backups and links: right passphrase opens, wrong one is refused", async () => {
  const now = at("2026-06-10");
  const it = M.normalizeItem(M.freshItem("Smoking", "nicotine", at("2026-05-20"), now), now);
  const backup = ST.exportObj({ s: M.normalizeSettings({}), items: [it], sel: it.id, notes: {}, pledges: {} });
  const sealed = await P.seal(backup, "correct horse");
  assert.ok(P.isSealed(sealed));
  assert.ok(!JSON.stringify(sealed).includes("Smoking"), "nothing readable inside");
  assert.deepEqual(await P.unseal(sealed, "correct horse"), backup);
  await assert.rejects(P.unseal(sealed, "wrong horse"), /wrong/);
  const tampered = Object.assign({}, sealed, { data: sealed.data.slice(0, -4) + "AAAA" });
  await assert.rejects(P.unseal(tampered, "correct horse"), /wrong/);

  const packed = await P.pack(
    P.transferObj({ s: M.normalizeSettings({}), items: [it], sel: it.id, notes: {}, pledges: {} })
  );
  const link = await P.sealLink(packed, "pass phrase");
  assert.match(link, /^[A-Za-z0-9_-]+$/, "safe to put in a link");
  assert.equal(await P.openLink(link, "pass phrase"), packed);
  await assert.rejects(P.openLink(link, "nope"), /wrong/);
});

test("notes and pledges", () => {
  const notes = {};
  M.setNote(notes, "2026-06-10", 4, undefined);
  M.setNote(notes, "2026-06-10", undefined, "Good day");
  assert.deepEqual(notes["2026-06-10"], { m: 4, t: "Good day" });
  M.setNote(notes, "2026-06-10", 0, "  ");
  assert.equal(notes["2026-06-10"], undefined);
  const p = { "2026-06-08": 1, "2026-06-09": 1 };
  assert.equal(M.pledgeRun(p, at("2026-06-10")), 2);
  p["2026-06-10"] = 1;
  assert.equal(M.pledgeRun(p, at("2026-06-10")), 3);
  assert.equal(M.pledgeRun(p, at("2026-06-12")), 0);
});

test("if-then plans: only known triggers are kept, trimmed and saved in backups", () => {
  const it = M.freshItem("Test", "general", at("2026-05-01"), at("2026-05-02"));
  assert.equal(M.setPlan(it, "stress", "  go for a walk  "), true);
  assert.equal(M.setPlan(it, "nonsense", "x"), false);
  assert.equal(it.plans.stress, "go for a walk");
  const back = ST.fromStored(
    ST.exportObj({ s: M.normalizeSettings({}), lock: null, items: [it], sel: it.id, notes: {}, pledges: {} }),
    at("2026-05-02")
  );
  assert.equal(back.items[0].plans.stress, "go for a walk");
  M.setPlan(it, "stress", "");
  assert.deepEqual(it.plans, {});
});

test("new settings are normalised and old data still loads", () => {
  const s = M.normalizeSettings({ lang: "he", risk: 1, autoBackup: false, recapSeen: "2026-05-03" });
  assert.equal(s.lang, "he");
  assert.equal(s.risk, true);
  assert.equal(s.autoBackup, false);
  assert.equal(s.recapSeen, "2026-05-03");
  const d = M.normalizeSettings({ lang: "../etc", recapSeen: "x" });
  assert.equal(d.lang, "auto");
  assert.equal(d.risk, false);
  assert.equal(d.autoBackup, true);
  assert.equal(d.recapSeen, "");
});

test("risk window needs enough events, finds the peak hour and only names a weekday that stands out", () => {
  const now = at("2026-05-20");
  const it = M.freshItem("Test", "general", at("2026-04-01"), now);
  assert.equal(S.riskWindow(it, now), null);
  /* six urges at 21:xx on Fridays */
  ["2026-04-03", "2026-04-10", "2026-04-17", "2026-04-24", "2026-05-01", "2026-05-08"].forEach((k, i) =>
    M.addUrge(it, new Date(2026, +k.slice(5, 7) - 1, +k.slice(8), 21, 5 + i).getTime())
  );
  const w = S.riskWindow(it, now);
  assert.equal(w.hour, 21);
  assert.equal(w.dow, 5);
  assert.equal(w.n, 6);
  assert.equal(S.inRisk(w, new Date(2026, 4, 15, 20, 45)), true); /* a Friday, 15 min inside the lead-in */
  assert.equal(S.inRisk(w, new Date(2026, 4, 15, 20, 10)), false); /* too early */
  assert.equal(S.inRisk(w, new Date(2026, 4, 15, 22, 10)), false); /* after the window */
  assert.equal(S.inRisk(w, new Date(2026, 4, 14, 21, 30)), false); /* a Thursday */
  /* spread over different days and times: no pattern */
  const it2 = M.freshItem("Test", "general", at("2026-04-01"), at("2026-05-20"));
  [1, 4, 8, 12, 16, 20].forEach((h, i) => M.addUrge(it2, new Date(2026, 3, 2 + i, h, 0).getTime()));
  assert.equal(S.riskWindow(it2, now), null);
});

test("risk window favours recent events and forgets old ones", () => {
  const now = at("2026-12-01");
  const it = M.freshItem("Test", "general", at("2026-01-01"), now);
  /* a strong old pattern at 08:00 in January... */
  for (let d = 1; d <= 8; d++) M.addUrge(it, new Date(2026, 0, d * 2, 8, 0).getTime());
  assert.equal(S.riskWindow(it, now), null, "events older than 180 days are ignored");
  /* ...three events at 08:00 in August, and five recent ones at 22:00 */
  for (let d = 1; d <= 3; d++) M.addUrge(it, new Date(2026, 7, d * 3, 8, 0).getTime());
  for (let d = 1; d <= 5; d++) M.addUrge(it, new Date(2026, 10, 20 + d, 22, 0).getTime());
  const w = S.riskWindow(it, now);
  assert.equal(w.hour, 22, "the recent evening pattern wins");
  assert.equal(w.n, 8);
});

test("weekly recap counts the last 7 days against the 7 before", () => {
  const now = at("2026-05-20");
  const it = M.freshItem("Test", "general", at("2026-05-01"), now);
  for (let i = 0; i < 14; i++) it.log[D.addDays("2026-05-07", i)] = i === 9 ? "slip" : "clean";
  it.urges["2026-05-19"] = 2;
  it.urges["2026-05-10"] = 5;
  const notes = { "2026-05-19": { m: 4, t: "" }, "2026-05-18": { m: 2, t: "" } };
  const w = S.weekly({ items: [it], notes }, "2026-05-20");
  assert.equal(w.clean, 6);
  assert.equal(w.slip, 1);
  assert.equal(w.urges, 2);
  assert.equal(w.prevClean, 7);
  assert.equal(w.prevSlip, 0);
  assert.equal(w.mood, 3);
  assert.equal(w.moodN, 2);
  assert.equal(w.days.length, 7);
  assert.equal(w.days[6], "2026-05-20");
});

test("slip patterns: weekday, mood and early-streak links, only when clear", () => {
  const now = at("2026-07-31", "20:00");
  const it = M.normalizeItem(M.freshItem("X", "general", at("2026-06-01"), now), now);
  M.catchUp(it, now);
  const notes = {};
  /* not enough yet: two slips */
  M.setLog(it, "2026-06-07", "slip", "21:00", now);
  M.setLog(it, "2026-06-14", "slip", "21:00", now);
  assert.equal(S.slipPatterns(it, notes, "2026-07-31").ready, false);
  /* slips on Sundays (7th, 14th, 21st, 28th of June; 5th, 12th of July), low mood the day before */
  ["2026-06-21", "2026-06-28", "2026-07-05", "2026-07-12"].forEach((k) => M.setLog(it, k, "slip", "21:00", now));
  ["2026-06-06", "2026-06-13", "2026-06-20", "2026-06-27", "2026-07-04", "2026-07-11"].forEach((k) =>
    M.setNote(notes, k, 2)
  );
  ["2026-06-10", "2026-06-17", "2026-06-24", "2026-07-01", "2026-07-08"].forEach((k) => M.setNote(notes, k, 4));
  const P = S.slipPatterns(it, notes, "2026-07-31");
  assert.ok(P.ready);
  const ids = P.list.map((x) => x.id);
  assert.ok(ids.includes("dow"), "Sunday stands out");
  assert.match(P.list.find((x) => x.id === "dow").text, /^Sunday is your hardest day: you slipped on \d+% of them/);
  assert.ok(ids.includes("moodBefore"), "low mood the day before goes with slips");
  assert.ok(!ids.includes("chain"), "slips weren't back to back");
  assert.ok(P.list.length <= 4);
  /* evenly spread slips with no mood: no weekday or mood link, but the
     person was always clean the day after a slip */
  const it2 = M.normalizeItem(M.freshItem("Y", "general", at("2026-06-01"), now), now);
  M.catchUp(it2, now);
  ["2026-06-03", "2026-06-11", "2026-06-19", "2026-06-27", "2026-07-06", "2026-07-14", "2026-07-22"].forEach((k) =>
    M.setLog(it2, k, "slip", "12:00", now)
  );
  assert.deepEqual(
    S.slipPatterns(it2, {}, "2026-07-31").list.map((x) => x.id),
    ["bounce"]
  );
});

test("cut down: counts within the limit are clean days, over it a slip, and the limit tapers", () => {
  const now = at("2026-06-10", "18:00");
  const it = M.normalizeItem(M.freshItem("Smoking", "nicotine", at("2026-06-01"), now), now);
  M.setCut(it, { limit: 5, every: 7, floor: 2 }, now);
  assert.equal(it.cut.from, "2026-06-10");
  assert.equal(M.limitOn(it, "2026-06-10"), 5);
  assert.equal(M.limitOn(it, "2026-06-16"), 5);
  assert.equal(M.limitOn(it, "2026-06-17"), 4, "one lower after 7 days");
  assert.equal(M.limitOn(it, "2026-07-30"), 2, "never below the floor");
  assert.deepEqual(M.nextDrop(it, "2026-06-12"), { day: "2026-06-17", limit: 4 });

  M.setCount(it, "2026-06-10", 3, at("2026-06-10", "12:00"));
  assert.equal(it.log["2026-06-10"], "clean");
  assert.equal(M.countOn(it, "2026-06-10"), 3);
  M.setCount(it, "2026-06-10", 6, at("2026-06-10", "17:30"));
  assert.equal(it.log["2026-06-10"], "slip", "over the limit");
  assert.equal(it.slipAt["2026-06-10"], "17:30");
  assert.equal(it.since, at("2026-06-10", "17:30"));
  M.setCount(it, "2026-06-10", 5, now);
  assert.equal(it.log["2026-06-10"], "clean", "back within the limit");
  assert.equal(it.slipAt["2026-06-10"], undefined);

  /* a day counted under an older limit keeps it */
  M.setCount(it, "2026-06-09", 5, now);
  M.setCut(it, { limit: 3, every: 0, floor: 0 }, now);
  assert.equal(M.limitOn(it, "2026-06-09"), 5);
  assert.equal(it.log["2026-06-09"], "clean");
  assert.equal(it.log["2026-06-10"], "slip", "today follows the new, lower limit");

  /* survives a save and load; clearing a day drops its count */
  const back = M.normalizeItem(JSON.parse(JSON.stringify(it)), now);
  assert.deepEqual(back.cut, it.cut);
  assert.equal(M.countOn(back, "2026-06-10"), 5);
  M.setLog(back, "2026-06-10", null, null, now);
  assert.equal(M.countOn(back, "2026-06-10"), 0);
  /* back to quitting */
  M.setCut(back, null, now);
  assert.equal(back.cut, null);
  assert.equal(M.limitOn(back, "2026-06-10"), null);
});

const CH = require("../js/core/challenges.js");

test("challenges: progress from what's logged, finishing, deadlines", () => {
  const now = at("2026-06-20", "20:00");
  const it = M.normalizeItem(M.freshItem("X", "general", at("2026-06-01"), now), now);
  M.catchUp(it, now);
  const data = { items: [it], notes: {}, pledges: {}, ch: CH.normalize({}) };
  const def7 = CH.find(data.ch, "clean7");
  const j = CH.join(data.ch, def7, it.id, "2026-06-15");
  /* days before joining don't count; today counts once logged */
  assert.equal(CH.progress(j, def7, data, "2026-06-20").n, 5, "15th to 19th");
  M.setLog(it, "2026-06-20", "clean", null, now);
  assert.equal(CH.progress(j, def7, data, "2026-06-20").n, 6);
  M.setLog(it, "2026-06-20", "slip", "19:00", now);
  assert.equal(CH.progress(j, def7, data, "2026-06-20").n, 0, "a slip restarts the count");
  M.setLog(it, "2026-06-20", "clean", null, now);
  assert.equal(CH.settle(data.ch, data, "2026-06-21").length, 0, "the 21st isn't logged yet");
  M.setLog(it, "2026-06-21", "clean", null, at("2026-06-21", "21:00"));
  assert.equal(CH.settle(data.ch, data, "2026-06-21").length, 1, "the 15th to the 21st makes 7");
  assert.equal(j.done, "2026-06-21");
  assert.ok(
    CH.available(data.ch, "2026-06-21").some((d) => d.id === "clean7"),
    "a finished challenge can be joined again"
  );

  /* urges within a window */
  const du = CH.find(data.ch, "urges10");
  const ju = CH.join(data.ch, du, "", "2026-06-01");
  for (let i = 0; i < 4; i++) M.addUrge(it, at("2026-06-05", "10:00"));
  M.addUrge(it, at("2026-06-16", "10:00")); /* after the 14-day window */
  const pu = CH.progress(ju, du, data, "2026-06-20");
  assert.equal(pu.n, 4);
  assert.equal(pu.ended, true);
  assert.equal(pu.deadline, "2026-06-14");
});

test("challenges: the website list is checked field by field", () => {
  const list = CH.readFeed({
    v: 1,
    challenges: [
      {
        id: "jan",
        kind: "clean",
        target: 21,
        title: "Fresh start",
        desc: "x",
        starts: "2026-12-26",
        ends: "2027-01-31"
      },
      { id: "BAD ID", kind: "clean", target: 5, title: "No" },
      { id: "nokind", kind: "hack", target: 5, title: "No" },
      { id: "zero", kind: "urges", target: 0, title: "No" },
      { id: "jan", kind: "clean", target: 3, title: "Duplicate" },
      { id: "tr", kind: "journal", target: 3, days: 7, title: "T", tr: { he: { title: "ט" }, xx1: { title: "no" } } }
    ]
  });
  assert.deepEqual(
    list.map((d) => d.id),
    ["f_jan", "f_tr"]
  );
  assert.deepEqual(Object.keys(list[1].tr), ["he"]);
  assert.deepEqual(CH.readFeed({ v: 2, challenges: [] }), []);
  const ch = CH.normalize({ feed: { at: 5, list } });
  assert.equal(ch.feed.list.length, 2, "a saved list survives a reload");
  assert.equal(
    CH.available(ch, "2026-12-20").some((d) => d.id === "f_jan"),
    false,
    "not before it starts"
  );
  assert.equal(
    CH.available(ch, "2027-01-02").some((d) => d.id === "f_jan"),
    true
  );
  /* joined website challenges keep a copy, so they still work if the list changes */
  const j = CH.join(ch, list[0], "abc", "2027-01-02");
  const back = CH.normalize(JSON.parse(JSON.stringify({ joined: ch.joined })));
  assert.equal(CH.find(back, j.id).title, "Fresh start");
  /* and they travel with backups */
  const d = ST.fromStored({ items: [], ch: { joined: ch.joined } });
  assert.equal(d.ch.joined[0].id, "f_jan");
});
