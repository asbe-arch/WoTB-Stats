/*
 * Verlinkt Fachbegriffe in den Verbesserungs-Hinweisen ("Das kannst du besser machen")
 * mit den passenden Abschnitten der Taktik-Seite (taktik.html).
 * Jeder Begriff wird pro Hinweis-Kasten nur einmal verlinkt, damit der Text lesbar bleibt.
 */
(function (root) {
  "use strict";

  var L = "A-Za-zÄÖÜäöüß";
  // Reihenfolge zählt: längere, genauere Begriffe zuerst.
  var TERMS = [
    ["hull-down", "hull-?down|nur dein(?:en)? Turm|nur der Turm"],
    ["sidescraping", "sidescraping|seitlich anwinkeln"],
    ["anwinkeln", "schräg angewinkelt|schräg zum Gegner|winkel an|anwinkeln|angewinkelt"],
    ["schwachstellen", "Schwachstellen?"],
    ["zielen", "Zielkreis|Zielkreuz"],
    ["schiessen-und-zurueck", "im Takt|geladener Kanone|Nachladezeit|nach dem Schuss (?:sofort )?zurück|in Deckung nachladen|wieder geladen"],
    ["panzerung", "nie die (?:gerade )?Seite|stärkste Panzerung"],
    ["flankieren", "Flankieren|auf die Flanke|in die Seite|in Seite oder Heck"],
    ["kreisen", "umkreis[" + L + "]*|herumfahren|Kreis nur"],
    ["schaden-tauschen", "Tausch Schaden|Tausch keine HP"],
    ["fokusfeuer", "Konzentrier dein Feuer|wenigsten HP|angeschlagenen? Gegner"],
    ["hp-ressource", "30 % HP"],
    ["seitenwahl", "wechsel früh die Seite"],
    ["sichtlinie", "Sichtlinie|Lampe|Rückweg"],
    ["tarnung", "Busch(?:es)?|Büschen?"],
    ["aufklaeren", "mit Blick auf die|aufdeck[" + L + "]*|deckst du auf|Aufklären|aufklären|klär[" + L + "]* auf"],
    ["zweite-reihe", "zweite(?:n)? Reihe"],
    ["front-halten", "(?:Halte|Halt|halten?) (?:die|eine|eure) Front|Front halten|Front hält|Hauptfront|Engstellen"],
    ["minikarte", "Minikarte"],
    ["basis", "Basis(?: einnehmen)?|Einnehmer|Einnahme"]
  ];
  var RE = new RegExp("(^|[^" + L + "])(" + TERMS.map(function (t) { return "(" + t[1] + ")"; }).join("|") + ")(?![" + L + "])", "i");

  // taktik.html liegt neben index.html; die App läuft auch unter /WoTB-Stats/Spielername
  function pageUrl() {
    var m = location.pathname.match(/^(.*?\/WoTB-Stats\/)/i);
    return (m ? m[1] : "") + "taktik.html";
  }

  function linkify(node) {
    if (!node || typeof document === "undefined") return node;
    var used = {};
    var url = pageUrl();
    var walker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT, null);
    var texts = [];
    while (walker.nextNode()) texts.push(walker.currentNode);
    texts.forEach(function (tn) {
      if (tn.parentNode.closest && tn.parentNode.closest("a, .improve-title, .ctip-title, .ctip-good")) return;
      var rest = tn.nodeValue, frag = document.createDocumentFragment(), changed = false;
      var guard = 0;
      while (rest && guard++ < 50) {
        var m = findNext(rest, used);
        if (!m) break;
        frag.appendChild(document.createTextNode(rest.slice(0, m.index)));
        var a = document.createElement("a");
        a.className = "term";
        a.href = url + "#" + m.id;
        a.target = "_blank";
        a.rel = "noopener";
        a.title = "Erklärung auf der Taktik-Seite";
        a.textContent = m.text;
        frag.appendChild(a);
        used[m.id] = true;
        changed = true;
        rest = rest.slice(m.index + m.text.length);
      }
      if (!changed) return;
      if (rest) frag.appendChild(document.createTextNode(rest));
      tn.parentNode.replaceChild(frag, tn);
    });
    return node;
  }

  /** Nächster noch nicht verlinkter Begriff im Text: { index, text, id } */
  function findNext(s, used) {
    var offset = 0;
    while (offset < s.length) {
      var m = RE.exec(s.slice(offset));
      if (!m) return null;
      var id = null;
      for (var i = 0; i < TERMS.length; i++) if (m[3 + i] !== undefined) { id = TERMS[i][0]; break; }
      var start = offset + m.index + m[1].length;
      if (id && !used[id]) return { index: start, text: m[2], id: id };
      offset = start + m[2].length;
    }
    return null;
  }

  /** Nur für Tests: welche Abschnitte ein Text verlinken würde. */
  function find(s) {
    var used = {}, out = [], rest = s, m;
    while ((m = findNext(rest, used))) { out.push(m.id); used[m.id] = true; rest = rest.slice(m.index + m.text.length); }
    return out;
  }

  var api = { linkify: linkify, find: find, TERMS: TERMS };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.Glossary = api;
})(this);
