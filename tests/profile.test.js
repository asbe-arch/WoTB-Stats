const test = require("node:test");
const assert = require("node:assert");
const Profile = require("../js/profile.js");
const Classes = require("../js/classes.js");

const DAY = 86400000;
const overall = { battles: 1000, wins: 530, damage_dealt: 1300000, damage_received: 1100000, xp: 700000,
  frags: 850, spotted: 1200, shots: 8000, hits: 6500, survived_battles: 380 };
const vehicles = { 1: { name: "A", tier: 8, hp: 1500 }, 2: { name: "B", tier: 9, hp: 1700 }, 3: { name: "C", tier: 10, hp: 2000 }, 4: { name: "D", tier: 7, hp: 1200 } };
const tanks = [
  { tank_id: 1, battle_life_time: 400 * 170, all: { battles: 400, wins: 230, damage_dealt: 400 * 1600, damage_received: 400 * 1200, shots: 3200 } },
  { tank_id: 2, battle_life_time: 300 * 160, all: { battles: 300, wins: 150, damage_dealt: 300 * 1300, damage_received: 300 * 1400, shots: 2400 } },
  { tank_id: 3, battle_life_time: 200 * 150, all: { battles: 200, wins: 90, damage_dealt: 200 * 1500, damage_received: 200 * 1700, shots: 1600 } },
  { tank_id: 4, battle_life_time: 100 * 180, all: { battles: 100, wins: 60, damage_dealt: 100 * 1300, damage_received: 100 * 900, shots: 800 } }
];

test("Kennzahlen werden richtig berechnet", () => {
  const now = Date.UTC(2026, 11, 11);
  const res = Profile.metrics(overall, tanks, vehicles, { markOfMastery: 5, markOfMasteryI: 20 }, now / 1000 - 2 * 365.25 * 86400, now);
  const m = res.m;
  assert.ok(Math.abs(m.damageRatio - 1300000 / 1100000) < 1e-9);
  assert.strictEqual(m.damage, 1300);
  assert.ok(Math.abs(m.battlesPerYear - 500) < 1);
  assert.strictEqual(m.accuracy, 6500 / 8000);
  assert.strictEqual(m.perMaster, 200);
  assert.strictEqual(m.perMasterII, null);
  // Lebenszeit: Summe/Gefechte
  assert.ok(Math.abs(m.lifetime - (400 * 170 + 300 * 160 + 200 * 150 + 100 * 180) / 1000) < 1e-9);
  // Rest-HP: 1 - erhalten/HP-Summe
  const hpSum = 400 * 1500 + 300 * 1700 + 200 * 2000 + 100 * 1200;
  const rec = 400 * 1200 + 300 * 1400 + 200 * 1700 + 100 * 900;
  assert.ok(Math.abs(m.hpLeft - (1 - rec / hpSum)) < 1e-9);
  // Richtwert Schaden passt sich Stufe (und Klasse) der gefahrenen Panzer an
  const T = Classes.TIER_DAMAGE;
  assert.ok(Math.abs(res.bench.damage - (400 * T[8] + 300 * T[9] + 200 * T[10] + 100 * T[7]) / 1000) < 1e-9);
  assert.ok(res.bench.byClass);
  // ohne bekannte Stufe: HP-Faustregel
  const noTier = { 1: { hp: 1500 }, 2: { hp: 1700 }, 3: { hp: 2000 }, 4: { hp: 1200 } };
  const r2 = Profile.metrics(overall, tanks, noTier, null, null, now);
  assert.ok(Math.abs(r2.bench.damage - hpSum / 1000 * Profile.BENCH.dmgPerHp) < 1e-9);
});

test("Verlauf: ein Eintrag pro Tag, Trend und Fortschritt", () => {
  let h = [];
  const t0 = Date.UTC(2026, 10, 1, 12);
  for (let i = 0; i <= 20; i++) {
    const s = { battles: 1000 + i * 10, wins: 520 + i * 6, damage_dealt: 1300000 + i * 15000, damage_received: 1100000 + i * 10000,
      xp: 700000, frags: 850, spotted: 1200, shots: 8000, hits: 6500, survived_battles: 380 };
    h = Profile.addHistory(h, Profile.historyEntry(s, null, t0 + i * DAY));
    h = Profile.addHistory(h, Profile.historyEntry(s, null, t0 + i * DAY + 1000)); // gleicher Tag ersetzt
  }
  assert.strictEqual(h.length, 21);
  const tr = Profile.trend(h);
  assert.strictEqual(tr.short.days, 7);
  assert.strictEqual(tr.short.battles, 70);
  assert.ok(Math.abs(tr.short.damageRatio - 1.5) < 1e-9);
  assert.strictEqual(tr.short.winRate, 0.6);
  assert.strictEqual(tr.long.days, 20);
  const pr = Profile.progress(h);
  assert.strictEqual(pr.newBattles, 10);
  assert.strictEqual(Profile.series(h, "winRate").length, 21);
});

test("Einschätzung und Panzer-Auswertung", () => {
  const now = Date.UTC(2026, 11, 11);
  const res = Profile.metrics(overall, tanks, vehicles, null, null, now);
  const cl = Profile.classify(res.m, res.bench);
  assert.ok(cl.title.length > 3);
  assert.ok(cl.weakest && cl.strongest);
  const vi = Profile.vehicleInsights(tanks, vehicles);
  assert.strictEqual(vi.best[0].name, "D"); // 1300/1200 = höchster Schaden im Verhältnis zur HP
  assert.strictEqual(vi.worst[0].name, "C"); // 1500/2000 = niedrigster
  assert.strictEqual(vi.tiers.length, 4);
});

test("Ohne Daten keine Kennzahlen, wenig Verlauf kein Trend", () => {
  assert.strictEqual(Profile.metrics({ battles: 0 }, [], {}, null, null, Date.now()), null);
  assert.strictEqual(Profile.trend([]), null);
});

test("Schaden verursacht und erhalten werden getrennt ausgewertet", () => {
  const res = Profile.metrics(overall, tanks, vehicles, null, null, Date.now());
  assert.strictEqual(res.m.damage, 1300);
  assert.strictEqual(res.m.damageReceived, 1100);
  assert.ok(Math.abs(res.bench.damageReceived - res.bench.damage / Profile.BENCH.damageRatio) < 1e-9);
  // weniger erhalten = besser
  const r = Profile.ratios({ damageReceived: 500 }, { damageReceived: 1000 });
  assert.strictEqual(r.received, 2);

  const Rating = require("../js/rating.js");
  const career = { battles: 100, wins: 50, losses: 50, damage_dealt: 150000, damage_received: 100000, frags: 100, spotted: 100,
    survived_battles: 40, win_and_survived: 20, hits: 600, shots: 800, xp: 100000, capture_points: 0, dropped_capture_points: 0 };
  const ref = Rating.reference(career, 1600);
  assert.strictEqual(ref.damageReceived, 1000);
  const after = Object.assign({}, career, { battles: 101, wins: 51, damage_dealt: 151500, damage_received: 102000 });
  const out = Rating.rate(Rating.diffStats(career, after), ref, 1600);
  assert.strictEqual(out.values.damageReceived, 2000);
  assert.strictEqual(out.parts.received, 0.25);
  assert.ok(out.feedback.some(t => t.type === "bad" && t.text.startsWith("Viel Schaden erhalten")));
});

test("Letzte 50 Gefechte aus den erkannten Runden", () => {
  const recs = [];
  for (let i = 0; i < 60; i++) {
    recs.push({ tank_id: 1, time: 1000 + i, delta: { battles: 1, wins: i % 2, damage_dealt: 1000 + i, damage_received: 500, xp: 800 } });
  }
  recs.push({ tank_id: 2, time: 2000, delta: { battles: 3, wins: 3, damage_dealt: 6000, damage_received: 0, xp: 3000 } });
  const r = Profile.lastRounds(recs, vehicles, 50);
  assert.strictEqual(r[r.length - 1].name, "B");      // neuester zuletzt
  assert.strictEqual(r[r.length - 1].idx, 50);        // genau 50 Gefechte
  assert.strictEqual(r.length, 48);                   // 47 Einzelrunden + 1 Sammeleintrag mit 3
  assert.strictEqual(r[r.length - 1].damage, 2000);
  assert.strictEqual(r[r.length - 1].damageRatio, 5); // ohne erhaltenen Schaden gedeckelt
  assert.ok(r[0].runningWin >= 0 && r[0].runningWin <= 1);
  assert.deepStrictEqual(Profile.lastRounds([], {}, 50), []);
});

test("Richtwerte hängen von Klasse und Stufe ab", () => {
  const lt = Classes.expect(8, "lightTank"), ht = Classes.expect(8, "heavyTank"), td = Classes.expect(8, "AT-SPG");
  assert.ok(lt.spotted > ht.spotted && lt.spotted > td.spotted);   // Leichte müssen mehr aufklären
  assert.ok(ht.damage > lt.damage && td.damage > lt.damage);       // Schwere und Jagdpanzer mehr Schaden
  assert.ok(Classes.expect(10, "mediumTank").damage > Classes.expect(5, "mediumTank").damage);
  assert.strictEqual(Classes.expect(null, "lightTank"), null);
  Object.keys(Classes.WEIGHTS).forEach(k => {
    const sum = Object.values(Classes.WEIGHTS[k]).reduce((a, b) => a + b, 0);
    assert.ok(Math.abs(sum - 1) < 1e-9, k);
  });
  // Gemischte Garage: Aufklärungs-Richtwert liegt zwischen den Klassen
  const veh = { 1: { tier: 7, type: "lightTank", hp: 900 }, 2: { tier: 8, type: "heavyTank", hp: 1800 } };
  const tk = [{ tank_id: 1, all: { battles: 300 } }, { tank_id: 2, all: { battles: 100 } }];
  const b = Profile.benchmarks(Profile.aggregateTanks(tk, veh));
  assert.ok(Math.abs(b.spotted - (300 * 1.9 + 100 * 0.8) / 400) < 1e-9);
  assert.strictEqual(b.mainType, "lightTank");
  assert.ok(Profile.areaTip("spotted", b).includes("Busch"));
});

test("Werte nach Stufe, Nation und Typ inklusive unbekannter Panzer", () => {
  const veh = { 1: { tier: 7, type: "lightTank", nation: "germany" }, 2: { tier: 8, type: "mediumTank", nation: "ussr" }, 3: { tier: 8, type: "heavyTank", nation: "germany" } };
  const tk = [
    { tank_id: 1, all: { battles: 100, wins: 55, losses: 44, damage_dealt: 100000, damage_received: 80000, spotted: 120, survived_battles: 40, hits: 700, shots: 900, xp: 60000, frags: 0 } },
    { tank_id: 2, all: { battles: 50, wins: 25, losses: 25, damage_dealt: 60000, damage_received: 50000, spotted: 50, survived_battles: 20, hits: 400, shots: 500, xp: 30000 } },
    { tank_id: 3, all: { battles: 50, wins: 30, losses: 20, damage_dealt: 80000, damage_received: 70000, spotted: 30, survived_battles: 15, hits: 350, shots: 400, xp: 40000 } },
    { tank_id: 25601, all: { battles: 70, wins: 40, losses: 30, damage_dealt: 90000, damage_received: 60000, spotted: 70, survived_battles: 30, hits: 500, shots: 600, xp: 50000 } }
  ];
  const byTier = Profile.groupStats(tk, veh, "tier");
  assert.deepStrictEqual(byTier.groups.map(g => g.key), ["7", "8", "?"]);
  assert.strictEqual(byTier.groups[1].battles, 100);
  assert.strictEqual(byTier.groups[0].draws, 1);
  assert.strictEqual(byTier.groups[2].unknown, true);
  assert.strictEqual(byTier.groups[2].bench, null);
  assert.strictEqual(byTier.hasFrags, false);
  assert.strictEqual(byTier.groups[0].kd, null);
  const byType = Profile.groupStats(tk, veh, "type");
  assert.deepStrictEqual(byType.groups.map(g => g.key), ["lightTank", "mediumTank", "heavyTank", "?"]);
  const byNation = Profile.groupStats(tk, veh, "nation");
  assert.strictEqual(byNation.groups[0].key, "germany");
  // Leichter mit 1,2 Aufklärung bekommt einen kritischen Aufklärungs-Hinweis
  const tips = Profile.classTips(tk, veh);
  const lt = tips.find(t => t.type === "lightTank");
  assert.ok(lt.bad && lt.weak.area === "spotted" && lt.text.includes("Aufklärung auf Stufe VII"));
  assert.ok(lt.steps.length >= 2 && lt.steps.every(x => !/mehr Schaden machen/.test(x)));
  // Schaden-Ziele je Stufe statt einer Zahl für den ganzen Typ
  const veh2 = { 1: { tier: 8, type: "heavyTank" }, 2: { tier: 9, type: "heavyTank" } };
  const tk2 = [
    { tank_id: 1, all: { battles: 200, wins: 110, losses: 90, damage_dealt: 200 * 1700, damage_received: 200 * 1400, spotted: 120, survived_battles: 80, hits: 1000, shots: 1200, xp: 1 } },
    { tank_id: 2, all: { battles: 100, wins: 50, losses: 50, damage_dealt: 100 * 1500, damage_received: 100 * 1400, spotted: 60, survived_battles: 40, hits: 500, shots: 600, xp: 1 } }
  ];
  const ht = Profile.classTips(tk2, veh2).find(t => t.type === "heavyTank");
  assert.deepStrictEqual(ht.tiers.map(x => x.tier), [8, 9]);
  const t9 = ht.tiers[1];
  assert.strictEqual(t9.bench.damage, Classes.expect(9, "heavyTank").damage);
  assert.strictEqual(t9.target, t9.bench.damage);                  // unter Richtwert: Ziel = Richtwert der Stufe
  assert.ok(Math.abs(ht.tiers[0].target - 1700 * 1.05) < 1e-9); // über Richtwert: 5 % mehr als jetzt
  assert.ok(ht.text.includes("Stufe IX"));
  assert.ok(!/über alle Stufen/.test(ht.text));
  assert.ok(ht.good && ht.good.startsWith("Schaden auf Stufe VIII"));  // erst das Gute         // keine Mischwerte
});

test("Zeiträume 30/60/90 Tage aus dem Tagesverlauf", () => {
  const t0 = Date.UTC(2026, 7, 1, 12);
  let h = [];
  for (let i = 0; i <= 45; i++) {
    const s = { battles: 1000 + i * 10, wins: 500 + i * 6, damage_dealt: 1200000 + i * 14000, damage_received: 1000000 + i * 10000,
      xp: 600000 + i * 7000, frags: 800 + i * 10, spotted: 1100 + i * 12, shots: 8000 + i * 80, hits: 6400 + i * 66, survived_battles: 380 + i * 4 };
    h = Profile.addHistory(h, Profile.historyEntry(s, null, t0 + i * DAY));
  }
  const p = Profile.periods(h, [30, 60, 90]);
  assert.strictEqual(p.spanDays, 45);
  assert.strictEqual(p.columns[0].stats.battles, 300);
  assert.strictEqual(p.columns[0].partial, false);
  assert.strictEqual(p.columns[0].stats.winRate, 0.6);
  assert.strictEqual(p.columns[1].partial, true);       // nur 45 Tage Verlauf
  assert.strictEqual(p.columns[1].realDays, 45);
  assert.strictEqual(p.columns[2].stats, null);
  assert.deepStrictEqual(Profile.periods([], [30]).columns, []);
});

test("Schwache Stufe: nennt den Typ mit den meisten verlorenen Siegen und dessen Schwachpunkt", () => {
  const cell = (type, tier, battles, winRate, damage) => ({ type, tier, battles, winRate, damage, spotted: 1, survival: 0.4,
    bench: { damage: 1500, spotted: 1, survival: 0.4, real: 1 } });
  const cs = [cell("heavyTank", 10, 20, 0.3, 1500), cell("mediumTank", 10, 200, 0.44, 1200), cell("lightTank", 9, 500, 0.3, 500)];
  const p = Profile.tierProblem(cs, 10);
  assert.strictEqual(p.cell.type, "mediumTank");
  assert.strictEqual(p.weak.area, "damage");
  assert.strictEqual(Profile.tierProblem([cell("heavyTank", 10, 20, 0.3, 1500)], 10).weak, null);
  assert.strictEqual(Profile.tierProblem([cell("heavyTank", 10, 20, 0.6, 1500)], 10), null);
});
