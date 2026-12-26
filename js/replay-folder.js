/*
 * Fester Replay-Ordner (nur Chrome/Edge am PC, File System Access API).
 * Der Nutzer wählt den Ordner einmal aus, der Browser merkt ihn sich (IndexedDB). Solange die Seite
 * offen ist, sieht sie alle paar Sekunden nach und meldet das neueste Replay, sobald es fertig ist.
 * Chrome gibt Ordner unter AppData nicht frei, auch nicht über eine Verknüpfung dorthin.
 */
(function (root) {
  "use strict";

  var DB = "wotb-stats", STORE = "ordner", KEY = "replays";
  var NAME = /\.wotbreplay$/i, DATED = /^\d{8}_\d{4}/;
  var EVERY = 5000;
  var SETTLE = 2000;       // so lange darf sich die Datei nicht mehr geändert haben (Spiel schreibt noch)
  var dir = null, granted = false, busy = false, seen = "", timer = null, onFile = null, onState = null;

  function supported() {
    return typeof root.showDirectoryPicker === "function" && !!root.indexedDB && !/Android/i.test(navigator.userAgent);
  }

  function store(mode, action) {
    return new Promise(function (ok, bad) {
      var open = indexedDB.open(DB, 1);
      open.onupgradeneeded = function () { open.result.createObjectStore(STORE); };
      open.onerror = function () { bad(open.error); };
      open.onsuccess = function () {
        var db = open.result, tx = db.transaction(STORE, mode), req = action(tx.objectStore(STORE));
        tx.oncomplete = function () { db.close(); ok(req.result); };
        tx.onerror = tx.onabort = function () { db.close(); bad(tx.error); };
      };
    });
  }

  /** Name des neuesten Replays. Das Spiel beginnt Dateinamen mit Datum und Uhrzeit; andere Namen zählen nur, wenn es keine solchen gibt. */
  function newestName(names) {
    var all = names.filter(function (n) { return NAME.test(n); });
    var dated = all.filter(function (n) { return DATED.test(n); });
    return (dated.length ? dated : all).sort().pop() || null;
  }

  function find() {
    var it = dir.values(), handles = {};
    function step() {
      return it.next().then(function (x) {
        if (!x.done) {
          if (x.value.kind === "file") handles[x.value.name] = x.value;
          return step();
        }
        var n = newestName(Object.keys(handles));
        return n ? handles[n].getFile() : null;
      });
    }
    return step();
  }

  /** state: none (kein Ordner), ask (Erlaubnis fehlt), empty, ready, gone (Ordner nicht lesbar). */
  function state(s) { if (onState) onState(s, dir ? dir.name : ""); }

  /** Nachsehen, ob ein neues, fertig geschriebenes Replay da ist. */
  function check() {
    if (!dir || !granted || busy) return Promise.resolve();
    busy = true;
    return dir.queryPermission({ mode: "read" }).then(function (p) {
      granted = p === "granted";
      if (!granted) { state("ask"); return; }
      return find().then(function (f) {
        state(f ? "ready" : "empty");
        if (!f || Math.abs(Date.now() - f.lastModified) < SETTLE) return;
        var key = [f.name, f.size, f.lastModified].join("|");
        if (key === seen) return;
        seen = key;
        onFile(f);
      });
    }).catch(function () { state("gone"); }).then(function () { busy = false; });
  }

  function start() {
    clearInterval(timer);
    timer = setInterval(check, EVERY);
    return check();
  }

  /** Gemerkten Ordner holen und beobachten. Fragt den Nutzer nichts. */
  function init(fileCb, stateCb) {
    onFile = fileCb;
    onState = stateCb;
    if (!supported()) return Promise.resolve();
    document.addEventListener("visibilitychange", function () { if (!document.hidden) check(); });
    return store("readonly", function (s) { return s.get(KEY); }).then(function (h) {
      if (!h) { state("none"); return; }
      dir = h;
      return h.queryPermission({ mode: "read" }).then(function (p) {
        granted = p === "granted";
        if (!granted) { state("ask"); return; }
        return start();
      });
    }).catch(function () { state("none"); });
  }

  /** Ordner auswählen und merken (nur nach einem Klick möglich). */
  function choose() {
    return root.showDirectoryPicker({ id: "replays", mode: "read", startIn: "documents" }).then(function (h) {
      dir = h; granted = true; seen = "";
      return store("readwrite", function (s) { return s.put(h, KEY); }).catch(function () { /* gilt dann nur für diesen Besuch */ }).then(start);
    }, function (e) { if (!e || e.name !== "AbortError") throw e; });
  }

  /** Nach einem Klick: Erlaubnis für den gemerkten Ordner erneuern. */
  function allow() {
    return dir.requestPermission({ mode: "read" }).then(function (p) {
      granted = p === "granted";
      return granted ? start() : undefined;
    });
  }

  var api = { supported: supported, init: init, choose: choose, allow: allow, check: check, newestName: newestName };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.ReplayFolder = api;
})(typeof window !== "undefined" ? window : globalThis);
