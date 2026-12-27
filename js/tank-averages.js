/*
 * Durchschnittswerte aller Spieler je Panzer (Quelle: BlitzStars, alle Server).
 * BlitzStars sperrt automatische Abrufe (Cloudflare), deshalb kommen die Daten so in die App:
 * - data/tank-averages.json im Repository (für alle Nutzer, erzeugt mit scripts/update-tank-averages.mjs)
 * - oder per Knopf in der App: Datei im Browser öffnen, speichern und auswählen (nur dieser Browser).
 * Es gilt der neuere Stand. Fehlt ein Panzer, gelten weiter die Schätzwerte aus classes.js.
 */
(function (root) {
  "use strict";

  var URL_RAW = "https://www.blitzstars.com/api/tankaverages.json";
  var FILE = "data/tank-averages.json";
  var LOCAL_KEY = "wotb-stats:tank-averages";
  var MIN_PLAYERS = 100;     // darunter ist der Schnitt zu unsicher
  var KEEP_PLAYERS = 1;      // jeder Panzer aus der Datei wird gespeichert, damit der Vergleich alle zeigen kann
  var MIN_TANKS = 200;       // weniger Panzer heißt: falsche oder kaputte Datei
  var data = null;
  var loading = null;

  function setData(d) { data = d && d.tanks ? d : null; }
  function info() { return data ? { source: data.source, url: data.url, updated: data.updated, fetched: data.fetched, count: data.count, local: !!data.local, keep: data.keep || 50 } : null; }

  // ---------- BlitzStars-Datei verkleinern ----------

  function r(x, d) {
    if (typeof x !== "number" || !isFinite(x)) return null;
    var f = Math.pow(10, d);
    return Math.round(x * f) / f;
  }
  function deciles(arr, d, scale) {
    if (!Array.isArray(arr) || arr.length !== 9 || arr.some(function (x) { return typeof x !== "number" || !isFinite(x); })) return null;
    return arr.map(function (x) { return r(x * (scale || 1), d); });
  }

  /** Text der gespeicherten Datei lesen: reines JSON oder eine als Webseite gespeicherte Fassung (JSON in <pre>). */
  function parseText(text) {
    text = String(text || "");
    var a = text.indexOf("["), b = text.lastIndexOf("]");
    if (a < 0 || b <= a) throw new Error("Das ist nicht die BlitzStars-Datei (keine Panzerliste gefunden).");
    var json = text.slice(a, b + 1);
    if (text.trim().charAt(0) === "<") json = json.replace(/&quot;/g, "\"").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");
    try { return JSON.parse(json); } catch (e) { throw new Error("Die Datei ist unvollständig oder beschädigt. Bitte noch einmal speichern."); }
  }

  /** Aus der BlitzStars-Liste nur das, was die App braucht. Wirft einen Fehler bei falscher Datei. */
  function fromBlitzStars(raw) {
    if (!Array.isArray(raw)) throw new Error("Das ist nicht die BlitzStars-Datei.");
    var tanks = {}, newest = 0, count = 0;
    raw.forEach(function (t) {
      var s = t && t.special, a = t && t.all, p = (t && t.percentiles) || {};
      if (!t || !t.tank_id || !s || !a || !(a.battles > 0)) return;
      if (!(t.number_of_players >= KEEP_PLAYERS)) return;
      var e = {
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
      if (e.dmg === null || e.wr === null) return;
      Object.keys(e.p).forEach(function (k) { if (!e.p[k]) delete e.p[k]; });
      tanks[t.tank_id] = e;
      count++;
      if (t.last_update > newest) newest = t.last_update;
    });
    if (count < MIN_TANKS) throw new Error("In der Datei stehen nur " + count + " Panzer. Das ist nicht die vollständige BlitzStars-Datei.");
    return {
      source: "BlitzStars",
      url: "https://www.blitzstars.com/",
      note: "Durchschnitt aller Spieler je Panzer (alle Server). p = Dezile 10 % … 90 %.",
      fetched: new Date().toISOString(),
      updated: newest ? new Date(newest).toISOString() : null,
      count: count,
      keep: KEEP_PLAYERS,   // ab so vielen Spielern gespeichert (ältere Stände: 50, ohne Feld)
      tanks: tanks
    };
  }

  // ---------- Abfragen ----------

  /**
   * Rohdaten eines Panzers oder null. min: so viele Spieler muss die Stichprobe haben
   * (Standard MIN_PLAYERS; für die reine Anzeige im Vergleich reicht 1).
   */
  function raw(id, min) {
    var t = data && id ? data.tanks[id] : null;
    return t && t.n >= (min || MIN_PLAYERS) ? t : null;
  }

  /**
   * Werte eines durchschnittlichen Spielers auf diesem Panzer, im selben Format wie Classes.expect().
   * Null, wenn es keine echten Daten gibt.
   */
  function expect(id, tier, type, min) {
    var t = raw(id, min);
    if (!t) return null;
    var rec = t.rec || t.dmg;
    return {
      tier: tier || null,
      type: type || null,
      damage: t.dmg,
      damageReceived: rec,
      damageRatio: rec ? t.dmg / rec : 1,
      spotted: t.spot,
      frags: t.frags,
      survival: t.surv,
      accuracy: t.hit,
      xp: t.xp,
      winRate: t.wr,
      players: t.n,
      real: true
    };
  }

  /**
   * Wie viel Prozent der Spieler hat man mit diesem Wert auf dem Panzer hinter sich?
   * key: dmg, wr, frags, spot, hit, surv. Wert in derselben Einheit (Siegquote 0–1).
   * Liefert 0–100 (linear zwischen den Dezilen; unter 10 % und über 90 % grob geschätzt) oder null.
   */
  function percentile(id, key, value, min) {
    var t = raw(id, min);
    var p = t && t.p && t.p[key];
    if (!p || typeof value !== "number" || !isFinite(value)) return null;
    if (value <= p[0]) {
      var lo = p[0] - (p[1] - p[0]) * 2;             // grob: zwei Dezil-Schritte bis 0 %
      return Math.max(0, 10 * (value - lo) / (p[0] - lo || 1));
    }
    if (value >= p[8]) {
      var hi = p[8] + (p[8] - p[7]) * 2;
      return Math.min(100, 90 + 10 * (value - p[8]) / (hi - p[8] || 1));
    }
    for (var i = 0; i < 8; i++) {
      if (value <= p[i + 1]) return 10 * (i + 1) + 10 * (value - p[i]) / (p[i + 1] - p[i] || 1);
    }
    return 90;
  }

  /** "besser als 63 % der Spieler" / "unter den besten 10 %" / "unter den schwächsten 10 %" */
  function pctText(x) {
    if (x === null || x === undefined) return "";
    if (x >= 90) return "unter den besten 10 % der Spieler";
    if (x < 10) return "unter den schwächsten 10 % der Spieler";
    return "besser als " + Math.round(x) + " % der Spieler";
  }

  // ---------- Laden und Speichern im Browser ----------

  function newer(a, b) {
    if (!a) return b; if (!b) return a;
    return (b.updated || "") > (a.updated || "") ? b : a;
  }

  function readLocal() {
    try { var d = JSON.parse(localStorage.getItem(LOCAL_KEY)); if (d && d.tanks) { d.local = true; return d; } } catch (e) { /* ignorieren */ }
    return null;
  }

  /** Lädt die Datei aus dem Repository und den im Browser gespeicherten Stand; der neuere gilt. */
  function load(base) {
    if (loading) return loading;
    var local = typeof localStorage !== "undefined" ? readLocal() : null;
    var remote = typeof fetch === "undefined" ? Promise.resolve(null)
      : fetch((base || "") + FILE, { cache: "no-cache" }).then(function (x) { return x.ok ? x.json() : null; }).catch(function () { return null; });
    loading = remote.then(function (d) { setData(newer(d && d.tanks ? d : null, local)); return info(); });
    return loading;
  }

  /** Neu laden, wenn sich der gespeicherte Stand geändert hat (z. B. durch einen Import). */
  function reload(base) { loading = null; return load(base); }

  /**
   * Vergleicht zwei Stände: wie viele Panzer haben andere Werte (Schaden, Siegquote, Spielerzahl)
   * oder sind neu? Ohne alten Stand: null.
   */
  function diff(prev, next) {
    if (!prev || !prev.tanks || !next || !next.tanks) return null;
    var changed = 0, added = 0;
    Object.keys(next.tanks).forEach(function (id) {
      var a = prev.tanks[id], b = next.tanks[id];
      if (!a) { added++; return; }
      if (a.dmg !== b.dmg || a.wr !== b.wr || a.n !== b.n) changed++;
    });
    return { changed: changed, added: added, same: changed === 0 && added === 0 };
  }

  /**
   * Eine im Browser gespeicherte BlitzStars-Datei übernehmen. fileTime: Zeitpunkt, an dem die Datei
   * gespeichert wurde (File.lastModified), sonst jetzt. Liefert info() plus changes (Vergleich mit dem
   * bisherigen Stand) oder wirft einen Fehler mit Erklärung.
   */
  function importText(text, fileTime) {
    var d = fromBlitzStars(parseText(text));
    if (fileTime && isFinite(fileTime)) d.fetched = new Date(fileTime).toISOString();
    var changes = diff(data, d);
    try { localStorage.setItem(LOCAL_KEY, JSON.stringify(d)); } catch (e) { throw new Error("Der Browser hat keinen Platz zum Speichern der Werte."); }
    d.local = true;
    setData(d);
    var inf = info();
    inf.changes = changes;
    return inf;
  }

  var api = {
    setData: setData, info: info, raw: raw, expect: expect, percentile: percentile, pctText: pctText, load: load, reload: reload,
    parseText: parseText, fromBlitzStars: fromBlitzStars, importText: importText, diff: diff,
    MIN_PLAYERS: MIN_PLAYERS, URL_RAW: URL_RAW
  };
  root.TankAvg = api;
  if (typeof module !== "undefined") module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
