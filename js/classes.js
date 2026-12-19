/*
 * Richtwerte je Panzerklasse und Stufe.
 * Ein Leichter Panzer soll aufklären, ein Schwerer und ein Jagdpanzer sollen Schaden machen und halten.
 * Wargaming veröffentlicht keine Serverdurchschnitte, deshalb sind das Näherungswerte für einen
 * typischen aktiven Spieler (etwa 50 % Siege). Reine Funktionen, laufen im Browser und in Node.
 */
(function (root) {
  "use strict";

  var TYPES = ["lightTank", "mediumTank", "heavyTank", "AT-SPG"];

  var TYPE_LABEL = { lightTank: "Leichter Panzer", mediumTank: "Mittlerer Panzer", heavyTank: "Schwerer Panzer", "AT-SPG": "Jagdpanzer" };
  var TYPE_SHORT = { lightTank: "Leicht", mediumTank: "Mittel", heavyTank: "Schwer", "AT-SPG": "Jagdpanzer" };
  var TYPE_PLURAL = { lightTank: "Leichte Panzer", mediumTank: "Mittlere Panzer", heavyTank: "Schwere Panzer", "AT-SPG": "Jagdpanzer" };

  var NATION_LABEL = {
    ussr: "Sowjetunion", germany: "Deutschland", usa: "USA", france: "Frankreich", uk: "Großbritannien",
    japan: "Japan", china: "China", european: "Europa", other: "Hybrid", czech: "Tschechoslowakei", sweden: "Schweden",
    poland: "Polen", italy: "Italien"
  };

  // Schaden pro Gefecht eines typischen Spielers je Stufe (über alle Klassen gemittelt).
  var TIER_DAMAGE = [0, 160, 260, 340, 450, 580, 780, 1000, 1250, 1550, 1850];

  /*
   * Klassenprofil. dmg = Faktor auf den Stufen-Schaden.
   * spotted = aufgeklärte Gegner pro Gefecht, ratio = Schadensverhältnis (verursacht / erhalten).
   */
  var CLASS = {
    lightTank:  { dmg: 0.85, spotted: 1.9, frags: 0.70, survival: 0.38, accuracy: 0.78, ratio: 1.25, xpPerDmg: 0.60 },
    mediumTank: { dmg: 1.00, spotted: 1.2, frags: 0.85, survival: 0.36, accuracy: 0.81, ratio: 1.15, xpPerDmg: 0.52 },
    heavyTank:  { dmg: 1.10, spotted: 0.8, frags: 0.90, survival: 0.35, accuracy: 0.84, ratio: 1.00, xpPerDmg: 0.50 },
    "AT-SPG":   { dmg: 1.12, spotted: 0.7, frags: 0.90, survival: 0.40, accuracy: 0.86, ratio: 1.30, xpPerDmg: 0.50 }
  };
  var DEFAULT_CLASS = { dmg: 1.0, spotted: 1.15, frags: 0.85, survival: 0.36, accuracy: 0.82, ratio: 1.15, xpPerDmg: 0.52 };

  /*
   * Gewichte für die Rundennote je Klasse (Summe 1).
   * Leichte: Aufklärung zählt viel, Schaden weniger. Schwere und Jagdpanzer: Aufklärung zählt kaum.
   */
  var WEIGHTS = {
    lightTank:  { damage: 0.34, frags: 0.11, spotted: 0.20, hitRate: 0.06, win: 0.15, survival: 0.14 },
    mediumTank: { damage: 0.43, frags: 0.14, spotted: 0.09, hitRate: 0.08, win: 0.15, survival: 0.11 },
    heavyTank:  { damage: 0.48, frags: 0.15, spotted: 0.03, hitRate: 0.08, win: 0.15, survival: 0.11 },
    "AT-SPG":   { damage: 0.50, frags: 0.15, spotted: 0.02, hitRate: 0.10, win: 0.15, survival: 0.08 }
  };
  var DEFAULT_WEIGHTS = { damage: 0.45, frags: 0.15, spotted: 0.07, hitRate: 0.08, win: 0.15, survival: 0.10 };

  /** Was ein typischer Spieler mit einem Panzer dieser Stufe und Klasse pro Gefecht schafft. Null bei unbekannter Stufe. */
  function expect(tier, type) {
    if (!tier || !TIER_DAMAGE[tier]) return null;
    var c = CLASS[type] || DEFAULT_CLASS;
    var dmg = TIER_DAMAGE[tier] * c.dmg;
    return {
      tier: tier,
      type: type || null,
      damage: dmg,
      damageReceived: dmg / c.ratio,
      damageRatio: c.ratio,
      spotted: c.spotted,
      frags: c.frags,
      survival: c.survival,
      accuracy: c.accuracy,
      xp: dmg * c.xpPerDmg
    };
  }

  var TankAvg = root.TankAvg || (typeof require !== "undefined" ? require("./tank-averages.js") : null);

  /**
   * Wie expect(), aber für einen bestimmten Panzer: Gibt es echte Durchschnittswerte aller Spieler
   * (BlitzStars, siehe tank-averages.js), werden diese genutzt, sonst der Schätzwert für Stufe und Klasse.
   * Ergebnis hat real = true, wenn es echte Werte sind.
   */
  function expectTank(tankId, tier, type) {
    var est = expect(tier, type);
    var real = TankAvg ? TankAvg.expect(tankId, tier, type) : null;
    if (!real) return est;
    if (est) Object.keys(est).forEach(function (k) {
      if (real[k] === null || real[k] === undefined) real[k] = est[k];
    });
    return real;
  }

  function weights(type) { return WEIGHTS[type] || DEFAULT_WEIGHTS; }

  var ROMAN = ["", "I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X"];

  /** "Stufe VIII, Mittlerer Panzer" */
  function label(tier, type) {
    var parts = [];
    if (tier) parts.push("Stufe " + ROMAN[tier]);
    if (TYPE_LABEL[type]) parts.push(TYPE_LABEL[type]);
    return parts.join(", ");
  }

  /*
   * Rollen-Anweisungen je Klasse: was diese Klasse in jedem Gefecht leisten muss.
   */
  var ROLE = {
    lightTank: {
      job: "Als Leichter Panzer ist Aufklären deine Hauptaufgabe, Schaden kommt danach.",
      spotted: "Fahr in den ersten 30 Sekunden an einen Busch oder eine Ecke mit Blick auf die Gegnerrouten, deck die Gegner auf und bleib dann unsichtbar stehen. Schieß nicht, solange dein Team noch nicht in Reichweite ist, sonst verrätst du deine Position.",
      damage: "Schieß auf Gegner, die dich nicht sehen und die gerade mit deinem Team kämpfen. Kreis nur um Gegner, die schon fast tot sind.",
      survival: "Bleib in Bewegung und halte Abstand zur Front. Ein toter Leichter klärt nichts mehr auf."
    },
    mediumTank: {
      job: "Als Mittlerer Panzer musst du flexibel sein: Schaden machen und dort helfen, wo dein Team kippt.",
      spotted: "Fahr in den ersten Sekunden kurz an eine Ecke mit Blick auf die Gegnerrouten, bevor du dich festlegst.",
      damage: "Geh auf die Flanke und schieß Gegnern in die Seite, die gerade mit deinem Team kämpfen.",
      survival: "Schieß, zieh dich zurück und wechsle die Position. Bleib nie zweimal an derselben Stelle stehen."
    },
    heavyTank: {
      job: "Als Schwerer Panzer musst du eine Front halten und Schaden einstecken, den du mit eigenem Schaden zurückzahlst. Aufklärung ist nicht deine Aufgabe.",
      spotted: "",
      damage: "Fahr an die wichtigste Front und halte sie. Ein Schwerer hinten im Team ist verschenkt.",
      survival: "Zeig nur die Front, schräg angewinkelt, und nie die Seite."
    },
    "AT-SPG": {
      job: "Als Jagdpanzer musst du aus der zweiten Reihe viel Schaden machen und dabei überleben. Aufklärung ist nicht deine Aufgabe.",
      spotted: "",
      damage: "Bezieh in der ersten Minute eine Position mit langer Schusslinie auf die Hauptroute und bleib dort.",
      survival: "Bleib in der zweiten Reihe hinter Deckung. Zeig dich nur zum Schießen und fahr nach jedem Schuss zurück."
    }
  };

  /*
   * Praktische Spielweise je Klasse und Bereich. Quellen: Wargaming-Support (Aufklärungsmechanik:
   * 50 m immer sichtbar, Schuss und Fahren kosten 5 s Tarnung, 10 s Nachsichtbarkeit, Teamsicht bis 700 m)
   * und Klassen-Guides der Community. Jeder Eintrag ist eine konkrete Handlung, kein "mach mehr Schaden".
   */
  var PLAYBOOK = {
    lightTank: {
      damage: [
        "Schieß nur, wenn du danach sofort wieder in Deckung kommst: Jeder Schuss macht dich 5 Sekunden lang leichter sichtbar.",
        "Fahr Gegnern in Seite oder Heck, die gerade auf dein Team schießen. Dort ist die Panzerung am dünnsten, und sie drehen sich nicht schnell genug um.",
        "Such dir allein stehende und angeschossene Gegner (Jagdpanzer, langsame Schwere). Leg dich nicht mit vollen Mittleren an.",
        "Nach jedem Schuss in Deckung nachladen und an einer anderen Stelle wieder auftauchen, nie an derselben."
      ],
      spotted: [
        "Fahr direkt nach dem Start an einen Busch oder eine Kuppe mit Blick auf die Wege, über die die Gegner kommen. Lern diese Stellen für jede Karte.",
        "Bleib dort stehen und schieß nicht, solange dein Team die Gegner noch nicht beschießen kann: Still im Busch bist du am schwersten zu entdecken.",
        "Halte Abstand: Unter 50 m sieht dich jeder Gegner, egal wie gut der Busch ist. Dein Vorteil ist die Sichtweite, nicht die Nähe.",
        "Stell dich so, dass deine Jagdpanzer und Schweren Schusslinie auf das haben, was du aufdeckst. Dein Team sieht deine Ziele bis 700 m weit."
      ],
      survival: [
        "Leuchtet die Lampe, brich sofort die Sichtlinie: hinter Felsen oder Hauskanten, nicht weiter übers freie Feld. 10 Sekunden ohne Sicht, und du bist wieder unsichtbar.",
        "Plane vor jeder Bewegung den Rückweg. Fahr nie in enge Straßen oder Sackgassen, in denen ein Gegner um die Ecke stehen kann.",
        "Kommen mehrere Mittlere ohne Unterstützung auf dich zu, hau sofort ab. Ein Nahduell verliert ein Leichter fast immer.",
        "Jag keinen einzelnen Jagdpanzer, er ist fast nie allein."
      ],
      received: [
        "Bist du entdeckt, bleib in Bewegung und fahr Haken. Ein fahrender Leichter ist schwer zu treffen, ein stehender ist tot.",
        "Zeig dich nie zwei Gegnern gleichzeitig. Such Positionen, die nur aus einer Richtung einsehbar sind."
      ],
      accuracy: [
        "Schieß auf Entfernung nicht aus voller Fahrt. Halte kurz an, bis der Zielkreis klein ist, und fahr dann sofort weiter.",
        "Im Nahkampf um den Gegner herumfahren und auf die Seite zielen, nicht auf die Front."
      ],
      frags: [
        "Schieß immer zuerst den Gegner mit den wenigsten HP in deiner Reichweite. Im späten Gefecht sind Leichte die besten Aufräumer."
      ],
      winRate: [
        "Liegt dein Team vorn, stirb nicht unnötig: Ohne dich fehlt dem Team am Ende die Sicht.",
        "Im späten Gefecht entscheidest du: Gegner aufdecken, bevor sie dich sehen, Basis einnehmen oder die gegnerische Einnahme stören."
      ]
    },
    mediumTank: {
      damage: [
        "Fahr zu Beginn auf die Seite der Mittleren und kämpf dort gegen die gegnerischen Mittleren. Ist dort niemand, wechsel früh die Seite, statt zu warten.",
        "Stell dich hinter eine Kuppe, sodass nur dein Turm rausschaut (hull-down). Du schießt, der Gegner trifft nur deinen Turm.",
        "Kämpft ein Gegner gerade mit deinem Team, fahr ihm in die Seite. Mittlere holen ihren Schaden durch Flankieren, nicht im Frontalduell.",
        "Schieß im Takt: raus, sobald nachgeladen ist, schießen, zurück. Jede Sekunde mit geladener Kanone ohne Schuss ist verlorener Schaden."
      ],
      spotted: [
        "Fahr in den ersten 20 Sekunden kurz an eine Ecke oder Kuppe mit Blick auf die gegnerischen Wege, bevor du deine Kampfposition beziehst.",
        "Hat dein Team keinen Leichten, klär auf deiner Seite selbst auf: im Busch stehen bleiben und nicht schießen, bis die Gegner nah genug für dein Team sind."
      ],
      survival: [
        "Bleib nie zweimal hintereinander an derselben Stelle stehen. Gegner zielen genau dorthin, wo du zuletzt warst.",
        "Fahr nicht allein vor. Mittlere haben wenig Panzerung; drück nur mit mindestens einem Teamkollegen zusammen.",
        "Unter 30 % HP zurück in die zweite Reihe und von dort aus weiterschießen."
      ],
      received: [
        "Zeig dem Gegner nur deinen Turm: Kuppen, Hügel und Absätze sind deine Deckung. Auf flacher Fläche wirst du überall getroffen.",
        "Fahr erst raus, wenn deine Kanone geladen ist, und nach dem Schuss sofort zurück."
      ],
      accuracy: [
        "Schieß nicht im Fahren. Halte kurz an, bis der Zielkreis klein ist, und ziel auf Schwachstellen: untere Wanne, Turmluken, Seite.",
        "Auf große Entfernung lieber auf den Schuss warten als blind feuern."
      ],
      frags: [
        "Hat ein Gegner wenig HP, fahr hinterher und erledige ihn, bevor er sich zurückzieht. Mittlere sind schnell genug dafür."
      ],
      winRate: [
        "Schau alle 10 Sekunden auf die Minikarte. Kippt eine Seite, fahr dorthin: Du bist der schnellste Helfer im Team.",
        "Wird eure Basis eingenommen, fahr zurück und schieß auf die Einnehmer."
      ]
    },
    heavyTank: {
      damage: [
        "Fahr sofort an die Hauptfront zu den gegnerischen Schweren. Ein Schwerer hinten im Team macht keinen Schaden und hält keine Linie.",
        "Tausch Schaden mit deiner Panzerung: Lass den Gegner auf deine starke Front schießen und schieß zurück, während er nachlädt.",
        "Ziel auf Schwachstellen: untere Wannenplatte, Kommandantenkuppel, Seite. Schüsse auf die stärkste Panzerung verschwenden eine ganze Nachladung."
      ],
      spotted: [
        "Aufklären ist nicht deine Aufgabe. Halt die Front, damit deine Leichten und Jagdpanzer in Ruhe arbeiten können."
      ],
      survival: [
        "Steh schräg zum Gegner, etwa 30 bis 45 Grad. Gerade und frontal wirst du am leichtesten durchschlagen.",
        "Hinter Hauskanten seitlich anwinkeln (sidescraping): nur die Front und ein schräges Stück Seite zeigen, der Rest bleibt hinter der Ecke.",
        "Bleib bei deinem Team. Allein wirst du von schnellen Gegnern umkreist und von hinten getroffen."
      ],
      received: [
        "Kämpf in Städten und an Engstellen, nicht auf offenen Feldern. Dort ist deine Panzerung am meisten wert.",
        "Ist dein Turm stark, nutz Kuppen so, dass nur der Turm sichtbar ist. Ist die Wanne stark, kämpf in der Ebene und winkel an.",
        "Steh schräg zum Gegner, etwa 30 bis 45 Grad, und zeig nie die gerade Seite."
      ],
      accuracy: [
        "Schieß nicht aus der Fahrt, warte bis der Zielkreis klein ist. Bei schwer gepanzerten Gegnern auf eine Schwachstelle warten, statt sofort abzudrücken."
      ],
      frags: [
        "Konzentrier dein Feuer mit dem Team auf denselben Gegner. Zwei angeschossene Gegner schießen weiter, ein erledigter nicht."
      ],
      winRate: [
        "Halte die Front, statt früh zurückzufallen. Solange eure Front steht, hat dein Team Zeit, auf der anderen Seite durchzubrechen."
      ]
    },
    "AT-SPG": {
      damage: [
        "Bezieh in der ersten Minute einen Busch mit langer Schusslinie auf die Hauptroute, etwas erhöht und hinter deinem Team.",
        "Steh ein Stück hinter dem Busch statt mittendrin: Dann bleibt der Busch zwischen dir und dem Gegner, und ein Schuss verrät dich kaum.",
        "Nach 2 bis 3 Schüssen oder wenn eine Seite fällt, Position wechseln. Bleib nicht stehen, bis dich jemand findet.",
        "Zieht das Gefecht weiter, rück in die zweite Reihe nach und schieß Gegnern in die Seite, die mit deinem Team kämpfen."
      ],
      spotted: [
        "Aufklären ist nicht deine Aufgabe. Schieß auf das, was dein Team aufdeckt, und bleib selbst unsichtbar."
      ],
      survival: [
        "Bleib anfangs aus der ersten Reihe raus. Jagdpanzer haben wenig HP und oft keinen drehbaren Turm: Wer dich umkreist, gewinnt.",
        "Nach dem Schuss zurück hinter Deckung, bis du wieder geladen hast. Die 5 Sekunden nach dem Schuss bist du am leichtesten zu sehen.",
        "Stell dich nie dorthin, wo ein Leichter dich von der Seite erreicht, ohne an deinem Team vorbeizumüssen."
      ],
      received: [
        "Wirst du entdeckt, sofort zurücksetzen und die Sichtlinie brechen. 10 Sekunden ohne Sicht, und du bist wieder unsichtbar.",
        "Zeig dem Gegner immer die Front, nie die Seite. Kommt jemand von der Seite, dreh die Wanne zu ihm, bevor er schießt."
      ],
      accuracy: [
        "Warte, bis der Zielkreis ganz klein ist. Jagdpanzer haben die genauesten Kanonen: Nutz das für Schwachstellen auf große Entfernung."
      ],
      frags: [
        "Schieß zuerst auf angeschlagene Gegner in deiner Schusslinie. Mit deinem hohen Schaden pro Schuss erledigst du sie mit einem Treffer."
      ],
      winRate: [
        "Verlier nicht den Anschluss: Zieht das Gefecht weiter, fahr mit. Ein Jagdpanzer allein am Start hilft niemandem."
      ]
    }
  };

  // Für Panzer ohne bekannte Klasse
  var GENERIC = {
    damage: ["Ziel vor jedem Schuss auf eine Schwachstelle (untere Wanne, Kommandantenkuppel, Seite). Ist keine frei, warte oder wechsle das Ziel.",
      "Schieß Gegnern in die Seite, die gerade mit deinem Team kämpfen.",
      "Fahr raus, sobald nachgeladen ist, schieß und fahr zurück. Jede ungenutzte Nachladung ist verlorener Schaden."],
    survival: ["Geh in den ersten 2 Minuten nie als Erster um eine Ecke.", "Plane vor jeder Bewegung den Rückweg in Deckung.", "Unter 30 % HP nur noch aus sicherer Deckung spielen."],
    received: ["Fahr nur mit geladener Kanone raus und nach dem Schuss sofort zurück.", "Zeig dem Gegner die Front, nie die Seite."],
    accuracy: ["Schieß nicht aus der Fahrt. Warte, bis der Zielkreis klein ist."],
    spotted: ["Fahr zu Beginn kurz an eine Stelle mit Blick auf die gegnerischen Wege, bevor du deine Position beziehst."],
    frags: ["Schieß zuerst auf den Gegner mit den wenigsten HP in deiner Reichweite."],
    winRate: ["Schau alle 10 Sekunden auf die Minikarte und fahr dorthin, wo dein Team in Unterzahl ist."]
  };

  /** Bis zu n konkrete Handlungen für Klasse und Bereich, ab Position `from` (rotierend). */
  function steps(type, area, n, from) {
    var book = PLAYBOOK[type] || GENERIC;
    if (area === "died") area = "survival";
    if (area === "hitRate") area = "accuracy";
    var p = book[area] || GENERIC[area] || [];
    if (!p.length) return [];
    n = Math.min(n || p.length, p.length);
    var out = [];
    for (var i = 0; i < n; i++) out.push(p[((from || 0) + i) % p.length]);
    return out;
  }

  var api = {
    TYPES: TYPES, TYPE_LABEL: TYPE_LABEL, TYPE_SHORT: TYPE_SHORT, TYPE_PLURAL: TYPE_PLURAL, NATION_LABEL: NATION_LABEL,
    TIER_DAMAGE: TIER_DAMAGE, CLASS: CLASS, WEIGHTS: WEIGHTS, DEFAULT_WEIGHTS: DEFAULT_WEIGHTS, ROLE: ROLE, ROMAN: ROMAN,
    expect: expect, expectTank: expectTank, weights: weights, label: label, PLAYBOOK: PLAYBOOK, steps: steps
  };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.Classes = api;
})(this);
