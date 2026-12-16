/*
 * Durchschnittswerte aller Spieler je Panzer (Quelle: BlitzStars, alle Server).
 * Die Datei data/tank-averages.json wird aus einer im Browser gespeicherten BlitzStars-Datei erzeugt
 * (scripts/update-tank-averages.mjs). Fehlt sie oder ein Panzer, gelten weiter die Schätzwerte
 * aus classes.js. Reine Funktionen plus ein kleiner Lader für den Browser.
 */
(function (root) {
  "use strict";

  var FILE = "data/tank-averages.json";
  var MIN_PLAYERS = 100;     // darunter ist der Schnitt zu unsicher
  var data = null;
  var loading = null;

  function setData(d) { data = d && d.tanks ? d : null; }
  function info() { return data ? { source: data.source, url: data.url, updated: data.updated, fetched: data.fetched, count: data.count } : null; }

  /** Rohdaten eines Panzers oder null. */
  function raw(id) {
    var t = data && id ? data.tanks[id] : null;
    return t && t.n >= MIN_PLAYERS ? t : null;
  }

  /**
   * Werte eines durchschnittlichen Spielers auf diesem Panzer, im selben Format wie Classes.expect().
   * Null, wenn es keine echten Daten gibt.
   */
  function expect(id, tier, type) {
    var t = raw(id);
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
  function percentile(id, key, value) {
    var t = raw(id);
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

  /** Lädt die Datei einmal (Browser). Fehler werden still ignoriert. */
  function load(base) {
    if (loading) return loading;
    if (typeof fetch === "undefined") return Promise.resolve(null);
    loading = fetch((base || "") + FILE, { cache: "no-cache" })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (d) { setData(d); return info(); })
      .catch(function () { return null; });
    return loading;
  }

  var api = { setData: setData, info: info, raw: raw, expect: expect, percentile: percentile, pctText: pctText, load: load, MIN_PLAYERS: MIN_PLAYERS };
  root.TankAvg = api;
  if (typeof module !== "undefined") module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
