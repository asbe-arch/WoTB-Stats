/* Darstellung des Spielerprofils: Einschätzung, Übersichtskarten, Verlaufsdiagramme, Spielstil-Balken. */
(function (root) {
  "use strict";

  var ROMAN = ["", "I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X"];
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
    var W = nw ? 340 : 460, H = nw ? 230 : 170, L = 50, R = nw ? 30 : 12, T = 12, B = 26;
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
    var W = narrow() ? 340 : 460, H = narrow() ? 240 : 180, L = 50, R = 10, T = 12, B = 26;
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

  function card(cls, title) {
    var c = el("section", "card pcard " + (cls || ""));
    if (title) c.appendChild(el("h2", "ptitle", title));
    return c;
  }

  function tipBox(text) { return el("div", "ptip", text); }

  // ---------- Textbausteine ----------

  /** Zielwert: unter dem Richtwert → Richtwert, sonst 5 % besser als jetzt. */
  function target(v, ref, lowerBetter) {
    if (v === null || v === undefined || !ref) return null;
    if (lowerBetter) return v > ref ? ref : v / 1.05;
    return v < ref ? ref : v * 1.05;
  }

  function damageTexts(m, b, vi) {
    var t = "Du verursachst " + fmt(m.damage) + " Schaden pro Gefecht (Richtwert " + fmt(b.damage) + ") und erhältst " +
      fmt(m.damageReceived) + " (Richtwert " + fmt(b.damageReceived) + "). Schadensverhältnis " + ratio(m.damageRatio) + " bei Richtwert " + ratio(b.damageRatio) + ".";
    var dealtC = cmp(m.damage, b.damage), recC = cmp(m.damageReceived, b.damageReceived, true);
    var tip;
    if (dealtC === "lo" && recC === "lo") {
      t += " Du machst zu wenig und steckst zu viel ein.";
      tip = "Ziel: " + fmt(target(m.damage, b.damage)) + " verursacht und höchstens " + fmt(target(m.damageReceived, b.damageReceived, true)) + " erhalten. " +
        "Bleib in Deckung, bis du sicher triffst, schieß und zieh dich sofort zurück.";
    } else if (dealtC === "lo") {
      t += " Dein Schaden ist zu niedrig.";
      tip = "Ziel: mindestens " + fmt(target(m.damage, b.damage)) + " Schaden pro Gefecht. " + Profile.AREA_TIP.damage;
    } else if (recC === "lo") {
      t += " Du steckst zu viel ein.";
      tip = "Ziel: höchstens " + fmt(target(m.damageReceived, b.damageReceived, true)) + " erhalten pro Gefecht. " + Profile.AREA_TIP.received;
    } else if (cmp(m.accuracy, b.accuracy) === "lo") {
      tip = "Ziel: Trefferquote " + pct(target(m.accuracy, b.accuracy), 0) + ". " + Profile.AREA_TIP.accuracy;
    } else {
      tip = "Nächstes Ziel: " + fmt(target(m.damage, b.damage)) + " Schaden pro Gefecht. Spiel die nächsten 50 Gefechte vor allem " +
        (vi.best.length ? vi.best.map(tankLabel).join(" und ") : "deine stärksten Panzer") + " und schieß jede Nachladung ab.";
    }
    return { text: t, tip: tip };
  }

  function winTexts(m, b, vi) {
    var t = "Siegquote " + pct(m.winRate) + ", Richtwert " + pct(b.winRate) + ".";
    var tiers = vi.tiers.slice().sort(function (x, y) { return y.winRate - x.winRate; });
    var tip;
    if (tiers.length >= 2) {
      var top = tiers[0], low = tiers[tiers.length - 1];
      t += " Stärkste Stufe " + ROMAN[top.tier] + " (" + pct(top.winRate) + "), schwächste Stufe " + ROMAN[low.tier] + " (" + pct(low.winRate) + ").";
      tip = low.winRate < 0.5
        ? "Spiel Stufe " + ROMAN[low.tier] + " vorerst nicht mehr, dort verlierst du mehr als du gewinnst. Spiel Stufe " + ROMAN[top.tier] + ", bis deine Siegquote " + pct(target(m.winRate, b.winRate), 1) + " erreicht."
        : "Ziel: Siegquote " + pct(target(m.winRate, b.winRate), 1) + ". " + Profile.AREA_TIP.winRate;
    } else {
      tip = "Ziel: Siegquote " + pct(target(m.winRate, b.winRate), 1) + ". " + Profile.AREA_TIP.winRate;
    }
    return { text: t, tip: tip };
  }

  function battleTexts(m, b) {
    if (!m.battlesPerYear) return { text: "Du hast " + fmt(m.battles) + " Gefechte gespielt.", tip: "" };
    var t = "Etwa " + fmt(m.battlesPerYear) + " Gefechte pro Jahr, Richtwert " + fmt(b.battlesPerYear) + ". Insgesamt " + fmt(m.battles) + " Gefechte.";
    var tip = m.battlesPerYear >= b.battlesPerYear
      ? "Mehr spielen bringt dich nicht weiter. Hör nach 3 Niederlagen in Folge auf und spiel lieber weniger, dafür konzentriert."
      : "Spiel regelmäßig, mindestens 5 Gefechte an 4 Tagen pro Woche, und zwar immer mit demselben Panzer, bis er sitzt.";
    return { text: t, tip: tip };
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

  function styleTexts(m, b, cl) {
    var t = "Aufklärung " + fmt(m.spotted, 2) + " (Richtwert " + fmt(b.spotted, 2) + "), überlebt " + pct(m.survival, 0) + " (Richtwert " + pct(b.survival, 0) + ")";
    if (m.accuracy !== null) t += ", Treffer " + pct(m.accuracy) + " (Richtwert " + pct(b.accuracy) + ")";
    if (m.rof) t += ", " + fmt(m.rof, 2) + " Schüsse pro Minute (Richtwert " + fmt(b.rof, 1) + ")";
    t += ".";
    // Anweisung zur schwächsten Spielstil-Kennzahl (Schaden und Siege haben eigene Karten)
    var keys = Object.keys(STYLE_GOAL).filter(function (k) { return cl.ratios[k] !== null; });
    keys.sort(function (a, c) { return cl.ratios[a] - cl.ratios[c]; });
    var k = keys[0];
    var tip = "";
    if (k) {
      var g = STYLE_GOAL[k];
      tip = (cl.ratios[k] < 0.99 ? "Ziel: " : "Nächstes Ziel: ") + g[0] + " " + g[1](target(m[k], b[k])) + ". " + Profile.AREA_TIP[k];
      if (cl.ratios[k] < 0.99) t += " Schwächster Punkt: " + g[0] + ".";
    }
    return { text: t, tip: tip };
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
    var tr = Profile.trend(data.history);
    var pr = Profile.progress(data.history);

    // Einschätzung
    var head = card("pclass");
    var left = el("div", "pclass-main");
    left.appendChild(el("div", "eyebrow", "Dein Spielertyp"));
    var titleRow = el("div", "pclass-title");
    titleRow.appendChild(el("h2", null, cl.title));
    if (cl.weakest && cl.weakest.ratio < 0.97) titleRow.appendChild(el("span", "tag bad", "Baustelle: " + cl.weakest.label));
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
    container.appendChild(head);

    // Vier Übersichtskarten mit Tipp
    var grid = el("div", "pgrid");
    var dT = damageTexts(m, b, vi), wT = winTexts(m, b, vi), bT = battleTexts(m, b), sT = styleTexts(m, b, cl);
    [
      { title: "Schaden", value: ratio(m.damageRatio), vs: "Richtwert " + ratio(b.damageRatio), cls: cmp(m.damageRatio, b.damageRatio),
        extra: fmt(m.damage) + " verursacht · " + fmt(m.damageReceived) + " erhalten pro Gefecht", t: dT },
      { title: "Siege", value: pct(m.winRate, 2), vs: "Richtwert " + pct(b.winRate), cls: cmp(m.winRate, b.winRate),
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
      if (x.t.tip) c.appendChild(tipBox(x.t.tip));
      grid.appendChild(c);
    });
    container.appendChild(grid);

    // Verlauf: Schaden und Siege
    var charts = el("div", "pcharts");
    var dc = card("", "Schaden");
    var kp = el("div", "kpis");
    kp.appendChild(kpi("Verursacht pro Gefecht", fmt(m.damage), "Richtwert " + fmt(b.damage), "c-" + cmp(m.damage, b.damage)));
    kp.appendChild(kpi("Erhalten pro Gefecht", fmt(m.damageReceived), "Richtwert " + fmt(b.damageReceived), "c-" + cmp(m.damageReceived, b.damageReceived, true)));
    kp.appendChild(kpi("Schadensverhältnis", ratio(m.damageRatio), "Richtwert " + ratio(b.damageRatio), "c-" + cmp(m.damageRatio, b.damageRatio)));
    kp.appendChild(kpi("EP pro Gefecht", fmt(m.xp), "Richtwert " + fmt(b.xp), "c-" + cmp(m.xp, b.xp)));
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
    kw.appendChild(kpi("Siegquote gesamt", pct(m.winRate, 2), "Richtwert " + pct(b.winRate, 2), "c-" + cmp(m.winRate, b.winRate)));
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
    container.appendChild(charts);

    // Spielstil-Balken
    var sc = card("", "Alle Werte im Detail");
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
    group("Schaden", [
      bar("Verursacht pro Gefecht", m.damage, b.damage, fmt(m.damage), fmt(b.damage)),
      bar("Erhalten pro Gefecht", m.damageReceived, b.damageReceived, fmt(m.damageReceived), fmt(b.damageReceived), true),
      bar("Schadensverhältnis", m.damageRatio, b.damageRatio, ratio(m.damageRatio), ratio(b.damageRatio))
    ]);
    group("Im Gefecht", [
      bar("Aufgeklärt pro Gefecht", m.spotted, b.spotted, fmt(m.spotted, 2), fmt(b.spotted, 2)),
      bar("Schüsse pro Gefecht", m.shots, b.shots, fmt(m.shots, 2), fmt(b.shots, 2)),
      m.rof ? bar("Schüsse pro Minute", m.rof, b.rof, fmt(m.rof, 2), fmt(b.rof, 1)) : null,
      m.accuracy !== null ? bar("Trefferquote", m.accuracy, b.accuracy, pct(m.accuracy, 1), pct(b.accuracy, 1)) : null,
      bar("Abschüsse pro Gefecht", m.frags, b.frags, fmt(m.frags, 2), fmt(b.frags, 2))
    ]);
    group("Überleben", [
      bar("Überlebensrate", m.survival, b.survival, pct(m.survival), pct(b.survival)),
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
      "Richtwerte sind Näherungen für einen typischen aktiven Spieler, weil Wargaming keine Serverdurchschnitte veröffentlicht. " +
      "Schaden und EP sind an deine Panzer angepasst (verursacht ≈ " + fmt(Profile.BENCH.dmgPerHp * 100) + " % der HP deiner Panzer, gewichtet nach Gefechten; erhalten = verursacht geteilt durch das Richtwert-Verhältnis). " +
      "Rest-HP, Lebenszeit und Feuerrate werden aus deiner Panzerstatistik berechnet."));
    container.appendChild(sc);
  }

  root.ProfileView = { render: render, lineChart: lineChart };
})(this);
