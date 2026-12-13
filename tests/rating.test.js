const test = require("node:test");
const assert = require("node:assert");
const Rating = require("../js/rating.js");
const Tracker = require("../js/tracker.js");

function all(o) {
  return Object.assign({ battles: 0, wins: 0, losses: 0, damage_dealt: 0, damage_received: 0, frags: 0,
    spotted: 0, survived_battles: 0, win_and_survived: 0, hits: 0, shots: 0, xp: 0,
    capture_points: 0, dropped_capture_points: 0 }, o);
}

const career = all({ battles: 100, wins: 50, losses: 50, damage_dealt: 150000, damage_received: 120000,
  frags: 100, spotted: 100, survived_battles: 40, hits: 600, shots: 800, xp: 100000 });

test("Durchschnitt entspricht 'so gut wie sonst' (um 50)", () => {
  // Werte genau auf Karriereschnitt, halber Sieg/Überleben durch 2 Runden
  const delta = Rating.diffStats(career, all({ battles: 102, wins: 51, losses: 51, damage_dealt: 153000,
    damage_received: 122400, frags: 102, spotted: 102, survived_battles: 41, hits: 612, shots: 816, xp: 102000 }));
  const r = Rating.rate(delta, Rating.reference(career, 1600), 1600);
  assert.strictEqual(delta.battles, 2);
  assert.strictEqual(r.score, 50);
  assert.strictEqual(r.grade.letter, "B");
});

test("Starke Runde bekommt S, schwache D", () => {
  const ref = Rating.reference(career, 1600);
  const strong = Rating.rate(all({ battles: 1, wins: 1, damage_dealt: 3500, frags: 3, spotted: 2, survived_battles: 1, hits: 8, shots: 8 }), ref, 1600);
  const weak = Rating.rate(all({ battles: 1, losses: 1, damage_dealt: 200, damage_received: 1600, hits: 1, shots: 5 }), ref, 1600);
  assert.strictEqual(strong.grade.letter, "S");
  assert.strictEqual(weak.grade.letter, "D");
  assert.ok(weak.feedback.some(t => t.type === "bad"));
  assert.ok(strong.feedback.some(t => t.type === "good"));
});

test("Ohne genug Gefechte wird die HP des Panzers als Maßstab genutzt", () => {
  const ref = Rating.reference(all({ battles: 3, damage_dealt: 9000 }), 1400);
  assert.strictEqual(ref.source, "hp");
  assert.strictEqual(ref.damage, 1400);
  assert.strictEqual(Rating.reference(career, 1400).source, "career");
});

test("Tracker erkennt neue Runde und neuen Panzer", () => {
  const before = [{ tank_id: 1, last_battle_time: 100, all: career }];
  const first = Tracker.detect(null, before, {}, 0);
  assert.strictEqual(first.records.length, 0);
  const after = [
    { tank_id: 1, last_battle_time: 200, all: all(Object.assign({}, career, { battles: 101, wins: 51, damage_dealt: 152000 })) },
    { tank_id: 2, last_battle_time: 300, all: all({ battles: 1, losses: 1, damage_dealt: 800 }) }
  ];
  const res = Tracker.detect(first.snapshot, after, { 1: { hp: 1600 }, 2: { hp: 1000 } }, 1);
  assert.strictEqual(res.records.length, 2);
  assert.strictEqual(res.records[0].tank_id, 2); // neueste zuerst
  assert.strictEqual(res.records[1].result.values.damage, 2000);
  const sum = Tracker.summarize(res.records);
  assert.strictEqual(sum.battles, 2);
  assert.strictEqual(sum.avg.winRate, 0.5);
});

test("Keine Änderung, keine Runde", () => {
  const s = Tracker.toSnapshot([{ tank_id: 1, last_battle_time: 1, all: career }]);
  assert.strictEqual(Tracker.detect(s, [{ tank_id: 1, last_battle_time: 1, all: career }], {}, 0).records.length, 0);
});

test("Jede Runde bekommt einen Verbesserungshinweis", () => {
  const ref = Rating.reference(career, 1600);
  // schwache Runde: wenig Schaden, zerstört, viele Fehlschüsse
  const bad = Rating.rate(Rating.diffStats(career, all({ battles: 101, wins: 50, losses: 51, damage_dealt: 150300,
    damage_received: 121600, frags: 100, spotted: 100, survived_battles: 40, hits: 603, shots: 808, xp: 100500 })), ref, 1600);
  const i1 = Rating.improve(bad, ref, "heavyTank");
  assert.strictEqual(i1.type, "improve");
  assert.ok(i1.text.length > 20);
  // starke Runde: Sieg, überlebt, viel Schaden, gute Treffer
  const good = Rating.rate(Rating.diffStats(career, all({ battles: 101, wins: 51, losses: 50, damage_dealt: 153500,
    damage_received: 120300, frags: 103, spotted: 102, survived_battles: 41, hits: 608, shots: 808, xp: 102000 })), ref, 1600);
  const i2 = Rating.improve(good, ref, "mediumTank");
  assert.strictEqual(i2.type, "polish");
  // ohne Klasse trotzdem ein Hinweis
  assert.ok(Rating.improve(bad, ref, undefined).text);
});

test("Leichter Panzer wird an der Aufklärung gemessen, Jagdpanzer kaum", () => {
  const Classes = require("../js/classes.js");
  const lt = { tier: 8, type: "lightTank", hp: 1000 };
  const ref = Rating.reference(all({ battles: 3 }), lt.hp, lt);
  assert.strictEqual(ref.source, "class");
  assert.strictEqual(ref.damage, Classes.expect(8, "lightTank").damage);
  const noSpot = all({ battles: 1, wins: 1, damage_dealt: ref.damage, frags: 1, spotted: 0, survived_battles: 1, hits: 6, shots: 8 });
  const rLT = Rating.rate(noSpot, ref, lt.hp, "lightTank");
  const td = { tier: 8, type: "AT-SPG", hp: 1000 };
  const refTD = Rating.reference(all({ battles: 3 }), td.hp, td);
  const rTD = Rating.rate(Object.assign({}, noSpot, { damage_dealt: refTD.damage }), refTD, td.hp, "AT-SPG");
  assert.ok(rLT.score < rTD.score);                     // fehlende Aufklärung kostet den Leichten mehr
  const imp = Rating.improve(rLT, ref, "lightTank");
  assert.ok(imp.keys.includes("spotted"));
  assert.ok(imp.text.includes("Als Leichter"));
  assert.ok(imp.steps.length >= 2 && imp.steps.some(x => x.includes("Busch")));
  assert.ok(!(Rating.improve(rTD, refTD, "AT-SPG").keys || []).includes("spotted"));
  // eigener schwacher Aufklärungsschnitt reicht beim Leichten nicht als Maßstab
  const career = all({ battles: 100, damage_dealt: 100000, damage_received: 80000, spotted: 50, frags: 70, hits: 600, shots: 800, survived_battles: 40 });
  assert.ok(Rating.reference(career, 1000, lt).spotted >= Classes.expect(8, "lightTank").spotted * 0.8 - 1e-9);
});

test("Zuerst das Gute: wentWell nennt konkrete Stärken der Runde", () => {
  const ref = Rating.reference(career, 1600);
  const strong = Rating.rate(all({ battles: 1, wins: 1, damage_dealt: 3500, frags: 3, spotted: 2, survived_battles: 1, hits: 8, shots: 8 }), ref, 1600);
  const g = Rating.wentWell(strong, ref);
  assert.ok(g.length >= 2 && g.length <= 3);
  assert.ok(g.some(x => x.includes("Schaden")));
  const weak = Rating.rate(all({ battles: 1, losses: 1, damage_dealt: 200, damage_received: 1600, hits: 1, shots: 5 }), ref, 1600);
  const w = Rating.wentWell(weak, ref);
  assert.strictEqual(w.length, 1);                       // auch bei schwacher Runde steht etwas da
  assert.ok(w[0].startsWith("Am "));
});
