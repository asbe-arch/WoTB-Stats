/*
 * Spielerprofil: Kennzahlen, Vergleich mit Server-Richtwerten, Verlauf, Einschätzung und Tipps.
 * Reine Funktionen ohne DOM, damit sie im Browser und in Node (Tests) laufen.
 */
(function (root) {
  "use strict";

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

  /** Summen aus der Panzerstatistik: Lebenszeit, HP-bezogene Werte, Schüsse. */
  function aggregateTanks(tankStats, vehicles) {
    var agg = { battles: 0, life: 0, lifeBattles: 0, shots: 0, hpBattles: 0, hpSum: 0, hpReceived: 0, hpDamage: 0 };
    vehicles = vehicles || {};
    (tankStats || []).forEach(function (t) {
      var a = t.all || {};
      var b = num(a.battles);
      if (!b) return;
      agg.battles += b;
      if (num(t.battle_life_time)) { agg.life += t.battle_life_time; agg.lifeBattles += b; agg.shots += num(a.shots); }
      var hp = vehicles[t.tank_id] && vehicles[t.tank_id].hp;
      if (hp) {
        agg.hpBattles += b;
        agg.hpSum += b * hp;
        agg.hpReceived += Math.min(num(a.damage_received), b * hp);
        agg.hpDamage += num(a.damage_dealt);
      }
    });
    return agg;
  }

  /** Richtwerte, Schaden und EP passend zu den gefahrenen Panzern (Stufe, Klasse). */
  function benchmarks(agg) {
    var b = Object.assign({}, BENCH);
    var avgHp = agg && agg.hpBattles ? agg.hpSum / agg.hpBattles : null;
    b.damage = avgHp ? avgHp * BENCH.dmgPerHp : BENCH.dmgFallback;
    b.xp = b.damage * BENCH.xpPerDmg;
    b.damageReceived = b.damage / BENCH.damageRatio;
    b.avgHp = avgHp;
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
  function historyEntry(overall, achievements, now) {
    var s = {};
    HIST_FIELDS.forEach(function (f) { s[f] = num((overall || {})[f]); });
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
      accuracy: div(s.hits, s.shots)
    };
  }

  /** Werte nur aus dem Zeitraum zwischen zwei Verlaufseinträgen. */
  function between(a, b) {
    var d = {};
    HIST_FIELDS.forEach(function (f) { d[f] = b.s[f] - a.s[f]; });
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

  var AREA_TIP = {
    damage: "Such dir vor jedem Schuss eine Schwachstelle oder eine Flanke. Ein sauberer Durchschlag bringt mehr als drei Abpraller.",
    received: "Du steckst viel ein. Zeig dem Gegner nur deine starke Panzerung oder bleib nach dem Schuss in Deckung, bis du wieder geladen hast.",
    winRate: "Achte mehr auf die Karte als auf den eigenen Schaden: Wo steht dein Team zu dünn? Dort hilfst du am meisten.",
    spotted: "Fahr am Anfang kurz an eine Ecke mit gutem Blick und zieh dich wieder zurück. Früh aufgeklärte Gegner gewinnen Gefechte.",
    accuracy: "Warte nach dem Bewegen einen Moment, bis das Zielkreuz klein ist. Lieber ein Schuss weniger, dafür ein Treffer mehr.",
    frags: "Schieß bevorzugt auf Gegner, die schon angeschlagen sind. Ein Abschuss nimmt dem Gegner sofort Feuerkraft.",
    survival: "Zeig dich nur, wenn deine Kanone geladen ist, und geh nach dem Schuss wieder in Deckung.",
    hpLeft: "Nimm weniger Schaden für dein Team, wenn es nichts bringt. Deine HP sind am Ende des Gefechts oft entscheidend.",
    rof: "Nutz deine Nachladezeit: Steh bereit, sobald die Kanone geladen ist, statt lange herumzufahren.",
    shots: "Bleib länger im Kampf aktiv. Wer mehr Gelegenheiten zum Schießen hat, macht auch mehr Schaden."
  };

  function classify(m, b) {
    var r = ratios(m, b);
    function g(k) { return r[k] === null ? 1 : r[k]; }
    var title, text;
    if (g("damage") >= 1.1 && g("survival") < 0.95) {
      title = "Draufgänger mit Biss";
      text = "Du teilst ordentlich aus und suchst den Kampf. Dafür bist du oft früh weg. Etwas mehr Geduld würde dir noch mehr Schaden pro Gefecht bringen.";
    } else if (g("damage") >= 1.1) {
      title = "Kühler Taktiker";
      text = "Du machst viel Schaden und bleibst dabei lange am Leben. Du wählst deine Momente gut, das ist die stärkste Mischung im Spiel.";
    } else if (g("spotted") >= 1.1 && g("survival") >= 1) {
      title = "Wachsames Auge";
      text = "Du bist viel unterwegs, klärst zuverlässig auf und überlebst oft. Dein Team profitiert davon, beim eigenen Schaden ist aber noch Luft.";
    } else if (g("accuracy") >= 1.03 && g("rof") < 0.95) {
      title = "Geduldiger Schütze";
      text = "Du zielst sorgfältig und triffst gut, schießt aber eher selten. Mehr Gelegenheiten zum Schießen würden deinen Schaden direkt erhöhen.";
    } else if (g("survival") >= 1.05 && g("damage") < 0.95) {
      title = "Vorsichtiger Beobachter";
      text = "Du überlebst oft, hältst dich aber zurück. Wenn du dich öfter traust, im richtigen Moment nach vorne zu gehen, steigt dein Einfluss aufs Gefecht.";
    } else if (g("damage") < 0.9 && g("survival") < 0.95) {
      title = "Ungestümer Stürmer";
      text = "Du gehst schnell nach vorne, kommst aber oft nicht dazu, deinen Schaden zu machen. Wähle deine Angriffe bewusster, dann bleibst du länger im Spiel.";
    } else {
      title = "Solider Allrounder";
      text = "Deine Werte liegen nah am Server-Richtwert, ohne große Ausreißer. Eine gute Basis, um gezielt an einer Stelle zuzulegen.";
    }
    var keys = Object.keys(r).filter(function (k) { return r[k] !== null; });
    keys.sort(function (x, y) { return r[x] - r[y]; });
    var weakest = keys[0], strongest = keys[keys.length - 1];
    return {
      title: title,
      text: text,
      weakest: weakest ? { key: weakest, label: AREA[weakest], ratio: r[weakest], tip: AREA_TIP[weakest] } : null,
      strongest: strongest ? { key: strongest, label: AREA[strongest], ratio: r[strongest] } : null,
      ratios: r
    };
  }

  var api = {
    BENCH: BENCH, DAY: DAY, AREA: AREA, AREA_TIP: AREA_TIP,
    aggregateTanks: aggregateTanks, benchmarks: benchmarks, metrics: metrics,
    historyEntry: historyEntry, lastRounds: lastRounds, addHistory: addHistory, series: series, between: between,
    trend: trend, progress: progress, vehicleInsights: vehicleInsights, ratios: ratios, classify: classify,
    dayKey: dayKey
  };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.Profile = api;
})(this);
