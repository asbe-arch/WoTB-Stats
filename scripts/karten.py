#!/usr/bin/env python3
"""Zeichnet vereinfachte, eigene Kartenskizzen für taktik.html (img/karten/).

Die Umrisse sind von Hand aus Minimap-Screenshots abgelesen und stark vereinfacht
(keine Spielgrafik). Koordinaten stehen in Bildpixeln des jeweiligen Screenshots
und werden über den Spielfeldrahmen (frame) auf 0..1000 umgerechnet.
Pro Karte entstehen zwei Bilder: Start unten und Start oben.

Aufruf:  python3 scripts/karten.py
"""
import os

OUT = os.path.join(os.path.dirname(__file__), "..", "img", "karten")
S = 1000
FONT = "font-family=\"system-ui,-apple-system,'Segoe UI',Roboto,sans-serif\""

COL = {
    "ground": "#1a2641", "grid": "#22314f", "frame": "#2c3b5c",
    "house": "#4a5a7e", "house_s": "#62749b", "hill": "#2b3a5a", "hill_s": "#43557e",
    "ridge": "#55678f", "water": "#173a5c", "water_s": "#24557f", "forest": "#1e3a33", "forest_s": "#2c5245",
    "road": "#2f3e60", "rail": "#6b7896", "text": "#e7ecf5", "muted": "#92a0b9",
    "own": "#5b9dff", "enemy": "#f06c5f",
}
# Farben je Panzertyp (gleich wie Legende in taktik.html)
CLS = {"S": "#5b9dff", "M": "#3cc483", "J": "#e3b94f", "L": "#c08bff"}


class Map:
    def __init__(self, frame):
        self.x0, self.x1, self.y0, self.y1 = frame

    def p(self, x, y):
        return ((x - self.x0) / (self.x1 - self.x0) * S, (y - self.y0) / (self.y1 - self.y0) * S)

    def pts(self, pts):
        return " ".join(f"{a:.0f},{b:.0f}" for a, b in (self.p(x, y) for x, y in pts))

    def rect(self, x0, y0, x1, y1, kind="house"):
        a, b = self.p(x0, y0)
        c, d = self.p(x1, y1)
        return (f'<rect x="{a:.0f}" y="{b:.0f}" width="{c-a:.0f}" height="{d-b:.0f}" rx="4" '
                f'fill="{COL[kind]}" stroke="{COL[kind + "_s"]}" stroke-width="3"/>')

    def poly(self, pts, kind):
        return f'<polygon points="{self.pts(pts)}" fill="{COL[kind]}" stroke="{COL[kind + "_s"]}" stroke-width="4" stroke-linejoin="round"/>'

    def line(self, pts, col, w, dash=None, op=1):
        d = f' stroke-dasharray="{dash}"' if dash else ""
        return (f'<polyline points="{self.pts(pts)}" fill="none" stroke="{col}" stroke-width="{w}"{d} '
                f'stroke-linecap="round" stroke-linejoin="round" opacity="{op}"/>')

    def ellipse(self, cx, cy, rx, ry, kind):
        a, b = self.p(cx, cy)
        sx = S / (self.x1 - self.x0)
        sy = S / (self.y1 - self.y0)
        return (f'<ellipse cx="{a:.0f}" cy="{b:.0f}" rx="{rx*sx:.0f}" ry="{ry*sy:.0f}" fill="{COL[kind]}" '
                f'stroke="{COL[kind + "_s"]}" stroke-width="4"/>')


def text(x, y, s, size=30, col=None, anchor="middle", weight=700):
    col = col or COL["muted"]
    return (f'<text x="{x:.0f}" y="{y:.0f}" font-size="{size}" fill="{col}" text-anchor="{anchor}" font-weight="{weight}" '
            f'paint-order="stroke" stroke="#0e1627" stroke-width="6">{s}</text>')


def marker(m, x, y, cls):
    a, b = m.p(x, y)
    return (f'<g transform="translate({a:.0f},{b:.0f})"><circle r="30" fill="{CLS[cls]}" stroke="#0e1627" stroke-width="5"/>'
            f'<text y="11" font-size="32" font-weight="800" text-anchor="middle" fill="#0e1627">{cls}</text></g>')


def route(m, pts, cls):
    return m.line(pts, CLS[cls], 9, dash="2 18", op=.9)


def base(m, x, y, own):
    a, b = m.p(x, y)
    col = COL["own"] if own else COL["enemy"]
    return (f'<g transform="translate({a:.0f},{b:.0f})"><rect x="-34" y="-34" width="68" height="68" rx="8" transform="rotate(45)" '
            f'fill="none" stroke="{col}" stroke-width="7"/></g>')


def cap(m, x, y):
    a, b = m.p(x, y)
    return (f'<g transform="translate({a:.0f},{b:.0f})"><circle r="42" fill="none" stroke="#e7ecf5" stroke-width="6" stroke-dasharray="10 8"/>'
            f'<path d="M-8,18 V-20 L16,-12 L-8,-4" fill="#e7ecf5" stroke="#e7ecf5" stroke-width="4" stroke-linejoin="round"/></g>')


def frame_svg(body):
    grid = "".join(f'<line x1="{i*100}" y1="0" x2="{i*100}" y2="{S}" stroke="{COL["grid"]}" stroke-width="2"/>'
                   f'<line x1="0" y1="{i*100}" x2="{S}" y2="{i*100}" stroke="{COL["grid"]}" stroke-width="2"/>' for i in range(1, 10))
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {S} {S}" width="{S}" height="{S}" {FONT}>'
            f'<defs><clipPath id="c"><rect width="{S}" height="{S}" rx="18"/></clipPath></defs>'
            f'<g clip-path="url(#c)"><rect width="{S}" height="{S}" fill="{COL["ground"]}"/>{grid}{body}</g>'
            f'<rect x="2" y="2" width="{S-4}" height="{S-4}" rx="18" fill="none" stroke="{COL["frame"]}" stroke-width="4"/></svg>')


def save(name, body):
    os.makedirs(OUT, exist_ok=True)
    with open(os.path.join(OUT, name + ".svg"), "w", encoding="utf-8") as f:
        f.write(frame_svg(body))


def build(name, m, terrain, bases_top, bases_bottom, cap_xy, plans):
    """plans = {"unten": [(cls, (x,y), [route...]), ...], "oben": [...]}"""
    for side in ("unten", "oben"):
        b = terrain
        for x, y in bases_top:
            b += base(m, x, y, own=(side == "oben"))
        for x, y in bases_bottom:
            b += base(m, x, y, own=(side == "unten"))
        if cap_xy:
            b += cap(m, *cap_xy)
        for cls, pos, rt in plans[side]:
            if rt:
                b += route(m, rt + [pos], cls)
        for cls, pos, rt in plans[side]:
            b += marker(m, *pos, cls)
        save(f"{name}-{side}", b)


# ---------------------------------------------------------------- Himmelsdorf (Screenshot 950 px)
def himmelsdorf():
    m = Map((65, 765, 70, 888))
    t = ""
    # Ring-Straße um die Stadt
    t += m.line([(240, 170), (330, 150), (620, 150), (720, 200), (740, 330), (730, 600), (720, 760), (620, 860), (330, 860), (240, 800), (235, 500), (240, 170)], COL["road"], 22)
    t += m.line([(330, 330), (640, 330), (640, 640), (330, 640), (330, 330)], COL["road"], 16, op=.7)
    # Bahnhof links: Gleise + Bahnsteig
    for x in (112, 128, 145, 222, 236):
        t += m.line([(x, 60), (x, 900)], COL["rail"], 3, op=.6)
    t += m.rect(160, 215, 212, 690, "house")
    t += text(*m.p(186, 455), "Bahnhof", 30, COL["text"]).replace('text-anchor="middle"', 'text-anchor="middle" transform="rotate(-90 %.0f %.0f)"' % m.p(186, 455))
    for y in (120, 300, 520, 760, 840):
        t += m.rect(122, y, 150, y + 50, "house")
    # Häuserblöcke
    blocks = [(290, 60, 410, 128), (460, 60, 650, 128), (640, 128, 760, 210),
              (330, 185, 410, 285), (430, 190, 500, 300), (530, 200, 595, 330), (615, 205, 680, 315), (695, 230, 740, 310),
              (250, 295, 300, 340), (228, 355, 272, 405), (235, 420, 278, 470), (238, 482, 285, 540), (228, 570, 268, 620),
              (310, 335, 425, 390), (440, 340, 490, 378), (300, 410, 338, 465), (296, 480, 336, 540), (300, 568, 365, 622),
              (650, 350, 702, 480), (590, 382, 638, 430), (600, 455, 632, 540), (660, 520, 702, 660), (580, 560, 640, 620),
              (390, 588, 480, 616), (520, 588, 600, 612),
              (310, 668, 400, 772), (420, 660, 500, 772), (530, 648, 620, 742), (605, 700, 692, 800),
              (240, 800, 400, 900), (630, 790, 722, 880), (700, 620, 765, 700), (440, 820, 520, 900)]
    for bl in blocks:
        t += m.rect(*bl)
    t += m.ellipse(510, 490, 22, 22, "hill")
    t += text(*m.p(430, 450), "Platz", 30)
    plans = {
        "unten": [
            ("S", (722, 610), [(490, 770), (580, 790), (712, 712)]),
            ("S", (705, 520), None),
            ("M", (288, 560), [(260, 745), (250, 660)]),
            ("J", (180, 720), None),
            ("J", (470, 640), None),
            ("L", (380, 600), [(395, 780), (400, 680)]),
        ],
        "oben": [
            ("S", (722, 330), [(500, 175), (610, 165), (720, 230)]),
            ("S", (705, 420), None),
            ("M", (290, 390), [(250, 185), (255, 280)]),
            ("J", (180, 230), None),
            ("J", (470, 320), None),
            ("L", (560, 345), [(500, 175), (515, 300)]),
        ],
    }
    build("himmelsdorf", m, t, [(249, 182), (406, 172), (502, 172)], [(249, 745), (393, 786), (490, 765)], (510, 490), plans)


# ---------------------------------------------------------------- Mine (Screenshot 996 px)
def mine():
    m = Map((120, 890, 80, 900))
    t = ""
    # Wasser und Inseln im Westen
    t += m.poly([(0, 0), (120, 0), (150, 260), (240, 290), (330, 330), (300, 420), (270, 560), (330, 620), (300, 700), (330, 800), (340, 1000), (0, 1000)], "water")
    t += m.poly([(40, 300), (215, 300), (220, 470), (200, 640), (90, 640), (40, 470)], "hill")
    t += m.poly([(110, 690), (260, 680), (280, 800), (250, 1000), (110, 1000)], "hill")
    # Wald / Steilhänge im Osten
    t += m.poly([(560, 0), (1000, 0), (1000, 420), (880, 400), (840, 260), (700, 120), (600, 90)], "forest")
    t += m.poly([(1000, 470), (840, 470), (760, 560), (740, 680), (780, 800), (800, 1000), (1000, 1000)], "forest")
    t += m.poly([(400, 900), (720, 880), (760, 1000), (380, 1000)], "forest")
    # Felsrücken am Ufer und im Nordwesten
    t += m.poly([(300, 330), (380, 320), (420, 420), (400, 560), (380, 650), (320, 640), (330, 560), (320, 420)], "hill")
    t += m.poly([(150, 40), (300, 30), (460, 70), (440, 160), (330, 170), (210, 130)], "hill")
    t += m.poly([(350, 760), (440, 760), (460, 880), (360, 900)], "hill")
    # Hügel in der Mitte mit Felsring
    t += m.ellipse(545, 470, 125, 135, "hill")
    t += m.ellipse(545, 470, 80, 85, "hill")
    t += m.ellipse(540, 475, 30, 30, "hill")
    t += text(*m.p(545, 470), "Hügel", 34, COL["text"])
    # Straßen
    t += m.line([(160, 170), (330, 200), (480, 220), (620, 300), (780, 385), (900, 380)], COL["road"], 18)
    t += m.line([(550, 0), (490, 230), (420, 420), (425, 640), (520, 800), (560, 900)], COL["road"], 18)
    t += m.line([(780, 385), (700, 520), (620, 630), (460, 650)], COL["road"], 16)
    t += m.line([(620, 610), (700, 760), (770, 880)], COL["road"], 14)
    # Dorf (Häuser entlang der Straßen)
    houses = [(470, 105), (520, 145), (480, 160), (510, 195), (560, 215), (455, 240), (500, 250), (590, 280), (640, 295),
              (660, 325), (630, 370), (690, 345), (690, 380), (720, 355), (725, 400), (770, 330), (830, 400), (755, 450),
              (690, 475), (680, 555), (700, 600), (650, 635)]
    for x, y in houses:
        t += m.rect(x - 13, y - 11, x + 13, y + 11)
    t += text(*m.p(700, 300), "Dorf", 32, COL["text"])
    plans = {
        "unten": [
            ("S", (700, 520), [(680, 735), (690, 620)]),
            ("S", (650, 590), None),
            ("M", (560, 590), [(570, 820), (520, 700)]),
            ("M", (470, 560), None),
            ("J", (470, 720), None),
            ("J", (640, 700), None),
            ("L", (520, 520), [(560, 820), (480, 640)]),
        ],
        "oben": [
            ("S", (660, 330), [(580, 180), (610, 270)]),
            ("S", (720, 390), None),
            ("M", (520, 380), [(570, 180), (500, 290)]),
            ("M", (600, 400), None),
            ("J", (400, 250), None),
            ("J", (360, 330), None),
            ("L", (560, 430), [(320, 220), (470, 330)]),
        ],
    }
    build("mine", m, t, [(305, 220), (580, 170)], [(568, 838), (678, 730)], (785, 390), plans)


# ---------------------------------------------------------------- Wüstensand / Desert Sands (Screenshot 980 px)
def wuestensand():
    m = Map((70, 918, 72, 900))
    t = ""
    # Dünen im Westen (Kämme als Linien mit Schatten)
    ridges = [[(170, 190), (230, 170), (300, 175), (380, 200), (450, 170)],
              [(240, 270), (330, 250), (420, 285), (520, 250)],
              [(200, 345), (300, 330), (420, 335), (500, 300)],
              [(300, 425), (400, 410), (490, 445)],
              [(130, 520), (200, 500), (270, 520), (330, 545)],
              [(260, 560), (320, 610), (300, 690), (260, 745)],
              [(380, 625), (460, 640), (525, 620)],
              [(360, 700), (420, 690), (490, 720)],
              [(380, 775), (460, 760), (525, 800)],
              [(150, 650), (200, 700), (190, 780)]]
    for r in ridges:
        t += m.line([(x + 6, y + 14) for x, y in r], "#141d33", 30, op=.9)
        t += m.line(r, COL["ridge"], 12)
    t += text(*m.p(300, 470), "Dünen", 34, COL["text"])
    # Bahnlinie mit Zug in der Mitte
    t += m.line([(565, 0), (565, 1000)], COL["rail"], 4)
    t += m.rect(558, 165, 572, 800, "house")
    t += m.rect(540, 265, 560, 290)
    t += m.rect(540, 620, 560, 640)
    t += text(*m.p(600, 110), "Zug", 28, COL["text"])
    # Stadt im Osten
    houses = [(640, 110, 660, 135), (600, 150, 625, 175), (645, 180, 665, 220), (710, 190, 725, 245), (790, 145, 830, 190),
              (755, 240, 805, 260), (840, 265, 865, 290), (690, 285, 750, 300), (795, 300, 810, 360), (640, 330, 660, 380),
              (650, 350, 700, 365), (730, 355, 805, 365), (860, 355, 895, 380), (900, 290, 940, 305), (760, 425, 785, 450),
              (830, 430, 860, 445), (880, 410, 935, 470), (860, 500, 895, 520), (900, 565, 940, 575), (645, 515, 695, 530),
              (725, 520, 790, 530), (775, 530, 790, 600), (640, 580, 660, 650), (695, 580, 745, 610), (825, 570, 855, 600),
              (600, 660, 630, 680), (685, 655, 710, 670), (730, 670, 785, 690), (780, 640, 800, 690), (825, 640, 840, 665),
              (645, 680, 660, 720), (600, 735, 620, 755), (655, 765, 670, 800), (810, 785, 830, 805), (610, 835, 635, 870),
              (845, 865, 870, 885)]
    for h in houses:
        t += m.rect(*h)
    # Halbrunde Mauer am Platz
    for y in range(392, 496, 16):
        dx = int(((y - 444) / 52) ** 2 * 26)
        t += m.rect(795 + dx, y, 812 + dx, y + 14)
    t += text(*m.p(760, 230), "Stadt", 32, COL["text"])
    plans = {
        "unten": [
            ("S", (720, 560), [(717, 786), (700, 660)]),
            ("S", (840, 540), None),
            ("M", (330, 560), [(282, 755), (300, 650)]),
            ("M", (420, 640), None),
            ("J", (520, 720), None),
            ("J", (200, 720), None),
            ("L", (420, 430), [(282, 755), (360, 560)]),
        ],
        "oben": [
            ("S", (720, 340), [(717, 165), (690, 250)]),
            ("S", (850, 320), None),
            ("M", (330, 330), [(245, 165), (300, 250)]),
            ("M", (430, 290), None),
            ("J", (520, 210), None),
            ("J", (190, 230), None),
            ("L", (420, 430), [(245, 165), (380, 300)]),
        ],
    }
    build("wuestensand", m, t, [(245, 165), (717, 165)], [(282, 755), (717, 786)], (706, 460), plans)


if __name__ == "__main__":
    himmelsdorf()
    mine()
    wuestensand()
    print("ok:", sorted(os.listdir(OUT)))
