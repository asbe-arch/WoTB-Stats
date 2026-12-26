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
      damageRatio: all.damage_received ? all.damage_dealt / all.damage_received : null,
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
   * - gibt es den Durchschnitt aller Spieler auf dem Panzer (BlitzStars-Datei geladen): immer dieser
   * - sonst mit >= 10 Gefechten: dein eigener Karriere-Schnitt auf dem Panzer
   * - sonst Richtwert für Stufe und Klasse (ohne bekannte Stufe: Faustregel aus der HP)
   * vehicle: {tier, type} (optional). Leichte Panzer werden bei der Aufklärung strenger gemessen.
   */
  function reference(careerAll, tankHp, vehicle, tankId) {
    var avg = averages(careerAll);
    var type = vehicle && vehicle.type;
    // Echte Durchschnittswerte aller Spieler auf diesem Panzer, sonst Schätzwert für Stufe und Klasse
    var cls = vehicle ? Classes.expectTank(tankId, vehicle.tier, type) : null;
    var ref;
    if (cls && cls.real) {
      // Durchschnitt aller Spieler hat Vorrang vor deinem eigenen Schnitt
      ref = {
        source: "server",
        damage: Math.max(cls.damage || 1, 1),
        frags: cls.frags || null,
        spotted: Math.max(cls.spotted || 0, 0.3),
        hitRate: cls.accuracy || 0.75,
        damageReceived: Math.max(cls.damageReceived || 1, 1),
        battles: avg ? avg.battles : 0
      };
    } else if (avg && avg.battles >= MIN_CAREER_BATTLES) {
      ref = {
        source: "career",
        damage: Math.max(avg.damage, 1),
        // Wargaming liefert Abschüsse pro Panzer oft nicht (immer 0): dann unbekannt statt 0
        frags: careerAll.frags ? Math.max(avg.frags, 0.3) : null,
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
    if (cls && cls.real) ref.server = { damage: cls.damage, winRate: cls.winRate, players: cls.players };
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
      frags: ref.frags ? rel(frags, ref.frags) : 0.5,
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

  /** Kurzer Vergleichsname für "sonst"-Stellen: alle Spieler, dein Schnitt oder der Richtwert. */
  function usual(ref) {
    if (ref.source === "server") return "alle Spieler";
    if (ref.source === "career") return "sonst";
    return "Richtwert";
  }
  function isAll(ref) { return ref.source === "server"; }

  function feedback(dmg, frags, hitRate, winRate, survival, ref, tankHp, n, received, spotted, type) {
    var tips = [];
    var refName = ref.source === "career" ? (ref.ranked ? "deinem Ranked-Schnitt" : "deinem Schnitt auf diesem Panzer") : ref.source === "server" ? "dem Schnitt aller Spieler auf diesem Panzer" : ref.source === "class" ? "dem Richtwert für " + Classes.label(ref.tier, ref.type) : "der HP deines Panzers";
    var dRatio = dmg / ref.damage;
    if (dRatio >= 1.3) tips.push({ type: "good", text: "Schaden " + pct(dRatio - 1) + " % über " + refName + "." });
    else if (dRatio <= 0.7) tips.push({ type: "bad", key: "damage", text: "Schaden " + pct(1 - dRatio) + " % unter " + refName + "." });
    else tips.push({ type: "neutral", text: "Schaden im Bereich von " + refName + ", nicht darüber." });

    if (ref.damageReceived && received !== undefined) {
      var rRatio = received / ref.damageReceived;
      var refRecName = ref.source === "career" ? "in deinem Schnitt" : isAll(ref) ? "der Schnitt aller Spieler auf diesem Panzer" : "in einem typischen Gefecht";
      if (rRatio <= 0.7) tips.push({ type: "good", text: "Wenig Schaden erhalten: " + pct(1 - rRatio) + " % weniger als " + refRecName + "." });
      else if (rRatio >= 1.3) tips.push({ type: "bad", key: "received", text: "Viel Schaden erhalten: " + pct(rRatio - 1) + " % mehr als " + refRecName + "." });
    }
    if (tankHp && dmg >= tankHp * 1.5) tips.push({ type: "good", text: "Mehr als das 1,5-fache deiner eigenen HP an Schaden verursacht." });
    if (ref.frags && frags / ref.frags >= 1.5 && frags >= 1) tips.push({ type: "good", text: "Starke Abschussquote." });
    if (hitRate !== null && hitRate < ref.hitRate - 0.1) tips.push({ type: "bad", key: "hitRate", text: "Trefferquote nur " + pct(hitRate) + " %." });
    if (survival < 0.34 && n >= 1 && dRatio < 1) tips.push({ type: "bad", key: "died", text: isAll(ref) ? "Zerstört, bevor du den üblichen Schaden auf diesem Panzer gemacht hast." : "Zerstört, bevor du deinen üblichen Schaden gemacht hast." });
    if (survival >= 0.99 && dRatio < 0.6) tips.push({ type: "bad", text: "Überlebt, aber kaum Schaden gemacht." });
    if (ref.classDamage && ref.source === "career") {
      var cRatio = dmg / ref.classDamage;
      var cName = ref.server ? "dem Schnitt aller Spieler auf diesem Panzer" : "dem Richtwert für " + Classes.label(ref.tier, ref.type);
      if (cRatio >= 1.3) tips.push({ type: "good", text: "Schaden " + pct(cRatio - 1) + " % über " + cName + " (" + n0(ref.classDamage) + ")." });
      else if (cRatio <= 0.7) tips.push({ type: "bad", key: "classDamage", text: "Schaden " + pct(1 - cRatio) + " % unter " + cName + " (" + n0(ref.classDamage) + ")." });
    }
    if (type === "lightTank" && spotted !== undefined && ref.spotted) {
      if (spotted >= ref.spotted * 1.5 && spotted >= 2) tips.push({ type: "good", text: "Starke Aufklärung für einen Leichten Panzer." });
    }
    if (n >= 3 && winRate >= 0.7) tips.push({ type: "good", text: "Siegquote " + pct(winRate) + " % in dieser Serie." });
    return tips;
  }

  function n0(x) { return Math.round(x).toLocaleString("de-DE"); }

  /**
   * Konkrete Anweisungen, was in dieser Runde besser laufen muss (bis zu zwei).
   * Arbeitet nur mit gespeicherten Werten, funktioniert also auch für ältere Runden.
   */
  /**
   * Was in dieser Runde besser laufen muss: eine kurze Diagnose (bis zu zwei Punkte) und dazu konkrete
   * Handlungen aus dem Klassen-Leitfaden (Classes.PLAYBOOK), keine allgemeinen "mach mehr Schaden"-Sätze.
   * Arbeitet nur mit gespeicherten Werten, funktioniert also auch für ältere Runden.
   */
  function improve(result, ref, tankType) {
    if (!result) return null;
    tankType = tankType || (ref && ref.type);
    var v = result.values, p = result.parts, n = result.battles;
    var cands = [];
    var many = n > 1;
    var died = v.survival < 0.5;
    var per = many ? " pro Runde" : "";
    var seed = Math.round(v.damage || 0) + Math.round((v.xp || 0));
    var cmpName = ref.source === "career" ? (ref.ranked ? "dein Ranked-Schnitt" : "dein Schnitt auf diesem Panzer") : ref.source === "server" ? "der Schnitt aller Spieler auf diesem Panzer" : ref.source === "class" ? "der Richtwert für " + Classes.label(ref.tier, ref.type) : "die HP des Panzers";
    function add(key, gap, text) { cands.push({ key: key, gap: gap, text: text }); }

    if (p.damage < 0.45) {
      add("damage", 0.5 - p.damage, "Schaden " + n0(v.damage) + per + ", " + cmpName + " ist " + n0(ref.damage) + ".");
    }
    if (p.received !== undefined && p.received < 0.4 && ref.damageReceived) {
      add("received", 0.5 - p.received, "Eingesteckt " + n0(v.damageReceived) + per + (isAll(ref) ? ", alle Spieler auf diesem Panzer stecken im Schnitt " + n0(ref.damageReceived) + " ein." : ", sonst sind es " + n0(ref.damageReceived) + "."));
    }
    if (v.hitRate !== null && v.hitRate !== undefined && ref.hitRate && v.hitRate < ref.hitRate - 0.08) {
      add("hitRate", (ref.hitRate - v.hitRate) * 2, "Nur " + Math.round(v.hitRate * 100) + " % getroffen, " + (isAll(ref) ? "alle Spieler auf diesem Panzer treffen im Schnitt " : "sonst ") + Math.round(ref.hitRate * 100) + " %.");
    }
    if (died && p.damage < 0.5) {
      add("died", 0.3 + (0.5 - p.damage), many ? "Zu oft zerstört, bevor du deinen Schaden gemacht hast." : "Zerstört, bevor du deinen Schaden gemacht hast.");
    } else if (died && !many) {
      add("died", 0.12, "Zerstört, obwohl dein Schaden stimmte. Am Ende entscheiden deine HP das Gefecht.");
    }
    var spotTxt = many ? v.spotted.toLocaleString("de-DE", { maximumFractionDigits: 1 }) : String(Math.round(v.spotted));
    if (tankType === "lightTank" && ref.spotted && v.spotted < ref.spotted * 0.75) {
      // Beim Leichten ist Aufklärung die Hauptaufgabe und wiegt so schwer wie fehlender Schaden.
      add("spotted", 0.15 + (1 - v.spotted / ref.spotted) * 0.4, "Als Leichter nur " + spotTxt + " Gegner aufgeklärt" + per + ", mindestens " + Math.max(2, Math.round(ref.spotted)) + " sind deine Aufgabe.");
    } else if (tankType === "mediumTank" && ref.spotted && v.spotted < ref.spotted * 0.5) {
      add("spotted", 0.12, "Nur " + spotTxt + " Gegner aufgeklärt" + per + ".");
    }
    if (ref.frags && v.frags < ref.frags * 0.4 && p.damage >= 0.45) {
      add("frags", 0.1, "Schaden gemacht, aber kaum Gegner erledigt.");
    }
    cands.sort(function (a, b) { return b.gap - a.gap; });
    if (cands.length) {
      var top = cands.slice(0, 2);
      // Zwei Handlungen zum wichtigsten Punkt, eine zum zweiten
      var st = Classes.steps(tankType, top[0].key, 2, seed);
      if (top[1]) Classes.steps(tankType, top[1].key, 1, seed).forEach(function (x) { if (st.indexOf(x) < 0) st.push(x); });
      return { type: "improve", key: top[0].key, keys: top.map(function (c) { return c.key; }), text: top.map(function (c) { return c.text; }).join(" "), steps: st };
    }
    if (v.winRate < 0.5) {
      return { type: "improve", keys: [], text: "Deine Werte stimmen, aber die Runde ging verloren.", steps: Classes.steps(tankType, "winRate", 2, seed) };
    }
    return { type: "polish", keys: [], text: "", steps: Classes.steps(tankType, "damage", 2, seed) };
  }

  /**
   * Was in dieser Runde gut lief, konkret mit Zahlen (bis zu drei Punkte). Steht vor den Verbesserungen.
   * Gibt es nichts Herausragendes, wird der beste Teilbereich genannt, damit immer etwas Positives dasteht.
   */
  function wentWell(result, ref, tankType) {
    if (!result) return [];
    tankType = tankType || (ref && ref.type);
    var v = result.values, p = result.parts, n = result.battles, many = n > 1;
    var out = (result.feedback || []).filter(function (t) { return t.type === "good"; }).map(function (t) { return t.text; });
    if (!many && v.winRate >= 1) out.push("Gefecht gewonnen.");
    if (many && v.winRate >= 0.5 && n < 3) out.push(Math.round(v.winRate * n) + " von " + n + " Runden gewonnen.");
    if (!many && v.survival >= 1) out.push("Bis zum Ende überlebt.");
    if (v.hitRate !== null && v.hitRate !== undefined && ref.hitRate && v.hitRate >= ref.hitRate + 0.03 && out.length < 3)
      out.push("Trefferquote " + Math.round(v.hitRate * 100) + " %, besser als " + (isAll(ref) ? "der Schnitt aller Spieler" : "sonst") + " (" + Math.round(ref.hitRate * 100) + " %).");
    if (ref.spotted && v.spotted >= ref.spotted * 1.2 && v.spotted >= 1 && (tankType === "lightTank" || tankType === "mediumTank") && out.length < 3 &&
        !out.some(function (x) { return x.indexOf("Aufklärung") >= 0; }))
      out.push((many ? v.spotted.toLocaleString("de-DE", { maximumFractionDigits: 1 }) + " Gegner pro Runde" : Math.round(v.spotted) + " Gegner") + " aufgeklärt, mehr als " + (isAll(ref) ? "der Schnitt aller Spieler (" + String(Math.round(ref.spotted * 10) / 10).replace(".", ",") + ")" : "sonst") + ".");
    if (!out.length) {
      // Nichts Herausragendes: den Bereich nennen, der am nächsten an deinem üblichen Wert lag, ehrlich mit Vergleich
      var u = usual(ref);
      var cand = [
        ["damage", "Schaden (" + n0(v.damage) + ", " + u + " " + n0(ref.damage) + ")"],
        ["received", "eingesteckter Schaden (" + n0(v.damageReceived) + ", " + u + " " + n0(ref.damageReceived || 0) + ")"],
        ["hitRate", v.hitRate === null ? null : "Treffer (" + Math.round(v.hitRate * 100) + " %, " + u + " " + Math.round((ref.hitRate || 0) * 100) + " %)"],
        ["spotted", "Aufklärung (" + String(Math.round(v.spotted * 10) / 10).replace(".", ",") + ", " + u + " " + String(Math.round((ref.spotted || 0) * 10) / 10).replace(".", ",") + ")"]
      ].filter(function (x) { return x[1] && p[x[0]] !== undefined; }).sort(function (x, y) { return p[y[0]] - p[x[0]]; })[0];
      if (cand) out.push((p[cand[0]] >= 0.5 ? "Am besten lief: " : isAll(ref) ? "Am nächsten am Schnitt aller Spieler war: " : "Am nächsten an deinem üblichen Wert war: ") + cand[1] + ".");
    }
    return out.slice(0, 3);
  }

  /**
   * Bewertet eine gespeicherte Standard-Runde neu, wenn es inzwischen den Durchschnitt aller Spieler
   * auf diesem Panzer gibt, sie aber noch mit deinem eigenen Schnitt oder einem Richtwert bewertet war.
   * Ändert den Record direkt; gibt true zurück, wenn neu bewertet wurde. Ranked bleibt unverändert.
   */
  function rerate(rec, vehicle) {
    if (!rec || !rec.ref || rec.ref.ranked || rec.mode === "ranked" || rec.ref.source === "server" || !rec.tank_id || !rec.delta) return false;
    var v = vehicle || {};
    var cls = Classes.expectTank(rec.tank_id, v.tier || rec.ref.tier, v.type || rec.ref.type);
    if (!cls || !cls.real) return false;
    var ref = reference(null, v.hp, { tier: v.tier || rec.ref.tier, type: v.type || rec.ref.type }, rec.tank_id);
    ref.battles = rec.ref.battles || 0;
    var result = rate(rec.delta, ref, v.hp, v.type || ref.type);
    if (!result) return false;
    rec.ref = ref; rec.result = result;
    return true;
  }

  var api = {
    rerate: rerate,
    improve: improve,
    wentWell: wentWell,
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
