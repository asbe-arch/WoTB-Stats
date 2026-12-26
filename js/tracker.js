/*
 * Erkennt neue Runden, indem zwei Abfragen der Panzerstatistik verglichen werden.
 * Hat ein Panzer genau 1 Gefecht mehr, ist das eine einzelne Runde mit exakten Werten.
 * Bei mehreren Gefechten seit der letzten Abfrage wird ein Sammeleintrag gespeichert, weil nur die Summe bekannt
 * ist. Angezeigt wird er als einzelne Runden (siehe split).
 */
(function (root) {
  "use strict";
  var Rating = root.Rating || (typeof require !== "undefined" ? require("./rating.js") : null);

  /** Wandelt die API-Antwort von tanks/stats in einen Snapshot {tank_id: {all, last_battle_time}} um. */
  function toSnapshot(tankStats) {
    var snap = {};
    (tankStats || []).forEach(function (t) {
      snap[t.tank_id] = { all: t.all, last_battle_time: t.last_battle_time || 0, battle_life_time: t.battle_life_time || 0 };
    });
    return snap;
  }

  /**
   * Vergleicht alten Snapshot mit neuer API-Antwort.
   * vehicles: {tank_id: {name, tier, type, nation, hp, image}} (darf unvollständig sein)
   * Gibt {records, snapshot} zurück. records sind bereits bewertet.
   */
  function detect(prevSnap, tankStats, vehicles, now) {
    var nextSnap = toSnapshot(tankStats);
    var records = [];
    if (!prevSnap) return { records: records, snapshot: nextSnap };
    vehicles = vehicles || {};

    Object.keys(nextSnap).forEach(function (id) {
      var cur = nextSnap[id];
      var old = prevSnap[id];
      var oldAll = old ? old.all : null;
      var delta = Rating.diffStats(oldAll, cur.all);
      if (delta.battles <= 0) return;
      var v = vehicles[id] || {};
      var ref = Rating.reference(oldAll, v.hp, v, Number(id));
      var result = Rating.rate(delta, ref, v.hp, v.type);
      records.push({
        id: id + "-" + cur.last_battle_time + "-" + cur.all.battles,
        mode: "standard",
        tank_id: Number(id),
        time: cur.last_battle_time ? cur.last_battle_time * 1000 : now,
        detectedAt: now,
        battles: delta.battles,
        delta: delta,
        ref: ref,
        result: result
      });
    });
    records.sort(function (a, b) { return b.time - a.time; });
    return { records: records, snapshot: nextSnap };
  }

  /**
   * Ranked-Gefechte zählt Wargaming nicht in der Panzerstatistik, sondern nur im Konto (statistics.rating).
   * Vergleicht den alten Ranked-Stand mit dem neuen. prev/cur: {stats, lastBattleTime}.
   * Welcher Panzer gespielt wurde, verrät WG dort nicht. Hat genau ein Panzer seit dem letzten Ranked-Stand
   * ein neueres „zuletzt gespielt“, ohne dass dafür eine normale Runde erkannt wurde, wird er angenommen.
   * Gibt {records, rating} zurück.
   */
  function detectRanked(prev, cur, snapshot, vehicles, standardRecords, now) {
    var records = [];
    if (!cur || !cur.stats) return { records: records, rating: prev || null };
    // Kein alter Stand oder neue Saison (Zähler zurückgesetzt): nur neuen Startpunkt merken.
    if (!prev || !prev.stats || (cur.stats.battles || 0) < (prev.stats.battles || 0)) return { records: records, rating: cur };
    var delta = Rating.diffStats(prev.stats, cur.stats);
    if (delta.battles <= 0) return { records: records, rating: prev };
    vehicles = vehicles || {};
    var since = prev.lastBattleTime || 0;
    var tankId = null;
    if (delta.battles === 1 && since) {
      var usedByStandard = {};
      (standardRecords || []).forEach(function (r) { if (r.mode !== "ranked" && r.time / 1000 > since) usedByStandard[r.tank_id] = true; });
      var cands = Object.keys(snapshot || {}).filter(function (id) {
        return (snapshot[id].last_battle_time || 0) > since && !usedByStandard[id];
      });
      if (cands.length === 1) tankId = Number(cands[0]);
    }
    var v = tankId ? (vehicles[tankId] || {}) : {};
    // Maßstab: eigener Ranked-Schnitt (gleiche Gefechtsart, nicht mit normalen Gefechten vermischt).
    var ref = Rating.reference(prev.stats, v.hp, null);
    ref.ranked = true;
    var result = Rating.rate(delta, ref, v.hp, v.type);
    records.push({
      id: "ranked-" + cur.stats.battles,
      mode: "ranked",
      tank_id: tankId,
      time: cur.lastBattleTime ? cur.lastBattleTime * 1000 : now,
      detectedAt: now,
      battles: delta.battles,
      delta: delta,
      ref: ref,
      result: result
    });
    return { records: records, rating: cur };
  }

  /** Fasst eine Liste von Records zu einer Session-Bewertung zusammen. */
  function summarize(records) {
    var total = null;
    var weightedScore = 0;
    records.forEach(function (r) {
      if (!total) total = {};
      Rating.STAT_FIELDS.forEach(function (f) { total[f] = (total[f] || 0) + (r.delta[f] || 0); });
      weightedScore += r.result.score * r.battles;
    });
    if (!total || !total.battles) return null;
    var score = Math.round(weightedScore / total.battles);
    return {
      battles: total.battles,
      score: score,
      grade: Rating.grade(score),
      avg: Rating.averages(total)
    };
  }

  /**
   * Teilt einen Eintrag in seine einzelnen Runden auf, neueste zuerst: [{time, delta}].
   * Ist nur die Summe mehrerer Runden bekannt, steht in delta nur, was für jede Runde sicher feststeht
   * (z. B. Sieg, wenn alle gewonnen wurden). Alles andere ist null, es wird nichts geteilt oder geschätzt.
   * time ist nur für die letzte Runde bekannt.
   */
  function split(r) {
    var n = r.battles;
    if (n <= 1) return [{ time: r.time, delta: r.delta }];
    var delta = { battles: 1 };
    Rating.STAT_FIELDS.forEach(function (f) {
      if (f === "battles") return;
      var sum = r.delta[f] || 0;
      var yesNo = f === "wins" || f === "losses" || f === "survived_battles" || f === "win_and_survived";
      delta[f] = sum === 0 ? 0 : yesNo && sum === n ? 1 : null;
    });
    var out = [];
    for (var i = 0; i < n; i++) out.push({ time: i === 0 ? r.time : null, delta: delta });
    return out;
  }

  var api = { toSnapshot: toSnapshot, detect: detect, detectRanked: detectRanked, summarize: summarize, split: split };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.Tracker = api;
})(this);
