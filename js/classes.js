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

  var api = {
    TYPES: TYPES, TYPE_LABEL: TYPE_LABEL, TYPE_SHORT: TYPE_SHORT, TYPE_PLURAL: TYPE_PLURAL, NATION_LABEL: NATION_LABEL,
    TIER_DAMAGE: TIER_DAMAGE, CLASS: CLASS, WEIGHTS: WEIGHTS, DEFAULT_WEIGHTS: DEFAULT_WEIGHTS, ROLE: ROLE, ROMAN: ROMAN,
    expect: expect, weights: weights, label: label
  };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.Classes = api;
})(this);
