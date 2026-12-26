/*
 * Ersatzquelle für Panzer, die in der Wargaming-Panzerliste (encyclopedia/vehicles) fehlen,
 * z. B. neue, Event- oder Sammlerpanzer. Die Community-Seite BlitzKit (blitzkit.app) liest die
 * Spieldateien aus und veröffentlicht eine Panzerliste im Protobuf-Format:
 *   https://api.blitzkit.app/definitions/tanks.pb
 * Aufbau siehe github.com/blitzkit/blitzkit, packages/protos/src/blitzkit/tank_definitions.proto.
 * Panzerbilder liegen dort unter https://api.blitzkit.app/tanks/<tank_id>/icons/big.webp.
 * Wir lesen aus der Liste nur Name, Stufe, Typ, Nation, Premium und HP und merken uns das im Browser.
 * Fehler (Seite nicht erreichbar, Format geändert) werden still ignoriert: dann bleibt "Panzer #ID".
 */
(function (root) {
  "use strict";

  var URL = "https://api.blitzkit.app/definitions/tanks.pb";
  var ICONS = "https://api.blitzkit.app/tanks/";
  var CACHE_KEY = "wotb-stats:blitzkit-tanks";
  var MAX_AGE = 7 * 24 * 3600 * 1000;   // Liste spätestens nach 7 Tagen neu laden
  var RETRY_AFTER = 24 * 3600 * 1000;    // fehlt ein Panzer trotzdem, frühestens nach 1 Tag erneut
  var CLASS = ["lightTank", "mediumTank", "heavyTank", "AT-SPG"]; // wie bei Wargaming

  // ---------- Minimaler Protobuf-Leser ----------
  function Reader(buf, start, end) { this.b = buf; this.p = start; this.end = end; }
  Reader.prototype.more = function () { return this.p < this.end; };
  Reader.prototype.varint = function () {
    var r = 0, mul = 1, x;
    do {
      if (this.p >= this.end) throw new Error("Protobuf: Ende erreicht");
      x = this.b[this.p++];
      r += (x & 0x7f) * mul;
      mul *= 128;
    } while (x & 0x80);
    return r;
  };
  Reader.prototype.tag = function () { var t = this.varint(); return [Math.floor(t / 8), t % 8]; };
  Reader.prototype.bytes = function () {
    var n = this.varint(), a = this.p;
    this.p += n;
    if (this.p > this.end) throw new Error("Protobuf: Länge ungültig");
    return [a, this.p];
  };
  Reader.prototype.skip = function (wt) {
    if (wt === 0) this.varint();
    else if (wt === 1) this.p += 8;
    else if (wt === 2) this.bytes();
    else if (wt === 5) this.p += 4;
    else throw new Error("Protobuf: Typ " + wt);
  };

  var utf8 = typeof TextDecoder !== "undefined" ? new TextDecoder("utf-8") : null;
  function str(buf, r) {
    var part = buf.subarray(r[0], r[1]);
    return utf8 ? utf8.decode(part) : Buffer.from(part).toString("utf8");
  }

  /** I18nString { map<string,string> locales = 1 } */
  function i18n(buf, range) {
    var out = {}, r = new Reader(buf, range[0], range[1]);
    while (r.more()) {
      var t = r.tag();
      if (t[0] !== 1 || t[1] !== 2) { r.skip(t[1]); continue; }
      var e = r.bytes(), er = new Reader(buf, e[0], e[1]), k = "", v = "";
      while (er.more()) {
        var et = er.tag();
        if (et[0] === 1 && et[1] === 2) k = str(buf, er.bytes());
        else if (et[0] === 2 && et[1] === 2) v = str(buf, er.bytes());
        else er.skip(et[1]);
      }
      out[k] = v;
    }
    return out;
  }

  /** Ein TankDefinition-Eintrag: nur die Felder, die die App braucht. */
  function tank(buf, range) {
    var t = { id: 0, health: 0, nation: "", name: {}, type: 0, tier: 0, cls: 0 };
    var r = new Reader(buf, range[0], range[1]);
    while (r.more()) {
      var tg = r.tag(), f = tg[0], wt = tg[1];
      if (f === 1 && wt === 0) t.id = r.varint();
      else if (f === 10 && wt === 0) t.health = r.varint();
      else if (f === 11 && wt === 2) t.nation = str(buf, r.bytes());
      else if (f === 12 && wt === 2) t.name = i18n(buf, r.bytes());
      else if (f === 13 && wt === 0) t.type = r.varint();
      else if (f === 16 && wt === 0) t.tier = r.varint();
      else if (f === 17 && wt === 0) t.cls = r.varint();
      else r.skip(wt);
    }
    return t;
  }

  /** TankDefinitions { map<uint32, TankDefinition> tanks = 1 } -> {tank_id: {...}} */
  function decode(buf) {
    var out = {}, r = new Reader(buf, 0, buf.length);
    while (r.more()) {
      var tg = r.tag();
      if (tg[0] !== 1 || tg[1] !== 2) { r.skip(tg[1]); continue; }
      var e = r.bytes(), er = new Reader(buf, e[0], e[1]);
      while (er.more()) {
        var et = er.tag();
        if (et[0] !== 2 || et[1] !== 2) { er.skip(et[1]); continue; }
        var t = tank(buf, er.bytes());
        var name = t.name.en || t.name[Object.keys(t.name)[0]] || "";
        if (!t.id || !name || !t.tier) continue;
        out[t.id] = {
          name: name,
          tier: t.tier,
          type: CLASS[t.cls] || "",
          nation: t.nation,
          premium: t.type !== 0,
          hp: t.health || undefined,
          src: "blitzkit"
        };
      }
    }
    return out;
  }

  // ---------- Laden und Zwischenspeichern ----------
  var memory = null;   // {t: Zeitpunkt, tanks: {...}}
  var loading = null;
  var lastTry = 0;

  function readCache() {
    if (memory) return memory;
    try { memory = JSON.parse(localStorage.getItem(CACHE_KEY)); } catch (e) { memory = null; }
    return memory;
  }

  function download() {
    if (loading) return loading;
    lastTry = Date.now();
    loading = fetch(URL).then(function (res) {
      if (!res.ok) throw new Error("BlitzKit " + res.status);
      return res.arrayBuffer();
    }).then(function (ab) {
      var tanks = decode(new Uint8Array(ab));
      if (!Object.keys(tanks).length) throw new Error("BlitzKit: leere Liste");
      memory = { t: Date.now(), tanks: tanks };
      try { localStorage.setItem(CACHE_KEY, JSON.stringify(memory)); } catch (e) { /* Speicher voll: nur im Speicher halten */ }
      return memory;
    }).catch(function () { return readCache(); })
      .then(function (m) { loading = null; return m; });
    return loading;
  }

  function pick(m, ids) {
    var out = {};
    if (!m || !m.tanks) return out;
    ids.forEach(function (id) { if (m.tanks[id]) out[id] = m.tanks[id]; });
    return out;
  }

  /** Liefert {tank_id: {name, tier, type, nation, premium, hp}} für die IDs, die BlitzKit kennt. */
  function lookup(ids) {
    if (!ids || !ids.length || typeof fetch === "undefined") return Promise.resolve({});
    var m = readCache(), now = Date.now();
    var found = pick(m, ids);
    var allFound = Object.keys(found).length === ids.length;
    var stale = !m || now - m.t > MAX_AGE;
    var mayRetry = !allFound && now - Math.max(lastTry, m ? m.t : 0) > RETRY_AFTER;
    if (!stale && (allFound || !mayRetry)) return Promise.resolve(found);
    if (now - lastTry < 10 * 60 * 1000) return Promise.resolve(found); // nicht bei jeder 10-s-Prüfung neu laden
    return download().then(function (m2) { return pick(m2, ids); });
  }

  /** Adressen für das Bild eines Panzers, beste zuerst: Wargaming, dann BlitzKit. */
  function images(id, wgImage) {
    var out = [];
    if (wgImage) out.push(wgImage);
    if (id) out.push(ICONS + id + "/icons/big.webp");
    return out;
  }

  /**
   * <img> für einen Panzer. Fehlt das Bild bei Wargaming oder lädt es nicht, kommt das von BlitzKit;
   * gibt es auch das nicht, verschwindet das Bild. Ohne Panzer-ID und Bild: null.
   */
  function tankImg(id, wgImage) {
    var list = images(id, wgImage);
    if (!list.length) return null;
    var img = document.createElement("img");
    img.className = "tank-img";
    img.alt = "";
    img.onerror = function () {
      if (list.length) img.src = list.shift();
      else img.remove();
    };
    img.src = list.shift();
    return img;
  }

  var api = { decode: decode, lookup: lookup, images: images, tankImg: tankImg, URL: URL };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.BlitzKit = api;
})(this);
