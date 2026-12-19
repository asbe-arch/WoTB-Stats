const test = require("node:test");
const assert = require("node:assert");
const Session = require("../js/session.js");
const H = 3600;
test("keine Pause: keine neue Session", () => {
  assert.strictEqual(Session.findBreak(1000, [1000 + H, 1000 + 2 * H]), null);
});
test("Pause ab 3 Std.: neue Session nach letztem Gefecht davor", () => {
  assert.strictEqual(Session.findBreak(1000, [900, 1000 + 600, 1000 + 600 + 3 * H]), 1600);
});
test("ohne Startpunkt nichts erkennen", () => {
  assert.strictEqual(Session.findBreak(0, [5 * H]), null);
});
