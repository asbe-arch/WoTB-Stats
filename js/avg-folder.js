/*
 * Fester Ordner für die BlitzStars-Datei (nur Chrome/Edge am PC, File System Access API).
 * Der Nutzer wählt den Ordner einmal aus, der Browser merkt ihn sich (IndexedDB). Danach liest die App
 * dort immer die neueste tankaverages-Datei ein. Speichern muss der Nutzer selbst (Strg+S), weil
 * BlitzStars automatische Abrufe sperrt. Ohne Unterstützung bleibt die einfache Dateiauswahl.
 */
(function (root) {
  "use strict";

  var DB = "wotb-stats", STORE = "ordner", KEY = "blitzstars";
  var NAME = /^tankaverages.*\.(json|html?|txt)$/i;
  var WATCH_EVERY = 3000, WATCH_FOR = 10 * 60 * 1000;
  var dir = null;          // FileSystemDirectoryHandle
  var granted = false;     // Darf ohne Nachfrage gelesen werden?
  var failed = "";         // zuletzt automatisch gelesene, aber unbrauchbare Datei (nicht dauernd neu versuchen)
  var busy = false;
  var watchTimer = null, watchEnd = 0;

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

  function info() { return dir ? { name: dir.name, granted: granted } : null; }

  function setGranted(p) { granted = p === "granted"; return granted; }

  /** Gemerkten Ordner holen. Fragt den Nutzer nichts. */
  function init() {
    if (!supported()) return Promise.resolve(null);
    return store("readonly", function (s) { return s.get(KEY); }).then(function (h) {
      if (!h) return null;
      return h.queryPermission({ mode: "read" }).then(function (p) { dir = h; setGranted(p); return info(); });
    }).catch(function () { return null; });
  }

  /** Ordner auswählen und merken (nur nach einem Klick möglich). Null, wenn der Nutzer abbricht. */
  function choose() {
    return root.showDirectoryPicker({ id: "blitzstars", mode: "read", startIn: "documents" }).then(function (h) {
      dir = h; granted = true; failed = "";
      return store("readwrite", function (s) { return s.put(h, KEY); }).then(info, function () {
        throw new Error("Der Browser konnte sich den Ordner nicht merken.");
      });
    }, function (e) {
      if (e && e.name === "AbortError") return null;
      throw new Error("Der Ordner konnte nicht geöffnet werden.");
    });
  }

  /** Neueste passende Datei aus einer Liste von File-Objekten, sonst null. */
  function newest(files) {
    return files.reduce(function (best, f) {
      return NAME.test(f.name) && (!best || f.lastModified > best.lastModified) ? f : best;
    }, null);
  }

  function find() {
    var it = dir.values(), jobs = [];
    function step() {
      return it.next().then(function (x) {
        if (x.done) return Promise.all(jobs).then(newest);
        if (x.value.kind === "file" && NAME.test(x.value.name)) jobs.push(x.value.getFile());
        return step();
      });
    }
    return step().catch(function (e) {
      if (e && e.name === "NotFoundError") throw new Error("Der Ordner „" + dir.name + "“ ist nicht mehr da. Bitte lege ihn neu fest.");
      throw new Error("Der Ordner „" + dir.name + "“ konnte nicht gelesen werden.");
    });
  }

  function importFile(f) {
    return f.text().then(function (text) { return root.TankAvg.importText(text, f.lastModified); });
  }

  /** Neueste Datei einlesen, nach einem Klick: fragt bei Bedarf nach der Erlaubnis und meldet jeden Fehler. */
  function read() {
    return dir.requestPermission({ mode: "read" }).then(function (p) {
      if (!setGranted(p)) throw new Error("Ohne deine Erlaubnis kann die App den Ordner nicht lesen. Klicke noch einmal und erlaube den Zugriff für jeden Besuch.");
      return find();
    }).then(function (f) {
      if (!f) throw new Error("Im Ordner „" + dir.name + "“ liegt keine Datei, deren Name mit „tankaverages“ beginnt.");
      return importFile(f);
    });
  }

  /** Ist die Datei neuer als der Stand in der App? */
  function isNew(f) {
    var cur = root.TankAvg.info();
    return !(cur && cur.fetched && f.lastModified <= Date.parse(cur.fetched));
  }

  /** Still nachsehen, ob eine neuere Datei im Ordner liegt. Liefert info() des Imports oder null. */
  function check() {
    if (!dir || !granted || busy) return Promise.resolve(null);
    busy = true;
    var stamp = "";
    return dir.queryPermission({ mode: "read" }).then(function (p) {
      return setGranted(p) ? find() : null;
    }).then(function (f) {
      if (!f || !isNew(f)) return null;
      stamp = f.name + "|" + f.size + "|" + f.lastModified;
      return stamp === failed ? null : importFile(f);
    }).then(function (r) { busy = false; return r; }, function (e) {
      busy = false;
      if (stamp) failed = stamp;
      throw e;
    });
  }

  function stop() { clearInterval(watchTimer); watchTimer = null; }

  /** Nach dem Öffnen der BlitzStars-Seite einige Minuten auf die gespeicherte Datei warten. */
  function watch(onImport, onError) {
    stop();
    watchEnd = Date.now() + WATCH_FOR;
    watchTimer = setInterval(function () {
      if (Date.now() > watchEnd) { stop(); return; }
      check().then(function (r) { if (r) { stop(); onImport(r); } }, onError);
    }, WATCH_EVERY);
  }

  var api = { supported: supported, init: init, info: info, choose: choose, read: read, check: check, watch: watch, newest: newest };
  root.AvgFolder = api;
  if (typeof module !== "undefined") module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
