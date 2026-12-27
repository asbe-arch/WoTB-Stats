const test = require("node:test");
const assert = require("node:assert");
const Folder = require("../js/replay-folder.js");

test("neuestes Replay: Datum im Namen entscheidet, andere Dateien zählen nicht", () => {
  assert.equal(Folder.newestName(["20261226_0310__A.wotbreplay", "20261226_2350__B.wotbreplay", "20251231_2359__C.wotbreplay", "zz.txt", "20270101_0000__D.tmp"]),
    "20261226_2350__B.wotbreplay");
  assert.equal(Folder.newestName(["mein.wotbreplay", "20261226_0310__A.wotbreplay"]), "20261226_0310__A.wotbreplay");
  assert.equal(Folder.newestName(["mein.wotbreplay"]), "mein.wotbreplay");
  assert.equal(Folder.newestName(["a.txt"]), null);
});
