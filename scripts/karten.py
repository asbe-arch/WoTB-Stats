#!/usr/bin/env python3
"""Zeichnet vereinfachte, eigene Kartenskizzen für taktik.html (img/karten/).

Die Umrisse sind von Hand aus Minimap-Screenshots abgelesen und stark vereinfacht
(keine Spielgrafik). Koordinaten stehen in Bildpixeln des jeweiligen Screenshots
und werden über den Spielfeldrahmen (frame) auf 0..1000 umgerechnet.
Pro Karte entstehen zwei Bilder: Start unten und Start oben.

Aufruf:  python3 scripts/karten.py
"""
import os
import re

import karten_herrschaft as herr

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
GREEN, RED = "#5fd35a", "#f0503f"  # eigene / Gegner wie im Spiel
CLS = {"S": "#5b9dff", "M": "#3cc483", "J": "#e3b94f", "L": "#c08bff"}


class Map:
    def __init__(self, frame):
        self.x0, self.x1, self.y0, self.y1 = frame

    def p(self, x, y):
        return ((x - self.x0) / (self.x1 - self.x0) * S, (y - self.y0) / (self.y1 - self.y0) * S)

    def inv(self, x, y):
        """0..1000 im Spielfeld zurück in Bildpixel."""
        return (self.x0 + x / S * (self.x1 - self.x0), self.y0 + y / S * (self.y1 - self.y0))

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
    col = GREEN if own else RED
    return (f'<g transform="translate({a:.0f},{b:.0f})"><rect x="-39" y="-39" width="78" height="78" rx="8" transform="rotate(45)" '
            f'fill="#0e1627" stroke="{col}" stroke-width="7"/></g>')


def cap(m, x, y):
    a, b = m.p(x, y)
    return (f'<g transform="translate({a:.0f},{b:.0f})"><circle r="42" fill="#0e1627" fill-opacity=".85" stroke="#e7ecf5" stroke-width="6" stroke-dasharray="10 8"/>'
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


def build(name, m, terrain, bases_top, bases_bottom, cap_xy, plans, sides=("unten", "oben")):
    """plans = {"unten": [(cls, (x,y), [route...]), ...], "oben": [...]}
    sides = (Seite der bases_bottom, Seite der bases_top), z. B. ("rechts", "links")."""
    for side in sides:
        b = terrain
        for x, y in bases_top:
            b += base(m, x, y, own=(side == sides[1]))
        for x, y in bases_bottom:
            b += base(m, x, y, own=(side == sides[0]))
        if cap_xy:
            b += cap(m, *cap_xy)
        for cls, pos, rt in plans[side]:
            if rt:
                b += route(m, rt + [pos], cls)
        for cls, pos, rt in plans[side]:
            b += marker(m, *pos, cls)
        save(f"{name}-{side}", b)


# (code, (x, y), text) je Karte und Seite
def mir(lst, f):
    return [(c, f(*p), t) for c, p, t in lst]

HD_U = [
 ("S1", (722, 610), "Ostseite der Stadt: an den Häuserecken anwinkeln oder sidescrapen und die Straße halten."),
 ("S2", (705, 500), "Zweite Straße im Osten: zusammen mit den anderen Schweren vorrücken."),
 ("S3", (720, 345), "Vorstoß: in den ersten 30 Sekunden in die gegnerische Hälfte, wenn ihr viele Schwere seid."),
 ("M1", (288, 560), "Westseite am Bahnhof: hinter den umgekippten Waggons Deckung."),
 ("M2", (250, 400), "Weiter nördlich an den Gleisen: Gegner abfangen, die über den Bahnhof kommen."),
 ("M3", (330, 610), "Häuser und Grube an der Mitte: für Panzer mit guter Rohrsenkung."),
 ("J1", (180, 720), "Südende des Bahnhofs: lange Schusslinie nach Norden."),
 ("J2", (410, 715), "Hinter den eigenen Panzern zwischen den Häusern: kurz herausfahren, schießen, zum Nachladen zurück."),
 ("J3", (560, 800), "Straße vor dem Start: lange Linien, aber schwer zu spielen."),
 ("L1", (242, 470), "Mit den Mittleren über die Westseite: von den Häuserecken aufdecken."),
 ("L2", (215, 300), "Weit am Bahnhof: Gegner auf der Westseite früh aufdecken und zurück."),
 ("L3", (470, 640), "Rand des Platzes: erst später im Gefecht, wenn eine Seite gewonnen ist."),
]
HD_O = mir(HD_U, lambda x, y: (x, 940 - y))
HD_O = [(c, p, t.replace("Südende", "Nordende").replace("nach Norden", "nach Süden").replace("weiter nördlich", "weiter südlich").replace("Weiter nördlich", "Weiter südlich")) for c, p, t in HD_O]

DS_U = [
 ("S1", (720, 560), "Stadt von Süden: an den Häuserecken anwinkeln, dort ist der Hauptkampf."),
 ("S2", (840, 540), "Zweite Häuserreihe: als Gruppe bleiben und gemeinsam schießen."),
 ("S3", (760, 400), "Vorrücken Richtung Basis: erst, wenn die Gegner die Hälfte ihrer Trefferpunkte verloren haben oder in der Unterzahl sind."),
 ("M1", (330, 560), "Dünenkamm: hull-down stehen, schießen und zurückrollen."),
 ("M2", (420, 640), "Zweiter Kamm: Gegner in den Dünen beschießen."),
 ("M3", (330, 420), "Vorderer Kamm Richtung Hügel mit dem Flugzeugwrack, der wichtigsten Stelle in den Dünen."),
 ("M4", (540, 610), "Unter der Brücke: zwischen den Waggons hindurch auf Gegner schießen."),
 ("J1", (592, 790), "Bahnübergang nahe dem Start: von hier schießt man über die halbe Karte."),
 ("J2", (200, 720), "Hinten in den Dünen, später mit den Mittleren nachrücken."),
 ("L1", (540, 520), "Zu Beginn entlang der Gleise: Schwere und Jagdpanzer der Gegner in den Dünen aufdecken."),
 ("L2", (420, 430), "Dünenkamm: aufdecken und wieder abtauchen."),
]
DS_O = mir(DS_U, lambda x, y: (x, 920 - y))
DS_O = [(c, p, t.replace("von Süden", "von Norden")) for c, p, t in DS_O]

RF_O = [
 ("S1", (610, 300), "Nordost-Seite: auf den Hügel, der fast die ganze Karte überblickt. Mit starker Frontpanzerung hull-down hinter den Felsbrocken."),
 ("S2", (390, 440), "Felsgruppe vor der Mitte: hull-down oder sidescrapen und die Mitte halten."),
 ("S3", (230, 640), "Südwest-Seite bei den Häusern: nur als Gruppe von mindestens vier, Deckung nutzen und gemeinsam schießen."),
 ("M1", (540, 230), "Senke auf der Nordost-Seite: mit Panzerung Schüsse tauschen, wenn Gegner vorrücken."),
 ("M2", (300, 720), "Südwest-Seite: mit den Schweren bei den Häusern."),
 ("J1", (300, 390), "Erhöhter Busch mit Felsen als Deckung, Blick über die Wiesen."),
 ("J2", (245, 480), "Busch auf der Anhöhe nahe dem Start: nur, wenn die Nordost-Seite verloren ist."),
 ("L1", (500, 200), "Nordost-Seite: kurz aus der Deckung, Gegner-Jagdpanzer aufdecken."),
 ("L2", (470, 380), "Schneller Vorstoß über die Mitte: sehen, wohin die Gegner fahren, dann zurück."),
]
RF_U = mir(RF_O, lambda x, y: (960 - x, 965 - y))
RF_U = [(c, p, t.replace("Nordost", "XX").replace("Südwest", "Nordost").replace("XX", "Südwest")) for c, p, t in RF_U]

MB_U = [
 ("S1", (300, 610), "Stadt von Süden: als Gruppe eine Straße nehmen und Gegner nacheinander gemeinsam beschießen."),
 ("S2", (330, 530), "Straße mit den Müllhaufen: früh besetzen."),
 ("S3", (560, 650), "Hügelaufgang: wenn Gegner-Schwere den Hügel hochfahren, mit Hilfe gemeinsam hoch, nicht allein."),
 ("M1", (600, 575), "Hügel von Süden: schnell hin, dort ist der wichtigste Kampf."),
 ("M2", (535, 470), "Kante, wo es zur Stadt hinuntergeht: gut, wenn du allein auf dem Hügel bist."),
 ("M3", (665, 400), "Mitte des Hügels: nicht von Gegner-Mittleren aufdecken lassen."),
 ("J1", (395, 625), "Büsche an der Straße am Ostrand der Stadt: lange Schusslinie über die Wiese."),
 ("J2", (385, 555), "Zweiter Busch daneben: früh besetzen, bei Rückzug mit dem Team zurück."),
 ("L1", (665, 635), "Hügelaufgang: zuerst schauen, ob Gegner-Schwere hochkommen."),
 ("L2", (745, 420), "Außen herum in den Rücken der Gegner: schießen und zurück, vorher einen Jagdpanzer um Deckung bitten."),
]
MB_O = mir(MB_U, lambda x, y: (x, 864 - y))
MB_O = [(c, p, t.replace("von Süden", "von Norden")) for c, p, t in MB_O]

CF_L = [
 ("S1", (255, 497), "Hügel im Süden: hull-down, Turmpanzerung und Rohrsenkung nutzen."),
 ("S2", (200, 465), "Zweiter Hügel: Vorstöße aufhalten, nicht über offenes Gelände angreifen."),
 ("S3", (330, 505), "Hügel bei Punkt A: verteidigen, nahe am Start bleiben."),
 ("M1", (215, 238), "Hügel im Norden: von oben in die Mitte schießen."),
 ("M2", (285, 180), "Weiter auf den Hügeln Richtung Punkt C: für gepanzerte Mittlere."),
 ("J1", (160, 252), "Büsche auf den Hügeln im Norden: Blick über fast die ganze Karte."),
 ("J2", (160, 520), "Versteckter Busch im Süden: mehr als 10 Meter hinter dem Busch stehen und beim Schießen nicht bewegen."),
 ("L1", (325, 195), "Hügel im Norden: Gegner aufdecken und beschießen."),
 ("L2", (300, 300), "Zwischen den Hallen: nur für kleine, schnelle Leichte."),
]
CF_R = mir(CF_L, lambda x, y: (730 - x, y))

DR_O = [
 ("S1", (250, 330), "Senke im Westen: hier kämpfen meist die Schweren, hinter Felsen Deckung."),
 ("S2", (300, 385), "Baumreihen in der Senke: gemeinsam vorgehen."),
 ("S3", (240, 545), "Weiter in die Senke: nur mit Unterstützung."),
 ("M1", (655, 330), "Busch auf dem Hügel: stehen bleiben und Gegner beschießen, die herausfahren."),
 ("M2", (720, 285), "Felsen auf dem Hügel: erst weiterfahren, wenn die Gegner-Jagdpanzer aufgedeckt sind."),
 ("M3", (395, 165), "Äußerstes Haus auf der Westseite: Blick auf Jagdpanzer am Kartenrand und Schwere in der Senke. Nach dem ersten Aufdecken weiter."),
 ("J1", (112, 290), "Büsche am Kartenrand: Blick in die Senke."),
 ("J2", (345, 270), "Westrand des Dorfs: Blick in die Senke."),
 ("L1", (615, 395), "Hügel: von den Felsen aufdecken und sofort zurück."),
 ("L2", (700, 450), "Zweite Stelle auf dem Hügel: nach dem ersten Aufdecken hierher wechseln."),
]
DR_U = mir(DR_O, lambda x, y: (x, 925 - y))

FD_U = [
 ("S1", (300, 455), "Festungsmauern der Burg: hinter Mauern anwinkeln oder sidescrapen."),
 ("S2", (345, 485), "Ruinen an der Burg: die Burgseite halten."),
 ("S3", (390, 400), "Vorstoß in die Mitte: nur gemeinsam."),
 ("M1", (110, 300), "Über den Rand zu den Hütten bei der Basis."),
 ("M2", (150, 225), "Hütten: von dort die Mitte beschießen und den Gegnern in die Seite fahren."),
 ("J1", (95, 425), "Am Rand hinter Deckung: Blick auf die offene Mitte."),
 ("J2", (210, 505), "Hinter den Mauerresten nahe dem Start."),
 ("L1", (235, 375), "Ruinen in der Mitte: kurz aufdecken und zurück."),
 ("L2", (215, 160), "Hütten: Gegner aufdecken, die zur Basis wollen."),
]
FD_O = [
 ("S1", (480, 300), "Mauerreste an der Burgseite: anwinkeln oder sidescrapen."),
 ("S2", (440, 335), "Ruinen vor der Burg: die Burgseite halten."),
 ("S3", (370, 330), "Vorstoß in die Mitte: nur gemeinsam."),
 ("M1", (240, 140), "Über den Rand zu den Hütten bei der Basis."),
 ("M2", (195, 175), "Hütten: von dort die Mitte beschießen und den Gegnern in die Seite fahren."),
 ("J1", (525, 205), "Am Rand hinter Deckung: Blick auf die offene Mitte."),
 ("J2", (420, 145), "Hinter den Gebäuden nahe dem Start."),
 ("L1", (400, 285), "Ruinen in der Mitte: kurz aufdecken und zurück."),
 ("L2", (300, 115), "Hütten: Gegner aufdecken, die zur Basis wollen."),
]

SPOTS = {"himmelsdorf": {"unten": HD_U, "oben": HD_O}, "wuestensand": {"unten": DS_U, "oben": DS_O},
         "rockfield": {"oben": RF_O, "unten": RF_U}, "middleburg": {"unten": MB_U, "oben": MB_O},
         "copperfield": {"links": CF_L, "rechts": CF_R}, "deadrail": {"oben": DR_O, "unten": DR_U},
         "fortdespair": {"unten": FD_U, "oben": FD_O}}

MN_U = [
 ("S1", (560, 615), "Südaufgang des Hügels: hull-down hinter den Felsen."),
 ("S2", (640, 590), "Hang über der Dorfstraße: anwinkeln, Gegner aus dem Dorf aufhalten."),
 ("S3", (430, 615), "Aufgang an der Weststraße: hull-down, falls Gegner von der Wasserseite kommen."),
 ("S4", (700, 520), "Rand des Dorfs: nur wenn ihr mindestens drei Schwere seid."),
 ("M1", (500, 530), "Oben auf dem Hügel: hull-down hinter dem Felsring, von hier sieht man fast die ganze Karte."),
 ("M2", (600, 525), "Ostseite des Hügels: von oben ins Dorf schießen."),
 ("M3", (470, 700), "Büsche südlich des Hügels: auf Gegner warten, die hochfahren, statt selbst früh hochzufahren."),
 ("M4", (330, 560), "Felsrücken am Wasser: Flanke Richtung Inseln, nur wenn dort sonst niemand ist."),
 ("J1", (470, 755), "Mit Blick auf die Hügelkuppe: wer über die Kuppe kommt, steht frei."),
 ("J2", (640, 705), "An der Dorfstraße mit langer Schusslinie."),
 ("J3", (400, 860), "Weiter hinten in Deckung, sicher vor Angriffen von hinten."),
 ("L1", (535, 565), "Hügelrand: aufdecken und zurück hinter die Kuppe."),
 ("L2", (175, 520), "Leuchtturm-Insel: flankieren, nur zu zweit oder mit Unterstützung."),
 ("L3", (630, 560), "Osthang: Gegner im Dorf aufdecken."),
]
MN_O_XY = {"S1": (530, 335), "S2": (430, 378), "S3": (612, 298), "S4": (695, 352), "M1": (545, 405), "M2": (470, 440), "M3": (450, 285),
           "M4": (300, 300), "J1": (400, 250), "J2": (240, 180), "J3": (610, 250), "L1": (625, 425), "L2": (150, 430), "L3": (505, 262)}
MN_O = [(c, MN_O_XY[c], t.replace("Süd", "Nord").replace("südlich", "nördlich")) for c, p, t in MN_U]
SPOTS["mine"] = {"unten": MN_U, "oben": MN_O}

# ---------------------------------------------------------------- Himmelsdorf (Screenshot 950 px)
def himmelsdorf():
    m = Map((65, 765, 70, 888))
    th = THEMES["o_schnee"]
    t = gel_defs(th) + f'<rect width="{S}" height="{S}" fill="{th["ground"]}"/>'
    # Ring-Straße und Straßen um den Platz
    t += g_road(m, [(240, 170), (330, 150), (620, 150), (720, 200), (740, 330), (730, 600), (720, 760), (620, 860), (330, 860), (240, 800), (235, 500), (240, 170)], th, 24)
    t += g_road(m, [(330, 330), (640, 330), (640, 640), (330, 640), (330, 330)], th, 18)
    # Platz (offen, heller Schnee) mit Denkmal
    a, b = m.p(345, 395); c, d = m.p(645, 640)
    t += f'<rect x="{a:.0f}" y="{b:.0f}" width="{c-a:.0f}" height="{d-b:.0f}" rx="20" fill="#eef1f6" opacity=".9"/>'
    t += g_hill(m, 510, 490, 26, 26, th, 2)
    # Bahnhof: Gleise, Bahnsteig, Waggons
    for x in (112, 128, 145, 222, 236):
        t += m.line([(x, 60), (x, 900)], "#7d8698", 3, op=.8)
        t += m.line([(x, 60), (x, 900)], "#4a5262", 9, dash="2 10", op=.6)
    t += g_block(m, 160, 215, 212, 690, roof="#5c6474", ridge="#434a58", flat=True)
    t += text(*m.p(186, 455), "Bahnhof", 30, COL["text"]).replace('text-anchor="middle"', 'text-anchor="middle" transform="rotate(-90 %.0f %.0f)"' % m.p(186, 455))
    for y in (120, 300, 520, 760, 840):
        t += g_block(m, 122, y, 150, y + 50, roof="#6b4a3e", ridge="#4a3229")
    # Häuserblöcke
    blocks = [(290, 60, 410, 128), (460, 60, 650, 128), (640, 128, 760, 210),
              (330, 185, 410, 285), (430, 190, 500, 300), (530, 200, 595, 330), (615, 205, 680, 315), (695, 230, 740, 310),
              (250, 295, 300, 340), (228, 355, 272, 405), (235, 420, 278, 470), (238, 482, 285, 540), (228, 570, 268, 620),
              (310, 335, 425, 390), (440, 340, 490, 378), (300, 410, 338, 465), (296, 480, 336, 540), (300, 568, 365, 622),
              (650, 350, 702, 480), (590, 382, 638, 430), (600, 455, 632, 540), (660, 520, 702, 660), (580, 560, 640, 620),
              (390, 588, 480, 616), (520, 588, 600, 612),
              (310, 668, 400, 772), (420, 660, 500, 772), (530, 648, 620, 742), (605, 700, 692, 800),
              (240, 800, 400, 900), (630, 790, 722, 880), (700, 620, 765, 700), (440, 820, 520, 900)]
    rnd = random.Random(5)
    for bl in blocks:
        t += g_block(m, *bl, roof=rnd.choice(["#7a5446", "#6e4c40", "#5f6676"]), ridge="#43302a")
    # Bäume und Büsche zwischen den Blöcken
    t += g_bushes(m, [(300, 300), (290, 650), (560, 360), (420, 640), (690, 520), (520, 640), (250, 760), (700, 340), (360, 560), (610, 560)], th, 9)
    t += text(*m.p(430, 450), "Platz", 30, COL["text"])
    build2("himmelsdorf", m, t, [(249, 182), (406, 172), (502, 172)], [(249, 745), (393, 786), (490, 765)], (561, 498), SPOTS["himmelsdorf"])


# ---------------------------------------------------------------- Mine (Screenshot 996 px)
# ---------------------------------------------------------------- Wüstensand / Desert Sands (Screenshot 980 px)
def wuestensand():
    m = Map((70, 918, 72, 900))
    th = THEMES["o_wueste"]
    t = gel_defs(th) + f'<rect width="{S}" height="{S}" fill="{th["ground"]}"/>'
    # Dünen im Westen: Kamm mit Sonnen- und Schattenseite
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
        t += m.line([(x + 4, y + 22) for x, y in r], "#8f7448", 46, op=.55)
        t += m.line([(x - 2, y - 10) for x, y in r], "#b39563", 30, op=.95)
        t += m.line(r, "#d9c295", 5)
    t += f'<g transform="translate({m.p(245, 450)[0]:.0f},{m.p(245, 450)[1]:.0f})"><path d="M-14,22 L0,-26 L14,22 M-9,4 H9 M-5,-10 H5" stroke="#b9a37c" stroke-width="4" fill="none"/></g>'
    t += text(*m.p(300, 470), "Dünen", 34, COL["text"])
    # Bahnlinie mit Zug
    t += m.line([(565, 0), (565, 1000)], "#8a7f6c", 4)
    t += m.line([(565, 0), (565, 1000)], "#5a5040", 14, dash="2 10", op=.7)
    for y in range(165, 800, 52):
        t += g_block(m, 558, y, 572, y + 46, roof="#6f5d48", ridge="#4b3e2f", flat=True)
    t += g_block(m, 540, 265, 560, 290, roof="#8a7457", ridge="#5d4c38", flat=True)
    t += g_block(m, 540, 620, 560, 640, roof="#8a7457", ridge="#5d4c38", flat=True)
    t += text(*m.p(600, 110), "Zug", 28, COL["text"])
    # Stadt im Osten: Flachdächer
    houses = [(640, 110, 660, 135), (600, 150, 625, 175), (645, 180, 665, 220), (710, 190, 725, 245), (790, 145, 830, 190),
              (755, 240, 805, 260), (840, 265, 865, 290), (690, 285, 750, 300), (795, 300, 810, 360), (640, 330, 660, 380),
              (650, 350, 700, 365), (730, 355, 805, 365), (860, 355, 895, 380), (900, 290, 940, 305), (760, 425, 785, 450),
              (830, 430, 860, 445), (880, 410, 935, 470), (860, 500, 895, 520), (900, 565, 940, 575), (645, 515, 695, 530),
              (725, 520, 790, 530), (775, 530, 790, 600), (640, 580, 660, 650), (695, 580, 745, 610), (825, 570, 855, 600),
              (600, 660, 630, 680), (685, 655, 710, 670), (730, 670, 785, 690), (780, 640, 800, 690), (825, 640, 840, 665),
              (645, 680, 660, 720), (600, 735, 620, 755), (655, 765, 670, 800), (810, 785, 830, 805), (610, 835, 635, 870),
              (845, 865, 870, 885)]
    for h in houses:
        t += g_block(m, *h, roof="#b49c76", ridge="#7c6748", flat=True)
    for y in range(392, 496, 16):
        dx = int(((y - 444) / 52) ** 2 * 26)
        t += g_block(m, 795 + dx, y, 812 + dx, y + 14, roof="#c2aa82", ridge="#7c6748", flat=True)
    t += g_bushes(m, [(630, 420), (700, 470), (860, 600), (620, 560), (592, 735), (600, 228), (240, 210), (330, 640), (470, 520), (200, 580)], th, 4)
    t += text(*m.p(760, 230), "Stadt", 32, COL["text"])
    build2("wuestensand", m, t, [(245, 165), (717, 165)], [(282, 755), (717, 786)], (711, 446), SPOTS["wuestensand"])


# ---------------------------------------------------------------- Gelände-Stil (Höhenlinien, Wald, Büsche, Wasser)
import random

def _inside(pt, poly):
    x, y = pt
    c = False
    for i in range(len(poly)):
        x1, y1 = poly[i]
        x2, y2 = poly[i - 1]
        if (y1 > y) != (y2 > y) and x < (x2 - x1) * (y - y1) / (y2 - y1) + x1:
            c = not c
    return c


THEMES = {
    "o_gras": {"ground": "#556f3a", "ground2": "#647f43", "hill": ["#5d7840", "#668246", "#6f8c4d", "#789655"], "line": "#4a6232",
               "tree": "#2f4a26", "tree_s": "#3d5e2f", "bush": "#3f6b34", "sand": "#c8b27a", "road": "#c9b98d", "rock": "#9a9786"},
    "o_schnee": {"ground": "#dfe4ec", "ground2": "#e9edf3", "hill": ["#d3d9e3", "#c9d0dc", "#bfc7d4", "#b5becc"], "line": "#9aa5b8",
                 "tree": "#3b5446", "tree_s": "#4d6a58", "bush": "#55705e", "sand": "#cfd5de", "road": "#a59d92", "rock": "#8f96a3"},
    "o_wueste": {"ground": "#c4a46e", "ground2": "#cdb07c", "hill": ["#b99862", "#ae8d58", "#a3824e", "#987745"], "line": "#8a6c3e",
                 "tree": "#6b7a3f", "tree_s": "#7d8d4a", "bush": "#7a8a45", "sand": "#d6bf8c", "road": "#dcc79a", "rock": "#a08a6c"},
    "gras": {"ground": "#1c2a25", "ground2": "#213229", "hill": ["#26392f", "#2e4436", "#37503e", "#425c47"], "line": "#56705d",
             "tree": "#1f4a33", "tree_s": "#2f6a4a", "bush": "#2f6b48", "sand": "#4a4636", "road": "#4b4637", "rock": "#5a6470"},
    "schnee": {"ground": "#2a3343", "ground2": "#313b4d", "hill": ["#323d50", "#3a465b", "#435066", "#4d5a71"], "line": "#6b7892",
               "tree": "#1f3a35", "tree_s": "#2d5249", "bush": "#2f5a4c", "sand": "#3a4252", "road": "#4a4340", "rock": "#6a7486"},
    "wueste": {"ground": "#3a3226", "ground2": "#43392b", "hill": ["#463b2c", "#504331", "#5a4b37", "#65543e"], "line": "#7d6a4e",
               "tree": "#3d4a2c", "tree_s": "#55663a", "bush": "#5a6a3a", "sand": "#4a4030", "road": "#55493a", "rock": "#6f6555"},
}


def gel_defs(th):
    return (f'<defs><linearGradient id="wg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#1b4a6e"/><stop offset="1" stop-color="#123352"/></linearGradient>'
            f'<pattern id="feld" width="14" height="14" patternUnits="userSpaceOnUse" patternTransform="rotate(30)"><rect width="14" height="14" fill="#2c3b2a"/><line x1="0" y1="0" x2="0" y2="14" stroke="#3d5238" stroke-width="5"/></pattern>'
            f'<filter id="sh" x="-20%" y="-20%" width="140%" height="140%"><feDropShadow dx="5" dy="7" stdDeviation="3" flood-color="#000" flood-opacity=".45"/></filter></defs>')


def g_hill(m, cx, cy, rx, ry, th, levels=4, label=None):
    out = ""
    for i in range(levels):
        k = 1 - i / levels
        a, b = m.p(cx, cy)
        sx, sy = S / (m.x1 - m.x0), S / (m.y1 - m.y0)
        out += (f'<ellipse cx="{a:.0f}" cy="{b:.0f}" rx="{rx*k*sx:.0f}" ry="{ry*k*sy:.0f}" fill="{th["hill"][min(i, 3)]}" '
                f'stroke="{th["line"]}" stroke-width="2" stroke-opacity=".7"/>')
    return out


def g_poly_hill(m, pts, th, steps=3):
    """Hügel aus einem Umriss: nach innen geschrumpfte Kopien als Höhenlinien."""
    cx = sum(x for x, _ in pts) / len(pts)
    cy = sum(y for _, y in pts) / len(pts)
    out = ""
    for i in range(steps):
        k = 1 - i * 0.28
        q = [(cx + (x - cx) * k, cy + (y - cy) * k) for x, y in pts]
        out += f'<polygon points="{m.pts(q)}" fill="{th["hill"][min(i, 3)]}" stroke="{th["line"]}" stroke-width="2" stroke-opacity=".7" stroke-linejoin="round"/>'
    return out


def g_rocks(m, pts, th, n, seed):
    rnd = random.Random(seed)
    xs = [x for x, _ in pts]; ys = [y for _, y in pts]
    out, tries = "", 0
    while n and tries < 4000:
        tries += 1
        p = (rnd.uniform(min(xs), max(xs)), rnd.uniform(min(ys), max(ys)))
        if not _inside(p, pts):
            continue
        a, b = m.p(*p)
        r = rnd.uniform(6, 13)
        out += f'<ellipse cx="{a:.0f}" cy="{b:.0f}" rx="{r:.0f}" ry="{r*.7:.0f}" fill="{th["rock"]}" opacity=".8"/>'
        n -= 1
    return out


def g_forest(m, pts, th, seed, density=1.0):
    out = f'<polygon points="{m.pts(pts)}" fill="{th["tree"]}" stroke="none"/>'
    rnd = random.Random(seed)
    xs = [x for x, _ in pts]; ys = [y for _, y in pts]
    area = (max(xs) - min(xs)) * (max(ys) - min(ys))
    n = int(area / 900 * density)
    for _ in range(n):
        p = (rnd.uniform(min(xs), max(xs)), rnd.uniform(min(ys), max(ys)))
        if not _inside(p, pts):
            continue
        a, b = m.p(*p)
        r = rnd.uniform(9, 15)
        out += f'<circle cx="{a:.0f}" cy="{b:.0f}" r="{r:.0f}" fill="{th["tree_s"]}" stroke="#163826" stroke-width="2"/>'
    return out


def g_bushes(m, spots, th, seed):
    rnd = random.Random(seed)
    out = ""
    for x, y in spots:
        a, b = m.p(x, y)
        for _ in range(4):
            out += (f'<circle cx="{a + rnd.uniform(-12, 12):.0f}" cy="{b + rnd.uniform(-9, 9):.0f}" r="{rnd.uniform(7, 11):.0f}" '
                    f'fill="{th["bush"]}" stroke="#1d4a31" stroke-width="2"/>')
    return out


def g_water(m, pts, th):
    return (f'<polygon points="{m.pts(pts)}" fill="{th["sand"]}" stroke="{th["sand"]}" stroke-width="26" stroke-linejoin="round"/>'
            f'<polygon points="{m.pts(pts)}" fill="url(#wg)" stroke="#2f6d99" stroke-width="3" stroke-linejoin="round"/>')


def g_road(m, pts, th, w=16):
    return (m.line(pts, "#14201b", w + 6, op=.6) + m.line(pts, th["road"], w))


def g_house(m, x, y, w=26, h=22, rot=0):
    a, b = m.p(x, y)
    return (f'<g transform="translate({a:.0f},{b:.0f}) rotate({rot})" filter="url(#sh)">'
            f'<rect x="{-w/2*1.3:.0f}" y="{-h/2*1.3:.0f}" width="{w*1.3:.0f}" height="{h*1.3:.0f}" rx="3" fill="#8a5a43"/>'
            f'<line x1="{-w/2*1.3+3:.0f}" y1="0" x2="{w/2*1.3-3:.0f}" y2="0" stroke="#5e3a2b" stroke-width="3"/></g>')


def g_block(m, x0, y0, x1, y1, roof="#7d5a4c", ridge="#5a3e33", flat=False):
    """Häuserblock von oben: Dach mit First (oder Flachdach) und Schatten."""
    a, b = m.p(x0, y0); c, d = m.p(x1, y1)
    w, h = c - a, d - b
    out = f'<g filter="url(#sh)"><rect x="{a:.0f}" y="{b:.0f}" width="{w:.0f}" height="{h:.0f}" rx="3" fill="{roof}" stroke="{ridge}" stroke-width="2"/>'
    if flat:
        out += f'<rect x="{a+5:.0f}" y="{b+5:.0f}" width="{max(w-10,2):.0f}" height="{max(h-10,2):.0f}" rx="2" fill="none" stroke="{ridge}" stroke-width="2" opacity=".6"/>'
    elif w >= h:
        out += f'<line x1="{a+4:.0f}" y1="{b+h/2:.0f}" x2="{c-4:.0f}" y2="{b+h/2:.0f}" stroke="{ridge}" stroke-width="3"/>'
    else:
        out += f'<line x1="{a+w/2:.0f}" y1="{b+4:.0f}" x2="{a+w/2:.0f}" y2="{d-4:.0f}" stroke="{ridge}" stroke-width="3"/>'
    return out + '</g>'


# ---------------------------------------------------------------- Rockfield (Screenshot 968 px), Start oben links / unten rechts
def g_boulder(m, x, y, rx, ry, rot=0):
    a, b = m.p(x, y)
    sx, sy = S / (m.x1 - m.x0), S / (m.y1 - m.y0)
    return (f'<g transform="translate({a:.0f},{b:.0f}) rotate({rot})">'
            f'<ellipse cx="7" cy="9" rx="{rx*sx:.0f}" ry="{ry*sy:.0f}" fill="#0c1410" opacity=".55"/>'
            f'<ellipse rx="{rx*sx:.0f}" ry="{ry*sy:.0f}" fill="#5d6778" stroke="#7d889b" stroke-width="3"/>'
            f'<ellipse cx="{-rx*sx*.25:.0f}" cy="{-ry*sy*.3:.0f}" rx="{rx*sx*.45:.0f}" ry="{ry*sy*.35:.0f}" fill="#8792a5" opacity=".7"/></g>')


def rockfield():
    m = Map((65, 915, 55, 910))
    th = THEMES["o_gras"]
    t = gel_defs(th) + f'<rect width="{S}" height="{S}" fill="{th["ground"]}"/>'
    # Berge an den Ecken (nicht befahrbar)
    for poly in ([(620, 0), (1000, 0), (1000, 400), (860, 420), (830, 330), (790, 200), (700, 120), (620, 60)],
                 [(0, 0), (230, 0), (230, 55), (200, 150), (120, 200), (65, 260), (0, 300)],
                 [(0, 640), (65, 640), (160, 700), (260, 800), (350, 910), (350, 1000), (0, 1000)],
                 [(780, 1000), (830, 800), (880, 700), (915, 680), (1000, 680), (1000, 1000)]):
        t += g_poly_hill(m, poly, th, 3) + g_rocks(m, poly, th, 10, len(poly))
    # helle Wiesenflächen in der Mitte
    t += g_hill(m, 480, 480, 330, 330, th, 1).replace(th["hill"][0], th["ground2"])
    # Wege: Ring und Querwege
    t += g_road(m, [(95, 560), (110, 330), (200, 250), (320, 170), (460, 120), (580, 140), (700, 240), (820, 330), (870, 430), (860, 560), (820, 660), (720, 770), (600, 870), (420, 880), (280, 820), (170, 720), (95, 560)], th, 12)
    t += g_road(m, [(320, 170), (400, 300), (470, 400), (560, 480), (650, 560), (720, 660), (820, 660)], th, 10)
    t += g_road(m, [(200, 250), (240, 350), (330, 440), (420, 560), (500, 700), (560, 870)], th, 10)
    t += g_road(m, [(110, 330), (250, 520), (330, 640), (450, 700)], th, 10)
    t += g_road(m, [(700, 240), (650, 330), (600, 420), (560, 480)], th, 10)
    # Büsche
    rnd = random.Random(11)
    spots = []
    while len(spots) < 40:
        p = (rnd.uniform(110, 860), rnd.uniform(120, 860))
        if ((p[0] - 480) ** 2 + (p[1] - 480) ** 2) ** .5 < 400:
            spots.append(p)
    t += g_bushes(m, spots, th, 12)
    # Felsbrocken (x, y, rx, ry, Drehung)
    rocks = [(475, 215, 75, 30, 0), (350, 150, 25, 20, 0), (265, 140, 15, 15, 0), (505, 95, 15, 12, 0), (465, 165, 12, 10, 0),
             (600, 165, 12, 10, 0), (660, 265, 38, 22, 35), (720, 220, 20, 15, 0), (565, 305, 28, 25, 0), (630, 375, 35, 26, 0),
             (465, 320, 40, 18, 55), (500, 355, 15, 20, 0), (405, 350, 15, 15, 0), (350, 262, 25, 15, 0), (325, 320, 20, 15, 0),
             (300, 370, 12, 15, 0), (340, 390, 15, 15, 0), (395, 400, 12, 12, 0), (450, 440, 22, 15, 0), (490, 415, 12, 12, 0),
             (365, 490, 28, 55, 10), (500, 495, 15, 15, 0), (540, 535, 12, 15, 0), (590, 445, 30, 20, 20), (640, 470, 25, 25, 0),
             (730, 475, 28, 65, 0), (770, 350, 15, 15, 0), (718, 340, 12, 12, 0), (595, 535, 18, 15, 0), (685, 580, 18, 22, 0),
             (800, 595, 25, 30, 0), (605, 600, 25, 15, 0), (475, 595, 50, 25, 0), (580, 640, 30, 20, 0), (405, 660, 60, 22, 20),
             (295, 560, 22, 50, -20), (240, 440, 20, 20, 0), (165, 330, 30, 25, 0), (215, 380, 25, 25, 0), (130, 400, 12, 12, 0),
             (150, 495, 40, 22, 15), (190, 505, 15, 15, 0), (230, 630, 10, 10, 0), (210, 690, 10, 10, 0), (285, 750, 12, 12, 0),
             (340, 740, 12, 12, 0), (385, 740, 12, 12, 0), (440, 720, 15, 25, 0), (490, 810, 18, 35, 0), (535, 740, 30, 20, 0),
             (560, 830, 35, 25, 0), (645, 825, 25, 20, 0), (640, 715, 20, 15, 0), (610, 760, 25, 15, 0), (705, 665, 15, 15, 0),
             (790, 690, 15, 15, 0), (830, 690, 15, 15, 0), (880, 630, 20, 30, 0), (860, 500, 12, 12, 0), (770, 295, 15, 15, 0),
             (95, 375, 12, 12, 0), (395, 880, 12, 12, 0)]
    for r in rocks:
        t += g_boulder(m, *r)
    for x, y in [(180, 620), (245, 720), (370, 805)]:
        t += g_house(m, x, y, 30, 26)
    build2("rockfield", m, t, [(235, 247), (288, 247)], [(713, 686), (724, 750)], (417, 546), SPOTS["rockfield"])


# ---------------------------------------------------------------- Middleburg (Screenshot 895 px), Stadt im Westen, Hügel im Osten
def middleburg():
    m = Map((92, 802, 73, 800))
    th = THEMES["o_gras"]
    t = gel_defs(th) + f'<rect width="{S}" height="{S}" fill="{th["ground"]}"/>'
    # Berge am Ostrand (nicht befahrbar)
    rim = [(690, 0), (900, 0), (900, 894), (775, 894), (785, 700), (800, 520), (775, 320), (790, 160), (740, 70)]
    t += g_poly_hill(m, rim, th, 3) + g_rocks(m, rim, th, 14, 21)
    # Hügel im Osten mit Kuppen und Felsen
    hill = [(520, 130), (660, 120), (740, 200), (760, 380), (760, 560), (740, 700), (660, 770), (560, 760), (520, 620), (500, 450), (505, 280)]
    t += g_poly_hill(m, hill, th, 3)
    for cx, cy, r in [(578, 420, 34), (712, 410, 30), (572, 525, 34), (708, 525, 30)]:
        t += g_hill(m, cx, cy, r, r, th, 3)
    t += g_rocks(m, hill, th, 18, 22)
    # Wege
    t += g_road(m, [(360, 0), (345, 80), (290, 160), (230, 230), (160, 270), (145, 360), (140, 450), (110, 480), (150, 560), (200, 640), (260, 700), (300, 720), (295, 894)], th, 18)
    t += g_road(m, [(230, 230), (330, 205), (355, 250), (362, 330), (365, 470), (370, 600), (390, 640), (300, 720)], th, 16)
    t += g_road(m, [(365, 475), (430, 480)], th, 14)
    t += g_road(m, [(0, 375), (80, 375), (110, 385)], th, 12)
    t += g_road(m, [(200, 330), (205, 480), (250, 560), (330, 620)], th, 12)
    t += g_road(m, [(360, 60), (450, 110), (600, 115), (660, 140), (700, 260), (735, 320), (745, 420), (725, 560), (700, 630), (640, 760), (560, 780), (450, 760), (300, 745)], th, 10)
    t += g_road(m, [(660, 140), (690, 300), (640, 380), (620, 500), (640, 600), (610, 700), (590, 770)], th, 10)
    # Häuser der Stadt
    blocks = [(150, 245, 190, 285), (220, 240, 262, 282), (305, 205, 350, 245), (165, 325, 186, 418), (220, 360, 245, 440),
              (260, 300, 298, 338), (342, 345, 362, 460), (255, 420, 310, 440), (148, 415, 180, 432), (150, 460, 175, 525),
              (108, 435, 128, 455), (80, 490, 112, 520), (238, 495, 262, 530), (268, 525, 310, 565), (290, 485, 312, 522),
              (340, 490, 360, 560), (185, 540, 230, 570), (145, 570, 190, 610), (220, 585, 260, 620), (320, 560, 350, 605),
              (265, 645, 300, 670), (225, 665, 255, 700), (355, 635, 385, 670), (85, 372, 112, 395)]
    rnd = random.Random(8)
    for bl in blocks:
        t += g_block(m, *bl, roof=rnd.choice(["#8a5a43", "#7a4f3c", "#6e6a72"]), ridge="#4e3328")
    # Kirche östlich der Stadt
    t += g_block(m, 425, 470, 470, 492, roof="#4f7768", ridge="#33554a") + g_block(m, 437, 455, 458, 510, roof="#4f7768", ridge="#33554a")
    # Büsche
    t += g_bushes(m, [(392, 640), (385, 560), (392, 330), (385, 255), (420, 340), (415, 590), (470, 420), (470, 560), (120, 140),
                      (120, 730), (200, 720), (440, 200), (450, 690), (560, 640), (600, 300)], th, 13)
    t += text(*m.p(150, 205), "Stadt", 32, COL["text"])
    t += text(*m.p(640, 470), "Hügel", 34, COL["text"])
    t += text(*m.p(448, 538), "Kirche", 24, COL["text"])
    build2("middleburg", m, t, [(318, 117), (663, 137)], [(353, 747), (703, 770)], (230, 471), SPOTS["middleburg"])


# ---------------------------------------------------------------- Copperfield (Screenshot 722 px), Start links / rechts, beide im Süden
def g_point(m, x, y, letter):
    a, b = m.p(x, y)
    return (f'<circle cx="{a:.0f}" cy="{b:.0f}" r="24" fill="#0e1627" fill-opacity=".75" stroke="#e7ecf5" stroke-width="3"/>'
            + text(a, b + 10, letter, 26, COL["text"]))


def copperfield():
    m = Map((58, 680, 98, 630))
    th = THEMES["o_wueste"]
    t = gel_defs(th) + f'<rect width="{S}" height="{S}" fill="{th["ground"]}"/>'
    # Felsrand außen und Steinbruchkante im Süden (nicht befahrbar)
    for poly in ([(0, 0), (722, 0), (722, 722), (0, 722), (0, 640), (58, 640), (40, 520), (55, 380), (50, 250), (60, 120), (120, 85), (300, 70), (500, 75), (660, 85), (690, 200), (680, 400), (690, 560), (680, 640), (0, 640)],):
        t += f'<polygon points="{m.pts(poly)}" fill="{th["hill"][1]}" stroke="{th["line"]}" stroke-width="2" fill-rule="evenodd"/>'
    cliff = [(295, 640), (315, 585), (350, 572), (400, 572), (440, 585), (475, 600), (495, 640)]
    t += g_poly_hill(m, cliff, th, 3) + g_rocks(m, cliff, th, 8, 31)
    # Senke in der Mitte (heller Boden)
    t += g_hill(m, 370, 320, 215, 110, th, 1).replace(th["hill"][0], th["ground2"])
    # Wege: äußerer Ring, innerer Ring, Querwege
    t += g_road(m, [(130, 160), (250, 115), (370, 100), (480, 115), (600, 130), (650, 200), (665, 330), (650, 450), (600, 530), (500, 560), (370, 575), (240, 560), (130, 520), (90, 420), (85, 300), (100, 220), (130, 160)], th, 12)
    t += g_road(m, [(180, 290), (260, 225), (370, 250), (480, 225), (560, 250), (595, 330), (550, 405), (370, 425), (195, 405), (160, 345), (180, 290)], th, 12)
    t += g_road(m, [(90, 420), (195, 405)], th, 10) + g_road(m, [(550, 405), (650, 450)], th, 10)
    t += g_road(m, [(130, 520), (240, 470), (370, 455), (500, 470), (600, 530)], th, 10)
    t += g_road(m, [(260, 225), (240, 160)], th, 10) + g_road(m, [(480, 225), (500, 160)], th, 10)
    # Höhenzüge: wellige Rippe im Süden der Mitte, Sicheln im Norden
    for r, w in [([(175, 395), (240, 382), (300, 400), (370, 418), (440, 400), (500, 385), (545, 400)], 40),
                 ([(310, 200), (340, 220), (370, 228), (400, 220), (430, 200)], 22),
                 ([(335, 175), (365, 168), (395, 175)], 16),
                 ([(245, 160), (270, 148), (295, 160)], 20), ([(450, 160), (475, 148), (500, 160)], 20),
                 ([(200, 225), (225, 215), (250, 225)], 14), ([(490, 210), (520, 220), (545, 235)], 14),
                 ([(165, 280), (180, 310), (175, 340)], 14), ([(565, 290), (575, 320), (570, 350)], 14)]:
        t += m.line([(x + 3, y + 12) for x, y in r], "#8f7448", w + 14, op=.55)
        t += m.line(r, "#b39563", w, op=.95)
        t += m.line(r, "#d9c295", 4)
    # Hügel im Süden
    for cx, cy, rx, ry in [(265, 520, 30, 22), (410, 505, 22, 18), (485, 515, 26, 22), (555, 562, 20, 16), (330, 505, 16, 14)]:
        t += g_hill(m, cx, cy, rx, ry, th, 3)
    # Gebäude: zwei Hallen und kleinere Bauten
    t += g_block(m, 218, 312, 298, 355, roof="#b49c76", ridge="#7c6748") + g_block(m, 432, 268, 512, 310, roof="#b49c76", ridge="#7c6748")
    for h in [(335, 293, 382, 307), (248, 262, 285, 280), (455, 347, 490, 360), (512, 333, 540, 345), (320, 342, 345, 352),
              (390, 340, 410, 350), (250, 438, 280, 452), (408, 436, 430, 465), (225, 190, 250, 205), (170, 195, 190, 206),
              (515, 178, 530, 190), (585, 210, 605, 225), (132, 275, 150, 295), (130, 350, 146, 368), (150, 405, 170, 430),
              (118, 485, 133, 502), (175, 488, 195, 500), (215, 573, 250, 590), (360, 140, 378, 160), (600, 330, 610, 350)]:
        t += g_block(m, *h, roof="#a08a66", ridge="#6e5a3e", flat=True)
    # Turm südlich der Mitte
    a, b = m.p(320, 452)
    t += f'<g filter="url(#sh)"><circle cx="{a:.0f}" cy="{b:.0f}" r="16" fill="#8a7457" stroke="#5d4c38" stroke-width="3"/><circle cx="{a:.0f}" cy="{b:.0f}" r="6" fill="#5d4c38"/></g>'
    t += text(a, b + 42, "Turm", 22, COL["text"])
    # Felsen im Osten, Büsche
    for x, y, rx, ry in [(580, 295, 12, 10), (612, 372, 10, 9), (605, 410, 12, 12), (300, 290, 12, 10), (410, 315, 12, 10)]:
        t += g_boulder(m, x, y, rx, ry)
    t += g_bushes(m, [(160, 250), (570, 250), (300, 130), (440, 130), (160, 520), (570, 520), (225, 455), (505, 455),
                      (130, 330), (600, 300), (380, 470), (250, 405), (480, 405)], th, 17)
    t += text(*m.p(370, 128), "Hügel", 28, COL["text"])
    t += text(*m.p(300, 375), "Mitte", 26, COL["text"])
    build2("copperfield", m, t, [(113, 567), (96, 462)], [(617, 575), (640, 470)], (370, 390), SPOTS["copperfield"], sides=("rechts", "links"),
           keep=g_point(m, 375, 500, "A") + g_point(m, 368, 207, "C"))


# ---------------------------------------------------------------- Dead Rail (Screenshot 900 px), Bahnhof in der Mitte, Start oben / unten
def deadrail():
    m = Map((55, 850, 50, 850))
    th = THEMES["o_schnee"]
    t = gel_defs(th) + f'<rect width="{S}" height="{S}" fill="{th["ground"]}"/>'
    # Senke im Westen (dunkler), Hügel im Osten
    t += f'<ellipse cx="{m.p(200, 460)[0]:.0f}" cy="{m.p(200, 460)[1]:.0f}" rx="210" ry="390" fill="#c3cad6" opacity=".7"/>'
    east = [(610, 120), (800, 110), (845, 300), (835, 700), (790, 830), (610, 830), (630, 620), (615, 330)]
    t += g_poly_hill(m, east, th, 3)
    # Wege
    t += g_road(m, [(60, 100), (300, 108), (450, 105), (720, 92)], th, 10)
    t += g_road(m, [(230, 250), (300, 205), (360, 190)], th, 10)
    t += g_road(m, [(225, 240), (240, 420), (150, 520), (230, 620), (260, 720), (330, 800), (430, 805)], th, 10)
    t += g_road(m, [(690, 190), (780, 330), (790, 560), (750, 640), (700, 700), (640, 800)], th, 10)
    t += g_road(m, [(380, 450), (330, 470), (240, 465)], th, 10) + g_road(m, [(600, 430), (700, 460), (790, 470)], th, 10)
    # Gleise mit Zügen
    for pts in ([(455, 0), (500, 300), (522, 450), (500, 650), (465, 900)], [(505, 0), (530, 300), (545, 450), (530, 650), (505, 900)],
                [(560, 0), (562, 300), (560, 450), (548, 650), (535, 900)], [(600, 0), (588, 300), (578, 470), (562, 650), (548, 900)]):
        t += m.line(pts, "#7d8698", 3, op=.85) + m.line(pts, "#4a5262", 9, dash="2 10", op=.6)
    for x, y0, y1 in [(512, 130, 230), (520, 250, 300), (548, 300, 400), (585, 220, 330), (550, 470, 560), (560, 600, 680), (512, 690, 780), (545, 120, 200)]:
        t += g_block(m, x - 7, y0, x + 7, y1, roof="#5c6474", ridge="#434a58", flat=True)
    t += text(*m.p(640, 70), "Bahnhof", 26, COL["text"])
    # Dorf
    for h in [(300, 135, 315, 152), (325, 142, 338, 155), (468, 225, 483, 258), (475, 335, 492, 362), (415, 350, 430, 372),
              (440, 305, 455, 325), (405, 400, 440, 425), (460, 390, 505, 410), (470, 430, 492, 480), (395, 450, 430, 470),
              (350, 462, 375, 485), (400, 492, 450, 510), (470, 505, 515, 520), (445, 545, 458, 565), (490, 560, 505, 595),
              (460, 590, 475, 615), (562, 343, 578, 358), (605, 395, 618, 415), (600, 540, 618, 552), (588, 575, 602, 615),
              (630, 600, 662, 625), (470, 205, 480, 218)]:
        t += g_block(m, *h, roof=random.Random(h[0]).choice(["#6b4a3e", "#5f6676"]), ridge="#43302a")
    t += text(*m.p(430, 285), "Dorf", 26, COL["text"])
    # Baumreihen
    for pts in ([(420, 110), (430, 190)], [(420, 220), (410, 265)], [(170, 380), (155, 420)], [(160, 485), (185, 525)],
                [(265, 625), (240, 640)], [(430, 605), (440, 640)], [(435, 665), (440, 700)], [(420, 750), (410, 780)],
                [(715, 135), (740, 160)], [(720, 570), (760, 610)], [(700, 735), (760, 750)]):
        t += m.line(pts, "#1f3a35", 26) + m.line(pts, "#2d5249", 12)
    # Felsen
    for i, (x, y) in enumerate([(430, 78), (148, 207), (140, 290), (180, 325), (90, 375), (240, 465), (295, 355), (355, 425), (310, 550),
                                (180, 600), (120, 610), (170, 685), (325, 718), (430, 825), (635, 195), (620, 290), (645, 350), (690, 385),
                                (705, 280), (750, 370), (740, 440), (700, 460), (745, 505), (640, 505), (760, 550), (740, 600), (685, 660),
                                (635, 710), (740, 745), (610, 785), (800, 495), (810, 420), (775, 265), (720, 150), (715, 185)]):
        r = 14 if x > 600 else 10
        t += g_boulder(m, x, y, r, r * .8, (i * 37) % 90)
    t += g_bushes(m, [(110, 270), (110, 650), (335, 205), (335, 720), (655, 320), (655, 605), (600, 260), (600, 660), (250, 300), (250, 625)], th, 19)
    t += text(*m.p(190, 470), "Senke", 32, COL["text"])
    t += text(*m.p(735, 410), "Hügel", 32, COL["text"])
    build2("deadrail", m, t, [(558, 116), (387, 121)], [(491, 809), (378, 798)], (558, 450), SPOTS["deadrail"])


# ---------------------------------------------------------------- Fort Despair (Minimap 640 px), Start unten links / oben rechts
def fortdespair():
    m = Map((0, 640, 0, 640))
    th = THEMES["o_wueste"]
    t = gel_defs(th) + f'<rect width="{S}" height="{S}" fill="{th["ground"]}"/>'
    t += g_hill(m, 300, 330, 210, 190, th, 1).replace(th["hill"][0], th["ground2"])
    # Felsen und Berge (nicht befahrbar)
    for poly in ([(40, 15), (270, 20), (275, 55), (150, 60), (45, 50)], [(290, 25), (370, 30), (360, 75), (300, 70)],
                 [(470, 50), (570, 30), (620, 60), (640, 70), (640, 250), (600, 250), (585, 180), (590, 100), (520, 70)],
                 [(0, 110), (45, 115), (35, 250), (50, 380), (0, 385)],
                 [(290, 525), (330, 505), (420, 485), (470, 425), (500, 340), (560, 330), (600, 255), (640, 250), (640, 640), (300, 640)],
                 [(0, 525), (60, 530), (150, 560), (260, 560), (295, 640), (0, 640)]):
        t += g_poly_hill(m, poly, th, 3) + g_rocks(m, poly, th, 6, int(poly[0][0]) + 3)
    # Ringweg und Querwege
    t += g_road(m, [(80, 200), (110, 95), (250, 80), (420, 90), (540, 135), (575, 220), (555, 300), (500, 330)], th, 12)
    t += g_road(m, [(80, 200), (65, 350), (95, 470), (170, 530), (290, 545)], th, 12)
    t += g_road(m, [(250, 80), (250, 245), (300, 320), (330, 420), (300, 520)], th, 10)
    t += g_road(m, [(80, 260), (200, 270), (300, 320), (420, 300), (540, 240)], th, 10)
    # Festungsmauern im Südosten mit Turm
    wall = [(300, 568), (390, 545), (505, 532), (577, 372), (590, 360)]
    t += m.line(wall, "#2a2219", 34, op=.7) + m.line(wall, "#d9c3a0", 22) + m.line(wall, "#a8916c", 4)
    a, b = m.p(510, 540)
    t += f'<g filter="url(#sh)"><circle cx="{a:.0f}" cy="{b:.0f}" r="20" fill="#c9a77a" stroke="#7c6748" stroke-width="3"/></g>'
    t += text(*m.p(480, 590), "Burg", 28, COL["text"])
    # Mauerreste und Gebäude
    for pts in ([(460, 220), (480, 250), (500, 280)], [(470, 220), (488, 235)], [(360, 310), (360, 330), (390, 330)],
                [(410, 310), (470, 360)], [(300, 375), (300, 395), (330, 395)], [(300, 410), (350, 460)], [(195, 430), (225, 490)],
                [(215, 425), (250, 485)], [(140, 130), (150, 150)]):
        t += m.line(pts, "#a08a66", 9)
    for h in [(95, 150, 125, 180), (165, 100, 190, 122), (210, 100, 232, 120), (205, 195, 235, 215), (95, 260, 120, 285),
              (240, 330, 262, 352), (255, 390, 278, 412), (325, 245, 350, 268), (375, 255, 400, 280), (385, 400, 415, 430),
              (355, 435, 380, 455), (390, 450, 412, 470), (435, 400, 460, 420), (115, 440, 135, 460), (98, 385, 118, 410),
              (310, 100, 330, 112), (390, 100, 440, 110), (490, 150, 505, 170)]:
        t += g_block(m, *h, roof="#a08a66", ridge="#6e5a3e", flat=True)
    for poly in ([(275, 290), (330, 280), (338, 340), (292, 352)], [(320, 190), (405, 200), (392, 218), (330, 212)],
                 [(150, 330), (185, 300), (205, 315), (180, 345), (200, 395), (180, 400)]):
        t += f'<polygon points="{m.pts(poly)}" fill="#b49c76" stroke="#7c6748" stroke-width="3" filter="url(#sh)"/>'
    t += g_bushes(m, [(90, 330), (130, 210), (420, 150), (520, 200), (200, 470), (350, 500), (450, 300), (160, 420), (280, 160)], th, 23)
    t += text(*m.p(160, 75), "Hütten", 26, COL["text"]) + text(*m.p(370, 375), "Mitte", 26, COL["text"])
    build2("fortdespair", m, t, [(510, 115)], [(110, 510)], (250, 245), SPOTS["fortdespair"])


# ---------------------------------------------------------------- Stil 2: näher am Original, mehrere nummerierte Positionen je Typ
ORIG = {"grass": "#556f3a", "grass2": "#647f43", "field": "#7c8f4a", "sand": "#c8b27a", "water": "#5f8590", "water_s": "#7fa3a8",
        "road": "#c9b98d", "road_s": "#8d7e57", "roof": "#b4552f", "roof_s": "#7a3519", "rock": "#9a9786", "rock_s": "#6a6758",
        "cliff": "#7d7a63", "forest": "#2f4a26", "tree": "#3d5e2f", "tree_s": "#24381c"}


def o_poly(m, pts, fill, stroke=None, w=3, op=1):
    st = f'stroke="{stroke}" stroke-width="{w}" stroke-linejoin="round"' if stroke else 'stroke="none"'
    return f'<polygon points="{m.pts(pts)}" fill="{fill}" {st} opacity="{op}"/>'


def o_road(m, pts, w=14):
    return m.line(pts, ORIG["road_s"], w + 6, op=.8) + m.line(pts, ORIG["road"], w)


def o_rockfield(m, pts, n, seed, rmin=7, rmax=16):
    rnd = random.Random(seed)
    xs = [x for x, _ in pts]; ys = [y for _, y in pts]
    out, tries = "", 0
    while n and tries < 5000:
        tries += 1
        q = (rnd.uniform(min(xs), max(xs)), rnd.uniform(min(ys), max(ys)))
        if not _inside(q, pts):
            continue
        a, b = m.p(*q)
        r = rnd.uniform(rmin, rmax)
        out += (f'<ellipse cx="{a+3:.0f}" cy="{b+4:.0f}" rx="{r:.0f}" ry="{r*.75:.0f}" fill="#000" opacity=".25"/>'
                f'<ellipse cx="{a:.0f}" cy="{b:.0f}" rx="{r:.0f}" ry="{r*.75:.0f}" fill="{ORIG["rock"]}" stroke="{ORIG["rock_s"]}" stroke-width="2"/>')
        n -= 1
    return out


def o_forest(m, pts, seed, density=1.0):
    out = o_poly(m, pts, ORIG["forest"])
    rnd = random.Random(seed)
    xs = [x for x, _ in pts]; ys = [y for _, y in pts]
    for _ in range(int((max(xs) - min(xs)) * (max(ys) - min(ys)) / 700 * density)):
        q = (rnd.uniform(min(xs), max(xs)), rnd.uniform(min(ys), max(ys)))
        if _inside(q, pts):
            a, b = m.p(*q)
            out += f'<circle cx="{a:.0f}" cy="{b:.0f}" r="{rnd.uniform(9, 15):.0f}" fill="{ORIG["tree"]}" stroke="{ORIG["tree_s"]}" stroke-width="2"/>'
    return out


def o_house(m, x, y, rot=0, w=28, h=20):
    a, b = m.p(x, y)
    return (f'<g transform="translate({a:.0f},{b:.0f}) rotate({rot})"><rect x="{-w/2+3:.0f}" y="{-h/2+4:.0f}" width="{w}" height="{h}" fill="#000" opacity=".3"/>'
            f'<rect x="{-w/2:.0f}" y="{-h/2:.0f}" width="{w}" height="{h}" rx="2" fill="{ORIG["roof"]}" stroke="{ORIG["roof_s"]}" stroke-width="2"/>'
            f'<line x1="{-w/2+3:.0f}" y1="0" x2="{w/2-3:.0f}" y2="0" stroke="{ORIG["roof_s"]}" stroke-width="2"/></g>')


def nmarker(m, x, y, cls, n):
    a, b = m.p(x, y)
    return (f'<g transform="translate({a:.0f},{b:.0f})"><circle r="25" fill="{CLS[cls]}" stroke="#0e1627" stroke-width="4"/>'
            f'<text y="9" font-size="24" font-weight="800" text-anchor="middle" fill="#0e1627">{cls}{n}</text></g>')


# Klassen-Symbole wie im Spiel: Leichte = Raute, Mittlere = Raute mit 1 Spalt, Schwere = Raute mit 2 Spalten,
# Jagdpanzer = Dreieck mit Spitze nach unten. Eigene grün, Gegner rot.


def icon_shapes(cls, r):
    """Gibt Polygone (Punktlisten) des Klassen-Symbols um (0,0) zurück."""
    if cls == "J":
        return [[(-r, -0.72 * r), (r, -0.72 * r), (0, 0.95 * r)]]
    cuts = {"L": [], "M": [0.0], "S": [-r / 3, r / 3]}[cls]
    g = r * 0.18  # Spaltbreite (in u-Koordinaten)
    edges = [-r] + [c for cut in cuts for c in (cut - g / 2, cut + g / 2)] + [r]
    polys = []
    for u0, u1 in zip(edges[::2], edges[1::2]):
        # Raute = |u|,|v| <= r mit u = x + y, v = x - y; Band u0..u1
        polys.append([((u + v) / 2, (u - v) / 2) for u, v in ((u0, -r), (u0, r), (u1, r), (u1, -r))])
    return polys


def icon(cls, col, r=28, stroke=4):
    return "".join(f'<polygon points="{" ".join(f"{x:.1f},{y:.1f}" for x, y in poly)}" fill="{col}" stroke="#0e1627" '
                   f'stroke-width="{stroke}" stroke-linejoin="round" paint-order="stroke"/>' for poly in icon_shapes(cls, r))


def cmarker(m, x, y, cls, n, col):
    a, b = m.p(x, y)
    num = ""
    if n:
        num = (f'<text x="20" y="30" font-size="26" font-weight="800" fill="#fff" paint-order="stroke" '
               f'stroke="#0e1627" stroke-width="6">{n}</text>')
    return f'<g transform="translate({a:.0f},{b:.0f})">{icon(cls, col)}{num}</g>'


def smooth(pts):
    """Weicher Pfad (Catmull-Rom als Bezier) durch die Punkte."""
    if len(pts) < 3:
        return "M" + " L".join(f"{x:.0f},{y:.0f}" for x, y in pts)
    d = f"M{pts[0][0]:.0f},{pts[0][1]:.0f}"
    for i in range(len(pts) - 1):
        p0 = pts[max(i - 1, 0)]
        p1, p2 = pts[i], pts[i + 1]
        p3 = pts[min(i + 2, len(pts) - 1)]
        c1 = (p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6)
        c2 = (p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6)
        d += f" C{c1[0]:.0f},{c1[1]:.0f} {c2[0]:.0f},{c2[1]:.0f} {p2[0]:.0f},{p2[1]:.0f}"
    return d


def walk(m, start, via, end, col):
    pts = [m.p(*q) for q in [start] + list(via) + [end]]
    d = smooth(pts)
    return (f'<path d="{d}" fill="none" stroke="#0e1627" stroke-width="10" stroke-linecap="round" opacity=".55"/>'
            f'<path d="{d}" fill="none" stroke="{col}" stroke-width="5" stroke-linecap="round" stroke-dasharray="14 9" opacity=".95"/>')


def icon_html(cls, col=None):
    """Kleines Symbol für die Listen in karten.html."""
    return f'<svg class="cls-ic" viewBox="-30 -30 60 60" aria-hidden="true">{icon(cls, col or GREEN, 27, 5)}</svg>'


CLS_NAME = {"S": "Schwerer", "M": "Mittlerer", "J": "Jagdpanzer", "L": "Leichter"}


WAYS = {}  # WAYS[karte][seite][code] = Zwischenpunkte (Bildpixel) vom Start zur Stelle


def build2(name, m, terrain, bases_top, bases_bottom, cap_xy, spots, sides=("unten", "oben"), keep=""):
    """spots = {"unten": [(code, (x, y), text, Laufweg), ...], "oben": [...]}: alle sinnvollen Positionen je Typ.
    Zeichnet je Startseite ein Bild für Begegnung (<name>-<seite>.svg, Basis cap_xy) und, wenn die Basen belegt sind,
    eines für Herrschaft (<name>-h-<seite>.svg, Punkte aus karten_herrschaft.py).
    Gibt es img/karten/orig/<name>.jpg (Originalbild von Wargaming), ersetzt es die eigene Skizze; für Herrschaft geht
    orig/<name>-h.jpg vor. keep gehört nur zur Skizze. Die Übersicht nimmt orig/<name>-mini.jpg, sonst <name>-mini.svg."""
    bg = orig_bg(name)
    if not bg:
        terrain += keep
        save(f"{name}-mini", terrain + (cap(m, *cap_xy) if cap_xy else ""))  # Miniaturbild für die Übersicht
    _draw_sides(name, m, bg or terrain, bases_top, bases_bottom, cap(m, *cap_xy) if cap_xy else "", spots, sides, WAYS.get(name, {}))
    if name in herr.PUNKTE:
        points = "".join(h_point(x, y, letter) for letter, (x, y) in herr.PUNKTE[name].items())
        H_SPOTS[name] = h_spots(name, m, spots)
        _draw_sides(f"{name}-h", m, orig_bg(f"{name}-h") or bg or terrain, bases_top, bases_bottom, points, H_SPOTS[name], sides, {})


H_SPOTS = {}  # wie SPOTS, für Herrschaft; füllt build2


def h_point(x, y, letter):
    """Basis in Herrschaft (Koordinaten 0..1000)."""
    return (f'<circle cx="{x}" cy="{y}" r="44" fill="#0e1627" fill-opacity=".95" stroke="#e7ecf5" stroke-width="5"/>'
            + text(x, y + 14, letter, 40, COL["text"]))


def h_spots(name, m, spots):
    """Löst die Einträge aus karten_herrschaft.STELLEN auf und nummeriert je Panzertyp neu."""
    out = {}
    for side, entries in herr.STELLEN[name].items():
        known = {sp[0]: sp for sp in spots[side]}
        ways = WAYS.get(name, {}).get(side, {})
        n, out[side] = {}, []
        for e in entries:
            if e[0][0] == "=":
                sp = known[e[0][1:]]
                cls, pos, letter = sp[0][0], sp[1], e[1]
                txt = e[2] if len(e) > 2 else sp[2]
                via = sp[3] if len(sp) > 3 else ways.get(sp[0])
            else:
                cls, letter, txt = e[0], e[2], e[3]
                pos, via = m.inv(*e[1]), [m.inv(*q) for q in e[4]]
            n[cls] = n.get(cls, 0) + 1
            out[side].append((f"{cls}{n[cls]}", pos, f"<b>Basis {letter}:</b> {txt}", via))
    return out


def _draw_sides(name, m, terrain, bases_top, bases_bottom, goals, spots, sides, all_ways):
    """goals = fertiges SVG der Basis bzw. der Punkte A bis D."""
    for side in sides:
        b = terrain
        for x, y in bases_top:
            b += base(m, x, y, own=(side == sides[1]))
        for x, y in bases_bottom:
            b += base(m, x, y, own=(side == sides[0]))
        other = sides[1] if side == sides[0] else sides[0]
        own_bases = bases_bottom if side == sides[0] else bases_top
        # Gegner: wo die andere Seite ihre Positionen hat (rot, ohne Nummer). Liegt eine eigene Stelle direkt daneben,
        # rückt das Gegner-Symbol ein Stück Richtung Gegner-Start, damit beide sichtbar bleiben.
        en_bases = bases_top if side == sides[0] else bases_bottom
        ex = sum(q[0] for q in en_bases) / len(en_bases)
        ey = sum(q[1] for q in en_bases) / len(en_bases)
        own_xy = [m.p(*sp[1]) for sp in spots[side]]
        for sp in spots.get(other, []):
            a, c = m.p(*sp[1])
            if any((a - o[0]) ** 2 + (c - o[1]) ** 2 < 55 ** 2 for o in own_xy):
                ea, ec = m.p(ex, ey)
                dl = max(((ea - a) ** 2 + (ec - c) ** 2) ** .5, 1)
                a, c = a + (ea - a) / dl * 55, c + (ec - c) / dl * 55
            b += f'<g transform="translate({a:.0f},{c:.0f})">{icon(sp[0][0], RED)}</g>'
        # eigene Laufwege vom nächsten eigenen Start
        ways = all_ways.get(side, {})
        for sp in spots[side]:
            via = sp[3] if len(sp) > 3 else ways.get(sp[0])
            if via is None:
                continue  # noch kein Laufweg eingetragen
            (x, y) = sp[1]
            first = via[0] if via else (x, y)
            st = min(own_bases, key=lambda q: (q[0] - first[0]) ** 2 + (q[1] - first[1]) ** 2)
            b += walk(m, st, via, (x, y), GREEN)
        b += goals  # über den Laufwegen, unter den Symbolen
        for cls in "JMSL":
            for sp in spots[side]:
                if sp[0][0] == cls:
                    b += cmarker(m, *sp[1], cls, sp[0][1:], GREEN)
        save(f"{name}-{side}", b)


def mine():
    """Mines, nah am Original (Screenshot 996 px)."""
    m = Map((120, 890, 80, 900))
    t = gel_defs(THEMES["gras"]) + f'<rect width="{S}" height="{S}" fill="{ORIG["grass"]}"/>'
    # Wasser mit Strand
    water = [(-50, -50), (150, -50), (150, 30), (130, 90), (150, 180), (210, 230), (260, 270), (300, 300), (330, 330), (300, 345), (275, 390),
             (290, 430), (300, 520), (290, 545), (300, 600), (330, 645), (305, 700), (320, 760), (340, 840), (330, 900), (360, 1050), (-50, 1050)]
    t += o_poly(m, water, ORIG["sand"], ORIG["sand"], 30) + o_poly(m, water, ORIG["water"], ORIG["water_s"], 3)
    # Inseln (Leuchtturm-Insel im Norden, zweite Insel im Süden)
    for isl in ([(40, 290), (90, 280), (170, 300), (220, 330), (235, 420), (220, 500), (215, 590), (190, 640), (130, 650), (70, 620), (40, 540), (30, 430)],
                [(110, 690), (170, 670), (230, 690), (260, 760), (290, 860), (260, 960), (170, 1000), (90, 930), (80, 820), (130, 780)],
                [(10, 30), (70, 15), (95, 50), (80, 90), (20, 100)]):
        t += o_poly(m, isl, ORIG["sand"], ORIG["sand"], 18) + o_poly(m, isl, ORIG["grass2"]) + o_rockfield(m, isl, 12, int(isl[0][0]), 6, 13)
    a, b = m.p(150, 330)
    t += f'<g transform="translate({a:.0f},{b:.0f})"><rect x="-7" y="-26" width="14" height="30" fill="#e8e2d0" stroke="#5a5040" stroke-width="2"/><circle cy="-30" r="7" fill="#f3d36b"/></g>'
    t += text(a + 16, b + 8, "Leuchtturm", 22, COL["text"], anchor="start")
    # Felsrücken und Berge
    for poly, n in (([(300, 320), (360, 310), (390, 350), (395, 430), (370, 520), (385, 600), (350, 640), (310, 610), (300, 520), (330, 450), (310, 380)], 26),
                    ([(130, 40), (200, 25), (450, 30), (440, 170), (380, 160), (330, 120), (260, 110), (200, 140), (150, 120)], 30),
                    ([(380, 770), (440, 780), (445, 900), (390, 905)], 10)):
        t += o_poly(m, poly, ORIG["cliff"], ORIG["rock_s"], 3) + o_rockfield(m, poly, n, n)
    # Wald und Steilhänge im Osten und Süden
    t += o_forest(m, [(560, -20), (1020, -20), (1020, 420), (900, 410), (880, 330), (760, 260), (640, 160), (570, 80)], 1)
    t += o_forest(m, [(1020, 470), (760, 560), (740, 700), (780, 800), (800, 1020), (1020, 1020)], 2)
    t += o_forest(m, [(440, 880), (700, 870), (730, 1020), (430, 1020)], 3)
    # Felder beim Dorf
    for x0, y0, x1, y1 in [(440, 320, 500, 360), (520, 300, 580, 345), (640, 500, 700, 560), (600, 450, 650, 490)]:
        t += o_poly(m, [(x0, y0), (x1, y0), (x1, y1), (x0, y1)], ORIG["field"], "#5d6d36", 2)
        for k in range(x0 + 8, x1, 10):
            t += m.line([(k, y0 + 3), (k, y1 - 3)], "#6b7b3d", 3)
    # Hügel: Kuppe mit Felsring
    a, b = m.p(545, 470)
    sx, sy = S / (m.x1 - m.x0), S / (m.y1 - m.y0)
    t += f'<ellipse cx="{a:.0f}" cy="{b:.0f}" rx="{135*sx:.0f}" ry="{140*sy:.0f}" fill="{ORIG["grass2"]}" stroke="#4a6232" stroke-width="3"/>'
    t += f'<ellipse cx="{a:.0f}" cy="{b:.0f}" rx="{70*sx:.0f}" ry="{72*sy:.0f}" fill="#6f8a4a" stroke="#4a6232" stroke-width="3"/>'
    import math
    ring = [(545 + 100 * math.cos(k / 9), 470 + 105 * math.sin(k / 9)) for k in range(0, 57, 3)]
    for i, (x, y) in enumerate(ring):
        if 30 < i * 3 < 40:  # Lücke im Felsring nach Süden (Aufgang)
            continue
        t += o_rockfield(m, [(x - 14, y - 14), (x + 14, y - 14), (x + 14, y + 14), (x - 14, y + 14)], 2, i, 9, 15)
    t += o_rockfield(m, [(515, 455), (560, 455), (560, 500), (515, 500)], 5, 77, 10, 18)
    # Wege
    t += o_road(m, [(550, -20), (500, 180), (470, 250), (430, 330), (410, 450), (425, 640), (470, 700), (520, 800), (580, 1020)])
    t += o_road(m, [(150, 20), (250, 150), (330, 195), (480, 215), (620, 295), (760, 385), (1020, 370)])
    t += o_road(m, [(760, 385), (700, 500), (640, 600), (610, 640), (460, 650)], 12)
    t += o_road(m, [(620, 610), (680, 760), (750, 890), (770, 1020)], 12)
    t += o_road(m, [(300, 300), (380, 285), (430, 330)], 10)
    # Häuser
    for x, y, r in [(478, 115, 10), (520, 150, -20), (480, 165, 15), (515, 200, 30), (560, 220, 0), (455, 245, 20), (500, 250, -10),
                    (355, 218, 0), (635, 295, 30), (665, 330, 25), (690, 350, 30), (720, 355, 20), (770, 330, 0), (725, 400, 30),
                    (690, 380, -20), (632, 372, 30), (750, 455, 0), (690, 480, 90), (830, 402, 0), (680, 555, 30), (700, 600, 20),
                    (650, 635, 30), (490, 710, 0), (525, 705, 10), (735, 830, 90), (680, 880, 0), (750, 895, 90)]:
        t += o_house(m, x, y, r)
    t += text(*m.p(545, 485), "Hügel", 30, COL["text"]) + text(*m.p(720, 290), "Dorf", 30, COL["text"])
    build2("mine", m, t, [(305, 220), (580, 170)], [(568, 838), (678, 730)], (785, 390), SPOTS["mine"])


# ---------------------------------------------------------------- Flüsse als Band aus einer Mittellinie
def river_poly(pts, w):
    """Macht aus einer Mittellinie ein Wasserband mit Breite w (Bildpixel), w darf eine Liste je Punkt sein."""
    import math
    ws = w if isinstance(w, list) else [w] * len(pts)
    left, right = [], []
    for i, (x, y) in enumerate(pts):
        x0, y0 = pts[max(i - 1, 0)]
        x1, y1 = pts[min(i + 1, len(pts) - 1)]
        dx, dy = x1 - x0, y1 - y0
        n = math.hypot(dx, dy) or 1
        nx, ny = -dy / n * ws[i] / 2, dx / n * ws[i] / 2
        left.append((x + nx, y + ny)); right.append((x - nx, y - ny))
    return left + right[::-1]


def o_bridge(m, x0, y0, x1, y1, w=26):
    return m.line([(x0, y0), (x1, y1)], "#2a2219", w + 10, op=.6) + m.line([(x0, y0), (x1, y1)], "#ddd3c0", w) + m.line([(x0, y0), (x1, y1)], "#a89a80", 3)


FC_U = [
 ("S1", (820, 600), "Südlich der Brücke im Osten: hinter Häusern und Felsen anwinkeln und die Brücke halten. Hier kämpfen meist die Schweren."),
 ("S2", (715, 610), "Felsen westlich der Brücke: hull-down, Gegner auf und an der Brücke beschießen."),
 ("S3", (835, 470), "Über die Brücke vorstoßen: nur mit dem ganzen Team. Allein wirst du zerstört. Sind die Gegner verteilt, schnell hinüber."),
 ("M1", (650, 650), "Busch auf der Anhöhe östlich des Flusses: unvorsichtige Gegner überraschen, aber nicht zu lange stehen bleiben."),
 ("M2", (430, 600), "Über den Fluss zur Stadt mit der Basis: von dort die Schweren an der Brücke von der Seite beschießen."),
 ("M3", (560, 300), "Zangenangriff am Ende: über den Fluss im Norden und die Gegner hull-down aus der Flanke beschießen, während die Schweren über die Brücke drücken."),
 ("J1", (905, 690), "Hinter Felsen südöstlich der Brücke: Schwere an der Brücke beschießen. Weg, bevor Flanker kommen."),
 ("J2", (300, 745), "Anhöhe im Südwesten: deckt den schmalen Südweg zur Stadt ab."),
 ("L1", (470, 560), "Büsche neben den runden Tanks in der Mitte (Südseite): Gegner aufdecken, die über die Brücke wollen."),
 ("L2", (470, 395), "Büsche bei den Tanks im Norden der Mitte: aufdecken und zurück. Die Mitte allein halten lohnt nicht, sie ist von Osten offen."),
]
FC_O = [
 ("S1", (820, 440), "Nördlich der Brücke im Osten: hinter Häusern und Felsen anwinkeln und die Brücke halten. Hier kämpfen meist die Schweren."),
 ("S2", (715, 440), "Felsen westlich der Brücke: hull-down, Gegner auf und an der Brücke beschießen."),
 ("S3", (835, 590), "Über die Brücke vorstoßen: nur mit dem ganzen Team. Allein wirst du zerstört. Sind die Gegner verteilt, schnell hinüber."),
 ("M1", (655, 360), "Busch auf der Anhöhe östlich des Flusses: unvorsichtige Gegner überraschen, aber nicht zu lange stehen bleiben."),
 ("M2", (430, 470), "Über den Fluss zur Stadt mit der Basis: von dort die Schweren an der Brücke von der Seite beschießen."),
 ("M3", (620, 740), "Zangenangriff am Ende: über den Fluss im Süden und die Gegner hull-down aus der Flanke beschießen, während die Schweren über die Brücke drücken."),
 ("J1", (905, 330), "Hinter Felsen nordöstlich der Brücke: Schwere an der Brücke beschießen. Weg, bevor Flanker kommen."),
 ("J2", (250, 270), "Anhöhe im Nordwesten: deckt den Nordweg zur Stadt ab."),
 ("L1", (470, 395), "Büsche neben den runden Tanks in der Mitte (Nordseite): Gegner aufdecken, die über die Brücke wollen."),
 ("L2", (470, 560), "Büsche bei den Tanks im Süden der Mitte: aufdecken und zurück. Die Mitte allein halten lohnt nicht, sie ist von Osten offen."),
]
SPOTS["fallscreek"] = {"unten": FC_U, "oben": FC_O}

CA_U = [
 ("S1", (700, 560), "Untere Ostroute: hier die meisten Schweren. Vorrücken und die Front räumen."),
 ("S2", (790, 430), "Obere Ostroute auf dem Berg: halten und auf den Kirchhügel achten, von dort schießen Scharfschützen."),
 ("S3", (560, 600), "Häuserbogen der Stadt: Häuser als Deckung, mehrere Stellen zum hull-down nutzen."),
 ("M1", (270, 650), "Unter dem Hang des Kirchhügels: anhalten, Gegner aufdecken und in die Flanke fahren."),
 ("M2", (320, 520), "Kirchhügel: erst hoch, wenn die Gegner in der Nähe weg sind. Versteckt auf Gegner schießen, die über die Brücke fahren."),
 ("J1", (105, 575), "Büsche am Haus im Westen: Gegner-Schwere beschießen. Weg, bevor Flanker kommen."),
 ("J2", (420, 775), "Anhöhe über dem eigenen Start: Blick auf die Stadt. Ohne Ziel die Stelle wechseln."),
 ("L1", (250, 470), "Kirchhügel: zuerst die schnellen Gegner dort bekämpfen."),
 ("L2", (790, 680), "Aufklärungsberg im Südosten: Gegner auf der Ostroute aufdecken."),
]
CA_O = [
 ("S1", (690, 330), "Untere Ostroute: hier die meisten Schweren. Vorrücken und die Front räumen."),
 ("S2", (800, 260), "Obere Ostroute auf dem Berg: halten und auf den Kirchhügel achten, von dort schießen Scharfschützen."),
 ("S3", (520, 330), "Häuserbogen der Stadt: Häuser als Deckung, mehrere Stellen zum hull-down nutzen."),
 ("M1", (590, 420), "Richtung Kreis vorfahren, dann vom Fluss aus Gegner-Schwere und Jagdpanzer am Ostberg aufdecken und beschießen."),
 ("M2", (300, 430), "Danach den Kirchhügel umkämpfen: vom Kirchgarten in die Flanke."),
 ("J1", (370, 150), "Anhöhe über der eigenen Basis: Gegner-Schwere beschießen. Ohne Ziel die Stelle wechseln."),
 ("J2", (450, 420), "Hausrückseiten nahe dem Kreis: kurz schießen, weg, bevor Flanker kommen."),
 ("L1", (250, 470), "Kirchhügel: zuerst die schnellen Gegner dort bekämpfen."),
 ("L2", (560, 250), "Mit Abstand zur Mitte: Gegner-Schwere aufdecken, die über die Ostseite drücken."),
]
SPOTS["castilla"] = {"unten": CA_U, "oben": CA_O}


# ---------------------------------------------------------------- Falls Creek (Draufsicht 974 px), Starts beide im Osten: oben / unten
def fallscreek():
    m = Map((0, 974, 0, 974))
    th = THEMES["o_gras"]
    t = gel_defs(th) + f'<rect width="{S}" height="{S}" fill="{th["ground"]}"/>'
    # Heide im Südwesten (rötlich)
    t += o_poly(m, [(0, 600), (260, 640), (420, 700), (520, 820), (700, 860), (974, 820), (974, 974), (0, 974)], "#6f6a3c", op=.7)
    # Wege
    for pts, w in (([(170, 200), (300, 160), (470, 150), (600, 140), (800, 160), (845, 110)], 12),
                   ([(230, 85), (480, 95), (845, 105)], 10),
                   ([(170, 200), (130, 330), (100, 480), (110, 620), (160, 700), (260, 760), (380, 800), (520, 800), (640, 790), (730, 770), (820, 720)], 12),
                   ([(800, 160), (810, 300), (835, 450), (835, 530), (820, 620), (790, 700), (730, 770)], 12),
                   ([(300, 160), (300, 290), (330, 380), (400, 460), (480, 560), (500, 650), (520, 760)], 10),
                   ([(600, 140), (620, 300), (680, 340), (760, 360), (810, 300)], 10),
                   ([(110, 480), (230, 470), (330, 470), (400, 460)], 10),
                   ([(620, 560), (700, 520), (780, 600), (835, 530)], 10)):
        t += g_road(m, pts, th, w)
    # Fluss: von Norden im Bogen nach Süden bis zum Teich, Arm nach Osten, Bucht im Osten
    river = [(340, 245), (400, 232), (470, 238), (535, 265), (572, 310), (585, 380), (582, 450), (592, 510), (580, 570), (560, 630), (548, 690), (515, 742), (470, 765), (430, 768)]
    t += g_water(m, river_poly(river, [16, 20, 22, 24, 24, 26, 26, 28, 28, 26, 24, 24, 22, 20]), th)
    t += g_water(m, [(355, 725), (420, 720), (440, 750), (420, 775), (370, 775), (350, 755)], th)
    t += g_water(m, river_poly([(592, 515), (630, 512), (670, 512)], [20, 16, 10]), th)
    t += g_water(m, [(815, 502), (900, 495), (974, 490), (974, 560), (900, 552), (815, 545)], th)
    t += o_bridge(m, 836, 482, 836, 565, 34)
    # Bäume und Felsen (runde Baumgruppen wie im Original)
    trees = [(125, 150), (175, 170), (85, 210), (130, 270), (65, 400), (125, 405), (70, 555), (130, 590), (285, 705), (135, 740), (60, 795),
             (265, 805), (345, 880), (180, 905), (435, 625), (465, 385), (405, 315), (530, 450), (560, 510), (620, 570), (610, 180), (655, 125),
             (665, 345), (720, 395), (760, 455), (725, 510), (870, 330), (870, 470), (900, 600), (725, 620), (700, 690), (650, 760), (760, 760),
             (825, 705), (890, 735), (470, 845), (690, 870), (740, 905), (610, 55), (60, 290), (500, 580)]
    for i, (x, y) in enumerate(trees):
        t += g_boulder(m, x, y, 18, 16, (i * 41) % 90)
    t += g_bushes(m, [(300, 760), (650, 650), (720, 600), (900, 690), (840, 610), (470, 560), (470, 400), (560, 300), (860, 380),
                      (720, 440), (250, 270), (200, 560), (600, 740)], th, 31)
    # Stadt mit der Basis (Industriebauten) und Häuser im Osten
    for h in [(345, 385, 395, 455), (215, 460, 245, 525), (283, 470, 333, 505), (268, 535, 320, 560), (345, 522, 395, 600), (245, 395, 300, 420),
              (265, 280, 290, 310), (500, 335, 520, 358), (540, 358, 565, 405), (760, 338, 790, 380), (840, 330, 860, 368), (850, 358, 890, 390),
              (785, 607, 815, 645), (575, 620, 600, 645), (490, 640, 512, 665), (200, 8, 260, 25), (190, 45, 212, 65), (205, 100, 240, 125),
              (210, 128, 248, 158), (480, 95, 505, 110), (838, 95, 862, 112), (138, 778, 156, 810), (560, 862, 630, 900), (820, 290, 840, 330)]:
        t += g_block(m, *h, roof=random.Random(h[0] + h[1]).choice(["#8a5a43", "#6e6a72", "#7a6a55"]), ridge="#4e3328")
    # runde Tanks in der Mitte
    for x, y in [(455, 440), (440, 555)]:
        a, b = m.p(x, y)
        t += f'<g filter="url(#sh)"><circle cx="{a:.0f}" cy="{b:.0f}" r="15" fill="#a3856a" stroke="#6e5640" stroke-width="3"/><circle cx="{a:.0f}" cy="{b:.0f}" r="5" fill="#6e5640"/></g>'
    t += text(*m.p(250, 610), "Stadt", 30, COL["text"]) + text(*m.p(895, 588), "Brücke", 26, COL["text"])
    t += text(*m.p(505, 495), "Mitte", 26, COL["text"]) + text(*m.p(470, 300), "Fluss", 22, COL["text"])
    build2("fallscreek", m, t, [(502, 156), (780, 136)], [(657, 828), (842, 838)], (390, 477), SPOTS["fallscreek"])


# ---------------------------------------------------------------- Castilla (Draufsicht 922 px, Spielfeld 62..858 / 82..858), Start oben / unten
def castilla():
    m = Map((62, 858, 82, 858))
    th = THEMES["o_gras"]
    t = gel_defs(th) + f'<rect width="{S}" height="{S}" fill="{th["ground"]}"/>'
    # Felshänge (grau) entlang der Flüsse und Berge im Osten
    for poly in ([(60, 160), (330, 150), (560, 175), (650, 250), (620, 300), (540, 240), (420, 215), (300, 210), (180, 215), (60, 230)],
                 [(150, 380), (300, 390), (380, 460), (410, 560), (420, 680), (380, 820), (330, 820), (350, 700), (360, 560), (320, 450), (220, 420), (150, 420)],
                 [(650, 330), (720, 380), (720, 560), (660, 600), (640, 560), (680, 470), (650, 380)],
                 [(740, 160), (858, 150), (858, 650), (800, 640), (760, 520), (790, 400), (740, 300)],
                 [(140, 620), (260, 640), (330, 700), (300, 760), (180, 740), (120, 690)]):
        t += o_poly(m, poly, "#8d8f80", "#6c6e60", 2, .85) + o_rockfield(m, poly, 14, int(poly[0][0] + poly[0][1]), 6, 12)
    # Wege
    for pts, w in (([(240, 0), (200, 140), (170, 260), (130, 380), (110, 470), (95, 600), (80, 760), (70, 900)], 12),
                   ([(240, 90), (420, 95), (560, 100), (660, 115), (740, 160), (790, 260)], 12),
                   ([(170, 280), (300, 290), (420, 330), (520, 390), (560, 470), (540, 560), (480, 600), (410, 620)], 12),
                   ([(110, 470), (220, 520), (300, 560), (410, 620), (460, 650), (560, 600), (620, 560)], 10),
                   ([(110, 780), (300, 790), (450, 800), (600, 790), (680, 760), (740, 780), (850, 720)], 12),
                   ([(600, 560), (660, 640), (690, 700), (680, 760)], 10),
                   ([(740, 160), (780, 300), (800, 450), (820, 600), (850, 720)], 10)):
        t += g_road(m, pts, th, w)
    # Flüsse mit drei Brücken
    north = [(0, 235), (60, 225), (180, 208), (320, 200), (430, 205), (530, 235), (600, 292)]
    t += g_water(m, river_poly(north, [40, 34, 30, 30, 26, 22, 18]), th)
    west = [(0, 330), (80, 350), (145, 360), (250, 375), (330, 405), (380, 455), (400, 520), (398, 600), (405, 660), (385, 760), (350, 870)]
    t += g_water(m, river_poly(west, [40, 40, 36, 34, 34, 32, 30, 28, 26, 30, 32]), th)
    t += g_water(m, river_poly([(645, 340), (680, 390), (690, 460), (680, 540)], [16, 18, 18, 14]), th)
    t += g_water(m, river_poly([(500, 700), (560, 660), (605, 630)], [14, 16, 12]), th)
    t += o_bridge(m, 185, 180, 182, 232, 28) + o_bridge(m, 130, 335, 140, 385, 28) + o_bridge(m, 375, 625, 440, 610, 28)
    # Kirchhügel mit Kloster im Westen
    t += g_hill(m, 285, 535, 110, 95, th, 3)
    t += m.line([(300, 450), (335, 465), (360, 500), (370, 545), (360, 585)], "#e6d79a", 16) + m.line([(300, 450), (335, 465), (360, 500), (370, 545), (360, 585)], "#a8975c", 3)
    t += g_block(m, 275, 505, 330, 545, roof="#c77a45", ridge="#8a4f2a") + g_block(m, 225, 500, 255, 525, roof="#c77a45", ridge="#8a4f2a")
    t += g_block(m, 215, 565, 245, 590, roof="#c77a45", ridge="#8a4f2a") + g_block(m, 248, 583, 275, 605, roof="#c77a45", ridge="#8a4f2a")
    # Stadt im Bogen, Platz in der Mitte
    a, b = m.p(495, 480)
    t += f'<circle cx="{a:.0f}" cy="{b:.0f}" r="70" fill="#d6c38f" opacity=".75"/>'
    rnd = random.Random(5)
    for x, y in [(390, 250), (430, 265), (455, 300), (480, 318), (515, 318), (525, 345), (550, 360), (595, 370), (603, 390), (400, 360),
                 (410, 380), (435, 380), (455, 398), (440, 430), (470, 437), (455, 470), (520, 410), (540, 435), (545, 465), (545, 500),
                 (540, 540), (480, 550), (465, 575), (500, 595), (520, 620), (545, 600), (470, 628), (310, 330), (345, 335), (375, 330),
                 (305, 312), (230, 245), (265, 245), (140, 260), (130, 295), (100, 320), (185, 300), (90, 505), (85, 560), (55, 600),
                 (130, 600), (120, 640), (130, 670), (60, 640), (175, 60), (585, 65), (630, 685), (650, 715), (710, 730), (590, 860),
                 (620, 870), (655, 860), (700, 860), (740, 850), (400, 795), (870, 760), (870, 460), (220, 290)]:
        t += o_house(m, x, y, rnd.choice([0, 15, 30, 60, 90, -20]))
    # Fabrik im Norden, Gehöft im Südosten
    t += g_block(m, 660, 20, 790, 140, roof="#a8a89c", ridge="#77776c", flat=True) + g_block(m, 685, 800, 735, 820, roof="#c77a45", ridge="#8a4f2a")
    t += g_bushes(m, [(105, 575), (420, 775), (370, 150), (450, 420), (790, 680), (250, 470), (700, 300), (600, 700), (160, 470), (770, 560)], th, 41)
    t += text(*m.p(180, 618), "Kirchhügel", 26, COL["text"]) + text(*m.p(560, 520), "Stadt", 28, COL["text"])
    t += text(*m.p(800, 360), "Berg", 28, COL["text"]) + text(*m.p(725, 160), "Fabrik", 22, COL["text"])
    build2("castilla", m, t, [(492, 175)], [(512, 773)], (505, 480), SPOTS["castilla"])


# ---------------------------------------------------------------- Originalbild von Wargaming als Hintergrund (Screenshot aus dem Spiel)
def orig_bg(name):
    """Bettet img/karten/orig/<name>.jpg (1000x1000, auf das Spielfeld zugeschnitten) ins SVG ein."""
    import base64
    path = os.path.join(OUT, "orig", name + ".jpg")
    if not os.path.exists(path):
        return None
    data = base64.b64encode(open(path, "rb").read()).decode()
    return f'<image href="data:image/jpeg;base64,{data}" x="0" y="0" width="{S}" height="{S}" preserveAspectRatio="none"/>'


AL_U = [
 ("S1", (500, 640), "Stadt von Südwesten: langsam und gerade zur Basis an der Kirche. An Hausecken anwinkeln."),
 ("S2", (770, 700), "Hinter der Stadt vor der Burg: freie Schusslinien für Schwere und Jagdpanzer. Mit den Deckungen rund um die Stadt halten."),
 ("S3", (590, 740), "Häuser am Südrand der Stadt: hinter Häusern nachladen, dann angewinkelt wieder raus."),
 ("M1", (250, 285), "Hügel im Nordwesten bei Punkt A: hull-down an den Hügelkämmen. Hier ist meist der Hauptkampf."),
 ("M2", (470, 190), "Offene Felder im Norden: Stellen zum Aufdecken. Nach dem Durchbruch nachrücken."),
 ("M3", (330, 420), "Zusätzlich über die Mitte am Fluss: mehr Panzer in den Kampf im Nordwesten bringen und den Gegnern in die Seite fahren."),
 ("J1", (200, 470), "Diesseits des Flusses hinter fester Deckung: die Mittleren schräg von hinten unterstützen."),
 ("J2", (165, 330), "Graben Richtung Punkt A: mittlere Schusslinien, gut geschützt."),
 ("J3", (830, 790), "Vor der Burg mit den Schweren: freie Schusslinien auf die Stadt."),
 ("L1", (360, 300), "Nordwesten aufdecken und um Punkt A kämpfen."),
 ("L2", (405, 455), "Fuß der Brücke zwischen A und der Stadt: kurz rausschauen. Auf Schüsse aus der Stadt achten."),
]
AL_O = [
 ("S1", (700, 455), "Stadt von Norden über die Ostbrücke: langsam zur Basis an der Kirche. An Hausecken anwinkeln."),
 ("S2", (850, 640), "Hinter der Stadt vor der Burg: freie Schusslinien für Schwere und Jagdpanzer. Mit den Deckungen rund um die Stadt halten."),
 ("S3", (765, 560), "Häuser am Ostrand der Stadt: hinter Häusern nachladen, dann angewinkelt wieder raus."),
 ("M1", (470, 250), "Hügel im Norden Richtung Punkt A: hull-down an den Hügelkämmen. Hier ist meist der Hauptkampf."),
 ("M2", (640, 230), "Offene Felder im Norden: Stellen zum Aufdecken. Nach dem Durchbruch nachrücken."),
 ("M3", (560, 330), "Zusätzlich über die Mitte am Fluss: mehr Panzer in den Kampf im Nordwesten bringen und den Gegnern in die Seite fahren."),
 ("J1", (640, 320), "Nördlich des Flusses hinter fester Deckung: die Mittleren schräg von hinten unterstützen."),
 ("J2", (720, 180), "Anhöhe hinter den Feldern: lange Schusslinien nach Westen."),
 ("J3", (900, 560), "Vor der Burg mit den Schweren: freie Schusslinien auf die Stadt."),
 ("L1", (380, 200), "Nordwesten aufdecken und um Punkt A kämpfen."),
 ("L2", (455, 385), "Fuß der Brücke zwischen A und der Stadt: kurz rausschauen. Auf Schüsse aus der Stadt achten."),
]
SPOTS["alpenstadt"] = {"unten": AL_U, "oben": AL_O}


# ---------------------------------------------------------------- Alpenstadt (Draufsicht 1000 px), Start unten links / oben rechts
def alpenstadt():
    m = Map((46, 943, 12, 912))
    th = THEMES["o_gras"]
    t = gel_defs(th) + f'<rect width="{S}" height="{S}" fill="{th["ground"]}"/>'
    # Hügel mit felsigen Rändern
    for poly, n in (([(110, 200), (220, 180), (300, 230), (290, 330), (200, 345), (120, 320)], 14),
                    ([(330, 230), (420, 200), (520, 210), (560, 280), (480, 330), (380, 320)], 14),
                    ([(400, 140), (520, 120), (600, 150), (580, 200), (450, 200)], 8),
                    ([(690, 150), (800, 150), (810, 215), (700, 215)], 8), ([(690, 250), (780, 250), (780, 320), (700, 320)], 8),
                    ([(200, 580), (330, 570), (380, 620), (330, 670), (220, 660)], 12),
                    ([(240, 740), (370, 730), (400, 800), (310, 840), (250, 820)], 10),
                    ([(830, 410), (920, 420), (920, 470), (840, 470)], 6), ([(40, 790), (150, 800), (130, 900), (40, 900)], 6),
                    ([(120, 380), (190, 370), (200, 450), (130, 460)], 6)):
        t += g_poly_hill(m, poly, th, 2) + g_rocks(m, poly, th, n, int(poly[0][0] + poly[0][1]))
    # Bahn-Viadukt im Nordwesten und Gleise
    t += m.line([(100, 0), (40, 230)], "#c9a48e", 26) + m.line([(100, 0), (40, 230)], "#8f6b5a", 4, dash="10 10")
    for pts in ([(230, 125), (440, 112), (560, 95), (620, 120), (660, 160), (700, 230), (800, 240)], [(130, 330), (220, 250), (310, 230), (380, 200), (420, 160), (560, 100)]):
        t += m.line(pts, "#6a5a4a", 7, op=.8) + m.line(pts, "#3e342b", 11, dash="2 9", op=.6)
    # Wege
    for pts, w in (([(300, 280), (400, 400), (440, 420), (480, 460), (560, 520), (630, 570), (700, 600), (760, 680), (830, 760), (900, 820)], 14),
                   ([(480, 465), (620, 455), (780, 455)], 14), ([(780, 455), (790, 340), (810, 280), (870, 200), (960, 140)], 12),
                   ([(590, 720), (592, 800), (580, 920)], 12), ([(130, 250), (100, 400), (130, 560), (150, 640), (190, 720), (220, 800), (190, 920)], 12),
                   ([(220, 760), (330, 700), (480, 650)], 10), ([(230, 120), (400, 115), (540, 95), (600, 40)], 10),
                   ([(370, 0), (380, 180), (320, 240), (300, 280)], 10), ([(640, 120), (680, 220), (800, 240)], 10),
                   ([(790, 460), (900, 500), (965, 530)], 10), ([(760, 610), (910, 610)], 10),
                   ([(490, 470), (490, 720), (600, 720), (700, 650), (760, 610), (785, 540), (780, 455)], 14),
                   ([(130, 250), (180, 190), (260, 180), (300, 230)], 10), ([(620, 455), (640, 600)], 10)):
        t += g_road(m, pts, th, w)
    # Fluss mit vier Brücken
    river = [(40, 655), (100, 615), (160, 590), (250, 565), (330, 530), (380, 490), (410, 450), (440, 415), (500, 385), (560, 370), (650, 358), (740, 352), (790, 345), (860, 330), (965, 310)]
    t += g_water(m, river_poly(river, 26), th)
    t += o_bridge(m, 410, 400, 465, 445, 26) + o_bridge(m, 785, 310, 778, 395, 26) + o_bridge(m, 140, 560, 152, 650, 26)
    t += o_bridge(m, 592, 765, 590, 830, 26)
    # Stadt
    rnd = random.Random(3)
    for x0, y0, x1, y1 in [(560, 470, 630, 540), (670, 470, 735, 560), (505, 540, 560, 620), (640, 600, 710, 680), (505, 665, 600, 715),
                           (505, 395, 600, 440), (650, 385, 690, 425), (450, 480, 490, 560)]:
        # Häuserblock mit Innenhof: Häuser rundherum
        d = 14
        for h in [(x0, y0, x1, y0 + d), (x0, y1 - d, x1, y1), (x0, y0 + d, x0 + d, y1 - d), (x1 - d, y0 + d, x1, y1 - d)]:
            t += g_block(m, *h, roof=rnd.choice(["#8a5a43", "#7a4f3c", "#6e6a72"]), ridge="#4e3328")
    for h in [(700, 700, 730, 720), (740, 630, 760, 660), (540, 585, 575, 620)]:
        t += g_block(m, *h, roof=rnd.choice(["#8a5a43", "#7a4f3c"]), ridge="#4e3328")
    t += g_block(m, 600, 545, 625, 580, roof="#a0453a", ridge="#6a2a22")  # Kirche
    # Burg im Südosten
    for h in [(800, 690, 890, 760), (730, 775, 790, 850)]:
        t += g_block(m, *h, roof="#8d8a80", ridge="#5f5c55", flat=True)
    # Fabrik und Gehöfte
    t += g_block(m, 465, 800, 535, 855, roof="#9aa0a8", ridge="#6a7078", flat=True) + g_block(m, 500, 895, 545, 920, roof="#9aa0a8", ridge="#6a7078", flat=True)
    for x, y, r in [(540, 100, 0), (885, 125, 20), (205, 205, 0), (135, 270, 30), (325, 420, 30), (145, 455, 90), (430, 645, 30), (320, 690, 0),
                    (150, 730, 30), (185, 760, 0), (275, 885, 0), (640, 850, 0), (880, 585, 90), (940, 615, 0), (770, 485, 90), (745, 830, 0),
                    (815, 845, 0), (665, 710, 30), (740, 730, 30), (880, 180, 20)]:
        t += o_house(m, x, y, r)
    t += g_bushes(m, [(200, 470), (165, 330), (360, 300), (470, 190), (640, 320), (720, 180), (830, 790), (900, 560), (405, 455), (300, 250), (560, 330), (250, 285)], th, 51)
    t += text(*m.p(470, 760), "Stadt", 28, COL["text"]) + text(*m.p(850, 690), "Burg", 26, COL["text"])
    t += text(*m.p(330, 175), "Hügel", 28, COL["text"]) + text(*m.p(255, 520), "Fluss", 22, COL["text"])
    build2("alpenstadt", m, t, [(859, 160), (874, 280)], [(98, 723), (165, 810)], (621, 600), SPOTS["alpenstadt"], keep=g_point(m, 315, 228, "A"))


KA_U = [
 ("S1", (405, 545), "Mitte an den Brücken bei der Fabrik: hier stehen sich die Schweren gegenüber. Hügel und Gebäude als Deckung, sonst gerätst du ins Kreuzfeuer von beiden Seiten."),
 ("S2", (300, 390), "Hügel mit der Basis im Nordwesten: nur, wenn ihr viele Schwere seid. Als Wand hull-down stehen, nie allein. Nicht im Busch am Ende des Kamms stehen bleiben: dort kommst du nicht mehr weg und wirst abgeschossen."),
 ("S3", (255, 450), "Senke zwischen Basis und Mitte: hier wechseln Schwere ungesehen zwischen Nordwesten und Mitte."),
 ("M1", (640, 700), "Südosten: Hauptweg der Mittleren. Wer ihn hält, sieht in die Mitte. Steil und uneben, das bremst."),
 ("M2", (790, 760), "Äußere Gruppe im Südosten: die Front halten, Trefferpunkte aufsparen und auf den richtigen Moment warten."),
 ("M3", (555, 650), "Innere Gruppe im Südosten: aufdecken und nebenbei Schaden machen. Die Senke zur Mitte hat keine Deckung."),
 ("J1", (190, 620), "Weit hinten mit Abstand: mehr als 15 Meter hinter dem Busch schießen, dann bleibst du unsichtbar."),
 ("J2", (211, 539), "Kamm im Westen: kurz rausschauen, aufdecken und schießen, dann wieder zurück."),
 ("L1", (720, 640), "Südosten schnell ganz einnehmen und Gegner aufdecken."),
 ("L2", (150, 300), "Nordwesten aufdecken. Später nicht in der Mitte klumpen, sonst wird das Team eingekreist."),
]
KA_O = [
 ("S1", (525, 440), "Mitte an den Brücken beim Dorf: hier stehen sich die Schweren gegenüber. Hügel und Gebäude als Deckung, sonst gerätst du ins Kreuzfeuer von beiden Seiten."),
 ("S2", (317, 257), "Kampfstelle im Nordwesten an der Basis: nur, wenn ihr viele Schwere seid. Als Wand hull-down stehen, nie allein. Nicht im Busch am Ende des Kamms stehen bleiben: dort kommst du nicht mehr weg und wirst abgeschossen."),
 ("S3", (400, 300), "Senke vor der Basis: Schwere wechseln hier ungesehen zwischen Nordwesten und Mitte."),
 ("M1", (780, 560), "Südosten: Hauptweg der Mittleren. Wer ihn hält, sieht in die Mitte. Steil und uneben, das bremst."),
 ("M2", (850, 680), "Äußere Gruppe im Südosten: die Front halten, Trefferpunkte aufsparen und auf den richtigen Moment warten."),
 ("M3", (680, 500), "Innere Gruppe im Südosten: aufdecken und nebenbei Schaden machen. Die Senke zur Mitte hat keine Deckung."),
 ("J1", (790, 330), "Weit hinten mit Abstand: mehr als 15 Meter hinter dem Busch schießen, dann bleibst du unsichtbar."),
 ("J2", (247, 315), "Kamm im Nordwesten: kurz rausschauen, aufdecken und schießen, dann wieder zurück."),
 ("L1", (830, 470), "Südosten schnell ganz einnehmen und Gegner aufdecken."),
 ("L2", (250, 160), "Nordwesten aufdecken. Später nicht in der Mitte klumpen, sonst wird das Team eingekreist."),
]
SPOTS["kanal"] = {"unten": KA_U, "oben": KA_O}


# ---------------------------------------------------------------- Kanal (Draufsicht 980 px, Spielfeld 58..922 / 58..913), Start unten links / oben rechts
def kanal():
    m = Map((58, 922, 58, 913))
    th = THEMES["o_gras"]
    t = gel_defs(th) + f'<rect width="{S}" height="{S}" fill="{th["ground"]}"/>'  # nur Ersatz, das Originalbild liegt in orig/kanal.jpg
    t += text(*m.p(490, 480), "Kanal", 40, COL["text"])
    build2("kanal", m, t, [(691, 186), (842, 289)], [(203, 703), (321, 811)], (347, 364), SPOTS["kanal"])


FA_O = [
 ("S1", (180, 620), "Südwesten an der Rakete: den Kampf um die Ecke unterstützen."),
 ("S2", (420, 600), "Über das Dach Richtung Mitte drücken. Nicht zu weit in die Mitte, dort warten Jagdpanzer in Büschen."),
 ("S3", (400, 290), "Obergeschoss des Gebäudes beim Punkt C: gut zum Verteidigen. Hinter Mauern bleiben, die Mitte schießt auf beide Punkte."),
 ("M1", (130, 720), "Südwestecke früh nehmen: Bunker und Senke für hull-down nutzen und auf das Team warten."),
 ("M2", (250, 540), "Wenn die Ecke gehalten ist: den Hang in die Mitte hinunter oder den Gegnern in die Seite. Klappt es nicht, früh zurück."),
 ("J1", (200, 420), "Gebäude südlich vom Start: Mitte und Südwesten im Blick. Mehr als 15 Meter hinter dem Busch bleiben."),
 ("J2", (440, 680), "Drücken die Gegner im Nordosten: von der Südwestseite der Mitte aus schießen."),
 ("L1", (285, 865), "Busch auf dem Dach in der Südwestecke: von hier aufdecken."),
 ("L2", (330, 460), "Früh am Rand der Mitte aufdecken. An Brücken und Tunneln siehst du Gegner erst auf 50 Meter."),
]
FA_U = [
 ("S1", (440, 870), "Süden Richtung Rakete: den Kampf um die Südwestecke unterstützen."),
 ("S2", (560, 660), "Über das Dach Richtung Mitte drücken. Nicht zu weit in die Mitte, dort warten Jagdpanzer in Büschen."),
 ("S3", (830, 640), "Obergeschoss des Gebäudes beim Punkt D: gut zum Verteidigen. Hinter Mauern bleiben, die Mitte schießt auf beide Punkte."),
 ("M1", (300, 885), "Südwestecke früh nehmen: Bunker und Senke für hull-down nutzen und auf das Team warten."),
 ("M2", (480, 740), "Wenn die Ecke gehalten ist: den Hang in die Mitte hinunter oder den Gegnern in die Seite. Klappt es nicht, früh zurück."),
 ("J1", (700, 770), "Gebäude nahe dem Start: Mitte und Südwesten im Blick. Mehr als 15 Meter hinter dem Busch bleiben."),
 ("J2", (540, 810), "Drücken die Gegner im Nordosten: von der Südseite der Mitte aus schießen."),
 ("L1", (390, 785), "Busch auf dem Dach an der Rakete: von hier aufdecken."),
 ("L2", (630, 600), "Früh am Rand der Mitte aufdecken. An Brücken und Tunneln siehst du Gegner erst auf 50 Meter."),
]
SPOTS["faust"] = {"unten": FA_U, "oben": FA_O}


# ---------------------------------------------------------------- Faust (Draufsicht 1032 px, Spielfeld 86..944 / 87..945), Start oben links / unten rechts
def faust():
    m = Map((86, 944, 87, 945))
    th = THEMES["o_schnee"]
    t = gel_defs(th) + f'<rect width="{S}" height="{S}" fill="{th["ground"]}"/>'  # nur Ersatz, das Originalbild liegt in orig/faust.jpg
    t += text(*m.p(515, 515), "Faust", 40, COL["text"])
    build2("faust", m, t, [(170, 205), (220, 160)], [(835, 880), (878, 833)], (531, 497), SPOTS["faust"],
           keep=g_point(m, 213, 822, "A") + g_point(m, 516, 212, "C") + g_point(m, 805, 537, "D"))


# ---------------------------------------------------------------- Normandie (Draufsicht 1024 px, Spielfeld 34..980 / 43..990), Start oben / unten
# Quellen: wikiwiki.jp/wotblitz/ノルマンディー (Osten, Mitte, Westen), Lesta-Wiki (Richtungen Hügel, Mitte, Küste), WG-Artikel zu Overlord (Vorbild auf PC)
NO_U = [
 ("S1", (790, 700), "Osten am Hohlweg südlich von Punkt C: die Böschungen links und rechts der Straße decken dich. Das unebene Gelände ist gut für hull-down.",
  [(722, 850), (748, 775)]),
 ("S2", (610, 690), "Südliches Dorf: zwischen den Häusern den Gegner aufhalten, Häuser halten Feuer aus dem Osten ab. Immer nur kurz vorfahren.",
  [(600, 850), (612, 770)]),
 ("S3", (735, 625), "Beim Punkt C im Dorf: Wenn der Osten gehalten ist, von hier Richtung Mitte und Absturzstelle Druck machen. Nicht zu weit nach vorn, sonst wirst du von allen Seiten beschossen.",
  [(722, 850), (742, 760), (740, 680)]),
 ("M1", (580, 600), "Hang südlich der Absturzstelle vom Bomber: hull-down auf mittlere Distanz. Hier wird früh gekämpft.",
  [(640, 860), (585, 775), (550, 690)]),
 ("M2", (880, 820), "Ostrand beim Feld: über die Flanke Gegner aufdecken und in die Seite schießen, wenn die schweren Panzer im Osten kämpfen.",
  [(780, 885)]),
 ("L1", (530, 580), "Büsche am Rand der Mitte beim Basiskreis: dort verstecken und aufdecken.",
  [(540, 850), (522, 740), (508, 650)]),
 ("L2", (420, 560), "Hang zwischen Punkt A und B: kurz vorfahren, einmal aufdecken oder schießen, dann zurück. Am Anfang nicht an den Strand fahren.",
  [(430, 830), (445, 700)]),
 ("J1", (930, 920), "Südostecke: lange Schusslinie über den ganzen Osten. Gegner, die zwischen den Feldern fahren, sind hier offen.",
  [(800, 935)]),
 ("J2", (300, 830), "Bunker im Südwesten neben den Büschen: deckt die ganze Westseite und die Klippen ab. Gut zum Verteidigen.",
  [(345, 885)]),
]
NO_O = [
 ("S1", (790, 320), "Osten am Hohlweg nördlich von Punkt D: die Böschungen links und rechts der Straße decken dich. Das unebene Gelände ist gut für hull-down.",
  [(712, 175), (742, 250)]),
 ("S2", (610, 330), "Nördliches Dorf: zwischen den Häusern den Gegner aufhalten, Häuser halten Feuer aus dem Osten ab. Immer nur kurz vorfahren.",
  [(590, 215)]),
 ("S3", (705, 450), "Beim Punkt D: Wenn der Osten gehalten ist, von hier Richtung Mitte und Absturzstelle Druck machen. Nicht zu weit nach vorn, sonst wirst du von allen Seiten beschossen.",
  [(712, 175), (740, 265), (752, 370)]),
 ("M1", (600, 430), "Hang nördlich der Absturzstelle vom Bomber: hull-down auf mittlere Distanz. Hier wird früh gekämpft.",
  [(575, 215), (548, 300), (565, 385)]),
 ("M2", (880, 190), "Ostrand bei den Feldern: über die Flanke Gegner aufdecken und in die Seite schießen, wenn die schweren Panzer im Osten kämpfen.",
  [(770, 125)]),
 ("L1", (540, 430), "Büsche am Rand der Mitte beim Basiskreis: dort verstecken und aufdecken.",
  [(530, 215), (515, 330)]),
 ("L2", (400, 420), "Hang zwischen Punkt A und B: kurz vorfahren, einmal aufdecken oder schießen, dann zurück. Am Anfang nicht an den Strand fahren.",
  [(430, 220), (440, 330)]),
 ("J1", (930, 110), "Nordostecke: lange Schusslinie über den ganzen Osten. Gegner, die zwischen den Feldern fahren, sind hier offen.",
  [(800, 85)]),
 ("J2", (320, 225), "Bunker im Nordwesten neben den Büschen: deckt die ganze Westseite und die Klippen ab. Gut zum Verteidigen.",
  [(365, 155)]),
]
SPOTS["normandie"] = {"unten": NO_U, "oben": NO_O}


def normandie():
    m = Map((34, 980, 43, 990))
    th = THEMES["o_gras"]
    t = gel_defs(th) + f'<rect width="{S}" height="{S}" fill="{th["ground"]}"/>'  # nur Ersatz, das Originalbild liegt in orig/normandie.jpg
    t += text(*m.p(507, 516), "Normandie", 40, COL["text"])
    build2("normandie", m, t, [(403, 98), (543, 98), (663, 98)], [(405, 922), (582, 922), (687, 922)], (586, 508), SPOTS["normandie"],
           keep=g_point(m, 219, 497, "A") + g_point(m, 490, 490, "B") + g_point(m, 755, 598, "C") + g_point(m, 750, 408, "D"))


# ---------------------------------------------------------------- Oasenpalmen (Draufsicht 450 px, Spielfeld 26..424), Start unten links / oben rechts
# Quellen: wikiwiki.jp/wotblitz/オアシスの椰子 (Version 2.0: Stadt im Nordwesten, Wüste im Südosten, je Start zwei Jagdpanzer-Stellen),
# cyber.sports.ru/wotblitz/blogs/1575686 (Schwere je Start an der Ecke), Laufwege nach seiner Minikarte
OA_U = [
 ("S1", (200, 140), "Stadt beim Basiskreis: Häuser als Deckung. Gut gepanzerte Schwere halten hier die Basis, die Stadt liegt tiefer und eignet sich zum Verteidigen.",
  [(90, 230), (150, 175)]),
 ("S2", (300, 350), "Südosten vor den Bergen: den Weg vom Gegner-Start in die Ecke abdecken. Von hier kommst du schnell zurück, wenn der Kampf kippt.",
  [(160, 400), (245, 380)]),
 ("S3", (165, 265), "Südlicher Teil der Stadt: Gegner beschießen, die aus der Wüste in die Stadt wollen. Nicht allein, bei Umzingelung Hilfe rufen.",
  [(110, 285)]),
 ("M1", (235, 280), "Wüste in der Mitte: früh aufdecken, dann hull-down auf den Dünen und große Gegner beschießen.",
  [(150, 345), (200, 305)]),
 ("M2", (345, 345), "Südosten in der Wüste: hier treffen sich meist die Mittleren. Tief drin gibt es Kreuzfeuer, also nur mit wenigen und von der Seite angreifen.",
  [(170, 395), (265, 375)]),
 ("L1", (235, 215), "Mitte auf der Wüstenseite an der Oase: die Wüste aufdecken und die Stadt unterstützen. Nicht zu weit vor, wenn die Gegner in der Wüste stehen.",
  [(120, 270), (185, 240)]),
 ("L2", (150, 52), "Am linken Rand nach Norden: Gegner am Basiskreis und in der Stadt aufdecken, dann zurück.",
  [(45, 210), (58, 75)]),
 ("J1", (42, 240), "Kartenrand nahe dem Start: lange Linie in die Stadt.", []),
 ("J2", (120, 245), "Busch am Eingang zur Stadt: Gegner beschießen, die durch die Stadt kommen. Nicht vom Team trennen.",
  [(85, 270)]),
]
OA_O = [
 ("S1", (385, 365), "Fast bis in die Südost-Ecke fahren: eine Bodenwelle verdeckt deine Wanne, der Gegner bleibt sichtbar. Zurück kommst du hier schwer, also nur mit Überzahl.",
  [(410, 230), (405, 305)]),
 ("S2", (270, 120), "Nordostrand der Stadt beim Basiskreis: Häuser als Deckung und die Basis im Blick.",
  [(330, 95)]),
 ("M1", (270, 245), "Wüste in der Mitte: früh aufdecken, dann hull-down auf den Dünen und große Gegner beschießen.",
  [(345, 195)]),
 ("M2", (330, 300), "Südosten in der Wüste: hier treffen sich meist die Mittleren. Tief drin gibt es Kreuzfeuer, also nur mit wenigen und von der Seite angreifen.",
  [(385, 215), (355, 265)]),
 ("L1", (255, 205), "Mitte auf der Wüstenseite an der Oase: die Wüste aufdecken und die Stadt unterstützen. Nicht zu weit vor, wenn die Gegner in der Wüste stehen.",
  [(330, 170)]),
 ("L2", (195, 48), "Am oberen Rand nach Westen: Gegner am Basiskreis aufdecken, dann zurück.",
  [(300, 50)]),
 ("J1", (320, 55), "Busch links vom Start: lange Linie über den Norden.", []),
 ("J2", (305, 130), "Busch am Eingang zur Stadt: Gegner beschießen, die durch die Stadt kommen. Nicht vom Team trennen.",
  [(355, 120)]),
]
SPOTS["oasispalms"] = {"unten": OA_U, "oben": OA_O}


def oasispalms():
    m = Map((26, 424, 26, 424))
    th = THEMES["o_wueste"]
    t = gel_defs(th) + f'<rect width="{S}" height="{S}" fill="{th["ground"]}"/>'  # nur Ersatz, das Originalbild liegt in orig/oasispalms.jpg
    t += text(*m.p(225, 225), "Oasenpalmen", 40, COL["text"])
    build2("oasispalms", m, t, [(372, 83), (370, 165)], [(75, 291), (112, 374)], (183, 99), SPOTS["oasispalms"])


# ---------------------------------------------------------------- Molendijk (Draufsicht 800 px = Spielfeld), Start unten links / oben rechts
# Quellen: wikiwiki.jp/wotblitz/モレンダイク (Stadt im Südosten, Hügel in der Mitte, Hügel im Nordwesten), Lesta-Wiki (Dorf, Mitte, Stadt),
# Laufwege nach seiner Minikarte
MO_U = [
 ("S1", (540, 660), "Südrand der Stadt über die Brücke: hier kämpfen meist die Schweren. Nicht zu tief in die Stadt, sonst wirst du eingekreist. Auf Jagdpanzer weiter hinten achten.",
  [(250, 700), (420, 650)]),
 ("S2", (470, 590), "Westliche Häuserreihe der Stadt: Blick auf die Mitte, Häuser als Deckung. Erst über die Mittellinie, wenn du weißt, wo die Gegner stehen.",
  [(250, 700), (420, 650)]),
 ("S3", (400, 455), "Hügel in der Mitte: hull-down kämpfen, von hier siehst du in die Stadt und nach Nordwesten. Gegner-Schwere in der Stadt von der Seite beschießen.",
  [(250, 640), (360, 540)]),
 ("M1", (95, 440), "Hügel im Westen: Gegner-Leichte und -Mittlere aufdecken und hull-down kämpfen.",
  [(60, 600)]),
 ("M2", (115, 255), "Weiter nach Norden zum Punkt A: nur, wenn auf dem Hügel im Nordwesten keine Gegner sind. Dann mit dem Team Jagdpanzer und die Mitte angreifen.",
  [(55, 600), (55, 400)]),
 ("L1", (220, 240), "Hügel im Nordwesten beim Punkt A: Gegner-Leichte und -Mittlere aufdecken. Grate und Hindernisse als Deckung nutzen.",
  [(55, 600), (50, 380), (115, 270)]),
 ("L2", (140, 330), "Zwischen den Feldern im Westen: aufdecken und zurück. Nicht früh über den Grat, dort warten Gegner-Jagdpanzer.",
  [(60, 600), (80, 420)]),
 ("J1", (185, 560), "Hügel nahe dem Start: Nordwesten und Mitte im Blick, wenn Gegner über den Grat kommen.", []),
 ("J2", (380, 690), "Vor der Brücke zur Stadt: wenn schon genug Jagdpanzer am Start stehen, hier die Schweren in der Stadt unterstützen.",
  [(250, 700)]),
]
MO_O = [
 ("S1", (665, 520), "Nordostteil der Stadt: hier kämpfen meist die Schweren. Nicht zu tief in die Stadt, sonst wirst du eingekreist. Auf Jagdpanzer weiter hinten achten.",
  [(700, 260), (705, 420)]),
 ("S2", (570, 475), "Nördliche Häuserreihe der Stadt: Blick auf die Mitte, Häuser als Deckung. Erst über die Mittellinie, wenn du weißt, wo die Gegner stehen.",
  [(665, 300), (645, 420)]),
 ("S3", (475, 380), "Hügel in der Mitte über die Brücke: hull-down kämpfen, von hier siehst du in die Stadt und nach Nordwesten. Gegner-Schwere in der Stadt von der Seite beschießen.",
  [(645, 270), (610, 365)]),
 ("M1", (400, 110), "Norden zu den Hügeln im Nordwesten: Gegner-Leichte und -Mittlere aufdecken und hull-down kämpfen.",
  [(520, 60)]),
 ("M2", (245, 125), "Weiter nach Westen zum Punkt A: nur, wenn dort keine Gegner sind. Dann mit dem Team Jagdpanzer und die Mitte angreifen.",
  [(500, 55), (330, 80)]),
 ("L1", (240, 232), "Beim Punkt A im Nordwesten: Gegner-Leichte und -Mittlere aufdecken. Grate und Hindernisse als Deckung nutzen.",
  [(500, 60), (300, 110)]),
 ("L2", (310, 215), "Hügel nördlich vom Fluss: aufdecken und zurück. Nicht früh über den Grat, dort warten Gegner-Jagdpanzer.",
  [(500, 90), (380, 150)]),
 ("J1", (735, 230), "Hügel nahe dem Start: Mitte und Norden im Blick, wenn Gegner über den Grat kommen.", []),
 ("J2", (725, 560), "Ostrand der Stadt: wenn schon genug Jagdpanzer am Start stehen, hier die Schweren in der Stadt unterstützen.",
  [(745, 300), (745, 450)]),
]
SPOTS["molendijk"] = {"unten": MO_U, "oben": MO_O}


def molendijk():
    m = Map((0, 800, 0, 800))
    th = THEMES["o_gras"]
    t = gel_defs(th) + f'<rect width="{S}" height="{S}" fill="{th["ground"]}"/>'  # nur Ersatz, das Originalbild liegt in orig/molendijk.jpg
    t += text(*m.p(400, 400), "Molendijk", 40, COL["text"])
    build2("molendijk", m, t, [(617, 75), (685, 143)], [(82, 677), (145, 710)], (433, 412), SPOTS["molendijk"],
           keep=g_point(m, 180, 207, "A") + g_point(m, 620, 597, "C"))


# ---------------------------------------------------------------- Yukon (Draufsicht 800 px, Spielfeld 37..750 / 57..759), Start oben links / unten rechts
# Quellen: wikiwiki.jp/wotblitz/ユーコン (Nordosten Sägewerk für Schwere, Mitte Häuser, Südwesten Fluss und Wasserfall-Hügel für
# Mittlere, Leichte und Jagdpanzer), Lesta-Wiki (Wasserfall, Dorf, Sägewerk, Lager)
YU_O = [
 ("S1", (420, 120), "Nordosten am Holzplatz: hier kämpfen die Schweren. Hinter Deckung hull-down, die Deckung ist niedrig, also die Wanne verstecken.",
  [(300, 112)]),
 ("S2", (540, 112), "Beim offenen Schuppen am Holzplatz: zweite Stelle im Nordosten. Nicht allein Richtung Punkt A, das braucht ein schnelles Fahrzeug.",
  [(300, 110), (430, 100)]),
 ("M1", (380, 175), "Hinter den Schweren: sie unterstützen, ohne den Jagdpanzern die Sicht zu nehmen.",
  [(280, 140)]),
 ("M2", (150, 420), "Südwesten: mit dem Spielverlauf gehen, wie ein Leichter aufdecken und flankieren.",
  [(90, 250)]),
 ("L1", (130, 480), "Büsche im Südwesten Richtung Wasserfall-Hügel: Gegner-Mittlere und -Leichte aufdecken. Nicht unter den Wasserfall, dort schießen die Hügel im Süden und Westen.",
  [(85, 250), (105, 380)]),
 ("L2", (390, 330), "Durch die Mitte zur Seite der Schweren: einzelne Gegner abfangen. Die kleinen Häuser geben wenig Deckung.",
  [(250, 200), (330, 280)]),
 ("J1", (350, 112), "Schwere Jagdpanzer folgen den Schweren in den Nordosten und schießen, wenn Gegner sich zeigen.",
  [(260, 110)]),
 ("J2", (110, 330), "Hinter dem Weg der Mittleren und Leichten im Westen: Gegner beschießen, die losfahren.",
  [(85, 220)]),
]
YU_U = [
 ("S1", (680, 265), "Nordosten von Süden her am Sägewerk: hier kämpfen die Schweren. Hinter Deckung hull-down, die Deckung ist niedrig, also die Wanne verstecken.",
  [(705, 480), (690, 360)]),
 ("S2", (630, 225), "Hang vor Punkt A: von hier triffst du Gegner hinter dem Holzplatz.",
  [(700, 480), (665, 330)]),
 ("M1", (585, 335), "Hinter den Schweren: sie unterstützen, ohne den Jagdpanzern die Sicht zu nehmen.",
  [(650, 470)]),
 ("M2", (340, 600), "Südwesten: mit dem Spielverlauf gehen, wie ein Leichter aufdecken und flankieren.",
  [(560, 640), (440, 625)]),
 ("L1", (270, 590), "Büsche im Südwesten Richtung Wasserfall-Hügel: Gegner-Mittlere und -Leichte aufdecken. Nicht unter den Wasserfall, dort schießen die Hügel im Süden und Westen.",
  [(560, 655), (420, 640), (330, 615)]),
 ("L2", (410, 400), "Durch die Mitte zur Seite der Schweren: einzelne Gegner abfangen. Die kleinen Häuser geben wenig Deckung.",
  [(600, 520), (500, 455)]),
 ("J1", (655, 420), "Schwere Jagdpanzer folgen den Schweren in den Nordosten und schießen, wenn Gegner sich zeigen.",
  [(685, 500)]),
 ("J2", (480, 620), "Hinter dem Weg der Mittleren und Leichten im Süden: Gegner beschießen, die losfahren.",
  [(580, 645)]),
]
SPOTS["yukon"] = {"unten": YU_U, "oben": YU_O}


def yukon():
    m = Map((37, 750, 57, 759))
    th = THEMES["o_gras"]
    t = gel_defs(th) + f'<rect width="{S}" height="{S}" fill="{th["ground"]}"/>'  # nur Ersatz, das Originalbild liegt in orig/yukon.jpg
    t += text(*m.p(400, 400), "Yukon", 40, COL["text"])
    build2("yukon", m, t, [(172, 108), (100, 148)], [(690, 583), (638, 667)], (490, 262), SPOTS["yukon"],
           keep=g_point(m, 603, 175, "A") + g_point(m, 240, 526, "D"))


# ---------------------------------------------------------------- New Bay (Draufsicht 1000 px, Spielfeld 101..938 / 71..900), Start oben links / unten rechts
# Quellen: wikiwiki.jp/wotblitz/ニューベイ (Südwesten = Schwere am Park, Nordosten = Mittlere an den zwei parallelen Rampen,
# Mitte nur zum Flankieren, Stellen nahe dem Start zum Sniper), Lesta-Wiki
NB_O = [
 ("S1", (150, 672), "Freie Fläche beim Punkt B hinter der Front: von hier aus kontern und die anderen unterstützen.",
  [(150, 400), (160, 540)]),
 ("S2", (300, 665), "Ecke vor dem Park: nicht weiter in den Park, sonst schießen Gegner von der einspurigen Straße unter der Brücke auf dich. Nicht alle an einer Stelle stehen.",
  [(160, 420), (235, 560)]),
 ("M1", (590, 330), "Innenseite der Rampe neben der Bahnbrücke: Gegner aufdecken, die die äußere Rampe hochfahren, und beschießen.",
  [(330, 240), (480, 260)]),
 ("M2", (690, 315), "Rampe beim Punkt A: hier kämpfen die Mittleren. Wird es eng, durch eine Lücke in der Mauer nach unten springen, bevor du schwer beschädigt bist.",
  [(330, 240), (560, 245)]),
 ("L1", (370, 455), "Durch die Mitte flankieren und stören, nicht mit dem ganzen Team. Drücken Gegner von beiden Seiten, lieber außen herum.",
  [(170, 350), (290, 400)]),
 ("J1", (245, 335), "Nahe dem Start: Gegner aufhalten, die durch die Mitte fahren.",
  [(180, 290)]),
 ("J2", (430, 240), "Straße nahe dem Start Richtung Punkt A: lange Linie auf die Rampe und die Mitte.",
  [(300, 240)]),
]
NB_U = [
 ("S1", (445, 745), "Ostseite des Parks: hull-down kämpfen, so gewinnst du die Schusswechsel leichter. Nicht alle an einer Stelle stehen.",
  [(700, 820), (560, 820)]),
 ("S2", (340, 745), "Tiefer im Park: Gegner beschießen, die von der freien Fläche bei Punkt B kommen. Auf Flanken über die inneren Straßen achten.",
  [(700, 830), (540, 830), (420, 800)]),
 ("M1", (730, 455), "Innenseite der Rampe neben der Bahnbrücke: Gegner aufdecken, die die äußere Rampe hochfahren, und beschießen.",
  [(830, 650), (780, 520)]),
 ("M2", (795, 355), "Oberer Teil Richtung Hafen und Punkt A: hier kämpfen die Mittleren. Einer behält die eigene Rampe zur Mitte im Blick.",
  [(850, 620), (845, 450)]),
 ("L1", (600, 620), "Durch die Mitte flankieren und stören, nicht mit dem ganzen Team. Drücken Gegner von beiden Seiten, lieber außen herum.",
  [(740, 700), (665, 640)]),
 ("J1", (765, 640), "Nahe dem Start: Gegner aufhalten, die durch die Mitte fahren.", []),
 ("J2", (620, 840), "Straße nahe dem Start Richtung Punkt C: lange Linie nach Westen zum Park.",
  [(720, 835)]),
]
SPOTS["newbay"] = {"unten": NB_U, "oben": NB_O}


def newbay():
    m = Map((101, 938, 71, 900))
    th = THEMES["o_gras"]
    t = gel_defs(th) + f'<rect width="{S}" height="{S}" fill="{th["ground"]}"/>'  # nur Ersatz, das Originalbild liegt in orig/newbay.jpg
    t += text(*m.p(500, 500), "New Bay", 40, COL["text"])
    build2("newbay", m, t, [(217, 213), (150, 257)], [(860, 765), (810, 845)], (442, 552), SPOTS["newbay"],
           keep=g_point(m, 742, 258, "A") + g_point(m, 205, 627, "B") + g_point(m, 506, 806, "C"))


# Lagune (Spiel-Datei 15_lagoon_ln, im japanischen Wiki „Laguna“): Bild 2048 px, Spielfeld 132..1934 / 120..1923.
# Die Karte ist an der Diagonale Nordwest-Südost gespiegelt (x <-> y). Quelle: wikiwiki.jp/wotblitz/ラグーナ
# (Ruinen im Nordwesten = Schwere, Küste mit Hochebene und Tunnel im Südosten = Leichte/Mittlere, Mitte = enge Gänge).
def _lg(x, y):
    return (round(x * 1.06), round(y * 1.06))  # Koordinaten aus der Vorschau (1932 px) in Bildpixel


def _lu(x, y):
    return (round(132 + x * 1.802), round(120 + y * 1.803))  # Kartenkoordinaten 0..1000 in Bildpixel


# Positionen nach seinen Korrekturen im Bild vom 2026-12-21 (Pfeile), Flanken nach wikiwiki.jp (Laguna)
_LG = [
 ("S1", _lu(80, 440), "Ruinen im Nordwesten beim Punkt D: hier kämpfen die Schweren. Ruinen und Gelände geben Deckung, die Kämpfe stocken oft. Als Wand durch die engen Gänge drücken, nicht hinten bleiben.", [_lg(260, 1250), _lg(250, 1000)]),
 ("S2", _lg(250, 620), "Ruinen am Westrand vor dem großen Gebäude: Deckung für die Schweren. Sind nur wenige Schwere im Team, nicht allein in den Nordwesten, sondern mit den Mittleren fahren.", [_lg(260, 1250), _lg(250, 850)]),
 ("M1", _lu(772, 900), "Beim Punkt A am Strand: Mittlere und Leichte fahren in den Südosten. Nicht in die Schusswechsel der Schweren einmischen.", [_lg(750, 1620), _lg(1100, 1640)]),
 ("M2", _lg(1240, 1500), "Vor dem Strand bei Punkt A: die Hänge der Hochebene sind steil, hull-down geht kaum. Hinter den Felsen bleiben und auf Flanken über die Hochebene achten.", [_lg(750, 1620), _lg(1050, 1630)]),
 ("L1", _lu(796, 690), "Hang nördlich von Punkt A: die Küste und die Hochebene aufdecken, bevor die Mittleren vorfahren. Nicht früh sterben, das Aufdecken entscheidet hier viel.", [_lg(750, 1620), _lg(1150, 1600), _lg(1300, 1450)]),
 ("J1", _lu(31, 520), "Feuerstellung am Westrand Richtung Ruinen: den Schweren beim Punkt D helfen. Nach dem Schuss bist du aufgedeckt, also Stellung wechseln.", [_lg(220, 1350)]),
 ("J2", _lu(494, 955), "Hügel mit Büschen im Süden: Sniper-Stelle Richtung Küste. Wird schnell beschossen, nach ein, zwei Schüssen zurück zu den Verbündeten.", [_lg(650, 1680)]),
]
_LG_O = [
 ("S1", _lu(440, 80), "Ruinen im Norden beim Punkt C: hier kämpfen die Schweren. Ruinen und Gelände geben Deckung, die Kämpfe stocken oft. Als Wand durch die engen Gänge drücken, nicht hinten bleiben.", [_lg(1250, 260), _lg(1000, 250)]),
 ("S2", _lg(620, 250), "Ruinen am Nordrand beim Tempel: Deckung für die Schweren. Sind nur wenige Schwere im Team, nicht allein nach Norden, sondern mit den Mittleren fahren.", [_lg(1250, 260), _lg(850, 250)]),
 ("M1", _lg(1560, 1000), "Felsrücken im Osten Richtung Küste: Mittlere und Leichte fahren in den Südosten. Nicht in die Schusswechsel der Schweren einmischen.", [_lg(1610, 700)]),
 ("M2", _lg(1500, 1240), "Vor dem Strand bei Punkt A: die Hänge der Hochebene sind steil, hull-down geht kaum. Hinter den Felsen bleiben und auf Flanken über die Hochebene achten.", [_lg(1620, 750), _lg(1630, 1050)]),
 ("L1", _lu(883, 817), "Hang nördlich von Punkt A an der Küste: den Strand und die Hochebene aufdecken, bevor die Mittleren vorfahren. Nicht früh sterben, das Aufdecken entscheidet hier viel.", [_lg(1620, 750), _lg(1640, 1100)]),
 ("J1", _lu(488, 46), "Feuerstellung am Nordrand Richtung Ruinen: den Schweren beim Punkt C helfen. Nach dem Schuss bist du aufgedeckt, also Stellung wechseln.", [_lg(1350, 220)]),
 ("J2", _lu(901, 614), "Hügel mit Büschen im Osten: Sniper-Stelle Richtung Küste. Wird schnell beschossen, nach ein, zwei Schüssen zurück zu den Verbündeten.", [_lg(1650, 650)]),
]
SPOTS["lagune"] = {"unten": _LG, "oben": _LG_O}


def lagune():
    m = Map((132, 1934, 120, 1923))
    th = THEMES["o_gras"]
    t = gel_defs(th) + f'<rect width="{S}" height="{S}" fill="{th["ground"]}"/>'  # nur Ersatz, das Originalbild liegt in orig/lagune.jpg
    t += text(*m.p(1030, 1030), "Lagune", 40, COL["text"])
    build2("lagune", m, t, [_lg(1580, 420), _lg(1437, 297)], [_lg(430, 1610), _lg(283, 1470)], _lg(985, 987), SPOTS["lagune"])


# ---------------------------------------------------------------- Malinowka im Winter (Draufsicht 874 px, Spielfeld 45..825 / 45..831)
# Koordinaten 0..1500 im zugeschnittenen Spielfeld. Start oben links / unten rechts, gespiegelt an der Diagonale
# Südwest-Nordost. Quellen: wikiwiki.jp/wotblitz/冬のマリノフカ und /マリノフカ (Windmühle im Nordosten = Schwere, Klippen bei der
# Kirche = Mittlere/Leichte, eigene Hügel = Sniper, See im Südwesten nur absichern), worldoftanksblitz.org (Startecken).
# Startpunkte von Mathias bestätigt (2026-12-26). Basis und Punkte A bis C sind im Bild nicht zu sehen und fehlen.
def _mw(x, y):
    return (1500 - y, 1500 - x)


_MW_O = [
 ("S1", (950, 260), "Hügel innen vor der Windmühle: hull-down über die Kuppe schießen, von hier triffst du viele Gegner. Jagdpanzer und Gegner aus dem Dorf können dich aber auch treffen, also nur mit starkem Turm und guter Rohrsenkung.",
  [(440, 230), (620, 90), (720, 180), (850, 215)]),
 ("S2", (1080, 95), "Flaches Gelände außen an der Windmühle: Wanne hinter einer Bodenwelle verstecken. Du triffst weniger Gegner, bist aber sicherer als auf dem Hügel innen. Beide Stellen decken sich gegenseitig.",
  [(440, 230), (520, 130), (640, 60), (900, 95)]),
 ("S3", (910, 170), "Felsen auf dem Weg zur Windmühle: wenn das Team hinten bleibt, hier hull-down halten statt allein zur Windmühle zu fahren. Wird es eng, zurück und aus der Sicht.",
  [(440, 230), (600, 80), (720, 180)]),
 ("M1", (660, 690), "Klippe bei der Kirche: stärkste Stelle zum Aufdecken. Oben ruhig stehen bleiben, du siehst Gegner auf dem Weg zur Windmühle, am See und auf ihren Hügeln.",
  [(400, 330), (420, 420), (600, 440), (690, 620)]),
 ("M2", (770, 520), "Hof am eigenen Dorfrand: die Häuser geben Deckung. Die Mitte beobachten und die Schweren an der Windmühle unterstützen, nicht gleich zu Beginn weiter ins Dorf.",
  [(400, 330), (420, 420), (600, 440)]),
 ("L1", (600, 590), "Hinteres Ende der Klippe: für das Team aufdecken, ohne selbst zu schießen. Wirst du aufgedeckt, sofort zurück hinter die Felsen.",
  [(400, 330), (420, 420), (600, 440)]),
 ("L2", (330, 640), "Hügel am zugefrorenen See: hat der Gegner viele Leichte und Mittlere, sichert hier einer die Seite ab. Nicht allein über das Eis fahren, dort wirst du schnell eingekreist.",
  [(390, 420), (330, 530)]),
 ("J1", (760, 90), "Zweite Reihe hinter den Schweren, für schwere Jagdpanzer: untere Wanne hinter dem Gelände verstecken, der Felsen daneben blockt Schüsse vom Gegner-Hügel. Diese Stelle gibt es nur auf dieser Seite.",
  [(440, 230), (520, 130), (640, 60)]),
 ("J2", (775, 300), "Eigener Hügel Richtung Windmühle: Sniper-Stelle, um die Schweren dort zu decken. Nicht zu weit vorfahren.",
  [(440, 230), (600, 80), (700, 180)]),
 ("J3", (430, 480), "Eigener Hügel Richtung See: auf Gegner schießen, die von der Klippe aus aufgedeckt werden.",
  [(400, 330), (400, 420)]),
]
# J1 gibt es laut Quelle nur auf der Nordseite
_MW_U = [({"J2": "J1", "J3": "J2"}.get(c, c), _mw(*p), t, [_mw(*q) for q in v]) for c, p, t, v in _MW_O if c != "J1"]
SPOTS["malinowka"] = {"unten": _MW_U, "oben": _MW_O}


def malinowka():
    m = Map((0, 1500, 0, 1500))
    th = THEMES["o_gras"]
    t = gel_defs(th) + f'<rect width="{S}" height="{S}" fill="{th["ground"]}"/>'  # nur Ersatz, das Originalbild liegt in orig/malinowka.jpg
    t += text(*m.p(750, 750), "Malinowka im Winter", 40, COL["text"])
    build2("malinowka", m, t, [(200, 300)], [_mw(200, 300)], (912, 633), SPOTS["malinowka"])


# ---------------------------------------------------------------- Laufwege (Zwischenpunkte in Bildpixeln, vom nächsten eigenen Start)
def _mir(ways, fx):
    return {c: [fx(x, y) for x, y in pts] for c, pts in ways.items()}


_HD = {"S1": [(600, 720), (690, 680)], "S2": [(600, 720), (700, 640), (712, 560)], "S3": [(600, 720), (710, 640), (725, 480)],
       "M1": [(290, 650)], "M2": [(240, 620), (240, 500)], "M3": [(330, 700)], "J1": [], "J2": [], "J3": [],
       "L1": [(235, 620)], "L2": [(230, 620), (215, 450)], "L3": []}
WAYS["himmelsdorf"] = {"unten": _HD, "oben": _mir(_HD, lambda x, y: (x, 940 - y))}
WAYS["mine"] = {
    "unten": {"S1": [(530, 760), (545, 680)], "S2": [(650, 660)], "S3": [(500, 780), (440, 700)], "S4": [(690, 640), (700, 580)],
              "M1": [(520, 760), (470, 660), (480, 590)], "M2": [(650, 650), (615, 590)], "M3": [(510, 770)],
              "M4": [(500, 780), (420, 700), (370, 620)], "J1": [], "J2": [], "J3": [(480, 860)],
              "L1": [(530, 760), (520, 660)], "L2": [(480, 790), (410, 720), (330, 640), (240, 560)], "L3": [(660, 650)]},
    "oben": {"S1": [(540, 250)], "S2": [(380, 270), (410, 330)], "S3": [], "S4": [(650, 260)], "M1": [(545, 260), (540, 340)],
             "M2": [(380, 280), (400, 380)], "M3": [(380, 250)], "M4": [], "J1": [], "J2": [], "J3": [],
             "L1": [(640, 280), (650, 370)], "L2": [(250, 300), (190, 370)], "L3": []}}
_WS = {"S1": [(720, 680)], "S2": [(800, 700), (840, 620)], "S3": [(725, 690), (700, 560), (740, 470)],
       "M1": [(310, 660)], "M2": [(360, 700)], "M3": [(300, 640), (310, 500)], "M4": [(420, 720), (510, 670)],
       "J1": [], "J2": [], "L1": [(600, 720), (560, 620)], "L2": [(330, 650), (400, 520)]}
WAYS["wuestensand"] = {"unten": _WS, "oben": _mir(_WS, lambda x, y: (x, 920 - y))}
_RF = {"S1": [(620, 760), (500, 720), (420, 690)], "S2": [(640, 640), (600, 570)], "S3": [(790, 600), (770, 450), (740, 380)],
       "M1": [(620, 770), (500, 760)], "M2": [(800, 600), (780, 400), (720, 300)], "J1": [(690, 640)], "J2": [(750, 600)],
       "L1": [(620, 780), (540, 790)], "L2": [(630, 650), (550, 620)]}
WAYS["rockfield"] = {"unten": _RF, "oben": _mir(_RF, lambda x, y: (960 - x, 960 - y))}
_MB = {"S1": [(320, 680)], "S2": [(340, 680), (335, 600)], "S3": [(620, 720)], "M1": [(660, 700), (620, 630)],
       "M2": [(650, 700), (600, 560), (560, 510)], "M3": [(700, 650), (690, 520), (670, 450)], "J1": [(380, 700)],
       "J2": [(370, 680), (380, 610)], "L1": [(690, 700)], "L2": [(720, 650), (740, 520)]}
WAYS["middleburg"] = {"unten": _MB, "oben": _mir(_MB, lambda x, y: (x, 864 - y))}
_CF = {"S1": [(560, 500)], "S2": [], "S3": [(560, 520), (470, 520)], "M1": [(600, 400), (570, 300)],
       "M2": [(600, 400), (580, 280), (510, 200)], "J1": [(610, 380)], "J2": [], "L1": [(600, 390), (560, 260), (470, 210)],
       "L2": [(590, 400), (500, 340)]}
WAYS["copperfield"] = {"rechts": _CF, "links": _mir(_CF, lambda x, y: (730 - x, y))}
_DR = {"S1": [(300, 720), (260, 650)], "S2": [(330, 700), (310, 610)], "S3": [(290, 700), (250, 560), (240, 460)],
       "M1": [(560, 740), (630, 660)], "M2": [(600, 760), (690, 700)], "M3": [], "J1": [(250, 760), (160, 700)], "J2": [],
       "L1": [(560, 720), (600, 610)], "L2": [(580, 720), (680, 600), (700, 530)]}
WAYS["deadrail"] = {"unten": _DR, "oben": _mir(_DR, lambda x, y: (x, 925 - y))}
_FD = {"S1": [(190, 500), (250, 470)], "S2": [(200, 510), (280, 500)], "S3": [(200, 500), (300, 460), (360, 430)],
       "M1": [(100, 400)], "M2": [(95, 420), (110, 300)], "J1": [], "J2": [], "L1": [(170, 440)],
       "L2": [(90, 420), (100, 280), (160, 190)]}
WAYS["fortdespair"] = {"unten": _FD, "oben": _mir(_FD, lambda x, y: (y, x))}
WAYS["fallscreek"] = {
    "unten": {"S1": [(830, 720)], "S2": [(690, 720)], "S3": [(830, 700), (830, 560)], "M1": [(650, 740)],
              "M2": [(600, 740), (520, 660), (460, 630)], "M3": [(640, 720), (630, 560), (600, 420), (570, 350)], "J1": [],
              "J2": [(560, 810), (420, 820), (340, 780)], "L1": [(600, 730), (520, 620)], "L2": [(600, 730), (520, 620), (490, 480)]},
    "oben": {"S1": [(800, 250), (820, 350)], "S2": [(760, 260), (720, 360)], "S3": [(820, 300), (830, 520)], "M1": [(700, 240)],
             "M2": [(470, 260), (440, 370)], "M3": [(700, 300), (650, 500), (630, 640)], "J1": [], "J2": [(380, 190)],
             "L1": [(480, 280)], "L2": [(480, 280), (450, 450)]}}
WAYS["castilla"] = {
    "unten": {"S1": [(600, 730), (680, 640)], "S2": [(640, 740), (760, 620), (790, 520)], "S3": [(540, 690)],
              "M1": [(430, 700), (340, 670)], "M2": [(430, 700), (330, 640), (300, 580)], "J1": [(430, 700), (300, 700), (160, 660)],
              "J2": [], "L1": [(430, 700), (300, 650), (230, 560)], "L2": [(650, 760)]},
    "oben": {"S1": [(600, 230)], "S2": [(650, 180)], "S3": [(520, 250)], "M1": [(560, 250), (600, 350)], "M2": [(400, 250), (330, 320)],
             "J1": [], "J2": [(480, 300)], "L1": [(380, 260), (290, 380)], "L2": []}}
WAYS["alpenstadt"] = {
    "unten": {"S1": [(300, 770), (440, 720), (490, 690)], "S2": [(350, 760), (560, 760), (700, 740)], "S3": [(350, 770), (520, 760)],
              "M1": [(110, 640), (90, 500), (180, 290)], "M2": [(110, 640), (85, 450), (110, 250), (300, 170)],
              "M3": [(110, 640), (100, 520), (260, 450)], "J1": [(110, 640), (140, 520)], "J2": [(110, 640), (90, 480), (120, 380)],
              "J3": [(400, 790), (620, 820), (760, 800)], "L1": [(110, 640), (90, 480), (200, 400), (300, 330)],
              "L2": [(110, 640), (150, 520), (320, 480)]},
    "oben": {"S1": [(830, 380), (780, 440)], "S2": [(830, 380), (870, 520)], "S3": [(830, 390), (800, 480)], "M1": [(720, 150), (560, 200)],
             "M2": [(760, 180)], "M3": [(760, 200), (640, 280)], "J1": [(760, 250)], "J2": [], "J3": [(840, 380), (890, 470)],
             "L1": [(720, 150), (500, 170)], "L2": [(720, 170), (560, 250), (480, 330)]}}
WAYS["kanal"] = {
    "unten": {"S1": [(280, 640), (350, 580)], "S2": [(220, 600), (240, 480), (280, 420)], "S3": [(210, 600), (230, 520)],
              "M1": [(420, 870), (560, 830), (620, 760)], "M2": [(450, 870), (650, 860), (750, 820)], "M3": [(420, 860), (520, 790)],
              "J1": [], "J2": [(190, 620)], "L1": [(440, 870), (600, 840), (690, 720)], "L2": [(100, 600), (70, 450), (100, 340)]},
    "oben": {"S1": [(600, 260), (550, 360)], "S2": [(550, 200), (430, 230)], "S3": [(560, 220), (460, 270)],
             "M1": [(850, 400), (800, 500)], "M2": [(880, 450), (870, 580)], "M3": [(780, 400), (720, 450)], "J1": [],
             "J2": [(540, 190), (380, 170), (280, 250)], "L1": [(860, 380)], "L2": [(540, 160), (380, 120)]}}
WAYS["faust"] = {
    "unten": {"S1": [(700, 890), (560, 880)], "S2": [(720, 800), (620, 720)], "S3": [(850, 760)], "M1": [(700, 900), (450, 900)],
              "M2": [(720, 860), (580, 800)], "J1": [], "J2": [(700, 870)], "L1": [(700, 880), (520, 860)], "L2": [(740, 780), (680, 680)]},
    "oben": {"S1": [(130, 320), (140, 500)], "S2": [(260, 320), (340, 470)], "S3": [(300, 230)], "M1": [(110, 320), (100, 550)],
             "M2": [(180, 330), (200, 450)], "J1": [(170, 300)], "J2": [(260, 330), (340, 520), (400, 620)],
             "L1": [(100, 320), (90, 600), (180, 800)], "L2": [(240, 320)]}}


# ---------------------------------------------------------------- Zusätzliche Stellen (2026-12-20: alle guten Stellen je Panzertyp)
# Quelle je Karte: wikiwiki.jp/wotblitz (Seite = japanischer Kartenname), Laufweg = 4. Wert (Zwischenpunkte vom nächsten Start)
def _m(items, fx):
    return [(c, fx(*p), t, [fx(*q) for q in v]) for c, p, t, v in items]


def _add(name, side, items):
    SPOTS[name][side] = list(SPOTS[name][side]) + items


_hd = [
 ("S4", (650, 600), "Innere Straße im Osten: hull-down kämpfen, aber auf Schüsse vom Platz achten.", [(600, 720)]),
 ("S5", (228, 560), "Grube an den Gleisen im Westen: nur für Schwere mit starkem Turm und guter Rohrsenkung (z. B. Pershing).", [(235, 650)]),
 ("M4", (550, 565), "Am Platz: den Platz sichern und halten, bis die Schweren in der inneren Straße vorrücken. Flanker und Sniper am Platz ausschalten.", [(500, 700)]),
 ("J4", (640, 680), "Innere Straße im Osten: bewegliche Jagdpanzer drücken hier mit nach vorn und unterstützen die Mittleren am Platz.", [(590, 735)]),
 ("J5", (738, 715), "Äußere Straße im Osten hinter den Schweren: für schwer gepanzerte, langsame Jagdpanzer.", [(620, 770)]),
]
_add("himmelsdorf", "unten", _hd)
_add("himmelsdorf", "oben", _m(_hd, lambda x, y: (x, 940 - y)))

_add("mine", "unten", [
 ("M5", (190, 430), "Lücke und Felsen hinter der Mitte der Leuchtturm-Halbinsel: Angreifer am Hügel von der Seite treffen oder Gegner-Jagdpanzer hinten. Der Felsen blockt deren Sicht.", [(480, 790), (410, 720), (330, 640), (230, 540)]),
 ("L4", (765, 560), "Äußerstes Gebäude im Osten: Druck auf die Gegner-Mitte von hinten, ohne in den Kreis zu fahren.", [(720, 650)]),
 ("S5", (800, 445), "Kreis im Osten: nur schnelle Schwere, um Gegner herauszulocken. Nicht halten.", [(730, 640), (775, 520)]),
])
_add("mine", "oben", [
 ("M5", (165, 365), "Lücke und Felsen auf der Leuchtturm-Halbinsel: Angreifer am Hügel von der Seite treffen oder Gegner-Jagdpanzer hinten.", [(250, 300)]),
 ("L4", (765, 300), "Äußerstes Gebäude im Osten: Druck auf die Gegner-Mitte von hinten, ohne in den Kreis zu fahren.", [(660, 230)]),
 ("S5", (800, 330), "Kreis im Osten: nur schnelle Schwere, um Gegner herauszulocken. Nicht halten.", [(660, 240), (740, 290)]),
])

_ws = [
 ("S4", (420, 555), "Wüstenseite: habt ihr viele Mittlere, sie hier beim hull-down unterstützen und die Front nach vorn schieben.", [(330, 700)]),
 ("M5", (545, 470), "Kamm über dem Fort in der Mitte: Gegner auf der Stadtseite beschießen. Werden es weniger, runter und das Fort von hinten angreifen.", [(420, 720), (520, 600)]),
 ("J3", (470, 655), "Wüstenseite hinter den Mittleren: wie die Schweren mitspielen und Gegner beschießen, die sich zeigen.", [(360, 720)]),
]
_add("wuestensand", "unten", _ws)
_add("wuestensand", "oben", _m(_ws, lambda x, y: (x, 920 - y)))

_rf = [
 ("S4", (765, 215), "Gekrümmtes, enges Tal ganz im Nordosten: flach, Felsen blocken Kreuzfeuer. Nicht zu viele hinein, sonst können die hinteren nicht schießen.", [(800, 600), (800, 400), (785, 300)]),
 ("M3", (600, 400), "Büsche am inneren Weg: von hier siehst du den Weg im Nordosten und deckst ihn auf.", [(680, 600)]),
 ("M4", (430, 560), "Von Hügeln umschlossene Stelle in der Mitte, leicht Richtung Südwesten: drinnen hinter den Hügeln verstecken, die Senke ringsum wird beschossen.", [(600, 720), (500, 650)]),
 ("J3", (840, 815), "Busch in der Kartenecke: wichtigste Sniper-Stelle.", []),
 ("J4", (205, 780), "Bunker und Büsche im Südwesten: schießen und wieder verstecken. Dort wird heute seltener gekämpft.", [(600, 785), (400, 800)]),
]
_add("rockfield", "unten", _rf)
_add("rockfield", "oben", _m(_rf, lambda x, y: (960 - x, 960 - y)))

_mb = [
 ("S4", (650, 520), "Auf dem Hügel: Front halten, die Gegner in der Stadt sind von hier in Reichweite. Nicht hinunterfahren, der Hügel bricht Sichtlinien.", [(700, 650), (670, 580)]),
 ("M4", (500, 425), "Weg oberhalb der Kirche: wenn es stockt, hier hineindrücken und Aufmerksamkeit ziehen. Auf Gegner-Jagdpanzer achten.", [(650, 700), (560, 520)]),
 ("J3", (722, 600), "Auf dem Hügel einen Schritt zurück: viel Schaden machen und Gegenangriffe abwehren.", [(705, 690)]),
 ("J4", (565, 520), "Am Weg oberhalb der Kirche: von hier hältst du Flankenangriffe auf den Hügel auf.", [(650, 700), (595, 600)]),
]
_add("middleburg", "unten", _mb)
_add("middleburg", "oben", _m(_mb, lambda x, y: (x, 864 - y)))

_cf = [
 ("S4", (470, 560), "Unterer Absatz im Süden: Felsen als Deckung, schräg stellen. Von hier auch nach Norden helfen, aber Sniper aus dem Norden beachten.", [(580, 560)]),
 ("M3", (420, 250), "Mitte im Norden bei Erdhügeln und Rohren: hull-down hinter Deckung. Nicht allein über die Rohre hinaus.", [(600, 400), (500, 300)]),
 ("J3", (540, 210), "Schnelle Jagdpanzer: in den Norden zu den Mittleren und flexibel reagieren.", [(610, 380)]),
]
_add("copperfield", "rechts", _cf)
_add("copperfield", "links", _m(_cf, lambda x, y: (730 - x, y)))

_dr = [
 ("S4", (430, 560), "Richtung Dorf, wenn ihr keinen Jagdpanzer habt: zu zweit oder zu dritt auf einzelne Schwere, danach Jagdpanzer jagen.", [(420, 720)]),
 ("S5", (520, 640), "Mitte an den Bahnruinen und Zügen: langsame Schwere und schwere Jagdpanzer. Mit Ost und West abstimmen, nicht allein vor.", [(500, 740)]),
 ("M4", (360, 520), "Großer Felsen westlich der Mitte: aufdecken, mit genug Rohrsenkung den ersten Schuss abgeben.", [(380, 700)]),
 ("M5", (420, 470), "Beim Haus in der Mitte: stehen Gegner im westlichen Tal, von hier mit Rohrsenkung schießen.", [(400, 700), (410, 600)]),
]
_add("deadrail", "unten", _dr)
_add("deadrail", "oben", _m(_dr, lambda x, y: (x, 925 - y)))

_fd = [
 ("S4", (470, 500), "Burgseite außen: hull-down verteidigen und Gegner abbauen. Innen zur Mitte hin ist eine schlechte Stelle, nicht zu weit vor.", [(200, 520), (350, 510)]),
 ("M3", (300, 300), "Einer in die Mitte, um die Gegner in die Zange zu nehmen. Danach gemeinsam einzelne Gegner jagen.", [(180, 440), (240, 360)]),
 ("J3", (262, 500), "Hinter den eigenen Schweren an der Burgseite.", [(200, 515)]),
]
_add("fortdespair", "unten", _fd)
_add("fortdespair", "oben", _m(_fd, lambda x, y: (y, x)))

_add("fallscreek", "unten", [
 ("L3", (260, 640), "Anhöhe im Südwesten: Blick zu beiden Kartenenden, Flanken gegen die Brücke früh aufdecken. Nur wenige Schusslinien.", [(560, 810), (420, 820), (320, 720)]),
 ("M4", (600, 500), "Sind die Gegner geschwächt: aus der Mitte über den Fluss und hull-down von der Seite angreifen.", [(640, 720), (630, 600)]),
])
_add("fallscreek", "oben", [
 ("L3", (250, 350), "Anhöhe im Westen: Blick zu beiden Kartenenden, Flanken gegen die Brücke früh aufdecken. Nur wenige Schusslinien.", [(380, 190), (300, 270)]),
 ("M4", (610, 470), "Sind die Gegner geschwächt: aus der Mitte über den Fluss und hull-down von der Seite angreifen.", [(700, 300), (650, 400)]),
])

_add("castilla", "unten", [
 ("S4", (820, 560), "Unterer Weg unter dem Berg im Südosten: hull-down möglich, aber Mittlere aus der Mitte treffen dich hier.", [(700, 760), (800, 660)]),
 ("S5", (180, 640), "Ganz im Westen vorsichtig vor: am ersten Fluss warten Jagdpanzer auf der Anhöhe im Nordwesten (umgestürzter Baum).", [(430, 700), (250, 700)]),
 ("J3", (720, 705), "Berg nahe dem eigenen Start: Gegner-Schwere beschießen. Ohne Ziel schnell die Stelle wechseln.", [(620, 760)]),
])
_add("castilla", "oben", [
 ("S4", (800, 380), "Unterer Weg unter dem Berg im Osten: hull-down möglich, aber Mittlere aus der Mitte treffen dich hier.", [(650, 200), (780, 280)]),
 ("M3", (430, 300), "Gabelung zwischen Kirchhügel und Kreis: hinter den Häusern aufdecken und Gegner-Schwere und -Jagdpanzer am Berg im Osten beschießen.", [(450, 240)]),
 ("J3", (700, 150), "Berg nahe dem eigenen Start: Gegner-Schwere beschießen.", [(600, 180)]),
 ("J4", (545, 380), "Hinter Häusern nahe dem Kreis in der Stadt: Gegner-Schwere beschießen.", [(520, 250)]),
])

_add("alpenstadt", "unten", [
 ("S4", (280, 430), "Front im Nordwesten: hull-down neben den Mittleren.", [(110, 640), (150, 520)]),
])
_add("alpenstadt", "oben", [
 ("S4", (480, 300), "Front im Nordwesten: hull-down neben den Mittleren.", [(720, 170), (560, 250)]),
])

_add("kanal", "unten", [
 ("S4", (200, 420), "Rand der Senke im Nordwesten: hull-down, Gegner-Jagdpanzer und -Schwere in der Mitte aufdecken. Nicht aus der Deckung heraus schießen.", [(200, 600), (190, 500)]),
 ("J3", (90, 250), "Ecke im Nordwesten: bekannte Sniper-Stelle.", [(100, 600), (70, 400)]),
])
_add("kanal", "oben", [
 ("S4", (300, 350), "Rand der Senke im Nordwesten: hull-down, Gegner-Jagdpanzer und -Schwere in der Mitte aufdecken. Nicht aus der Deckung heraus schießen.", [(540, 190), (400, 250)]),
 ("J3", (115, 145), "Ecke im Nordwesten: bekannte Sniper-Stelle.", [(540, 160), (300, 110)]),
])

_add("faust", "unten", [
 ("M3", (600, 520), "Büsche am Basiskreis: den Nordosten aufdecken, wenn genug Verbündete im Südwesten sind.", [(720, 800), (650, 650)]),
 ("M4", (330, 760), "Tunnel unter dem Raketensilo: dem hull-down-Kampf in der Südwestecke in die Flanke fahren.", [(700, 880), (450, 840)]),
 ("S4", (800, 560), "Unter dem Gebäude beim Punkt D: Angriffsweg. Der Hang vom Obergeschoss verdeckt die Sicht dahinter.", [(850, 760), (830, 650)]),
])
_add("faust", "oben", [
 ("M3", (430, 460), "Büsche am Basiskreis: den Nordosten aufdecken, wenn genug Verbündete im Südwesten sind.", [(250, 320), (350, 400)]),
 ("M4", (250, 720), "Tunnel unter dem Raketensilo: dem hull-down-Kampf in der Südwestecke in die Flanke fahren.", [(130, 320), (150, 600)]),
 ("S4", (470, 260), "Unter dem Gebäude beim Punkt C: Angriffsweg. Der Hang vom Obergeschoss verdeckt die Sicht dahinter.", [(300, 230)]),
])

_add("normandie", "unten", [
 ("S4", (530, 520), "Häuser westlich der Absturzstelle: Nahkampf, die Häuser halten Feuer aus dem Osten ab.", [(600, 850), (540, 700)]),
 ("M3", (330, 650), "Westseite über den Klippen: sind die Gegner-Jagdpanzer aufgedeckt, ein Weg zum Durchbrechen.", [(420, 850), (380, 750)]),
])
_add("normandie", "oben", [
 ("S4", (530, 470), "Häuser westlich der Absturzstelle: Nahkampf, die Häuser halten Feuer aus dem Osten ab.", [(575, 215), (540, 330)]),
 ("M3", (330, 360), "Westseite über den Klippen: sind die Gegner-Jagdpanzer aufgedeckt, ein Weg zum Durchbrechen.", [(400, 200), (380, 280)]),
])

_add("oasispalms", "unten", [
 ("S4", (120, 150), "Nordwestlich der Stadt: Blick auf die Basis und Gegnern in die Seite, die sich in der Stadt verstecken.", [(60, 230)]),
])

_add("yukon", "unten", [
 ("S3", (625, 205), "Richtung Punkt A ganz im Nordosten: möglich, aber riskant, nur mit beweglichen Schweren.", [(705, 480), (690, 330), (655, 250)]),
])
_add("yukon", "oben", [
 ("S3", (590, 150), "Richtung Punkt A ganz im Nordosten: möglich, aber riskant, nur mit beweglichen Schweren.", [(300, 110), (500, 110)]),
])

# ---------------------------------------------------------------- Nur defensive Startpositionen (2026-12-20, Wunsch von Mathias)
# Gezeigt werden nur Stellen, die man direkt nach dem Start anfährt und die nicht in die Mitte oder auf die Gegnerseite gehen.
# Ausgeblendet: Vorstöße, späte Züge im Gefecht und Stellen jenseits der Kartenmitte (Abstand eigener Start -> Gegner-Start).
ZU_OFFENSIV = {
    "himmelsdorf": "S2 S3 M2 M4 L2 L3 J4",
    "mine": "unten:L2 unten:M5",
    "wuestensand": "S3 M3 M5 unten:L2",
    "rockfield": "M2 L2",
    "middleburg": "M3 M4 L2",
    "deadrail": "S3",
    "fortdespair": "S3 M3 unten:L2",
    "fallscreek": "S3 M3 M4 L2",
    "castilla": "unten:S2",
    "alpenstadt": "unten:S2 unten:M2 unten:J3",
    "kanal": "unten:L1 oben:L1 oben:J2 oben:S4",
    "faust": "S2 M4 S4 oben:J2 oben:L1",
    "normandie": "S3 M3",
    "oasispalms": "unten:S1 M2 unten:L2",
    "molendijk": "M2",
    "newbay": "L1",
}


def _nur_defensiv():
    for name, codes in ZU_OFFENSIV.items():
        for side in SPOTS[name]:
            weg = {c.split(":")[-1] for c in codes.split() if ":" not in c or c.split(":")[0] == side}
            ways = WAYS.get(name, {}).get(side, {})
            rest = [sp for sp in SPOTS[name][side] if sp[0] not in weg]
            # Laufweg an die Stelle hängen, dann je Panzertyp neu durchnummerieren
            rest = [(c, p, t, v[0] if v else ways.get(c)) for c, p, t, *v in rest]
            n = {}
            out = []
            for c, p, t, v in rest:
                n[c[0]] = n.get(c[0], 0) + 1
                out.append((c[0] + str(n[c[0]]), p, t, v))
            SPOTS[name][side] = out


_nur_defensiv()


CREDIT = '<p class="map-credit">Kartenbild: Wargaming (Screenshot aus dem Spiel). Diese Seite ist inoffiziell und wird nicht von Wargaming unterstützt.</p>'


def mode_switch(name):
    """Umschalter Begegnung / Herrschaft für eine Karte."""
    if name in herr.PUNKTE:
        second = '<button type="button" data-mode="h">Herrschaft</button>'
    elif name in herr.NUR_BEGEGNUNG:
        second = '<button type="button" disabled title="Diese Karte gibt es nur in Begegnung">Herrschaft gibt es hier nicht</button>'
    else:
        second = '<button type="button" disabled title="Die Lage der Basen ist noch nicht belegt">Herrschaft (folgt)</button>'
    return ('<div class="map-switch map-mode" role="group" aria-label="Modus">\n'
            '        <button type="button" data-mode="b" class="on">Begegnung</button>\n'
            f'        {second}\n      </div>')


def write_lists(html_path):
    """Schreibt die nummerierten Positionen als Listen in karten.html (je Karte und Seite)."""
    ids = {"himmelsdorf": "himmelsdorf", "mine": "mine", "wuestensand": "wuestensand", "rockfield": "rockfield", "middleburg": "middleburg",
           "copperfield": "copperfield", "deadrail": "deadrail", "fortdespair": "fortdespair",
           "fallscreek": "fallscreek", "castilla": "castilla", "alpenstadt": "alpenstadt", "kanal": "kanal", "faust": "faust", "normandie": "normandie", "oasispalms": "oasispalms", "molendijk": "molendijk", "yukon": "yukon", "newbay": "newbay", "lagune": "lagune", "malinowka": "malinowka"}
    h = open(html_path, encoding="utf-8").read()
    for name, sec in ids.items():
        i = h.index(f'id="karte-{sec}"')
        j = h.index("</section>", i)
        part = h[i:j]
        part = re.sub(r'\s*<ul class="map-plan[^>]*>.*?</ul>', "", part, flags=re.S)
        part = re.sub(r'\s*<p class="map-top">.*?</p>', "", part, flags=re.S)
        part = re.sub(r'\s*<p class="map-credit">.*?</p>', "", part, flags=re.S)
        orig = os.path.exists(os.path.join(OUT, "orig", name + ".jpg"))
        if orig:
            part = re.sub(r'(<img class="map-img"[^>]*>)', r'\1\n      ' + CREDIT, part, count=1)
        has_h = name in H_SPOTS
        modes = [("b", {side: [(sp[0], sp[1], herr.ohne_punkte(sp[2])) for sp in items] for side, items in SPOTS[name].items()})]
        if has_h:
            modes.append(("h", H_SPOTS[name]))
        part = re.sub(r'\s*<div class="map-switch map-mode".*?</div>', "", part, flags=re.S)
        part = part.replace('<div class="map-switch" role="group" aria-label="Startseite">',
                            mode_switch(name) + '\n      <div class="map-switch" role="group" aria-label="Startseite">', 1)
        lists = ""
        for mode, by_side in modes:
            for side, items in by_side.items():
                lists += f'\n      <ul class="map-plan map-spots" data-mode="{mode}" data-side="{side}">\n'
                for sp in sorted(items, key=lambda q: ("SMLJ".index(q[0][0]), int(q[0][1:]))):
                    code, txt = sp[0], sp[2]
                    lists += (f'        <li><i class="cls-n" title="{CLS_NAME[code[0]]} {code[1:]}">{icon_html(code[0])}{code[1:]}</i> '
                              f'<span>{txt}</span></li>\n')
                lists += "      </ul>"
        lists += '\n      <p class="map-top"><a href="#kartenuebersicht">↑ Zur Kartenübersicht</a></p>'
        part = part.rstrip() + lists + "\n    "
        part = re.sub(r'\.svg\?v=\d+"( data-v="\d+")?', '.svg?v=13" data-v="13"', part, count=1)
        h = h[:i] + part + h[j:]
        mini = f"img/karten/orig/{name}-mini.jpg?v=1" if orig else f"img/karten/{name}-mini.svg?v=1"
        h = re.sub(rf'(<a class="map-tile done" href="#karte-{sec}"><img src=")[^"]+"', rf'\g<1>{mini}"', h)
    open(html_path, "w", encoding="utf-8").write(h)


if __name__ == "__main__":
    himmelsdorf()
    mine()
    wuestensand()
    rockfield()
    middleburg()
    copperfield()
    deadrail()
    fortdespair()
    fallscreek()
    castilla()
    alpenstadt()
    kanal()
    faust()
    normandie()
    oasispalms()
    molendijk()
    yukon()
    newbay()
    lagune()
    malinowka()
    write_lists(os.path.join(os.path.dirname(__file__), "..", "karten.html"))
    print("ok:", sorted(os.listdir(OUT)))
