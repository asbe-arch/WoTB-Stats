const test = require("node:test");
const assert = require("node:assert");
const G = require("../js/glossary.js");
const C = require("../js/classes.js");

test("Fachbegriffe werden den richtigen Abschnitten zugeordnet", () => {
  assert.deepStrictEqual(G.find("Stell dich hinter eine Kuppe, sodass nur dein Turm rausschaut (hull-down)."), ["hull-down"]);
  assert.deepStrictEqual(G.find("Hinter Hauskanten seitlich anwinkeln (sidescraping): nur die Front"), ["sidescraping"]);
  assert.deepStrictEqual(G.find("Steh schräg zum Gegner, etwa 30 bis 45 Grad."), ["anwinkeln"]);
  assert.deepStrictEqual(G.find("Warte, bis der Zielkreis klein ist, und ziel auf Schwachstellen."), ["zielen", "schwachstellen"]);
  assert.deepStrictEqual(G.find("Schau alle 10 Sekunden auf die Minikarte."), ["minikarte"]);
});

test("Begriff wird pro Text nur einmal verlinkt und nur als ganzes Wort", () => {
  assert.deepStrictEqual(G.find("Busch hier, Busch da"), ["tarnung"]);
  assert.deepStrictEqual(G.find("Datenbasis"), []);
});

test("Jeder Abschnitt existiert auf der Taktik-Seite", () => {
  const html = require("fs").readFileSync(__dirname + "/../taktik.html", "utf8");
  G.TERMS.forEach(t => assert.ok(html.includes('id="' + t[0] + '"'), t[0]));
});

test("Die Klassen-Tipps enthalten verlinkbare Begriffe", () => {
  let n = 0;
  Object.values(C.PLAYBOOK).forEach(b => Object.values(b).forEach(list => list.forEach(s => { if (G.find(s).length) n++; })));
  assert.ok(n > 30, "nur " + n);
});
