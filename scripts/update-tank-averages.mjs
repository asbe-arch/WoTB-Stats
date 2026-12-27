/*
 * Wandelt die BlitzStars-Datei (Durchschnittswerte aller Spieler je Panzer) in die verkleinerte
 * Fassung data/tank-averages.json um, die die App für alle Nutzer mitliefert.
 *
 * BlitzStars sperrt automatische Abrufe (Cloudflare-Bot-Schutz). Deshalb:
 * https://www.blitzstars.com/api/tankaverages.json im normalen Browser öffnen, speichern, dann:
 *   node scripts/update-tank-averages.mjs data/tank-averages.json --input gespeicherte-datei.json
 * Dieselbe Umwandlung macht die App selbst beim Knopf „Werte aktualisieren“ (js/tank-averages.js).
 */
import { readFile, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";

const TankAvg = createRequire(import.meta.url)("../js/tank-averages.js");

const args = process.argv.slice(2);
const inIdx = args.indexOf("--input");
const input = inIdx >= 0 ? args.splice(inIdx, 2)[1] : null;
const out = args[0] || "data/tank-averages.json";
if (!input) throw new Error("Bitte mit --input die im Browser gespeicherte Datei angeben.");

const data = TankAvg.fromBlitzStars(TankAvg.parseText(await readFile(input, "utf8")));
await writeFile(out, JSON.stringify(data) + "\n");
console.log("Gespeichert: " + data.count + " Panzer in " + out + " (Stand " + data.updated + ")");
