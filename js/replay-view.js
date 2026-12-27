/* Oberfläche der Seite „Replay“ (replay.html): Datei laden, Karte abspielen, Zeitablauf und Teams. */
(function () {
  "use strict";

  var CONFIG = window.WOTB_CONFIG || {};
  var ROMAN = ["", "I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X"];
  var COLOR = { me: "#5bbcff", own: "#5fd35a", enemy: "#f0503f", dead: "#8a93a6", dark: "#0e1627", plan: "#ffd166" };
  var DIR = { front: "von vorn", side: "von der Seite", rear: "von hinten" };
  var MODE = { herrschaft: "Herrschaft", begegnung: "Begegnung" };
  var RESULT = { win: ["Sieg", "win"], loss: ["Niederlage", "loss"], draw: ["Unentschieden", "draw"] };
  var TRAIL = 12;        // Sekunden Fahrspur bei den anderen Panzern
  var FLASH = 1.2;       // so lange (Gefechtssekunden) bleibt eine Schusslinie sichtbar

  var round = null, tanks = {}, map = null, img = null, box = null, coach = null;
  var now = 0, playing = false, speed = 4, lastFrame = 0, loadId = 0;

  function $(s) { return document.querySelector(s); }
  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined && text !== null) e.textContent = text;
    return e;
  }
  function fmt(n) { return Number(n).toLocaleString("de-DE"); }
  function clock(t) { var s = Math.floor(t + .01); return Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0"); }
  function status(msg, err) {
    $("#status").textContent = msg || "";
    $("#status").className = "status" + (err ? " error" : "");
  }
  function tank(car) { return tanks[car.tankId] || { name: "Panzer #" + car.tankId }; }
  function tname(id) { return round.cars[id] ? tank(round.cars[id]).name : "Unbekannt"; }
  function kind(car) { return car.id === round.me ? "me" : car.team === round.cars[round.me].team ? "own" : "enemy"; }
  function cars() { return Object.keys(round.cars).map(function (id) { return round.cars[id]; }); }

  // ---------- Datei laden ----------
  /** auto: vom Replay-Ordner gemeldet; dann nicht zur Runde scrollen. */
  function load(file, auto) {
    if (!file) return;
    var mine = ++loadId;
    play(false);
    status("Lese Replay …");
    file.arrayBuffer().then(function (ab) { return Replay.read(new Uint8Array(ab)); }).then(function (r) {
      if (mine !== loadId) return;
      status("");
      show(r, auto);
    }).catch(function (e) {
      if (mine !== loadId) return;
      console.error(e);
      if (auto) { status("Das neueste Replay (" + file.name + ") konnte nicht gelesen werden.", true); return; }
      status("Diese Datei konnte nicht gelesen werden. Bitte eine .wotbreplay-Datei aus World of Tanks Blitz auswählen.", true);
    });
  }

  function show(r, auto) {
    round = r;
    tanks = {};
    now = 0;
    map = ReplayMaps[r.mapId] || null;
    box = area();
    img = null;
    coach = null;
    $("#coach").hidden = $("#planToggle").hidden = $("#planLegend").hidden = true;
    if (map) {
      var i = new Image();
      i.onload = function () { if (round === r) { img = i; draw(); } };
      i.src = "img/replay/" + map.img + ".webp?v=1";
    }
    $("#round").hidden = false;
    $("#time").max = r.duration.toFixed(1);
    render();
    if (!auto) $("#round").scrollIntoView({ behavior: "smooth", block: "start" });
    loadTanks(r);
  }

  /** Panzernamen und -typen: zuerst Wargaming, fehlende von BlitzKit. */
  function loadTanks(r) {
    var ids = cars().map(function (c) { return c.tankId; }).filter(function (id, i, a) { return id && a.indexOf(id) === i; });
    new WgApi(CONFIG.appId, CONFIG.defaultRealm).vehicles(ids).catch(function () { return {}; }).then(function (v) {
      var missing = ids.filter(function (id) { return !v[id]; });
      return BlitzKit.lookup(missing).then(function (b) { return Object.assign({}, b, v); });
    }).then(function (all) {
      if (round !== r) return;
      tanks = all;
      render();
      advise(r);
    });
  }

  /** Besseren Fahrweg und Tipps berechnen (js/replay-coach.js). Ohne Geländedaten bleibt der Kasten weg. */
  function advise(r) {
    var m = map;
    if (!m) return;
    ReplayTerrain.load(m.img).then(function (terrain) {
      if (round !== r) return;
      var c = ReplayCoach.run(r, tank(r.cars[r.me]).type, terrain, m, ReplaySpots[r.mapId]);
      if (!c) return;
      coach = c;
      renderCoach(ReplayTips.make(r, c, m, tname));
      draw();
    }).catch(function (e) { console.error(e); });
  }

  function renderCoach(tips) {
    var wrap = $("#coachBody");
    wrap.textContent = "";
    function box(cls, title) {
      var d = el("div", "rp-tips " + cls);
      d.appendChild(el("h3", null, title));
      wrap.appendChild(d);
      return d;
    }
    function items(parent, list, mark) {
      var ol = el("ol");
      list.forEach(function (x) {
        var li = el("li"), i = el("i", "rp-no", mark || x.n), d = el("div"), head = el("strong", null, x.title);
        li.appendChild(i);
        d.appendChild(head);
        d.appendChild(el("p", null, x.text));
        if (x.t !== null) {
          var b = el("button", "rp-jump", "Auf der Karte zeigen");
          b.type = "button";
          b.addEventListener("click", function () {
            play(false);
            seek(x.t);
            $("#map").scrollIntoView({ behavior: "smooth", block: "center" });
          });
          d.appendChild(b);
        }
        li.appendChild(d);
        ol.appendChild(li);
      });
      parent.appendChild(ol);
    }
    if (tips.good.length) box("good", "Das lief gut").appendChild(el("p", null, tips.good.join(" ")));
    if (tips.steps.length) items(box("plan", "Besserer Fahrweg (gelb auf der Karte)"), tips.steps);
    if (tips.costly.length || tips.extra.length) items(box("bad", "Das kannst du besser machen"), tips.costly.concat(tips.extra), "!");
    $("#coach").hidden = !wrap.children.length;
    $("#planToggle").hidden = $("#planLegend").hidden = !tips.steps.length && !tips.costly.length;
    Glossary.linkify(wrap);
  }

  /** Sichtbarer Bereich in Weltkoordinaten: Spielfeld der Karte, sonst alles, wo jemand gefahren ist. */
  function area() {
    if (map) {
      var b = map.border;
      return { x0: b[0] - 4, z0: b[1] - 4, x1: b[2] + 4, z1: b[3] + 4 };
    }
    var o = { x0: Infinity, z0: Infinity, x1: -Infinity, z1: -Infinity };
    cars().forEach(function (c) {
      c.track.forEach(function (p) {
        o.x0 = Math.min(o.x0, p.x); o.x1 = Math.max(o.x1, p.x); o.z0 = Math.min(o.z0, p.z); o.z1 = Math.max(o.z1, p.z);
      });
    });
    var s = Math.max(o.x1 - o.x0, o.z1 - o.z0, 100) + 40, cx = (o.x0 + o.x1) / 2, cz = (o.z0 + o.z1) / 2;
    return { x0: cx - s / 2, x1: cx + s / 2, z0: cz - s / 2, z1: cz + s / 2 };
  }

  // ---------- Kopf, Zeitablauf, Teams ----------
  function render() { renderHead(); renderEvents(); renderTeams(); resize(); seek(now); }

  function renderHead() {
    var me = round.cars[round.me], t = tank(me), s = me.stats, head = $("#head"), stats = $("#stats");
    head.textContent = "";
    stats.textContent = "";
    var pic = BlitzKit.tankImg(me.tankId, t.image);
    if (pic) head.appendChild(pic);
    var title = el("div", "battle-title");
    title.appendChild(el("div", "tank-name", (t.tier ? ROMAN[t.tier] + " · " : "") + t.name));
    var when = round.time ? new Date(round.time * 1000).toLocaleString("de-DE", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" }) : "";
    title.appendChild(el("div", "battle-sub", [me.name, map ? map.name : round.mapName, MODE[round.mode], when].filter(Boolean).join(" · ")));
    head.appendChild(title);
    if (RESULT[round.result]) head.appendChild(el("span", "pill " + RESULT[round.result][1], RESULT[round.result][0]));
    if (!s) return;
    [["Schaden", fmt(s.damage)], ["Erhalten", fmt(s.received)], ["Geblockt", fmt(s.blocked)], ["Unterstützt", fmt(s.assist)],
      ["Abschüsse", s.kills], ["Schüsse", s.shots], ["Treffer", s.hits], ["Durchschläge", s.pens],
      ["Überlebt", me.death ? clock(me.death.t) : "bis zum Ende"]].forEach(function (x) {
      var b = el("div", "stat");
      b.appendChild(el("div", "stat-value", x[1]));
      b.appendChild(el("div", "stat-label", x[0]));
      stats.appendChild(b);
    });
  }

  function meters(e) { return e.dist !== null && e.dist !== undefined ? e.dist + " m" : ""; }

  /** Text und Farbe einer Zeile im Zeitablauf. */
  function describe(e) {
    var who = tname(e.other), dmg = e.dmg !== null && e.dmg !== undefined ? fmt(e.dmg) + " Schaden" : "Schaden";
    var left = e.hp === undefined ? "" : e.hp > 0 ? "noch " + fmt(e.hp) + " HP" : "";
    switch (e.type) {
      case "hit": return ["good", dmg + " an " + who, meters(e)];
      case "burning": return ["good", dmg + " durch Brand an " + who, ""];
      case "other": return ["good", dmg + " an " + who, "ohne Schuss"];
      case "nodamage": return ["mid", "Treffer ohne Schaden: " + who, meters(e)];
      case "miss": return ["mid", "Schuss daneben", ""];
      case "taken": return ["bad", dmg + " von " + who, [DIR[e.dir], meters(e), left].filter(Boolean).join(", ")];
      case "fire": return ["bad", dmg + " durch Brand", left];
      case "takenOther": return ["bad", dmg + (e.other ? " von " + who : ""), ["ohne Schuss", left].filter(Boolean).join(", ")];
      case "blocked": return ["good", "Abgewehrt: Schuss von " + who, [DIR[e.dir], meters(e)].filter(Boolean).join(", ")];
      case "kill": return ["good", tname(e.victim) + " zerstört", ""];
      case "dead": return ["bad", "Du wurdest zerstört", e.other ? "von " + who : ""];
      default: return [kind(round.cars[e.victim]) === "enemy" ? "own" : "enemy", tname(e.victim) + " zerstört", e.other ? "von " + who : ""];
    }
  }

  function renderEvents() {
    var ol = $("#events"), only = $("#onlyMe").checked;
    ol.textContent = "";
    round.events.forEach(function (e) {
      if (only && e.type === "death") return;
      var d = describe(e), li = el("li"), b = el("button", "rp-ev " + d[0]);
      b.type = "button";
      b.dataset.t = e.t;
      b.appendChild(el("span", "rp-time", clock(e.t)));
      var tx = el("span", "rp-text");
      tx.appendChild(el("strong", null, d[1]));
      if (d[2]) tx.appendChild(el("span", "muted", d[2]));
      b.appendChild(tx);
      b.addEventListener("click", function () { play(false); seek(e.t); });
      li.appendChild(b);
      ol.appendChild(li);
    });
    if (!ol.children.length) ol.appendChild(el("li", "muted", "Keine Schüsse und Treffer."));
  }

  function renderTeams() {
    var wrap = $("#teams"), mine = round.cars[round.me].team;
    wrap.textContent = "";
    $("#teamsBox").hidden = !round.cars[round.me].stats;
    if ($("#teamsBox").hidden) return;
    [mine, mine === 1 ? 2 : 1].forEach(function (team) {
      var t = el("table", "rp-table"), h = el("tr"), body = el("tbody"), thead = el("thead");
      [team === mine ? "Dein Team" : "Gegner", "Schaden", "Absch.", "Zerstört"].forEach(function (x) { h.appendChild(el("th", null, x)); });
      thead.appendChild(h);
      t.appendChild(thead);
      cars().filter(function (c) { return c.team === team && c.stats; }).sort(function (a, b) { return b.stats.damage - a.stats.damage; }).forEach(function (c) {
        var tr = el("tr", c.id === round.me ? "me" : null), td = el("td");
        td.appendChild(el("strong", null, tank(c).name));
        td.appendChild(el("span", "muted", c.name));
        tr.appendChild(td);
        [fmt(c.stats.damage), c.stats.kills, c.death ? clock(c.death.t) : "–"].forEach(function (x) { tr.appendChild(el("td", null, x)); });
        body.appendChild(tr);
      });
      t.appendChild(body);
      wrap.appendChild(t);
    });
  }

  // ---------- Karte ----------
  function resize() {
    var c = $("#map"), w = c.clientWidth;
    if (!round || !w) return;
    var ratio = (box.z1 - box.z0) / (box.x1 - box.x0), dpr = Math.min(window.devicePixelRatio || 1, 3);
    c.style.aspectRatio = String(1 / ratio);
    c.width = Math.round(w * dpr);
    c.height = Math.round(w * ratio * dpr);
  }

  function draw() {
    if (!round) return;
    var c = $("#map"), g = c.getContext("2d"), k = c.width / (box.x1 - box.x0), u = Math.max(c.width / 620, c.width / c.clientWidth * .8);
    function X(x) { return (x - box.x0) * k; }
    function Y(z) { return (box.z1 - z) * k; }
    g.fillStyle = "#1b2740";
    g.fillRect(0, 0, c.width, c.height);
    if (img) {
      var r = map.rect;
      g.drawImage(img, X(r[0]), Y(r[3]), (r[2] - r[0]) * k, (r[3] - r[1]) * k);
      g.fillStyle = "rgba(14,22,39,.25)";
      g.fillRect(0, 0, c.width, c.height);
    }
    if (map) bases(g, X, Y, k, u);

    var all = cars().sort(function (a, b) { return (a.id === round.me) - (b.id === round.me); }), me = round.cars[round.me];
    all.forEach(function (car) { if (car !== me) trail(g, X, Y, car, now - TRAIL, now, COLOR[kind(car)], 2 * u, .55); });
    trail(g, X, Y, me, 0, round.duration, "#ffffff", 1.5 * u, .35);
    trail(g, X, Y, me, 0, now, COLOR.me, 3.5 * u, .95);

    var showPlan = coach && $("#plan").checked;
    if (showPlan) plan(g, X, Y, u);

    round.shots.forEach(function (s) {
      if (s.x1 === null || s.t > now + .05 || now - s.t > FLASH) return;
      var shooter = round.cars[s.shooter];
      g.globalAlpha = 1 - Math.max(0, now - s.t) / FLASH * .7;
      line(g, X(s.x0), Y(s.z0), X(s.x1), Y(s.z1), COLOR.dark, 4.5 * u);
      line(g, X(s.x0), Y(s.z0), X(s.x1), Y(s.z1), COLOR[kind(shooter)], 2.2 * u);
      g.beginPath(); g.arc(X(s.x1), Y(s.z1), 4 * u, 0, 7); g.fillStyle = "#ffd978"; g.fill();
      g.globalAlpha = 1;
    });

    all.forEach(function (car) { marker(g, X, Y, u, car); });
    if (showPlan) badges(g, X, Y, u);
    if ($("#names").checked) {
      var taken = [];
      all.slice().reverse().forEach(function (car) { label(g, X, Y, u, car, taken, c); });
    }
  }

  /** Vorgeschlagener Fahrweg mit nummerierten Stellungen, dazu "!" an den teuren Stellen des eigenen Wegs. */
  function plan(g, X, Y, u) {
    coach.plan.forEach(function (s) {
      [[COLOR.dark, 7 * u, []], [COLOR.plan, 3.5 * u, [9 * u, 7 * u]]].forEach(function (st) {
        g.strokeStyle = st[0]; g.lineWidth = st[1]; g.lineJoin = "round"; g.lineCap = st[2].length ? "butt" : "round";
        g.setLineDash(st[2]);
        g.beginPath();
        s.line.forEach(function (p, i) { if (i) g.lineTo(X(p.x), Y(p.z)); else g.moveTo(X(p.x), Y(p.z)); });
        g.stroke();
      });
      g.setLineDash([]);
    });
  }

  /** Nummern der Stellungen und "!" an teuren Stellen, über den Panzern. */
  function badges(g, X, Y, u) {
    function badge(p, text, color, r) {
      g.beginPath(); g.arc(X(p.x), Y(p.z), r, 0, 7);
      g.fillStyle = color; g.fill();
      g.lineWidth = 3 * u; g.strokeStyle = COLOR.dark; g.stroke();
      g.font = "800 " + r * 1.35 + "px system-ui, sans-serif"; g.textAlign = "center"; g.textBaseline = "middle";
      g.fillStyle = COLOR.dark; g.fillText(text, X(p.x), Y(p.z) + r * .08);
    }
    coach.costly.forEach(function (p) { badge(p, "!", "#ff9b8f", 9 * u); });
    coach.plan.forEach(function (p, i) { badge(p, i + 1, COLOR.plan, (now >= p.from && now <= p.to ? 15 : 12) * u); });
  }

  function line(g, x0, y0, x1, y1, color, w) {
    g.strokeStyle = color; g.lineWidth = w; g.lineCap = "round";
    g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke();
  }

  function trail(g, X, Y, car, from, to, color, w, alpha) {
    var prev = null, open = false;
    g.strokeStyle = color; g.lineWidth = w; g.lineJoin = g.lineCap = "round"; g.globalAlpha = alpha;
    g.beginPath();
    car.track.forEach(function (p) {
      if (p.t < from || p.t > to) return;
      if (!prev || p.t - prev.t > 1.5) g.moveTo(X(p.x), Y(p.z)); else { g.lineTo(X(p.x), Y(p.z)); open = true; }
      prev = p;
    });
    var end = to === now && Replay.at(car, now);
    if (prev && end && end.seen) { g.lineTo(X(end.x), Y(end.z)); open = true; }
    if (open) g.stroke();
    g.globalAlpha = 1;
  }

  function bases(g, X, Y, k, u) {
    var list = round.mode === "begegnung" ? map.bases : map.points;
    (list || []).forEach(function (b, i) {
      g.setLineDash([6 * u, 5 * u]);
      g.strokeStyle = "rgba(255,255,255,.75)"; g.lineWidth = 1.5 * u;
      g.beginPath(); g.arc(X(b[0]), Y(b[1]), b[2] * k, 0, 7); g.stroke();
      g.setLineDash([]);
      if (round.mode === "begegnung") return;
      g.font = "700 " + 15 * u + "px system-ui, sans-serif"; g.textAlign = "center"; g.textBaseline = "middle";
      g.fillStyle = "rgba(255,255,255,.75)";
      g.fillText("ABCDE"[i], X(b[0]), Y(b[1]));
    });
  }

  /** Klassen-Symbol wie auf der Kartenseite, als Liste von Vielecken um (0,0). */
  function shapes(type, r) {
    if (type === "AT-SPG") return [[[-r, -.72 * r], [r, -.72 * r], [0, .95 * r]]];
    var cuts = type === "heavyTank" ? [-r / 3, r / 3] : type === "mediumTank" ? [0] : [], gap = r * .18, edges = [-r];
    cuts.forEach(function (c) { edges.push(c - gap / 2, c + gap / 2); });
    edges.push(r);
    var out = [];
    for (var i = 0; i < edges.length; i += 2) {
      out.push([[edges[i], -r], [edges[i], r], [edges[i + 1], r], [edges[i + 1], -r]].map(function (p) { return [(p[0] + p[1]) / 2, (p[0] - p[1]) / 2]; }));
    }
    return out;
  }

  function marker(g, X, Y, u, car) {
    var p = Replay.at(car, now);
    if (!p) return;
    var x = X(p.x), y = Y(p.z), dead = car.death && now >= car.death.t, me = car.id === round.me;
    if (dead) {
      var d = 5 * u;
      [[COLOR.dark, 5 * u], [me ? COLOR.me : COLOR.dead, 2.5 * u]].forEach(function (s) {
        line(g, x - d, y - d, x + d, y + d, s[0], s[1]);
        line(g, x - d, y + d, x + d, y - d, s[0], s[1]);
      });
      return;
    }
    var r = (me ? 13 : 10.5) * u;
    g.save();
    g.translate(x, y);
    if (!p.seen && car.team !== round.cars[round.me].team) g.globalAlpha = .4;
    // Pfeil: wohin die Wanne zeigt
    g.save();
    g.rotate(p.yaw);
    g.beginPath(); g.moveTo(0, -r - 7 * u); g.lineTo(4.5 * u, -r + .5 * u); g.lineTo(-4.5 * u, -r + .5 * u); g.closePath();
    g.lineWidth = 3 * u; g.strokeStyle = COLOR.dark; g.stroke();
    g.fillStyle = me ? "#fff" : COLOR[kind(car)]; g.fill();
    g.restore();
    shapes(tank(car).type, r).forEach(function (poly) {
      g.beginPath();
      poly.forEach(function (q, i) { if (i) g.lineTo(q[0], q[1]); else g.moveTo(q[0], q[1]); });
      g.closePath();
      g.lineWidth = 3 * u; g.lineJoin = "round"; g.strokeStyle = COLOR.dark; g.stroke();
      g.fillStyle = COLOR[kind(car)]; g.fill();
    });
    g.restore();
  }

  /** Name unter dem Panzer, sonst darüber; ist beides belegt, bleibt er weg (dein eigener kommt zuerst). */
  function label(g, X, Y, u, car, taken, c) {
    var p = Replay.at(car, now);
    if (!p || (car.death && now >= car.death.t)) return;
    var me = car.id === round.me, text = me ? "Du" : tank(car).name, h = 15 * u;
    g.font = "600 " + 11.5 * u + "px system-ui, sans-serif"; g.textAlign = "center"; g.textBaseline = "middle";
    var w = g.measureText(text).width + 6 * u, x = Math.min(Math.max(X(p.x), w / 2), c.width - w / 2);
    var spots = [Y(p.z) + 24 * u, Y(p.z) - 28 * u].filter(function (y) {
      return y > h / 2 && y < c.height - h / 2 && !taken.some(function (t) { return Math.abs(t.x - x) < (t.w + w) / 2 && Math.abs(t.y - y) < h; });
    });
    if (!spots.length) return;
    taken.push({ x: x, y: spots[0], w: w });
    g.globalAlpha = p.seen || kind(car) !== "enemy" ? 1 : .5;
    g.lineWidth = 3 * u; g.lineJoin = "round"; g.strokeStyle = COLOR.dark; g.strokeText(text, x, spots[0]);
    g.fillStyle = "#fff"; g.fillText(text, x, spots[0]);
    g.globalAlpha = 1;
  }

  // ---------- Abspielen ----------
  function seek(t) {
    now = Math.min(Math.max(t, 0), round.duration);
    $("#time").value = now;
    $("#clock").textContent = clock(now) + " / " + clock(round.duration);
    renderScore();
    var hit = null;
    document.querySelectorAll(".rp-ev").forEach(function (b) {
      b.classList.toggle("past", Number(b.dataset.t) <= now);
      if (Math.abs(Number(b.dataset.t) - now) < .06) hit = hit || b;
      b.classList.remove("now");
    });
    if (hit) hit.classList.add("now");
    draw();
  }

  function renderScore() {
    var mine = round.cars[round.me].team, pts = {}, alive = {}, wrap = $("#score");
    round.score.forEach(function (s) { if (s.t <= now) pts[s.team] = s.points; });
    cars().forEach(function (c) { if (!c.death || c.death.t > now) alive[c.team] = (alive[c.team] || 0) + 1; });
    wrap.textContent = "";
    [[mine, "Dein Team", "own"], [mine === 1 ? 2 : 1, "Gegner", "enemy"]].forEach(function (x) {
      var d = el("div", x[2]);
      d.appendChild(el("strong", null, x[1]));
      d.appendChild(el("span", null, (alive[x[0]] || 0) + " Panzer" + (round.mode === "herrschaft" && pts[x[0]] !== undefined ? " · " + fmt(pts[x[0]]) + " Punkte" : "")));
      wrap.appendChild(d);
    });
  }

  function play(on) {
    playing = on;
    $("#btnPlay").textContent = on ? "Pause" : "Abspielen";
    if (!on) return;
    if (now >= round.duration) now = 0;
    lastFrame = 0;
    requestAnimationFrame(frame);
  }

  function frame(ts) {
    if (!playing) return;
    if (lastFrame) seek(now + Math.min(ts - lastFrame, 250) / 1000 * speed);
    lastFrame = ts;
    if (now >= round.duration) play(false);
    else requestAnimationFrame(frame);
  }

  // ---------- Replay-Ordner ----------
  function folderState(s, name) {
    var b = $("#btnFolder"), p = $("#auto");
    b.hidden = false;
    b.textContent = s === "none" ? "Replay-Ordner festlegen" : s === "ask" ? "Ordner wieder freigeben" : "Anderer Ordner";
    b.dataset.state = s;
    p.className = "rp-auto" + (s === "ready" || s === "empty" ? " on" : "");
    p.textContent = {
      none: "Lege deinen Replay-Ordner einmal fest, dann erscheint nach jedem Gefecht automatisch das neueste Replay.",
      ask: "Der Browser braucht wieder deine Erlaubnis für den Ordner „" + name + "“. Wähle „Bei jedem Besuch zulassen“, dann fragt er nicht mehr.",
      ready: "Automatisch: Das neueste Replay aus „" + name + "“ wird angezeigt.",
      empty: "Automatisch: In „" + name + "“ liegt noch kein Replay.",
      gone: "Der Ordner „" + name + "“ kann nicht gelesen werden. Bitte lege ihn neu fest."
    }[s];
    p.hidden = false;
  }

  // ---------- Bedienung ----------
  $("#btnFolder").addEventListener("click", function () {
    (this.dataset.state === "ask" ? ReplayFolder.allow() : ReplayFolder.choose()).catch(function () {
      status("Der Ordner konnte nicht geöffnet werden.", true);
    });
  });
  $("#btnFile").addEventListener("click", function () { $("#file").click(); });
  $("#file").addEventListener("change", function () { load(this.files[0]); this.value = ""; });
  ["dragover", "dragleave", "drop"].forEach(function (type) {
    document.addEventListener(type, function (e) {
      e.preventDefault();
      $("#drop").classList.toggle("over", type === "dragover");
      if (type === "drop") load(e.dataTransfer.files[0]);
    });
  });
  $("#btnPlay").addEventListener("click", function () { play(!playing); });
  $("#time").addEventListener("input", function () { play(false); seek(Number(this.value)); });
  $("#names").addEventListener("change", draw);
  $("#plan").addEventListener("change", draw);
  $("#onlyMe").addEventListener("change", function () { renderEvents(); seek(now); });
  $("#speed").addEventListener("click", function (e) {
    var b = e.target.closest("button");
    if (!b) return;
    speed = Number(b.dataset.speed);
    this.querySelectorAll("button").forEach(function (x) { x.classList.toggle("on", x === b); });
  });
  ReplayFolder.init(function (f) { load(f, true); }, folderState);
  window.addEventListener("resize", function () { if (round) { resize(); draw(); } });
})();
