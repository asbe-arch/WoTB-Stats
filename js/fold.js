/*
 * Aufklappbare Bereiche: Ein Klick auf die Überschrift klappt den Bereich zu oder auf.
 * Der Zustand wird pro Bereich im Browser gemerkt (bleibt auch beim Neuzeichnen alle 10 s erhalten).
 */
(function (root) {
  "use strict";

  var KEY = "wotb-stats:aufgeklappt";

  function load() {
    try { return JSON.parse(root.localStorage.getItem(KEY)) || {}; } catch (e) { return {}; }
  }
  function save(s) {
    try { root.localStorage.setItem(KEY, JSON.stringify(s)); } catch (e) { /* ohne Speicher: nur für diesen Besuch */ }
  }

  /**
   * box: der ganze Bereich, head: seine Überschrift (direktes Kind von box),
   * id: Name zum Merken, defOpen: Grundeinstellung, solange der Nutzer nichts geändert hat.
   */
  function make(box, head, id, defOpen) {
    if (!box || !head) return box;
    box.classList.add("fold");
    head.classList.add("fold-head");
    head.setAttribute("role", "button");
    head.tabIndex = 0;
    function set(open) {
      box.classList.toggle("folded", !open);
      head.setAttribute("aria-expanded", open ? "true" : "false");
      head.title = open ? "Zuklappen" : "Aufklappen";
    }
    var s = load();
    set(id in s ? !!s[id] : defOpen !== false);
    function toggle(e) {
      // Links und Knöpfe in der Überschrift funktionieren weiter normal
      if (e && e.target && e.target.closest && e.target.closest("a, button, input, select")) return;
      var open = box.classList.contains("folded");
      set(open);
      var st = load();
      st[id] = open;
      save(st);
    }
    head.addEventListener("click", toggle);
    head.addEventListener("keydown", function (e) {
      if (e.key === "Enter" || e.key === " ") { e.preventDefault(); toggle(e); }
    });
    return box;
  }

  root.Fold = { make: make, KEY: KEY };
})(this);
