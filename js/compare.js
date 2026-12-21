/*
 * Vergleich zweier Panzer eines Spielers: Kennzahlen, Zeilen mit dem jeweils besseren Wert und Kurzfazit.
 * Reine Funktionen ohne DOM, damit sie im Browser und in Node (Tests) laufen.
 */
(function (root) {
  "use strict";
  var TankAvg = root.TankAvg || (typeof require !== "undefined" ? require("./tank-averages.js") : null);

  var MIN_PCT = 10;   // ab so vielen Gefechten wird mit allen Spielern verglichen (wie im Profil)
  var FEW = 50;       // darunter schwanken die Schnitte noch stark

  function num(x) { return typeof x === "number" && isFinite(x) ? x : 0; }
  function div(a, b) { return b ? a / b : null; }
  function fmt(n, d) {
    if (n === null || n === undefined || isNaN(n)) return "–";
    return n.toLocaleString("de-DE", { maximumFractionDigits: d || 0, minimumFractionDigits: d || 0 });
  }
  function pct(x) { return x === null || x === undefined ? "–" : fmt(x * 100, 1) + " %"; }
  function mmss(s) {
    if (s === null || s === undefined) return "–";
    s = Math.round(s);
    return Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0") + " min";
  }

  /** Alle Werte eines Panzers pro Gefecht. t: Eintrag aus tanks/stats, v: Panzerinfo (darf fehlen). */
  function tankValues(t, v) {
    var a = (t && t.all) || {}, n = num(a.battles);
    if (!n) return null;
    v = v || {};
    var avg = TankAvg ? TankAvg.expect(t.tank_id, v.tier, v.type) : null;
    var damage = num(a.damage_dealt) / n, winRate = num(a.wins) / n;
    var rated = avg && n >= MIN_PCT;
    return {
      id: t.tank_id,
      name: v.name || "Panzer #" + t.tank_id,
      tier: v.tier || null,
      type: v.type || null,
      battles: n,
      wins: num(a.wins),
      winRate: winRate,
      survival: num(a.survived_battles) / n,
      xp: num(a.xp) / n,
      damage: damage,
      damageReceived: num(a.damage_received) / n,
      damageRatio: div(num(a.damage_dealt), num(a.damage_received)),
      hpRatio: v.hp ? damage / v.hp : null,
      frags: a.frags ? a.frags / n : null,          // Wargaming liefert je Panzer oft 0: dann unbekannt
      accuracy: div(num(a.hits), num(a.shots)),
      hits: num(a.hits) / n,
      spotted: num(a.spotted) / n,
      lifetime: t.battle_life_time ? t.battle_life_time / n : null,
      dmgPct: rated ? TankAvg.percentile(t.tank_id, "dmg", damage) : null,
      wrPct: rated ? TankAvg.percentile(t.tank_id, "wr", winRate) : null,
      avg: avg
    };
  }

  function n0(x) { return fmt(x); }
  function n1(x) { return fmt(x, 1); }
  function n2(x) { return fmt(x, 2); }
  function better(x) { return x === null || x === undefined ? "–" : fmt(x) + " %"; }

  /*
   * avg: Feld im Schnitt aller Spieler. neutral: Mehr ist hier nicht automatisch besser, deshalb kein Sieger.
   * optional: Zeile nur zeigen, wenn mindestens ein Panzer den Wert hat.
   */
  var GROUPS = [
    { title: "Ergebnis", rows: [
      { key: "winRate", label: "Siegquote", f: pct, avg: "winRate" },
      { key: "survival", label: "Überlebt", f: pct, avg: "survival" },
      { key: "xp", label: "Ø EP", f: n0, avg: "xp" }
    ] },
    { title: "Schaden pro Gefecht", rows: [
      { key: "damage", label: "Verursacht", f: n0, avg: "damage" },
      { key: "damageReceived", label: "Erhalten", f: n0, avg: "damageReceived", neutral: true },
      { key: "damageRatio", label: "Schadens\u00adverhältnis", f: n2, avg: "damageRatio" },
      { key: "hpRatio", label: "Schaden/HP", f: n2, optional: true },
      { key: "frags", label: "Abschüsse", f: n2, avg: "frags", optional: true }
    ] },
    { title: "Treffen und Aufklären", rows: [
      { key: "accuracy", label: "Trefferquote", f: pct, avg: "accuracy" },
      { key: "hits", label: "Treffer pro Gefecht", f: n1, neutral: true },
      { key: "spotted", label: "Aufgeklärt pro Gefecht", f: n2, avg: "spotted" }
    ] },
    { title: "Besser als … aller Spieler auf dem Panzer", rows: [
      { key: "dmgPct", label: "Beim Schaden", f: better, optional: true, max: 100 },
      { key: "wrPct", label: "Bei der Siegquote", f: better, optional: true, max: 100 }
    ] },
    { title: "Erfahrung", rows: [
      { key: "battles", label: "Gefechte", f: n0, neutral: true },
      { key: "lifetime", label: "Zeit im Gefecht", f: mmss, neutral: true, optional: true }
    ] }
  ];

  /** Gruppen mit fertigen Zeilen: Texte, Balkenlängen (0–1) und Sieger ("a", "b" oder null). */
  function compare(a, b) {
    return GROUPS.map(function (g) {
      return { title: g.title, rows: g.rows.filter(function (r) {
        return !r.optional || a[r.key] !== null || b[r.key] !== null;
      }).map(function (r) {
        var x = a[r.key], y = b[r.key];
        var known = x !== null && y !== null;
        var max = r.max || Math.max(num(x), num(y)) || 1;
        var ta = r.f(x), tb = r.f(y);
        return {
          key: r.key, label: r.label, a: ta, b: tb, neutral: !!r.neutral,
          barA: num(x) / max, barB: num(y) / max,
          // Gleiche Anzeige heißt Gleichstand, auch wenn sich die Nachkommastellen unterscheiden
          win: r.neutral || !known || ta === tb ? null : x > y ? "a" : "b",
          avgA: r.avg && a.avg ? r.f(a.avg[r.avg]) : null,
          avgB: r.avg && b.avg ? r.f(b.avg[r.avg]) : null
        };
      }) };
    }).filter(function (g) { return g.rows.length; });
  }

  /** Ist der Unterschied der Siegquoten mehr als Zufall? (zwei Anteile, 95 %) */
  function winDiffSure(a, b) {
    var p = (a.wins + b.wins) / (a.battles + b.battles);
    var se = Math.sqrt(p * (1 - p) * (1 / a.battles + 1 / b.battles));
    return se > 0 && Math.abs(a.winRate - b.winRate) / se >= 1.96;
  }

  /** Kurzfazit in ganzen Sätzen, nur aus den Zahlen. */
  function summary(a, b) {
    var out = [];
    var w = a.winRate >= b.winRate ? a : b, l = w === a ? b : a;
    if (pct(w.winRate) === pct(l.winRate)) out.push("Du gewinnst mit beiden Panzern gleich oft (" + pct(w.winRate) + ").");
    else out.push("Öfter gewinnst du mit " + w.name + ": " + pct(w.winRate) + " statt " + pct(l.winRate) + "." +
      (winDiffSure(a, b) ? "" : " Bei dieser Anzahl an Gefechten kann dieser Unterschied aber noch Zufall sein."));

    w = a.damage >= b.damage ? a : b; l = w === a ? b : a;
    if (fmt(w.damage) === fmt(l.damage)) out.push("Du machst mit beiden Panzern gleich viel Schaden (" + fmt(w.damage) + " pro Gefecht).");
    else out.push("Mehr Schaden machst du mit " + w.name + ": " + fmt(w.damage) + " statt " + fmt(l.damage) + " pro Gefecht.");

    var tiers = a.tier && b.tier && a.tier !== b.tier;
    if (a.dmgPct !== null && b.dmgPct !== null) {
      w = a.dmgPct >= b.dmgPct ? a : b; l = w === a ? b : a;
      out.push(better(w.dmgPct) === better(l.dmgPct)
        ? "Gemessen an allen Spielern auf dem jeweiligen Panzer bist du beim Schaden mit beiden gleich gut (besser als " + better(w.dmgPct) + ")."
        : "Gemessen an allen Spielern auf dem jeweiligen Panzer bist du beim Schaden mit " + w.name + " stärker: besser als " + better(w.dmgPct) + " statt " + better(l.dmgPct) + ".");
    } else if (tiers) {
      out.push("Die Panzer haben verschiedene Stufen. Auf der höheren Stufe ist mehr Schaden normal, deshalb zeigt der Schaden allein nicht, welchen du besser fährst.");
    }
    [a, b].forEach(function (t) {
      if (t.battles < FEW) out.push("Mit " + t.name + " hast du erst " + fmt(t.battles) + (t.battles === 1 ? " Gefecht" : " Gefechte") + ". Die Werte schwanken noch stark.");
    });
    return out.map(function (x) { return x.replace(/ %/g, "\u00a0%"); }); // kein Zeilenumbruch vor %
  }

  /** Panzer mit Gefechten, meistgespielte zuerst. */
  function sortTanks(tanks) {
    return (tanks || []).filter(function (t) { return t.all && num(t.all.battles) > 0; })
      .sort(function (x, y) { return y.all.battles - x.all.battles; });
  }

  /** Auswahl [a, b]: gewünschte IDs, soweit vorhanden und verschieden, sonst die meistgespielten Panzer. */
  function pickPair(tanks, wantA, wantB) {
    var ids = sortTanks(tanks).map(function (t) { return t.tank_id; });
    var has = function (id) { return ids.indexOf(Number(id)) >= 0; };
    var a = has(wantA) ? Number(wantA) : null, b = has(wantB) ? Number(wantB) : null;
    if (a !== null && a === b) b = null;
    if (a === null) a = ids.filter(function (id) { return id !== b; })[0] || null;
    if (b === null) b = ids.filter(function (id) { return id !== a; })[0] || null;
    return [a, b];
  }

  var api = { tankValues: tankValues, compare: compare, summary: summary, winDiffSure: winDiffSure, sortTanks: sortTanks, pickPair: pickPair };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.Compare = api;
})(typeof window !== "undefined" ? window : globalThis);
