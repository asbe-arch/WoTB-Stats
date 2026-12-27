/*
 * Besserer Fahrweg und Tipps zu einer Runde, ohne KI: alles wird aus dem Replay und dem Gelände berechnet.
 *
 * Idee: Für jeden Ort (Raster 8 m) und jeden Abschnitt des Gefechts (5 s) ist bekannt, welche Gegner dort freie
 * Schusslinie hatten. Daraus folgt, wie viel Schaden man dort machen kann und wie viel man abbekommt. Gesucht wird
 * der Weg durch die Zeit mit der besten Bilanz, der mit dem Tempo des eigenen Panzers fahrbar ist. Stellen von der
 * Kartenseite (js/replay-spots.js) zählen etwas mehr.
 * Grenzen: Gegner sind nur bekannt, solange sie aufgedeckt waren, und sie hätten auf einen anderen Weg reagiert.
 */
(function (root) {
  "use strict";
  var T = typeof module !== "undefined" && module.exports ? require("./replay-terrain.js") : root.ReplayTerrain;
  var R = typeof module !== "undefined" && module.exports ? require("./replay.js") : root.Replay;

  var NODE = 8, W = 75, SLICE = 5;      // Raster der Orte (m, Felder je Reihe), Länge eines Abschnitts (s)
  var RANGE = 260;                      // weiter weg zählt ein Gegner nicht
  var STAY = 12;                        // ab so vielen Sekunden an einem Ort ist es eine Stellung
  // reach: gute Schussweite, fear: Gewicht des eigenen Schadens, near: so nah soll kein Gegner sein
  var CLASS = {
    heavyTank: { code: "S", reach: 120, fear: .8, near: 25 },
    mediumTank: { code: "M", reach: 150, fear: 1, near: 45 },
    lightTank: { code: "L", reach: 150, fear: 1.2, near: 55 },
    "AT-SPG": { code: "J", reach: 220, fear: 1.2, near: 90 }
  };

  function dist(a, b) { return Math.hypot(a.x - b.x, a.z - b.z); }
  function alive(car, t) { return !car.death || car.death.t > t; }

  /** Wo ein Gegner zur Zeit t war: {x, z, sure 0..1}. Zwischen zwei Sichtungen geschätzt, vor der ersten ab Startplatz. */
  function whereabouts(car, t, spawn) {
    if (!alive(car, t) || !car.track.length) return null;
    var p = R.at(car, t), next = null;
    if (p && p.seen) return { x: p.x, z: p.z, sure: 1 };
    for (var i = 0; i < car.track.length; i++) if (car.track[i].t > t) { next = car.track[i]; break; }
    if (!p) {
      if (!next || !spawn) return null;
      var f = t / Math.max(next.t, 1);
      return { x: spawn[0] + (next.x - spawn[0]) * f, z: spawn[1] + (next.z - spawn[1]) * f, sure: next.t - t < 10 ? .8 : .35 };
    }
    var last = car.track.filter(function (q) { return q.t <= t; }).pop();
    if (next) {
      var k = (t - last.t) / (next.t - last.t);
      return { x: last.x + (next.x - last.x) * k, z: last.z + (next.z - last.z) * k, sure: Math.max(.4, 1 - Math.min(t - last.t, next.t - t) / 25) };
    }
    var age = t - last.t;
    return age > 40 ? null : { x: last.x, z: last.z, sure: Math.max(.25, 1 - age / 40) };
  }

  function Coach(round, type, terrain, map, spots) {
    var me = round.cars[round.me], all = Object.keys(round.cars).map(function (id) { return round.cars[id]; });
    this.r = round; this.me = me; this.t = terrain; this.map = map;
    this.cls = CLASS[type] || CLASS.mediumTank;
    this.enemies = all.filter(function (c) { return c.team !== me.team; });
    this.allies = all.filter(function (c) { return c.team === me.team && c !== me; });
    this.start = me.track[0];
    // Gegner-Start: der Startplatz, der weiter von meinem entfernt ist
    var s = map.spawns ? map.spawns.slice().sort(function (a, b) { return Math.hypot(b[0] - me.track[0].x, b[1] - me.track[0].z) - Math.hypot(a[0] - me.track[0].x, a[1] - me.track[0].z); }) : [null];
    this.spawn = s[0];
    this.spots = this.sideSpots(spots);
    this.end = me.death ? Math.min(round.duration, me.death.t + 40) : round.duration;
    this.slices = Math.max(1, Math.ceil(this.end / SLICE));
    this.cache = {};
  }

  /** Stellen der Kartenseite für meine Startseite, alle Panzertypen. */
  Coach.prototype.sideSpots = function (spots) {
    var list = spots && (spots[this.r.mode] || spots.begegnung), me = this.start;
    if (!list || !list.length) return [];
    var side = list.slice().sort(function (a, b) { return dist({ x: a.start[0], z: a.start[1] }, me) - dist({ x: b.start[0], z: b.start[1] }, me); })[0];
    return side.spots.map(function (s) { return { code: s[0], x: s[1], z: s[2], name: s[3] }; });
  };

  /** Mein übliches Fahrtempo in dieser Runde (m/s). */
  Coach.prototype.speed = function () {
    var v = [], a = this.me.track;
    for (var i = 5; i < a.length; i += 5) {
      var s = dist(a[i], a[i - 5]) / (a[i].t - a[i - 5].t);
      if (s > 2 && a[i].t - a[i - 5].t < 3) v.push(s);
    }
    v.sort(function (x, y) { return x - y; });
    return Math.min(14, Math.max(5, v.length > 10 ? v[Math.floor(v.length * .6)] : 8));
  };

  /** Wie weit liegt ein Punkt auf dem Weg vom eigenen zum Gegner-Start? 0 = eigener Start, 1 = Gegner-Start. */
  Coach.prototype.depth = function (p) {
    if (!this.spawn) return 0;
    var a = this.start, dx = this.spawn[0] - a.x, dz = this.spawn[1] - a.z;
    return ((p.x - a.x) * dx + (p.z - a.z) * dz) / (dx * dx + dz * dz);
  };

  // ---------- Orte und Werte ----------
  /** Ein befahrbarer Punkt je 8-m-Feld, möglichst mit Platz zu den Wänden und vom Start aus erreichbar. */
  Coach.prototype.places = function () {
    var far = this.t.reach(this.start.x, this.start.z), fence = this.t.margin(), at = new Int32Array(W * W).fill(-1), list = [];
    for (var r = 0; r < W; r++) for (var c = 0; c < W; c++) {
      var best = -1, bs = -1;
      for (var y = 0; y < 4; y++) for (var x = 0; x < 4; x++) {
        var i = (r * 4 + y) * T.N + c * 4 + x, s = fence[i] * 10 - Math.abs(x - 1.5) - Math.abs(y - 1.5);
        if (far.dist[i] < Infinity && s > bs) { bs = s; best = i; }
      }
      if (best < 0) continue;
      var p = T.pos(best);
      at[r * W + c] = list.length;
      list.push({ i: best, x: p.x, z: p.z, r: r, c: c, next: [] });
    }
    var t = this.t;
    list.forEach(function (p) {
      for (var dr = -1; dr <= 1; dr++) for (var dc = -1; dc <= 1; dc++) {
        if (!dr && !dc || p.r + dr < 0 || p.r + dr >= W || p.c + dc < 0 || p.c + dc >= W) continue;
        var j = at[(p.r + dr) * W + p.c + dc];
        if (j >= 0 && linked(t, p, list[j])) p.next.push(j);
      }
    });
    return list;
  };

  /** Kommt man geradeaus (Feld für Feld) von a nach b? */
  function linked(t, a, b) {
    var n = Math.ceil(dist(a, b) / 1.5), last = a.i;
    for (var k = 1; k <= n; k++) {
      var i = T.cell(a.x + (b.x - a.x) * k / n, a.z + (b.z - a.z) * k / n);
      if (i === last) continue;
      if (!t.step(last, i)) return false;
      last = i;
    }
    return true;
  }

  /** Wie offen steht ein Ort gegenüber einer Gegner-Position? Gegner-Positionen auf 4 m gerundet und gemerkt. */
  Coach.prototype.open = function (places, e) {
    var qx = Math.round(e.x / 4) * 4, qz = Math.round(e.z / 4) * 4, key = qx + "|" + qz, t = this.t;
    if (this.cache[key]) return this.cache[key];
    if (t.free(qx, qz) < 0) { qx = e.x; qz = e.z; }
    var out = new Uint8Array(places.length);
    places.forEach(function (p, i) { if (Math.hypot(p.x - qx, p.z - qz) <= RANGE) out[i] = t.exposure(p.x, p.z, qx, qz); });
    return this.cache[key] = out;
  };

  /** Trefferchance grob nach Entfernung. */
  Coach.prototype.aim = function (d) { return d <= this.cls.reach ? 1 : Math.max(.2, 1 - (d - this.cls.reach) / 150); };

  /** Bilanz je Ort in einem Abschnitt: Nutzen minus Gefahr, dazu die Gefahr allein. */
  Coach.prototype.values = function (places, s) {
    var t = (s + .5) * SLICE, self = this, cls = this.cls;
    var foes = this.enemies.map(function (c) { return whereabouts(c, t, self.spawn); }).filter(Boolean);
    var open = foes.map(function (e) { return self.open(places, e); });
    var pals = this.allies.filter(function (c) { return alive(c, t); }).map(function (c) { return R.at(c, t); }).filter(Boolean);
    var goals = this.r.mode === "herrschaft" ? this.map.points || [] : [];
    var good = this.spots.filter(function (p) { return p.code[0] === cls.code; });
    var value = new Float32Array(places.length), risk = new Float32Array(places.length);
    places.forEach(function (p, i) {
      var gain = 0, loss = 0, close = 0, many = 0;
      foes.forEach(function (e, k) {
        var d = Math.hypot(p.x - e.x, p.z - e.z), o = open[k][i];
        if (d < cls.near) close = Math.max(close, e.sure * (1 - d / cls.near));
        if (!o) return;
        var hit = self.aim(d) * e.sure;
        gain = Math.max(gain, hit * (o === 1 ? .85 : 1));           // man schießt immer nur auf einen
        many += e.sure;
        loss += Math.min(1, 1.15 - d / 400) * e.sure * (o === 3 ? .75 : o === 2 ? .45 : .4);
      });
      var near = 0, dmin = 1e9;
      pals.forEach(function (a) { var d = Math.hypot(p.x - a.x, p.z - a.z); if (d < 70) near++; dmin = Math.min(dmin, d); });
      // Mehrere Gegner zugleich sind schlimmer als ihre Summe; Verbündete in der Nähe ziehen Schüsse ab
      loss = loss * (1 + .3 * Math.max(0, many - 1)) / (1 + .3 * near) + close * .6;
      if (pals.length && dmin > 110) loss += .15 + Math.min(.25, (dmin - 110) / 400);
      if (foes.length > 1 && self.depth(p) > .55) loss += Math.min(.5, .15 + (self.depth(p) - .55));   // nicht in die Gegnerhälfte schicken
      var bonus = 0;
      good.forEach(function (g) { if (Math.hypot(p.x - g.x, p.z - g.z) < 13) bonus = t < 90 ? .15 : .08; });
      goals.forEach(function (g) { if (Math.hypot(p.x - g[0], p.z - g[1]) < g[2]) bonus += .1; });
      risk[i] = loss;
      value[i] = gain - loss * cls.fear + bonus;
    });
    return { value: value, risk: risk };
  };

  // ---------- Bester Weg durch die Zeit ----------
  /** move = Kosten je gefahrenem Feld; je höher, desto weniger Stellungswechsel. */
  Coach.prototype.search = function (places, vals, dt, move) {
    var n = places.length, steps = Math.floor(this.end / dt), from = [], cur = new Float32Array(n), t = steps, i;
    for (; t >= 0; t--) {
      var s = vals[Math.min(vals.length - 1, Math.floor(t * dt / SLICE))], nxt = new Float32Array(n), go = new Int32Array(n);
      for (i = 0; i < n; i++) {
        var p = places[i], best = cur[i] + s.value[i] * dt, to = i;
        for (var k = 0; k < p.next.length; k++) {
          var j = p.next[k], len = p.r !== places[j].r && p.c !== places[j].c ? 1.4 : 1;
          // beim Fahren trifft man schlechter, wird aber auch schlechter getroffen
          var v = cur[j] + (s.value[i] > 0 ? s.value[i] * .35 : s.value[i] * .9) * dt - move * len;
          if (v > best) { best = v; to = j; }
        }
        nxt[i] = best; go[i] = to;
      }
      from[t] = go; cur = nxt;
    }
    var at = 0, bd = 1e9, path = [];
    for (i = 0; i < n; i++) { var d = dist(places[i], this.start); if (d < bd) { bd = d; at = i; } }
    for (t = 0; t <= steps; t++) { path.push(at); at = from[t][at]; }
    return path;
  };

  /** Stellungen: Abschnitte, in denen der Weg mindestens STAY Sekunden im Umkreis von 10 m bleibt. */
  function stops(places, path, dt) {
    var out = [], i = 0;
    while (i < path.length) {
      var a = places[path[i]], j = i;
      while (j + 1 < path.length && dist(places[path[j + 1]], a) <= 10) j++;
      if ((j - i) * dt >= STAY) {
        var count = {}, best = path[i];
        for (var k = i; k <= j; k++) { var c = count[path[k]] = (count[path[k]] || 0) + 1; if (c > count[best]) best = path[k]; }
        var last = out[out.length - 1];
        if (last && dist(places[last.place], places[best]) < 22) last.to = j * dt;
        else out.push({ place: best, from: i * dt, to: j * dt });
        i = j + 1;
      } else i++;
    }
    return out;
  }

  Coach.prototype.plan = function () {
    var self = this, places = this.places(), vals = [], v = this.speed(), dt = NODE * 1.2 / v, found = [];
    if (places.length < 50) return null;
    for (var s = 0; s < this.slices; s++) vals.push(this.values(places, s));
    [.5, .9, 1.6, 2.8, 5].some(function (move) {
      found = stops(places, self.search(places, vals, dt, move), dt);
      return found.length <= 4;
    });
    // Kurz am Start stehen bleiben ist keine Stellung
    found = found.filter(function (f) { return f.from > 5 || f.to > 40 || dist(places[f.place], self.start) > 15; });
    // Was nach dem eigenen Ausscheiden käme, ist Spekulation
    if (this.me.death) found = found.filter(function (f) { return f.from < self.me.death.t - 5; });
    if (!found.length) return null;
    // Wege zwischen den Stellungen: kurz, aber um die Gefahr herum
    var here = this.start, legs = [];
    found.forEach(function (f) {
      var p = places[f.place], leave = legs.length ? found[legs.length - 1].to : 0;
      var risk = vals[Math.min(vals.length - 1, Math.floor((leave + f.from) / 2 / SLICE))].risk, grid = new Float32Array(W * W);
      places.forEach(function (q, i) { grid[q.r * W + q.c] = risk[i]; });
      var line = self.t.route(here.x, here.z, p.x, p.z, function (i) { return Math.min(3, grid[Math.floor(Math.floor(i / T.N) / 4) * W + Math.floor(i % T.N / 4)] * 1.5); }) || [here, p];
      legs.push(line);
      here = p;
    });
    return found.map(function (f, i) {
      return Object.assign({ x: places[f.place].x, z: places[f.place].z, from: f.from, to: Math.min(f.to, self.end), line: legs[i] }, self.look(places[f.place], f.from, f.to));
    });
  };

  // ---------- Was sieht man von einem Ort? ----------
  /** Gegner mit freier Schusslinie auf p zur Zeit t: [{car, d, o}]. */
  Coach.prototype.facing = function (p, t) {
    var self = this, out = [];
    this.enemies.forEach(function (c) {
      var e = whereabouts(c, t, null);
      if (!e || e.sure < .5) return;
      var d = Math.hypot(p.x - e.x, p.z - e.z), o = d <= RANGE ? self.t.exposure(p.x, p.z, e.x, e.z) : 0;
      if (o) out.push({ car: c.id, d: Math.round(d), o: o });
    });
    return out;
  };

  /** Zusammenfassung einer Stellung über ihre Dauer. */
  Coach.prototype.look = function (p, from, to) {
    var seen = {}, most = 0, sum = 0, n = 0, cover = 0, turret = 0, total = 0, pals = 0, self = this;
    for (var t = from + 1; t <= to; t += 3) {
      var f = this.facing(p, t);
      f.forEach(function (x) {
        var s = seen[x.car] = seen[x.car] || { car: x.car, n: 0, min: 1e9, max: 0 };
        s.n++; s.min = Math.min(s.min, x.d); s.max = Math.max(s.max, x.d);
        total++; if (x.o === 1) cover++; if (x.o === 2) turret++;
      });
      most = Math.max(most, f.length); sum += f.length; n++;
      pals += this.allies.filter(function (a) { var q = alive(a, t) && R.at(a, t); return q && dist(q, p) < 80; }).length;
    }
    var spot = this.spots.filter(function (s) { return dist(s, p) < 22; }).sort(function (a, b) {
      return (b.code[0] === self.cls.code) - (a.code[0] === self.cls.code) || dist(a, p) - dist(b, p);
    })[0];
    return {
      targets: Object.keys(seen).map(function (k) { return seen[k]; }).sort(function (a, b) { return b.n - a.n; }),
      most: most, avg: n ? sum / n : 0, allies: n ? Math.round(pals / n) : 0,
      cover: total && cover / total > .5 ? "corner" : total && turret / total > .5 ? "turret" : "", spot: spot || null
    };
  };

  /** Der wirklich gefahrene Weg im selben Zeitraum; same = Anteil der Zeit, in der man schon an dieser Stelle stand. */
  Coach.prototype.actual = function (place, from, to) {
    var most = 0, same = 0, n = 0, self = this, end = this.me.death ? Math.min(to, this.me.death.t) : to;
    for (var t = from + 1; t <= end; t += 3) {
      var p = R.at(this.me, t);
      if (!p) continue;
      most = Math.max(most, self.facing(p, t).length);
      if (dist(p, place) < 28) same++;
      n++;
    }
    var lost = this.r.hits.filter(function (h) { return h.victim === self.me.id && h.t >= from && h.t <= to; }).reduce(function (a, h) { return a + (h.dmg || 0); }, 0);
    return { most: most, same: n ? same / n : 0, lost: lost, secs: n * 3 };
  };

  // ---------- Teure Momente ----------
  Coach.prototype.costly = function () {
    var self = this, me = this.me, list = [], hits = this.r.hits.filter(function (h) { return h.victim === me.id && h.attacker !== me.id && h.dmg; });
    var hp = me.stats && me.stats.hpMax || hits.length && hits[0].hp + hits[0].dmg || 0;
    hits.forEach(function (h) {
      var g = list[list.length - 1];
      if (!g || h.t - g.to > 9) list.push(g = { from: h.t, to: h.t, lost: 0, by: {}, dirs: {}, n: 0 });
      g.to = h.t; g.lost += h.dmg; g.n++; g.by[h.attacker] = 1;
      var d = self.r.cars[h.attacker] && R.direction(me, self.r.cars[h.attacker], h.t);
      if (d && !h.cause) g.dirs[d] = (g.dirs[d] || 0) + 1;
    });
    return list.filter(function (g) { return hp && g.lost >= hp * .2; }).sort(function (a, b) { return b.lost - a.lost; }).slice(0, 3).sort(function (a, b) { return a.from - b.from; }).map(function (g) {
      var at = R.at(me, g.from), f = self.facing(at, g.from), all = [];
      for (var t = g.from - 2; t <= g.to; t += 2) {
        var q = R.at(me, Math.max(0, t));
        if (q) all.push(self.facing(q, t).length);
      }
      var dealt = self.r.hits.filter(function (h) { return h.attacker === me.id && h.victim !== me.id && h.t >= g.from - 3 && h.t <= g.to + 3; }).reduce(function (a, h) { return a + (h.dmg || 0); }, 0);
      return { from: g.from, to: g.to, lost: g.lost, share: g.lost / hp, hits: g.n, by: Object.keys(g.by).map(Number), dirs: g.dirs, dealt: dealt,
        x: at.x, z: at.z, facing: Math.max.apply(null, all.concat(Object.keys(g.by).length)), sees: f.length, cover: self.shelter(at, g.from),
        allies: self.allies.filter(function (a) { var p = alive(a, g.from) && R.at(a, g.from); return p && dist(p, at) < 80; }).length };
    });
  };

  /** Nächster Ort (Fahrweg bis 60 m), an dem dich keiner der bekannten Gegner treffen kann. */
  Coach.prototype.shelter = function (at, t) {
    var self = this, foes = this.enemies.map(function (c) { return whereabouts(c, t, null); }).filter(function (e) { return e && e.sure >= .5; });
    if (!foes.length) return null;
    var far = this.t.reach(at.x, at.z), list = [], half = 30;
    for (var i = 0; i < far.dist.length; i++) if (far.dist[i] <= 90) {
      var p = T.pos(i), d = dist(p, at);
      if (d <= half * 1.6) list.push({ x: p.x, z: p.z, d: far.dist[i], air: d });
    }
    list.sort(function (a, b) { return a.d - b.d; });
    for (var k = 0; k < list.length; k++) {
      var q = list[k];
      if (!foes.some(function (e) { return self.t.exposure(q.x, q.z, e.x, e.z); })) return { x: q.x, z: q.z, d: Math.round(q.air) };
    }
    return null;
  };

  /** Längere Zeit ohne eigenen Schuss, obwohl man noch lebte: [{from, to}]. */
  Coach.prototype.idle = function () {
    var self = this, end = this.me.death ? this.me.death.t : this.r.duration, last = 0, out = [];
    this.r.shots.filter(function (s) { return s.shooter === self.me.id; }).map(function (s) { return s.t; }).concat(end).forEach(function (t) {
      if (t - last >= 60) out.push({ from: last, to: t });
      last = t;
    });
    return out;
  };

  /** Runde, an der es nichts umzubauen gibt: überlebt, wenig verloren und mehr als die eigenen HP an Schaden gemacht. */
  function strong(me) {
    var s = me.stats;
    return !!s && !me.death && s.received < s.hpMax * .3 && s.damage >= s.hpMax;
  }

  function run(round, type, terrain, map, spots) {
    var me = round.cars[round.me];
    if (!me.track.length) return null;
    terrain.limit(map.border);
    terrain.learn(Object.keys(round.cars).map(function (id) { return round.cars[id].track; }));
    var c = new Coach(round, type, terrain, map, spots), plan = c.plan() || [];
    plan.forEach(function (s) { s.actual = c.actual(s, s.from, s.to); });
    return { plan: strong(me) ? [] : plan, strong: strong(me), costly: c.costly(), idle: c.idle(), cls: c.cls.code, end: c.end };
  }

  var api = { run: run, whereabouts: whereabouts };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.ReplayCoach = api;
})(this);
