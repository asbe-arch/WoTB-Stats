const test = require("node:test");
const assert = require("node:assert");
const Tracker = require("../js/tracker.js");

const rec = (battles, delta) => ({ battles, time: 5000, delta: Object.assign({ battles }, delta) });

test("Einzelne Runde bleibt unverändert", () => {
  const r = rec(1, { wins: 1, damage_dealt: 1200 });
  assert.deepStrictEqual(Tracker.split(r), [{ time: 5000, delta: r.delta }]);
});

test("Summe mehrerer Runden: nur Sicheres, nichts geteilt", () => {
  const parts = Tracker.split(rec(2, { wins: 2, losses: 0, survived_battles: 1, damage_dealt: 3000, spotted: 0 }));
  assert.strictEqual(parts.length, 2);
  assert.deepStrictEqual(parts.map((p) => p.time), [5000, null]);
  parts.forEach(({ delta: d }) => {
    assert.strictEqual(d.battles, 1);
    assert.strictEqual(d.wins, 1);
    assert.strictEqual(d.losses, 0);
    assert.strictEqual(d.spotted, 0);
    assert.strictEqual(d.survived_battles, null);
    assert.strictEqual(d.damage_dealt, null);
  });
});

test("Ein Sieg und eine Niederlage: Ergebnis je Runde bleibt offen", () => {
  Tracker.split(rec(2, { wins: 1, losses: 1 })).forEach(({ delta: d }) => {
    assert.strictEqual(d.wins, null);
    assert.strictEqual(d.losses, null);
  });
});
