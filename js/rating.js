/*
 * Bewertungslogik für WoT-Blitz-Runden.
 * Reine Funktionen ohne DOM, damit sie im Browser und in Node (Tests) laufen.
 */
(function (root) {
  "use strict";
  var Classes = root.Classes || (typeof require !== "undefined" ? require("./classes.js") : null);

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
   * - sonst: Richtwert für Stufe und Klasse des Panzers (ohne bekannte Stufe: Faustregel aus der HP)
   * vehicle: {tier, type} (optional). Leichte Panzer werden bei der Aufklärung strenger gemessen.
   */
  function reference(careerAll, tankHp, vehicle) {
    var avg = averages(careerAll);
    var type = vehicle && vehicle.type;
    var cls = vehicle ? Classes.expect(vehicle.tier, type) : null;
    var ref;
    if (avg && avg.battles >= MIN_CAREER_BATTLES) {
      ref = {
        source: "career",
        damage: Math.max(avg.damage, 1),
        frags: Math.max(avg.frags, 0.3),
        spotted: Math.max(avg.spotted, 0.3),
        hitRate: avg.hitRate || 0.75,
        damageReceived: Math.max(avg.damageReceived, 1),
        battles: avg.battles
      };
      // Als Leichter Panzer reicht ein schwacher eigener Aufklärungsschnitt nicht als Maßstab.
      if (cls && type === "lightTank") ref.spotted = Math.max(ref.spotted, cls.spotted * 0.8);
    } else if (cls) {
      ref = {
        source: "class",
        damage: cls.damage,
        frags: cls.frags,
        spotted: cls.spotted,
        hitRate: cls.accuracy,
        damageReceived: cls.damageReceived,
        battles: avg ? avg.battles : 0
      };
    } else {
      ref = {
        source: "hp",
        damage: Math.max(tankHp || 1000, 1),
        frags: 0.8,
        spotted: 0.8,
        hitRate: 0.75,
        damageReceived: Math.max((tankHp || 1000) * 0.8, 1),
        battles: avg ? avg.battles : 0
      };
    }
    if (type) ref.type = type;
    if (vehicle && vehicle.tier) ref.tier = vehicle.tier;
    if (cls) ref.classDamage = cls.damage;
    return ref;
  }

  function clamp(x, lo, hi) { return Math.max(lo, Math.min(hi, x)); }

  // 0.5 = genau auf dem Vergleichswert, 1.0 = doppelt so gut (gedeckelt).
  function rel(value, ref) {
    if (!ref) return 0.5;
    return clamp(value / ref, 0, 2) / 2;
  }

  var WEIGHTS = Classes.DEFAULT_WEIGHTS;

  /**
   * Bewertet eine Runde (oder mehrere zusammengefasste Runden eines Panzers).
   * delta: Ergebnis von diffStats, ref: Ergebnis von reference.
   * Die Gewichte hängen von der Panzerklasse ab (ref.type oder type).
   */
  function rate(delta, ref, tankHp, type) {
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
    var w = Classes.weights(type || ref.type);
    var score = 0;
    Object.keys(w).forEach(function (k) { score += w[k] * parts[k]; });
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
      feedback: feedback(dmg, frags, hitRate, winRate, survival, ref, tankHp, n, received, spotted, type || ref.type)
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

  function feedback(dmg, frags, hitRate, winRate, survival, ref, tankHp, n, received, spotted, type) {
    var tips = [];
    var refName = ref.source === "career" ? (ref.ranked ? "deinem Ranked-Schnitt" : "deinem Schnitt auf diesem Panzer") : ref.source === "class" ? "dem Richtwert für " + Classes.label(ref.tier, ref.type) : "der HP deines Panzers";
    var dRatio = dmg / ref.damage;
    if (dRatio >= 1.3) tips.push({ type: "good", text: "Schaden " + pct(dRatio - 1) + " % über " + refName + "." });
    else if (dRatio <= 0.7) tips.push({ type: "bad", key: "damage", text: "Schaden " + pct(1 - dRatio) + " % unter " + refName + "." });
    else tips.push({ type: "neutral", text: "Schaden im Bereich von " + refName + ", nicht darüber." });

    if (ref.damageReceived && received !== undefined) {
      var rRatio = received / ref.damageReceived;
      var refRecName = ref.source === "career" ? "deinem Schnitt" : "einem typischen Gefecht";
      if (rRatio <= 0.7) tips.push({ type: "good", text: "Wenig Schaden erhalten: " + pct(1 - rRatio) + " % weniger als in " + refRecName + "." });
      else if (rRatio >= 1.3) tips.push({ type: "bad", key: "received", text: "Viel Schaden erhalten: " + pct(rRatio - 1) + " % mehr als in " + refRecName + ". Nach dem Schuss schneller in Deckung." });
    }
    if (tankHp && dmg >= tankHp * 1.5) tips.push({ type: "good", text: "Mehr als das 1,5-fache deiner eigenen HP an Schaden verursacht." });
    if (frags / ref.frags >= 1.5 && frags >= 1) tips.push({ type: "good", text: "Starke Abschussquote." });
    if (hitRate !== null && hitRate < ref.hitRate - 0.1) tips.push({ type: "bad", key: "hitRate", text: "Trefferquote " + pct(hitRate) + " %: Zielen lohnt sich (Schwachstellen, Schuss abwarten)." });
    if (survival < 0.34 && n >= 1 && dRatio < 1) tips.push({ type: "bad", key: "died", text: "Zerstört, bevor du deinen üblichen Schaden gemacht hast: vorsichtiger positionieren und HP gezielt tauschen." });
    if (survival >= 0.99 && dRatio < 0.6) tips.push({ type: "bad", text: "Überlebt, aber kaum Schaden: aktiver ins Gefecht eingreifen." });
    if (ref.classDamage && ref.source === "career") {
      var cRatio = dmg / ref.classDamage;
      if (cRatio >= 1.3) tips.push({ type: "good", text: "Schaden " + pct(cRatio - 1) + " % über dem Richtwert für " + Classes.label(ref.tier, ref.type) + " (" + n0(ref.classDamage) + ")." });
      else if (cRatio <= 0.7) tips.push({ type: "bad", key: "classDamage", text: "Schaden " + pct(1 - cRatio) + " % unter dem Richtwert für " + Classes.label(ref.tier, ref.type) + " (" + n0(ref.classDamage) + ")." });
    }
    if (type === "lightTank" && spotted !== undefined && ref.spotted) {
      if (spotted >= ref.spotted * 1.5 && spotted >= 2) tips.push({ type: "good", text: "Starke Aufklärung für einen Leichten Panzer." });
    }
    if (n >= 3 && winRate >= 0.7) tips.push({ type: "good", text: "Siegquote " + pct(winRate) + " % in dieser Serie." });
    return tips;
  }

  // Klassen-Zusatz für Hinweise
  // Klassen-Anweisungen für Hinweise
  var TYPE_HINT = {
    heavyTank: { cover: "Zeig nur die Front, schräg angewinkelt, und nie die Seite.", dmg: "Fahr an die wichtigste Front und halte sie. Ein Schwerer hinten im Team ist verschenkt." },
    mediumTank: { cover: "Schieß, zieh dich zurück und wechsle die Position. Bleib nie zweimal an derselben Stelle stehen.", dmg: "Geh auf die Flanke und schieß Gegnern in die Seite, die gerade mit deinem Team kämpfen." },
    lightTank: { cover: "Bleib in Bewegung und halte Abstand zur Front. Stehenbleiben heißt sterben.", dmg: "Klär zuerst auf, dann schieß auf Gegner, die dich nicht sehen." },
    "AT-SPG": { cover: "Bleib in der zweiten Reihe hinter Deckung. Zeig dich nur zum Schießen.", dmg: "Bezieh in der ersten Minute eine Position mit langer Schusslinie auf die Hauptroute und bleib dort." }
  };

  function n0(x) { return Math.round(x).toLocaleString("de-DE"); }

  /**
   * Konkrete Anweisungen, was in dieser Runde besser laufen muss (bis zu zwei).
   * Arbeitet nur mit gespeicherten Werten, funktioniert also auch für ältere Runden.
   */
  function improve(result, ref, tankType) {
    if (!result) return null;
    tankType = tankType || (ref && ref.type);
    var v = result.values, p = result.parts, n = result.battles;
    var hint = TYPE_HINT[tankType] || { cover: "Fahr nach jedem Schuss zurück in Deckung, bis du wieder geladen hast.", dmg: "Schieß auf Schwachstellen, nie auf die stärkste Panzerung." };
    var cands = [];
    var many = n > 1;
    var died = v.survival < 0.5;
    var per = many ? " pro Runde" : "";
    function add(key, gap, text) { cands.push({ key: key, gap: gap, text: text }); }

    if (p.damage < 0.45) {
      var dGoal = ref.source === "class" ? ", Richtwert für " + Classes.label(ref.tier, ref.type) + " sind " : (ref.ranked ? ", dein Ziel in Ranked sind mindestens " : ", dein Ziel auf diesem Panzer sind mindestens ");
      add("damage", 0.5 - p.damage, "Zu wenig Schaden: " + n0(v.damage) + per + dGoal + n0(ref.damage) + ". " + hint.dmg);
    }
    if (p.received !== undefined && p.received < 0.4 && ref.damageReceived) {
      add("received", 0.5 - p.received, "Zu viel eingesteckt: " + n0(v.damageReceived) + per + " statt höchstens " + n0(ref.damageReceived) + ". " + hint.cover);
    }
    if (v.hitRate !== null && v.hitRate !== undefined && ref.hitRate && v.hitRate < ref.hitRate - 0.08) {
      add("hitRate", (ref.hitRate - v.hitRate) * 2, "Zu viele Fehlschüsse: " + Math.round(v.hitRate * 100) + " % getroffen, Ziel " + Math.round(ref.hitRate * 100) + " %. Schieß nie aus der Fahrt, warte, bis das Zielkreuz ganz klein ist.");
    }
    if (died && p.damage < 0.5) {
      add("died", 0.3 + (0.5 - p.damage), (many ? "Zu oft früh zerstört, " : "Zu früh zerstört, ") + "bevor du deinen Schaden gemacht hast. Geh in den ersten 2 Minuten nie als Erster um eine Ecke und bezieh erst eine sichere Position.");
    } else if (died && !many) {
      add("died", 0.12, "Du wurdest zerstört, obwohl dein Schaden stimmte. Zieh dich unter 30 % HP zurück und erzwinge keinen letzten Tausch: Am Ende entscheiden deine HP das Gefecht.");
    }
    var spotTxt = many ? v.spotted.toLocaleString("de-DE", { maximumFractionDigits: 1 }) : String(Math.round(v.spotted));
    if (tankType === "lightTank" && ref.spotted && v.spotted < ref.spotted * 0.75) {
      // Beim Leichten ist Aufklärung die Hauptaufgabe und wiegt so schwer wie fehlender Schaden.
      add("spotted", 0.15 + (1 - v.spotted / ref.spotted) * 0.4, "Als Leichter Panzer zu wenig aufgeklärt (" + spotTxt + ", Ziel mindestens " +
        Math.max(2, Math.round(ref.spotted)) + "). " + Classes.ROLE.lightTank.spotted);
    } else if (tankType === "mediumTank" && ref.spotted && v.spotted < ref.spotted * 0.5) {
      add("spotted", 0.12, "Zu wenig aufgeklärt (" + spotTxt + ", Ziel mindestens " + Math.max(1, Math.round(ref.spotted)) + "). " + Classes.ROLE.mediumTank.spotted);
    }
    if (ref.frags && v.frags < ref.frags * 0.4 && p.damage >= 0.45) {
      add("frags", 0.1, "Schaden ohne Abschüsse bringt wenig. Schieß immer zuerst auf den Gegner mit den wenigsten HP in Reichweite.");
    }
    cands.sort(function (a, b) { return b.gap - a.gap; });
    if (cands.length) {
      var text = cands[0].text + (cands[1] ? " Außerdem: " + cands[1].text : "");
      return { type: "improve", key: cands[0].key, keys: cands.slice(0, 2).map(function (c) { return c.key; }), text: text };
    }
    if (v.winRate < 0.5) {
      return { type: "improve", keys: [], text: "Deine Werte reichen, aber die Runde ging verloren. Schau alle 10 Sekunden auf die Minikarte und fahr rechtzeitig dorthin, wo dein Team einbricht, oder verteidige die Basis." };
    }
    return { type: "polish", keys: [], text: "Nächstes Mal mehr: Ziel sind " + n0(Math.max(v.damage, ref.damage) * 1.1) + " Schaden. " + (p.damage < 0.6 ? hint.dmg : hint.cover) };
  }

  var api = {
    improve: improve,
    STAT_FIELDS: STAT_FIELDS,
    MIN_CAREER_BATTLES: MIN_CAREER_BATTLES,
    diffStats: diffStats,
    averages: averages,
    reference: reference,
    rate: rate,
    grade: grade,
    WEIGHTS: WEIGHTS
  };

  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.Rating = api;
})(this);
