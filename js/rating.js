/*
 * Bewertungslogik für WoT-Blitz-Runden.
 * Reine Funktionen ohne DOM, damit sie im Browser und in Node (Tests) laufen.
 */
(function (root) {
  "use strict";

  var STAT_FIELDS = [
    "battles", "wins", "losses", "damage_dealt", "damage_received", "frags",
    "spotted", "survived_battles", "win_and_survived", "hits", "shots", "xp",
    "capture_points", "dropped_capture_points"
  ];

  // Ab so vielen Gefechten auf einem Panzer nehmen wir deinen eigenen Schnitt als Maßstab.
  var MIN_CAREER_BATTLES = 10;

  /** Differenz zweier "all"-Statistikobjekte (neu - alt). */
  function diffStats(oldAll, newAll) {
    var d = {};
    oldAll = oldAll || {};
    STAT_FIELDS.forEach(function (f) {
      d[f] = (newAll[f] || 0) - (oldAll[f] || 0);
    });
    return d;
  }

  /** Durchschnittswerte pro Gefecht aus einem "all"-Objekt. */
  function averages(all) {
    var b = (all && all.battles) || 0;
    if (!b) return null;
    return {
      battles: b,
      damage: all.damage_dealt / b,
      damageReceived: all.damage_received / b,
      frags: all.frags / b,
      spotted: all.spotted / b,
      winRate: all.wins / b,
      survival: all.survived_battles / b,
      hitRate: all.shots ? all.hits / all.shots : 0,
      xp: all.xp / b
    };
  }

  /**
   * Vergleichswerte für einen Panzer:
   * - mit >= 10 Gefechten: dein eigener Karriere-Schnitt auf dem Panzer
   * - sonst: Faustregel aus der HP des Panzers (1x eigene HP Schaden ist solide)
   */
  function reference(careerAll, tankHp) {
    var avg = averages(careerAll);
    if (avg && avg.battles >= MIN_CAREER_BATTLES) {
      return {
        source: "career",
        damage: Math.max(avg.damage, 1),
        frags: Math.max(avg.frags, 0.3),
        spotted: Math.max(avg.spotted, 0.3),
        hitRate: avg.hitRate || 0.75,
        damageReceived: Math.max(avg.damageReceived, 1),
        battles: avg.battles
      };
    }
    return {
      source: "hp",
      damage: Math.max(tankHp || 1000, 1),
      frags: 0.8,
      spotted: 0.8,
      hitRate: 0.75,
      damageReceived: Math.max((tankHp || 1000) * 0.8, 1),
      battles: avg ? avg.battles : 0
    };
  }

  function clamp(x, lo, hi) { return Math.max(lo, Math.min(hi, x)); }

  // 0.5 = genau auf dem Vergleichswert, 1.0 = doppelt so gut (gedeckelt).
  function rel(value, ref) {
    if (!ref) return 0.5;
    return clamp(value / ref, 0, 2) / 2;
  }

  var WEIGHTS = { damage: 0.45, frags: 0.15, spotted: 0.07, hitRate: 0.08, win: 0.15, survival: 0.10 };

  /**
   * Bewertet eine Runde (oder mehrere zusammengefasste Runden eines Panzers).
   * delta: Ergebnis von diffStats, ref: Ergebnis von reference.
   */
  function rate(delta, ref, tankHp) {
    var n = delta.battles;
    if (!n || n < 1) return null;
    var dmg = delta.damage_dealt / n;
    var frags = delta.frags / n;
    var spotted = delta.spotted / n;
    var winRate = delta.wins / n;
    var survival = delta.survived_battles / n;
    var hitRate = delta.shots ? delta.hits / delta.shots : null;
    var received = delta.damage_received / n;

    var parts = {
      damage: rel(dmg, ref.damage),
      frags: rel(frags, ref.frags),
      spotted: rel(spotted, ref.spotted),
      hitRate: hitRate === null ? 0.5 : rel(hitRate, ref.hitRate),
      win: winRate,
      survival: survival,
      // Nur zur Anzeige, fließt nicht in die Note ein: weniger erhaltener Schaden = besser
      received: ref.damageReceived ? (received ? clamp(ref.damageReceived / received, 0, 2) / 2 : 1) : 0.5
    };
    var score = 0;
    Object.keys(WEIGHTS).forEach(function (k) { score += WEIGHTS[k] * parts[k]; });
    score = Math.round(score * 100);

    return {
      battles: n,
      score: score,
      grade: grade(score),
      parts: parts,
      values: {
        damage: dmg,
        damageReceived: received,
        damageRatio: delta.damage_received ? delta.damage_dealt / delta.damage_received : null,
        hpRatio: tankHp ? dmg / tankHp : null,
        frags: frags,
        spotted: spotted,
        winRate: winRate,
        survival: survival,
        hitRate: hitRate,
        xp: delta.xp / n
      },
      feedback: feedback(dmg, frags, hitRate, winRate, survival, ref, tankHp, n, received)
    };
  }

  function grade(score) {
    if (score >= 80) return { letter: "S", label: "Herausragend" };
    if (score >= 65) return { letter: "A", label: "Sehr gut" };
    if (score >= 50) return { letter: "B", label: "Gut" };
    if (score >= 35) return { letter: "C", label: "Durchschnittlich" };
    return { letter: "D", label: "Schwach" };
  }

  function pct(x) { return Math.round(x * 100); }

  function feedback(dmg, frags, hitRate, winRate, survival, ref, tankHp, n, received) {
    var tips = [];
    var refName = ref.source === "career" ? "deinem Schnitt auf diesem Panzer" : "der HP deines Panzers";
    var dRatio = dmg / ref.damage;
    if (dRatio >= 1.3) tips.push({ type: "good", text: "Schaden " + pct(dRatio - 1) + " % über " + refName + "." });
    else if (dRatio <= 0.7) tips.push({ type: "bad", text: "Schaden " + pct(1 - dRatio) + " % unter " + refName + "." });
    else tips.push({ type: "neutral", text: "Schaden im Bereich von " + refName + "." });

    if (ref.damageReceived && received !== undefined) {
      var rRatio = received / ref.damageReceived;
      var refRecName = ref.source === "career" ? "deinem Schnitt" : "einem typischen Gefecht";
      if (rRatio <= 0.7) tips.push({ type: "good", text: "Wenig Schaden erhalten: " + pct(1 - rRatio) + " % weniger als in " + refRecName + "." });
      else if (rRatio >= 1.3) tips.push({ type: "bad", text: "Viel Schaden erhalten: " + pct(rRatio - 1) + " % mehr als in " + refRecName + ". Nach dem Schuss schneller in Deckung." });
    }
    if (tankHp && dmg >= tankHp * 1.5) tips.push({ type: "good", text: "Mehr als das 1,5-fache deiner eigenen HP an Schaden verursacht." });
    if (frags / ref.frags >= 1.5 && frags >= 1) tips.push({ type: "good", text: "Starke Abschussquote." });
    if (hitRate !== null && hitRate < ref.hitRate - 0.1) tips.push({ type: "bad", text: "Trefferquote " + pct(hitRate) + " %: Zielen lohnt sich (Schwachstellen, Schuss abwarten)." });
    if (survival < 0.34 && n >= 1 && dRatio < 1) tips.push({ type: "bad", text: "Zerstört, bevor du deinen üblichen Schaden gemacht hast: vorsichtiger positionieren und HP gezielt tauschen." });
    if (survival >= 0.99 && dRatio < 0.6) tips.push({ type: "bad", text: "Überlebt, aber kaum Schaden: aktiver ins Gefecht eingreifen." });
    if (n >= 3 && winRate >= 0.7) tips.push({ type: "good", text: "Siegquote " + pct(winRate) + " % in dieser Serie." });
    return tips;
  }

  var api = {
    STAT_FIELDS: STAT_FIELDS,
    MIN_CAREER_BATTLES: MIN_CAREER_BATTLES,
    diffStats: diffStats,
    averages: averages,
    reference: reference,
    rate: rate,
    grade: grade
  };

  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.Rating = api;
})(this);
