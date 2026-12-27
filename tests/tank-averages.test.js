const test = require("node:test");
const assert = require("node:assert");
const { execFileSync } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const TankAvg = require("../js/tank-averages.js");
const Classes = require("../js/classes.js");
const Rating = require("../js/rating.js");
const Profile = require("../js/profile.js");

const DMG = [1000, 1100, 1200, 1300, 1400, 1500, 1600, 1700, 1800];
const WR = [0.44, 0.46, 0.48, 0.5, 0.52, 0.54, 0.56, 0.58, 0.62];
const DATA = {
  source: "BlitzStars", url: "https://www.blitzstars.com/", updated: "2026-12-15T10:00:00.000Z", count: 2,
  tanks: {
    "100": { n: 9000, wr: 0.52, dmg: 1420, rec: 1250, xp: 760, frags: 0.8, spot: 1.1, hit: 0.8, surv: 0.33, p: { dmg: DMG, wr: WR } },
    "200": { n: 40, wr: 0.5, dmg: 900, rec: 900, xp: 500, frags: 0.7, spot: 1, hit: 0.8, surv: 0.3, p: { dmg: DMG, wr: WR } }
  }
};

test("ohne Daten: Schätzwerte wie bisher", () => {
  TankAvg.setData(null);
  assert.strictEqual(TankAvg.expect(100), null);
  assert.deepStrictEqual(Classes.expectTank(100, 8, "mediumTank"), Classes.expect(8, "mediumTank"));
  assert.strictEqual(Profile.tankCompare([], {}), null);
});

test("echte Werte ersetzen die Schätzung, zu kleine Stichprobe nicht", () => {
  TankAvg.setData(DATA);
  const e = Classes.expectTank(100, 8, "mediumTank");
  assert.strictEqual(e.real, true);
  assert.strictEqual(e.damage, 1420);
  assert.strictEqual(e.winRate, 0.52);
  assert.strictEqual(e.tier, 8);
  // 40 Spieler sind zu wenig
  assert.deepStrictEqual(Classes.expectTank(200, 8, "mediumTank"), Classes.expect(8, "mediumTank"));
  // unbekannte Stufe, aber echte Daten: trotzdem nutzbar
  assert.strictEqual(Classes.expectTank(100, null, null).damage, 1420);
});

test("Perzentile: Dezile, Ränder, Texte", () => {
  TankAvg.setData(DATA);
  assert.strictEqual(TankAvg.percentile(100, "dmg", 1400), 50);
  assert.strictEqual(TankAvg.percentile(100, "dmg", 1450), 55);
  assert.ok(TankAvg.percentile(100, "dmg", 900) < 10);
  assert.ok(TankAvg.percentile(100, "dmg", 2500) > 90 && TankAvg.percentile(100, "dmg", 2500) <= 100);
  assert.strictEqual(TankAvg.percentile(100, "dmg", 0), 0);
  assert.strictEqual(TankAvg.percentile(100, "wr", 0.5), 40);
  assert.strictEqual(TankAvg.percentile(100, "hit", 0.8), null);
  assert.strictEqual(TankAvg.percentile(999, "dmg", 1000), null);
  assert.strictEqual(TankAvg.pctText(63.4), "besser als 63 % der Spieler");
  assert.strictEqual(TankAvg.pctText(95), "unter den besten 10 % der Spieler");
  assert.strictEqual(TankAvg.pctText(4), "unter den schwächsten 10 % der Spieler");
});

test("Rundenbewertung: unter 10 Gefechten Maßstab = Schnitt aller Spieler", () => {
  TankAvg.setData(DATA);
  const v = { tier: 8, type: "mediumTank", hp: 1600 };
  const ref = Rating.reference({ battles: 3, damage_dealt: 3000, damage_received: 3000, spotted: 3, hits: 20, shots: 25, frags: 2, xp: 2000, wins: 2 }, 1600, v, 100);
  assert.strictEqual(ref.source, "server");
  assert.strictEqual(ref.damage, 1420);
  assert.deepStrictEqual(ref.server, { damage: 1420, winRate: 0.52, players: 9000 });
  const r = Rating.rate({ battles: 1, wins: 1, losses: 0, damage_dealt: 1420, damage_received: 1000, frags: 1, spotted: 1, hits: 8, shots: 10, survived_battles: 1, xp: 800 }, ref, 1600, "mediumTank");
  assert.ok(r.score > 40);
  // anderer Panzer ohne Daten: Schätzwert wie bisher
  assert.strictEqual(Rating.reference(null, 1600, v, 300).source, "class");
});

test("mit BlitzStars-Daten: Schnitt aller Spieler auch bei vielen eigenen Gefechten", () => {
  TankAvg.setData(DATA);
  const v = { tier: 8, type: "mediumTank", hp: 1600 };
  const career = { battles: 200, damage_dealt: 400000, damage_received: 200000, spotted: 200, hits: 1600, shots: 2000, frags: 150, xp: 150000, wins: 110, survived_battles: 80 };
  const ref = Rating.reference(career, 1600, v, 100);
  assert.strictEqual(ref.source, "server");
  assert.strictEqual(ref.damage, 1420);
  assert.strictEqual(ref.battles, 200);
  const delta = { battles: 1, wins: 1, losses: 0, damage_dealt: 2700, damage_received: 600, frags: 2, spotted: 1, hits: 10, shots: 11, survived_battles: 1, xp: 1200 };
  const r = Rating.rate(delta, ref, 1600, "mediumTank");
  assert.ok(r.feedback.some((t) => t.text === "Schaden 90 % über dem Schnitt aller Spieler auf diesem Panzer."));
  assert.ok(!r.feedback.some((t) => /deinem Schnitt/.test(t.text)));
  // ohne Daten für den Panzer: eigener Schnitt wie bisher
  assert.strictEqual(Rating.reference(career, 1600, v, 300).source, "career");
  // gespeicherte Runde mit eigenem Schnitt wird neu bewertet, Ranked nicht
  TankAvg.setData(null);
  const old = { mode: "standard", tank_id: 100, delta, ref: Rating.reference(career, 1600, v, 100) };
  old.result = Rating.rate(delta, old.ref, 1600, "mediumTank");
  assert.strictEqual(old.ref.source, "career");
  TankAvg.setData(DATA);
  assert.strictEqual(Rating.rerate(old, v), true);
  assert.strictEqual(old.ref.source, "server");
  assert.strictEqual(old.ref.battles, 200);
  assert.strictEqual(Rating.rerate(old, v), false);
  const rk = { mode: "ranked", tank_id: 100, delta, ref: { source: "career", ranked: true } };
  assert.strictEqual(Rating.rerate(rk, v), false);
  TankAvg.setData(null);
});

test("Profil: Richtwerte und Vergleich je Panzer", () => {
  TankAvg.setData(DATA);
  const vehicles = { 100: { name: "Testpanzer", tier: 8, type: "mediumTank", hp: 1600 }, 300: { name: "Ohne Daten", tier: 8, type: "mediumTank", hp: 1600 } };
  const tanks = [
    { tank_id: 100, all: { battles: 100, wins: 55, damage_dealt: 145000, damage_received: 120000 } },
    { tank_id: 300, all: { battles: 100, wins: 50, damage_dealt: 120000, damage_received: 120000 } }
  ];
  const overall = { battles: 200, wins: 105, damage_dealt: 265000, damage_received: 240000, xp: 150000, frags: 150, spotted: 200, shots: 1600, hits: 1300, survived_battles: 70 };
  const met = Profile.metrics(overall, tanks, vehicles, null, null, Date.now());
  assert.strictEqual(met.bench.realShare, 0.5);
  const est = Classes.expect(8, "mediumTank");
  assert.ok(Math.abs(met.bench.damage - (1420 + est.damage) / 2) < 1e-6);
  assert.ok(Math.abs(met.bench.winRate - (0.52 + 0.52) / 2) < 1e-9);

  const tc = Profile.tankCompare(tanks, vehicles, 10);
  assert.strictEqual(tc.rows.length, 2);
  assert.strictEqual(tc.missing, 1);
  assert.strictEqual(tc.rated, 1);
  assert.strictEqual(tc.rows[1].noData, true);
  assert.strictEqual(tc.rows[1].avgDamage, null);
  assert.strictEqual(tc.rows[1].dmgPct, null);
  assert.strictEqual(tc.rows[0].name, "Testpanzer");
  assert.strictEqual(tc.rows[0].avgDamage, 1420);
  assert.strictEqual(tc.rows[0].dmgPct, 55);
  assert.strictEqual(tc.rows[0].wrPct, 65);
  assert.strictEqual(tc.dmgPct, 55);

  const cs = Profile.cells(tanks, vehicles, 10);
  assert.strictEqual(cs.length, 1);
  assert.ok(Math.abs(cs[0].bench.damage - (1420 + est.damage) / 2) < 1e-6);
  assert.strictEqual(cs[0].bench.real, 0.5);
  TankAvg.setData(null);
});

test("Vergleich: jeder Panzer bekommt eine Zeile, auch ohne Wargaming-Eintrag oder mit wenigen Spielern", () => {
  TankAvg.setData(DATA);
  const vehicles = { 100: { name: "Testpanzer", tier: 8, type: "mediumTank" }, 200: { name: "Sammlerpanzer", tier: 8, type: "heavyTank", src: "blitzkit" } };
  const tanks = [
    { tank_id: 100, all: { battles: 100, wins: 55, damage_dealt: 145000 } },
    { tank_id: 200, all: { battles: 50, wins: 30, damage_dealt: 60000 } },   // nur 40 Spieler bei BlitzStars
    { tank_id: 999, all: { battles: 20, wins: 10, damage_dealt: 20000 } },   // nirgends bekannt
    { tank_id: 100, all: { battles: 0 } }
  ];
  const tc = Profile.tankCompare(tanks.slice(0, 3), vehicles, 10);
  assert.strictEqual(tc.rows.length, 3);
  const few = tc.rows.find((r) => r.tank_id === 200);
  assert.strictEqual(few.name, "Sammlerpanzer");
  assert.strictEqual(few.few, true);
  assert.strictEqual(few.avgDamage, 900);
  assert.ok(few.dmgPct !== null);
  const unk = tc.rows.find((r) => r.tank_id === 999);
  assert.strictEqual(unk.name, "Panzer #999");
  assert.strictEqual(unk.noData, true);
  assert.strictEqual(tc.few, 1);
  assert.strictEqual(tc.missing, 1);
  assert.strictEqual(tc.rated, 1);
  // Gesamtwert nur aus dem sicheren Panzer
  assert.strictEqual(tc.dmgPct, tc.rows.find((r) => r.tank_id === 100).dmgPct);
  // Bewertung bleibt bei mindestens 100 Spielern
  assert.strictEqual(TankAvg.expect(200), null);
  TankAvg.setData(null);
});

test("Import behält auch seltene Panzer", () => {
  const mk = (id, n) => ({ tank_id: id, number_of_players: n, last_update: 1, all: { battles: 100, damage_received: 90000, xp: 60000 },
    special: { winrate: 50, damagePerBattle: 1000, killsPerBattle: 0.8, spotsPerBattle: 1, hitRate: 80, survivalRate: 30 }, percentiles: {} });
  const raw = [];
  for (let i = 1; i <= 210; i++) raw.push(mk(i, 500));
  raw.push(mk(5000, 3));
  const d = TankAvg.fromBlitzStars(raw);
  assert.ok(d.tanks[5000]);
  assert.strictEqual(d.keep, 1);
});

test("Update-Skript: verkleinert die BlitzStars-Datei", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ta-"));
  const pct = (a) => a.map((x) => x);
  const raw = [];
  for (let i = 1; i <= 250; i++) {
    raw.push({
      tank_id: i * 16 + 1, number_of_players: i === 1 ? 10 : 10000, last_update: 1797398387687,
      all: { battles: 500, damage_dealt: 500 * 1400, damage_received: 500 * 1200, xp: 500 * 700 },
      special: { winrate: 51.5, damagePerBattle: 1420.44, killsPerBattle: 0.81, spotsPerBattle: 1.1, hitRate: 78.1, survivalRate: 31 },
      percentiles: { damagePerBattle: pct(DMG), winRate: WR.map((x) => x * 100), hitRate: [1, 2] }
    });
  }
  fs.writeFileSync(path.join(dir, "in.json"), JSON.stringify(raw));
  const out = path.join(dir, "out.json");
  execFileSync(process.execPath, [path.join(__dirname, "..", "scripts", "update-tank-averages.mjs"), out, "--input", path.join(dir, "in.json")], { stdio: "pipe" });
  const d = JSON.parse(fs.readFileSync(out, "utf8"));
  assert.strictEqual(d.count, 250); // seltene Panzer (10 Spieler) bleiben drin
  assert.strictEqual(d.source, "BlitzStars");
  const t = d.tanks["33"];
  assert.strictEqual(t.dmg, 1420.4);
  assert.strictEqual(t.wr, 0.515);
  assert.strictEqual(t.rec, 1200);
  assert.deepStrictEqual(t.p.wr, WR);
  assert.strictEqual(t.p.hit, undefined);
  assert.strictEqual(d.tanks["17"].n, 10); // auch seltene Panzer werden übernommen
  // zu wenige Panzer: Fehler, Datei bleibt
  fs.writeFileSync(path.join(dir, "in.json"), JSON.stringify(raw.slice(0, 20)));
  assert.throws(() => execFileSync(process.execPath, [path.join(__dirname, "..", "scripts", "update-tank-averages.mjs"), out, "--input", path.join(dir, "in.json")], { stdio: "pipe" }));
  assert.strictEqual(JSON.parse(fs.readFileSync(out, "utf8")).count, 250);
});

test("Datei aus dem Browser: reines JSON und als Webseite gespeichert", () => {
  const raw = [];
  for (let i = 1; i <= 220; i++) raw.push({ tank_id: i, number_of_players: 5000, last_update: 1797398387687,
    all: { battles: 100, damage_dealt: 1, damage_received: 100000, xp: 50000 },
    special: { winrate: 50, damagePerBattle: 1000, killsPerBattle: 0.8, spotsPerBattle: 1, hitRate: 80, survivalRate: 30 },
    percentiles: { damagePerBattle: DMG } });
  const json = JSON.stringify(raw);
  assert.strictEqual(TankAvg.parseText(json).length, 220);
  const html = "<html><head></head><body><pre style=\"word-wrap: break-word\">" + json.replace(/&/g, "&amp;") + "</pre></body></html>";
  assert.strictEqual(TankAvg.parseText(html).length, 220);
  assert.throws(() => TankAvg.parseText("<html>Just a moment...</html>"), /nicht die BlitzStars-Datei/);
  assert.throws(() => TankAvg.parseText(json.slice(0, 5000) + "]"), /unvollständig/);

  const store = {};
  global.localStorage = { getItem: (k) => store[k] || null, setItem: (k, v) => { store[k] = v; } };
  const info = TankAvg.importText(html);
  assert.strictEqual(info.count, 220);
  assert.strictEqual(info.local, true);
  assert.strictEqual(info.updated, new Date(1797398387687).toISOString());
  assert.strictEqual(TankAvg.expect(5).damage, 1000);
  assert.ok(store["wotb-stats:tank-averages"].length > 1000);
  assert.throws(() => TankAvg.importText(JSON.stringify(raw.slice(0, 10))), /nur 10 Panzer/);
  assert.strictEqual(TankAvg.info().count, 220); // alter Stand bleibt
  // dieselbe Datei noch einmal: nichts geändert, Datum der Datei wird übernommen
  const fileTime = Date.UTC(2026, 11, 20, 20, 0);
  const again = TankAvg.importText(json, fileTime);
  assert.deepStrictEqual(again.changes, { changed: 0, added: 0, same: true });
  assert.strictEqual(again.fetched, new Date(fileTime).toISOString());
  // geänderte Werte bei zwei Panzern und ein neuer Panzer werden gezählt
  const raw2 = JSON.parse(json);
  raw2[0].special.damagePerBattle = 1100; raw2[1].number_of_players = 5001;
  raw2.push(Object.assign({}, raw2[2], { tank_id: 999 }));
  const upd = TankAvg.importText(JSON.stringify(raw2));
  assert.deepStrictEqual(upd.changes, { changed: 2, added: 1, same: false });
  delete global.localStorage;
  TankAvg.setData(null);
});
