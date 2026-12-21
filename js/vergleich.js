/* Oberfläche der Seite „Panzervergleich“ (vergleich.html). */
(function () {
  "use strict";

  var STORE_KEY = "wotb-stats-v2";              // Speicher der Haupt-App: hier nur lesen, nie schreiben
  var PICK_KEY = "wotb-stats:vergleich";        // zuletzt verglichene Panzer je Spieler
  var REFRESH_MS = 60 * 1000;
  var CONFIG = window.WOTB_CONFIG || {};
  var TYPE_LABEL = { lightTank: "Leichter Panzer", mediumTank: "Mittlerer Panzer", heavyTank: "Schwerer Panzer", "AT-SPG": "Jagdpanzer" };
  var ROMAN = ["", "I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X"];

  var store = readJson(STORE_KEY) || {};
  var vehicles = store.vehicles || {};
  var player = null, realm = "eu", api = null;
  var tanks = [], pair = [null, null];
  var lastLoad = 0, loading = false, openPicker = null;

  function readJson(key) { try { return JSON.parse(localStorage.getItem(key)); } catch (e) { return null; } }
  function $(sel) { return document.querySelector(sel); }
  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined && text !== null) e.textContent = text;
    return e;
  }
  function fmt(n) { return n.toLocaleString("de-DE"); }
  function status(msg, isError) {
    $("#status").textContent = msg || "";
    $("#status").className = "status" + (isError ? " error" : "");
  }
  function info(id) { return vehicles[id] || { name: "Panzer #" + id }; }
  function label(id) { var v = info(id); return (v.tier ? ROMAN[v.tier] + " · " : "") + v.name; }
  function tankById(id) { return tanks.filter(function (t) { return t.tank_id === id; })[0]; }

  // ---------- Spieler und Daten ----------

  /** Spieler aus der Adresse (?spieler=Name&server=eu), sonst der zuletzt in der App angesehene. */
  function findPlayer() {
    var q = new URLSearchParams(location.search);
    var name = (q.get("spieler") || "").trim();
    if (!name) return store.last ? { account_id: store.last.account_id, nickname: store.last.nickname, realm: store.last.realm } : null;
    var r = WG_REALMS[q.get("server")] ? q.get("server") : "eu";
    var known = (store.recent || []).filter(function (p) { return p.realm === r && p.nickname.toLowerCase() === name.toLowerCase(); })[0];
    return known ? { account_id: known.account_id, nickname: known.nickname, realm: r } : { nickname: name, realm: r };
  }

  function start() {
    Object.keys(WG_REALMS).forEach(function (k) {
      var o = el("option", null, WG_REALMS[k].label);
      o.value = k;
      $("#realm").appendChild(o);
    });
    [0, 1].forEach(buildPicker);
    var p = findPlayer();
    if (!p) { $("#setup").hidden = false; return; }
    realm = p.realm;
    api = new WgApi(CONFIG.appId, realm);
    showPlayer(p);
    status("Lade Panzer …");
    (p.account_id ? Promise.resolve(p) : api.findPlayer(p.nickname)).then(function (x) {
      player = { account_id: x.account_id, nickname: x.nickname };
      showPlayer(player);
      var saved = readJson(STORE_KEY + ":player:" + realm + ":" + player.account_id);
      if (saved && saved.snapshot) {
        // Gespeicherter Stand der App: sofort anzeigen, die frischen Werte folgen
        setTanks(Object.keys(saved.snapshot).map(function (id) {
          return { tank_id: Number(id), all: saved.snapshot[id].all, battle_life_time: saved.snapshot[id].battle_life_time };
        }));
      }
      return refresh();
    }).catch(function (e) {
      status(e.message || String(e), true);
      $("#setup").hidden = false;
      $("#nickname").value = p.nickname;
      $("#realm").value = realm;
    });
    document.addEventListener("visibilitychange", function () {
      if (!document.hidden && player && Date.now() - lastLoad > REFRESH_MS) refresh();
    });
    if (window.TankAvg) TankAvg.load("").then(function () { if (tanks.length) render(); });
  }

  function showPlayer(p) {
    $("#playerName").textContent = p.nickname + " · " + realm.toUpperCase();
    var href = "./" + encodeURIComponent(p.nickname) + (realm !== "eu" ? "?server=" + realm : "");
    document.querySelectorAll("#backLink, .backLink2").forEach(function (a) { a.href = href; });
    // Von Taktik und Karten aus führt „Stats“ damit ebenfalls zurück zu diesem Spieler
    try { sessionStorage.setItem("wotb-stats:zurueck", new URL(href, location.href).href); } catch (e) { /* ohne Speicher */ }
  }

  /** Aktuelle Panzerstatistik holen. Schlägt das fehl, bleibt der gespeicherte Stand stehen. */
  function refresh() {
    if (loading) return Promise.resolve();
    loading = true;
    return api.tankStats(player.account_id).then(function (list) {
      var missing = list.map(function (t) { return t.tank_id; }).filter(function (id) { return !vehicles[id]; });
      if (!missing.length) return list;
      return api.vehicles(missing).then(function (wg) {
        var rest = missing.filter(function (id) { return !wg[id]; });
        Object.assign(vehicles, wg);
        if (!rest.length || !window.BlitzKit) return;
        var timeout = new Promise(function (res) { setTimeout(function () { res({}); }, 8000); });
        return Promise.race([BlitzKit.lookup(rest), timeout]).then(function (bk) { Object.assign(vehicles, bk); });
      }).catch(function () { /* ohne Namen weiter: „Panzer #ID“ */ }).then(function () { return list; });
    }).then(function (list) {
      lastLoad = Date.now();
      setTanks(list);
      status("");
    }).catch(function (e) {
      status((tanks.length ? "Aktuelle Werte nicht erreichbar, du siehst den zuletzt gespeicherten Stand. " : "") + (e instanceof TypeError ? "Wargaming ist gerade nicht erreichbar. Lade die Seite später neu." : e.message || e), true);
    }).then(function () { loading = false; });
  }

  function setTanks(list) {
    tanks = Compare.sortTanks(list);
    if (pair[0] === null) {
      var q = new URLSearchParams(location.search);
      var saved = (readJson(PICK_KEY) || {})[realm + ":" + player.account_id] || [];
      pair = Compare.pickPair(tanks, q.get("a") || saved[0], q.get("b") || saved[1]);
    } else {
      pair = Compare.pickPair(tanks, pair[0], pair[1]);
    }
    render();
  }

  function choose(side, id) {
    var other = 1 - side;
    if (pair[other] === id) pair[other] = pair[side]; // schon auf der anderen Seite: Plätze tauschen
    pair[side] = id;
    var all = readJson(PICK_KEY) || {};
    all[realm + ":" + player.account_id] = pair;
    try {
      localStorage.setItem(PICK_KEY, JSON.stringify(all));
      // Adresse enthält den Vergleich: Neuladen und Weitergeben zeigen dieselben Panzer
      history.replaceState(null, "", location.pathname + "?" + new URLSearchParams({ spieler: player.nickname, server: realm, a: pair[0], b: pair[1] }));
    } catch (e) { /* ohne Speicher nur für diesen Besuch */ }
    render();
  }

  // ---------- Panzerauswahl mit Suche ----------

  function buildPicker(side) {
    var box = $("#pick" + side);
    var btn = el("button", "vs-pick-btn");
    btn.type = "button";
    btn.setAttribute("aria-expanded", "false");
    var panel = el("div", "vs-panel");
    panel.hidden = true;
    var input = el("input");
    input.type = "search";
    input.placeholder = "Panzer suchen …";
    input.autocomplete = "off";
    input.setAttribute("aria-label", "Panzer " + (side + 1) + " suchen");
    var list = el("div", "vs-list");
    panel.appendChild(input);
    panel.appendChild(list);
    box.appendChild(btn);
    box.appendChild(panel);

    function close(focus) {
      panel.hidden = true;
      btn.setAttribute("aria-expanded", "false");
      if (openPicker === close) openPicker = null;
      if (focus) btn.focus();
    }
    function fill() {
      var term = input.value.trim().toLowerCase();
      list.innerHTML = "";
      tanks.filter(function (t) { return info(t.tank_id).name.toLowerCase().indexOf(term) >= 0; }).forEach(function (t) {
        var b = el("button", "vs-option" + (pair[side] === t.tank_id ? " on" : ""));
        b.type = "button";
        b.appendChild(el("span", null, label(t.tank_id)));
        b.appendChild(el("span", "muted small", fmt(t.all.battles) + (t.all.battles === 1 ? " Gefecht" : " Gefechte")));
        b.addEventListener("click", function () { close(true); choose(side, t.tank_id); });
        list.appendChild(b);
      });
      if (!list.children.length) list.appendChild(el("p", "muted small", "Kein gespielter Panzer mit diesem Namen."));
    }
    btn.addEventListener("click", function () {
      if (!panel.hidden) { close(); return; }
      if (openPicker) openPicker();
      openPicker = close;
      panel.hidden = false;
      btn.setAttribute("aria-expanded", "true");
      input.value = "";
      fill();
      input.focus();
    });
    input.addEventListener("input", fill);
    box.addEventListener("keydown", function (e) {
      if (panel.hidden) return;
      if (e.key === "Escape") { close(true); return; }
      if (e.key === "Enter" && e.target === input) {
        var first = list.querySelector(".vs-option");
        if (first) first.click();
        e.preventDefault();
        return;
      }
      if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
      var opts = Array.prototype.slice.call(list.querySelectorAll(".vs-option"));
      var i = opts.indexOf(document.activeElement) + (e.key === "ArrowDown" ? 1 : -1);
      (i < 0 ? input : opts[Math.min(i, opts.length - 1)] || input).focus();
      e.preventDefault();
    });
    document.addEventListener("click", function (e) { if (!panel.hidden && !box.contains(e.target)) close(); });
  }

  // ---------- Darstellung ----------

  function renderPicker(side) {
    var btn = $("#pick" + side + " .vs-pick-btn"), v = info(pair[side]);
    btn.innerHTML = "";
    if (v.image) {
      var img = el("img", "tank-img");
      img.src = v.image; img.alt = "";
      btn.appendChild(img);
    }
    btn.appendChild(el("span", "tank-name", label(pair[side])));
    btn.appendChild(el("span", "battle-sub", TYPE_LABEL[v.type] || "Typ unbekannt"));
    btn.appendChild(el("span", "vs-change", "Panzer wechseln"));
  }

  function side(row, s) {
    var up = s.toUpperCase();
    var c = el("div", "vs-side " + s + (row.win === s ? " win" : ""));
    var val = el("div", "vs-val", row[s]);
    if (row.win === s) val.appendChild(el("span", "sr-only", " (besser)"));
    c.appendChild(val);
    var track = el("div", "vs-track"), fill = el("div", "vs-fill");
    fill.style.width = Math.max(0, Math.min(100, row["bar" + up] * 100)) + "%";
    track.appendChild(fill);
    c.appendChild(track);
    if (row["avg" + up] !== null) c.appendChild(el("div", "vs-avg", "Ø alle: " + row["avg" + up]));
    return c;
  }

  function render() {
    var ready = pair[0] !== null && pair[1] !== null;
    $("#compare").hidden = !ready;
    if (!ready) {
      status(tanks.length === 1 ? "Für einen Vergleich brauchst du Gefechte mit mindestens zwei Panzern." : "Noch keine Gefechte vorhanden.");
      return;
    }
    renderPicker(0);
    renderPicker(1);
    var a = Compare.tankValues(tankById(pair[0]), vehicles[pair[0]]);
    var b = Compare.tankValues(tankById(pair[1]), vehicles[pair[1]]);
    document.title = a.name + " gegen " + b.name + " – World of Tanks Blitz – Stats";

    var sum = $("#summary");
    sum.innerHTML = "";
    Compare.summary(a, b).forEach(function (x) { sum.appendChild(el("li", null, x)); });

    var box = $("#rows");
    box.innerHTML = "";
    var names = el("div", "vs-row vs-names"); // bleibt beim Scrollen oben stehen
    [a.name, "", b.name].forEach(function (x) { names.appendChild(el("div", null, x)); });
    box.appendChild(names);
    Compare.compare(a, b).forEach(function (g) {
      box.appendChild(el("h3", "vs-group", g.title));
      g.rows.forEach(function (r) {
        var row = el("div", "vs-row" + (r.neutral ? " neutral" : ""));
        row.appendChild(side(r, "a"));
        row.appendChild(el("div", "vs-label", r.label));
        row.appendChild(side(r, "b"));
        box.appendChild(row);
      });
    });

    var hasAvg = window.TankAvg && TankAvg.info();
    $("#note").textContent = "Grün ist der bessere Wert. Bei blauen Balken ist mehr nicht automatisch besser. Es zählen nur Standard-Gefechte, kein Ranked. " +
      (hasAvg ? "„Ø alle“ ist der Schnitt aller Spieler auf genau diesem Panzer (Quelle: BlitzStars)."
        : "Den Schnitt aller Spieler siehst du hier, sobald du auf der Stats-Seite unter „Deine Panzer im Vergleich mit allen Spielern“ die BlitzStars-Datei geladen hast.");
  }

  start();
})();
