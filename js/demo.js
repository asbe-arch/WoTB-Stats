/*
 * Demo-Modus: simuliert die Wargaming-API, damit man die App ohne Application-ID ausprobieren kann.
 * Bei jeder Abfrage der Panzerstatistik (außer der ersten) wird eine zufällige Runde "gespielt".
 */
(function (root) {
  "use strict";

  var TANKS = {
    1: { name: "Tiger II", tier: 8, type: "heavyTank", nation: "germany", hp: 1600, dmg: 1500 },
    2: { name: "T-54", tier: 9, type: "mediumTank", nation: "ussr", hp: 1650, dmg: 1450 },
    3: { name: "Leopard 1", tier: 10, type: "mediumTank", nation: "germany", hp: 1800, dmg: 1900 },
    4: { name: "Grille 15", tier: 10, type: "AT-SPG", nation: "germany", hp: 1500, dmg: 2300 },
    5: { name: "Bulldog", tier: 9, type: "lightTank", nation: "usa", hp: 1300, dmg: 1100 }
  };

  function rnd(min, max) { return Math.round(min + Math.random() * (max - min)); }

  function DemoApi() {
    this.calls = 0;
    this.stats = {};
    var now = Math.floor(Date.now() / 1000);
    Object.keys(TANKS).forEach(function (id) {
      var t = TANKS[id];
      var b = rnd(40, 400);
      var shots = Math.round(b * 7.5);
      this.stats[id] = {
        tank_id: Number(id),
        last_battle_time: now - rnd(3600, 86400 * 10),
        battle_life_time: b * rnd(150, 190),
        mark_of_mastery: rnd(0, 4),
        all: {
          battles: b, wins: Math.round(b * 0.56), losses: Math.round(b * 0.42),
          damage_dealt: b * t.dmg, damage_received: Math.round(b * t.hp * 0.75),
          frags: Math.round(b * 1.0), spotted: Math.round(b * 1.1),
          survived_battles: Math.round(b * 0.4), win_and_survived: Math.round(b * 0.32),
          hits: Math.round(shots * 0.8), shots: shots, xp: b * 1100,
          capture_points: 0, dropped_capture_points: 0
        }
      };
    }, this);
  }

  DemoApi.prototype.findPlayer = function (nickname) {
    return Promise.resolve({ account_id: 1, nickname: nickname || "Demo_Spieler" });
  };

  DemoApi.prototype.playerInfo = function () {
    var all = {};
    var self = this;
    Object.keys(this.stats).forEach(function (id) {
      var a = self.stats[id].all;
      Object.keys(a).forEach(function (k) { all[k] = (all[k] || 0) + a[k]; });
    });
    return Promise.resolve({ nickname: "Demo_Spieler", created_at: Math.floor(Date.now() / 1000) - 86400 * 400, statistics: { all: all } });
  };

  DemoApi.prototype.achievements = function () {
    return Promise.resolve({ markOfMastery: 4, markOfMasteryI: 14, markOfMasteryII: 40, markOfMasteryIII: 70 });
  };

  /** Erfundener Verlauf der letzten 30 Tage, damit die Diagramme im Demo-Modus etwas zeigen. */
  DemoApi.prototype.fakeHistory = function (overall, now) {
    var day = 86400000;
    var cur = {};
    ["battles", "wins", "damage_dealt", "damage_received", "xp", "frags", "spotted", "shots", "hits", "survived_battles"]
      .forEach(function (f) { cur[f] = overall[f] || 0; });
    var out = [];
    for (var i = 0; i <= 30; i++) {
      var t = now - i * day;
      var d = new Date(t);
      out.unshift({ d: d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"), t: t, s: Object.assign({}, cur) });
      // einen Tag zurückrechnen: ein paar Gefechte mit leicht schwankender Leistung abziehen
      var n = rnd(0, 12);
      var form = 0.8 + 0.4 * Math.sin(i / 4) + Math.random() * 0.2;
      var avgDmg = cur.damage_dealt / Math.max(cur.battles, 1);
      cur.battles -= n;
      cur.wins -= Math.round(n * (0.45 + 0.12 * form));
      cur.damage_dealt -= Math.round(n * avgDmg * form);
      cur.damage_received -= Math.round(n * avgDmg * 0.9);
      cur.xp -= n * rnd(700, 1100);
      cur.frags -= Math.round(n * form);
      cur.spotted -= n;
      cur.shots -= n * 8;
      cur.hits -= n * 6;
      cur.survived_battles -= Math.round(n * 0.4);
    }
    return out;
  };

  DemoApi.prototype.playBattle = function () {
    var ids = Object.keys(TANKS);
    var id = ids[rnd(0, ids.length - 1)];
    var t = TANKS[id];
    var s = this.stats[id];
    var a = s.all;
    var win = Math.random() < 0.55;
    var survived = Math.random() < (win ? 0.55 : 0.2);
    var shots = rnd(4, 12);
    var dmg = Math.round(t.dmg * (0.2 + Math.random() * 1.6));
    a.battles += 1;
    a.wins += win ? 1 : 0;
    a.losses += win ? 0 : 1;
    a.damage_dealt += dmg;
    a.damage_received += survived ? rnd(0, t.hp - 50) : t.hp;
    a.frags += rnd(0, dmg > t.dmg ? 3 : 1);
    a.spotted += rnd(0, 3);
    a.survived_battles += survived ? 1 : 0;
    a.win_and_survived += win && survived ? 1 : 0;
    a.shots += shots;
    a.hits += rnd(Math.floor(shots / 2), shots);
    a.xp += rnd(400, 1800);
    s.battle_life_time = (s.battle_life_time || 0) + (survived ? 300 : rnd(60, 280));
    s.last_battle_time = Math.floor(Date.now() / 1000);
  };

  DemoApi.prototype.tankStats = function () {
    if (this.calls++ > 0) this.playBattle();
    var self = this;
    return Promise.resolve(Object.keys(this.stats).map(function (id) {
      return JSON.parse(JSON.stringify(self.stats[id]));
    }));
  };

  DemoApi.prototype.vehicles = function (ids) {
    var out = {};
    ids.forEach(function (id) {
      var t = TANKS[id];
      if (t) out[id] = { name: t.name, tier: t.tier, type: t.type, nation: t.nation, hp: t.hp, image: null };
    });
    return Promise.resolve(out);
  };

  root.DemoApi = DemoApi;
})(this);
