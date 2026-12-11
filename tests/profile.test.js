const test = require("node:test");
const assert = require("node:assert");
const Profile = require("../js/profile.js");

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
  // Richtwert Schaden passt sich der HP der gefahrenen Panzer an
  assert.ok(Math.abs(res.bench.damage - hpSum / 1000 * Profile.BENCH.dmgPerHp) < 1e-9);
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
