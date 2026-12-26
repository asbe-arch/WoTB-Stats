/*
 * Spielerprofil: Kennzahlen, Vergleich mit Server-Richtwerten, Verlauf, Einschätzung und Tipps.
 * Reine Funktionen ohne DOM, damit sie im Browser und in Node (Tests) laufen.
 */
(function (root) {
  "use strict";
  var Classes = root.Classes || (typeof require !== "undefined" ? require("./classes.js") : null);
  var TankAvg = root.TankAvg || (typeof require !== "undefined" ? require("./tank-averages.js") : null);

  var DAY = 86400000;

  /*
   * Server-Richtwerte für einen typischen aktiven Spieler.
   * Wargaming liefert keine Serverdurchschnitte, deshalb sind das Näherungswerte.
   * Schaden und EP werden an die Panzer angepasst, die der Spieler fährt (siehe benchmarks()).
   */
  var BENCH = {
    damageRatio: 1.15,
    dmgPerHp: 0.9,        // Schaden pro Gefecht im Verhältnis zur HP des eigenen Panzers
    xpPerDmg: 0.52,       // EP pro Gefecht im Verhältnis zum Schaden-Richtwert
    winRate: 0.52,
    battlesPerYear: 1500,
    spotted: 1.15,
    shots: 8.2,
    rof: 3.0,             // Schüsse pro Minute Lebenszeit
    accuracy: 0.82,
    frags: 0.85,
    survival: 0.36,
    hpLeft: 0.21,
    lifetime: 165,        // Sekunden pro Gefecht
    perMaster: 150,       // Gefechte pro Meisterschaftsabzeichen (weniger ist besser)
    perMasterI: 45,
    perMasterII: 15,
    perMasterIII: 8,
    dmgFallback: 1450     // falls keine Panzer-HP bekannt sind
  };

  var HIST_FIELDS = ["battles", "wins", "damage_dealt", "damage_received", "xp", "frags", "spotted", "shots", "hits", "survived_battles"];

  function num(x) { return typeof x === "number" && isFinite(x) ? x : 0; }
  function div(a, b) { return b ? a / b : null; }
  function dayKey(ms) { var d = new Date(ms); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); }

  var CLS_KEYS = ["damage", "damageReceived", "spotted", "frags", "survival", "accuracy", "xp"];

  /** Summen aus der Panzerstatistik: Lebenszeit, HP-bezogene Werte, Schüsse, Richtwerte nach Stufe und Klasse. */
  function aggregateTanks(tankStats, vehicles) {
    var agg = { battles: 0, life: 0, lifeBattles: 0, shots: 0, hpBattles: 0, hpSum: 0, hpReceived: 0, hpDamage: 0,
      clsBattles: 0, cls: {}, typeBattles: {}, tierSum: 0, realBattles: 0, winSum: 0 };
    CLS_KEYS.forEach(function (k) { agg.cls[k] = 0; });
    vehicles = vehicles || {};
    (tankStats || []).forEach(function (t) {
      var a = t.all || {};
      var b = num(a.battles);
      if (!b) return;
      agg.battles += b;
      if (num(t.battle_life_time)) { agg.life += t.battle_life_time; agg.lifeBattles += b; agg.shots += num(a.shots); }
      var v = vehicles[t.tank_id];
      var hp = v && v.hp;
      if (hp) {
        agg.hpBattles += b;
        agg.hpSum += b * hp;
        agg.hpReceived += Math.min(num(a.damage_received), b * hp);
        agg.hpDamage += num(a.damage_dealt);
      }
      var e = v ? Classes.expectTank(t.tank_id, v.tier, v.type) : null;
      if (e) {
        agg.clsBattles += b;
        if (e.real) agg.realBattles += b;
        agg.winSum += b * (e.winRate || BENCH.winRate);
        agg.tierSum += b * v.tier;
        CLS_KEYS.forEach(function (k) { agg.cls[k] += b * e[k]; });
        if (v.type) agg.typeBattles[v.type] = (agg.typeBattles[v.type] || 0) + b;
      }
    });
    return agg;
  }

  /** Klasse mit den meisten Gefechten (oder null). */
  function mainType(agg) {
    var best = null;
    Object.keys((agg && agg.typeBattles) || {}).forEach(function (k) {
      if (!best || agg.typeBattles[k] > agg.typeBattles[best]) best = k;
    });
    return best;
  }

  /**
   * Richtwerte passend zu den gefahrenen Panzern: Schaden, EP, Aufklärung, Abschüsse, Überleben und Treffer
   * hängen von Stufe und Klasse ab und werden nach Gefechten gewichtet. Ohne bekannte Panzer: HP-Faustregel.
   */
  function benchmarks(agg) {
    var b = Object.assign({}, BENCH);
    var avgHp = agg && agg.hpBattles ? agg.hpSum / agg.hpBattles : null;
    b.avgHp = avgHp;
    if (agg && agg.clsBattles) {
      var n = agg.clsBattles;
      b.damage = agg.cls.damage / n;
      b.damageReceived = agg.cls.damageReceived / n;
      b.damageRatio = b.damage / b.damageReceived;
      b.spotted = agg.cls.spotted / n;
      b.frags = agg.cls.frags / n;
      b.survival = agg.cls.survival / n;
      b.accuracy = agg.cls.accuracy / n;
      b.xp = agg.cls.xp / n;
      b.avgTier = agg.tierSum / n;
      b.winRate = agg.winSum / n;
      // Anteil der Gefechte, für die es echte Durchschnittswerte aller Spieler gibt (BlitzStars)
      b.realShare = agg.realBattles / n;
      b.byClass = true;
      b.classShare = {};
      Object.keys(agg.typeBattles).forEach(function (k) { b.classShare[k] = agg.typeBattles[k] / n; });
      b.mainType = mainType(agg);
      return b;
    }
    b.damage = avgHp ? avgHp * BENCH.dmgPerHp : BENCH.dmgFallback;
    b.xp = b.damage * BENCH.xpPerDmg;
    b.damageReceived = b.damage / BENCH.damageRatio;
    return b;
  }

  /** Alle Kennzahlen des Spielers. */
  function metrics(overall, tankStats, vehicles, achievements, createdAt, now) {
    var o = overall || {};
    var battles = num(o.battles);
    if (!battles) return null;
    var agg = aggregateTanks(tankStats, vehicles);
    var ach = achievements || {};
    var years = createdAt ? Math.max((now - createdAt * 1000) / (365.25 * DAY), 0.25) : null;
    var m = {
      battles: battles,
      damageRatio: div(num(o.damage_dealt), num(o.damage_received)),
      damage: o.damage_dealt / battles,
      damageReceived: num(o.damage_received) / battles,
      xp: num(o.xp) / battles,
      dmgPerHit: div(num(o.damage_dealt), num(o.hits)),
      winRate: num(o.wins) / battles,
      battlesPerYear: years ? battles / years : null,
      spotted: num(o.spotted) / battles,
      shots: num(o.shots) / battles,
      rof: agg.life ? agg.shots / (agg.life / 60) : null,
      accuracy: div(num(o.hits), num(o.shots)),
      frags: num(o.frags) / battles,
      survival: num(o.survived_battles) / battles,
      hpLeft: agg.hpBattles ? 1 - agg.hpReceived / agg.hpSum : null,
      lifetime: agg.lifeBattles ? agg.life / agg.lifeBattles : null,
      perMaster: ach.markOfMastery ? battles / ach.markOfMastery : null,
      perMasterI: ach.markOfMasteryI ? battles / ach.markOfMasteryI : null,
      perMasterII: ach.markOfMasteryII ? battles / ach.markOfMasteryII : null,
      perMasterIII: ach.markOfMasteryIII ? battles / ach.markOfMasteryIII : null,
      hasMastery: !!(achievements && Object.keys(achievements).length)
    };
    return { m: m, bench: benchmarks(agg), agg: agg };
  }

  // ---------- Verlauf ----------

  /** Eintrag für den Verlauf: ein Stand pro Tag. */
  function historyEntry(overall, achievements, now, tankStats, vehicles) {
    var s = {};
    HIST_FIELDS.forEach(function (f) { s[f] = num((overall || {})[f]); });
    // Für die Ø-Stufe im Zeitraum: Gefechte mit bekannter Stufe und Summe Stufe × Gefechte
    if (tankStats && vehicles) {
      s.tier_battles = 0; s.tier_sum = 0;
      tankStats.forEach(function (t) {
        var v = vehicles[t.tank_id], b = num(t.all && t.all.battles);
        if (v && v.tier && b) { s.tier_battles += b; s.tier_sum += b * v.tier; }
      });
    }
    return { d: dayKey(now), t: now, s: s };
  }

  /** Fügt den heutigen Stand hinzu (ersetzt einen Eintrag vom selben Tag). */
  function addHistory(history, entry) {
    var h = (history || []).filter(function (e) { return e.d !== entry.d; });
    if (!entry.s.battles) return h;
    h.push(entry);
    h.sort(function (a, b) { return a.t - b.t; });
    return h.slice(-400);
  }

  function statsOf(s) {
    var b = s.battles;
    if (!b) return null;
    return {
      battles: b,
      damageRatio: div(s.damage_dealt, s.damage_received),
      damage: s.damage_dealt / b,
      damageReceived: s.damage_received / b,
      xp: s.xp / b,
      winRate: s.wins / b,
      survival: s.survived_battles / b,
      accuracy: div(s.hits, s.shots),
      spotted: num(s.spotted) / b,
      frags: num(s.frags) / b,
      kd: div(num(s.frags), b - num(s.survived_battles)),
      avgTier: s.tier_battles ? s.tier_sum / s.tier_battles : null
    };
  }

  /** Werte nur aus dem Zeitraum zwischen zwei Verlaufseinträgen. */
  function between(a, b) {
    var d = {};
    HIST_FIELDS.forEach(function (f) { d[f] = b.s[f] - a.s[f]; });
    if (a.s.tier_battles && b.s.tier_battles) { d.tier_battles = b.s.tier_battles - a.s.tier_battles; d.tier_sum = b.s.tier_sum - a.s.tier_sum; }
    var st = statsOf(d);
    if (st) st.days = Math.max(1, Math.round((b.t - a.t) / DAY));
    return st;
  }

  /** Ältester Eintrag, der mindestens `days` Tage vor dem letzten liegt, sonst der älteste überhaupt. */
  function entryBefore(history, days) {
    var last = history[history.length - 1];
    var target = last.t - days * DAY;
    var pick = null;
    for (var i = history.length - 2; i >= 0; i--) {
      pick = history[i];
      if (history[i].t <= target) break;
    }
    return pick;
  }

  /** Zahlenreihe für ein Diagramm: Karrierewert an jedem gespeicherten Tag. */
  function series(history, key) {
    return (history || []).map(function (e) {
      var st = statsOf(e.s);
      return { t: e.t, v: st ? st[key] : null };
    }).filter(function (p) { return p.v !== null && p.v !== undefined; });
  }

  /** Vergleich kurzer Zeitraum (7 Tage) mit längerem (30 Tage). Null, wenn zu wenig Daten. */
  function trend(history) {
    if (!history || history.length < 2) return null;
    var last = history[history.length - 1];
    var shortE = entryBefore(history, 7);
    var longE = entryBefore(history, 30);
    var shortS = shortE ? between(shortE, last) : null;
    var longS = longE ? between(longE, last) : null;
    if (!shortS || shortS.battles < 3) return { tooFew: true, battles: shortS ? shortS.battles : 0 };
    return { short: shortS, long: longS && longS.days > shortS.days ? longS : null };
  }

  /** Vergleich mit dem letzten Besuch an einem früheren Tag. */
  function progress(history) {
    if (!history || history.length < 2) return null;
    var last = history[history.length - 1];
    var prev = history[history.length - 2];
    var a = statsOf(prev.s), b = statsOf(last.s);
    if (!a || !b) return null;
    return { since: prev.t, days: Math.max(1, Math.round((last.t - prev.t) / DAY)), before: a, now: b, newBattles: b.battles - a.battles };
  }

  // ---------- Letzte Gefechte (aus den von der App erkannten Runden) ----------

  /**
   * Die letzten `limit` Gefechte aus den erkannten Runden, älteste zuerst.
   * Zusammengefasste Einträge (mehrere Runden zwischen zwei Prüfungen) bleiben ein Punkt mit Durchschnittswerten.
   */
  function lastRounds(records, vehicles, limit) {
    limit = limit || 50;
    vehicles = vehicles || {};
    var out = [], total = 0;
    (records || []).slice().sort(function (a, b) { return b.time - a.time; }).some(function (r) {
      var d = r.delta || {};
      var n = d.battles || 0;
      if (n <= 0) return false;
      var v = vehicles[r.tank_id] || {};
      out.push({
        t: r.time, n: n, name: v.name || ("Panzer #" + r.tank_id),
        damage: d.damage_dealt / n,
        damageReceived: d.damage_received / n,
        damageRatio: d.damage_received ? Math.min(d.damage_dealt / d.damage_received, 5) : (d.damage_dealt ? 5 : 0),
        xp: d.xp / n,
        winRate: d.wins / n
      });
      total += n;
      return total >= limit;
    });
    out.reverse();
    var count = 0, wins = 0;
    out.forEach(function (p) { count += p.n; wins += p.winRate * p.n; p.idx = count; p.runningWin = wins / count; });
    return out;
  }

  // ---------- Panzer und Stufen ----------

  function vehicleInsights(tankStats, vehicles, minBattles) {
    minBattles = minBattles || 20;
    vehicles = vehicles || {};
    var tanks = [];
    var tiers = {};
    (tankStats || []).forEach(function (t) {
      var a = t.all || {};
      var v = vehicles[t.tank_id];
      if (!v || !v.hp || !a.battles) return;
      var tr = tiers[v.tier] = tiers[v.tier] || { tier: v.tier, battles: 0, wins: 0, dmg: 0, hp: 0 };
      tr.battles += a.battles; tr.wins += num(a.wins); tr.dmg += num(a.damage_dealt); tr.hp += a.battles * v.hp;
      if (a.battles < minBattles) return;
      tanks.push({
        tank_id: t.tank_id, name: v.name, tier: v.tier, type: v.type, battles: a.battles,
        winRate: num(a.wins) / a.battles,
        damage: a.damage_dealt / a.battles,
        perHp: a.damage_dealt / a.battles / v.hp
      });
    });
    tanks.sort(function (x, y) { return y.perHp - x.perHp; });
    var tierList = Object.keys(tiers).map(function (k) {
      var x = tiers[k];
      return { tier: x.tier, battles: x.battles, winRate: x.wins / x.battles, perHp: x.dmg / x.hp };
    }).filter(function (x) { return x.battles >= minBattles; });
    tierList.sort(function (x, y) { return (y.winRate + y.perHp / 4) - (x.winRate + x.perHp / 4); });
    var n = Math.min(2, Math.floor(tanks.length / 2));
    var tn = Math.min(2, Math.floor(tierList.length / 2));
    return {
      best: tanks.slice(0, n),
      worst: n ? tanks.slice(-n).reverse() : [],
      bestTiers: tierList.slice(0, tn),
      worstTiers: tn ? tierList.slice(-tn).reverse() : [],
      tiers: tierList.slice().sort(function (x, y) { return x.tier - y.tier; }),
      count: tanks.length
    };
  }

  // ---------- Vergleich mit allen Spielern je Panzer (BlitzStars) ----------

  /**
   * Deine Panzer neben dem Durchschnitt aller Spieler auf genau diesem Panzer, mit Perzentil
   * ("besser als X % der Spieler"). Jeder gespielte Panzer bekommt eine Zeile, auch wenn Wargaming
   * ihn nicht kennt (Name dann von BlitzKit oder "Panzer #ID") oder BlitzStars keine Werte hat (dann "–").
   * Perzentile erst ab minBattles Gefechten. few: BlitzStars hat weniger als TankAvg.MIN_PLAYERS Spieler.
   * overall: nach Gefechten gewichtete Perzentile über die Panzer mit sicheren Werten.
   */
  function tankCompare(tankStats, vehicles, minBattles) {
    var TA = TankAvg;
    minBattles = minBattles || 10;
    vehicles = vehicles || {};
    var rows = [], sum = { b: 0, dmg: 0, wr: 0, nd: 0, nw: 0 }, missing = 0, few = 0, rated = 0;
    if (!TA || !TA.info()) return null;
    (tankStats || []).forEach(function (t) {
      var a = t.all || {}, n = num(a.battles);
      if (!n) return;
      var v = vehicles[t.tank_id] || {};
      var e = TA.expect(t.tank_id, v.tier, v.type, 1);
      var dmg = num(a.damage_dealt) / n, wr = num(a.wins) / n;
      var enough = n >= minBattles;
      var row = {
        tank_id: t.tank_id, name: v.name || ("Panzer #" + t.tank_id), tier: v.tier || null, type: v.type || null, battles: n,
        damage: dmg, avgDamage: e ? e.damage : null, dmgPct: e && enough ? TA.percentile(t.tank_id, "dmg", dmg, 1) : null,
        winRate: wr, avgWinRate: e ? e.winRate : null, wrPct: e && enough ? TA.percentile(t.tank_id, "wr", wr, 1) : null,
        players: e ? e.players : 0, few: !!e && e.players < TA.MIN_PLAYERS, noData: !e
      };
      rows.push(row);
      if (!e) { missing++; return; }
      if (row.few) { few++; return; }   // kleine Stichprobe: anzeigen, aber nicht in den Gesamtwert
      if (!enough) return;
      rated++;
      sum.b += n;
      if (row.dmgPct !== null) { sum.dmg += n * row.dmgPct; sum.nd += n; }
      if (row.wrPct !== null) { sum.wr += n * row.wrPct; sum.nw += n; }
    });
    rows.sort(function (x, y) { return y.battles - x.battles; });
    return {
      rows: rows,
      missing: missing,
      few: few,
      rated: rated,
      battles: sum.b,
      dmgPct: sum.nd ? sum.dmg / sum.nd : null,
      wrPct: sum.nw ? sum.wr / sum.nw : null,
      info: TA.info()
    };
  }

  // ---------- Zeiträume (30 / 60 / 90 Tage) ----------

  var PERIOD_KEYS = ["winRate", "avgTier", "damage", "damageRatio", "kd", "spotted", "survival", "accuracy", "xp", "battles"];

  /**
   * Werte der letzten N Tage aus dem gespeicherten Tagesverlauf und ihre Abweichung vom Gesamtschnitt.
   * Wargaming liefert keinen Verlauf: Ein Zeitraum ist nur verfügbar, soweit die App Stände gespeichert hat.
   * Reicht der Verlauf noch nicht N Tage zurück, wird für den ersten solchen Zeitraum der älteste Stand
   * genutzt (partial = true, days = tatsächliche Tage); die längeren Zeiträume bleiben leer.
   */
  function periods(history, list) {
    list = list || [30, 60, 90];
    var h = history || [];
    var out = { columns: [], overall: null, oldest: null, spanDays: 0 };
    if (!h.length) return out;
    var last = h[h.length - 1];
    out.overall = statsOf(last.s);
    out.oldest = h[0].t;
    out.spanDays = Math.round((last.t - h[0].t) / DAY);
    var usedPartial = false;
    list.forEach(function (days) {
      var col = { days: days, stats: null, partial: false, realDays: 0 };
      if (h.length >= 2) {
        var target = last.t - days * DAY + DAY / 2; // halber Tag Toleranz für die Uhrzeit
        var pick = null;
        for (var i = h.length - 2; i >= 0; i--) { if (h[i].t <= target) { pick = h[i]; break; } }
        if (!pick && !usedPartial && out.spanDays >= 1) { pick = h[0]; col.partial = true; usedPartial = true; }
        if (pick) {
          var st = between(pick, last);
          if (st && st.battles > 0) { col.stats = st; col.realDays = st.days; }
        }
      }
      out.columns.push(col);
    });
    return out;
  }

  // ---------- Werte nach Stufe, Nation, Typ ----------

  var GROUP_FIELDS = ["battles", "wins", "losses", "damage_dealt", "damage_received", "frags", "spotted", "survived_battles", "hits", "shots", "xp"];

  /**
   * Fasst die Panzerstatistik nach Stufe, Nation oder Typ zusammen.
   * Panzer, die Wargaming nicht in der Panzerliste führt, landen in „Unbekannt“.
   * Jede Gruppe bekommt den Richtwert für Stufe und Klasse ihrer Panzer (nach Gefechten gewichtet).
   */
  function groupStats(tankStats, vehicles, by) {
    vehicles = vehicles || {};
    var groups = {};
    (tankStats || []).forEach(function (t) {
      var a = t.all || {};
      var b = num(a.battles);
      if (!b) return;
      var v = vehicles[t.tank_id];
      var key;
      if (!v) key = "?";
      else if (by === "tier") key = v.tier ? String(v.tier) : "?";
      else if (by === "nation") key = v.nation || "?";
      else key = v.type || "?";
      var g = groups[key] = groups[key] || { key: key, tanks: 0, sum: {}, exp: { battles: 0, damage: 0, spotted: 0, survival: 0, damageReceived: 0 } };
      g.tanks++;
      GROUP_FIELDS.forEach(function (f) { g.sum[f] = (g.sum[f] || 0) + num(a[f]); });
      var e = v ? Classes.expectTank(t.tank_id, v.tier, v.type) : null;
      if (e) {
        g.exp.battles += b;
        ["damage", "spotted", "survival", "damageReceived"].forEach(function (k) { g.exp[k] += b * e[k]; });
      }
    });
    var hasFrags = false;
    var list = Object.keys(groups).map(function (k) {
      var g = groups[k], s = g.sum, n = s.battles;
      if (s.frags) hasFrags = true;
      var deaths = n - s.survived_battles;
      var bench = g.exp.battles ? {
        damage: g.exp.damage / g.exp.battles,
        spotted: g.exp.spotted / g.exp.battles,
        survival: g.exp.survival / g.exp.battles,
        damageRatio: g.exp.damage / g.exp.damageReceived
      } : null;
      return {
        key: k, unknown: k === "?", tanks: g.tanks, battles: n, wins: s.wins, losses: s.losses,
        draws: Math.max(0, n - s.wins - s.losses),
        winRate: s.wins / n,
        damage: s.damage_dealt / n,
        damageRatio: div(s.damage_dealt, s.damage_received),
        kd: s.frags ? div(s.frags, deaths) : null,
        frags: s.frags ? s.frags / n : null,
        hits: s.hits / n,
        spotted: s.spotted / n,
        accuracy: div(s.hits, s.shots),
        survival: s.survived_battles / n,
        xp: s.xp / n,
        bench: bench
      };
    });
    var TYPE_ORDER = { lightTank: 1, mediumTank: 2, heavyTank: 3, "AT-SPG": 4 };
    list.sort(function (x, y) {
      if (x.unknown !== y.unknown) return x.unknown ? 1 : -1;
      if (by === "tier") return Number(x.key) - Number(y.key);
      if (by === "type") return (TYPE_ORDER[x.key] || 9) - (TYPE_ORDER[y.key] || 9);
      return y.battles - x.battles;
    });
    return { by: by, groups: list, hasFrags: hasFrags };
  }

  // ---------- Stufe × Typ: die einzige Ebene, auf der Richtwerte verglichen werden ----------

  var AREA_LABEL = { damage: "Schaden", spotted: "Aufklärung", survival: "Überleben", received: "Schaden erhalten" };

  /**
   * Deine Werte je Kombination aus Typ und Stufe, jeweils mit dem Richtwert genau dieser Kombination.
   * Werte über mehrere Stufen oder Typen werden nie mit einem Richtwert verglichen (Mischwerte sagen nichts aus).
   */
  var CELL_EXP = ["damage", "damageReceived", "spotted", "frags", "survival", "accuracy", "xp"];

  function cells(tankStats, vehicles, minBattles) {
    minBattles = minBattles || 10;
    vehicles = vehicles || {};
    var map = {};
    (tankStats || []).forEach(function (t) {
      var a = t.all || {}, n = num(a.battles), v = vehicles[t.tank_id];
      if (!n || !v || !v.tier || !Classes.ROLE[v.type]) return;
      var k = v.type + ":" + v.tier;
      var c = map[k] = map[k] || { type: v.type, tier: v.tier, battles: 0, wins: 0, dmg: 0, rec: 0, spotted: 0, survived: 0, exp: {}, real: 0 };
      // Richtwert je Panzer (echte Durchschnittswerte, falls vorhanden), nach Gefechten gewichtet
      var e = Classes.expectTank(t.tank_id, v.tier, v.type);
      if (e.real) c.real += n;
      CELL_EXP.forEach(function (f) { c.exp[f] = (c.exp[f] || 0) + n * (e[f] || 0); });
      c.battles += n; c.wins += num(a.wins); c.dmg += num(a.damage_dealt); c.rec += num(a.damage_received);
      c.spotted += num(a.spotted); c.survived += num(a.survived_battles);
    });
    return Object.keys(map).map(function (k) {
      var c = map[k], n = c.battles, e = { tier: c.tier, type: c.type, real: c.real / n };
      CELL_EXP.forEach(function (f) { e[f] = c.exp[f] / n; });
      e.damageRatio = e.damageReceived ? e.damage / e.damageReceived : null;
      var damage = c.dmg / n;
      return {
        type: c.type, tier: c.tier, battles: n, winRate: c.wins / n,
        damage: damage, spotted: c.spotted / n, survival: c.survived / n, damageRatio: div(c.dmg, c.rec),
        bench: e,
        target: damage < e.damage ? e.damage : damage * 1.05
      };
    }).filter(function (c) { return c.battles >= minBattles; }).sort(function (x, y) { return x.tier - y.tier; });
  }

  /**
   * Größte Schwachstelle: die Kombination aus Typ, Stufe und Bereich, in der dir über alle Gefechte am
   * meisten fehlt (relativer Rückstand × Gefechte). Aufklärung zählt nur bei Leichten und Mittleren.
   * only: optional Liste von Bereichen.
   */
  function weakestCell(cs, only) {
    var best = null;
    (cs || []).forEach(function (c) {
      var cand = [
        ["damage", c.damage, c.bench.damage, 1],
        ["survival", c.survival, c.bench.survival, 0.7]
      ];
      if (c.type === "lightTank") cand.push(["spotted", c.spotted, c.bench.spotted, 1.2]);
      if (c.type === "mediumTank") cand.push(["spotted", c.spotted, c.bench.spotted, 0.5]);
      cand.forEach(function (x) {
        if (only && only.indexOf(x[0]) < 0) return;
        var gap = 1 - x[1] / x[2];
        if (gap < 0.03) return;
        var score = gap * x[3] * c.battles;
        if (!best || score > best.score) best = { type: c.type, tier: c.tier, battles: c.battles, area: x[0], label: AREA_LABEL[x[0]], value: x[1], bench: x[2], real: c.bench.real, gap: gap, score: score };
      });
    });
    return best;
  }

  /**
   * Woran liegt es auf einer Stufe mit schwacher Siegquote? Nimmt den Typ, mit dem du dort am meisten Siege
   * liegen lässt (Rückstand auf den Siege-Richtwert × Gefechte), und darin den größten Rückstand (weak, sonst null).
   * Null, wenn auf der Stufe kein Typ darunter liegt.
   */
  function tierProblem(cs, tier) {
    var best = null, most = 0;
    (cs || []).forEach(function (c) {
      if (c.tier !== tier) return;
      var lost = (BENCH.winRate - c.winRate) * c.battles;
      if (lost > most) { best = c; most = lost; }
    });
    return best ? { cell: best, weak: weakestCell([best]) } : null;
  }

  /**
   * Größte Stärke: Kombination aus Typ, Stufe und Bereich, in der du über alle Gefechte am weitesten
   * über dem Richtwert liegst (relativer Vorsprung × Gefechte). Gegenstück zu weakestCell.
   */
  function strongestCell(cs, only) {
    var best = null;
    (cs || []).forEach(function (c) {
      var cand = [["damage", c.damage, c.bench.damage, 1], ["survival", c.survival, c.bench.survival, 0.7]];
      if (c.type === "lightTank") cand.push(["spotted", c.spotted, c.bench.spotted, 1.2]);
      if (c.type === "mediumTank") cand.push(["spotted", c.spotted, c.bench.spotted, 0.5]);
      cand.forEach(function (x) {
        if (only && only.indexOf(x[0]) < 0) return;
        var lead = x[1] / x[2] - 1;
        if (lead < 0.03) return;
        var score = lead * x[3] * c.battles;
        if (!best || score > best.score) best = { type: c.type, tier: c.tier, battles: c.battles, area: x[0], label: AREA_LABEL[x[0]], value: x[1], bench: x[2], real: c.bench.real, lead: lead, score: score };
      });
    });
    return best;
  }

  /** "1.612 Schaden, Richtwert 1.375" für eine Zelle aus weakestCell/strongestCell. */
  function cellValues(w) {
    var val = w.area === "survival" ? Math.round(w.value * 100) + " % überlebt" : (w.area === "spotted" ? fmt2(w.value) + " aufgeklärt" : fmt0(w.value) + " Schaden");
    var ref = w.area === "survival" ? Math.round(w.bench * 100) + " %" : (w.area === "spotted" ? fmt2(w.bench) : fmt0(w.bench));
    return val + ", " + refWord(w.real) + " " + ref;
  }

  /** Echte Werte (BlitzStars) überwiegen → "Ø aller Spieler", sonst "Richtwert". */
  function refWord(real) { return real > 0.5 ? "Ø aller Spieler" : "Richtwert"; }

  /**
   * Hinweise je Panzerklasse (ab 30 Gefechten): Tabelle je Stufe mit eigenem Richtwert, die größte
   * Schwachstelle innerhalb der Klasse und konkrete Handlungen aus dem Klassen-Leitfaden.
   */
  function classTips(tankStats, vehicles) {
    var all = cells(tankStats, vehicles, 10);
    var byType = {};
    all.forEach(function (c) { (byType[c.type] = byType[c.type] || []).push(c); });
    var tips = [];
    Classes.TYPES.forEach(function (type) {
      var cs = byType[type];
      if (!cs) return;
      var battles = cs.reduce(function (s, c) { return s + c.battles; }, 0);
      if (battles < 30) return;
      var w = weakestCell(cs);
      var g = strongestCell(cs);
      var role = Classes.ROLE[type];
      var head, st;
      // Zuerst das Gute, konkret mit Typ, Stufe und Zahlen
      var good = g ? g.label + " auf Stufe " + Classes.ROMAN[g.tier] + ": " + cellValues(g) + ", " + Math.round(g.lead * 100) + " % darüber." : null;
      if (w) {
        head = role.job + " Deine größte Baustelle: " + w.label + " auf Stufe " + Classes.ROMAN[w.tier] + " (" + cellValues(w) + ").";
        st = Classes.steps(type, w.area, 3);
      } else {
        head = role.job + " Auf keiner Stufe liegst du deutlich unter " + (cs.some(function (c) { return c.bench.real > 0.5; }) ? "dem Schnitt aller Spieler" : "dem Richtwert") + ". So holst du noch mehr raus:";
        st = Classes.steps(type, "damage", 2).concat(Classes.steps(type, "winRate", 1));
      }
      tips.push({ type: type, battles: battles, bad: !!w, weak: w, strong: g, good: good, text: head, steps: st, tiers: cs });
    });
    return tips;
  }

  function fmt0(x) { return Math.round(x).toLocaleString("de-DE"); }
  function fmt2(x) { return x.toLocaleString("de-DE", { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }

  // ---------- Einschätzung ----------

  // Für jede Kennzahl: Verhältnis zum Richtwert, so gedreht, dass > 1 immer "besser" heißt.
  function ratios(m, b) {
    function r(v, ref, lowerBetter) { if (v === null || v === undefined || !ref) return null; return lowerBetter ? ref / v : v / ref; }
    return {
      damage: r(m.damage, b.damage),
      received: r(m.damageReceived, b.damageReceived, true),
      winRate: r(m.winRate, b.winRate),
      spotted: r(m.spotted, b.spotted),
      accuracy: r(m.accuracy, b.accuracy),
      frags: r(m.frags, b.frags),
      survival: r(m.survival, b.survival),
      hpLeft: r(m.hpLeft, b.hpLeft),
      rof: r(m.rof, b.rof),
      shots: r(m.shots, b.shots)
    };
  }

  var AREA = {
    damage: "Schaden verursacht", received: "Schaden erhalten", winRate: "Siegquote", spotted: "Aufklärung", accuracy: "Trefferquote",
    frags: "Abschüsse", survival: "Überleben", hpLeft: "Rest-HP", rof: "Feuerrate", shots: "Schüsse"
  };

  // Anweisungen: was konkret zu tun ist, im Befehlston.
  var AREA_TIP = {
    damage: "Schieß nie mehr auf die stärkste Panzerung. Ziel vor jedem Schuss auf eine Schwachstelle (Wanne unten, Kommandantenkuppel, Seite). Ist keine frei, warte oder wechsle das Ziel.",
    received: "Hör auf, offen zu stehen. Fahr nur mit geladener Kanone raus, schieß und fahr sofort zurück. Zeig dabei nur die Front, nie die Seite.",
    winRate: "Schau alle 10 Sekunden auf die Minikarte. Fahr dorthin, wo dein Team in Unterzahl ist, nicht dorthin, wo am meisten los ist. Verteidige die Basis, wenn sie eingenommen wird.",
    spotted: "Fahr in den ersten 30 Sekunden an eine Ecke mit Blick auf die Gegnerrouten, mach sie sichtbar und zieh dich zurück. Steh nicht hinter Teamkollegen, die schon alles sehen.",
    accuracy: "Schieß nie aus der Fahrt. Bleib stehen, warte, bis das Zielkreuz ganz klein ist, dann erst abdrücken. Ein Schuss weniger ist besser als ein Fehlschuss.",
    frags: "Schieß immer zuerst auf den Gegner mit den wenigsten HP in deiner Reichweite. Lass angeschlagene Gegner nicht entkommen, um auf einen vollen zu schießen.",
    survival: "Geh in den ersten 2 Minuten nie als Erster um eine Ecke. Zieh dich zurück, sobald du unter 30 % HP bist, und spiel ab dann nur noch aus sicherer Deckung.",
    hpLeft: "Tausch keine HP, wenn es nichts bringt. Nimm nur Schaden, wenn du dafür sicher selbst triffst oder einen Gegner erledigst.",
    rof: "Steh bereit, sobald deine Kanone geladen ist. Plane die Nachladezeit: zurück in Deckung, Position halten, und genau zum Laden-fertig wieder raus.",
    shots: "Sei schneller im Kampf. Fahr nach dem Spawn ohne Umwege zu deiner Position und bleib in Schussweite, statt hinten zu warten."
  };

  /** Anweisung zu einem Bereich, ergänzt um die Rolle der Klasse, die du am meisten fährst. */
  function areaTip(key, b) {
    var st = Classes.steps(b && b.mainType, key, 2);
    return st.length ? st.join(" ") : (AREA_TIP[key] || "");
  }

  function classify(m, b) {
    var r = ratios(m, b);
    function g(k) { return r[k] === null ? 1 : r[k]; }
    var title, text;
    if (g("damage") >= 1.1 && g("survival") < 0.95) {
      title = "Draufgänger mit Biss";
      text = "Du machst Schaden, wirfst aber zu oft dein Leben weg. Jeder frühe Tod kostet dich den Schaden der restlichen Minuten. Deine Aufgabe: überleb länger, ohne weniger zu schießen.";
    } else if (g("damage") >= 1.1) {
      title = "Kühler Taktiker";
      text = "Schaden und Überleben stimmen. Jetzt entscheidet, ob du Gefechte drehst: Deine Aufgabe ist, deinen Schaden dort zu machen, wo das Gefecht entschieden wird, nicht dort, wo es sicher ist.";
    } else if (g("spotted") >= 1.1 && g("survival") >= 1) {
      title = "Wachsames Auge";
      text = "Du klärst auf und überlebst, aber dein eigener Schaden ist zu gering. Aufklären allein gewinnt keine Gefechte. Deine Aufgabe: Schieß selbst auf die Gegner, die du aufdeckst.";
    } else if (g("accuracy") >= 1.03 && g("rof") < 0.95) {
      title = "Geduldiger Schütze";
      text = "Du triffst gut, schießt aber zu selten. Jede Nachladung, die du nicht nutzt, ist verschenkter Schaden. Deine Aufgabe: mehr Schüsse pro Minute.";
    } else if (g("survival") >= 1.05 && g("damage") < 0.95) {
      title = "Vorsichtiger Beobachter";
      text = "Du überlebst, weil du dich raushältst. Das bringt deinem Team wenig. Deine Aufgabe: früher eingreifen und Schaden machen, solange deine HP noch etwas wert sind.";
    } else if (g("damage") < 0.9 && g("survival") < 0.95) {
      title = "Ungestümer Stürmer";
      text = "Du stirbst früh und machst dabei zu wenig Schaden. Das ist die größte Baustelle. Deine Aufgabe: Positionen halten statt vorpreschen, erst schießen, dann bewegen.";
    } else {
      title = "Solider Allrounder";
      text = "Du bist Durchschnitt, ohne klare Stärke. Durchschnitt gewinnt keine Gefechte. Deine Aufgabe: Nimm dir die Baustelle unten vor und arbeite 50 Gefechte nur daran.";
    }
    var keys = Object.keys(r).filter(function (k) { return r[k] !== null; });
    keys.sort(function (x, y) { return r[x] - r[y]; });
    var weakest = keys[0], strongest = keys[keys.length - 1];
    return {
      title: title,
      text: text,
      weakest: weakest ? { key: weakest, label: AREA[weakest], ratio: r[weakest], tip: areaTip(weakest, b) } : null,
      strongest: strongest ? { key: strongest, label: AREA[strongest], ratio: r[strongest] } : null,
      ratios: r
    };
  }

  var api = {
    refWord: refWord,
    BENCH: BENCH, DAY: DAY, AREA: AREA, AREA_TIP: AREA_TIP, areaTip: areaTip, tierProblem: tierProblem,
    aggregateTanks: aggregateTanks, benchmarks: benchmarks, metrics: metrics,
    historyEntry: historyEntry, lastRounds: lastRounds, addHistory: addHistory, series: series, between: between,
    trend: trend, progress: progress, vehicleInsights: vehicleInsights, ratios: ratios, classify: classify,
    dayKey: dayKey, mainType: mainType, periods: periods, PERIOD_KEYS: PERIOD_KEYS, groupStats: groupStats, classTips: classTips, cells: cells, tankCompare: tankCompare, weakestCell: weakestCell, strongestCell: strongestCell
  };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.Profile = api;
})(this);
