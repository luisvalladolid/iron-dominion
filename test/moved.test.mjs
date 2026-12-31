import test from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import { readFileSync } from "node:fs";
import { migrateState } from "../program.mjs";

const code = readFileSync(new URL("../moved.js", import.meta.url), "utf8");
const T = "iron_dominion_training_v1", O = "iron_dominion_history_owner_v1", OLD = "https://iron-dominion.netlify.app/";
const pack = (data) => "#moved=" + Buffer.from(JSON.stringify({ v: 1, data })).toString("base64url");
function visit(store, hash, referrer = OLD) {
  const location = { hash, pathname: "/rounds", search: "?a=1" }; let url = null;
  vm.runInNewContext(code, {
    location, document: { referrer }, history: { state: null, replaceState: (_, __, u) => { url = u; } }, console: { warn() {} }, URL, TextDecoder, Uint8Array, atob,
    localStorage: { getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); } },
  });
  return url;
}
const entry = (n, more = {}) => ({ cloudId: `c${n}`, date: `2026-12-${n}`, createdAt: `2026-12-${n}T01:00:00Z`, day: "A", ms: n * 1000, completed: 3, total: 9, ...more });
const state = (history, more = {}) => JSON.stringify({ v: 2, day: "A", program: { week: 3, cycle: 1, levels: {} }, checked: {}, results: {}, history, ...more });
const dates = (store) => JSON.parse(store[T]).history.map((h) => h.date.slice(-2)).join();

test("a first visit takes everything over, accents included, and cleans the address", () => {
  const s = {}, url = visit(s, pack({ [T]: state([entry(20, { note: "Señor ✓" }), entry(21)]), [`${T}_backup`]: "{}", [O]: "user-1", dominion_theme: "light", dominion_rounds_history_v1: "[1]" }));
  assert.equal(url, "/rounds?a=1"); assert.equal(dates(s), "21,20"); assert.equal(s[O], "user-1"); assert.equal(s.dominion_theme, "light"); assert.equal(s.dominion_rounds_history_v1, "[1]");
  assert.equal(JSON.parse(s[T]).history[1].note, "Señor ✓"); assert.equal(JSON.parse(s[T]).program.week, 3);
});

test("only the old address can send data, and other hashes are left alone", () => {
  for (const ref of ["", "https://evil.example/", "https://iron-dominion.netlify.app.evil.example/", "http://iron-dominion.netlify.app/"]) {
    const s = {}; assert.equal(visit(s, pack({ [T]: state([entry(20)]) }), ref), "/rounds?a=1"); assert.deepEqual(s, {});
  }
  assert.equal(visit({}, "#confirmation_token=abc"), null); assert.equal(visit({}, ""), null);
});

test("unknown keys, broken JSON and broken payloads are ignored", () => {
  const s = {}; visit(s, pack({ "gotrue.user": "{}", dominion_theme: "pink", dominion_x: "{oops", [T]: "nope", iron_dominion_other: "1" })); assert.deepEqual(s, {});
  for (const h of ["#moved=", "#moved=%%%", "#moved=e30"]) { visit(s, h); assert.deepEqual(s, {}); }
});

test("history merges without duplicates or losses, and deleted workouts stay deleted", () => {
  const s = { [T]: state([entry(22), entry(21, { note: "mine", cloudId: "other" })]), dominion_theme: "dark" }, hash = pack({ [T]: state([entry(20), entry(21)]), dominion_theme: "light" });
  visit(s, hash); assert.equal(dates(s), "22,21,20"); assert.equal(JSON.parse(s[T]).history[1].note, "mine"); assert.equal(s.dominion_theme, "dark");
  s[T] = state([entry(22)]); visit(s, hash); assert.equal(dates(s), "22");
  visit(s, pack({ [T]: state([entry(20), entry(21), entry(23)]) })); assert.equal(dates(s), "23,22");
});

test("an unfinished session comes along once, and never over one that is open here", () => {
  const open = (at, checked) => ({ startedAt: at, runSince: at, elapsedBefore: 5, finished: false, day: "B", selected: 1, checked }), hash = pack({ [T]: state([], open(100, { "0-0": true })) });
  const s = { [T]: state([entry(22)]) }; visit(s, hash);
  assert.deepEqual(JSON.parse(s[T]).checked, { "0-0": true }); assert.equal(JSON.parse(s[T]).day, "B"); assert.equal(dates(s), "22");
  assert.equal(migrateState(JSON.parse(s[T])).startedAt, 100);
  s[T] = state([entry(22)]); visit(s, hash); assert.ok(!JSON.parse(s[T]).startedAt);
  const busy = { [T]: state([], open(200, { "1-1": true })) }; visit(busy, hash); assert.equal(JSON.parse(busy[T]).startedAt, 200);
});

test("one account's history never joins another's", () => {
  const theirs = pack({ [T]: state([entry(20)]), [O]: "user-1" });
  const other = { [T]: state([entry(22)]), [O]: "user-2" }; visit(other, theirs); assert.equal(dates(other), "22"); assert.equal(other[O], "user-2");
  const same = { [T]: state([entry(22)]), [O]: "user-1" }; visit(same, theirs); assert.equal(dates(same), "22,20");
  const none = { [T]: state([entry(22)]) }; visit(none, theirs); assert.equal(dates(none), "22,20"); assert.equal(none[O], "user-1");
  // After logging out here, a repeat visit does not bring the account's workouts back.
  delete none[T]; delete none[O]; visit(none, theirs); assert.equal(dates(none), ""); assert.equal(none[O], undefined);
});
