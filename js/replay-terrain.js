/*
 * Gelände einer Karte: Höhen, Hindernisse, Sichtlinien und Fahrwege. Daten: data/gelaende/<karte>.bin.gz
 * (Aufbau siehe scripts/gelaende.py): 300 x 300 Felder zu 2 m, Kartenmitte = 0/0.
 */
(function (root) {
  "use strict";

  var N = 300, CELL = 2, HALF = 300;
  var STEP = 1.3;           // höchster Anstieg von Feld zu Feld (gut 30 Grad)
  var TANK = 2.2, HULL = 0.9; // Höhe von Kanone/Turm und Wanne über dem Boden

  function decode(b) {
    var n = N * N, g = new Float32Array(n), top = new Float32Array(n), low = new Float32Array(n), surf = new Float32Array(n), block = new Uint8Array(n);
    if (b.length !== 4 * n) throw new Error("Gelände: falsche Größe");
    for (var r = 0; r < N; r++) {
      var a = 0;
      for (var c = 0; c < N; c++) {
        var i = r * N + c, over = b[2 * n + i], under = b[3 * n + i];
        a = (a + (b[i] | b[n + i] << 8)) & 0xffff;
        g[i] = surf[i] = (a & 0x7fff) / 10;
        block[i] = a >> 15;
        top[i] = over ? g[i] + over / 4 : -1;
        low[i] = under === 255 ? top[i] - 1 : g[i] + under / 4;
        if (!over) continue;
        if (under === 255) { surf[i] = top[i]; block[i] = 0; } // Brücke: man fährt oben
        else if (under < 12) block[i] = 1;                     // Haus oder Felsen; sonst passt ein Panzer darunter durch
      }
    }
    return new Terrain(g, top, low, surf, block);
  }

  function load(name) {
    return fetch("data/gelaende/" + name + ".bin.gz?v=1").then(function (r) {
      if (!r.ok) throw new Error("Gelände fehlt: " + name);
      return r.arrayBuffer();
    }).then(function (ab) {
      if (new Uint8Array(ab, 0, 1)[0] !== 0x1f) return ab;  // Server hat schon entpackt
      return new Response(new Blob([ab]).stream().pipeThrough(new DecompressionStream("gzip"))).arrayBuffer();
    }).then(function (ab) { return decode(new Uint8Array(ab)); });
  }

  function Terrain(ground, top, low, surf, block) {
    this.ground = ground; this.top = top; this.low = low; this.surf = surf; this.block = block;
    this.driven = new Uint8Array(N * N);
    this.fence = null;
  }

  function cell(x, z) {
    var c = Math.floor((x + HALF) / CELL), r = Math.floor((z + HALF) / CELL);
    return c < 0 || r < 0 || c >= N || r >= N ? -1 : r * N + c;
  }
  function pos(i) { return { x: (i % N + .5) * CELL - HALF, z: (Math.floor(i / N) + .5) * CELL - HALF }; }

  /** Spielfeldgrenze [x0, z0, x1, z1]: außerhalb fährt niemand. */
  Terrain.prototype.limit = function (b) {
    for (var i = 0; i < N * N; i++) {
      var p = pos(i);
      if (p.x < b[0] + 2 || p.x > b[2] - 2 || p.z < b[1] + 2 || p.z > b[3] - 2) this.block[i] = 1;
    }
  };

  /** Wo in dieser Runde jemand gefahren ist, kann man fahren (Tore, Durchfahrten, flache Trümmer). */
  Terrain.prototype.learn = function (tracks) {
    var self = this;
    tracks.forEach(function (t) {
      t.forEach(function (p, k) {
        var q = t[k + 1], n = q && q.t - p.t < 1.5 ? Math.max(1, Math.ceil(Math.hypot(q.x - p.x, q.z - p.z))) : 1;
        for (var j = 0; j < n; j++) {
          var f = j / n, i = cell(p.x + (n > 1 ? (q.x - p.x) * f : 0), p.z + (n > 1 ? (q.z - p.z) * f : 0));
          if (i < 0) continue;
          self.block[i] = 0;
          self.driven[i] = 1;
          if (p.y && Math.abs(p.y - self.surf[i]) > .6) self.surf[i] = p.y;
        }
      });
    });
  };

  /** Höhe, auf der ein Panzer an dieser Stelle steht. */
  Terrain.prototype.height = function (x, z) { var i = cell(x, z); return i < 0 ? 0 : this.surf[i]; };

  /** Freie Linie zwischen zwei Punkten? Kurze Streifer an Kanten (bis 2 m) zählen nicht als Hindernis. */
  Terrain.prototype.clear = function (x0, y0, z0, x1, y1, z1) {
    var d = Math.hypot(x1 - x0, z1 - z0), n = Math.ceil(d / 1.4), hidden = 0;
    var from = Math.ceil(2 / 1.4), to = n - from;
    for (var k = from; k <= to; k++) {
      var f = k / n, i = cell(x0 + (x1 - x0) * f, z0 + (z1 - z0) * f), y = y0 + (y1 - y0) * f;
      if (i < 0) return false;
      if (y < this.ground[i] - .1) return false;
      if (this.top[i] > 0 && y < this.top[i] - .2 && y > this.low[i] && ++hidden > 1) return false;
    }
    return true;
  };

  /**
   * Kann ein Panzer bei a von einem bei b getroffen werden? Beide stehen selten genau in der Mitte, deshalb zählen
   * auch 3 m daneben. Ergebnis: 0 = nein, 1 = nur, wenn man an der Kante herausfährt, 2 = nur der Turm, 3 = ganz offen.
   */
  Terrain.prototype.exposure = function (ax, az, bx, bz) {
    var d = Math.hypot(bx - ax, bz - az);
    if (d < 1) return 3;
    var ox = -(bz - az) / d * 3, oz = (bx - ax) / d * 3, self = this, ya = this.height(ax, az), yb = this.height(bx, bz) + TANK;
    function seen(x, y, z) {
      return self.clear(bx, yb, bz, x, y, z) || self.clear(bx + ox, yb, bz + oz, x, y, z) || self.clear(bx - ox, yb, bz - oz, x, y, z);
    }
    if (seen(ax, ya + TANK, az)) return seen(ax, ya + HULL, az) ? 3 : 2;
    return this.peek(ax, az, ox, oz, seen) || this.peek(ax, az, -ox, -oz, seen) ? 1 : 0;
  };
  Terrain.prototype.peek = function (x, z, ox, oz, seen) {
    var i = cell(x + ox, z + oz);
    return i >= 0 && !this.block[i] && seen(x + ox, this.surf[i] + TANK, z + oz);
  };

  /** Darf man von Feld i zum Nachbarfeld j? */
  Terrain.prototype.step = function (i, j) {
    if (this.block[j]) return false;
    return Math.abs(this.surf[i] - this.surf[j]) <= STEP || (this.driven[i] && this.driven[j]);
  };

  /** Abstand zum nächsten Hindernis in Feldern, höchstens 3 (für Wege mit etwas Platz zur Wand). */
  Terrain.prototype.margin = function () {
    if (this.fence) return this.fence;
    var f = new Uint8Array(N * N).fill(3), i, r, c, k;
    for (i = 0; i < N * N; i++) if (this.block[i]) f[i] = 0;
    for (k = 1; k < 3; k++) {
      for (r = 1; r < N - 1; r++) for (c = 1; c < N - 1; c++) {
        i = r * N + c;
        if (f[i] > k && (f[i - 1] === k - 1 || f[i + 1] === k - 1 || f[i - N] === k - 1 || f[i + N] === k - 1)) f[i] = k;
      }
    }
    return this.fence = f;
  };

  /**
   * Kürzeste Wege von einem Punkt zu allen Feldern. extra(i) = zusätzliche Kosten je Meter (z. B. Gefahr).
   * Ergebnis: {dist: Float32Array in Metern (mit Zuschlägen), prev: Int32Array}.
   */
  Terrain.prototype.reach = function (x, z, extra, goal) {
    var n = N * N, dist = new Float32Array(n).fill(Infinity), prev = new Int32Array(n).fill(-1), done = new Uint8Array(n);
    var fence = this.margin(), s = this.free(x, z), heap = new Heap();
    if (s < 0) return { dist: dist, prev: prev };
    dist[s] = 0; heap.push(0, s);
    while (heap.size()) {
      var i = heap.pop();
      if (done[i]) continue;
      done[i] = 1;
      if (i === goal) break;
      var c = i % N, r = (i - c) / N;
      for (var dr = -1; dr <= 1; dr++) for (var dc = -1; dc <= 1; dc++) {
        if (!dr && !dc || r + dr < 0 || r + dr >= N || c + dc < 0 || c + dc >= N) continue;
        var j = i + dr * N + dc;
        if (done[j] || !this.step(i, j)) continue;
        if (dr && dc && !(this.step(i, i + dc) && this.step(i, i + dr * N))) continue;
        var w = (dr && dc ? 1.414 : 1) * CELL * (1 + (this.driven[j] ? 0 : (3 - fence[j]) * .5) + Math.abs(this.surf[i] - this.surf[j]) * .5 + (extra ? extra(j) : 0));
        if (dist[i] + w < dist[j]) { dist[j] = dist[i] + w; prev[j] = i; heap.push(dist[j], j); }
      }
    }
    return { dist: dist, prev: prev };
  };

  /** Nächstes befahrbares Feld zu einem Punkt (bis 12 m), sonst -1. */
  Terrain.prototype.free = function (x, z) {
    var best = -1, bd = 1e9;
    for (var dz = -12; dz <= 12; dz += 2) for (var dx = -12; dx <= 12; dx += 2) {
      var i = cell(x + dx, z + dz), d = dx * dx + dz * dz;
      if (i >= 0 && !this.block[i] && d < bd) { bd = d; best = i; }
    }
    return best;
  };

  /** Fahrweg als Punktliste [{x, z}], geglättet; null, wenn es keinen gibt. */
  Terrain.prototype.route = function (x0, z0, x1, z1, extra) {
    var goal = this.free(x1, z1);
    if (goal < 0) return null;
    var f = this.reach(x0, z0, extra, goal), out = [];
    if (f.dist[goal] === Infinity) return null;
    for (var i = goal; i >= 0; i = f.prev[i]) out.push(pos(i));
    out.reverse();
    for (var k = 0; k < 3; k++) {
      out = out.map(function (p, j) {
        var a = out[j - 1], b = out[j + 1];
        return a && b ? { x: (a.x + p.x * 2 + b.x) / 4, z: (a.z + p.z * 2 + b.z) / 4 } : p;
      });
    }
    return out;
  };

  function Heap() { this.k = []; this.v = []; }
  Heap.prototype.size = function () { return this.k.length; };
  Heap.prototype.push = function (k, v) {
    var a = this.k, b = this.v, i = a.length;
    while (i) { var p = i - 1 >> 1; if (a[p] <= k) break; a[i] = a[p]; b[i] = b[p]; i = p; }
    a[i] = k; b[i] = v;
  };
  Heap.prototype.pop = function () {
    var a = this.k, b = this.v, out = b[0], k = a.pop(), v = b.pop(), n = a.length, i = 0;
    if (!n) return out;
    for (;;) {
      var c = 2 * i + 1;
      if (c >= n) break;
      if (c + 1 < n && a[c + 1] < a[c]) c++;
      if (a[c] >= k) break;
      a[i] = a[c]; b[i] = b[c]; i = c;
    }
    a[i] = k; b[i] = v;
    return out;
  };

  var api = { decode: decode, load: load, cell: cell, pos: pos, N: N, CELL: CELL };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.ReplayTerrain = api;
})(this);
