const test = require("node:test");
const assert = require("node:assert");
const Backup = require("../js/backup.js");
const Tracker = require("../js/tracker.js");

const H = 3600 * 1000, T0 = Date.UTC(2026, 11, 20, 18), KEY = "wotb-stats-v2:player:eu:7", AVG = "wotb-stats:tank-averages";

function storage(init, limit) {
  const m = new Map(Object.entries(init || {}).map(([k, v]) => [k, JSON.stringify(v)]));
  return {
    get length() { return m.size; }, key: (i) => [...m.keys()][i],
    getItem: (k) => (m.has(k) ? m.get(k) : null), removeItem: (k) => { m.delete(k); },
    setItem: (k, v) => { if (limit && v.length > limit) throw new Error("Quota"); m.set(k, String(v)); },
    json: (k) => JSON.parse(m.get(k) || "null"), dump: () => JSON.stringify([...m].sort())
  };
}
/** Panzerstand nach n Gefechten; jedes Gefecht eine Stunde nach dem vorigen. */
function tank(n, id) {
  return { tank_id: id || 5, last_battle_time: (T0 + n * H) / 1000, battle_life_time: n * 100, all: { battles: n, wins: n, losses: 0,
    damage_dealt: n * 1000, damage_received: n * 800, frags: n, spotted: n, survived_battles: 0, hits: n * 8, shots: n * 10, xp: n * 700 } };
}
/** Runden, wie die App sie erkennt, wenn sie nach den Ständen in steps prüft. */
function played(steps, id) {
  let snap = null, recs = [];
  steps.forEach((n) => { const r = Tracker.detect(snap, [tank(n, id)], {}, T0 + n * H + 1); snap = r.snapshot; recs = r.records.concat(recs); });
  return { player: { account_id: 7, nickname: "Spieler123" }, realm: "eu", snapshot: snap, records: recs, history: [],
    sessionStart: T0, lastCheck: T0 + steps[steps.length - 1] * H + 1 };
}
const file = (data) => JSON.stringify(Backup.collect(storage(data), T0));
const total = (p) => p.records.reduce((n, r) => n + r.battles, 0);

test("Export und Import in einen leeren Browser ergibt denselben Stand", () => {
  const data = { [KEY]: played([100, 101, 102]), "wotb-stats-v2": { realm: "eu", recent: [{ account_id: 7, nickname: "Spieler123", realm: "eu" }], vehicles: { 5: { name: "IS" } } },
    [AVG]: { updated: "2026-12-01", tanks: { 5: { n: 200 } } }, "wotb-stats:aufgeklappt": { session: false } };
  const s = storage();
  const r = Backup.importText(file(data), s, T0);
  Object.keys(data).forEach((k) => assert.deepStrictEqual(s.json(k), JSON.parse(JSON.stringify(data[k])), k));
  assert.strictEqual(r.added, 2);
  assert.strictEqual(r.averages, "taken");
});

test("Fremde Daten und Zwischenspeicher kommen nicht in den Export", () => {
  const f = Backup.collect(storage({ andere: 1, "wotb-stats:blitzkit-tanks": { a: 1 }, [KEY]: played([1, 2]) }), T0);
  assert.deepStrictEqual(Object.keys(f.data), [KEY]);
});

test("Vorhandene Runden bleiben, neue kommen dazu, zweimal einlesen ändert nichts", () => {
  const s = storage({ [KEY]: played([102, 103, 104]) });
  const f = file({ [KEY]: played([100, 101, 102, 103]) });
  const r = Backup.importText(f, s, T0);
  assert.deepStrictEqual([r.added, r.known], [2, 1]);
  assert.strictEqual(total(s.json(KEY)), 4);
  assert.strictEqual(s.json(KEY).snapshot[5].all.battles, 104);
  const before = s.dump();
  assert.strictEqual(Backup.importText(f, s, T0).added, 0);
  assert.strictEqual(s.dump(), before);
});

test("Sammeleintrag wird nur durch vollständige Einzelrunden ersetzt", () => {
  let s = storage({ [KEY]: played([100, 103]) });
  let r = Backup.importText(file({ [KEY]: played([100, 101, 102, 103]) }), s, T0);
  assert.deepStrictEqual([r.split, r.added, r.known], [1, 0, 0]);
  assert.deepStrictEqual(s.json(KEY).records.map((x) => x.battles), [1, 1, 1]);
  s = storage({ [KEY]: played([100, 103]) });
  r = Backup.importText(file({ [KEY]: played([100, 101, 102]) }), s, T0);
  assert.strictEqual(r.split, 0);
  assert.deepStrictEqual(s.json(KEY).records.map((x) => x.battles), [3]);
});

test("Nach dem Import erkennt die nächste Prüfung nichts doppelt und verliert nichts", () => {
  // Datei ist weiter als dieser Browser
  let s = storage({ [KEY]: played([100, 101]) });
  Backup.importText(file({ [KEY]: played([101, 102, 103]) }), s, T0);
  let p = s.json(KEY);
  assert.strictEqual(total(p) + total(Tracker.detect(p.snapshot, [tank(104)], {}, 1)), 4);
  // Datei kennt den neueren Stand, aber nicht die Runden dazu
  s = storage({ [KEY]: played([100, 101]) });
  Backup.importText(file({ [KEY]: played([103]) }), s, T0);
  p = s.json(KEY);
  assert.strictEqual(total(p) + total(Tracker.detect(p.snapshot, [tank(104)], {}, 1)), 4);
});

test("Alte Runden landen nicht in der laufenden Session", () => {
  const mine = played([110, 111]);
  mine.sessionStart = T0 + 105 * H;
  const s = storage({ [KEY]: mine });
  Backup.importText(file({ [KEY]: Object.assign(played([100, 101, 102]), { sessionStart: T0 }) }), s, T0);
  const p = s.json(KEY);
  assert.strictEqual(p.sessionStart, mine.sessionStart);
  assert.strictEqual(p.records.filter((r) => r.detectedAt >= p.sessionStart).length, 1);
});

test("Bei 500 Einträgen verdrängt der Import keine vorhandenen", () => {
  const steps = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => a + i);
  const s = storage({ [KEY]: played(steps(1, 491)) }); // 490 Runden
  const r = Backup.importText(file({ [KEY]: played(steps(1000, 1030)) }), s, T0);
  assert.deepStrictEqual([r.added, r.noRoom], [10, 20]);
  assert.strictEqual(s.json(KEY).records.length, 500);
});

test("Ranked: gleiche Nummer aus einer anderen Saison ist eine andere Runde", () => {
  const base = played([1, 2]).records[0];
  const a = Object.assign({}, base, { id: "ranked-10", mode: "ranked" });
  const later = Object.assign({}, a, { time: a.time + 60 * 24 * H });
  assert.strictEqual(Backup.mergeRecords([a], [later]).added, 1);
  assert.strictEqual(Backup.mergeRecords([a], [Object.assign({}, a)]).known, 1);
});

test("BlitzStars: der neuere Stand gilt", () => {
  const s = storage({ [AVG]: { updated: "2026-12-10", tanks: { 1: {} } } });
  assert.strictEqual(Backup.importText(file({ [AVG]: { updated: "2026-12-01", tanks: { 2: {} } } }), s, T0).averages, "kept");
  assert.strictEqual(Backup.importText(file({ [AVG]: { updated: "2026-12-20", tanks: { 3: {} } } }), s, T0).averages, "taken");
  assert.deepStrictEqual(s.json(AVG).tanks, { 3: {} });
});

test("Falsche Datei oder zu wenig Platz ändert nichts", () => {
  const s = storage({ [KEY]: played([100, 101]) }, 6000);
  const before = s.dump();
  assert.throws(() => Backup.importText("[1,2]", s, T0), /keine Export-Datei/);
  assert.throws(() => Backup.importText("kaputt", s, T0), /keine Export-Datei/);
  assert.throws(() => Backup.importText(file({ [KEY]: played([90, 91, 92, 93, 94, 95, 96, 97, 98]) }), s, T0), /nicht genug Platz/);
  assert.strictEqual(s.dump(), before);
});
