import test from "node:test";
import assert from "node:assert/strict";
import { LADDERS, LEGACY, SESSIONS, WEEKS, benchmarkResults, blockSeconds, buildSession, doneInWeek, entryTitle, logEntry, migrateState, nextSession, readyToLevelUp, segmentAt, segments } from "../program.mjs";
import { validateSession } from "../netlify/functions/_gamification.mjs";

const every = (fn) => { for (let w = 1; w <= WEEKS; w++) for (const c of Object.keys(SESSIONS)) fn(buildSession(c, w), c, w); };
const complete = (session) => Object.fromEntries(session.items.flatMap((it, i) => Array.from({ length: it.sets }, (_, j) => [`${i}-${j}`, true])));

test("session codes stay A-D so older open tabs never drop and delete synced sessions", () => {
  assert.deepEqual(Object.keys(SESSIONS), Object.keys(LEGACY));
});

test("week 1 matches the agreed program", () => {
  const names = (c) => buildSession(c, 1).items.slice(1).map((i) => `${i.name}: ${i.sets} x ${i.target}`);
  assert.deepEqual(names("A"), ["Turkish get-up: 5 x 5 reps, switching arms", "Slow push-up, feet on a chair: 5 x 8 reps", "Slow one-arm row: 4 x 10 per side", "Split squat, back foot raised: 4 x 8 per leg", "Strict pull-up: 3 x 6 reps"]);
  assert.equal(blockSeconds(buildSession("B", 1).items[1]), 10 * 60 - 15);
  assert.match(buildSession("B", 1).items[2].target, /8 minutes, 15s on and 15s off/);
  assert.match(buildSession("C", 1).items[1].target, /4 rounds of 5 minutes/);
  assert.match(buildSession("B", 1).items[3].target, /6 minutes, 15s on and 15s off/);
});

test("every session is at least 30 minutes, and hard work drops in lighter weeks", () => {
  every((s, c, w) => assert.ok(s.minutes >= 30 && s.minutes < 60, `${c}${w} is ${s.minutes} minutes`));
  const hard = (w) => { const { pips, minutes } = buildSession("C", w).items[1].timer; return pips * minutes; };
  for (const w of [4, 8, 12]) assert.ok(hard(w) < hard(w - 1) * 0.7);
});

test("pull-ups are optional: skipping them still finishes the session", () => {
  every((s) => assert.ok(s.items.filter((i) => /pull-up/i.test(i.name)).every((i) => i.optional)));
  const session = buildSession("A", 1), checked = complete(session), base = { results: {}, elapsedBefore: 1, program: { cycle: 1, levels: {} } };
  const all = logEntry(session, { ...base, checked }, { id: "x" });
  assert.equal(all.completed, all.total);
  for (let j = 0; j < 3; j++) delete checked[`5-${j}`];
  const skipped = logEntry(session, { ...base, checked }, { id: "x" });
  assert.equal(skipped.completed, skipped.total); assert.equal(skipped.total, session.sets);
  assert.ok(!skipped.exerciseLog.some((e) => /pull-up/i.test(e.name)));
});

test("every fourth week is lighter and has the snatch test", () => {
  for (const w of [4, 8, 12]) {
    assert.ok(buildSession("A", w).sets < buildSession("A", w - 1).sets);
    assert.ok(buildSession("B", w).items.some((i) => i.test === "snatch10"));
  }
  assert.ok(!buildSession("B", 5).items.some((i) => i.test));
});

test("every timed block ticks each of its sets once, and can resume part way", () => {
  every((s) => s.items.forEach((it) => {
    assert.deepEqual(segments(it).filter((x) => x.pip !== undefined).map((x) => x.pip), Array.from({ length: it.sets }, (_, i) => i));
    assert.deepEqual(segments(it, [it.sets - 1]).filter((x) => x.pip !== undefined).map((x) => x.pip), [it.sets - 1]);
  }));
});

test("the clock runs sets of reps: both sides, rests between sets, none after the last", () => {
  const row = buildSession("A", 1).items[3], list = segments(row);
  assert.deepEqual(list.slice(1, 5).map((x) => [x.k, x.set, x.pip]), [["work", 0, undefined], ["work", 0, 0], ["rest", 1, undefined], ["work", 1, undefined]]);
  assert.equal(list.at(-1).k, "work"); assert.equal(list.filter((x) => x.k === "rest").length, row.sets - 1);
  assert.deepEqual(segments(row, [1, 3]).filter((x) => x.pip !== undefined).map((x) => x.pip), [1, 3]);
});

test("segmentAt finds the running segment and the end", () => {
  const list = [{ s: 10 }, { s: 15 }];
  assert.deepEqual(segmentAt(list, 12), { i: 1, left: 13, done: false });
  assert.equal(segmentAt(list, 25).done, true);
});

test("snatch pace follows the last test score", () => {
  const pace = (snatch10) => buildSession("B", 5, { bench: { snatch10 } }).items[1].timer.per;
  assert.ok(pace(240) > pace(140));
});

test("every full session passes the server's checks and keeps its week", () => {
  every((session, code, week) => {
    const state = { checked: complete(session), results: { snatch10: 260 }, elapsedBefore: session.minutes * 60000, program: { week, cycle: 1, levels: {} } };
    const entry = logEntry(session, state, { id: "x" });
    const check = validateSession({ type: "workout", completed: entry.finished, durationSeconds: entry.ms / 1000, completedSets: entry.completed, totalSets: entry.total, reps: entry.kettlebellReps, completedAt: entry.createdAt });
    assert.equal(check.eligible, true, `${code}${week} ${entry.kettlebellReps}`);
    assert.equal(entry.day, code);
  });
});

test("old history survives the upgrade and keeps its old names", () => {
  const old = { day: "A", history: [{ cloudId: "1", date: "2026-12-01", day: "C", ms: 1, completed: 3, total: 18 }], checked: {}, selected: 4 };
  const s = migrateState(old);
  assert.deepEqual(s.history, old.history);
  assert.equal(entryTitle(s.history[0]), "Conditioning");
  assert.equal(s.day, "A"); assert.equal(s.program.week, 1); assert.equal(s.selected, 0);
  assert.equal(doneInWeek(s.history, 1, 1).size, 0);
  assert.deepEqual(migrateState(s), s);
});

test("a session left open on the old site is saved, not lost", () => {
  const now = Date.parse("2026-12-31T10:00:00Z");
  const s = migrateState({ day: "A", startedAt: now - 1200000, runSince: now - 1200000, elapsedBefore: 0, checked: { "1-0": true, "1-1": true, "0-0": false }, history: [] }, { now, id: () => "id" });
  assert.equal(s.history.length, 1);
  assert.equal(s.history[0].completed, 2); assert.equal(s.history[0].kettlebellReps, 20); assert.equal(s.history[0].ms, 1200000);
  assert.equal(s.startedAt, null);
});

test("the next session follows what is done this week, and a new device picks up the week", () => {
  const done = (day) => ({ program: 2, cycle: 1, week: 3, day, completed: 5, createdAt: "2026-12-30T00:00:00Z", levels: { push: 3 } });
  assert.equal(nextSession([done("A")], { week: 3, cycle: 1 }), "B");
  const s = migrateState({ history: [done("A")] });
  assert.equal(s.program.week, 3); assert.equal(s.program.levels.push, 3);
});

test("a harder version is offered only when every set was done", () => {
  const session = buildSession("A", 1), checked = complete(session);
  assert.equal(readyToLevelUp(session, { checked }).length, 5);
  delete checked["2-4"];
  assert.ok(!readyToLevelUp(session, { checked }).some((u) => u.ladder === "push"));
  const top = buildSession("A", 1, { levels: { push: LADDERS.push.levels.length } });
  assert.ok(!readyToLevelUp(top, { checked: complete(top) }).some((u) => u.ladder === "push"));
});

test("test scores are read back from history in date order", () => {
  const h = (date, v) => ({ date, benchmarks: { snatch10: v } });
  const r = benchmarkResults([h("2027-02-01", 190), h("2027-01-01", 170), h("2027-03-01", 185)]).snatch10;
  assert.equal(r.first.value, 170); assert.equal(r.latest.value, 185); assert.equal(r.best.value, 190);
});
