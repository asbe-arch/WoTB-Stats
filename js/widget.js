/*
 * Stream-Widget (OBS-Browserquelle): Gesamtwerte und Werte seit Streambeginn.
 * Aufruf: widget.html?spieler=Name&server=eu
 */
(function () {
  "use strict";

  var CONFIG = window.WOTB_CONFIG || {};
  var REFRESH_MS = 20000;
  var SESSION_GAP_MS = 3 * 60 * 60 * 1000; // nach 3 Std. ohne Widget beginnt ein neuer Stream
  var params = new URLSearchParams(location.search);
  var nickname = (params.get("spieler") || params.get("player") || "").trim();
  var realm = (params.get("server") || CONFIG.defaultRealm || "eu").toLowerCase();
  var demo = params.get("demo") === "1";

  if (params.get("hintergrund") === "aus") document.body.classList.add("no-bg");
  if (params.get("layout") === "senkrecht") document.body.classList.add("vertical");

  var $ = function (s) { return document.querySelector(s); };
  var api = window.WgApi ? new WgApi(CONFIG.appId, realm) : null;
  var accountId = null;
  var lastValues = {};

  function fmtInt(n) { return Math.round(n).toLocaleString("de-DE"); }
  function fmtDec(n, d) { return n.toLocaleString("de-DE", { minimumFractionDigits: d, maximumFractionDigits: d }); }

  function derive(s) {
    var b = s.battles || 0;
    return {
      battles: b,
      winrate: b ? s.wins / b * 100 : 0,
      avgDmg: b ? s.damage_dealt / b : 0,
      ratio: s.damage_received ? s.damage_dealt / s.damage_received : 0
    };
  }

  function pick(s) {
    return { battles: s.battles, wins: s.wins, damage_dealt: s.damage_dealt, damage_received: s.damage_received };
  }

  /* Stand zu Streambeginn, im Browser gespeichert (übersteht Neuladen der Quelle in OBS). */
  function sessionBase(key, stats) {
    var store = {};
    try { store = JSON.parse(localStorage.getItem(key) || "null") || {}; } catch (e) { store = {}; }
    var now = Date.now();
    if (!store.base || params.get("neu") === "1" && !sessionBase.resetDone || now - (store.last || 0) > SESSION_GAP_MS ||
        (stats.battles || 0) < (store.base.battles || 0)) {
      store = { start: now, base: pick(stats) };
      sessionBase.resetDone = true;
    }
    store.last = now;
    try { localStorage.setItem(key, JSON.stringify(store)); } catch (e) { /* ohne Speicher: nur diese Sitzung */ }
    return store;
  }

  function setStat(key, value, sub) {
    var el = $('.stat[data-key="' + key + '"]');
    var v = el.querySelector(".value");
    if (lastValues[key] !== undefined && lastValues[key] !== value) {
      v.classList.remove("flash"); void v.offsetWidth; v.classList.add("flash");
    }
    lastValues[key] = value;
    v.textContent = value;
    el.querySelector(".sub").innerHTML = sub;
  }

  function cmp(sessionVal, totalVal, text) {
    var cls = sessionVal > totalVal ? "good" : sessionVal < totalVal ? "bad" : "";
    return 'Stream: <b class="' + cls + '">' + text + "</b>";
  }

  function render(name, stats, store) {
    var t = derive(stats);
    var base = store.base;
    var diff = {
      battles: stats.battles - base.battles,
      wins: stats.wins - base.wins,
      damage_dealt: stats.damage_dealt - base.damage_dealt,
      damage_received: stats.damage_received - base.damage_received
    };
    var s = derive(diff);
    var has = diff.battles > 0;
    var none = 'Stream: <b>–</b>';

    $("#wName").textContent = name;
    var since = new Date(store.start);
    $("#wSession").textContent = "Stream seit " + since.toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" }) + " Uhr";

    setStat("battles", fmtInt(t.battles), "Stream: <b>+" + fmtInt(diff.battles) + "</b>");
    setStat("winrate", fmtDec(t.winrate, 2) + " %", has ? cmp(s.winrate, t.winrate, fmtDec(s.winrate, 1) + " %") : none);
    setStat("avgDmg", fmtInt(t.avgDmg), has ? cmp(s.avgDmg, t.avgDmg, fmtInt(s.avgDmg)) : none);
    setStat("ratio", fmtDec(t.ratio, 2), has && diff.damage_received ? cmp(s.ratio, t.ratio, fmtDec(s.ratio, 2)) : none);
    showError("");
  }

  function showError(msg) {
    var el = $("#wError");
    el.hidden = !msg;
    el.textContent = msg;
  }

  /* Testdaten: jede Aktualisierung kommt ein Gefecht dazu. */
  var demoStats = { battles: 8412, wins: 4609, damage_dealt: 13790000, damage_received: 11120000 };
  function demoFetch() {
    if (demoFetch.n++ > 0) {
      var win = Math.random() < 0.6;
      demoStats.battles += 1;
      demoStats.wins += win ? 1 : 0;
      demoStats.damage_dealt += 1200 + Math.round(Math.random() * 2200);
      demoStats.damage_received += 700 + Math.round(Math.random() * 1400);
    }
    return Promise.resolve({ name: nickname || "Demo-Spieler", id: "demo", stats: demoStats });
  }
  demoFetch.n = 0;

  function liveFetch() {
    var idPromise = accountId ? Promise.resolve(accountId) : api.findPlayer(nickname).then(function (p) {
      accountId = p.account_id; return accountId;
    });
    return idPromise.then(function (id) { return api.playerInfo(id); }).then(function (info) {
      if (!info || !info.statistics) throw new Error("Keine Statistik für „" + nickname + "“ gefunden.");
      return { name: info.nickname, id: accountId, stats: info.statistics.all };
    });
  }

  function refresh() {
    (demo ? demoFetch() : liveFetch()).then(function (r) {
      var store = sessionBase("wotb-widget:" + realm + ":" + r.id, r.stats);
      render(r.name, r.stats, store);
    }).catch(function (err) {
      showError(err.message || String(err));
    });
  }

  if (!nickname && !demo) {
    showError("Spielername fehlt. Beispiel: widget.html?spieler=DeinName&server=eu");
    return;
  }
  refresh();
  setInterval(refresh, demo ? 4000 : REFRESH_MS);
})();
