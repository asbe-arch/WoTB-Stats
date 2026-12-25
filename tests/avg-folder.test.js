const test = require("node:test");
const assert = require("node:assert");
const AvgFolder = require("../js/avg-folder.js");

const f = (name, lastModified) => ({ name, lastModified });

test("neueste tankaverages-Datei gewinnt, auch mit Nummer im Namen", () => {
  const files = [f("tankaverages.json", 100), f("tankaverages (2).json", 300), f("tankaverages (1).json", 200)];
  assert.strictEqual(AvgFolder.newest(files).name, "tankaverages (2).json");
});

test("fremde und halb gespeicherte Dateien zählen nicht", () => {
  const files = [f("urlaub.json", 900), f("tankaverages.json.crdownload", 800), f("tankaverages.html", 100)];
  assert.strictEqual(AvgFolder.newest(files).name, "tankaverages.html");
  assert.strictEqual(AvgFolder.newest([f("urlaub.json", 900)]), null);
  assert.strictEqual(AvgFolder.newest([]), null);
});
