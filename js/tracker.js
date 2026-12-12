/*
 * Erkennt neue Runden, indem zwei Abfragen der Panzerstatistik verglichen werden.
 * Hat ein Panzer genau 1 Gefecht mehr, ist das eine einzelne Runde mit exakten Werten.
 * Bei mehreren Gefechten seit der letzten Abfrage wird ein Sammeleintrag erzeugt.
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
      var ref = Rating.reference(oldAll, v.hp, v);
      var result = Rating.rate(delta, ref, v.hp, v.type);
      records.push({
        id: id + "-" + cur.last_battle_time + "-" + cur.all.battles,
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

  var api = { toSnapshot: toSnapshot, detect: detect, summarize: summarize };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.Tracker = api;
})(this);
