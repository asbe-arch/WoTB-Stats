/*
 * Alle gespeicherten Daten als Datei sichern und wieder einlesen.
 * Die Datei enthält alles, was die App unter "wotb-…" im Browser ablegt: jeden Spieler mit allen Runden,
 * dem Tagesverlauf und der laufenden Session, dazu die BlitzStars-Werte und die Einstellungen.
 *
 * Beim Einlesen wird zusammengeführt, nie ersetzt: Vorhandene Runden bleiben, fehlende kommen dazu.
 * Runden, die beide Seiten kennen, werden nicht doppelt gezählt.
 */
(function (root) {
  "use strict";

  var APP = "wotb-stats";
  var FORMAT = 1;
  var GLOBAL_KEY = "wotb-stats-v2";
  var PLAYER_RE = /^wotb-stats-v2:player:(eu|com|asia):(\d+)$/;
  var WIDGET_RE = /^wotb-widget:(eu|com|asia):\d+$/;
  var AVG_KEY = "wotb-stats:tank-averages";
  var CACHE_KEY = "wotb-stats:blitzkit-tanks";  // nur ein Zwischenspeicher, lädt sich selbst neu
  var MARK_KEY = "wotb-stats:import";           // sagt anderen offenen Tabs, dass sie neu lesen müssen
  var SETTING_KEYS = ["wotb-stats:aufgeklappt", "wotb-stats:vergleich"];
  var MAX_RECORDS = 500;                        // wie in app.js
  var MAX_HISTORY = 400;                        // wie in profile.js
  var MAX_RECENT = 8;                           // wie in app.js
  var RANKED_SPAN = 14 * 24 * 60 * 60 * 1000;   // Ranked zählt je Saison ab 0: gleiche Nummer nur zeitnah gleich

  function isObj(x) { return !!x && typeof x === "object" && !Array.isArray(x); }
  function parse(s) { try { return JSON.parse(s); } catch (e) { return null; } }

  // ---------- Export ----------

  function collect(storage, now) {
    var data = {};
    for (var i = 0; i < storage.length; i++) {
      var k = storage.key(i);
      if (!/^wotb-/.test(k) || k === CACHE_KEY || k === MARK_KEY) continue;
      var v = parse(storage.getItem(k));
      if (v !== null) data[k] = v;
    }
    return { app: APP, format: FORMAT, exported: new Date(now).toISOString(), data: data };
  }

  function counts(file) {
    var players = 0, rounds = 0;
    Object.keys(file.data).forEach(function (k) {
      if (!PLAYER_RE.test(k)) return;
      players++;
      rounds += (file.data[k].records || []).length;
    });
    return { players: players, rounds: rounds, averages: !!file.data[AVG_KEY] };
  }

  function fileName(now) {
    var d = new Date(now);
    function p(n) { return (n < 10 ? "0" : "") + n; }
    return "wotb-stats-export-" + d.getFullYear() + "-" + p(d.getMonth() + 1) + "-" + p(d.getDate()) + "_" + p(d.getHours()) + p(d.getMinutes()) + ".json";
  }

  // ---------- Runden zusammenführen ----------

  function validRecord(r) {
    return isObj(r) && typeof r.id === "string" && isFinite(r.time) && r.battles > 0 && isObj(r.delta) && isObj(r.ref) &&
      isObj(r.result) && isObj(r.result.grade) && isObj(r.result.parts) && isObj(r.result.values) && Array.isArray(r.result.feedback);
  }

  /** Welche Gefechte (laufende Nummern) in einem Eintrag stecken, z. B. Gefecht 101 bis 103 auf Panzer 5. */
  function span(r) {
    var m = /^ranked-(\d+)$/.exec(r.id), ranked = !!m;
    if (!m) m = /^\d+-\d+-(\d+)$/.exec(r.id);
    if (!m) return null;
    return { group: ranked ? "ranked" : "t" + r.tank_id, from: Number(m[1]) - r.battles, to: Number(m[1]) };
  }

  function overlaps(a, b) {
    var x = span(a), y = span(b);
    if (!x || !y) return a.id === b.id;
    if (x.group !== y.group || x.from >= y.to || y.from >= x.to) return false;
    return x.group !== "ranked" || Math.abs(a.time - b.time) < RANKED_SPAN;
  }

  function inside(a, b) {
    var x = span(a), y = span(b);
    return !!x && !!y && x.from >= y.from && x.to <= y.to;
  }

  function battles(list) { return list.reduce(function (n, r) { return n + r.battles; }, 0); }

  /**
   * Alle vorhandenen Runden bleiben. Neue kommen dazu, solange Platz ist (neueste zuerst).
   * Einzige Ausnahme: Ein vorhandener Sammeleintrag („3 Runden zusammengefasst“) wird durch die
   * einzelnen Runden ersetzt, wenn die Datei genau diese Gefechte vollständig einzeln enthält.
   */
  function mergeRecords(local, incoming) {
    var res = { added: 0, known: 0, split: 0, noRoom: 0, invalid: 0, fresh: [] };
    var parts = local.map(function () { return []; });
    var fresh = [];
    var seen = {};
    incoming.forEach(function (r) {
      if (!validRecord(r)) { res.invalid++; return; }
      var key = r.id + "@" + r.time;
      if (seen[key]) return;
      seen[key] = true;
      var hits = [];
      local.forEach(function (l, i) { if (overlaps(l, r)) hits.push(i); });
      if (!hits.length) { fresh.push(r); return; }
      res.known++;
      if (hits.length === 1 && r.battles < local[hits[0]].battles && inside(r, local[hits[0]])) parts[hits[0]].push(r);
    });
    var out = [];
    local.forEach(function (l, i) {
      if (parts[i].length > 1 && battles(parts[i]) === l.battles) {
        res.split++;
        res.known -= parts[i].length;
        res.fresh = res.fresh.concat(parts[i]);
      } else out.push(l);
    });
    fresh.sort(function (a, b) { return b.time - a.time; });
    var room = Math.max(0, MAX_RECORDS - out.length - res.fresh.length);
    res.noRoom = Math.max(0, fresh.length - room);
    fresh = fresh.slice(0, room);
    res.added = fresh.length;
    res.fresh = res.fresh.concat(fresh);
    res.records = out.concat(res.fresh).sort(function (a, b) { return b.time - a.time; });
    return res;
  }

  /** Ein Stand pro Tag; vom selben Tag gilt der spätere. */
  function mergeHistory(local, incoming) {
    var byDay = {};
    local.forEach(function (e) { byDay[e.d] = e; });
    var extra = [];
    incoming.forEach(function (e) {
      if (!isObj(e) || typeof e.d !== "string" || !isFinite(e.t) || !isObj(e.s)) return;
      if (!byDay[e.d]) extra.push(e);
      else if (e.t > byDay[e.d].t) byDay[e.d] = e;
    });
    extra.sort(function (a, b) { return b.t - a.t; });
    var have = Object.keys(byDay).map(function (d) { return byDay[d]; });
    return have.concat(extra.slice(0, Math.max(0, MAX_HISTORY - have.length))).sort(function (a, b) { return a.t - b.t; });
  }

  /**
   * Vergleichsstand für die Rundenerkennung. Er rückt je Panzer nur vor, wenn die Datei auch die Runden
   * dazu mitbringt. Sonst würden Gefechte doppelt erkannt oder gingen verloren.
   */
  function mergeSnapshot(local, incoming, records) {
    if (!isObj(incoming)) return local || null;
    if (!local) return incoming;
    var out = Object.assign({}, local);
    records.forEach(function (r) {
      var id = r.tank_id, s = r.mode === "ranked" ? null : span(r), theirs = incoming[id];
      if (!s || !theirs || !theirs.all) return;
      var mine = local[id] && local[id].all ? local[id].all.battles : 0;
      if (s.to > mine && theirs.all.battles > mine) out[id] = theirs;
    });
    return out;
  }

  function mergeRating(local, incoming, records) {
    if (!isObj(incoming) || !incoming.stats) return local || null;
    if (!local) return incoming;
    var since = local.lastBattleTime || 0;
    var newer = (incoming.lastBattleTime || 0) > since &&
      records.some(function (r) { return r.mode === "ranked" && r.time / 1000 > since; });
    return newer ? incoming : local;
  }

  /** Führt die Daten eines Spielers zusammen. local darf null sein (Spieler hier noch unbekannt). */
  function mergePlayer(local, incoming) {
    var isNew = !local;
    local = local || {};
    var inc = isObj(incoming) ? incoming : {};
    var m = mergeRecords(local.records || [], Array.isArray(inc.records) ? inc.records : []);
    // Die laufende Session bestimmt die Seite, die zuletzt geprüft hat.
    var theirs = isNew || (inc.lastCheck || 0) > (local.lastCheck || 0);
    var base = theirs ? Object.assign({}, local, inc) : Object.assign({}, inc, local);
    var session = theirs ? inc : local;
    base.sessionStart = session.sessionStart || local.sessionStart || inc.sessionStart || Date.now();
    if (session.sessionFrom) base.sessionFrom = session.sessionFrom; else delete base.sessionFrom;
    // Übernommene Runden nach ihrer Spielzeit der laufenden Session oder den früheren Runden zuordnen.
    var from = base.sessionFrom || base.sessionStart;
    m.fresh.forEach(function (r) {
      var at = isFinite(r.detectedAt) ? r.detectedAt : r.time;
      r.detectedAt = r.time >= from ? Math.max(at, base.sessionStart) : Math.min(at, base.sessionStart - 1);
    });
    base.records = m.records;
    base.history = mergeHistory(local.history || [], Array.isArray(inc.history) ? inc.history : []);
    base.snapshot = mergeSnapshot(local.snapshot, inc.snapshot, m.fresh);
    var rating = mergeRating(local.rating, inc.rating, m.fresh);
    if (rating) base.rating = rating; else delete base.rating;
    return { player: base, result: m, sessionFromFile: theirs };
  }

  function mergeGlobal(local, incoming) {
    var l = local || {}, inc = isObj(incoming) ? incoming : {};
    var out = Object.assign({}, inc, l);
    out.vehicles = Object.assign({}, inc.vehicles, l.vehicles);
    var seen = {};
    out.recent = (l.recent || []).concat(Array.isArray(inc.recent) ? inc.recent : []).filter(function (r) {
      if (!isObj(r) || !r.account_id || typeof r.nickname !== "string" || typeof r.realm !== "string") return false;
      var k = r.realm + ":" + r.account_id;
      if (seen[k]) return false;
      return (seen[k] = true);
    }).slice(0, MAX_RECENT);
    return out;
  }

  // ---------- Import ----------

  function read(text) {
    var f = parse(String(text || "").replace(/^\uFEFF/, ""));
    if (!isObj(f) || f.app !== APP || !isObj(f.data)) throw new Error("Das ist keine Export-Datei dieser App oder sie ist beschädigt. Es wurde nichts geändert.");
    if (f.format > FORMAT) throw new Error("Die Datei stammt aus einer neueren Version der App. Lade die Seite neu und versuche es noch einmal.");
    return f;
  }

  /** Schreibt alles oder nichts: Reicht der Platz nicht, gilt wieder der alte Stand. */
  function writeAll(storage, values) {
    var before = {};
    var keys = Object.keys(values);
    keys.forEach(function (k) { before[k] = storage.getItem(k); });
    try {
      keys.forEach(function (k) { storage.setItem(k, values[k]); });
    } catch (e) {
      keys.forEach(function (k) { storage.removeItem(k); });
      keys.forEach(function (k) { if (before[k] !== null) storage.setItem(k, before[k]); });
      throw new Error("Der Browser hat nicht genug Platz für diese Daten. Es wurde nichts geändert.");
    }
  }

  /** Liest einen Export ein. Liefert eine Zusammenfassung oder wirft einen Fehler mit Erklärung. */
  function importText(text, storage, now) {
    var file = read(text), data = file.data, out = {};
    var sum = { exported: file.exported || null, players: 0, added: 0, known: 0, split: 0, noRoom: 0, invalid: 0, averages: "none" };
    Object.keys(data).forEach(function (k) {
      var m = PLAYER_RE.exec(k), v = data[k];
      if (!m || !isObj(v) || !isObj(v.player) || String(v.player.account_id) !== m[2]) return;
      var r = mergePlayer(parse(storage.getItem(k)), v);
      r.player.realm = m[1];
      out[k] = JSON.stringify(r.player);
      sum.players++;
      ["added", "known", "split", "noRoom", "invalid"].forEach(function (f) { sum[f] += r.result[f]; });
      // Das Stream-Widget gehört zur Session: nur übernehmen, wenn auch die Session aus der Datei gilt.
      var w = "wotb-widget:" + m[1] + ":" + m[2];
      if (WIDGET_RE.test(w) && isObj(data[w]) && r.sessionFromFile) out[w] = JSON.stringify(data[w]);
    });
    if (isObj(data[GLOBAL_KEY])) out[GLOBAL_KEY] = JSON.stringify(mergeGlobal(parse(storage.getItem(GLOBAL_KEY)), data[GLOBAL_KEY]));
    SETTING_KEYS.forEach(function (k) {
      if (isObj(data[k])) out[k] = JSON.stringify(Object.assign({}, data[k], parse(storage.getItem(k))));
    });
    var avg = data[AVG_KEY];
    if (isObj(avg) && isObj(avg.tanks)) {
      var mine = parse(storage.getItem(AVG_KEY));
      var newer = !mine || !mine.tanks || (avg.updated || "") > (mine.updated || "");
      if (newer) out[AVG_KEY] = JSON.stringify(avg);
      sum.averages = newer ? "taken" : "kept";
    }
    if (!Object.keys(out).length && sum.averages === "none") throw new Error("In der Datei stehen keine Daten. Es wurde nichts geändert.");
    out[MARK_KEY] = JSON.stringify(now); // zuletzt schreiben: erst dann lesen andere Tabs neu
    writeAll(storage, out);
    return sum;
  }

  var api = {
    collect: collect, counts: counts, fileName: fileName, importText: importText,
    mergeRecords: mergeRecords, mergePlayer: mergePlayer, MARK_KEY: MARK_KEY
  };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.Backup = api;
})(this);
