/*
 * Stream-Widget (OBS-Browserquelle): Werte der aktuellen Session, gleiche Regel wie die Haupt-App.
 * Aufruf: widget.html?spieler=Name&server=eu
 */
(function () {
  "use strict";

  var CONFIG = window.WOTB_CONFIG || {};
  var REFRESH_MS = 10000;
  var params = new URLSearchParams(location.search);
  var nickname = (params.get("spieler") || params.get("player") || "").trim();
  var realm = (params.get("server") || CONFIG.defaultRealm || "eu").toLowerCase();
  var demo = params.get("demo") === "1";

  if (window.obsstudio || params.get("hintergrund") === "durchsichtig" || params.get("hintergrund") === "aus") {
    document.documentElement.classList.add("transparent");
  }
  if (params.get("hintergrund") === "aus") document.body.classList.add("no-bg");
  if (params.get("layout") === "senkrecht") document.body.classList.add("vertical");

  var $ = function (s) { return document.querySelector(s); };
  var api = window.WgApi ? new WgApi(CONFIG.appId, realm) : null;
  var accountId = null;
  var lastValues = {};
  var resetRequested = false;

  function fmtInt(n) { return Math.round(n).toLocaleString("de-DE"); }
  function fmtDec(n, d) { return n.toLocaleString("de-DE", { minimumFractionDigits: d, maximumFractionDigits: d }); }

  function derive(s) {
    var b = s.battles || 0;
    return {
      battles: b,
      winrate: b ? s.wins / b * 100 : 0,
      avgDmg: b ? s.damage_dealt / b : 0,
      ratio: s.damage_received ? s.damage_dealt / s.damage_received : 0,
      xp: b ? s.xp / b : 0
    };
  }

  var FIELDS = ["battles", "wins", "damage_dealt", "damage_received", "xp"];

  /** Panzerstatistik als {tank_id: {battles, wins, damage_dealt, damage_received, xp, t}} (t = letztes Gefecht). */
  function tankMap(tanks) {
    var m = {};
    tanks.forEach(function (tank) {
      var a = tank.all || {}, e = { t: tank.last_battle_time || 0 };
      FIELDS.forEach(function (f) { e[f] = a[f] || 0; });
      m[tank.tank_id] = e;
    });
    return m;
  }
  function times(m) { return Object.keys(m).map(function (id) { return m[id].t; }); }

  /*
   * Stand zu Sessionbeginn je Panzer, im Browser gespeichert (übersteht Neuladen der Quelle in OBS).
   * Gleiche Regel wie in der Haupt-App (js/session.js): nach 3 Std. ohne Gefecht beginnt eine neue Session.
   * Gibt die Summe der Session-Gefechte zurück.
   */
  function sessionDiff(key, cur) {
    var store = null;
    try { store = JSON.parse(localStorage.getItem(key) || "null"); } catch (e) { store = null; }
    // src "tanks3": Stand je Panzer. Ältere Speicher (eine Summe) passen nicht zur gemeinsamen Regel.
    if (!store || store.src !== "tanks3" || resetRequested || params.get("neu") === "1" && !sessionDiff.resetDone) {
      store = { src: "tanks3", start: Date.now(), base: cur, prev: cur, latest: Session.latest(times(cur)) };
      sessionDiff.resetDone = true;
      resetRequested = false;
    } else {
      var brk = Session.findBreak(store.latest, times(cur));
      if (brk) {
        // Neue Session: Ausgangsstand ist der Stand direkt vor dem ersten Gefecht nach der Pause.
        var base = {};
        Object.keys(cur).forEach(function (id) {
          base[id] = cur[id].t > brk ? (store.prev[id] || null) : cur[id];
        });
        store.base = base;
        // Beginn wie in der App: erstes Gefecht nach der Pause.
        var first = Infinity;
        Object.keys(cur).forEach(function (id) { if (cur[id].t > brk && cur[id].t < first) first = cur[id].t; });
        store.start = isFinite(first) ? first * 1000 : Date.now();
      }
      if (!store.start) store.start = Date.now(); // Speicher von vor dieser Anzeige
      store.prev = cur;
      store.latest = Math.max(store.latest || 0, Session.latest(times(cur)));
    }
    try { localStorage.setItem(key, JSON.stringify(store)); } catch (e) { /* ohne Speicher: nur diese Sitzung */ }
    var d = {};
    FIELDS.forEach(function (f) { d[f] = 0; });
    Object.keys(cur).forEach(function (id) {
      var b = store.base[id]; // fehlt: Panzer erst in dieser Session gespielt
      FIELDS.forEach(function (f) { d[f] += cur[id][f] - (b ? b[f] : 0); });
    });
    d.start = store.start;
    return d;
  }

  function setStat(key, value) {
    var v = $('.stat[data-key="' + key + '"] .value');
    if (lastValues[key] !== undefined && lastValues[key] !== value) {
      v.classList.remove("flash"); void v.offsetWidth; v.classList.add("flash");
    }
    lastValues[key] = value;
    v.textContent = value;
  }

  /* Zeigt nur die Werte der aktuellen Session (dieselben wie „Aktuelle Session“ in der App). */
  function render(diff) {
    var s = derive(diff);
    var has = diff.battles > 0;
    setStat("battles", fmtInt(diff.battles));
    setStat("winrate", has ? fmtDec(s.winrate, 1) + " %" : "–");
    setStat("avgDmg", has ? fmtInt(s.avgDmg) : "–");
    setStat("ratio", has && diff.damage_received ? fmtDec(s.ratio, 2) : "–");
    setStat("xp", has ? fmtInt(s.xp) : "–");
    // Gleiche Schreibweise wie „Aktuelle Session seit …“ in der App.
    $("#wSince").textContent = diff.start ? "Aktuelle Session seit " + new Date(diff.start).toLocaleString("de-DE",
      { weekday: "short", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }) : "";
    showError("");
  }

  function showError(msg) {
    var el = $("#wError");
    el.hidden = !msg;
    el.textContent = msg;
  }

  /* Testdaten: jede Aktualisierung kommt ein Gefecht dazu. */
  var demoTank = { tank_id: 1, last_battle_time: Math.floor(Date.now() / 1000) - 600,
    all: { battles: 8412, wins: 4609, damage_dealt: 13790000, damage_received: 11120000, xp: 5200000 } };
  function demoFetch() {
    if (demoFetch.n++ > 0) {
      var a = demoTank.all, win = Math.random() < 0.6;
      a.battles += 1;
      a.wins += win ? 1 : 0;
      a.damage_dealt += 1200 + Math.round(Math.random() * 2200);
      a.damage_received += 700 + Math.round(Math.random() * 1400);
      a.xp += 400 + Math.round(Math.random() * 900);
      demoTank.last_battle_time = Math.floor(Date.now() / 1000);
    }
    return Promise.resolve({ id: "demo", tanks: [demoTank] });
  }
  demoFetch.n = 0;

  function liveFetch() {
    var idPromise = accountId ? Promise.resolve(accountId) : api.findPlayer(nickname).then(function (p) {
      accountId = p.account_id; return accountId;
    });
    // Gleiche Quelle wie die Haupt-App (Panzerstatistik): Wargaming aktualisiert sie nach einem Gefecht
    // deutlich früher als die Kontostatistik (account/info), die das Widget vorher nutzte.
    return idPromise.then(function (id) { return api.tankStats(id); }).then(function (tanks) {
      if (!tanks || !tanks.length) throw new Error("Keine Statistik für „" + nickname + "“ gefunden.");
      return { id: accountId, tanks: tanks };
    });
  }

  function refresh() {
    (demo ? demoFetch() : liveFetch()).then(function (r) {
      render(sessionDiff("wotb-widget:" + realm + ":" + r.id, tankMap(r.tanks)));
    }).catch(function (err) {
      showError(err.message || String(err));
    });
  }

  if (!nickname && !demo) {
    showError("Spielername fehlt. Beispiel: widget.html?spieler=DeinName&server=eu");
    return;
  }
  /* Startet auch in der Haupt-App eine neue Session (gleicher Browser, gleiche Spielerdaten).
     In OBS hat die Quelle einen eigenen Speicher, dort wird nur das Widget zurückgesetzt. */
  function newAppSession() {
    if (demo || !accountId) return;
    var key = "wotb-stats-v2:player:" + realm + ":" + accountId;
    try {
      var s = JSON.parse(localStorage.getItem(key) || "null");
      if (!s) return;
      s.sessionStart = Date.now();
      delete s.sessionFrom;
      localStorage.setItem(key, JSON.stringify(s));
    } catch (e) { /* ohne Speicher: nur das Widget */ }
  }

  $("#wReset").addEventListener("click", function () {
    resetRequested = true;
    newAppSession();
    if (demo) demoFetch.n = 0;
    refresh();
  });

  /* OBS und offene Tabs laden das Widget nicht von selbst neu. Gibt es eine neue Version,
     lädt es sich deshalb selbst neu (Prüfung alle 5 Minuten). Der Session-Stand bleibt dabei erhalten. */
  var VERSION = (document.querySelector('meta[name="wotb-version"]') || {}).content;
  function checkVersion() {
    fetch("widget.html?v=" + Date.now(), { cache: "no-store" }).then(function (r) { return r.ok ? r.text() : ""; }).then(function (html) {
      var m = /name="wotb-version" content="([^"]+)"/.exec(html);
      if (m && VERSION && m[1] !== VERSION) location.reload();
    }).catch(function () { /* nächster Versuch in 5 Minuten */ });
  }
  if (!demo) setInterval(checkVersion, 5 * 60 * 1000);

  refresh();
  setInterval(refresh, demo ? 4000 : REFRESH_MS);
})();
