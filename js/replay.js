/*
 * Liest Replay-Dateien von WoT Blitz (.wotbreplay) direkt im Browser. Es wird nichts hochgeladen.
 *
 * Aufbau der Datei: ZIP mit meta.json, battle_results.dat (Pickle mit Protobuf: Endergebnis aller
 * Spieler) und data.wotreplay (Kopf, danach Pakete: Länge u32, Typ u32, Zeit f32, Inhalt).
 * Pakettypen: 5 = Panzer erscheint, 8 = Nachricht an einen Panzer/Spieler, 10 = Position.
 *
 * Die Nummern der Nachrichten in Typ 8 verschieben sich mit Spielversionen. Deshalb sind sie hier
 * nicht fest eingetragen, sondern werden je Datei am Aufbau erkannt (siehe findSubs).
 */
(function (root) {
  "use strict";

  var GONE = 1.5;             // so viele Sekunden ohne Position: Panzer ist nicht (mehr) aufgedeckt
  var STEP = 0.2;             // Fahrwege auf höchstens 5 Punkte pro Sekunde ausdünnen

  // ---------- ZIP ----------
  function view(b) { return new DataView(b.buffer, b.byteOffset, b.byteLength); }

  function inflate(part) {
    var stream = new Blob([part]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
    return new Response(stream).arrayBuffer().then(function (ab) { return new Uint8Array(ab); });
  }

  /** Entpackt die Dateien names aus dem ZIP. Ergebnis: {name: Uint8Array}. */
  function unzip(buf, names) {
    var v = view(buf), end = -1;
    for (var i = buf.length - 22; i >= 0 && i > buf.length - 66000; i--) {
      if (v.getUint32(i, true) === 0x06054b50) { end = i; break; }
    }
    if (end < 0) return Promise.reject(new Error("kein ZIP"));
    var jobs = [], out = {}, p = v.getUint32(end + 16, true);
    for (var n = v.getUint16(end + 10, true); n > 0; n--) {
      var method = v.getUint16(p + 10, true), size = v.getUint32(p + 20, true);
      var nameLen = v.getUint16(p + 28, true), at = v.getUint32(p + 42, true);
      var name = text(buf.subarray(p + 46, p + 46 + nameLen));
      p += 46 + nameLen + v.getUint16(p + 30, true) + v.getUint16(p + 32, true);
      if (names.indexOf(name) < 0) continue;
      var from = at + 30 + v.getUint16(at + 26, true) + v.getUint16(at + 28, true);
      var part = buf.subarray(from, from + size);
      jobs.push(Promise.resolve(method === 0 ? part : inflate(part)).then(function (nm, data) { out[nm] = data; }.bind(null, name)));
    }
    return Promise.all(jobs).then(function () { return out; });
  }

  function text(b) { return new TextDecoder("utf-8").decode(b); }

  // ---------- Protobuf ----------
  /** Zerlegt eine Nachricht in {feld: [Werte]}; Zahlen als Number, Rest als Uint8Array. */
  function proto(b) {
    var out = {}, p = 0;
    function varint() {
      var r = 0, mul = 1, x;
      do {
        if (p >= b.length) throw new Error("Protobuf: Ende erreicht");
        x = b[p++]; r += (x & 127) * mul; mul *= 128;
      } while (x & 128);
      return r;
    }
    while (p < b.length) {
      var tag = varint(), f = Math.floor(tag / 8), wt = tag % 8, val;
      if (!f) throw new Error("Protobuf: Feld 0");
      if (wt === 0) val = varint();
      else {
        var len = wt === 1 ? 8 : wt === 5 ? 4 : wt === 2 ? varint() : -1;
        if (len < 0 || p + len > b.length) throw new Error("Protobuf: Länge ungültig");
        val = b.subarray(p, p + len); p += len;
      }
      (out[f] = out[f] || []).push(val);
    }
    return out;
  }
  function num(m, f) { var x = m[f] && m[f][0]; return typeof x === "number" ? x : 0; }
  function sub(m, f) { return m[f] && typeof m[f][0] !== "number" ? proto(m[f][0]) : {}; }
  function str(m, f) { return m[f] && typeof m[f][0] !== "number" ? text(m[f][0]) : ""; }

  // ---------- battle_results.dat ----------
  /** Pickle-Tupel (Gefechts-ID, Bytes): nur der Bytes-Teil wird gebraucht (BINSTRING oder BINBYTES). */
  function pickleBytes(b) {
    var v = view(b);
    for (var i = 0; i < 64 && i + 5 < b.length; i++) {
      var n = v.getUint32(i + 1, true);
      if ((b[i] === 0x54 || b[i] === 0x42) && n > 20 && i + 5 + n <= b.length && b.length - n < 80) return b.subarray(i + 5, i + 5 + n);
    }
    throw new Error("Ergebnis nicht lesbar");
  }

  function results(b) {
    var r = proto(pickleBytes(b)), names = {}, players = {};
    (r[201] || []).forEach(function (x) {
      var e = proto(x), i = sub(e, 2);
      names[num(e, 1)] = str(i, 1);
    });
    (r[301] || []).forEach(function (x) {
      var e = proto(x), i = sub(e, 2);
      players[num(e, 1)] = {
        name: names[num(i, 101)] || "", accountId: num(i, 101), team: num(i, 102), tankId: num(i, 103),
        shots: num(i, 4), hits: num(i, 5), pens: num(i, 7), damage: num(i, 8), assist: num(i, 9) + num(i, 10),
        received: num(i, 11), spotted: num(i, 16), kills: num(i, 18), blocked: num(i, 117), hpMax: num(i, 125)
      };
    });
    return { mode: Math.floor(num(r, 1) / 65536), time: num(r, 2), winner: num(r, 3), account: num(sub(r, 8), 101), players: players };
  }

  // ---------- data.wotreplay ----------
  function packets(b) {
    var v = view(b), p = 12, out = [];
    if (v.getUint32(0, true) !== 0x12345678) throw new Error("kein Replay");
    p += 1 + b[p];
    p += 1 + b[p] + 1;
    while (p + 12 <= b.length) {
      var n = v.getUint32(p, true);
      if (p + 12 + n > b.length) break;   // abgeschnittene Datei: bis hierhin auswerten
      out.push({ type: v.getUint32(p + 4, true), t: v.getFloat32(p + 8, true), b: b.subarray(p + 12, p + 12 + n) });
      p += 12 + n;
    }
    return out;
  }

  /** Nachricht über das Gefecht: Feldnummer, Länge (bei großen Nachrichten FF xx xx 00), Protobuf. */
  function arena(body) {
    var p = 0, f = 0, mul = 1, x;
    do { x = body[p++]; f += (x & 127) * mul; mul *= 128; } while (x & 128);
    var n = body[p++];
    if (n === 255) { n = body[p] | body[p + 1] << 8; p += 3; }
    if (!n && n !== 0 || p + n > body.length) return null;
    try { return { f: f, m: proto(body.subarray(p, p + n)) }; } catch (e) { return null; }
  }

  function roster(body) {
    var a = arena(body), list = {};
    if (!a || a.f !== 1) return null;
    try {
      var box = sub(a.m, 1);
      (box[1] || []).forEach(function (x) {
        var e = proto(x), tank = e[2] && e[2][0];
        if (num(e, 1) && str(e, 3) && tank) list[num(e, 1)] = { name: str(e, 3), team: num(e, 4), accountId: num(e, 7), tankId: tank[0] | tank[1] << 8 };
      });
    } catch (e) { return null; }
    return Object.keys(list).length > 1 ? list : null;
  }

  /** Erkennt, welche Nachrichtennummer was bedeutet: am Aufbau und daran, dass echte Panzer genannt werden. */
  function findSubs(calls, cars) {
    var score = { damage: {}, shot: {}, hit: {}, end: {} }, ids = {};
    function add(kind, s) { score[kind][s] = (score[kind][s] || 0) + 1; }
    calls.forEach(function (c) {
      var b = c.b, n = b.length;
      if (n === 7 && cars[c.id] && cars[c.v.getUint32(2, true)]) add("damage", c.s);
      else if (n === 37 && cars[c.v.getUint32(0, true)]) { add("shot", c.s); ids[c.v.getUint32(4, true)] = 1; }
      else if (n >= 10 && cars[c.id] && cars[c.v.getUint32(0, true)] && c.v.getUint32(4, true) === c.id) add("hit", c.s);
    });
    calls.forEach(function (c) { if (c.b.length === 16 && ids[c.v.getUint32(0, true)]) add("end", c.s); });
    var out = {};
    Object.keys(score).forEach(function (k) {
      var best = Object.keys(score[k]).sort(function (a, b) { return score[k][b] - score[k][a]; })[0];
      out[k] = best === undefined ? -1 : Number(best);
    });
    return out;
  }

  /** HP aus dem Paket "Panzer erscheint": stehen kurz vor dem Spielernamen (03 HP 04 xx xx 05 Länge Name). */
  function spawnHp(b, name) {
    var nm = new TextEncoder().encode(name);
    outer: for (var i = 60; i + nm.length <= b.length; i++) {
      for (var k = 0; k < nm.length; k++) if (b[i + k] !== nm[k]) continue outer;
      if (b[i - 1] === nm.length && b[i - 2] === 5 && b[i - 5] === 4 && b[i - 8] === 3) return b[i - 7] | b[i - 6] << 8;
      return null;
    }
    return null;
  }

  // ---------- Fahrwege ----------
  /** Position zur Zeit t: {x, z, yaw, seen}; seen = false, wenn der Panzer gerade nicht aufgedeckt ist. */
  function at(car, t) {
    var a = car.track, lo = 0, hi = a.length - 1;
    if (!a.length || a[0].t > t) return null;
    while (lo < hi) { var mid = (lo + hi + 1) >> 1; if (a[mid].t <= t) lo = mid; else hi = mid - 1; }
    var p = a[lo], q = a[lo + 1];
    if (q && q.t - p.t <= GONE) {
      var k = (t - p.t) / (q.t - p.t);
      return { x: p.x + (q.x - p.x) * k, z: p.z + (q.z - p.z) * k, yaw: k < .5 ? p.yaw : q.yaw, seen: true };
    }
    return { x: p.x, z: p.z, yaw: p.yaw, seen: t - p.t <= GONE };
  }

  function distance(a, b, t) {
    var p = a && at(a, t), q = b && at(b, t);
    return p && q ? Math.round(Math.hypot(p.x - q.x, p.z - q.z)) : null;
  }

  /** Woher ein Treffer kam, bezogen auf die Wanne: front, side oder rear. */
  function direction(victim, attacker, t) {
    var p = at(victim, t), q = at(attacker, t);
    if (!p || !q) return null;
    var d = Math.abs(Math.atan2(q.x - p.x, q.z - p.z) - p.yaw) % (2 * Math.PI);
    if (d > Math.PI) d = 2 * Math.PI - d;
    return d < Math.PI / 4 ? "front" : d > Math.PI * 3 / 4 ? "rear" : "side";
  }

  // ---------- Alles zusammen ----------
  /** files: {meta.json, data.wotreplay, battle_results.dat} -> ausgewertete Runde. */
  function analyse(files) {
    var meta = JSON.parse(text(files["meta.json"]));
    var pk = packets(files["data.wotreplay"]);
    var res = null;
    try { res = files["battle_results.dat"] ? results(files["battle_results.dat"]) : null; } catch (e) { /* ohne Endergebnis weiter */ }

    var calls = pk.filter(function (p) { return p.type === 8 && p.b.length >= 12; }).map(function (p) {
      var v = view(p.b);
      return { t: p.t, id: v.getUint32(0, true), s: v.getUint32(4, true), b: p.b.subarray(12), v: view(p.b.subarray(12)) };
    });
    var cars = null, arenaSub = -1;
    for (var i = 0; i < calls.length && !cars; i++) {
      cars = calls[i].b.length > 200 ? roster(calls[i].b) : null;
      if (cars) arenaSub = calls[i].s;
    }
    if (!cars) throw new Error("Spielerliste nicht gefunden");

    var me = null;
    Object.keys(cars).forEach(function (id) {
      var c = cars[id], r = res && res.players[id];
      c.id = Number(id);
      c.track = [];
      c.stats = r || null;
      c.death = null;
      if (r) { c.tankId = r.tankId || c.tankId; c.team = r.team || c.team; }
      if (String(c.accountId) === String(meta.dbid) || (!me && c.name === meta.playerName)) me = c;
    });
    if (!me) throw new Error("Eigener Panzer nicht gefunden");

    // Beginn und Ende, Punkte, Abschüsse
    var start = null, end = null, score = [], kills = [], limit = 0;
    calls.forEach(function (c) {
      if (c.s !== arenaSub) return;
      var a = arena(c.b);
      if (!a) return;
      try {
        if (a.f === 3) {
          var per = sub(a.m, 3);
          if (num(per, 1) === 3 && start === null) { start = c.t; limit = num(per, 3); }
          if (num(per, 1) === 4 && end === null) end = c.t;
        } else if (a.f === 6) {
          var k = sub(a.m, 6);
          if (cars[num(k, 1)]) kills.push({ t: c.t, victim: num(k, 1), killer: num(k, 2) });
        } else if (a.f === 13) {
          var s = sub(a.m, 12);
          if (num(s, 1)) score.push({ t: c.t, team: num(s, 1), points: num(s, 2) });
        }
      } catch (e) { /* unbekannter Aufbau: diese eine Nachricht auslassen */ }
    });
    if (start === null) start = 0;
    var last = pk.reduce(function (m, p) { return p.t > m && p.t < 3600 ? p.t : m; }, 0);
    if (end === null) end = last;
    function rel(t) { return Math.max(0, t - start); }

    var hp = {};
    Object.keys(cars).forEach(function (id) { hp[id] = [{ t: -1, hp: cars[id].stats ? cars[id].stats.hpMax || null : null }]; });
    pk.forEach(function (p) {
      if (p.b.length < 40 || (p.type !== 10 && p.type !== 5)) return;
      var v = view(p.b), c = cars[v.getUint32(0, true)];
      if (!c) return;
      if (p.type === 5) {
        var h = spawnHp(p.b, c.name);
        if (h !== null && h <= 6000) hp[c.id].push({ t: p.t, hp: h });
        return;
      }
      var t = p.t - start, q = c.track[c.track.length - 1];
      if (t < -1 || p.t > end + 1 || (q && t - q.t < STEP)) return;
      c.track.push({ t: Math.max(0, t), x: v.getFloat32(12, true), y: v.getFloat32(16, true), z: v.getFloat32(20, true), yaw: v.getFloat32(36, true) });
    });

    // Schüsse, Treffer, Abpraller
    var subs = findSubs(calls, cars), shots = [], byShot = {}, hits = [], bounces = [], contacts = [];
    calls.forEach(function (c) {
      var id;
      if (c.s === subs.shot && c.b.length === 37) {
        id = c.v.getUint32(4, true);
        if (byShot[id]) { // gleiche ID nochmal = Weiterflug nach einem Abpraller: die Linie endet dort
          if (byShot[id].t1 === null) { byShot[id].t1 = rel(c.t); byShot[id].x1 = c.v.getFloat32(9, true); byShot[id].z1 = c.v.getFloat32(17, true); }
          return;
        }
        if (!cars[c.v.getUint32(0, true)]) return;
        shots.push(byShot[id] = { t: rel(c.t), shooter: c.v.getUint32(0, true), x0: c.v.getFloat32(9, true), z0: c.v.getFloat32(17, true), t1: null, x1: null, z1: null });
      } else if (c.s === subs.end && c.b.length === 16) {
        id = byShot[c.v.getUint32(0, true)];
        if (id && id.t1 === null) { id.t1 = rel(c.t); id.x1 = c.v.getFloat32(4, true); id.z1 = c.v.getFloat32(12, true); }
      } else if (c.s === subs.damage && c.b.length === 7 && cars[c.id]) {
        var left = c.v.getUint16(0, true), list = hp[c.id], prev = null;
        if (left > 60000) left = 0;            // beim Zerstören meldet das Spiel manchmal negative HP
        list.forEach(function (x) { if (x.t <= c.t && (!prev || x.t >= prev.t)) prev = x; });
        list.push({ t: c.t, hp: left });
        hits.push({ t: rel(c.t), victim: c.id, attacker: c.v.getUint32(2, true), hp: left, cause: c.b[6],
          dmg: prev && prev.hp !== null && prev.hp >= left ? prev.hp - left : null });
      } else if (c.s === subs.hit && c.b.length >= 10 && cars[c.id] && cars[c.v.getUint32(0, true)]) {
        contacts.push({ t: rel(c.t), victim: c.id, attacker: c.v.getUint32(0, true) });
      }
    });
    contacts.forEach(function (c) {
      var dmg = hits.some(function (h) { return h.victim === c.victim && h.attacker === c.attacker && Math.abs(h.t - c.t) < .3; });
      if (!dmg) bounces.push(c);
    });
    kills.forEach(function (k) { cars[k.victim].death = { t: rel(k.t), killer: k.killer }; });

    var out = {
      player: me.name, version: meta.version || "", mapId: Number(meta.mapId), mapName: meta.mapName || "",
      time: Number(meta.battleStartTime) || (res && res.time) || 0,
      mode: res ? (res.mode === 1 ? "herrschaft" : res.mode === 0 ? "begegnung" : "") : "",
      result: !res ? "" : !res.winner ? "draw" : res.winner === me.team ? "win" : "loss",
      duration: Math.max(1, Math.min(end - start, limit || Infinity)), me: me.id, cars: cars, shots: shots, hits: hits, bounces: bounces,
      score: score.map(function (s) { return { t: rel(s.t), team: s.team, points: s.points }; })
    };
    out.events = events(out);
    return out;
  }

  /** Zeitablauf aus Sicht des Spielers. */
  function events(r) {
    var me = r.cars[r.me], list = [], used = [];
    function isMine(x) { return x.attacker === r.me && x.victim !== r.me; }
    function next(pool, s) {
      return pool.filter(function (h) { return isMine(h) && !h.cause && used.indexOf(h) < 0 && h.t >= s.t - .15 && h.t <= (s.t1 === null ? s.t + 1 : s.t1) + .3; })[0];
    }
    r.shots.forEach(function (s) {
      if (s.shooter !== r.me) return;
      var h = next(r.hits, s), b = h ? null : next(r.bounces, s), x = h || b;
      if (x) used.push(x);
      list.push({ t: s.t, type: h ? "hit" : b ? "nodamage" : "miss", other: x ? x.victim : null, dmg: h ? h.dmg : null,
        dist: x ? distance(me, r.cars[x.victim], s.t) : null });
    });
    // Schaden ohne passenden Schuss: Brand oder Rammen
    r.hits.forEach(function (h) {
      if (isMine(h) && used.indexOf(h) < 0) list.push({ t: h.t, type: h.cause === 1 ? "burning" : "other", other: h.victim, dmg: h.dmg, dist: null });
      if (h.victim !== r.me) return;
      var a = r.cars[h.attacker], shot = !h.cause && a && a !== me;
      list.push({ t: h.t, type: shot ? "taken" : h.cause === 1 ? "fire" : "takenOther", other: a && a !== me ? a.id : null, dmg: h.dmg, hp: h.hp,
        dist: shot ? distance(me, a, h.t) : null, dir: shot ? direction(me, a, h.t) : null });
    });
    r.bounces.forEach(function (b) {
      if (b.victim === r.me && b.attacker !== r.me) {
        list.push({ t: b.t, type: "blocked", other: b.attacker, dist: distance(me, r.cars[b.attacker], b.t), dir: direction(me, r.cars[b.attacker], b.t) });
      }
    });
    Object.keys(r.cars).forEach(function (id) {
      var c = r.cars[id];
      if (!c.death) return;
      list.push({ t: c.death.t, type: c.id === r.me ? "dead" : c.death.killer === r.me ? "kill" : "death", victim: c.id,
        other: r.cars[c.death.killer] ? c.death.killer : null });
    });
    var order = { dead: 2, kill: 2, death: 2 };
    return list.sort(function (a, b) { return Math.abs(a.t - b.t) < .05 ? (order[a.type] || 1) - (order[b.type] || 1) : a.t - b.t; });
  }

  /** buf: Uint8Array der .wotbreplay-Datei -> Promise mit der ausgewerteten Runde. */
  function read(buf) {
    return unzip(buf, ["meta.json", "data.wotreplay", "battle_results.dat"]).then(function (files) {
      if (!files["meta.json"] || !files["data.wotreplay"]) throw new Error("kein Replay");
      return analyse(files);
    });
  }

  var api = { read: read, unzip: unzip, analyse: analyse, at: at, direction: direction, proto: proto, packets: packets };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.Replay = api;
})(this);
