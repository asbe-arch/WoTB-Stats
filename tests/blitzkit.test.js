const test = require("node:test");
const assert = require("node:assert");
const BlitzKit = require("../js/blitzkit.js");

// Kleiner Protobuf-Encoder, nur für den Test
const vi = (n) => { const o = []; do { let b = n & 0x7f; n = Math.floor(n / 128); if (n) b |= 0x80; o.push(b); } while (n); return o; };
const ld = (f, bytes) => [...vi(f * 8 + 2), ...vi(bytes.length), ...bytes];
const s = (x) => [...Buffer.from(x, "utf8")];
const v = (f, n) => [...vi(f * 8), ...vi(n)];
const fl = (f) => [...vi(f * 8 + 5), 0, 0, 128, 63];
const names = (o) => Object.entries(o).flatMap(([k, val]) => ld(1, [...ld(1, s(k)), ...ld(2, s(val))]));
const entry = (id, fields) => ld(1, [...v(1, id), ...ld(2, fields)]);

test("liest Name, Stufe, Typ, Nation, Premium und HP", () => {
  const is2 = [...v(1, 25601), ...ld(2, s("is-2-shielded")), ...v(10, 1850), ...ld(11, s("ussr")),
    ...ld(12, names({ ru: "ИС-2 экранированный", en: "IS-2 shielded" })), ...v(13, 1), ...v(16, 7), ...v(17, 2),
    ...ld(20, [8, 1, 18, 3, 97, 98, 99]), ...fl(25)];
  const light = [...v(1, 1), ...ld(12, names({ en: "MS-1" })), ...v(16, 1)]; // Klasse/Typ fehlen = 0
  const td = [...v(1, 27137), ...ld(12, names({ en: "K-2" })), ...v(13, 2), ...v(16, 8), ...v(17, 3)];
  const buf = Uint8Array.from([...entry(25601, is2), ...entry(1, light), ...entry(27137, td)]);
  const out = BlitzKit.decode(buf);
  assert.deepStrictEqual(out[25601], { name: "IS-2 shielded", tier: 7, type: "heavyTank", nation: "ussr", premium: true, hp: 1850, src: "blitzkit" });
  assert.strictEqual(out[1].type, "lightTank");
  assert.strictEqual(out[1].premium, false);
  assert.strictEqual(out[27137].type, "AT-SPG");
  assert.strictEqual(out[27137].premium, true);
});

test("überspringt Einträge ohne Namen oder Stufe", () => {
  const buf = Uint8Array.from([...entry(5, [...v(1, 5), ...v(16, 3)]), ...entry(6, [...v(1, 6), ...ld(12, names({ en: "X" }))])]);
  assert.deepStrictEqual(BlitzKit.decode(buf), {});
});

test("kaputte Daten werfen einen Fehler statt Unsinn zu liefern", () => {
  assert.throws(() => BlitzKit.decode(Uint8Array.from([10, 200, 1, 2])));
});

test("ohne fetch: leeres Ergebnis", async () => {
  const saved = globalThis.fetch;
  delete globalThis.fetch;
  try { assert.deepStrictEqual(await BlitzKit.lookup([1]), {}); }
  finally { globalThis.fetch = saved; }
});

test("Panzerbild: erst Wargaming, dann BlitzKit", () => {
  const bk = "https://api.blitzkit.app/tanks/27137/icons/big.webp";
  assert.deepStrictEqual(BlitzKit.images(27137, undefined), [bk]);
  assert.deepStrictEqual(BlitzKit.images(27137, "https://wg/x.png"), ["https://wg/x.png", bk]);
  assert.deepStrictEqual(BlitzKit.images(null, undefined), []);
});
