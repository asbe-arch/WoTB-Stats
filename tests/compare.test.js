"use strict";
const test = require("node:test");
const assert = require("node:assert");
const TankAvg = require("../js/tank-averages.js");
const Compare = require("../js/compare.js");

function tank(id, battles, o) {
  return { tank_id: id, battle_life_time: battles * 170, all: Object.assign({
    battles, wins: battles / 2, losses: battles / 2, damage_dealt: battles * 1000, damage_received: battles * 800,
    frags: 0, spotted: battles, survived_battles: battles * 0.4, hits: battles * 6, shots: battles * 8, xp: battles * 600
  }, o) };
}
const T44 = { name: "T-44", tier: 8, type: "mediumTank", hp: 1450 };
const T54 = { name: "T-54", tier: 9, type: "mediumTank", hp: 1650 };
const row = (groups, key) => groups.flatMap((g) => g.rows).find((r) => r.key === key);

test("besserer Wert gewinnt, neutrale Werte haben keinen Sieger", () => {
  const a = Compare.tankValues(tank(1, 400, { wins: 230 }), T44);
  const b = Compare.tankValues(tank(2, 200, { damage_dealt: 200 * 1300 }), T54);
  const g = Compare.compare(a, b);
  assert.equal(row(g, "winRate").win, "a");
  assert.equal(row(g, "winRate").a, "57,5 %");
  assert.equal(row(g, "damage").win, "b");
  assert.equal(row(g, "damage").barB, 1);
  assert.equal(row(g, "battles").win, null);
  assert.equal(row(g, "spotted").win, null, "gleiche Werte");
  assert.equal(row(g, "frags"), undefined, "ohne Abschussdaten keine Zeile");
  assert.equal(row(g, "dmgPct"), undefined, "ohne BlitzStars keine Zeile");
});

test("Panzer ohne Gefechte oder ohne Panzerinfo", () => {
  assert.equal(Compare.tankValues(tank(1, 0), T44), null);
  const v = Compare.tankValues(tank(77, 5), undefined);
  assert.equal(v.name, "Panzer #77");
  assert.equal(v.hpRatio, null);
});

test("Fazit: Zufall, verschiedene Stufen und wenige Gefechte werden genannt", () => {
  const a = Compare.tankValues(tank(1, 40, { wins: 22 }), T44);
  const b = Compare.tankValues(tank(2, 200), T54);
  const s = Compare.summary(a, b).join(" ");
  assert.match(s, /Öfter gewinnst du mit T-44: 55,0\u00a0% statt 50,0\u00a0%/);
  assert.match(s, /Zufall/);
  assert.match(s, /verschiedene Stufen/);
  assert.match(s, /erst 40 Gefechte/);
  const big = Compare.tankValues(tank(1, 2000, { wins: 1160 }), T44);
  assert.doesNotMatch(Compare.summary(big, b).concat(Compare.summary(big, Compare.tankValues(tank(2, 2000), T54))).slice(-3).join(" "), /Zufall/);
});

test("Schnitt aller Spieler ab 10 Gefechten", () => {
  const p = { dmg: [600, 700, 800, 900, 1000, 1100, 1200, 1300, 1400] };
  const e = { n: 5000, wr: 0.5, dmg: 1000, rec: 900, xp: 600, frags: 0.8, spot: 1, hit: 0.8, surv: 0.35, p };
  TankAvg.setData({ tanks: { 1: e, 2: Object.assign({}, e, { dmg: 1500 }) } });
  const a = Compare.tankValues(tank(1, 100), T44), b = Compare.tankValues(tank(2, 9), T54);
  assert.equal(Math.round(a.dmgPct), 50);
  assert.equal(b.dmgPct, null);
  assert.equal(row(Compare.compare(a, b), "damage").avgB, "1.500");
  TankAvg.setData(null);
});

test("Auswahl: Wunschpanzer, sonst meistgespielte, nie zweimal derselbe", () => {
  const list = [tank(1, 10), tank(2, 300), tank(3, 200), tank(4, 0)];
  assert.deepEqual(Compare.pickPair(list), [2, 3]);
  assert.deepEqual(Compare.pickPair(list, "1", "3"), [1, 3]);
  assert.deepEqual(Compare.pickPair(list, 2, 2), [2, 3]);
  assert.deepEqual(Compare.pickPair(list, 4, 2), [3, 2]);
  assert.deepEqual(Compare.pickPair([tank(1, 5)]), [1, null]);
});
