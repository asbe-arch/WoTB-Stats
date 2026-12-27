const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");
const zlib = require("node:zlib");
const Terrain = require("../js/replay-terrain.js");
const Coach = require("../js/replay-coach.js");
const Tips = require("../js/replay-tips.js");
const MAPS = require("../js/replay-maps.js");
const SPOTS = require("../js/replay-spots.js");

const N = 300;
/** Ebenes Gelände (10 m hoch); walls = [[x0, z0, x1, z1, Höhe]] als feste Häuser. */
function flat(walls) {
  const b = new Uint8Array(4 * N * N);
  for (let r = 0; r < N; r++) b[r * N] = 100;
  (walls || []).forEach(([x0, z0, x1, z1, h]) => {
    for (let z = z0; z < z1; z += 2) for (let x = x0; x < x1; x += 2) b[2 * N * N + Terrain.cell(x + 1, z + 1)] = h * 4;
  });
  return Terrain.decode(b);
}
const stand = (x, z, t1) => Array.from({ length: t1 * 2 }, (_, i) => ({ t: i / 2, x, y: 10, z, yaw: 0 }));

test("Gelände: Haus versperrt Sicht und Weg, daneben ist beides frei", () => {
  const t = flat([[-20, 0, 20, 10, 8]]);
  assert.strictEqual(t.height(100, 100), 10);
  assert.strictEqual(t.exposure(0, -30, 0, 40), 0);
  assert.strictEqual(t.exposure(60, -30, 60, 40), 3);
  assert.strictEqual(t.exposure(18, -6, 22, 60), 1);          // an der Hausecke: nur beim Herausfahren
  const way = t.route(0, -30, 0, 40);
  assert.ok(way.length > 10 && way.every((p) => !t.block[Terrain.cell(p.x, p.z)]));
  assert.ok(way.some((p) => Math.abs(p.x) > 18));
});

test("Gelände: niedrige Mauer verdeckt nur die Wanne", () => {
  const t = flat([[-40, 0, 40, 2, 1.5]]);
  assert.strictEqual(t.exposure(0, -8, 0, 120), 2);
});

test("Gelände: wo jemand gefahren ist, ist frei", () => {
  const t = flat([[-20, 0, 20, 10, 8]]);
  t.learn([[{ t: 0, x: 0, y: 10, z: -10 }, { t: 1, x: 0, y: 10, z: 20 }]]);
  assert.ok(t.route(0, -10, 0, 20).length < 25);
});

function round() {
  const stats = (o) => Object.assign({ damage: 0, received: 0, kills: 0, shots: 0, hits: 0, pens: 0, blocked: 0, assist: 0, hpMax: 1500 }, o);
  // Ich fahre offen auf drei Gegner zu und werde zerstört; südlich steht ein Haus als Deckung.
  const me = { id: 1, team: 1, tankId: 1, name: "a", stats: stats({ damage: 300, received: 1500, shots: 1, hits: 1, pens: 1 }), death: { t: 40, killer: 3 },
    track: Array.from({ length: 81 }, (_, i) => ({ t: i / 2, x: 60, y: 10, z: Math.min(0, -150 + i * 4), yaw: 0 })) };
  const mate = { id: 2, team: 1, tankId: 1, name: "b", stats: stats(), death: null, track: stand(-10, -120, 120) };
  const foe = (id, x) => ({ id, team: 2, tankId: 1, name: "g" + id, stats: stats({ damage: 500 }), death: null, track: stand(x, 100, 120) });
  const hits = [[32, 3, 1000], [34, 4, 500], [36, 3, 200], [40, 3, 0]].map(([t, attacker, hp], i, a) => ({ t, victim: 1, attacker, hp, cause: 0, dmg: (i ? a[i - 1][2] : 1500) - hp }));
  return { me: 1, cars: { 1: me, 2: mate, 3: foe(3, 30), 4: foe(4, 60), 5: foe(5, 90) }, hits, bounces: [], shots: [{ t: 31, shooter: 1 }],
    mode: "begegnung", result: "loss", duration: 120, mapId: 0 };
}
const MAP = { border: [-250, -250, 250, 250], spawns: [[60, -150], [60, 150]] };

test("Besserer Weg: weniger Gegner im Schussfeld als auf dem eigenen Weg, und fahrbar", () => {
  const t = flat([[20, -60, 100, -50, 8]]), c = Coach.run(round(), "mediumTank", t, MAP, null);
  assert.ok(c.plan.length >= 1);
  c.plan.forEach((p) => {
    assert.ok(p.most <= 2, "höchstens zwei Gegner statt drei");
    assert.ok(p.line.every((q) => Math.abs(q.x) < 250 && Math.abs(q.z) < 250));
  });
  assert.strictEqual(c.costly.length, 1);
  assert.strictEqual(c.costly[0].lost, 1500);
  assert.strictEqual(c.costly[0].facing, 3);
});

test("Tipps: Lob zuerst, teurer Moment mit Zahlen, keine leeren Texte", () => {
  const r = round(), c = Coach.run(r, "mediumTank", flat([[20, -60, 100, -50, 8]]), MAP, null);
  const tips = Tips.make(r, c, MAP, (id) => "Panzer" + id);
  assert.match(tips.good[0], /300 Schaden/);
  assert.match(tips.costly[0].title, /^0:32 bis 0:40: 1.500 HP verloren \(100 %\)$/);
  assert.match(tips.costly[0].text, /Panzer3 und Panzer4/);
  [...tips.steps, ...tips.costly, ...tips.extra].forEach((x) => assert.ok(!/undefined|NaN|null/.test(x.title + x.text), x.text));
  assert.strictEqual(Tips.region({ x: 200, z: 200 }, MAP.border), "im Nordosten");
  assert.strictEqual(Tips.region({ x: 0, z: -200 }, MAP.border), "im Süden");
  assert.strictEqual(Tips.region({ x: -200, z: 0 }, MAP.border), "im Westen");
});

test("Starke Runde: kein anderer Fahrweg, sondern Lob", () => {
  const r = round();
  r.hits = [];
  Object.assign(r.cars[1], { death: null });
  Object.assign(r.cars[1].stats, { damage: 2500, received: 0 });
  const c = Coach.run(r, "mediumTank", flat(), MAP, null), tips = Tips.make(r, c, MAP, String);
  assert.strictEqual(tips.steps.length, 0);
  assert.match(tips.good.join(" "), /Fahrweg war stark/);
});

test("Zu jeder Karte gibt es Gelände, und fast alle Stellen der Kartenseite sind dort befahrbar", () => {
  const seen = {};
  Object.entries(MAPS).forEach(([id, m]) => {
    const t = seen[m.img] = seen[m.img] || Terrain.decode(new Uint8Array(zlib.gunzipSync(fs.readFileSync(path.join(__dirname, "../data/gelaende", m.img + ".bin.gz")))));
    assert.ok(m.spawns, m.name);
    const all = Object.values(SPOTS[id] || {}).flatMap((s) => s.flatMap((x) => x.spots));
    const ok = all.filter((s) => t.free(s[1], s[2]) >= 0).length;
    assert.ok(ok >= all.length * .9, m.name + " " + ok + "/" + all.length);
  });
});
