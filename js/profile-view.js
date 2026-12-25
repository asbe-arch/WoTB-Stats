/* Darstellung des Spielerprofils: Einschätzung, Übersichtskarten, Verlaufsdiagramme, Spielstil-Balken. */
(function (root) {
  "use strict";

  var ROMAN = ["", "I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X"];
  var Classes = root.Classes;
  var SVGNS = "http://www.w3.org/2000/svg";

  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined && text !== null) e.textContent = text;
    return e;
  }
  function svg(tag, attrs) {
    var e = document.createElementNS(SVGNS, tag);
    Object.keys(attrs || {}).forEach(function (k) { e.setAttribute(k, attrs[k]); });
    return e;
  }
  function fmt(n, d) {
    if (n === null || n === undefined || isNaN(n)) return "–";
    return n.toLocaleString("de-DE", { maximumFractionDigits: d || 0, minimumFractionDigits: d || 0 });
  }
  function pct(x, d) { return x === null || x === undefined ? "–" : fmt(x * 100, d === undefined ? 1 : d) + " %"; }
  function ratio(x) { return x === null || x === undefined ? "–" : fmt(x, 2) + "×"; }
  function mmss(sec) {
    if (!sec) return "–";
    var m = Math.floor(sec / 60), s = Math.round(sec % 60);
    if (s === 60) { m += 1; s = 0; }
    return m + ":" + String(s).padStart(2, "0") + " min";
  }
  function dateStr(ms) { return new Date(ms).toLocaleDateString("de-DE", { day: "2-digit", month: "2-digit" }); }
  function dateLong(ms) { return new Date(ms).toLocaleDateString("de-DE", { day: "numeric", month: "long" }); }
  function tankLabel(t) { return t.name + " (" + ROMAN[t.tier] + ")"; }
  function cmp(v, ref, lowerBetter) {
    if (v === null || v === undefined || !ref) return "mid";
    var r = lowerBetter ? ref / v : v / ref;
    return r >= 1.03 ? "hi" : r <= 0.97 ? "lo" : "mid";
  }
  function word(v, ref, lowerBetter) {
    var c = cmp(v, ref, lowerBetter);
    return c === "hi" ? "über" : c === "lo" ? "unter" : "etwa auf";
  }

  // ---------- Bausteine ----------

  function kpi(label, value, vs, cls) {
    var d = el("div", "kpi");
    d.appendChild(el("div", "kpi-label", label));
    var v = el("div", "kpi-value " + (cls || ""), value);
    d.appendChild(v);
    if (vs) d.appendChild(el("div", "kpi-vs", vs));
    return d;
  }

  function narrow() { return window.innerWidth <= 560; }

  /** Antippen und mit dem Finger seitlich ziehen zeigt die Werte wie Überfahren mit der Maus. */
  function bindTouch(hit, move) {
    function t(e) { if (e.touches && e.touches[0]) move(e.touches[0]); }
    hit.addEventListener("touchstart", t, { passive: true });
    hit.addEventListener("touchmove", t, { passive: true });
  }

  /** Liniendiagramm mit Fadenkreuz und Tooltip beim Überfahren. */
  function lineChart(points, format, emptyText, xfmt) {
    xfmt = xfmt || dateStr;
    var wrap = el("div", "chart");
    if (!points || points.length < 2) {
      wrap.appendChild(el("p", "chart-empty muted", emptyText || "Hier erscheint ab morgen eine Kurve, wie sich deine Werte über die Tage entwickeln. Die App speichert dafür bei jedem Besuch einen Stand pro Tag."));
      return wrap;
    }
    // Auf dem Handy schmaler, aber höher zeichnen: gleiche Beschriftung wie am PC, gut lesbar
    var nw = narrow();
    var W = nw ? 340 : 575, H = nw ? 230 : 170, L = 50, R = nw ? 30 : 12, T = 12, B = 26;
    var xs = points.map(function (p) { return p.t; });
    var ys = points.map(function (p) { return p.v; });
    var x0 = Math.min.apply(null, xs), x1 = Math.max.apply(null, xs);
    var y0 = Math.min.apply(null, ys), y1 = Math.max.apply(null, ys);
    var pad = (y1 - y0) * 0.15 || Math.abs(y1) * 0.01 || 1;
    y0 -= pad; y1 += pad;
    if (xfmt.clamp01) { y0 = Math.max(0, y0); y1 = Math.min(1, y1); }
    function X(t) { return L + (t - x0) / (x1 - x0 || 1) * (W - L - R); }
    function Y(v) { return T + (1 - (v - y0) / (y1 - y0)) * (H - T - B); }

    var s = svg("svg", { viewBox: "0 0 " + W + " " + H, class: "chart-svg", role: "img" });
    for (var i = 0; i <= 3; i++) {
      var gv = y0 + (y1 - y0) * i / 3;
      var gy = Y(gv);
      s.appendChild(svg("line", { x1: L, x2: W - R, y1: gy, y2: gy, class: "grid" }));
      var tl = svg("text", { x: L - 8, y: gy + 4, class: "axis", "text-anchor": "end" });
      tl.textContent = format(gv);
      s.appendChild(tl);
    }
    var ticks = Math.min(5, points.length);
    for (var j = 0; j < ticks; j++) {
      var tt = x0 + (x1 - x0) * j / (ticks - 1);
      var xl = svg("text", { x: X(tt), y: H - 6, class: "axis", "text-anchor": nw ? "middle" : j === 0 ? "start" : j === ticks - 1 ? "end" : "middle" });
      xl.textContent = xfmt(Math.round(tt));
      s.appendChild(xl);
    }
    var d = points.map(function (p, k) { return (k ? "L" : "M") + X(p.t).toFixed(1) + " " + Y(p.v).toFixed(1); }).join(" ");
    var area = d + " L" + X(x1).toFixed(1) + " " + (H - B) + " L" + X(x0).toFixed(1) + " " + (H - B) + " Z";
    s.appendChild(svg("path", { d: area, class: "area" }));
    s.appendChild(svg("path", { d: d, class: "line" }));
    var last = points[points.length - 1];
    s.appendChild(svg("circle", { cx: X(last.t), cy: Y(last.v), r: 4, class: "dot" }));

    var cross = svg("line", { y1: T, y2: H - B, class: "cross", visibility: "hidden" });
    var hdot = svg("circle", { r: 5, class: "dot hover", visibility: "hidden" });
    s.appendChild(cross);
    s.appendChild(hdot);
    var hit = svg("rect", { x: L, y: 0, width: W - L - R, height: H, fill: "transparent" });
    s.appendChild(hit);
    wrap.appendChild(s);
    var tip = el("div", "chart-tip");
    tip.hidden = true;
    wrap.appendChild(tip);

    function move(ev) {
      var rect = s.getBoundingClientRect();
      var px = (ev.clientX - rect.left) / rect.width * W;
      var best = points[0];
      points.forEach(function (p) { if (Math.abs(X(p.t) - px) < Math.abs(X(best.t) - px)) best = p; });
      var cx = X(best.t), cy = Y(best.v);
      cross.setAttribute("x1", cx); cross.setAttribute("x2", cx); cross.setAttribute("visibility", "visible");
      hdot.setAttribute("cx", cx); hdot.setAttribute("cy", cy); hdot.setAttribute("visibility", "visible");
      tip.hidden = false;
      tip.textContent = (best.label || xfmt(best.t)) + ": " + format(best.v);
      var left = cx / W * rect.width;
      tip.style.left = Math.max(40, Math.min(rect.width - 40, left)) + "px";
      tip.style.top = (cy / H * rect.height - 34) + "px";
    }
    function leave() { cross.setAttribute("visibility", "hidden"); hdot.setAttribute("visibility", "hidden"); tip.hidden = true; }
    hit.addEventListener("mousemove", move);
    bindTouch(hit, move);
    hit.addEventListener("mouseleave", leave);
    return wrap;
  }

  /**
   * Säulen je Gefecht (grün Sieg, rot Niederlage) plus Linie für den Schnitt der letzten 10.
   * rounds: Ergebnis von Profile.lastRounds, key: Kennzahl.
   */
  function roundsChart(rounds, key, format) {
    var wrap = el("div", "chart");
    var W = narrow() ? 340 : 575, H = narrow() ? 240 : 180, L = 50, R = 10, T = 12, B = 26;
    var vals = rounds.map(function (p) { return p[key]; });
    var max = Math.max.apply(null, vals.concat([1])) * 1.1;
    var n = rounds.length;
    var slot = (W - L - R) / n;
    var bw = Math.max(2, slot - (narrow() ? 1 : 2));
    function X(i) { return L + i * slot + (slot - bw) / 2; }
    function Y(v) { return T + (1 - v / max) * (H - T - B); }
    var s = svg("svg", { viewBox: "0 0 " + W + " " + H, class: "chart-svg", role: "img" });
    for (var g = 0; g <= 3; g++) {
      var gv = max * g / 3, gy = Y(gv);
      s.appendChild(svg("line", { x1: L, x2: W - R, y1: gy, y2: gy, class: "grid" }));
      var tl = svg("text", { x: L - 8, y: gy + 4, class: "axis", "text-anchor": "end" });
      tl.textContent = format(gv);
      s.appendChild(tl);
    }
    var bars = [];
    rounds.forEach(function (p, i) {
      var cls = p.winRate >= 0.99 ? "win" : p.winRate <= 0.01 ? "loss" : "mixed";
      var r = svg("rect", { x: X(i), y: Y(p[key]), width: bw, height: Math.max(1, H - B - Y(p[key])), rx: Math.min(3, bw / 2), class: "rbar " + cls });
      s.appendChild(r);
      bars.push(r);
    });
    // Schnitt der letzten 10 Gefechte
    var pts = rounds.map(function (p, i) {
      var from = Math.max(0, i - 9), sum = 0, cnt = 0;
      for (var k = from; k <= i; k++) { sum += rounds[k][key] * rounds[k].n; cnt += rounds[k].n; }
      return { x: X(i) + bw / 2, y: Y(sum / cnt) };
    });
    if (n >= 2) s.appendChild(svg("path", { d: pts.map(function (q, i) { return (i ? "L" : "M") + q.x.toFixed(1) + " " + q.y.toFixed(1); }).join(" "), class: "avgline" }));
    [0, n - 1].forEach(function (i, j) {
      var xl = svg("text", { x: j ? W - R : L, y: H - 6, class: "axis", "text-anchor": j ? "end" : "start" });
      xl.textContent = j ? "neuestes" : "ältestes";
      s.appendChild(xl);
    });
    var hit = svg("rect", { x: L, y: 0, width: W - L - R, height: H, fill: "transparent" });
    s.appendChild(hit);
    wrap.appendChild(s);
    var tip = el("div", "chart-tip");
    tip.hidden = true;
    wrap.appendChild(tip);
    function move(ev) {
      var rect = s.getBoundingClientRect();
      var px = (ev.clientX - rect.left) / rect.width * W;
      var i = Math.max(0, Math.min(n - 1, Math.floor((px - L) / slot)));
      var p = rounds[i];
      bars.forEach(function (b, k) { b.classList.toggle("dim", k !== i); });
      tip.hidden = false;
      var res = p.n > 1 ? p.n + " Runden" : p.winRate >= 0.99 ? "Sieg" : p.winRate <= 0.01 ? "Niederlage" : "Unentschieden";
      tip.textContent = p.name + " · " + res + ": " + format(p[key]);
      tip.style.left = Math.max(70, Math.min(rect.width - 70, (X(i) + bw / 2) / W * rect.width)) + "px";
      tip.style.top = (Y(p[key]) / H * rect.height - 34) + "px";
    }
    function leave() { bars.forEach(function (b) { b.classList.remove("dim"); }); tip.hidden = true; }
    hit.addEventListener("mousemove", move);
    bindTouch(hit, move);
    hit.addEventListener("mouseleave", leave);
    var legend = el("div", "legend muted small");
    var hasMixed = rounds.some(function (p) { return p.winRate > 0.01 && p.winRate < 0.99; });
    [["win", "Sieg"], ["loss", "Niederlage"], hasMixed ? ["mixed", "mehrere Runden zusammengefasst"] : null, ["avg", "Schnitt der letzten 10"]].filter(Boolean).forEach(function (x) {
      var it = el("span", "legend-item");
      it.appendChild(el("i", "sw " + x[0]));
      it.appendChild(document.createTextNode(x[1]));
      legend.appendChild(it);
    });
    wrap.appendChild(legend);
    return wrap;
  }

  /**
   * Zeile mit Abweichungsbalken: Mitte = Richtwert, nach rechts (grün) besser, nach links (rot) schlechter.
   * Ganz außen ist ±50 % Abweichung.
   */
  function bar(label, value, ref, text, refText, lowerBetter) {
    var row = el("div", "drow");
    row.appendChild(el("span", "drow-label", label));
    row.appendChild(el("span", "drow-val", text));
    row.appendChild(el("span", "drow-ref", refText));
    var r = value && ref ? (lowerBetter ? ref / value : value / ref) : null;
    var dev = r === null ? 0 : r - 1;
    var track = el("div", "dbar");
    var fill = el("div", "dbar-fill " + cmp(value, ref, lowerBetter));
    var w = Math.min(Math.abs(dev) / 0.5, 1) * 50;
    fill.style.width = Math.max(w, r === null ? 0 : 1.5) + "%";
    if (dev >= 0) fill.style.left = "50%"; else fill.style.right = "50%";
    track.appendChild(fill);
    row.appendChild(track);
    var d = Math.round(dev * 100);
    row.appendChild(el("span", "drow-dev c-" + cmp(value, ref, lowerBetter), r === null ? "–" : (d > 0 ? "+" : d < 0 ? "−" : "±") + Math.abs(d) + " %"));
    return row;
  }

  function barHeader() {
    var row = el("div", "drow drow-head");
    ["", "Du", "Richtwert", "schlechter · besser", ""].forEach(function (t, i) {
      row.appendChild(el("span", i === 3 ? "dbar-head" : "", t));
    });
    return row;
  }

  function card(cls, title, foldId, defOpen) {
    var c = el("section", "card pcard " + (cls || ""));
    if (title) {
      var h = el("h2", "ptitle", title);
      c.appendChild(h);
      if (foldId) fold(c, h, foldId, defOpen);
    }
    return c;
  }

  /** Bereich auf- und zuklappbar machen (Zustand merkt sich der Browser). */
  function fold(box, head, id, defOpen) { return window.Fold ? Fold.make(box, head, "profil-" + id, defOpen) : box; }

  /** Mehrere Karten unter einer gemeinsamen, klappbaren Überschrift. */
  function block(id, title, inner, defOpen) {
    var b = el("section", "pblock");
    var h = el("h2", "section-title", title);
    b.appendChild(h);
    b.appendChild(inner);
    return fold(b, h, id, defOpen);
  }

  function tipBox(text) { return linkTerms(el("div", "ptip", text)); }
  function linkTerms(n) { return window.Glossary ? Glossary.linkify(n) : n; }

  // ---------- Textbausteine ----------

  /** Zielwert: unter dem Richtwert → Richtwert, sonst 5 % besser als jetzt. */
  function target(v, ref, lowerBetter) {
    if (v === null || v === undefined || !ref) return null;
    if (lowerBetter) return v > ref ? ref : v / 1.05;
    return v < ref ? ref : v * 1.05;
  }

  function cellText(w) {
    var v = w.area === "survival" ? pct(w.value, 0) + " überlebt" : w.area === "spotted" ? fmt(w.value, 2) + " aufgeklärt" : fmt(w.value) + " Schaden";
    var r = w.area === "survival" ? pct(w.bench, 0) : w.area === "spotted" ? fmt(w.bench, 2) : fmt(w.bench);
    return Classes.TYPE_PLURAL[w.type] + ", Stufe " + ROMAN[w.tier] + " (" + v + ", " + Profile.refWord(w.real) + " " + r + ")";
  }

  function stepsBox(list) {
    var u = el("ul", "steps");
    list.forEach(function (x) { u.appendChild(el("li", null, x)); });
    return u;
  }

  /*
   * Schaden: nur deine eigenen Werte, Richtwerte ausschließlich je Typ und Stufe (keine Mischwerte).
   */
  function damageTexts(m, cs) {
    var t = "Du verursachst " + fmt(m.damage) + " und erhältst " + fmt(m.damageReceived) + " Schaden pro Gefecht, Schadensverhältnis " + ratio(m.damageRatio) + ".";
    var g = Profile.strongestCell(cs, ["damage"]);
    var good = g ? "Stark: " + cellText(g) + "." : (m.damageRatio >= 1 ? "Du machst mehr Schaden, als du einsteckst (Verhältnis " + ratio(m.damageRatio) + ")." : "");
    var w = Profile.weakestCell(cs, ["damage"]);
    var steps;
    if (w) {
      t += " Am meisten Schaden fehlt dir hier: " + cellText(w) + ".";
      steps = Classes.steps(w.type, "damage", 3);
    } else if (cs.length) {
      t += " Auf allen Stufen und Typen liegst du beim Schaden über " + (cs.some(function (c) { return c.bench.real > 0.5; }) ? "dem Schnitt aller Spieler." : "dem Richtwert.");
      var main = cs.slice().sort(function (x, y) { return y.battles - x.battles; })[0];
      steps = Classes.steps(main.type, "damage", 2);
    } else steps = Classes.steps(null, "damage", 2);
    return { text: t, good: good, steps: steps };
  }

  function winTexts(m, b, vi) {
    var t = "Siegquote " + pct(m.winRate) + ", " + Profile.refWord(b.realShare) + " " + pct(b.winRate) + ".";
    var tiers = vi.tiers.slice().sort(function (x, y) { return y.winRate - x.winRate; });
    var tip, good = m.winRate >= b.winRate ? "Du gewinnst " + pct(m.winRate) + " deiner Gefechte, mehr als " + (b.realShare > 0.5 ? "der Schnitt aller Spieler auf deinen Panzern" : "ein typischer Spieler") + " (" + pct(b.winRate, 0) + ")." : "";
    if (tiers.length && tiers[0].winRate > 0.5) good = (good ? good + " " : "") + "Auf Stufe " + ROMAN[tiers[0].tier] + " gewinnst du " + pct(tiers[0].winRate) + ".";
    if (tiers.length >= 2) {
      var top = tiers[0], low = tiers[tiers.length - 1];
      t += " Stärkste Stufe " + ROMAN[top.tier] + " (" + pct(top.winRate) + "), schwächste Stufe " + ROMAN[low.tier] + " (" + pct(low.winRate) + ").";
      tip = low.winRate < 0.5
        ? "Spiel Stufe " + ROMAN[low.tier] + " vorerst nicht mehr, dort verlierst du mehr als du gewinnst. Spiel Stufe " + ROMAN[top.tier] + ", bis deine Siegquote " + pct(target(m.winRate, b.winRate), 1) + " erreicht."
        : "Ziel: Siegquote " + pct(target(m.winRate, b.winRate), 1) + ". " + Profile.areaTip("winRate", b);
    } else {
      tip = "Ziel: Siegquote " + pct(target(m.winRate, b.winRate), 1) + ". " + Profile.areaTip("winRate", b);
    }
    return { text: t, good: good, tip: tip };
  }

  function battleTexts(m, b) {
    if (!m.battlesPerYear) return { text: "Du hast " + fmt(m.battles) + " Gefechte gespielt.", tip: "" };
    var t = "Etwa " + fmt(m.battlesPerYear) + " Gefechte pro Jahr, Richtwert " + fmt(b.battlesPerYear) + ". Insgesamt " + fmt(m.battles) + " Gefechte.";
    var tip = m.battlesPerYear >= b.battlesPerYear
      ? "Mehr spielen bringt dich nicht weiter. Hör nach 3 Niederlagen in Folge auf und spiel lieber weniger, dafür konzentriert."
      : "Spiel regelmäßig, mindestens 5 Gefechte an 4 Tagen pro Woche, und zwar immer mit demselben Panzer, bis er sitzt.";
    return { text: t, good: m.battlesPerYear >= b.battlesPerYear ? "Du spielst regelmäßig und sammelst viel Erfahrung." : "", tip: tip };
  }

  var STYLE_GOAL = {
    spotted: ["aufgeklärte Gegner pro Gefecht", function (v) { return fmt(v, 2); }],
    accuracy: ["Trefferquote", function (v) { return pct(v, 0); }],
    frags: ["Abschüsse pro Gefecht", function (v) { return fmt(v, 2); }],
    survival: ["Überlebensrate", function (v) { return pct(v, 0); }],
    hpLeft: ["Rest-HP pro Gefecht", function (v) { return pct(v, 0); }],
    rof: ["Schüsse pro Minute", function (v) { return fmt(v, 1); }],
    shots: ["Schüsse pro Gefecht", function (v) { return fmt(v, 1); }]
  };

  function styleTexts(m, cs) {
    var t = "Aufklärung " + fmt(m.spotted, 2) + ", überlebt " + pct(m.survival, 0);
    if (m.accuracy !== null) t += ", Treffer " + pct(m.accuracy);
    t += " (über alle Panzer, ohne Richtwert, weil der vom Typ abhängt).";
    var g = Profile.strongestCell(cs, ["spotted", "survival"]);
    var good = g ? "Stark: " + cellText(g) + "." : "";
    var w = Profile.weakestCell(cs, ["spotted", "survival"]);
    var steps = [];
    if (w) {
      t += " Schwächster Punkt: " + cellText(w) + ".";
      steps = Classes.steps(w.type, w.area, 3);
    }
    return { text: t, good: good, steps: steps };
  }

  // ---------- Werte nach Stufe, Nation, Typ ----------

  var NATION_SHORT = { ussr: "UdSSR", germany: "DE", usa: "USA", france: "FR", uk: "GB", japan: "JP", china: "CN", european: "EU", other: "Hybrid", czech: "CZ", sweden: "SE", poland: "PL", italy: "IT" };

  var GROUP_BY = [
    { key: "tier", label: "Stufe" },
    { key: "nation", label: "Nation" },
    { key: "type", label: "Typ" }
  ];

  // Kennzahlen für die Linie. Ohne Richtwert: eine Gruppe (Stufe, Nation oder Typ) mischt immer Typen oder Stufen.
  var GROUP_METRICS = [
    { key: "winRate", label: "Siegquote", f: function (v) { return pct(v, 1); }, axis: function (v) { return pct(v, 0); } },
    { key: "battles", label: "Gefechte", f: function (v) { return fmt(v); } },
    { key: "damageRatio", label: "Schadensverhältnis", f: function (v) { return fmt(v, 2); } },
    { key: "kd", label: "Abschüsse pro Tod (K/D)", f: function (v) { return fmt(v, 2); }, frags: true },
    { key: "damage", label: "Schaden pro Gefecht", f: function (v) { return fmt(v); } },
    { key: "frags", label: "Abschüsse pro Gefecht", f: function (v) { return fmt(v, 2); }, frags: true },
    { key: "hits", label: "Treffer pro Gefecht", f: function (v) { return fmt(v, 1); } },
    { key: "spotted", label: "Aufklärung pro Gefecht", f: function (v) { return fmt(v, 2); } },
    { key: "accuracy", label: "Trefferquote", f: function (v) { return pct(v, 1); }, axis: function (v) { return pct(v, 0); } },
    { key: "survival", label: "Überlebensrate", f: function (v) { return pct(v, 1); }, axis: function (v) { return pct(v, 0); } },
    { key: "xp", label: "Ø EP", f: function (v) { return fmt(v); } }
  ];

  var TYPE_AXIS = { lightTank: "Leicht", mediumTank: "Mittel", heavyTank: "Schwer", "AT-SPG": "JgPz" };

  function groupName(by, key, short) {
    if (key === "?") return short && narrow() ? "Unbek." : "Unbekannt";
    if (by === "type" && short) return TYPE_AXIS[key] || key;
    if (by === "tier") return short ? ROMAN[key] : "Stufe " + ROMAN[key];
    if (by === "nation") return short ? (NATION_SHORT[key] || key) : (Classes.NATION_LABEL[key] || key);
    return short ? (Classes.TYPE_SHORT[key] || key) : (Classes.TYPE_PLURAL[key] || key);
  }

  function niceMax(v) {
    if (v <= 0) return 1;
    var p = Math.pow(10, Math.floor(Math.log10(v)));
    var steps = [1, 2, 2.5, 5, 10];
    for (var i = 0; i < steps.length; i++) if (steps[i] * p >= v) return steps[i] * p;
    return 10 * p;
  }

  /** Gestapelte Säulen (Siege, Niederlagen, Unentschieden) je Gruppe plus Linie für die gewählte Kennzahl, rechte Achse. */
  function groupChart(gs, by, metric) {
    var wrap = el("div", "chart");
    var groups = gs.groups;
    var n = groups.length;
    // Viele Gruppen auf schmalem Bildschirm: Beschriftung schräg, damit nichts überlappt
    var tilt = narrow() && n > 6 && by !== "tier";
    var W = narrow() ? 340 : 900, H = (narrow() ? 260 : 250) + (tilt ? 22 : 0), L = 46, R = 46, T = 12, B = tilt ? 48 : 26;
    var maxB = niceMax(Math.max.apply(null, groups.map(function (g) { return g.battles; }).concat([1])));
    var hasLine = metric.key !== "battles";
    var vals = groups.map(function (g) { return g[metric.key]; }).filter(function (v) { return v !== null && v !== undefined; });
    var benchVals = metric.bench ? groups.map(function (g) { return g.bench ? g.bench[metric.bench] : null; }).filter(function (v) { return v !== null; }) : [];
    var all = vals.concat(benchVals);
    var lo = Math.min.apply(null, all), hi = Math.max.apply(null, all);
    if (!all.length) { lo = 0; hi = 1; }
    var pad = (hi - lo) * 0.15 || Math.abs(hi) * 0.1 || 0.1;
    var y0 = Math.max(0, lo - pad), y1 = hi + pad;
    var slot = (W - L - R) / Math.max(n, 1);
    var bw = Math.min(46, slot * 0.62);
    function X(i) { return L + i * slot + slot / 2; }
    function YB(v) { return T + (1 - v / maxB) * (H - T - B); }
    function YL(v) { return T + (1 - (v - y0) / (y1 - y0 || 1)) * (H - T - B); }
    var axisF = metric.axis || metric.f;
    var s = svg("svg", { viewBox: "0 0 " + W + " " + H, class: "chart-svg", role: "img" });
    for (var g = 0; g <= 4; g++) {
      var gy = T + g / 4 * (H - T - B);
      s.appendChild(svg("line", { x1: L, x2: W - R, y1: gy, y2: gy, class: "grid" }));
      var tl = svg("text", { x: L - 6, y: gy + 4, class: "axis", "text-anchor": "end" });
      tl.textContent = fmt(maxB * (1 - g / 4));
      s.appendChild(tl);
      if (hasLine) {
        var tr = svg("text", { x: W - R + 6, y: gy + 4, class: "axis axis-line", "text-anchor": "start" });
        tr.textContent = axisF(y1 - (y1 - y0) * g / 4);
        s.appendChild(tr);
      }
    }
    var cols = [];
    groups.forEach(function (gr, i) {
      var x = X(i) - bw / 2, base = H - B, grp = svg("g", { class: "gcol" + (gr.unknown ? " unknown" : "") });
      [["win", gr.wins], ["loss", gr.losses], ["draw", gr.draws]].forEach(function (p) {
        if (!p[1]) return;
        var h = (H - T - B) * p[1] / maxB;
        grp.appendChild(svg("rect", { x: x, y: base - h, width: bw, height: Math.max(h, 0.5), class: "gbar " + p[0] }));
        base -= h;
      });
      s.appendChild(grp);
      cols.push(grp);
      var xl = tilt
        ? svg("text", { x: X(i) + 4, y: H - B + 14, class: "axis", "text-anchor": "end", transform: "rotate(-40 " + (X(i) + 4) + " " + (H - B + 14) + ")" })
        : svg("text", { x: X(i), y: H - 8, class: "axis", "text-anchor": "middle" });
      xl.textContent = groupName(by, gr.key, true);
      s.appendChild(xl);
    });
    if (hasLine) {
      if (benchVals.length) {
        var bp = [];
        groups.forEach(function (gr, i) { if (gr.bench) bp.push((bp.length ? "L" : "M") + X(i).toFixed(1) + " " + YL(gr.bench[metric.bench]).toFixed(1)); });
        if (bp.length) s.appendChild(svg("path", { d: bp.join(" "), class: "benchline" }));
      }
      var lp = [];
      groups.forEach(function (gr, i) { var v = gr[metric.key]; if (v !== null && v !== undefined) lp.push((lp.length ? "L" : "M") + X(i).toFixed(1) + " " + YL(v).toFixed(1)); });
      if (lp.length > 1) s.appendChild(svg("path", { d: lp.join(" "), class: "line" }));
      groups.forEach(function (gr, i) { var v = gr[metric.key]; if (v !== null && v !== undefined) s.appendChild(svg("circle", { cx: X(i), cy: YL(v), r: 4, class: "dot" })); });
    }
    var hit = svg("rect", { x: L, y: 0, width: W - L - R, height: H, fill: "transparent" });
    s.appendChild(hit);
    wrap.appendChild(s);
    var tip = el("div", "chart-tip gtip");
    tip.hidden = true;
    wrap.appendChild(tip);
    function move(ev) {
      var rect = s.getBoundingClientRect();
      var px = (ev.clientX - rect.left) / rect.width * W;
      var i = Math.max(0, Math.min(n - 1, Math.floor((px - L) / slot)));
      var gr = groups[i];
      cols.forEach(function (c, k) { c.classList.toggle("dim", k !== i); });
      tip.hidden = false;
      tip.innerHTML = "";
      tip.appendChild(el("b", null, groupName(by, gr.key) + (gr.unknown ? " (" + gr.tanks + " Panzer ohne Eintrag bei Wargaming)" : "")));
      tip.appendChild(el("div", null, fmt(gr.battles) + " Gefechte: " + fmt(gr.wins) + " Siege, " + fmt(gr.losses) + " Niederlagen" + (gr.draws ? ", " + fmt(gr.draws) + " unentschieden" : "")));
      if (hasLine) {
        var v = gr[metric.key];
        var line = metric.label + ": " + (v === null || v === undefined ? "–" : metric.f(v));
        if (metric.bench && gr.bench) line += " (Richtwert " + metric.f(gr.bench[metric.bench]) + ")";
        tip.appendChild(el("div", null, line));
      }
      tip.style.left = Math.max(110, Math.min(rect.width - 110, X(i) / W * rect.width)) + "px";
      tip.style.top = "4px";
    }
    function leave() { cols.forEach(function (c) { c.classList.remove("dim"); }); tip.hidden = true; }
    hit.addEventListener("mousemove", move);
    bindTouch(hit, move);
    hit.addEventListener("mouseleave", leave);
    var legend = el("div", "legend muted small");
    [["win", "Siege"], ["loss", "Niederlagen"], ["draw", "Unentschieden"], hasLine ? ["avg", metric.label + " (rechte Achse)"] : null,
      hasLine && benchVals.length ? ["bench", "Richtwert für Stufe und Typ"] : null].filter(Boolean).forEach(function (x) {
      var it = el("span", "legend-item");
      it.appendChild(el("i", "sw " + x[0]));
      it.appendChild(document.createTextNode(x[1]));
      legend.appendChild(it);
    });
    wrap.appendChild(legend);
    return wrap;
  }

  /** Tabelle je Gruppe: nur deine Werte. Richtwerte gibt es nur je Typ und Stufe (unten bei den Panzertypen). */
  function groupTable(gs, by) {
    var box = el("div", "gtable-wrap");
    var t = el("table", "gtable");
    var head = el("tr");
    [({ tier: "Stufe", nation: "Nation", type: "Typ" })[by], "Gefechte", "Siege", "Ø Schaden", "Aufklärung", "Überlebt", "Verhältnis", "Treffer"].forEach(function (h) {
      head.appendChild(el("th", null, h));
    });
    var thead = el("thead"); thead.appendChild(head); t.appendChild(thead);
    var tb = el("tbody");
    gs.groups.forEach(function (g) {
      var tr = el("tr", g.unknown ? "unknown" : "");
      [
        [groupName(by, g.key), ""],
        [fmt(g.battles), ""],
        [pct(g.winRate, 1), "c-" + cmp(g.winRate, 0.5)],
        [fmt(g.damage), ""],
        [fmt(g.spotted, 2), ""],
        [pct(g.survival, 0), ""],
        [fmt(g.damageRatio, 2), ""],
        [pct(g.accuracy, 0), ""]
      ].forEach(function (c) { tr.appendChild(el("td", c[1], c[0])); });
      tb.appendChild(tr);
    });
    t.appendChild(tb);
    box.appendChild(t);
    return box;
  }

  function groupCard(data) {
    var c = card("pgroups", "Werte nach Stufe, Nation und Typ", "stufe", false);
    var state = { by: "tier", metric: GROUP_METRICS[0] };
    var cache = {};
    function gsFor(by) { return cache[by] || (cache[by] = Profile.groupStats(data.tanks, data.vehicles, by)); }
    if (!gsFor("tier").groups.length) {
      c.appendChild(el("p", "muted", "Sobald deine Panzerstatistik geladen ist, siehst du hier deine Werte nach Stufe, Nation und Typ."));
      return c;
    }
    c.appendChild(el("p", "chart-sub muted small", "Säulen: deine Gefechte, aufgeteilt in Siege, Niederlagen und Unentschieden. Linie: die gewählte Kennzahl."));
    var row = el("div", "seg-row");
    row.appendChild(el("span", "seg-label muted small", "Aufteilen nach:"));
    var seg = el("div", "seg");
    GROUP_BY.forEach(function (o) {
      var btn = el("button", "seg-btn", o.label);
      btn.type = "button";
      btn.dataset.key = o.key;
      btn.addEventListener("click", function () { state.by = o.key; draw(); });
      seg.appendChild(btn);
    });
    row.appendChild(seg);
    row.appendChild(el("span", "seg-label muted small", "Kennzahl:"));
    var sel = el("select", "gselect");
    var hasFrags = gsFor("tier").hasFrags;
    GROUP_METRICS.forEach(function (m, i) {
      var o = el("option", null, m.label + (m.frags && !hasFrags ? " (nicht verfügbar)" : ""));
      o.value = String(i);
      if (m.frags && !hasFrags) o.disabled = true;
      sel.appendChild(o);
    });
    sel.addEventListener("change", function () { state.metric = GROUP_METRICS[Number(sel.value)]; draw(); });
    row.appendChild(sel);
    c.appendChild(row);
    var holder = el("div");
    c.appendChild(holder);
    var note = el("p", "muted small pnote");
    c.appendChild(note);
    function draw() {
      Array.prototype.forEach.call(seg.children, function (b) { b.classList.toggle("active", b.dataset.key === state.by); });
      var gs = gsFor(state.by);
      holder.innerHTML = "";
      holder.appendChild(groupChart(gs, state.by, state.metric));
      holder.appendChild(groupTable(gs, state.by));
      var unk = gs.groups.filter(function (g) { return g.unknown; })[0];
      var txt = "Ohne Richtwerte: Eine Stufe mischt Leichte, Mittlere, Schwere und Jagdpanzer, ein Typ mischt Stufen. Richtwerte vergleicht die App nur je Typ und Stufe, unten bei deinen Panzertypen.";
      if (unk) txt += " „Unbekannt“: " + unk.tanks + " Panzer mit " + fmt(unk.battles) + " Gefechten fehlen in der Panzerliste von Wargaming, deshalb kennt die App ihre Stufe, Nation und ihren Typ nicht.";
      if (!gs.hasFrags) txt += " Abschüsse pro Panzer liefert Wargaming nicht, deshalb fehlen K/D und Abschüsse pro Gefecht in dieser Ansicht.";
      note.textContent = txt;
    }
    draw();

    // Kritische Hinweise je Klasse
    var tips = Profile.classTips(data.tanks, data.vehicles);
    if (tips.length) {
      var tb = el("div", "ctips");
      tb.appendChild(el("div", "eyebrow", "So spielst du deine Panzertypen besser"));
      tips.forEach(function (t) {
        var it = el("div", "ctip " + (t.bad ? "bad" : "ok"));
        it.appendChild(el("div", "ctip-title", Classes.TYPE_PLURAL[t.type] + " · " + fmt(t.battles) + " Gefechte"));
        if (t.good) { var gd = el("div", "ctip-good"); gd.appendChild(el("b", null, "Das läuft gut: ")); gd.appendChild(document.createTextNode(t.good)); it.appendChild(gd); }
        it.appendChild(el("div", null, t.text));
        if (t.steps && t.steps.length) it.appendChild(stepsBox(t.steps));
        linkTerms(it); // Titel und "Das läuft gut" bleiben ohne Links
        if (t.tiers && t.tiers.length) {
          // Richtwerte nur je Stufe dieses Typs
          var spot = t.type === "lightTank" || t.type === "mediumTank";
          var tt = el("table", "gtable ttable");
          var hr = el("tr");
          var rw = t.tiers.some(function (x) { return x.bench.real > 0.5; }) ? "Ø alle" : "Richtw.";
          ["Stufe", "Gefechte", "Schaden", rw, "Ziel"].concat(spot ? ["Aufkl.", rw] : []).concat(["Überlebt", rw]).forEach(function (h) { hr.appendChild(el("th", null, h)); });
          var th = el("thead"); th.appendChild(hr); tt.appendChild(th);
          var tbody = el("tbody");
          t.tiers.forEach(function (x) {
            var tr = el("tr");
            [[ROMAN[x.tier], ""], [fmt(x.battles), ""], [fmt(x.damage), "c-" + cmp(x.damage, x.bench.damage)], [fmt(x.bench.damage), "muted"], [fmt(x.target), ""]]
              .concat(spot ? [[fmt(x.spotted, 2), "c-" + cmp(x.spotted, x.bench.spotted)], [fmt(x.bench.spotted, 2), "muted"]] : [])
              .concat([[pct(x.survival, 0), "c-" + cmp(x.survival, x.bench.survival)], [pct(x.bench.survival, 0), "muted"]])
              .forEach(function (c) { tr.appendChild(el("td", c[1], c[0])); });
            tbody.appendChild(tr);
          });
          tt.appendChild(tbody);
          var tw = el("div", "gtable-wrap ttable-wrap");
          tw.appendChild(tt);
          it.appendChild(tw);
        }
        tb.appendChild(it);
      });
      c.appendChild(tb);
    }
    return c;
  }

  // ---------- Vergleich mit allen Spielern je Panzer ----------

  function pctCls(x) { return x === null || x === undefined ? "mid" : x >= 60 ? "hi" : x >= 40 ? "mid" : "lo"; }

  /** Balken 0–100 % mit Zahl: wie viel Prozent der Spieler man auf dem Panzer hinter sich hat. */
  function pctCell(x) {
    var td = el("td", "pctcell");
    if (x === null || x === undefined) { td.textContent = "–"; return td; }
    var v = Math.round(x);
    var wrap = el("span", "pctbar");
    var fill = el("span", "pctbar-fill " + (v >= 60 ? "hi" : v >= 40 ? "mid" : "lo"));
    fill.style.width = Math.max(3, v) + "%";
    wrap.appendChild(fill);
    td.appendChild(wrap);
    td.appendChild(el("span", "pctnum c-" + (v >= 60 ? "hi" : v >= 40 ? "mid" : "lo"), v >= 90 ? "> 90 %" : v < 10 ? "< 10 %" : v + " %"));
    return td;
  }

  /**
   * Knöpfe zum Aktualisieren: BlitzStars sperrt automatische Abrufe, deshalb öffnet der Nutzer die Datei
   * im Browser, speichert sie und wählt sie hier aus. Die App rechnet sie um und merkt sie sich im Browser.
   */
  // Bleibt über das Neuzeichnen alle 10 s erhalten (sonst klappt alles zu und Meldungen verschwinden).
  var ui = { updOpen: false, msg: "", msgCls: "", allTanks: false };

  /** Meldung nach dem Laden: Datum der Datei, Rechenstand bei BlitzStars und was sich geändert hat. */
  function importMsg(inf) {
    var t = "Fertig: Werte für " + fmt(inf.count) + " Panzer übernommen.";
    if (inf.fetched) t += " Datei vom " + dateLong(Date.parse(inf.fetched)) + ".";
    var ch = inf.changes;
    var calc = inf.updated ? dateLong(Date.parse(inf.updated)) : null;
    if (ch && ch.same) {
      t += " Die Werte sind genau dieselben wie vorher" + (calc ? ": BlitzStars hat seit dem " + calc + " nichts neu berechnet." : ".");
    } else {
      if (calc) t += " BlitzStars hat die Werte zuletzt am " + calc + " berechnet.";
      if (ch) t += " " + (ch.changed === 1 ? "1 Panzer hat" : fmt(ch.changed) + " Panzer haben") + " neue Werte" +
        (ch.added ? ", " + fmt(ch.added) + " sind neu dazugekommen" : "") + ".";
    }
    return t;
  }

  function say(text, cls) {
    ui.msg = text; ui.msgCls = cls || "";
    // die Box kann inzwischen neu gezeichnet sein: dann die aktuelle Meldungszeile nehmen
    Array.prototype.forEach.call(document.querySelectorAll(".tupdate-msg"), function (m) { m.className = "tupdate-msg small" + (cls ? " " + cls : ""); m.textContent = text; });
  }
  function sayError(e) { say((e && e.message) || "Die Datei konnte nicht gelesen werden.", "c-lo"); }

  function button(cls, text, onClick) {
    var b = el("button", cls, text);
    b.type = "button";
    b.addEventListener("click", onClick);
    return b;
  }

  function updateBox(onDone) {
    var box = el("div", "tupdate");
    box.appendChild(el("div", "eyebrow", "Werte aktualisieren"));
    var folderOk = !!window.AvgFolder && AvgFolder.supported();
    var folder = folderOk ? AvgFolder.info() : null;
    function done(inf) { ui.updOpen = true; say(importMsg(inf), "c-hi"); onDone(); }

    var steps = el("ol", "tupdate-steps");
    var s1 = el("li");
    var a = el("a", "btnlink", "BlitzStars-Datei öffnen");
    a.href = TankAvg.URL_RAW; a.target = "_blank"; a.rel = "noopener";
    if (folder) a.addEventListener("click", function () { AvgFolder.watch(done, sayError); });
    s1.appendChild(a);
    s1.appendChild(el("span", "muted small", " Es öffnet sich ein neuer Tab mit viel Text. Warte, bis er ganz geladen ist."));
    var s2 = el("li");
    s2.appendChild(el("span", null, folder ? "Dort Strg+S drücken und die Datei im Ordner „" + folder.name + "“ speichern."
      : "Dort Strg+S drücken (am Handy: Teilen → Speichern) und die Datei speichern."));
    var s3 = el("li");

    var input = el("input");
    input.type = "file"; input.accept = ".json,.htm,.html,.txt,application/json,text/html,text/plain"; input.hidden = true;
    var pick = button(folder ? "ghost small" : "primary small", folder ? "Andere Datei auswählen" : "Gespeicherte Datei auswählen", function () { input.click(); });
    input.addEventListener("change", function () {
      var f = input.files && input.files[0];
      if (!f) return;
      say("Datei wird gelesen …");
      f.text().then(function (text) { done(TankAvg.importText(text, f.lastModified)); })
        .catch(sayError).then(function () { input.value = ""; });
    });

    function chooseFolder() {
      AvgFolder.choose().then(function (f) {
        if (!f) return null;
        say("Ordner „" + f.name + "“ ist festgelegt.", "c-hi");
        onDone();
        return AvgFolder.check().then(function (inf) { if (inf) done(inf); });
      }).catch(sayError);
    }

    if (folder) {
      s3.appendChild(button("primary small", "Neue Werte einlesen", function () {
        say("Datei wird gelesen …");
        AvgFolder.read().then(done).catch(sayError);
      }));
      s3.appendChild(el("span", "muted small", folder.granted
        ? " Meist nicht nötig: Die App liest eine neue Datei von selbst ein, sobald sie im Ordner liegt."
        : " Fragt der Browser nach dem Ordner, erlaube den Zugriff für jeden Besuch. Dann liest die App neue Dateien künftig von selbst ein."));
    } else {
      s3.appendChild(pick);
    }
    [s1, s2, s3].forEach(function (x) { steps.appendChild(x); });
    box.appendChild(steps);

    if (folder) {
      var more = el("div", "tupdate-more");
      more.appendChild(button("ghost small", "Ordner ändern", chooseFolder));
      more.appendChild(pick);
      box.appendChild(more);
    } else if (folderOk) {
      var setup = el("div", "tupdate-folder");
      setup.appendChild(button("small", "Festen Ordner festlegen", chooseFolder));
      setup.appendChild(el("span", "muted small", " Einmal einrichten, dann findet die App die Datei selbst. Lege dafür einen eigenen Ordner an, zum Beispiel „BlitzStars“ in „Dokumente“. " +
        "„Dokumente“ oder „Downloads“ selbst lässt der Browser nicht zu, einen Ordner darin schon."));
      box.appendChild(setup);
    }
    box.appendChild(input);
    box.appendChild(el("div", "tupdate-msg small" + (ui.msgCls ? " " + ui.msgCls : ""), ui.msg));
    return box;
  }

  /** Beim Start: gemerkten Ordner holen und eine neuere Datei daraus still übernehmen. */
  function initFolder(onDone) {
    if (!window.AvgFolder) return;
    AvgFolder.init().then(function (f) {
      if (!f) return null;
      onDone();
      return AvgFolder.check().then(function (inf) { if (inf) { say(importMsg(inf), "c-hi"); onDone(); } });
    }).catch(sayError);
  }

  function serverCard(data) {
    if (!window.TankAvg) return null;
    var tc = Profile.tankCompare && Profile.tankCompare(data.tanks, data.vehicles, 10);
    var c = card("pserver", "Deine Panzer im Vergleich mit allen Spielern", "vergleich", false);
    var redraw = data.onAveragesChanged || function () { location.reload(); };
    if (!tc) {
      c.appendChild(el("p", null, "Hier siehst du für jeden deiner Panzer, wie viel Schaden und welche Siegquote alle Spieler auf genau diesem Panzer im Schnitt haben, und wie viel Prozent der Spieler du hinter dir lässt. " +
        "Dafür braucht die App einmal die Datei mit den Durchschnittswerten von BlitzStars."));
      c.appendChild(updateBox(redraw));
      return c;
    }
    if (!tc.rows.length) {
      c.appendChild(el("p", "muted", "Noch keine Gefechte vorhanden."));
      return c;
    }
    var info = tc.info || {};
    var sumTxt = "Auf jedem Panzer vergleicht die App dich mit allen Spielern, die genau diesen Panzer fahren.";
    if (tc.dmgPct !== null) sumTxt += " Über deine " + fmt(tc.rated) + " Panzer mit sicheren Werten gesehen (nach Gefechten gewichtet) bist du beim Schaden " + TankAvg.pctText(tc.dmgPct) +
      (tc.wrPct !== null ? " und bei den Siegen " + TankAvg.pctText(tc.wrPct) : "") + ".";
    c.appendChild(el("p", null, sumTxt));

    var wrap = el("div", "gtable-wrap");
    var t = el("table", "gtable stable");
    var hr = el("tr");
    ["Panzer", "Gefechte", "Dein Schaden", "Ø alle", "Besser als", "Deine Siege", "Ø alle", "Besser als"].forEach(function (h) { hr.appendChild(el("th", null, h)); });
    var th = el("thead"); th.appendChild(hr); t.appendChild(th);
    var tb = el("tbody");
    var LIMIT = 10;
    tc.rows.forEach(function (r, i) {
      var tr = el("tr", i >= LIMIT ? "more" : "");
      if (i >= LIMIT) tr.hidden = !ui.allTanks;
      var nameTd = el("td", null, (r.tier ? ROMAN[r.tier] + " · " : "") + r.name);
      if (r.noData) nameTd.appendChild(el("span", "tnote", "keine Werte bei BlitzStars"));
      else if (r.few) nameTd.appendChild(el("span", "tnote", "nur " + fmt(r.players) + " Spieler"));
      tr.appendChild(nameTd);
      tr.appendChild(el("td", null, fmt(r.battles)));
      var plain = r.noData || r.dmgPct === null;
      tr.appendChild(el("td", plain ? null : "c-" + pctCls(r.dmgPct), fmt(r.damage)));
      tr.appendChild(el("td", "muted", r.avgDamage === null ? "–" : fmt(r.avgDamage)));
      tr.appendChild(pctCell(r.dmgPct));
      tr.appendChild(el("td", r.noData || r.wrPct === null ? null : "c-" + pctCls(r.wrPct), pct(r.winRate, 1)));
      tr.appendChild(el("td", "muted", r.avgWinRate === null ? "–" : pct(r.avgWinRate, 1)));
      tr.appendChild(pctCell(r.wrPct));
      tb.appendChild(tr);
    });
    t.appendChild(tb);
    wrap.appendChild(t);
    c.appendChild(wrap);
    if (tc.rows.length > LIMIT) {
      var btn = el("button", "ghost small more-btn", "Alle " + tc.rows.length + " Panzer anzeigen");
      btn.type = "button";
      var label = function () { btn.textContent = ui.allTanks ? "Weniger anzeigen" : "Alle " + tc.rows.length + " Panzer anzeigen"; };
      label();
      btn.addEventListener("click", function () {
        ui.allTanks = !ui.allTanks;
        Array.prototype.forEach.call(tb.querySelectorAll("tr.more"), function (x) { x.hidden = !ui.allTanks; });
        label();
      });
      c.appendChild(btn);
    }
    var longDate = function (x) { return new Date(x).toLocaleDateString("de-DE", { day: "numeric", month: "long", year: "numeric" }); };
    var when = info.updated ? longDate(info.updated) : null;
    var got = info.local && info.fetched ? longDate(info.fetched) : null;
    var note = el("p", "muted small pnote");
    note.appendChild(document.createTextNode("Alle deine Panzer, sortiert nach Gefechten. „Besser als“: so viel Prozent der Spieler auf diesem Panzer hast du hinter dir, ab 10 Gefechten. " +
      "Panzer, die Wargaming nicht kennt, sind trotzdem dabei (Name von BlitzKit). " +
      "Quelle: "));
    var a = el("a", null, "BlitzStars");
    a.href = info.url || "https://www.blitzstars.com/"; a.target = "_blank"; a.rel = "noopener";
    note.appendChild(a);
    note.appendChild(document.createTextNode(", Durchschnitt von bis zu 10.000 Spielern je Panzer, alle Server zusammen" + (when ? ", von BlitzStars zuletzt berechnet am " + when : "") + "." +
      (info.local ? " Diese Werte hast du selbst in diesem Browser geladen" + (got ? " (Datei vom " + got + ")" : "") + "." : "") +
      (tc.few ? " „Nur … Spieler“: Diesen Panzer fahren bei BlitzStars weniger als " + TankAvg.MIN_PLAYERS + " Spieler. Der Schnitt ist dann nur grob und zählt nicht in deinen Gesamtwert oben." : "") +
      (tc.missing ? " Für " + tc.missing + " deiner Panzer hat BlitzStars keine Werte („–“)." +
        (info.keep > 1 ? " Lade die Datei unten bei „Werte aktualisieren“ einmal neu: Dein gespeicherter Stand lässt seltene Panzer weg." : "") : "")));
    c.appendChild(note);
    // Aktualisieren: zugeklappt, damit die Karte übersichtlich bleibt
    var det = el("details", "tupdate-wrap");
    det.open = ui.updOpen;
    det.addEventListener("toggle", function () { ui.updOpen = det.open; });
    det.appendChild(el("summary", "small", "Werte aktualisieren"));
    det.appendChild(updateBox(redraw));
    c.appendChild(det);
    return c;
  }

  // ---------- Zeiträume ----------

  var PERIOD_ROWS = [
    { key: "winRate", label: "Siegquote", f: function (v) { return pct(v, 2); }, d: function (x) { return sign(x * 100, 2) + " %"; } },
    { key: "avgTier", label: "Ø Stufe", f: function (v) { return fmt(v, 2); }, d: function (x) { return sign(x, 2); }, neutral: true },
    { key: "damage", label: "Ø Schaden", f: function (v) { return fmt(v); }, d: function (x) { return sign(x, 0); } },
    { key: "damageRatio", label: "Schadensverhältnis", f: function (v) { return fmt(v, 2); }, d: function (x) { return sign(x, 2); } },
    { key: "kd", label: "K/D", f: function (v) { return fmt(v, 2); }, d: function (x) { return sign(x, 2); } },
    { key: "spotted", label: "Aufklärung", f: function (v) { return fmt(v, 2); }, d: function (x) { return sign(x, 2); } },
    { key: "survival", label: "Überlebensrate", f: function (v) { return pct(v, 1); }, d: function (x) { return sign(x * 100, 2) + " %"; } },
    { key: "accuracy", label: "Trefferquote", f: function (v) { return pct(v, 1); }, d: function (x) { return sign(x * 100, 2) + " %"; } },
    { key: "xp", label: "Ø EP", f: function (v) { return fmt(v); }, d: function (x) { return sign(x, 0); } },
    { key: "battles", label: "Gefechte", f: function (v) { return fmt(v); }, count: true }
  ];

  function sign(x, d) { return (x > 0 ? "+" : x < 0 ? "−" : "±") + fmt(Math.abs(x), d); }

  function periodCard(history) {
    var c = card("pperiod", "Veränderung in 30, 60 und 90 Tagen", "zeitraum", false);
    var p = Profile.periods(history, [30, 60, 90]);
    c.appendChild(el("p", "chart-sub muted small",
      "Deine Werte nur aus dem Zeitraum, darunter die Abweichung von deinem Gesamtschnitt. Wargaming speichert keinen Verlauf: " +
      "Die App legt bei jedem Besuch einen Stand pro Tag an und kann nur so weit zurückrechnen" +
      (p.oldest ? ", wie sie Stände hat. Ältester Stand: " + dateLong(p.oldest) + " (vor " + p.spanDays + (p.spanDays === 1 ? " Tag)." : " Tagen).") : ".")));
    if (!p.columns.some(function (col) { return col.stats; })) {
      c.appendChild(el("p", "muted", "Noch kein Zeitraum verfügbar. Ab morgen siehst du hier die ersten Werte, nach 30, 60 und 90 Tagen jeweils den vollen Zeitraum."));
      return c;
    }
    var box = el("div", "gtable-wrap");
    var t = el("table", "gtable ptable");
    var hr = el("tr");
    hr.appendChild(el("th", null, "Wert"));
    hr.appendChild(el("th", null, "Gesamt"));
    p.columns.forEach(function (col) {
      var th = el("th", null, col.days + " Tage");
      if (col.partial) th.appendChild(el("div", "muted small", "bisher " + col.realDays + (col.realDays === 1 ? " Tag" : " Tage")));
      hr.appendChild(th);
    });
    var th0 = el("thead"); th0.appendChild(hr); t.appendChild(th0);
    var tb = el("tbody");
    PERIOD_ROWS.forEach(function (r) {
      var ov = p.overall[r.key];
      if ((ov === null || ov === undefined) && !p.columns.some(function (col) { return col.stats && col.stats[r.key] !== null && col.stats[r.key] !== undefined; })) return;
      var tr = el("tr");
      tr.appendChild(el("td", null, r.label));
      tr.appendChild(el("td", "muted", (ov === null || ov === undefined ? "–" : r.f(ov))));
      p.columns.forEach(function (col) {
        var td = el("td");
        var v = col.stats ? col.stats[r.key] : null;
        if (v === null || v === undefined) { td.textContent = "–"; td.className = "muted"; }
        else {
          td.appendChild(el("div", null, r.f(v)));
          if (!r.count && ov !== null && ov !== undefined) {
            var diff = v - ov;
            var cls = r.neutral ? "plain" : (Math.abs(diff) < Math.abs(ov) * 0.005 ? "mid" : diff > 0 ? "hi" : "lo");
            td.appendChild(el("div", "pdiff c-" + cls, r.d(diff)));
          }
        }
        tr.appendChild(td);
      });
      tb.appendChild(tr);
    });
    t.appendChild(tb);
    box.appendChild(t);
    c.appendChild(box);
    return c;
  }

  // ---------- Hauptfunktion ----------

  /**
   * data: { metrics: {m, bench}, history, tanks, vehicles }
   */
  function render(container, data) {
    container.innerHTML = "";
    if (!data || !data.metrics) return;
    var m = data.metrics.m, b = data.metrics.bench;
    var vi = Profile.vehicleInsights(data.tanks, data.vehicles);
    var cl = Profile.classify(m, b);
    var cs = Profile.cells(data.tanks, data.vehicles, 20);
    var weak = Profile.weakestCell(cs);
    var tr = Profile.trend(data.history);
    var pr = Profile.progress(data.history);

    // Einschätzung
    var head = card("pclass", "Dein Spielertyp", "spielertyp", true);
    var left = el("div", "pclass-main");
    var titleRow = el("div", "pclass-title");
    titleRow.appendChild(el("h2", null, cl.title));
    // Baustelle nur aus einem Vergleich innerhalb von Typ und Stufe, nie aus Mischwerten
    if (weak) titleRow.appendChild(el("span", "tag bad", "Baustelle: " + weak.label + " (" + Classes.TYPE_PLURAL[weak.type] + ", Stufe " + ROMAN[weak.tier] + ")"));
    if (cl.strongest && cl.strongest.ratio > 1.03) titleRow.appendChild(el("span", "tag good", "Stärke: " + cl.strongest.label));
    left.appendChild(titleRow);
    left.appendChild(el("p", null, cl.text));
    if (pr) {
      var pbx = el("div", "pbox");
      pbx.appendChild(el("div", "eyebrow", "Seit deinem letzten Stand"));
      pbx.appendChild(el("p", null, pr.newBattles <= 0
        ? "Seit dem " + dateLong(pr.since) + " hast du keine neuen Gefechte gespielt."
        : "Seit dem " + dateLong(pr.since) + " " + (pr.newBattles === 1 ? "ist 1 Gefecht" : "sind " + fmt(pr.newBattles) + " Gefechte") +
          " dazugekommen. Schadensverhältnis: " + ratio(pr.before.damageRatio) + " → " + ratio(pr.now.damageRatio) +
          ", Siegquote: " + pct(pr.before.winRate, 2) + " → " + pct(pr.now.winRate, 2) + "."));
      left.appendChild(pbx);
    }
    head.appendChild(left);

    var right = el("div", "pclass-side");
    right.appendChild(el("div", "eyebrow", "Trend"));
    if (!tr) right.appendChild(el("p", "muted", "Für einen Trend braucht die App Stände von mehreren Tagen. Schau einfach regelmäßig vorbei, der Verlauf wird automatisch gespeichert."));
    else if (tr.tooFew) right.appendChild(el("p", "muted", "In den letzten Tagen gab es noch zu wenige Gefechte (" + tr.battles + ") für einen aussagekräftigen Trend."));
    else {
      var s = tr.short, l = tr.long;
      var txt = "In den letzten " + s.days + " Tagen (" + fmt(s.battles) + " Gefechte): Schadensverhältnis " + ratio(s.damageRatio) +
        ", Siegquote " + pct(s.winRate) + ", " + fmt(s.damage) + " Schaden pro Gefecht.";
      if (l) {
        var better = s.damageRatio > l.damageRatio * 1.02, worse = s.damageRatio < l.damageRatio * 0.98;
        txt += " Über " + l.days + " Tage waren es " + ratio(l.damageRatio) + " und " + pct(l.winRate) + ". " +
          (better ? "Du bist gerade besser in Form als zuvor." : worse ? "Gerade läuft es etwas schlechter als zuvor." : "Deine Form ist stabil.");
      }
      right.appendChild(el("p", null, txt));
    }
    right.appendChild(el("div", "eyebrow", "Panzer und Stufen"));
    if (vi.best.length) {
      var chips = el("div", "chips");
      vi.best.forEach(function (t) { chips.appendChild(el("span", "chip good", t.name)); });
      vi.worst.forEach(function (t) { chips.appendChild(el("span", "chip bad", t.name)); });
      right.appendChild(chips);
      var vt = "Am stärksten bist du in " + vi.best.map(function (t) { return t.name + " (" + fmt(t.perHp, 2) + "× seiner HP)"; }).join(" und ") + ".";
      if (vi.worst.length) vt += " Schwächer läuft es in " + vi.worst.map(function (t) { return t.name + " (" + fmt(t.perHp, 2) + "×)"; }).join(" und ") + ".";
      if (vi.bestTiers.length && vi.worstTiers.length) vt += " Beste Stufe: " + vi.bestTiers.map(function (x) { return ROMAN[x.tier]; }).join(", ") +
        ", schwächste: " + vi.worstTiers.map(function (x) { return ROMAN[x.tier] + " (" + pct(x.winRate, 0) + " Siege)"; }).join(", ") + ".";
      right.appendChild(el("p", null, vt));
    } else {
      right.appendChild(el("p", "muted", "Für den Panzervergleich braucht es mindestens 20 Gefechte pro Panzer."));
    }
    head.appendChild(right);

    // Vier Übersichtskarten mit Tipp
    var grid = el("div", "pgrid");
    var dT = damageTexts(m, cs), wT = winTexts(m, b, vi), bT = battleTexts(m, b), sT = styleTexts(m, cs);
    [
      { title: "Schaden", value: ratio(m.damageRatio), vs: "Schadensverhältnis", cls: "",
        extra: fmt(m.damage) + " verursacht · " + fmt(m.damageReceived) + " erhalten pro Gefecht", t: dT },
      { title: "Siege", value: pct(m.winRate, 2), vs: (b.realShare > 0.5 ? "Ø aller Spieler " : "Richtwert ") + pct(b.winRate), cls: cmp(m.winRate, b.winRate),
        extra: fmt(m.battles) + " Gefechte insgesamt", t: wT },
      { title: "Gefechte", value: m.battlesPerYear ? fmt(m.battlesPerYear) + "/Jahr" : fmt(m.battles), vs: m.battlesPerYear ? "Richtwert " + fmt(b.battlesPerYear) + "/Jahr" : "",
        cls: cmp(m.battlesPerYear, b.battlesPerYear), extra: "", t: bT },
      { title: "Spielstil", value: cl.title, vs: "", cls: "", extra: fmt(m.spotted, 2) + " aufgeklärt · " + pct(m.hpLeft, 0) + " Rest-HP · " + pct(m.survival, 0) + " überlebt", t: sT }
    ].forEach(function (x) {
      var c = card("psum");
      c.appendChild(el("div", "eyebrow", x.title));
      var v = el("div", "psum-value");
      v.appendChild(el("span", "c-" + (x.cls || "plain"), x.value));
      if (x.vs) v.appendChild(el("span", "psum-vs", x.vs));
      c.appendChild(v);
      if (x.extra) c.appendChild(el("div", "psum-extra muted", x.extra));
      c.appendChild(el("p", null, x.t.text));
      if (x.t.good) c.appendChild(el("div", "pgood", x.t.good));
      if (x.t.tip) c.appendChild(tipBox(x.t.tip));
      if (x.t.steps && x.t.steps.length) { var tb2 = el("div", "ptip"); tb2.appendChild(stepsBox(x.t.steps)); c.appendChild(linkTerms(tb2)); }
      grid.appendChild(c);
    });
    var overview = block("ueberblick", "Überblick: Schaden, Siege, Gefechte, Spielstil", grid, true);

    // Verlauf: Schaden und Siege
    var charts = el("div", "pcharts");
    var dc = card("", "Schaden");
    var kp = el("div", "kpis");
    kp.appendChild(kpi("Verursacht pro Gefecht", fmt(m.damage), ""));
    kp.appendChild(kpi("Erhalten pro Gefecht", fmt(m.damageReceived), ""));
    kp.appendChild(kpi("Schadensverhältnis", ratio(m.damageRatio), ""));
    kp.appendChild(kpi("EP pro Gefecht", fmt(m.xp), ""));
    dc.appendChild(kp);
    var rounds = Profile.lastRounds(data.records, data.vehicles, 50);
    var nBattles = rounds.length ? rounds[rounds.length - 1].idx : 0;
    var hasRounds = rounds.length >= 2;
    var sub = hasRounds
      ? "Deine letzten " + nBattles + " Gefechte, die die App erkannt hat. Jede Säule ist ein Gefecht."
      : "Hier erscheint ein Diagramm deiner letzten 50 Gefechte. Es zählen nur Gefechte, die die App erkannt hat, also solange sie offen ist. Lass sie beim Spielen einfach laufen.";
    var opts = [
      { key: "damage", label: "Verursacht", f: function (v) { return fmt(v); } },
      { key: "damageReceived", label: "Erhalten", f: function (v) { return fmt(v); } },
      { key: "damageRatio", label: "Verhältnis", f: function (v) { return fmt(v, 2); } },
      { key: "xp", label: "EP", f: function (v) { return fmt(v); } }
    ];
    var segRow = el("div", "seg-row");
    segRow.appendChild(el("span", "seg-label muted small", "Diagramm zeigt:"));
    var seg = el("div", "seg");
    segRow.appendChild(seg);
    var holder = el("div");
    function show(o) {
      Array.prototype.forEach.call(seg.children, function (btn) { btn.classList.toggle("active", btn.dataset.key === o.key); });
      holder.innerHTML = "";
      holder.appendChild(roundsChart(rounds, o.key, o.f));
    }
    opts.forEach(function (o) {
      var btn = el("button", "seg-btn", o.label);
      btn.type = "button";
      btn.dataset.key = o.key;
      btn.addEventListener("click", function () { show(o); });
      seg.appendChild(btn);
    });
    dc.appendChild(el("p", "chart-sub muted small", sub));
    // Umschalter und Diagramm nur, wenn es schon Gefechte gibt; sonst wirkt der Umschalter wie ohne Funktion.
    if (hasRounds) {
      dc.appendChild(segRow);
      dc.appendChild(holder);
      show(opts[0]);
    }
    charts.appendChild(dc);

    var wc = card("", "Siege");
    var kw = el("div", "kpis");
    kw.appendChild(kpi("Siegquote gesamt", pct(m.winRate, 2), Profile.refWord(b.realShare) + " " + pct(b.winRate, 2), "c-" + cmp(m.winRate, b.winRate)));
    if (hasRounds) {
      var last = rounds[rounds.length - 1];
      var w = Math.round(last.runningWin * nBattles);
      kw.appendChild(kpi("Letzte " + nBattles + " Gefechte", pct(last.runningWin, 1), w + " Siege, " + (nBattles - w) + " nicht gewonnen", "c-" + cmp(last.runningWin, b.winRate)));
    } else {
      kw.appendChild(kpi("Gefechte", fmt(m.battles), ""));
    }
    wc.appendChild(kw);
    wc.appendChild(el("p", "chart-sub muted small", hasRounds
      ? "Siegquote über deine letzten " + nBattles + " erkannten Gefechte, Gefecht für Gefecht."
      : "Sobald die App Gefechte erkannt hat, siehst du hier, wie sich deine Siegquote Gefecht für Gefecht entwickelt."));
    if (hasRounds) {
      wc.appendChild(lineChart(rounds.map(function (p) {
        return { t: p.idx, v: p.runningWin, label: "Nach Gefecht " + p.idx + " (" + p.name + ")" };
      }), function (v) { return pct(v, 1); }, null, Object.assign(function (i) { return "Gefecht " + i; }, { clamp01: true })));
    }
    charts.appendChild(wc);
    container.appendChild(block("verlauf", "Verlauf deiner letzten Gefechte", charts, true));
    // Reihenfolge unter den Runden: Verlauf, Spielertyp, Überblick
    container.appendChild(head);
    container.appendChild(overview);

    // Deine Panzer neben dem Schnitt aller Spieler (BlitzStars), falls die Daten geladen sind
    var sv = serverCard(data);
    if (sv) container.appendChild(sv);

    // Werte nach Stufe, Nation und Typ (wie Gefechte und Kennzahlen sich auf deine Panzer verteilen)
    container.appendChild(groupCard(data));
    // Zeiträume aus dem gespeicherten Tagesverlauf
    container.appendChild(periodCard(data.history));

    // Spielstil-Balken
    var sc = card("", "Alle Werte im Detail", "detail", false);
    sc.appendChild(el("p", "muted small", "Die Mitte jedes Balkens ist der Server-Richtwert. Nach rechts (grün) bist du besser, nach links (rot) schlechter, ganz außen sind 50 % Abweichung."));
    function group(title, rows) {
      var g = el("div", "pgroup");
      g.appendChild(el("div", "eyebrow", title));
      var cols = el("div", "dtable");
      cols.appendChild(barHeader());
      rows.forEach(function (r) { if (r) cols.appendChild(r); });
      g.appendChild(cols);
      sc.appendChild(g);
    }
    group("Aktivität", [
      m.battlesPerYear ? bar("Gefechte pro Jahr", m.battlesPerYear, b.battlesPerYear, fmt(m.battlesPerYear), fmt(b.battlesPerYear)) : null
    ]);
    group("Im Gefecht", [
      bar("Schüsse pro Gefecht", m.shots, b.shots, fmt(m.shots, 2), fmt(b.shots, 2)),
      m.rof ? bar("Schüsse pro Minute", m.rof, b.rof, fmt(m.rof, 2), fmt(b.rof, 1)) : null
    ]);
    group("Überleben", [
      m.hpLeft !== null ? bar("Rest-HP pro Gefecht", m.hpLeft, b.hpLeft, pct(m.hpLeft), pct(b.hpLeft)) : null,
      m.lifetime ? bar("Lebenszeit pro Gefecht", m.lifetime, b.lifetime, mmss(m.lifetime), mmss(b.lifetime)) : null
    ]);
    if (m.hasMastery) {
      group("Meisterschaft (Gefechte pro Abzeichen, weniger ist besser)", [
        ["Meister", "perMaster"], ["Klasse I", "perMasterI"], ["Klasse II", "perMasterII"], ["Klasse III", "perMasterIII"]
      ].map(function (x) {
        var v = m[x[1]];
        return v ? bar(x[0], v, b[x[1]], fmt(v), fmt(b[x[1]]), true) : null;
      }));
    }
    sc.appendChild(el("p", "muted small pnote",
      "Hier stehen nur Werte, deren Richtwert nicht von Stufe und Typ abhängt. Schaden, Aufklärung, Überleben und Treffer vergleicht die App " +
      "nur innerhalb eines Panzertyps auf derselben Stufe, siehe „Werte nach Stufe, Nation und Typ“. Ein Richtwert über mehrere Stufen oder Typen hinweg wäre ein Mischwert ohne Aussage. " +
      (b.realShare ? "Schaden, Aufklärung, Überleben und Siege vergleicht die App mit dem echten Durchschnitt aller Spieler auf deinen Panzern (BlitzStars). Die Werte hier sind Näherungen für einen typischen aktiven Spieler." :
       "Richtwerte sind Näherungen für einen typischen aktiven Spieler, weil Wargaming keine Serverdurchschnitte veröffentlicht.")));
    container.appendChild(sc);
  }

  root.ProfileView = { render: render, lineChart: lineChart, initFolder: initFolder };
})(this);
