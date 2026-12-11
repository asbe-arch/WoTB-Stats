/* Oberfläche und Ablauf der App. */
(function () {
  "use strict";

  var STORE_KEY = "wotb-stats-v1";
  var POLL_MS = 60 * 1000;

  var TYPE_LABEL = { lightTank: "Leichter Panzer", mediumTank: "Mittlerer Panzer", heavyTank: "Schwerer Panzer", "AT-SPG": "Jagdpanzer" };
  var ROMAN = ["", "I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X"];

  var state = load();
  var api = null;
  var pollTimer = null;
  var busy = false;

  function emptyState() {
    return { settings: { appId: "", realm: "eu", nickname: "" }, player: null, snapshot: null, records: [], sessionStart: Date.now(), vehicles: {} };
  }

  function load() {
    try {
      var s = JSON.parse(localStorage.getItem(STORE_KEY));
      if (s && s.settings) return Object.assign(emptyState(), s);
    } catch (e) { /* ignorieren */ }
    return emptyState();
  }

  function save() {
    if (state.demo) return; // Demo-Daten nicht speichern
    localStorage.setItem(STORE_KEY, JSON.stringify(state));
  }

  // ---------- Hilfen ----------
  function $(sel) { return document.querySelector(sel); }
  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined && text !== null) e.textContent = text;
    return e;
  }
  function fmt(n, digits) {
    if (n === null || n === undefined || isNaN(n)) return "–";
    return n.toLocaleString("de-DE", { maximumFractionDigits: digits || 0, minimumFractionDigits: digits || 0 });
  }
  function pct(x) { return x === null || x === undefined ? "–" : fmt(x * 100, 1) + " %"; }
  function timeStr(ms) {
    return new Date(ms).toLocaleString("de-DE", { weekday: "short", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
  }
  function status(msg, isError) {
    var s = $("#status");
    s.textContent = msg || "";
    s.className = "status" + (isError ? " error" : "");
  }

  // ---------- Ablauf ----------
  function connect(ev) {
    if (ev) ev.preventDefault();
    var appId = $("#appId").value.trim();
    var realm = $("#realm").value;
    var nick = $("#nickname").value.trim();
    if (!appId || !nick) { status("Bitte Application-ID und Spielername eingeben.", true); return; }
    var changedPlayer = !state.player || state.settings.nickname.toLowerCase() !== nick.toLowerCase() || state.settings.realm !== realm;
    state.settings = { appId: appId, realm: realm, nickname: nick };
    state.demo = false;
    api = new WgApi(appId, realm);
    status("Suche Spieler …");
    api.findPlayer(nick).then(function (p) {
      if (changedPlayer) {
        var keepVehicles = state.vehicles;
        state = emptyState();
        state.vehicles = keepVehicles;
        state.settings = { appId: appId, realm: realm, nickname: p.nickname };
      }
      state.player = { account_id: p.account_id, nickname: p.nickname };
      save();
      showMain();
      return check(true);
    }).catch(function (e) { status(e.message, true); });
  }

  function startDemo() {
    state = emptyState();
    state.demo = true;
    state.player = { account_id: 1, nickname: "Demo_Spieler" };
    api = new DemoApi();
    showMain();
    check(true).then(function () {
      status("Demo-Modus: Jede Aktualisierung simuliert eine neue Runde.");
    });
  }

  /** Holt aktuelle Daten, erkennt neue Runden und bewertet sie. */
  function check(initial) {
    if (busy || !api || !state.player) return Promise.resolve();
    busy = true;
    $("#btnCheck").disabled = true;
    status("Lade Daten von Wargaming …");
    var accountId = state.player.account_id;
    var info, tanks;
    return Promise.all([api.playerInfo(accountId), api.tankStats(accountId)]).then(function (res) {
      info = res[0];
      tanks = res[1];
      state.player.overall = info && info.statistics ? info.statistics.all : null;
      var missing = tanks.map(function (t) { return t.tank_id; }).filter(function (id) { return !state.vehicles[id]; });
      return missing.length ? api.vehicles(missing) : {};
    }).then(function (newVehicles) {
      Object.assign(state.vehicles, newVehicles);
      var hadSnapshot = !!state.snapshot;
      var result = Tracker.detect(state.snapshot, tanks, state.vehicles, Date.now());
      state.snapshot = result.snapshot;
      var known = {};
      state.records.forEach(function (r) { known[r.id] = true; });
      var fresh = result.records.filter(function (r) { return !known[r.id]; });
      state.records = fresh.concat(state.records).slice(0, 500);
      state.lastCheck = Date.now();
      save();
      render();
      if (!hadSnapshot) status("Startpunkt gespeichert. Spiel jetzt ein paar Runden, die App erkennt sie automatisch.");
      else if (fresh.length) status(fresh.length === 1 ? "1 neue Runde erkannt." : fresh.length + " neue Einträge erkannt.");
      else status("Keine neuen Runden. Hinweis: Wargaming aktualisiert die Statistik oft erst einige Minuten nach dem Gefecht.");
    }).catch(function (e) {
      status(e.message || String(e), true);
    }).then(function () {
      busy = false;
      $("#btnCheck").disabled = false;
    });
  }

  function newSession() {
    state.sessionStart = Date.now();
    save();
    render();
    status("Neue Session gestartet. Alle früheren Runden bleiben im Verlauf.");
  }

  function setAuto(on) {
    if (pollTimer) clearInterval(pollTimer);
    pollTimer = on ? setInterval(function () { check(false); }, state.demo ? 8000 : POLL_MS) : null;
  }

  function showSettings() {
    $("#setup").hidden = false;
    $("#main").hidden = true;
    $("#appId").value = state.settings.appId || "";
    $("#realm").value = state.settings.realm || "eu";
    $("#nickname").value = state.settings.nickname || "";
    setAuto(false);
    $("#auto").checked = false;
  }

  function showMain() {
    $("#setup").hidden = true;
    $("#main").hidden = false;
    render();
  }

  // ---------- Darstellung ----------
  function render() {
    $("#playerName").textContent = state.player ? state.player.nickname + (state.demo ? " (Demo)" : "") : "";
    renderOverall();
    var sessionRecs = state.records.filter(function (r) { return r.detectedAt >= state.sessionStart; });
    renderSession(sessionRecs);
    renderList($("#sessionList"), sessionRecs, "Noch keine Runden in dieser Session.");
    var older = state.records.filter(function (r) { return r.detectedAt < state.sessionStart; });
    $("#historyBox").hidden = !older.length;
    renderList($("#historyList"), older, "");
    $("#lastCheck").textContent = state.lastCheck ? "Zuletzt geprüft: " + timeStr(state.lastCheck) : "";
  }

  function renderOverall() {
    var box = $("#overall");
    box.innerHTML = "";
    var o = state.player && state.player.overall;
    var a = Rating.averages(o);
    if (!a) return;
    [["Gefechte", fmt(a.battles)], ["Siegquote", pct(a.winRate)], ["Ø Schaden", fmt(a.damage)],
     ["Ø Abschüsse", fmt(a.frags, 2)], ["Überlebensrate", pct(a.survival)], ["Trefferquote", pct(a.hitRate)]
    ].forEach(function (kv) { box.appendChild(stat(kv[0], kv[1])); });
  }

  function stat(label, value, cls) {
    var d = el("div", "stat" + (cls ? " " + cls : ""));
    d.appendChild(el("div", "stat-value", value));
    d.appendChild(el("div", "stat-label", label));
    return d;
  }

  function badge(grade, score) {
    var b = el("div", "grade grade-" + grade.letter);
    b.appendChild(el("div", "grade-letter", grade.letter));
    b.appendChild(el("div", "grade-score", score + "/100"));
    b.title = grade.label;
    return b;
  }

  function renderSession(recs) {
    var box = $("#sessionSummary");
    box.innerHTML = "";
    $("#sessionSince").textContent = "seit " + timeStr(state.sessionStart);
    var s = Tracker.summarize(recs);
    if (!s) {
      box.appendChild(el("p", "muted", "Sobald du Runden gespielt hast, erscheint hier deine Session-Bewertung."));
      return;
    }
    box.appendChild(badge(s.grade, s.score));
    var info = el("div", "summary-info");
    info.appendChild(el("div", "summary-title", s.grade.label));
    var grid = el("div", "stats");
    grid.appendChild(stat("Runden", fmt(s.battles)));
    grid.appendChild(stat("Siegquote", pct(s.avg.winRate)));
    grid.appendChild(stat("Ø Schaden", fmt(s.avg.damage)));
    grid.appendChild(stat("Ø Abschüsse", fmt(s.avg.frags, 2)));
    grid.appendChild(stat("Überlebt", pct(s.avg.survival)));
    grid.appendChild(stat("Trefferquote", pct(s.avg.hitRate)));
    info.appendChild(grid);
    box.appendChild(info);
  }

  var PART_LABEL = { damage: "Schaden", frags: "Abschüsse", spotted: "Aufklärung", hitRate: "Treffer", win: "Sieg", survival: "Überleben" };

  function renderList(container, recs, emptyText) {
    container.innerHTML = "";
    if (!recs.length) {
      if (emptyText) container.appendChild(el("p", "muted", emptyText));
      return;
    }
    recs.forEach(function (r) { container.appendChild(card(r)); });
  }

  function card(r) {
    var v = state.vehicles[r.tank_id] || { name: "Panzer #" + r.tank_id };
    var res = r.result;
    var c = el("article", "battle");

    var head = el("div", "battle-head");
    if (v.image) {
      var img = el("img", "tank-img");
      img.src = v.image; img.alt = ""; img.loading = "lazy";
      head.appendChild(img);
    }
    var title = el("div", "battle-title");
    title.appendChild(el("div", "tank-name", (v.tier ? ROMAN[v.tier] + " · " : "") + v.name));
    var sub = [TYPE_LABEL[v.type] || "", timeStr(r.time)];
    if (r.battles > 1) sub.unshift(r.battles + " Runden zusammengefasst");
    title.appendChild(el("div", "battle-sub", sub.filter(Boolean).join(" · ")));
    head.appendChild(title);
    if (r.battles === 1) {
      var outcome = r.delta.wins ? ["win", "Sieg"] : r.delta.losses ? ["loss", "Niederlage"] : ["draw", "Unentschieden"];
      head.appendChild(el("span", "pill " + outcome[0], outcome[1]));
    }
    head.appendChild(badge(res.grade, res.score));
    c.appendChild(head);

    var x = res.values;
    var grid = el("div", "stats compact");
    grid.appendChild(stat("Schaden", fmt(x.damage)));
    grid.appendChild(stat("Erhalten", fmt(x.damageReceived)));
    grid.appendChild(stat("Abschüsse", fmt(x.frags, r.battles > 1 ? 1 : 0)));
    grid.appendChild(stat("Aufgeklärt", fmt(x.spotted, r.battles > 1 ? 1 : 0)));
    grid.appendChild(stat("Treffer", x.hitRate === null ? "–" : pct(x.hitRate)));
    grid.appendChild(stat("Überlebt", r.battles === 1 ? (x.survival ? "Ja" : "Nein") : pct(x.survival)));
    grid.appendChild(stat("EP", fmt(x.xp)));
    grid.appendChild(stat("Schaden/HP", x.hpRatio === null ? "–" : fmt(x.hpRatio, 2)));
    c.appendChild(grid);

    var bars = el("div", "bars");
    Object.keys(PART_LABEL).forEach(function (k) {
      var row = el("div", "bar-row");
      row.appendChild(el("span", "bar-label", PART_LABEL[k]));
      var track = el("div", "bar-track");
      var fill = el("div", "bar-fill");
      var val = Math.round(res.parts[k] * 100);
      fill.style.width = val + "%";
      fill.className = "bar-fill " + (val >= 60 ? "hi" : val >= 40 ? "mid" : "lo");
      track.appendChild(fill);
      row.appendChild(track);
      bars.appendChild(row);
    });
    c.appendChild(bars);

    if (res.feedback.length) {
      var ul = el("ul", "tips");
      res.feedback.forEach(function (t) { ul.appendChild(el("li", "tip " + t.type, t.text)); });
      c.appendChild(ul);
    }
    var refText = r.ref.source === "career"
      ? "Maßstab: dein Schnitt aus " + fmt(r.ref.battles) + " Gefechten auf diesem Panzer (Ø " + fmt(r.ref.damage) + " Schaden)."
      : "Maßstab: HP des Panzers (" + fmt(r.ref.damage) + "), da du weniger als " + Rating.MIN_CAREER_BATTLES + " Gefechte damit hast.";
    c.appendChild(el("div", "ref muted", refText));
    return c;
  }

  // ---------- Start ----------
  function init() {
    var realmSel = $("#realm");
    Object.keys(WG_REALMS).forEach(function (k) {
      var o = el("option", null, WG_REALMS[k].label);
      o.value = k;
      realmSel.appendChild(o);
    });
    $("#setupForm").addEventListener("submit", connect);
    $("#btnDemo").addEventListener("click", startDemo);
    $("#btnCheck").addEventListener("click", function () { check(false); });
    $("#btnSession").addEventListener("click", newSession);
    $("#btnSettings").addEventListener("click", showSettings);
    $("#auto").addEventListener("change", function (e) { setAuto(e.target.checked); });

    if (state.settings.appId && state.player) {
      api = new WgApi(state.settings.appId, state.settings.realm);
      showMain();
      check(false);
    } else {
      showSettings();
    }
  }

  document.addEventListener("DOMContentLoaded", init);
})();
