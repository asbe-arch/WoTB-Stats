#!/usr/bin/env python3
"""Erzeugt die Erklär-Grafiken für taktik.html als SVG-Dateien in img/taktik/.

Alles ist selbst gezeichnet (eigene Schemata, keine Spielgrafiken).
Aufruf:  python3 scripts/taktik-bilder.py
"""
import math
import os

OUT = os.path.join(os.path.dirname(__file__), "..", "img", "taktik")
W, H = 320, 220

C = {
    "bg": "#111b30", "ground": "#152036", "line": "#26344f",
    "text": "#e7ecf5", "muted": "#92a0b9",
    "own": "#5b9dff", "own_d": "#2f5fae", "enemy": "#f06c5f", "enemy_d": "#a8443b",
    "ally": "#7fb4ff",
    "good": "#3cc483", "bad": "#f06c5f", "mid": "#e3b94f",
    "cover": "#3a4968", "cover_s": "#52648a", "bush": "#2c6a4b", "bush_s": "#3e8a63",
    "hill": "#2a3653", "hill_s": "#3d4d72", "steel": "#7c8aa6",
}

FONT = "font-family=\"system-ui,-apple-system,'Segoe UI',Roboto,sans-serif\""


def svg(body, w=W, h=H):
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w} {h}" width="{w}" height="{h}" {FONT}>'
            f'<defs>'
            f'<marker id="ah-e" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" fill="{C["enemy"]}"/></marker>'
            f'<marker id="ah-o" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" fill="{C["own"]}"/></marker>'
            f'<marker id="ah-m" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" fill="{C["muted"]}"/></marker>'
            f'<marker id="ah-g" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" fill="{C["good"]}"/></marker>'
            f'</defs>'
            f'<rect width="{w}" height="{h}" rx="10" fill="{C["bg"]}"/>{body}</svg>')


def text(x, y, s, size=14, color=None, anchor="middle", weight=600):
    color = color or C["text"]
    return (f'<text x="{x:.1f}" y="{y:.1f}" font-size="{size}" fill="{color}" text-anchor="{anchor}" '
            f'font-weight="{weight}" paint-order="stroke" stroke="{C["bg"]}" stroke-width="3">{s}</text>')


def tank(x, y, ang=0, col="own", tur=None, s=1.0, ghost=False, label=None):
    """Panzer von oben. ang = Fahrtrichtung in Grad (0 = rechts, 90 = unten)."""
    fill = C[col]
    dark = C[col + "_d"] if col + "_d" in C else C["own_d"]
    tur = ang if tur is None else tur
    op = ' opacity="0.35"' if ghost else ""
    L, B = 44 * s, 28 * s
    g = (f'<g transform="translate({x:.1f},{y:.1f}) rotate({ang:.1f})"{op}>'
         f'<rect x="{-L/2:.1f}" y="{-B/2:.1f}" width="{L:.1f}" height="{B:.1f}" rx="{4*s:.1f}" fill="{dark}"/>'
         f'<rect x="{-L/2+2*s:.1f}" y="{-B/2+5*s:.1f}" width="{L-4*s:.1f}" height="{B-10*s:.1f}" rx="{3*s:.1f}" fill="{fill}"/>'
         f'<rect x="{L/2-6*s:.1f}" y="{-B/2+5*s:.1f}" width="{4*s:.1f}" height="{B-10*s:.1f}" fill="{dark}" opacity=".5"/>'
         f'<g transform="rotate({tur-ang:.1f})">'
         f'<rect x="0" y="{-2*s:.1f}" width="{30*s:.1f}" height="{4*s:.1f}" rx="{1.5*s:.1f}" fill="{dark}"/>'
         f'<circle r="{9*s:.1f}" fill="{fill}" stroke="{dark}" stroke-width="{2*s:.1f}"/></g></g>')
    if label:
        g += text(x, y + 30 * s, label, 12, C["muted"])
    return g


def shot(x1, y1, x2, y2, col="enemy", dash=True, mk=None):
    mk = mk or {"enemy": "ah-e", "own": "ah-o", "muted": "ah-m", "good": "ah-g"}[col]
    d = ' stroke-dasharray="6 5"' if dash else ""
    return (f'<line x1="{x1:.1f}" y1="{y1:.1f}" x2="{x2:.1f}" y2="{y2:.1f}" stroke="{C[col]}" stroke-width="2.2"{d} '
            f'marker-end="url(#{mk})"/>')


def path(d, col, w=2.2, dash=False, mk=None, fill="none"):
    da = ' stroke-dasharray="6 5"' if dash else ""
    m = f' marker-end="url(#{mk})"' if mk else ""
    return f'<path d="{d}" fill="{fill}" stroke="{C[col]}" stroke-width="{w}"{da}{m} stroke-linecap="round"/>'


def block(x, y, w, h, rx=3):
    return f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="{rx}" fill="{C["cover"]}" stroke="{C["cover_s"]}" stroke-width="1.5"/>'


def rock(cx, cy, r):
    pts = []
    for i in range(9):
        a = i / 9 * 2 * math.pi
        rr = r * (0.8 + 0.2 * math.sin(i * 2.3))
        pts.append(f"{cx + rr*math.cos(a):.1f},{cy + rr*math.sin(a)*0.8:.1f}")
    return f'<polygon points="{" ".join(pts)}" fill="{C["cover"]}" stroke="{C["cover_s"]}" stroke-width="1.5"/>'


def bush(cx, cy, r):
    out = ""
    for dx, dy, k in [(-.5, .1, .7), (.45, .15, .75), (0, -.35, .8), (0, .3, .7), (-.2, 0, .9), (.25, -.05, .8)]:
        out += f'<circle cx="{cx+dx*r:.1f}" cy="{cy+dy*r:.1f}" r="{r*k*.6:.1f}" fill="{C["bush"]}" stroke="{C["bush_s"]}" stroke-width="1"/>'
    return out


def badge(x, y, ok):
    col = C["good"] if ok else C["bad"]
    sym = ('<path d="M-5,0 L-1.5,4 L5,-4" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>'
           if ok else '<path d="M-4,-4 L4,4 M4,-4 L-4,4" stroke="#fff" stroke-width="2.4" stroke-linecap="round"/>')
    return f'<g transform="translate({x},{y})"><circle r="11" fill="{col}"/>{sym}</g>'


def save(name, body, w=W, h=H):
    with open(os.path.join(OUT, name + ".svg"), "w", encoding="utf-8") as f:
        f.write(svg(body, w, h))


def rad(a):
    return math.radians(a)


# ---------------------------------------------------------------- Panzerung
def panzerung():
    for i, (a, lab, sub) in enumerate([(0, "100 mm", "gerade getroffen"), (45, "≈ 140 mm", "45° schräg"), (72, "Abpraller", "sehr flach")]):
        cx, cy, t, ln = 205, 110, 22, 150
        b = f'<rect x="{cx-t/2}" y="{cy-ln/2}" width="{t}" height="{ln}" fill="{C["steel"]}" stroke="#a9b5cc" stroke-width="1.5" transform="rotate({a} {cx} {cy})"/>'
        entry = cx - (t / 2) / math.cos(rad(a))
        if a < 70:
            exit_ = cx + (t / 2) / math.cos(rad(a))
            b += shot(25, cy, entry - 2, cy, "enemy", dash=False)
            b += f'<line x1="{entry:.1f}" y1="{cy}" x2="{exit_:.1f}" y2="{cy}" stroke="{C["mid"]}" stroke-width="5" stroke-linecap="round"/>'
            b += text(entry - 10, cy - 14, lab, 16, C["mid"], "end")
        else:
            b += f'<line x1="25" y1="{cy}" x2="{entry:.1f}" y2="{cy}" stroke="{C["enemy"]}" stroke-width="2.2"/>'
            dx, dy = math.cos(rad(-2 * (90 - a))), math.sin(rad(-2 * (90 - a)))
            b += shot(entry, cy, entry + dx * 95, cy + dy * 95, "enemy", dash=False)
            b += text(120, cy + 34, lab, 16, C["good"])
        b += text(W / 2, H - 14, sub, 13, C["muted"], weight=500)
        save(f"panzerung-{i+1}", b)


# ---------------------------------------------------------------- Anwinkeln
def anwinkeln():
    cases = [(180, "100 mm", C["mid"], "Gerade: volle Front frei"),
             (145, "≈ 125 mm", C["good"], "30–45°: Front wirkt dicker"),
             (110, "Seite frei!", C["bad"], "Zu viel: Seite wird Ziel")]
    for i, (ang, lab, col, _) in enumerate(cases):
        ex, ey, ox, oy = 50, 110, 225, 110
        b = tank(ex, ey, 0, "enemy")
        b += tank(ox, oy, ang, "own", tur=180, s=1.25)
        b += shot(ex + 30, ey, ox - 34, oy, "enemy")
        if ang != 180:
            r = 46
            b += path(f"M{ox-r},{oy} A{r},{r} 0 0 1 {ox + r*math.cos(rad(ang)):.1f},{oy + r*math.sin(rad(ang)):.1f}", "muted", 1.5)
            b += text(ox - r - 4, oy - 26, f"{180-ang}°", 16, C["muted"], "end", 600)
        b += text(ox, 190, lab, 16, col)
        b += badge(298, 22, i == 1)
        save(f"anwinkeln-{i+1}", b)


# ---------------------------------------------------------------- Sidescraping
def sidescraping():
    # Nachgebaut nach dem bekannten Schema aus WG-Guides: Nase an die Deckung, Heck schaut
    # seitlich heraus, der Gegner hinter der Deckung trifft die Seite nur streifend.
    # Sichtbarkeit mit Strahlen gegen das Haus (30..210 x 62..128) nachgerechnet.
    def scene():
        b = block(20, 50, 210, 70)
        b += text(110, 90, "Haus", 13, C["muted"], weight=500)
        b += tank(222, 18, 90, "enemy", tur=85)
        return b
    # 1: richtig
    b = scene()
    b += tank(233, 149, -106, "own", tur=-100, s=1.2)
    b += shot(226, 36, 246, 160, "enemy")
    b += shot(226, 36, 249, 172, "enemy")
    b += text(284, 120, "prallt", 13, C["good"], "middle", 600)
    b += text(284, 136, "ab", 13, C["good"], "middle", 600)
    b += text(40, 150, "Nase an der Wand,", 12, C["muted"], "start", 500)
    b += text(40, 166, "Front verdeckt", 12, C["good"], "start", 600)
    b += text(40, 196, "Zum Schießen kurz zurück", 12, C["muted"], "start", 500)
    b += badge(298, 22, True)
    save("sidescraping-1", b)
    # 2: falsch – Nase schaut an der Hausecke vorbei
    b = scene()
    b += tank(246, 150, -80, "own", tur=-95, s=1.2)
    b += shot(226, 36, 248, 122, "enemy")
    b += text(110, 160, "Nase schaut vorbei:", 13, C["bad"], weight=500)
    b += text(110, 180, "Front frei", 15, C["bad"])
    b += badge(298, 22, False)
    save("sidescraping-2", b)


# ---------------------------------------------------------------- Hull-down (Seitenansicht)
def side_tank(x, y, col="own", gun_deg=0, s=1.0):
    """Panzer von der Seite, x = Mitte, y = Boden. Kanone zeigt nach links."""
    f, d = C[col], C[col + "_d"]
    hull = f'<path d="M{x-40*s},{y-8*s} L{x-48*s},{y-22*s} L{x+38*s},{y-22*s} L{x+42*s},{y-8*s} Z" fill="{f}" stroke="{d}" stroke-width="2"/>'
    track = f'<rect x="{x-44*s}" y="{y-10*s}" width="{86*s}" height="{10*s}" rx="{5*s}" fill="{d}"/>'
    wheels = "".join(f'<circle cx="{x+dx*s}" cy="{y-5*s}" r="{3.5*s}" fill="{f}" opacity=".6"/>' for dx in (-34, -20, -6, 8, 22, 34))
    tur = (f'<g transform="rotate({-gun_deg} {x-6*s} {y-30*s})">'
           f'<rect x="{x-46*s}" y="{y-32*s}" width="{40*s}" height="{4*s}" fill="{d}"/></g>'
           f'<path d="M{x-20*s},{y-22*s} L{x-16*s},{y-36*s} L{x+16*s},{y-36*s} L{x+20*s},{y-22*s} Z" fill="{f}" stroke="{d}" stroke-width="2"/>')
    return track + wheels + hull + tur


def hulldown():
    hill = f'<path d="M0,220 L0,178 Q70,176 115,146 Q138,130 160,130 Q186,130 206,150 L320,176 L320,220 Z" fill="{C["hill"]}" stroke="{C["hill_s"]}" stroke-width="2"/>'
    # 1 richtig: hinter der Kuppe, nur der Turm schaut über die Kante
    b = hill + side_tank(244, 164, "own", gun_deg=-3)
    b += f'<line x1="14" y1="126" x2="300" y2="134" stroke="{C["muted"]}" stroke-width="1.2" stroke-dasharray="2 4"/>'
    b += shot(14, 112, 194, 124, "enemy")
    b += text(70, 92, "trifft nur Turm", 13, C["good"], weight=500)
    b += text(230, 204, "Wanne verdeckt", 13, C["muted"], weight=500)
    b += badge(298, 22, True)
    save("hulldown-1", b)
    # 2 falsch
    b = hill + side_tank(118, 146, "own", gun_deg=8)
    b += shot(14, 120, 66, 132, "enemy")
    b += text(80, 194, "Wanne frei", 15, C["bad"])
    b += badge(298, 22, False)
    save("hulldown-2", b)


# ---------------------------------------------------------------- Schießen und zurück
def peek():
    b = rock(150, 80, 46)
    b += tank(40, 70, 0, "enemy")
    b += tank(240, 74, 180, "own", ghost=True)
    b += text(240, 46, "laden", 12, C["muted"], weight=500)
    b += path("M246,96 Q252,128 232,140", "muted", 1.6, mk="ah-m")
    b += tank(208, 146, 195, "own", tur=170)
    b += shot(178, 140, 74, 76, "own", dash=False)
    b += text(250, 162, "schießen", 12, C["own"], "start", 500)
    # Zeitleiste
    y = 188
    segs = [(14, 210, C["line"], "laden in Deckung"), (210, 250, C["own"], "raus"), (250, 306, C["line"], "laden")]
    for x1, x2, col, lab in segs:
        b += f'<rect x="{x1}" y="{y}" width="{x2-x1-2}" height="14" rx="4" fill="{col}"/>'
        b += text((x1 + x2) / 2, y + 11, lab, 11, C["text"], weight=600)
    b += text(14, 178, "Takt:", 12, C["muted"], "start", 500)
    save("peek-1", b)


# ---------------------------------------------------------------- Schaden tauschen
def tauschen():
    b = text(14, 30, "Du: 400 Schaden, 8 s laden", 13, C["own"], "start")
    b += text(14, 112, "Gegner: 250 Schaden, 6 s laden", 13, C["enemy"], "start")
    def bar(y, col, every, dmg):
        out = f'<line x1="14" y1="{y}" x2="306" y2="{y}" stroke="{C["line"]}" stroke-width="2"/>'
        t, tot = 0, 0
        while t <= 24:
            x = 14 + t / 24 * 292
            out += f'<circle cx="{x:.1f}" cy="{y}" r="7" fill="{col}"/>'
            tot += dmg
            t += every
        return out, tot - dmg
    o, tot_o = bar(56, C["own"], 8, 400)
    e, tot_e = bar(138, C["enemy"], 6, 250)
    b += o + e
    for t in (0, 12, 24):
        b += text(14 + t / 24 * 292, 160, f"{t} s", 11, C["muted"], weight=500)
    b += text(160, 196, "In 24 s: du 1600, Gegner 1250", 14, C["good"])
    save("tauschen-1", b)


# ---------------------------------------------------------------- Zielen
def zielen():
    import random
    for i, (r, lab, col) in enumerate([(58, "Fahren: Kreis groß", C["bad"]), (18, "Stehen: Kreis klein", C["good"])]):
        cx, cy = 160, 100
        b = f'<rect x="{cx-50}" y="{cy-22}" width="100" height="44" rx="6" fill="{C["enemy_d"]}"/>'
        b += f'<circle cx="{cx}" cy="{cy}" r="{r}" fill="none" stroke="{col}" stroke-width="2.2"/>'
        b += f'<path d="M{cx-8},{cy} H{cx+8} M{cx},{cy-8} V{cy+8}" stroke="{C["text"]}" stroke-width="1.6"/>'
        rnd = random.Random(4 + i)
        for _ in range(9):
            a, d = rnd.uniform(0, 2 * math.pi), r * math.sqrt(rnd.uniform(0, 1))
            px, py = cx + d * math.cos(a), cy + d * math.sin(a)
            hit = abs(px - cx) < 50 and abs(py - cy) < 22
            b += f'<circle cx="{px:.1f}" cy="{py:.1f}" r="3" fill="{C["mid"] if hit else C["muted"]}"/>'
        b += text(cx, 196, lab, 15, col)
        save(f"zielen-{i+1}", b)


# ---------------------------------------------------------------- Schwachstellen (Frontansicht, generisch)
def schwachstellen():
    w, h = 320, 240
    cx = 160
    b = f'<path d="M60,200 L72,140 L248,140 L260,200 Z" fill="{C["steel"]}" stroke="#a9b5cc" stroke-width="2"/>'  # Oberwanne/Ketten
    b += f'<rect x="40" y="150" width="34" height="62" rx="6" fill="#5d6a84"/><rect x="246" y="150" width="34" height="62" rx="6" fill="#5d6a84"/>'
    b += f'<path d="M80,200 L240,200 L232,222 L88,222 Z" fill="{C["bad"]}" opacity=".85"/>'  # untere Platte
    b += f'<path d="M100,140 L110,96 L210,96 L220,140 Z" fill="#8f9cb6" stroke="#a9b5cc" stroke-width="2"/>'  # Turm
    b += f'<rect x="150" y="112" width="20" height="22" rx="3" fill="#6d7a95"/>'  # Blende
    b += f'<rect x="156" y="118" width="8" height="8" rx="1" fill="#2a3653"/>'
    b += f'<rect x="178" y="82" width="26" height="14" rx="4" fill="{C["bad"]}" opacity=".85"/>'  # Kuppel
    b += f'<rect x="112" y="104" width="22" height="30" rx="3" fill="{C["mid"]}" opacity=".8"/>'  # Turmwange
    b += f'<rect x="186" y="104" width="22" height="30" rx="3" fill="{C["mid"]}" opacity=".8"/>'
    b += text(222, 76, "Kuppel", 13, C["bad"], "start")
    b += text(100, 82, "Turmwange", 13, C["mid"], "end")
    b += f'<line x1="104" y1="86" x2="120" y2="104" stroke="{C["mid"]}" stroke-width="1.5"/>'
    b += text(cx, 238, "untere Wannenplatte", 13, C["bad"])
    b += text(cx, 172, "obere Platte: dick", 12, "#1b2540", weight=700)
    b = b.replace('paint-order="stroke" stroke="#111b30" stroke-width="3">obere', '>obere')
    save("schwachstellen-1", b, w, h + 10)


# ---------------------------------------------------------------- Kreisen
def kreisen():
    cx, cy, r = 160, 110, 66
    b = tank(cx, cy, 0, "enemy", tur=-150, s=1.15)
    b += path(f"M{cx+r},{cy} A{r},{r} 0 1 1 {cx + r*math.cos(rad(-60)):.1f},{cy + r*math.sin(rad(-60)):.1f}", "own", 2, dash=True, mk="ah-o")
    b += tank(cx + r * math.cos(rad(-75)), cy + r * math.sin(rad(-75)), 15, "own", tur=105, s=.9)
    b += path(f"M{cx + 34*math.cos(rad(-150)):.1f},{cy + 34*math.sin(rad(-150)):.1f} A34,34 0 0 1 {cx + 34*math.cos(rad(-110)):.1f},{cy + 34*math.sin(rad(-110)):.1f}", "enemy", 1.8, mk="ah-e")
    b += text(cx - 80, 36, "Turm dreht zu langsam", 12, C["enemy"], weight=500)
    b += text(cx, 206, "Du fährst schneller, als er drehen kann", 13, C["own"])
    save("kreisen-1", b)


# ---------------------------------------------------------------- Aufklären
def aufklaeren():
    w, h = 320, 240
    b = f'<circle cx="160" cy="130" r="92" fill="{C["own"]}" opacity=".08" stroke="{C["own"]}" stroke-opacity=".45" stroke-dasharray="4 4"/>'
    b += bush(160, 130, 22)
    b += tank(160, 132, -90, "own", s=.9)
    b += tank(110, 52, 90, "enemy", s=.85) + tank(205, 60, 90, "enemy", s=.85)
    b += tank(270, 22, 120, "enemy", s=.75, ghost=True)
    b += text(270, 50, "nicht gesehen", 11, C["muted"], weight=500)
    b += tank(40, 220, -60, "own", s=.85) + tank(282, 218, -120, "own", s=.85)
    b += shot(52, 202, 106, 64, "own") + shot(272, 200, 208, 74, "own")
    b += text(160, 176, "Sichtweite", 12, C["own"], weight=500)
    b += text(160, 236, "Du siehst, das Team schießt", 13, C["text"])
    save("aufklaeren-1", b, w, h + 8)


# ---------------------------------------------------------------- Tarnung
def tarnung():
    for i, (dx, ok, lab) in enumerate([(0, False, "mitten im Busch"), (-46, True, "ein Stück dahinter")]):
        b = tank(40, 110, 0, "enemy")
        b += bush(200, 110, 34)
        b += tank(200 + 50 + dx if ok else 200, 110, 180, "own")
        b += shot(70, 110, 158, 110, "enemy" if not ok else "muted")
        if ok:
            b += text(200, 170, "Busch bleibt zwischen euch", 12, C["good"], weight=500)
        else:
            b += text(200, 170, "nach dem Schuss sichtbar", 12, C["bad"], weight=500)
        b += text(160, 200, lab, 15, C["good"] if ok else C["bad"])
        b += badge(298, 22, ok)
        save(f"tarnung-{i+1}", b)


# ---------------------------------------------------------------- Sichtlinie brechen
def sichtlinie():
    b = tank(36, 50, 20, "enemy", tur=25) + tank(40, 176, -20, "enemy", tur=-15)
    b += rock(222, 140, 30)
    b += tank(120, 112, 0, "own")
    b += path("M140,124 Q200,186 272,152", "good", 2.2, dash=True, mk="ah-g")
    b += path("M146,104 L270,62", "bad", 2, dash=True)
    b += text(284, 64, "✗", 18, C["bad"])
    b += text(232, 44, "weiter ins Freie", 12, C["bad"], weight=500)
    b += text(250, 204, "hinter den Felsen", 13, C["good"])
    b += f'<g transform="translate(120,76)"><circle r="10" fill="{C["mid"]}"/><text y="5" font-size="14" text-anchor="middle" font-weight="800" fill="#1b2540">!</text></g>'
    b += text(120, 58, "entdeckt", 12, C["mid"], weight=500)
    save("sichtlinie-1", b)


# ---------------------------------------------------------------- Flankieren
def flankieren():
    b = rock(160, 70, 30)
    b += tank(160, 30, 90, "enemy", tur=90)
    b += tank(160, 130, -90, "own", s=1.0, label=None)
    b += text(205, 136, "hält ihn fest", 12, C["muted"], "start", 500)
    b += shot(160, 48, 160, 110, "enemy")
    b += path("M40,200 Q40,60 120,30", "own", 2, dash=True, mk="ah-o")
    b += tank(40, 200, -90, "own", s=.9)
    b += shot(132, 30, 142, 30, "own", dash=False)
    b += text(60, 118, "von der Seite", 13, C["own"], "start")
    save("flankieren-1", b)


# ---------------------------------------------------------------- Fokusfeuer
def fokus():
    for i, ok in enumerate([False, True]):
        es = [(80, 40), (160, 40), (240, 40)]
        b = "".join(tank(x, y, 90, "enemy", s=.85) for x, y in es)
        own = [(70, 170), (160, 180), (250, 170)]
        b += "".join(tank(x, y, -90, "own", s=.85) for x, y in own)
        for j, (x, y) in enumerate(own):
            tx, ty = (es[j] if not ok else es[1])
            b += shot(x, y - 18, tx, ty + 18, "own")
        if ok:
            b += f'<path d="M144,24 L176,56 M176,24 L144,56" stroke="{C["mid"]}" stroke-width="4" stroke-linecap="round"/>'
            b += text(160, 120, "einer weg, schießt nicht mehr", 13, C["good"])
        else:
            b += text(160, 120, "drei halb kaputt, alle schießen", 13, C["bad"])
        b += badge(298, 200, ok)
        save(f"fokus-{i+1}", b)


# ---------------------------------------------------------------- Front / zweite Reihe
def reihen(highlight):
    w, h = 320, 230
    b = block(10, 14, 90, 70) + block(10, 140, 90, 76) + block(220, 14, 90, 70) + block(220, 140, 90, 76)
    b += text(55, 54, "Stadt", 12, C["muted"], weight=500)
    b += tank(160, 38, 90, "enemy", s=.85) + tank(190, 22, 100, "enemy", s=.75)
    hf = highlight == "front"
    b += tank(160, 112, -90, "own", s=1.05 if hf else .9, ghost=not hf)
    b += tank(130, 128, -80, "own", s=1.05 if hf else .9, ghost=not hf)
    b += tank(160, 206, -90, "own", s=1.05 if not hf else .9, ghost=hf)
    if hf:
        b += text(186, 118, "Front", 13, C["own"], "start")
        b += shot(160, 56, 160, 94, "enemy") + shot(160, 94, 160, 58, "own", dash=False)
    else:
        b += text(206, 190, "2. Reihe", 13, C["own"], "start")
        b += shot(160, 186, 162, 54, "own")
    save("front-1" if hf else "zweite-reihe-1", b, w, h)


# ---------------------------------------------------------------- Seitenwahl
def seitenwahl():
    w, h = 320, 240
    b = f'<rect x="12" y="12" width="296" height="216" rx="6" fill="{C["ground"]}" stroke="{C["line"]}"/>'
    b += block(28, 70, 40, 34) + block(76, 70, 30, 34) + block(28, 136, 40, 34) + block(76, 136, 30, 34)
    b += text(67, 124, "Stadt", 12, C["muted"], weight=500)
    b += f'<ellipse cx="250" cy="120" rx="46" ry="34" fill="{C["hill"]}" stroke="{C["hill_s"]}" stroke-width="2"/>'
    b += text(250, 124, "Hügel", 12, C["muted"], weight=500)
    b += bush(160, 56, 12) + bush(170, 180, 12)
    b += text(160, 124, "offen", 12, C["muted"], weight=500)
    lab = lambda x, y, s, col: (f'<g transform="translate({x},{y})"><circle r="11" fill="{col}"/>'
                                f'<text y="4.5" font-size="12" font-weight="800" text-anchor="middle" fill="#0e1627">{s}</text></g>')
    b += lab(90, 196, "S", C["own"]) + lab(110, 210, "S", C["own"])
    b += lab(236, 168, "M", C["own"]) + lab(262, 176, "M", C["own"])
    b += lab(160, 210, "J", C["own"]) + lab(176, 160, "L", C["own"])
    b += text(160, 30, "Gegner-Start", 11, C["enemy"], weight=500)
    save("seitenwahl-1", b, w, h)


# ---------------------------------------------------------------- Minikarte
def minikarte():
    w, h = 320, 240
    b = f'<rect x="60" y="12" width="200" height="200" rx="4" fill="{C["ground"]}" stroke="{C["line"]}"/>'
    for k in range(1, 4):
        b += f'<line x1="{60+k*50}" y1="12" x2="{60+k*50}" y2="212" stroke="{C["line"]}"/><line x1="60" y1="{12+k*50}" x2="260" y2="{12+k*50}" stroke="{C["line"]}"/>'
    dot = lambda x, y, col: f'<circle cx="{x}" cy="{y}" r="6" fill="{col}" stroke="#0e1627" stroke-width="1.5"/>'
    for x, y in [(86, 70), (98, 82), (80, 92), (110, 64)]:
        b += dot(x, y, C["enemy"])
    for x, y in [(234, 80)]:
        b += dot(x, y, C["enemy"])
    for x, y in [(90, 150), (220, 150), (232, 162), (210, 140), (240, 140), (150, 180)]:
        b += dot(x, y, C["own"])
    b += f'<circle cx="94" cy="78" r="30" fill="none" stroke="{C["mid"]}" stroke-width="2" stroke-dasharray="4 3"/>'
    b += text(30, 46, "4 Gegner!", 12, C["mid"], "start")
    b += text(160, 232, "Links kippt: nur 1 von uns gegen 4", 13, C["bad"])
    b += path("M222,150 Q170,140 112,152", "own", 2, dash=True, mk="ah-o")
    save("minikarte-1", b, w, h)


# ---------------------------------------------------------------- HP als Ressource
def hp():
    phases = [("Anfang", 0.95, C["good"]), ("Mitte", 0.7, C["good"]), ("Ende", 0.55, C["mid"])]
    phases_bad = [("Anfang", 0.4, C["mid"]), ("Mitte", 0.15, C["bad"]), ("Ende", 0.0, C["bad"])]
    b = text(14, 26, "Vorsichtig", 13, C["good"], "start")
    b += text(14, 122, "Früh alles riskiert", 13, C["bad"], "start")
    for row, (ph, y) in enumerate([(phases, 40), (phases_bad, 136)]):
        for i, (n, v, col) in enumerate(ph):
            x = 14 + i * 100
            b += f'<rect x="{x}" y="{y}" width="92" height="16" rx="4" fill="{C["line"]}"/>'
            if v > 0:
                b += f'<rect x="{x}" y="{y}" width="{92*v:.1f}" height="16" rx="4" fill="{col}"/>'
            b += text(x + 46, y + 36, n if v > 0 else "zerstört", 12, C["muted"] if v > 0 else C["bad"], weight=500)
    save("hp-1", b)


# ---------------------------------------------------------------- Basis
def basis():
    b = f'<circle cx="200" cy="110" r="58" fill="{C["own"]}" opacity=".1" stroke="{C["own"]}" stroke-dasharray="5 4"/>'
    b += text(200, 40, "eure Basis", 12, C["own"], weight=500)
    b += tank(200, 110, 180, "enemy", s=1.0)
    b += f'<rect x="170" y="140" width="60" height="8" rx="3" fill="{C["line"]}"/><rect x="170" y="140" width="22" height="8" rx="3" fill="{C["enemy"]}"/>'
    b += text(200, 168, "Fortschritt auf 0", 12, C["good"], weight=500)
    b += tank(50, 110, 0, "own")
    b += shot(80, 110, 176, 110, "own", dash=False)
    b += text(60, 82, "Treffer!", 13, C["own"], "start")
    save("basis-1", b)


if __name__ == "__main__":
    os.makedirs(OUT, exist_ok=True)
    for fn in (panzerung, anwinkeln, sidescraping, hulldown, peek, tauschen, zielen, schwachstellen, kreisen,
               aufklaeren, tarnung, sichtlinie, flankieren, fokus, seitenwahl, minikarte, hp, basis):
        fn()
    reihen("front")
    reihen("zweite")
    print("ok:", len(os.listdir(OUT)), "Dateien")
