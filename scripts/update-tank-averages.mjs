/*
 * Lädt die Durchschnittswerte aller Spieler je Panzer von BlitzStars und speichert eine
 * verkleinerte Fassung in data/tank-averages.json (nur, was die App braucht).
 * BlitzStars sperrt automatische Abrufe (Cloudflare-Bot-Schutz, auch für GitHub Actions). Deshalb:
 * Datei im normalen Browser öffnen und speichern, dann mit --input umwandeln.
 *
 * Quelle: https://www.blitzstars.com/api/tankaverages.json
 * Je Panzer: Mittelwerte und Dezile (10 %, 20 %, … 90 %) von bis zu 10.000 Spielern, alle Server zusammen.
 *
 * Aufruf: node scripts/update-tank-averages.mjs [Ausgabedatei] [--input datei.json]
 */
import { readFile, writeFile } from "node:fs/promises";

const URL = "https://www.blitzstars.com/api/tankaverages.json";
const MIN_TANKS = 200;      // weniger Panzer heißt: Antwort kaputt, alte Datei behalten
const MIN_PLAYERS = 50;     // Panzer mit weniger Spielern sind zu unsicher

const args = process.argv.slice(2);
const inIdx = args.indexOf("--input");
const input = inIdx >= 0 ? args.splice(inIdx, 2)[1] : null;
const out = args[0] || "data/tank-averages.json";

function r(x, d) {
  if (typeof x !== "number" || !isFinite(x)) return null;
  const f = Math.pow(10, d);
  return Math.round(x * f) / f;
}
function deciles(arr, d, scale) {
  if (!Array.isArray(arr) || arr.length !== 9 || arr.some((x) => typeof x !== "number" || !isFinite(x))) return null;
  return arr.map((x) => r(x * (scale || 1), d));
}

async function load() {
  if (input) return JSON.parse(await readFile(input, "utf8"));
  const res = await fetch(URL, { headers: { Accept: "application/json" } });
  if (!res.ok) {
    // Für die Fehlersuche: wer hat abgelehnt (z. B. Schutzdienst vor der Seite) und warum
    const head = ["server", "cf-ray", "cf-mitigated", "content-type"].map((h) => h + ": " + res.headers.get(h)).join(", ");
    const body = (await res.text()).replace(/\s+/g, " ").slice(0, 300);
    throw new Error("BlitzStars antwortet mit HTTP " + res.status + " (" + head + ") " + body);
  }
  return res.json();
}

const raw = await load();
if (!Array.isArray(raw)) throw new Error("Unerwartetes Format: kein Array");

const tanks = {};
let newest = 0;
for (const t of raw) {
  const s = t && t.special, a = t && t.all, p = (t && t.percentiles) || {};
  if (!t || !t.tank_id || !s || !a || !(a.battles > 0)) continue;
  if (!(t.number_of_players >= MIN_PLAYERS)) continue;
  const e = {
    n: t.number_of_players,                       // Spieler in der Stichprobe
    wr: r(s.winrate / 100, 4),                    // Siegquote
    dmg: r(s.damagePerBattle, 1),                 // Schaden pro Gefecht
    rec: r(a.damage_received / a.battles, 1),     // erhaltener Schaden pro Gefecht
    xp: r(a.xp / a.battles, 1),                   // EP pro Gefecht
    frags: r(s.killsPerBattle, 3),
    spot: r(s.spotsPerBattle, 3),
    hit: r(s.hitRate / 100, 4),
    surv: r(s.survivalRate / 100, 4),
    p: {
      dmg: deciles(p.damagePerBattle, 0),
      wr: deciles(p.winRate, 4, 0.01),
      frags: deciles(p.killsPerBattle, 3),
      spot: deciles(p.spotsPerBattle, 3),
      hit: deciles(p.hitRate, 4, 0.01),
      surv: deciles(p.survivalRate, 4, 0.01)
    }
  };
  if (e.dmg === null || e.wr === null) continue;
  Object.keys(e.p).forEach((k) => { if (!e.p[k]) delete e.p[k]; });
  tanks[t.tank_id] = e;
  if (t.last_update > newest) newest = t.last_update;
}

const count = Object.keys(tanks).length;
if (count < MIN_TANKS) throw new Error("Nur " + count + " Panzer in der Antwort, alte Datei bleibt");

const data = {
  source: "BlitzStars",
  url: "https://www.blitzstars.com/",
  note: "Durchschnitt aller Spieler je Panzer (alle Server). p = Dezile 10 % … 90 %.",
  fetched: new Date().toISOString(),
  updated: newest ? new Date(newest).toISOString() : null,
  count,
  tanks
};
await writeFile(out, JSON.stringify(data) + "\n");
console.log("Gespeichert: " + count + " Panzer in " + out);
