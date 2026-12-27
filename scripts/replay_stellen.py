#!/usr/bin/env python3
"""Baut js/replay-spots.js: die Stellen der Kartenseite in Weltkoordinaten, für die Tipps auf der Replay-Seite.

Nach Änderungen an karten.py oder karten_herrschaft.py neu aufrufen: python3 scripts/replay_stellen.py
Umrechnung: Unsere Kartenbilder zeigen das Spielfeld (border aus js/replay-maps.js) als 0..1000. Wo ein Bild davon
abweicht, verrät das der Vergleich der Herrschaft-Basen (PUNKTE) mit den Basen aus den Spieldaten.
"""
import itertools
import json
import os
import re
import subprocess

import karten as k
import karten_herrschaft as herr

HERE = os.path.dirname(os.path.abspath(__file__))
IDS = {"himmelsdorf": 9, "mine": 6, "wuestensand": 2, "rockfield": 1, "middleburg": 3, "copperfield": 4, "deadrail": 7,
       "fortdespair": 8, "fallscreek": 5, "castilla": 20, "alpenstadt": 38, "kanal": 21, "faust": 39, "normandie": 42,
       "molendijk": 14, "yukon": 13, "newbay": 40, "malinowka": 19}   # Oasenpalmen und Lagune: unser Bild zeigt einen anderen Kartenaufbau als die Spieldaten
MAPS = json.loads(subprocess.check_output(["node", "-e", "console.log(JSON.stringify(require('./replay-maps.js')))"],
                                          cwd=os.path.join(HERE, "..", "js")))


def line(pairs):
    """Gerade durch (Soll, Bild)-Paare; liegen die Punkte zu dicht beieinander, nur eine Verschiebung."""
    n = len(pairs)
    mx, my = sum(p[0] for p in pairs) / n, sum(p[1] for p in pairs) / n
    var = sum((p[0] - mx) ** 2 for p in pairs)
    a = sum((p[0] - mx) * (p[1] - my) for p in pairs) / var if var > 60000 else 1
    return a, my - a * mx


def transform(name):
    b = MAPS[str(IDS[name])]["border"]
    pts = MAPS[str(IDS[name])].get("points", [])
    ours = list(herr.PUNKTE.get(name, {}).values())
    ax, bx, ay, by, err = 1, 0, 1, 0, 0
    if pts and ours:
        should = [((p[0] - b[0]) / (b[2] - b[0]) * 1000, (b[3] - p[1]) / (b[3] - b[1]) * 1000) for p in pts]
        n = min(len(should), len(ours))
        best = min((list(zip(c, o)) for c in itertools.permutations(should, n) for o in itertools.combinations(ours, n)),
                   key=lambda z: sum((s[0] - o[0]) ** 2 + (s[1] - o[1]) ** 2 for s, o in z))
        (ax, bx), (ay, by) = line([(s[0], o[0]) for s, o in best]), line([(s[1], o[1]) for s, o in best])
        err = max(abs(ax * s[0] + bx - o[0]) + abs(ay * s[1] + by - o[1]) for s, o in best)

    def world(x, y):
        return [round(b[0] + (x - bx) / ax / 1000 * (b[2] - b[0])), round(b[3] - (y - by) / ay / 1000 * (b[3] - b[1]))]
    return world, (round(ax, 3), round(bx), round(ay, 3), round(by), round(err))


seen = {}


def collect(name, m, terrain, bases_top, bases_bottom, goals, spots, sides, all_ways):
    seen[name] = (m, bases_top, bases_bottom, spots, sides)


k._draw_sides, k.save = collect, lambda *a: None
for n in list(IDS):
    getattr(k, n)()

out = {}
for name, i in IDS.items():
    world, info = transform(name)
    out[i] = {}
    for key, mode in ((name, "begegnung"), (name + "-h", "herrschaft")):
        if key not in seen:
            continue
        m, top, bottom, spots, sides = seen[key]
        out[i][mode] = []
        for side in sides:
            own = bottom if side == sides[0] else top
            start = m.p(sum(q[0] for q in own) / len(own), sum(q[1] for q in own) / len(own))
            entry = []
            for sp in spots[side]:
                text = re.sub(r"<[^>]+>", "", sp[2])
                text = re.sub(r"^Basis [A-D]: ", "", text)
                head = text.split(":")[0].strip()
                entry.append([sp[0], *world(*m.p(*sp[1])), head if ":" in text and len(head) <= 70 else ""])
            out[i][mode].append({"start": world(*start), "spots": entry})
    print(name, info, {a: [len(s["spots"]) for s in b] for a, b in out[i].items()})

with open(os.path.join(HERE, "..", "js", "replay-spots.js"), "w", encoding="utf-8") as f:
    f.write("""/*
 * Gute Stellen je Karte (Kartenseite) in Weltkoordinaten, je Karten-ID, Modus und Startseite.
 * spots = [Nummer mit Typ (S schwer, M mittel, L leicht, J Jagdpanzer), x, z, Beschreibung].
 * Erzeugt von scripts/replay_stellen.py, nicht von Hand ändern.
 */
(function (root) {
  "use strict";
  var SPOTS = {
""")
    f.write(",\n".join(f"    {i}: " + json.dumps(v, ensure_ascii=False, separators=(",", ":")) for i, v in sorted(out.items())))
    f.write("""
  };
  if (typeof module !== "undefined" && module.exports) module.exports = SPOTS;
  else root.ReplaySpots = SPOTS;
})(this);
""")
