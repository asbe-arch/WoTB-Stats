#!/usr/bin/env python3
"""Baut data/gelaende/<ordner>.bin.gz: Höhenraster je Karte für die Tipps auf der Replay-Seite.

Quelle: Spieldaten 12.0, aufbereitet von blitzinfo.app (Gelände-Höhen, feste Objekte mit Kollision, Wasser).
Raster: 300 x 300 Felder zu 2 m, Mitte der Karte = 0/0, erste Zeile = Süden (z = -300), erste Spalte = Westen.
Inhalt (gzip, vier Ebenen zu je 90000 Bytes):
  1 und 2  Bodenhöhe in Dezimetern, Bit 15 = tiefes Wasser; zeilenweise als Differenz zum linken Nachbarn,
           erst alle unteren, dann alle oberen Bytes
  3        Oberkante fester Häuser, Felsen und Brücken über dem Boden, in Viertelmetern (0 = nichts)
  4        Unterkante über dem Boden in Viertelmetern (darunter kann man durchschießen und ab 3 m durchfahren);
           255 = Brücke, auf der man fährt
Zerstörbares (Zäune, Zelte) und Bäume sind nicht enthalten.

Aufruf: python3 scripts/gelaende.py [zwischenspeicher]   (braucht numpy, lädt rund 200 MB)
"""
import gzip
import json
import os
import re
import sys
import urllib.request
from concurrent.futures import ProcessPoolExecutor

import numpy as np

BASE = "https://cdn.jsdelivr.net/gh/BilkoWB/blitzinfo_assets@13f9a04db216d1c89ad90a683c20d12596db0c92/assets/wg/maps-web/"
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "data", "gelaende")
CACHE = sys.argv[1] if len(sys.argv) > 1 else "/tmp/gelaende"
N, CELL, HALF = 300, 2.0, 300.0
SOLID, WATER = 6, 9        # Kollisionsart der Objekte: 6 = fest (Haus, Felsen, Brücke), 9 = Wasser
BRIDGE = re.compile(r"bridge|estacade|viaduct|most_|pier|dock|platform", re.I)
DEEP = 1.6                 # ab dieser Wassertiefe (m) ertrinkt ein Panzer


def load(path):
    f = os.path.join(CACHE, path.replace("/", "_"))
    if not os.path.exists(f):
        os.makedirs(CACHE, exist_ok=True)
        with urllib.request.urlopen(BASE + path) as r:
            data = r.read()
        with open(f + ".tmp", "wb") as o:
            o.write(data)
        os.replace(f + ".tmp", f)
    data = open(f, "rb").read()
    return gzip.decompress(data) if data[:2] == b"\x1f\x8b" else data


def blob(h, ext):
    return load(f"blob/{h[:2]}/{h}.{ext}.gz")


def triangles(geom, g):
    v = np.frombuffer(geom, np.uint8, g["vc"] * g["stride"], g["vo"]).reshape(g["vc"], g["stride"])
    pos = v[:, :12].copy().view("<f4").reshape(-1, 3)
    idx = np.frombuffer(geom, "<u4" if g["i32"] else "<u2", g["ic"], g["io"])
    return pos[idx[: len(idx) // 3 * 3]].reshape(-1, 3, 3)


def splat(top, tri, step=0.5):
    """Trägt die höchsten Punkte der Dreiecke (Weltkoordinaten) in das Raster ein."""
    size = np.maximum(np.linalg.norm(tri[:, 1] - tri[:, 0], axis=1), np.linalg.norm(tri[:, 2] - tri[:, 0], axis=1))
    size = np.maximum(size, np.linalg.norm(tri[:, 2] - tri[:, 1], axis=1))
    n = np.clip(np.ceil(size / step).astype(int), 1, 400)
    level = 2 ** np.ceil(np.log2(n)).astype(int)
    for k in np.unique(level):
        part = tri[level == k]
        i, j = np.meshgrid(np.arange(k + 1), np.arange(k + 1), indexing="ij")
        keep = i + j <= k
        a, b = i[keep] / k, j[keep] / k
        w = np.stack([1 - a - b, a, b], 1)
        for s in range(0, len(part), max(1, 400000 // len(w))):
            p = np.einsum("wk,tkc->twc", w, part[s:s + max(1, 400000 // len(w))]).reshape(-1, 3)
            c = np.floor((p[:, 0] + HALF) / CELL).astype(int)
            r = np.floor((p[:, 1] + HALF) / CELL).astype(int)
            ok = (c >= 0) & (c < N) & (r >= 0) & (r < N)
            np.maximum.at(top, (r[ok], c[ok]), p[ok, 2])


def build(item):
    name, f = item
    scene = json.loads(blob(f["scene"], "json"))
    geom = blob(f["geom"], "bin")
    land = scene["landscape"]
    x0, y0, z0, x1, y1, z1 = land["bbox"]
    assert (x0, y0, x1, y1) == (-HALF, -HALF, HALF, HALF) and land["m"][:9] == [1, 0, 0, 0, 1, 0, 0, 0, 1], name
    s = land["size"]
    hm = np.frombuffer(blob(f["hm"], "bin"), "<u2").reshape(s, s) / 65535 * (z1 - z0) + z0
    # Boden: bilinear in der Mitte jedes Felds, gemittelt über 3 x 3 Punkte
    ground = np.zeros((N, N))
    for dy in (-.6, 0, .6):
        for dx in (-.6, 0, .6):
            gx = ((np.arange(N) + .5) * CELL + dx) / (2 * HALF) * (s - 1)
            gy = ((np.arange(N) + .5) * CELL + dy) / (2 * HALF) * (s - 1)
            i, j = gy.astype(int), gx.astype(int)
            u, v = (gy - i)[:, None], (gx - j)[None, :]
            i1, j1 = np.minimum(i + 1, s - 1), np.minimum(j + 1, s - 1)
            ground += (hm[np.ix_(i, j)] * (1 - u) * (1 - v) + hm[np.ix_(i1, j)] * u * (1 - v)
                       + hm[np.ix_(i, j1)] * (1 - u) * v + hm[np.ix_(i1, j1)] * u * v) / 9
    none = np.full((N, N), -1e9)
    top, under, water, bridge = none.copy(), none.copy(), none.copy(), none.copy()
    cache = {}
    for o in scene["objects"]:
        if o.get("col") not in (SOLID, WATER) or not o["b"]:
            continue
        lod = min(b[2] for b in o["b"])                       # feinste Darstellung
        m = np.array(o["m"], float)
        for b in o["b"]:
            if b[2] != lod or scene["groups"][b[0]]["prim"] != 1:
                continue
            if b[0] not in cache:
                cache[b[0]] = triangles(geom, scene["groups"][b[0]])
            tri = cache[b[0]] @ m[:9].reshape(3, 3) + m[9:12]
            if o["col"] == WATER:
                splat(water, tri, 1.5)
                continue
            splat(top, tri)
            if BRIDGE.search(o["n"]):
                splat(bridge, tri)
            tri = tri * [1, 1, -1]                            # Unterkante = höchster Punkt des gespiegelten Körpers
            splat(under, tri)
    deep = water - ground > DEEP
    solid = top > ground + .7
    over = np.where(solid, np.clip(np.round((top - ground) * 4), 1, 255), 0).astype(np.uint8)
    low = np.where(solid, np.clip(np.round((-under - ground) * 4), 0, 254), 0).astype(np.uint8)
    low[solid & (bridge > top - .8)] = 255
    dm = np.clip(np.round((ground - z0) * 10), 0, 0x7fff).astype("<u2") | (deep.astype("<u2") << 15)
    delta = np.diff(dm.astype(np.int32), axis=1, prepend=0).astype("<i2").tobytes()
    raw = delta[0::2] + delta[1::2] + over.tobytes() + low.tobytes()
    with open(os.path.join(OUT, name + ".bin.gz"), "wb") as o:
        o.write(gzip.compress(raw, 9, mtime=0))
    return name, int(solid.sum()), int((low == 255).sum()), int(deep.sum()), sorted({o["n"] for o in scene["objects"] if o.get("col") == SOLID and BRIDGE.search(o["n"])})


if __name__ == "__main__":
    index = json.loads(load("12.0/index.json"))
    os.makedirs(OUT, exist_ok=True)
    folders = sorted({m["folder"] for m in index["maps"]})
    with ProcessPoolExecutor(4) as ex:
        for r in ex.map(build, [(n, index["folders"][n]) for n in folders]):
            print(*r)
