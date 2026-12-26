const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");
const zlib = require("node:zlib");
const Replay = require("../js/replay.js");
const MAPS = require("../js/replay-maps.js");

// Baut ein kleines, erfundenes Replay: zwei Spieler, Beginn bei 10 s
const ME = 5001, FOE = 5002, AVATAR = 9;
const vi = (n) => { const o = []; do { let b = n % 128; n = Math.floor(n / 128); if (n) b |= 128; o.push(b); } while (n); return o; };
const ld = (f, b) => [...vi(f * 8 + 2), ...vi(b.length), ...b];
const v = (f, n) => [...vi(f * 8), ...vi(n)];
const s = (x) => [...Buffer.from(x)];
const u16 = (n) => [n & 255, n >> 8];
const u32 = (n) => { const b = Buffer.alloc(4); b.writeUInt32LE(n); return [...b]; };
const f32 = (...a) => a.flatMap((n) => { const b = Buffer.alloc(4); b.writeFloatLE(n); return [...b]; });
const packet = (type, t, b) => [...u32(b.length), ...u32(type), ...f32(t), ...b];
const call = (t, id, sub, b) => packet(8, t, [...u32(id), ...u32(sub), ...u32(b.length), ...b]);
const pos = (t, id, x, z, yaw) => packet(10, t, [...u32(id), ...u32(1), ...u32(0), ...f32(x, 5, z, 0, 0, 0, yaw, 0, 0), 0]);
const len = (b) => (b.length < 255 ? [b.length] : [255, ...u16(b.length), 0]);

function files(o) {
  const n = Object.assign({ arena: 48, damage: 1, shot: 29, end: 20, hit: 8 }, o);
  const arena = (t, f, m) => call(t, AVATAR, n.arena, [...vi(f), ...len(m), ...m]);
  const car = (id, tank, name, team, acc) => ld(1, [...v(1, id), ...ld(2, [...u16(tank), 0]), ...ld(3, s(name)), ...v(4, team), ...v(7, acc), ...ld(19, s("x".repeat(120)))]);
  const shot = (t, who, id, x0, z0, x1, z1) => [...call(t, who === ME ? AVATAR : AVATAR, n.shot, [...u32(who), ...u32(id), 4, ...f32(x0, 5, z0, 1, 1, 1, 9)]),
    ...call(t + .1, AVATAR, n.end, [...u32(id), ...f32(x1, 5, z1)])];
  const hit = (t, by, on) => call(t, on, n.hit, [...u32(by), ...u32(on), 1, 3, 0, 0, 0]);
  const dmg = (t, by, on, hp, cause) => call(t, on, n.damage, [...u16(hp), ...u32(by), cause || 0]);
  const data = [...u32(0x12345678), ...Array(8).fill(0), 2, 65, 66, 6, ...s("11.0.0"), 1,
    ...arena(0, 1, ld(1, [...car(ME, 20305, "Spieler123", 1, 77), ...car(FOE, 2657, "Gegner456", 2, 88)])),
    ...arena(10, 3, ld(3, [...v(1, 3), ...v(3, 420)])),
    ...[8, 12, 13, 14, 15, 16, 17, 18, 19, 20].flatMap((t) => pos(t, ME, 0, t * 10, 0)),
    ...[12, 13].flatMap((t) => pos(t, FOE, 100, t * 10, 0)), ...[17, 18, 19].flatMap((t) => pos(t, FOE, 0, -20, 0)),
    ...shot(12, ME, 700, 0, 120, 100, 120), ...hit(12.1, ME, FOE), ...dmg(12.1, ME, FOE, 1300),
    ...shot(14, ME, 701, 0, 140, 50, 200),
    ...arena(15, 13, ld(12, [...v(1, 1), ...v(2, 305)])),
    ...shot(17, FOE, 702, 0, -20, 0, 170), ...hit(17.1, FOE, ME),
    ...shot(18, FOE, 703, 0, -20, 0, 180), ...hit(18.1, FOE, ME), ...dmg(18.1, FOE, ME, 200),
    ...dmg(18.5, FOE, ME, 150, 1),
    ...shot(19, FOE, 704, 0, -20, 0, 190), ...hit(19.1, FOE, ME), ...dmg(19.1, FOE, ME, 65533),
    ...arena(19.1, 6, ld(6, [...v(1, ME), ...v(2, FOE)])),
    ...arena(30, 3, ld(3, [...v(1, 4), ...v(3, 60)]))];
  const row = (id, acc, team, tank, d) => ld(301, [...v(1, id), ...ld(2, [...v(8, d), ...v(101, acc), ...v(102, team), ...v(103, tank), ...v(125, 1500)])]);
  const nick = (acc, name) => ld(201, [...v(1, acc), ...ld(2, ld(1, s(name)))]);
  const res = [...v(1, 65536 + 2), ...v(3, 2), ...ld(8, v(101, 77)), ...nick(77, "Spieler123"), ...nick(88, "Gegner456"),
    ...row(ME, 77, 1, 20305, 200), ...row(FOE, 88, 2, 2657, 1500)];
  return {
    "meta.json": Buffer.from(JSON.stringify({ version: "11.0.0", dbid: "77", playerName: "Spieler123", mapId: 2, battleStartTime: "1798251028" })),
    "data.wotreplay": Buffer.from(data),
    "battle_results.dat": Buffer.from([0x80, 2, 0x8a, 1, 5, 0x54, ...u32(res.length), ...res, 0x86, 0x71, 1, 0x2e])
  };
}

function zip(list) {
  const parts = [], dir = [];
  let at = 0;
  Object.entries(list).forEach(([name, data], i) => {
    const packed = i ? zlib.deflateRawSync(data) : data, h = Buffer.alloc(30), c = Buffer.alloc(46);
    h.writeUInt32LE(0x04034b50); h.writeUInt16LE(name.length, 26);
    c.writeUInt32LE(0x02014b50); c.writeUInt16LE(i ? 8 : 0, 10); c.writeUInt32LE(packed.length, 20); c.writeUInt16LE(name.length, 28); c.writeUInt32LE(at, 42);
    parts.push(h, Buffer.from(name), packed);
    dir.push(c, Buffer.from(name));
    at += 30 + name.length + packed.length;
  });
  const e = Buffer.alloc(22);
  e.writeUInt32LE(0x06054b50); e.writeUInt16LE(Object.keys(list).length, 10); e.writeUInt32LE(at, 16);
  return new Uint8Array(Buffer.concat([...parts, ...dir, e]));
}

const short = (r) => r.events.map((e) => [Math.round(e.t * 10) / 10, e.type, e.dmg ?? null, e.dir ?? null]);
const EXPECTED = [[2, "hit", 200, null], [4, "miss", null, null], [7.1, "blocked", null, "rear"], [8.1, "taken", 1300, "rear"],
  [8.5, "fire", 50, null], [9.1, "taken", 150, "rear"], [9.1, "dead", null, null]];

test("liest eine ganze Replay-Datei: Runde, Schüsse, Treffer und Zerstörung", async () => {
  const r = await Replay.read(zip(files()));
  assert.equal(r.player, "Spieler123");
  assert.equal(r.mode, "herrschaft");
  assert.equal(r.result, "loss");
  assert.equal(r.me, ME);
  assert.equal(r.cars[FOE].tankId, 2657);
  assert.ok(Math.abs(r.duration - 20) < .01);
  assert.deepStrictEqual(short(r), EXPECTED);
  assert.equal(r.events[0].dist, 100);
  assert.deepStrictEqual(r.score.map((x) => [x.team, x.points]), [[1, 305]]);
});

test("andere Nachrichtennummern (andere Spielversion) ändern nichts", () => {
  assert.deepStrictEqual(short(Replay.analyse(files({ arena: 47, damage: 3, shot: 28, end: 19, hit: 7 }))), EXPECTED);
});

test("ohne Endergebnis gibt es trotzdem den Zeitablauf", () => {
  const f = files();
  delete f["battle_results.dat"];
  const r = Replay.analyse(f);
  assert.equal(r.result, "");
  assert.equal(r.events[0].dmg, null, "HP vorher unbekannt");
  assert.deepStrictEqual(r.events.map((e) => e.type), EXPECTED.map((e) => e[1]));
});

test("Position: dazwischen gerechnet, nach Verschwinden letzter bekannter Ort", () => {
  const r = Replay.analyse(files()), foe = r.cars[FOE];
  assert.equal(Replay.at(foe, 1), null);
  assert.deepStrictEqual([Replay.at(foe, 2.5).z, Replay.at(foe, 2.5).seen], [125, true]);
  assert.deepStrictEqual([Replay.at(foe, 5).z, Replay.at(foe, 5).seen], [130, false]);
});

test("andere Dateien werden abgelehnt", async () => {
  await assert.rejects(Replay.read(new Uint8Array(100)));
  await assert.rejects(Replay.read(zip({ "a.txt": Buffer.from("x") })));
});

test("zu jeder Karte gibt es ein Bild und sinnvolle Grenzen", () => {
  Object.entries(MAPS).forEach(([id, m]) => {
    assert.ok(m.name, id);
    assert.ok(fs.existsSync(path.join(__dirname, "../img/replay", m.img + ".webp")), m.img);
    assert.ok(m.rect[0] <= m.border[0] && m.rect[1] <= m.border[1] && m.rect[2] >= m.border[2] && m.rect[3] >= m.border[3], id);
  });
});
