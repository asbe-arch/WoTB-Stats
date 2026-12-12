/*
 * Stream-Widget (OBS-Browserquelle): Gesamtwerte und Werte seit Streambeginn.
 * Aufruf: widget.html?spieler=Name&server=eu
 */
(function () {
  "use strict";

  var CONFIG = window.WOTB_CONFIG || {};
  var REFRESH_MS = 10000;
  var SESSION_GAP_MS = 3 * 60 * 60 * 1000; // nach 3 Std. ohne Widget beginnt ein neuer Stream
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

  function pick(s) {
    return { battles: s.battles, wins: s.wins, damage_dealt: s.damage_dealt, damage_received: s.damage_received, xp: s.xp || 0 };
  }

  /* Stand zu Streambeginn, im Browser gespeichert (übersteht Neuladen der Quelle in OBS). */
  function sessionBase(key, stats) {
    var store = {};
    try { store = JSON.parse(localStorage.getItem(key) || "null") || {}; } catch (e) { store = {}; }
    var now = Date.now();
    // store.src: ältere Sessions basierten auf der Kontostatistik und passen nicht zur Panzerstatistik.
    if (!store.base || store.src !== "tanks" || resetRequested || params.get("neu") === "1" && !sessionBase.resetDone || now - (store.last || 0) > SESSION_GAP_MS ||
        (stats.battles || 0) < (store.base.battles || 0)) {
      store = { start: now, src: "tanks", base: pick(stats) };
      sessionBase.resetDone = true;
      resetRequested = false;
    }
    if (store.base.xp === undefined) store.base.xp = stats.xp || 0; // ältere Sessions ohne EP
    store.last = now;
    try { localStorage.setItem(key, JSON.stringify(store)); } catch (e) { /* ohne Speicher: nur diese Sitzung */ }
    return store;
  }

  function setStat(key, value) {
    var v = $('.stat[data-key="' + key + '"] .value');
    if (lastValues[key] !== undefined && lastValues[key] !== value) {
      v.classList.remove("flash"); void v.offsetWidth; v.classList.add("flash");
    }
    lastValues[key] = value;
    v.textContent = value;
  }

  /* Zeigt nur die Werte der aktuellen Session (seit Streambeginn). */
  function render(stats, store) {
    var base = store.base;
    var diff = {
      battles: stats.battles - base.battles,
      wins: stats.wins - base.wins,
      damage_dealt: stats.damage_dealt - base.damage_dealt,
      damage_received: stats.damage_received - base.damage_received,
      xp: (stats.xp || 0) - (base.xp || 0)
    };
    var s = derive(diff);
    var has = diff.battles > 0;
    setStat("battles", fmtInt(diff.battles));
    setStat("winrate", has ? fmtDec(s.winrate, 1) + " %" : "–");
    setStat("avgDmg", has ? fmtInt(s.avgDmg) : "–");
    setStat("ratio", has && diff.damage_received ? fmtDec(s.ratio, 2) : "–");
    setStat("xp", has ? fmtInt(s.xp) : "–");
    showError("");
  }

  function showError(msg) {
    var el = $("#wError");
    el.hidden = !msg;
    el.textContent = msg;
  }

  /* Testdaten: jede Aktualisierung kommt ein Gefecht dazu. */
  var demoStats = { battles: 8412, wins: 4609, damage_dealt: 13790000, damage_received: 11120000, xp: 5200000 };
  function demoFetch() {
    if (demoFetch.n++ > 0) {
      var win = Math.random() < 0.6;
      demoStats.battles += 1;
      demoStats.wins += win ? 1 : 0;
      demoStats.damage_dealt += 1200 + Math.round(Math.random() * 2200);
      demoStats.damage_received += 700 + Math.round(Math.random() * 1400);
      demoStats.xp += 400 + Math.round(Math.random() * 900);
    }
    return Promise.resolve({ name: nickname || "Demo-Spieler", id: "demo", stats: demoStats });
  }
  demoFetch.n = 0;

  /** Summiert die Werte aller Panzer zu Gesamtwerten des Spielers. */
  function sumTanks(tanks) {
    var t = { battles: 0, wins: 0, damage_dealt: 0, damage_received: 0, xp: 0 };
    tanks.forEach(function (tank) {
      var a = tank.all || {};
      Object.keys(t).forEach(function (k) { t[k] += a[k] || 0; });
    });
    return t;
  }

  function liveFetch() {
    var idPromise = accountId ? Promise.resolve(accountId) : api.findPlayer(nickname).then(function (p) {
      accountId = p.account_id; return accountId;
    });
    // Gleiche Quelle wie die Haupt-App (Panzerstatistik): Wargaming aktualisiert sie nach einem Gefecht
    // deutlich früher als die Kontostatistik (account/info), die das Widget vorher nutzte.
    return idPromise.then(function (id) { return api.tankStats(id); }).then(function (tanks) {
      if (!tanks || !tanks.length) throw new Error("Keine Statistik für „" + nickname + "“ gefunden.");
      return { id: accountId, stats: sumTanks(tanks) };
    });
  }

  function refresh() {
    (demo ? demoFetch() : liveFetch()).then(function (r) {
      var store = sessionBase("wotb-widget:" + realm + ":" + r.id, r.stats);
      render(r.stats, store);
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
      localStorage.setItem(key, JSON.stringify(s));
    } catch (e) { /* ohne Speicher: nur das Widget */ }
  }

  $("#wReset").addEventListener("click", function () {
    resetRequested = true;
    newAppSession();
    if (demo) demoFetch.n = 0;
    refresh();
  });

  refresh();
  setInterval(refresh, demo ? 4000 : REFRESH_MS);
})();
