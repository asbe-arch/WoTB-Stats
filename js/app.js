/* Oberfläche und Ablauf der App. */
(function () {
  "use strict";

  var STORE_KEY = "wotb-stats-v2";
  var POLL_MS = 10 * 1000; // automatische Prüfung, immer aktiv
  var CONFIG = window.WOTB_CONFIG || {};
  // Basisadresse der App (z. B. "/WoTB-Stats/"), abgeleitet vom Ort dieses Skripts in js/.
  var BASE = new URL("../", document.currentScript ? document.currentScript.src : location.href).pathname;
  var APP_TITLE = document.title;

  var TYPE_LABEL = { lightTank: "Leichter Panzer", mediumTank: "Mittlerer Panzer", heavyTank: "Schwerer Panzer", "AT-SPG": "Jagdpanzer" };
  var ROMAN = ["", "I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X"];

  // Gemeinsame Einstellungen (zuletzt genutzte Spieler, Panzer-Cache)
  var global = loadGlobal();
  // Daten des gerade angezeigten Spielers
  var state = null;
  var api = null;
  var pollTimer = null;
  var busy = false;
  var lastSig = null; // Fingerabdruck der zuletzt gezeichneten Anzeige
  var running = null; // laufende Prüfung (Promise)

  function loadGlobal() {
    var g = null;
    try { g = JSON.parse(localStorage.getItem(STORE_KEY)); } catch (e) { /* ignorieren */ }
    g = g || {};
    delete g.appId; // früher änderbare eigene ID wird nicht mehr genutzt
    g.realm = g.realm || CONFIG.defaultRealm || "eu";
    g.recent = g.recent || [];
    g.vehicles = g.vehicles || {};
    return g;
  }

  /**
   * Panzer, die Wargaming nicht kennt (neue, Event- oder Sammlerpanzer), mit Daten von BlitzKit
   * ergänzen. Wartet höchstens 8 s; Fehler bei BlitzKit stören die Wargaming-Daten nicht.
   */
  function withBlitzKit(ids, wg) {
    var rest = ids.filter(function (id) { return !wg[id]; });
    if (!rest.length || !window.BlitzKit) return wg;
    var timeout = new Promise(function (res) { setTimeout(function () { res({}); }, 8000); });
    return Promise.race([window.BlitzKit.lookup(rest), timeout])
      .catch(function () { return {}; })
      .then(function (bk) { return Object.assign({}, bk, wg); });
  }

  function saveGlobal() {
    localStorage.setItem(STORE_KEY, JSON.stringify(global));
  }

  /** Die in index.html hinterlegte Application-ID (für Nutzer nicht sichtbar/änderbar). */
  function appId() { return CONFIG.appId || ""; }

  function playerKey(realm, accountId) { return STORE_KEY + ":player:" + realm + ":" + accountId; }

  function emptyState(player, realm) {
    return { player: player, realm: realm, snapshot: null, records: [], history: [], sessionStart: Date.now(), vehicles: global.vehicles };
  }

  function loadPlayer(player, realm) {
    var s = null;
    try { s = JSON.parse(localStorage.getItem(playerKey(realm, player.account_id))); } catch (e) { /* ignorieren */ }
    var st = Object.assign(emptyState(player, realm), s || {});
    st.player = Object.assign({}, st.player || {}, player);
    st.vehicles = global.vehicles;
    return st;
  }

  /**
   * Ist die App in mehreren Tabs offen, kann ein anderer Tab schon weiter sein. Dann dessen Stand übernehmen,
   * sonst würde dieser Tab einzeln erkannte Runden mit einem Sammeleintrag überschreiben.
   */
  function adoptNewer() {
    var s = loadPlayer(state.player, state.realm);
    if ((s.lastCheck || 0) > (state.lastCheck || 0)) state = s;
  }

  function save() {
    if (!state) return;
    var copy = Object.assign({}, state);
    delete copy.vehicles;
    localStorage.setItem(playerKey(state.realm, state.player.account_id), JSON.stringify(copy));
    saveGlobal();
  }

  function rememberPlayer(player, realm) {
    global.recent = global.recent.filter(function (r) { return !(r.account_id === player.account_id && r.realm === realm); });
    global.recent.unshift({ account_id: player.account_id, nickname: player.nickname, realm: realm });
    global.recent = global.recent.slice(0, 8);
    global.realm = realm;
    global.last = { account_id: player.account_id, nickname: player.nickname, realm: realm };
    saveGlobal();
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
  /** Verbindungspunkt: true = Wargaming erreichbar, false = Fehler (msg als Hinweis), null = noch unbekannt. */
  function setConn(ok, msg) {
    var c = $("#conn");
    c.className = "conn" + (ok === true ? " ok" : ok === false ? " err" : "");
    c.title = ok === true ? "Verbindung zu Wargaming steht"
      : ok === false ? "Keine Verbindung zu Wargaming" + (msg ? ": " + msg : "")
      : "Verbindung zu Wargaming wird geprüft …";
  }

  function status(msg, isError) {
    ["#status", "#setupStatus"].forEach(function (sel) {
      var s = $(sel);
      s.textContent = msg || "";
      s.className = "status" + (isError ? " error" : "");
    });
  }

  // ---------- Ablauf ----------
  function connect(ev) {
    if (ev) ev.preventDefault();
    var realm = $("#realm").value;
    var nick = $("#nickname").value.trim();
    if (!nick) { status("Bitte einen Spielernamen eingeben.", true); return; }
    openPlayer(nick, realm);
  }

  // ---------- Adressen: /WoTB-Stats/ = Spielerauswahl, /WoTB-Stats/Name = Spieler ----------
  function playerPath(nick, realm) {
    return BASE + encodeURIComponent(nick) + (realm && realm !== "eu" ? "?server=" + realm : "");
  }

  /** Setzt die Adresse in der Browserzeile, ohne die Seite neu zu laden. */
  function setUrl(url, replace) {
    if (location.pathname + location.search === url) return;
    try { history[replace ? "replaceState" : "pushState"](null, "", url); } catch (e) { /* z. B. file:// */ }
  }

  /** Liest Spieler und Server aus der Adresse (/Name, ?spieler=Name, ?server=eu). */
  function playerFromUrl() {
    var q = new URLSearchParams(location.search);
    var name = null;
    if (location.pathname.indexOf(BASE) === 0) {
      var seg = location.pathname.slice(BASE.length).split("/")[0];
      if (seg && !/\.html?$/i.test(seg)) {
        try { name = decodeURIComponent(seg); } catch (e) { name = seg; }
      }
    }
    name = (name || q.get("spieler") || q.get("player") || "").trim();
    var realm = WG_REALMS[q.get("server")] ? q.get("server") : "eu";
    return name ? { nickname: name, realm: realm } : null;
  }

  /** Zeigt passend zur Adresse die Spielerauswahl oder einen Spieler. */
  function route() {
    var p = playerFromUrl();
    if (p && appId()) {
      setUrl(playerPath(p.nickname, p.realm), true);
      openPlayer(p.nickname, p.realm, true);
    } else {
      setUrl(BASE, true);
      showSettings();
    }
  }

  function openPlayer(nick, realm, fromUrl) {
    setAuto(false);
    setConn(null);
    api = new WgApi(appId(), realm);
    var myApi = api;
    status("Suche Spieler „" + nick + "“ …");
    return api.findPlayer(nick).then(function (p) {
      if (api !== myApi) return; // inzwischen anderer Spieler gewählt
      var player = { account_id: p.account_id, nickname: p.nickname };
      rememberPlayer(player, realm);
      state = loadPlayer(player, realm);
      setUrl(playerPath(player.nickname, realm), fromUrl);
      document.title = player.nickname + " – " + APP_TITLE;
      showMain();
      return check(true);
    }).catch(function (e) {
      if (api !== myApi) return;
      if (fromUrl) setUrl(BASE, true);
      showSettings(nick, realm);
      status(e.message, true);
    });
  }

  /** Knopf „Spieler wechseln“: zurück zur Spielerauswahl unter der Startadresse. */
  function switchPlayer() {
    setUrl(BASE, false);
    showSettings();
  }

  /** Knopf „Jetzt prüfen“: nur dieser Klick graut den Knopf aus, bis die Daten da sind. */
  function manualCheck() {
    var btn = $("#btnCheck");
    if (btn.disabled) return;
    btn.disabled = true;
    // Läuft gerade eine automatische Prüfung, danach direkt neu prüfen.
    (running || Promise.resolve()).then(function () { return check(false); }).then(function () { btn.disabled = false; });
  }

  /** Holt aktuelle Daten, erkennt neue Runden und bewertet sie (automatisch alle 10 s, ohne Anzeige). */
  function check(initial) {
    if (busy || !api || !state.player) return Promise.resolve();
    busy = true;
    var accountId = state.player.account_id;
    var info, tanks;
    // Abzeichen sind nur für das Profil nötig; ein Fehler dort soll den Rest nicht aufhalten.
    var ach = api.achievements ? api.achievements(accountId).catch(function () { return null; }) : Promise.resolve(null);
    var myApi = api;
    var fetched = false; // alle Abrufe bei Wargaming erfolgreich?
    running = Promise.all([api.playerInfo(accountId), api.tankStats(accountId), ach]).then(function (res) {
      info = res[0];
      tanks = res[1];
      state.player.overall = info && info.statistics ? info.statistics.all : null;
      state.player.createdAt = info && info.created_at || state.player.createdAt || null;
      if (res[2]) state.player.achievements = res[2];
      var missing = tanks.map(function (t) { return t.tank_id; }).filter(function (id) { return !state.vehicles[id]; });
      return missing.length ? api.vehicles(missing).then(function (wg) { return withBlitzKit(missing, wg); }) : {};
    }).then(function (newVehicles) {
      fetched = true;
      if (api === myApi) setConn(true);
      Object.assign(state.vehicles, newVehicles);
      adoptNewer();
      var hadSnapshot = !!state.snapshot;
      var now = Date.now();
      // Gleiche Regel wie im Stream-Widget: nach 3 Std. ohne Gefecht beginnt eine neue Session.
      var prevLatest = Session.latest(Object.keys(state.snapshot || {}).map(function (id) { return state.snapshot[id].last_battle_time || 0; }));
      var brk = Session.findBreak(prevLatest, tanks.map(function (t) { return t.last_battle_time || 0; }));
      var result = Tracker.detect(state.snapshot, tanks, state.vehicles, now);
      state.snapshot = result.snapshot;
      var known = {};
      state.records.forEach(function (r) { known[r.id] = true; });
      var all = result.records;
      // Ranked-Gefechte stehen nur im Konto (statistics.rating), nicht in der Panzerstatistik.
      var rk = info && info.statistics && info.statistics.rating;
      if (rk) {
        var ranked = Tracker.detectRanked(state.rating, { stats: rk, lastBattleTime: info.last_battle_time || 0 },
          state.snapshot, state.vehicles, all.concat(state.records), now);
        state.rating = ranked.rating;
        all = all.concat(ranked.records);
      }
      var fresh = all.filter(function (r) { return !known[r.id]; });
      if (brk) {
        // Neue Session: Gefechte vor der Pause gehören noch zur alten Session („Frühere Runden“).
        state.sessionStart = now;
        var first = now;
        fresh.forEach(function (r) {
          if (r.time <= brk * 1000) r.detectedAt = now - 1;
          else if (r.time < first) first = r.time;
        });
        state.sessionFrom = first;
      }
      state.records = fresh.concat(state.records).sort(function (a, b) { return b.time - a.time; }).slice(0, 500);
      state.lastCheck = Date.now();
      if (state.player.overall) {
        state.history = Profile.addHistory(state.history, Profile.historyEntry(state.player.overall, state.player.achievements, Date.now(), tanks, state.vehicles));
      }
      save();
      // Seite nur neu aufbauen, wenn sich etwas Sichtbares geändert hat (neues Gefecht, neue Session usw.).
      // Sonst bleibt alles stehen, nur „Zuletzt geprüft“ wird aktualisiert.
      var sig = viewSignature();
      if (sig !== lastSig) render();
      else showLastCheck();
      if (!hadSnapshot) status("Startpunkt gespeichert. Spiel jetzt ein paar Runden, die App erkennt sie automatisch.");
      else if (fresh.length) status(fresh.length === 1 ? "1 neue Runde erkannt." : fresh.length + " neue Einträge erkannt.");
      else status("Keine neuen Runden. Hinweis: Wargaming aktualisiert die Statistik oft erst einige Minuten nach dem Gefecht.");
    }).catch(function (e) {
      // Nur Fehler beim Abruf färben den Punkt rot, nicht Fehler beim Anzeigen.
      if (!fetched && api === myApi) setConn(false, e.message);
      status(e.message || String(e), true);
    }).then(function () {
      busy = false;
      running = null;
    });
    return running;
  }

  function newSession() {
    state.sessionStart = Date.now();
    delete state.sessionFrom;
    save();
    // Widget im selben Browser beginnt beim nächsten Abruf (max. 10 s) ebenfalls bei 0.
    try { localStorage.removeItem("wotb-widget:" + state.realm + ":" + state.player.account_id); } catch (e) { /* ignorieren */ }
    render();
    status("Neue Session gestartet. Alle früheren Runden bleiben im Verlauf.");
  }

  /* „Neue Session“ gibt es auch im Stream-Widget. Startet es dort eine neue Session, schreibt es den
     neuen Startzeitpunkt in die Spielerdaten; hier wird er übernommen und die Ansicht aktualisiert. */
  function onStorage(e) {
    if (e.key === Backup.MARK_KEY) { reloadStored(); return; } // Import in einem anderen Tab
    if (!state || !e.key || e.key !== playerKey(state.realm, state.player.account_id) || !e.newValue) return;
    var s = null;
    try { s = JSON.parse(e.newValue); } catch (err) { return; }
    if (!s || !s.sessionStart || s.sessionStart === state.sessionStart) return;
    state.sessionStart = s.sessionStart;
    state.sessionFrom = s.sessionFrom;
    render();
    status("Neue Session gestartet. Alle früheren Runden bleiben im Verlauf.");
  }

  function setAuto(on) {
    if (pollTimer) clearInterval(pollTimer);
    // Auch im Hintergrund prüfen: Beim Spielen ist der Tab verdeckt, und ohne Prüfung zwischen zwei Gefechten
    // lassen sie sich nicht mehr trennen. Browser drosseln verdeckte Tabs auf etwa 1 Prüfung pro Minute, das reicht.
    pollTimer = on ? setInterval(function () { check(false); }, POLL_MS) : null;
  }

  function showSettings(prefillName, prefillRealm) {
    api = null; // laufende Suche/Prüfung verwerfen
    $("#playerBox").hidden = true;
    setConn(null);
    document.title = APP_TITLE;
    $("#setup").hidden = false;
    $("#main").hidden = true;
    $("#menuVergleich").href = BASE + "vergleich.html";
    $("#realm").value = prefillRealm || global.realm || "eu";
    $("#nickname").value = prefillName || "";
    $("#nickname").focus();
    renderRecent();
    setAuto(false);
    status("");
  }

  function renderRecent() {
    var box = $("#recent");
    box.innerHTML = "";
    $("#recentBox").hidden = !global.recent.length;
    global.recent.forEach(function (r) {
      var b = el("button", "chip", r.nickname + " · " + r.realm.toUpperCase());
      b.type = "button";
      b.addEventListener("click", function () { openPlayer(r.nickname, r.realm); });
      box.appendChild(b);
    });
  }

  function showMain() {
    $("#setup").hidden = true;
    $("#main").hidden = false;
    $("#menuVergleich").href = BASE + "vergleich.html?spieler=" + encodeURIComponent(state.player.nickname) + "&server=" + state.realm;
    setAuto(true);
    render();
  }

  // ---------- Stream-Widget ----------
  function widgetUrl() {
    var u = new URL(BASE + "widget.html", location.href);
    u.search = "";
    u.hash = "";
    u.searchParams.set("spieler", state.player.nickname);
    u.searchParams.set("server", state.realm);
    return u.toString();
  }

  function copyWidgetLink() {
    var url = widgetUrl();
    var done = function () { status("Widget-Link kopiert. In OBS als Browserquelle einfügen."); };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(url).then(done, function () { window.prompt("Widget-Link:", url); });
    } else {
      window.prompt("Widget-Link:", url);
    }
  }

  // ---------- Daten sichern ----------
  /** Liest nach einem Import alles neu aus dem Speicher, sonst würde der alte Stand ihn wieder überschreiben. */
  function reloadStored() {
    global = loadGlobal();
    if (state) state = loadPlayer(state.player, state.realm);
    renderRecent();
    var shown = function () { if (state && !$("#main").hidden) render(); };
    shown();
    if (window.TankAvg) TankAvg.reload(BASE).then(shown);
  }

  function backupStatus(msg, isError) {
    var s = $("#backupStatus");
    s.textContent = msg;
    s.className = "status" + (isError ? " error" : "");
  }

  function many(n, one, more) { return fmt(n) + " " + (n === 1 ? one : more); }

  function exportAll() {
    var now = Date.now();
    var file = Backup.collect(localStorage, now);
    var c = Backup.counts(file);
    if (!c.players && !c.averages) { backupStatus("Es sind noch keine Daten gespeichert.", true); return; }
    var url = URL.createObjectURL(new Blob([JSON.stringify(file)], { type: "application/json" }));
    var a = el("a");
    a.href = url;
    a.download = Backup.fileName(now);
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 60000);
    backupStatus("Exportiert: " + many(c.players, "Spieler", "Spieler") + " mit " + many(c.rounds, "Eintrag", "Einträgen") +
      (c.averages ? " und den BlitzStars-Werten" : ". BlitzStars-Werte sind in diesem Browser nicht geladen") +
      ". Datei: " + a.download);
  }

  function importMessage(r) {
    var t = "Import fertig" + (r.exported && !isNaN(Date.parse(r.exported)) ? " (Export vom " + timeStr(Date.parse(r.exported)) + ")" : "") + ": " +
      many(r.added, "Eintrag", "Einträge") + " dazugekommen, " + fmt(r.known) + " schon vorhanden.";
    if (r.split) t += " " + many(r.split, "Sammeleintrag", "Sammeleinträge") + " durch die einzelnen Runden ersetzt.";
    if (r.noRoom) t += " " + many(r.noRoom, "älterer Eintrag passte", "ältere Einträge passten") + " nicht mehr hinein, weil die App je Spieler 500 speichert.";
    if (r.invalid) t += " " + many(r.invalid, "unlesbarer Eintrag", "unlesbare Einträge") + " ausgelassen.";
    if (r.averages === "taken") t += " BlitzStars-Werte übernommen.";
    if (r.averages === "kept") t += " Deine BlitzStars-Werte bleiben, sie sind gleich alt oder neuer.";
    return t;
  }

  function importFile() {
    var input = $("#importFile");
    var f = input.files && input.files[0];
    if (!f) return;
    backupStatus("Datei wird gelesen …");
    f.text().then(function (text) {
      var r = Backup.importText(text, localStorage, Date.now());
      reloadStored();
      backupStatus(importMessage(r));
    }).catch(function (e) {
      backupStatus((e && e.message) || "Die Datei konnte nicht gelesen werden.", true);
    }).then(function () { input.value = ""; });
  }

  // ---------- Darstellung ----------
  function render() {
    // Liegt der Schnitt aller Spieler (BlitzStars) inzwischen vor, gilt er auch für schon erkannte Runden.
    if (window.TankAvg && TankAvg.info && TankAvg.info()) {
      var changed = false;
      state.records.forEach(function (r) { if (Rating.rerate(r, state.vehicles[r.tank_id])) changed = true; });
      if (changed) save();
    }
    $("#playerName").textContent = state.player ? state.player.nickname + " · " + state.realm.toUpperCase() : "";
    $("#playerBox").hidden = !state.player;
    renderProfile();
    var sessionRecs = state.records.filter(function (r) { return r.detectedAt >= state.sessionStart; });
    renderSession(sessionRecs);
    renderList($("#sessionList"), sessionRecs, "Noch keine Runden in dieser Session.");
    var older = state.records.filter(function (r) { return r.detectedAt < state.sessionStart; });
    $("#historyBox").hidden = !older.length;
    renderList($("#historyList"), older, "");
    showLastCheck();
    lastSig = viewSignature();
  }

  function showLastCheck() {
    $("#lastCheck").textContent = state.lastCheck ? "Zuletzt geprüft: " + timeStr(state.lastCheck) : "";
  }

  /** Kurzer Fingerabdruck aller Daten, die die Anzeige bestimmen. Gleich = nichts neu zu zeichnen. */
  function viewSignature() {
    var o = state.player && state.player.overall;
    var rk = state.rating;
    var h = state.history || [];
    var last = h.length ? h[h.length - 1] : null;
    return JSON.stringify([
      state.player && state.player.account_id, state.realm, state.sessionStart, state.sessionFrom,
      JSON.stringify(state.records),
      o ? [o.battles, o.wins, o.damage_dealt, o.xp, o.frags, o.spotted] : null,
      rk ? JSON.stringify(rk) : null,
      Object.keys(state.vehicles).length,
      state.player && state.player.achievements ? JSON.stringify(state.player.achievements).length : 0,
      h.length, last ? last.d + JSON.stringify(last.s) : ""
    ]);
  }

  /** Panzerliste aus dem gespeicherten Snapshot (für Profilwerte wie Lebenszeit und Rest-HP). */
  function tankList() {
    var snap = state.snapshot || {};
    return Object.keys(snap).map(function (id) {
      return { tank_id: Number(id), all: snap[id].all, battle_life_time: snap[id].battle_life_time };
    });
  }

  function renderProfile() {
    var box = $("#profile");
    var o = state.player && state.player.overall;
    var tanks = tankList();
    var metrics = o ? Profile.metrics(o, tanks, state.vehicles, state.player.achievements, state.player.createdAt, Date.now()) : null;
    if (!metrics) { box.innerHTML = ""; return; }
    // Profil-Diagramme nur mit einzelnen Standard-Gefechten (gleiche Quelle wie die Profilwerte).
    var std = (state.records || []).filter(function (r) { return !isRanked(r) && isSingle(r); });
    ProfileView.render(box, { metrics: metrics, history: state.history || [], tanks: tanks, vehicles: state.vehicles, records: std,
      onAveragesChanged: function () { render(); } });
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
    $("#sessionSince").textContent = "seit " + timeStr(state.sessionFrom || state.sessionStart);
    // Nur Standard-Gefechte zusammenfassen; Ranked wird nicht mit normalen Gefechten vermischt.
    var rankedRecs = recs.filter(isRanked);
    var s = Tracker.summarize(recs.filter(function (r) { return !isRanked(r); }));
    var rs = Tracker.summarize(rankedRecs);
    var rankedNote = rs ? el("p", "muted ranked-note", "Dazu " + rs.battles + (rs.battles === 1 ? " Ranked-Gefecht" : " Ranked-Gefechte") +
      " (Ø " + fmt(rs.avg.damage) + " Schaden, Siegquote " + pct(rs.avg.winRate) + "), getrennt gezählt.") : null;
    if (!s) {
      box.appendChild(el("p", "muted", rs ? "Noch keine Standard-Gefechte in dieser Session." : "Sobald du Runden gespielt hast, erscheint hier deine Session-Bewertung."));
      if (rankedNote) box.appendChild(rankedNote);
      return;
    }
    box.appendChild(badge(s.grade, s.score));
    var info = el("div", "summary-info");
    info.appendChild(el("div", "summary-title", s.grade.label));
    var grid = el("div", "stats");
    grid.appendChild(stat("Runden", fmt(s.battles)));
    grid.appendChild(stat("Siegquote", pct(s.avg.winRate)));
    grid.appendChild(stat("Ø verursacht", fmt(s.avg.damage)));
    grid.appendChild(stat("Ø erhalten", fmt(s.avg.damageReceived)));
    grid.appendChild(stat("Ø Abschüsse", s.avg.frags ? fmt(s.avg.frags, 2) : "–"));
    grid.appendChild(stat("Schadens\u00adverhältnis", s.avg.damageRatio === null ? "–" : fmt(s.avg.damageRatio, 2)));
    grid.appendChild(stat("Trefferquote", pct(s.avg.hitRate)));
    info.appendChild(grid);
    if (rankedNote) info.appendChild(rankedNote);
    box.appendChild(info);
  }

  var PART_LABEL = { damage: "Verursacht", received: "Erhalten", frags: "Abschüsse", spotted: "Aufklärung", hitRate: "Treffer", win: "Sieg", survival: "Überleben" };

  function renderList(container, recs, emptyText) {
    var scroll = container.scrollTop; // Scrollposition bei der automatischen Aktualisierung behalten
    container.innerHTML = "";
    if (!recs.length) {
      if (emptyText) container.appendChild(el("p", "muted", emptyText));
      return;
    }
    recs.forEach(function (r) {
      if (isSingle(r)) container.appendChild(card(r));
      else Tracker.split(r).forEach(function (part) { container.appendChild(sumCard(r, part)); });
    });
    container.scrollTop = scroll;
  }

  function isRanked(r) { return r.mode === "ranked"; }

  /** Eine einzelne Runde mit exakten Werten, kein Sammeleintrag (nur Summe mehrerer Runden bekannt). */
  function isSingle(r) { return r.battles === 1; }

  /** Kopfzeile einer Runde: Bild, Gefechtsart, Panzer, Zeit und Ergebnis. */
  function battleHead(r, v, when, d) {
    var head = el("div", "battle-head");
    var img = BlitzKit.tankImg(r.tank_id, v.image);
    if (img) head.appendChild(img);
    var title = el("div", "battle-title");
    var mode = isRanked(r) ? ["ranked", "Ranked-Gefecht"] : ["standard", "Standard-Gefecht"];
    var mb = el("span", "mode " + mode[0], mode[1]);
    mb.title = isRanked(r) ? "Gewertetes Gefecht (Ranked). Zählt bei Wargaming getrennt von den normalen Gefechten."
      : "Normales Zufallsgefecht. Zählt in deine normale Statistik.";
    title.appendChild(mb);
    title.appendChild(el("div", "tank-name", (v.tier ? ROMAN[v.tier] + " · " : "") + v.name));
    title.appendChild(el("div", "battle-sub", [TYPE_LABEL[v.type] || "", when].filter(Boolean).join(" · ")));
    head.appendChild(title);
    var outcome = d.wins ? ["win", "Sieg"] : d.losses ? ["loss", "Niederlage"]
      : d.wins === null || d.losses === null ? ["draw", "Ergebnis unbekannt"] : ["draw", "Unentschieden"];
    head.appendChild(el("span", "pill " + outcome[0], outcome[1]));
    return head;
  }

  /**
   * Eine Runde, von der nur die Summe mit anderen Runden bekannt ist (App war beim Spielen zu).
   * Zeigt nur, was sicher feststeht, und keine Note.
   */
  function sumCard(r, part) {
    var v = vehicleOf(r), d = part.delta, s = r.delta;
    var c = el("article", "battle");
    c.appendChild(battleHead(r, v, part.time ? timeStr(part.time) : "vor " + timeStr(r.time), d));
    var grid = el("div", "stats compact");
    grid.appendChild(stat("Schaden verursacht", fmt(d.damage_dealt)));
    grid.appendChild(stat("Schaden erhalten", fmt(d.damage_received)));
    grid.appendChild(stat("Abschüsse", r.ref && r.ref.frags === null ? "–" : fmt(d.frags)));
    grid.appendChild(stat("Aufgeklärt", fmt(d.spotted)));
    grid.appendChild(stat("Treffer", "–"));
    grid.appendChild(stat("Überlebt", d.survived_battles === null ? "–" : d.survived_battles ? "Ja" : "Nein"));
    grid.appendChild(stat("EP", fmt(d.xp)));
    grid.appendChild(stat("Schaden/HP", "–"));
    c.appendChild(grid);
    c.appendChild(el("div", "ref muted", "Einzelwerte unbekannt, deshalb keine Note. Die App hat " + r.battles +
      " Runden auf einmal erfasst, dafür nennt Wargaming nur die Summe: " + fmt(s.damage_dealt) + " Schaden verursacht, " +
      fmt(s.damage_received) + " erhalten, " + fmt(s.wins) + (s.wins === 1 ? " Sieg." : " Siege.")));
    return c;
  }

  function vehicleOf(r) {
    return r.tank_id ? (state.vehicles[r.tank_id] || { name: "Panzer #" + r.tank_id }) : { name: "Panzer unbekannt" };
  }

  function card(r) {
    var v = vehicleOf(r);
    var res = r.result;
    var c = el("article", "battle");

    var head = battleHead(r, v, timeStr(r.time), r.delta);
    head.appendChild(badge(res.grade, res.score));
    c.appendChild(head);

    var x = res.values;
    var grid = el("div", "stats compact");
    grid.appendChild(stat("Schaden verursacht", fmt(x.damage)));
    grid.appendChild(stat("Schaden erhalten", fmt(x.damageReceived)));
    // Liefert Wargaming keine Abschüsse pro Panzer, steht hier "–" statt einer falschen 0
    grid.appendChild(stat("Abschüsse", r.ref && r.ref.frags === null && !x.frags ? "–" : fmt(x.frags)));
    grid.appendChild(stat("Aufgeklärt", fmt(x.spotted)));
    grid.appendChild(stat("Treffer", x.hitRate === null ? "–" : pct(x.hitRate)));
    grid.appendChild(stat("Überlebt", x.survival ? "Ja" : "Nein"));
    grid.appendChild(stat("EP", fmt(x.xp)));
    grid.appendChild(stat("Schaden/HP", x.hpRatio === null ? "–" : fmt(x.hpRatio, 2)));
    c.appendChild(grid);

    var bars = el("div", "bars");
    Object.keys(PART_LABEL).forEach(function (k) {
      var row = el("div", "bar-row");
      row.appendChild(el("span", "bar-label", PART_LABEL[k]));
      var track = el("div", "bar-track");
      var fill = el("div", "bar-fill");
      if (res.parts[k] === undefined) return; // ältere gespeicherte Runden
      var val = Math.round(res.parts[k] * 100);
      fill.style.width = val + "%";
      fill.className = "bar-fill " + (val >= 60 ? "hi" : val >= 40 ? "mid" : "lo");
      track.appendChild(fill);
      row.appendChild(track);
      bars.appendChild(row);
    });
    c.appendChild(bars);

    var imp = Rating.improve(res, r.ref, v.type);
    // Zuerst, was gut lief (mit Zahlen), dann die Verbesserungen
    var good = Rating.wentWell(res, r.ref, v.type);
    if (good.length) {
      var gb = el("div", "wentwell");
      gb.appendChild(el("div", "wentwell-title", "Das lief gut"));
      var gl = el("ul", "steps");
      good.forEach(function (x) { gl.appendChild(el("li", null, x)); });
      gb.appendChild(gl);
      c.appendChild(gb);
    }
    if (imp) {
      var ib = el("div", "improve " + imp.type);
      ib.appendChild(el("div", "improve-title", imp.type === "polish" ? "So holst du noch mehr raus" : "Das kannst du besser machen"));
      if (imp.text) ib.appendChild(el("div", null, imp.text));
      if (imp.steps && imp.steps.length) {
        if (imp.type !== "polish") ib.appendChild(el("div", "improve-sub", TYPE_LABEL[v.type] ? "So machst du es als " + TYPE_LABEL[v.type] + ":" : "So machst du es:"));
        var sl = el("ul", "steps");
        imp.steps.forEach(function (x) { sl.appendChild(el("li", null, x)); });
        ib.appendChild(sl);
      }
      if (window.Glossary) Glossary.linkify(ib); // Fachbegriffe → Taktik-Seite
      c.appendChild(ib);
    }
    if (res.feedback.length) {
      var ul = el("ul", "tips");
      res.feedback.forEach(function (t) {
        var ks = (imp && imp.keys) || [];
        if (t.key && (ks.indexOf(t.key) >= 0 || (ks.indexOf("died") >= 0 && t.key === "damage"))) return; // steht schon im Hinweis
        if (t.type === "good") return; // steht schon unter "Das lief gut"
        ul.appendChild(el("li", "tip " + t.type, t.text));
      });
      c.appendChild(ul);
    }
    var refText = r.ref.ranked ? (r.ref.source === "career"
        ? "Maßstab: dein Ranked-Schnitt aus " + fmt(r.ref.battles) + " Ranked-Gefechten (Ø " + fmt(r.ref.damage) + " verursacht, Ø " + fmt(r.ref.damageReceived) + " erhalten)."
        : "Maßstab: allgemeiner Richtwert, da du noch wenige Ranked-Gefechte hast.") +
        (r.tank_id ? "" : " Welchen Panzer du gefahren bist, gibt Wargaming bei Ranked nicht an.")
      : r.ref.source === "career"
      ? "Maßstab: dein Schnitt aus " + fmt(r.ref.battles) + " Gefechten auf diesem Panzer (Ø " + fmt(r.ref.damage) + " Schaden)."
      : r.ref.source === "server"
        ? "Maßstab: Schnitt aller Spieler auf diesem Panzer (Ø " + fmt(r.ref.damage) + " verursacht, Ø " + fmt(r.ref.damageReceived) + " erhalten, " + fmt(r.ref.spotted, 1) + " aufgeklärt, Quelle BlitzStars)."
      : r.ref.source === "class"
        ? "Maßstab: Richtwert für " + Classes.label(r.ref.tier, r.ref.type) + " (" + fmt(r.ref.damage) + " Schaden, " + fmt(r.ref.spotted, 1) + " aufgeklärt), da du weniger als " + Rating.MIN_CAREER_BATTLES + " Gefechte mit dem Panzer hast."
        : "Maßstab: HP des Panzers (" + fmt(r.ref.damage) + "), da du weniger als " + Rating.MIN_CAREER_BATTLES + " Gefechte damit hast.";
    if (r.ref.source === "career" && r.ref.damageReceived) refText = refText.replace(" Schaden).", " verursacht, Ø " + fmt(r.ref.damageReceived) + " erhalten).");
    // Vergleich mit allen Spielern auf diesem Panzer (BlitzStars), sonst Schätzwert für Stufe und Klasse
    var srv = !r.ref.ranked && window.TankAvg ? TankAvg.expect(r.tank_id) : null;
    if (srv && r.ref.source === "server") {
      // Wo du mit deinem Gesamtschnitt auf dem Panzer unter allen Spielern stehst (nur Einordnung, kein Maßstab)
      var car = state.snapshot && state.snapshot[r.tank_id] && Rating.averages(state.snapshot[r.tank_id].all);
      var pp = car && car.battles >= Rating.MIN_CAREER_BATTLES ? TankAvg.percentile(r.tank_id, "dmg", car.damage) : null;
      refText += " Siegquote aller Spieler: " + pct(srv.winRate) + "." +
        (pp !== null ? " Mit deinem Schaden auf diesem Panzer bist du " + TankAvg.pctText(pp) + "." : "");
    } else if (r.ref.source === "career" && r.ref.classDamage) refText += " Richtwert für " + Classes.label(r.ref.tier, r.ref.type) + ": " + fmt(r.ref.classDamage) + " Schaden.";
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
    $("#btnCheck").addEventListener("click", manualCheck);
    $("#btnSession").addEventListener("click", newSession);
    $("#btnSettings").addEventListener("click", switchPlayer);
    $("#btnWidget").addEventListener("click", function () { window.open(widgetUrl(), "_blank", "noopener"); });
    $("#btnWidgetCopy").addEventListener("click", copyWidgetLink);
    $("#btnExport").addEventListener("click", exportAll);
    $("#btnImport").addEventListener("click", function () { $("#importFile").click(); });
    $("#importFile").addEventListener("change", importFile);
    // Bereiche zum Auf- und Zuklappen (Profilkarten klappt profile-view.js beim Zeichnen ein)
    if (window.Fold) {
      Fold.make($("#sessionBox"), $("#sessionBox > h2"), "session", true);
      Fold.make($("#roundsBox"), $("#roundsBox > h2"), "runden", true);
      Fold.make($("#historyBox"), $("#historyBox > h2"), "frueher", false);
    }
    document.addEventListener("visibilitychange", function () {
      if (!document.hidden && pollTimer) check(false);
    });

    // Durchschnittswerte aller Spieler je Panzer (BlitzStars) nachladen; danach neu zeichnen.
    if (window.TankAvg) TankAvg.load(BASE).then(function (info) { if (info && state && !$("#main").hidden) render(); });

    // Vor/Zurück im Browser wechselt zwischen Spielerauswahl und Spielern.
    window.addEventListener("popstate", route);
    window.addEventListener("storage", onStorage);
    // Startadresse zeigt immer die Spielerauswahl; /WoTB-Stats/Name (oder ?spieler=Name) öffnet direkt diesen Spieler.
    route();
  }

  document.addEventListener("DOMContentLoaded", init);
})();
