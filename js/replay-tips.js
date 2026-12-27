/* Macht aus der Berechnung in replay-coach.js Sätze: Lob zuerst, dann der bessere Fahrweg, dann die teuren Momente. */
(function (root) {
  "use strict";

  var DIRS = ["nördlich", "nordöstlich", "östlich", "südöstlich", "südlich", "südwestlich", "westlich", "nordwestlich"];

  function clock(t) { var s = Math.floor(t + .01); return Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0"); }
  function fmt(n) { return Number(n).toLocaleString("de-DE"); }
  function list(a) { return a.length < 2 ? a.join("") : a.slice(0, -1).join(", ") + " und " + a[a.length - 1]; }
  function side(from, to) { return DIRS[Math.round((Math.atan2(to.x - from.x, to.z - from.z) / Math.PI * 4 + 8)) % 8]; }

  /** Gegend der Karte in Worten. */
  function region(p, b) {
    var x = (p.x - b[0]) / (b[2] - b[0]), z = (p.z - b[1]) / (b[3] - b[1]);
    var ns = z > .62 ? "Nord" : z < .38 ? "Süd" : "", ew = x > .62 ? "ost" : x < .38 ? "west" : "";
    if (!ns && !ew) return "in der Kartenmitte";
    return "im " + (ns ? ns + (ew || "en") : ew === "ost" ? "Osten" : "Westen") + (ns && ew ? "en" : "");
  }

  function praise(r) {
    var me = r.cars[r.me], s = me.stats, out = [];
    if (!s) return out;
    var team = Object.keys(r.cars).map(function (id) { return r.cars[id]; }).filter(function (c) { return c.team === me.team && c.stats; });
    var rank = team.filter(function (c) { return c.stats.damage > s.damage; }).length + 1;
    if (s.damage && rank <= 3) out.push("Mit " + fmt(s.damage) + " Schaden warst du Nummer " + rank + " in deinem Team.");
    if (s.damage > s.received && s.received) out.push("Du hast mehr ausgeteilt (" + fmt(s.damage) + ") als eingesteckt (" + fmt(s.received) + ").");
    if (s.kills) out.push(s.kills === 1 ? "Du hast einen Gegner zerstört." : "Du hast " + s.kills + " Gegner zerstört.");
    if (s.shots >= 4 && s.hits / s.shots >= .8) out.push(s.hits + " von " + s.shots + " Schüssen haben getroffen.");
    if (s.hits >= 4 && s.pens / s.hits >= .8) out.push(s.pens + " von " + s.hits + " Treffern sind durchgeschlagen.");
    if (s.blocked >= 300) out.push("Deine Panzerung hat " + fmt(s.blocked) + " Schaden abgewehrt.");
    if (s.assist >= 300) out.push("Du hast deinem Team zu " + fmt(s.assist) + " Schaden verholfen.");
    if (!me.death && s.received < s.hpMax) out.push(s.received ? "Du hast bis zum Ende überlebt." : "Du hast überlebt, ohne einen einzigen HP zu verlieren.");
    if (!out.length && s.damage) out.push("Du hast " + fmt(s.damage) + " Schaden gemacht.");
    if (!out.length && s.spotted) out.push("Du hast " + s.spotted + " Gegner aufgedeckt.");
    return out.slice(0, 4);
  }

  /** name(id) liefert den Panzernamen. Ergebnis: {good: [Text], steps, costly, extra: [{t, title, text, …}]}. */
  function make(r, c, map, name) {
    var me = r.cars[r.me], out = { good: praise(r), steps: [], costly: [], extra: [] };

    if (c.strong) out.good.push("Dein Fahrweg war stark. Merk ihn dir für diese Karte, hier gibt es nichts umzubauen.");
    c.plan.forEach(function (p, i) {
      var where = region(p, map.border), txt = [], a = p.actual;
      var title = (i ? clock(p.from) : "Bis " + clock(p.from)) + (i ? " bis " + clock(p.to) : "") + ": " + (p.spot && p.spot.name ? p.spot.name + " (" + where + ")" : "Stellung " + where);
      if (!i) txt.push("Hier bleibst du bis etwa " + clock(p.to) + ".");
      var goals = p.targets.filter(function (x) { return x.n >= 2; }).slice(0, 3);
      if (goals.length) {
        txt.push("Von hier hattest du freie Schusslinie auf " + list(goals.map(function (x) {
          return name(x.car) + " (" + (x.max - x.min > 15 ? x.min + " bis " + x.max : x.min) + " m)";
        })) + ".");
      } else txt.push("Hier trifft dich kein bekannter Gegner, und du bist bereit, sobald einer herauskommt.");
      if (p.most) txt.push("Zurückschießen " + (p.most === 1 ? "konnte immer nur einer." : "konnten höchstens " + p.most + " zugleich."));
      if (p.cover === "corner") txt.push("Die Ecke deckt dich: herausfahren, schießen und nach dem Schuss zurück.");
      if (p.cover === "turret") txt.push("Der Boden verdeckt deine Wanne, es schaut nur der Turm heraus.");
      if (p.allies) txt.push(p.allies === 1 ? "Ein Verbündeter war in der Nähe." : p.allies + " Verbündete waren in der Nähe.");
      if (a.same > .5) txt.push("Hier standest du auch selbst die meiste Zeit" + (a.lost ? ", hast aber " + fmt(a.lost) + " HP verloren. Fahr nach jedem Schuss zurück in Deckung." : ". Genau richtig."));
      else if (a.secs && (a.lost || a.most > p.most)) {
        txt.push("Auf deinem Weg " + (a.most ? (a.most === 1 ? "hatte in dieser Zeit ein Gegner" : "hatten in dieser Zeit bis zu " + a.most + " Gegner zugleich") + " freie Schusslinie auf dich" : "warst du in dieser Zeit kaum im Schussfeld")
          + (a.lost ? ", und du hast " + fmt(a.lost) + " HP verloren." : "."));
      }
      out.steps.push({ n: i + 1, t: p.from, title: title, text: txt.join(" ") });
    });

    c.costly.forEach(function (g) {
      var txt = [], hits = Object.keys(g.dirs).reduce(function (a, k) { return a + g.dirs[k]; }, 0), flank = (g.dirs.side || 0) + (g.dirs.rear || 0);
      var span = g.to - g.from >= 1 ? clock(g.from) + " bis " + clock(g.to) : clock(g.from);
      txt.push(g.facing > 1 ? g.facing + " Gegner konnten dich hier zugleich treffen, geschossen " + (g.by.length === 1 ? "hat " : "haben ") + list(g.by.map(name)) + "." : "Der Schaden kam von " + list(g.by.map(name)) + ".");
      if (!g.allies) txt.push("Kein Verbündeter war näher als 80 m.");
      if (g.dealt) txt.push("Selbst hast du dabei " + fmt(g.dealt) + " Schaden gemacht.");
      var at = { x: g.x, z: g.z };
      if (g.cover && g.cover.d > 6) txt.push("Besser: nach dem ersten Treffer sofort in Deckung. Die nächste lag " + g.cover.d + " m " + side(at, g.cover) + " von dir.");
      else if (g.cover) txt.push("Besser: nach jedem Schuss zurück. Die Deckung war direkt neben dir, nur " + Math.max(2, g.cover.d) + " m " + side(at, g.cover) + ".");
      else txt.push("Besser: gar nicht erst hierher fahren. Im Abstand bis 50 m gab es keine Deckung vor diesen Gegnern.");
      if (hits > 1 && flank / hits > .5) txt.push(flank + " von " + hits + " Treffern kamen in Seite oder Heck: Dreh die Front zum gefährlichsten Gegner.");
      out.costly.push({ t: Math.max(0, g.from - 3), title: span + ": " + fmt(g.lost) + " HP verloren (" + Math.round(g.share * 100) + " %)", text: txt.join(" ") });
    });

    c.idle.sort(function (a, b) { return (b.to - b.from) - (a.to - a.from); }).slice(0, 1).forEach(function (g) {
      // Hätte es in dieser Zeit an einer der vorgeschlagenen Stellen Ziele gegeben?
      var k = -1;
      c.plan.forEach(function (p, i) { if (k < 0 && p.targets.some(function (x) { return x.n >= 3; }) && p.from < g.to - 10 && p.to > g.from + 10) k = i; });
      if (k < 0) return;
      out.extra.push({ t: g.from, title: clock(g.from) + " bis " + clock(g.to) + ": kein Schuss", text: "An Stelle " + (k + 1) + " wären in dieser Zeit Ziele frei gewesen: " + list(c.plan[k].targets.slice(0, 2).map(function (x) { return name(x.car); })) + "." });
    });
    var s = me.stats;
    if (s && s.shots - s.hits >= 3 && s.hits / s.shots < .7) {
      out.extra.push({ t: null, title: (s.shots - s.hits) + " von " + s.shots + " Schüssen daneben", text: "Bleib vor dem Schuss kurz stehen, bis der Zielkreis klein ist. Jeder Fehlschuss kostet dich eine ganze Nachladezeit." });
    }
    return out;
  }

  var api = { make: make, region: region };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.ReplayTips = api;
})(this);
