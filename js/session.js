/*
 * Gemeinsame Session-Regel für Haupt-App und Stream-Widget.
 * Eine Session endet nach 3 Stunden ohne Gefecht; das nächste Gefecht beginnt eine neue.
 * Beide lesen dafür die Gefechtszeiten von Wargaming (last_battle_time je Panzer), nicht die eigene
 * Uhrzeit oder wann sie geöffnet wurden. So kommen App und Widget (auch in OBS mit eigenem Speicher)
 * zum selben Ergebnis.
 */
(function (root) {
  "use strict";

  var GAP_S = 3 * 60 * 60; // Pause in Sekunden, nach der eine neue Session beginnt

  /** Spätestes Gefecht (Sekunden) in einer Liste von Zeiten. */
  function latest(times) {
    var m = 0;
    (times || []).forEach(function (t) { if (t > m) m = t; });
    return m;
  }

  /**
   * prevLatest: letzte bekannte Gefechtszeit (Sekunden) vor dieser Abfrage.
   * times: last_battle_time aller Panzer jetzt.
   * Gibt die Zeit des letzten Gefechts VOR der Pause zurück, wenn seitdem eine neue Session begonnen hat,
   * sonst null. Gefechte mit Zeit > Rückgabewert gehören zur neuen Session.
   */
  function findBreak(prevLatest, times) {
    if (!prevLatest) return null;
    var fresh = (times || []).filter(function (t) { return t > prevLatest; }).sort(function (a, b) { return a - b; });
    var prev = prevLatest, br = null;
    fresh.forEach(function (t) {
      if (t - prev >= GAP_S) br = prev;
      prev = t;
    });
    return br;
  }

  var api = { GAP_S: GAP_S, latest: latest, findBreak: findBreak };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.Session = api;
})(this);
