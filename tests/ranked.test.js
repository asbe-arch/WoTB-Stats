const test = require("node:test");
const assert = require("node:assert");
global.Classes = require("../js/classes.js");
global.Rating = require("../js/rating.js");
const Tracker = require("../js/tracker.js");

const base = { battles: 100, wins: 50, losses: 50, damage_dealt: 130000, damage_received: 120000, frags: 70, spotted: 80, hits: 800, shots: 1000, survived_battles: 35, xp: 70000, win_and_survived: 25, capture_points: 0, dropped_capture_points: 0, frags8p: 0 };
const plus = (o, d) => Object.fromEntries(Object.keys(o).map(k => [k, o[k] + (d[k] || 0)]));

test("ranked: erster Abruf merkt nur den Startpunkt", () => {
  const r = Tracker.detectRanked(null, { stats: base, lastBattleTime: 1000 }, {}, {}, [], 5);
  assert.strictEqual(r.records.length, 0);
  assert.strictEqual(r.rating.stats.battles, 100);
});

test("ranked: ein neues Gefecht wird als Ranked erkannt, Panzer über zuletzt gespielt", () => {
  const prev = { stats: base, lastBattleTime: 1000 };
  const cur = { stats: plus(base, { battles: 1, wins: 1, damage_dealt: 2000, damage_received: 800, hits: 8, shots: 9, xp: 900, survived_battles: 1 }), lastBattleTime: 1200 };
  const snap = { 1: { last_battle_time: 900, all: {} }, 2: { last_battle_time: 1190, all: {} } };
  const r = Tracker.detectRanked(prev, cur, snap, {}, [], 5);
  assert.strictEqual(r.records.length, 1);
  assert.strictEqual(r.records[0].mode, "ranked");
  assert.strictEqual(r.records[0].tank_id, 2);
  assert.strictEqual(r.records[0].delta.damage_dealt, 2000);
  assert.ok(r.records[0].ref.ranked);
});

test("ranked: Panzer unbekannt, wenn er nicht eindeutig ist", () => {
  const prev = { stats: base, lastBattleTime: 1000 };
  const cur = { stats: plus(base, { battles: 1, losses: 1 }), lastBattleTime: 1200 };
  const snap = { 1: { last_battle_time: 1100 }, 2: { last_battle_time: 1190 } };
  assert.strictEqual(Tracker.detectRanked(prev, cur, snap, {}, [], 5).records[0].tank_id, null);
  // Panzer 1 hatte eine normale Runde -> nur Panzer 2 bleibt
  const std = [{ mode: "standard", tank_id: 1, time: 1100000 }];
  assert.strictEqual(Tracker.detectRanked(prev, cur, snap, {}, std, 5).records[0].tank_id, 2);
});

test("ranked: neue Saison setzt nur den Startpunkt zurück", () => {
  const r = Tracker.detectRanked({ stats: base, lastBattleTime: 1 }, { stats: plus(base, { battles: -90 }), lastBattleTime: 2 }, {}, {}, [], 5);
  assert.strictEqual(r.records.length, 0);
  assert.strictEqual(r.rating.stats.battles, 10);
});

test("standard: Runden aus der Panzerstatistik sind Standard-Gefechte", () => {
  const prev = { 5: { all: base, last_battle_time: 1 } };
  const r = Tracker.detect(prev, [{ tank_id: 5, last_battle_time: 2, all: plus(base, { battles: 1, wins: 1 }) }], {}, 9);
  assert.strictEqual(r.records[0].mode, "standard");
});
