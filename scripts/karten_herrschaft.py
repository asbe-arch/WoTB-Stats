"""Herrschaft (Supremacy): Basen, Stellen und Laufwege je Karte.

Koordinaten sind 0..1000 im Spielfeld (wie im fertigen Bild), nicht Bildpixel wie in karten.py.
Die Basen stammen aus Spielbildern von Mathias, auf denen A bis D zu sehen sind, oder (ab himmelsdorf) aus den
Kartendaten von blitzinfo.app (Spielversion 12.0), auf unsere Bilder umgerechnet. Karten ohne Eintrag haben noch keine
belegten Basen; karten.html zeigt dort „Herrschaft (folgt)“. Oasenpalmen fehlt, weil unser Bild einen anderen
Kartenaufbau zeigt als die Kartendaten.

Einträge je Seite:
  ("=S1", "A")                    Stelle S1 aus der Begegnung, hilft bei Basis A (Text bleibt)
  ("=S1", "A", "neuer Text")      dieselbe Stelle mit eigenem Text
  ("S", (x, y), "A", "Text", [Zwischenpunkte])   neue Stelle; die Nummern vergibt karten.py
Die Aufteilung der Panzertypen auf die Flanken folgt wikiwiki.jp/wotblitz (je Karte) und den BlueStacks-Guides zu
Kupferfeld und Normandie; die genauen Punkte direkt an den Basen sind eigene Platzierung.
"""

NUR_BEGEGNUNG = {"mine"}  # laut wikiwiki.jp und blitzinfo.app ohne Herrschaft

PUNKTE = {
    "copperfield": {"A": (510, 752), "B": (501, 531), "C": (500, 201)},
    "alpenstadt": {"A": (302, 238), "B": (529, 545), "C": (848, 859)},
    "yukon": {"A": (794, 168), "B": (676, 456), "C": (383, 278), "D": (285, 668)},
    "faust": {"A": (148, 857), "B": (519, 478), "C": (501, 146), "D": (838, 524)},
    "molendijk": {"A": (225, 259), "B": (541, 515), "C": (775, 746)},
    "newbay": {"A": (766, 226), "B": (124, 671), "C": (484, 887)},
    "normandie": {"A": (196, 480), "B": (482, 472), "C": (762, 586), "D": (757, 385)},
    "lagune": {"A": (845, 861), "B": (506, 515), "C": (435, 86), "D": (78, 443)},
    "himmelsdorf": {"A": (160, 501), "B": (459, 675), "C": (645, 358), "D": (881, 534)},
    "wuestensand": {"A": (307, 455), "B": (722, 453), "C": (887, 448)},  # Bild sitzt 55 höher als die Kartendaten
    "rockfield": {"A": (232, 763), "B": (414, 574), "C": (658, 309)},
    "middleburg": {"A": (175, 371), "B": (326, 657), "C": (738, 543)},
    "deadrail": {"A": (140, 517), "B": (477, 513), "C": (912, 556)},
    "fortdespair": {"A": (267, 271), "B": (440, 440), "C": (674, 691)},
    "fallscreek": {"A": (201, 497), "B": (494, 520), "C": (795, 529)},
    "castilla": {"A": (80, 498), "B": (556, 513), "C": (863, 495)},
    "kanal": {"A": (122, 101), "B": (487, 327), "C": (392, 656), "D": (772, 751)},
    "malinowka": {"A": (297, 756), "B": (670, 343), "C": (896, 95)},
}


def _spiegeln(liste, f):
    return [e if e[0][0] == "=" else (e[0], f(*e[1]), e[2], e[3], [f(*q) for q in e[4]]) for e in liste]


_CF = [
    ("=S3", "A", "Hügel direkt an der Basis: einnehmen und mit dem Turm über die Kuppe halten. Die Basis im Süden ist die Hauptaufgabe der Schweren."),
    ("=S1", "A"), ("=S4", "A"), ("=S2", "A"),
    ("=M1", "C"), ("=M2", "C", "Hügel im Norden: die Basis einnehmen helfen und von hier halten. Mit Basis C und B zusammen gewinnt ihr meist nach Punkten."),
    ("=M3", "C", "Erdhügel und Rohre zwischen Norden und Mitte: von hier hilfst du an C und siehst auf B."),
    ("=L1", "C", "Direkt neben der Basis im Norden: als Erster einnehmen, nach etwa 15 Sekunden gehört sie euch. Dann in Deckung und aufdecken."),
    ("=L2", "B"), ("=J1", "C"), ("=J3", "C"), ("=J2", "A"),
]

_LG = [
    ("S", (85, 365), "D", "Ruinen direkt an der Basis im Nordwesten: hier kämpfen die Schweren. Einnehmen und zwischen den Ruinen als Wand halten.", [(70, 660), (125, 480)]),
    ("=S2", "D"), ("=J1", "D"),
    ("=M1", "A"), ("=M2", "A"), ("=L1", "A"), ("=J2", "A"),
    ("S", (400, 640), "B", "Felsen vor der engen Mitte: sind genug Schwere an den Ruinen, hält hier einer die Basis in der Mitte mit.", [(250, 740), (310, 680)]),
    ("M", (330, 590), "B", "Felsen am Rand der Mitte: von hier erreichst du B und kannst den Schweren an den Ruinen helfen.", [(250, 740), (290, 670)]),
    ("L", (470, 580), "B", "Kurzer Weg zur Mitte: B früh einnehmen, solange beide Teams außen kämpfen. Wer B und A hat, liegt klar vorn.", [(250, 740), (320, 660), (400, 620)]),
    ("J", (285, 670), "B", "Zweite Reihe hinter den Felsen: Gegner beschießen, die auf die Basis in der Mitte fahren.", [(240, 750)]),
]

_WS = [
    ("=M1", "A"), ("=S3", "A"), ("=M2", "A"), ("=J2", "A"), ("=J3", "A"),
    ("L", (360, 520), "A", "Kurzer Weg durch die Dünen: A früh einnehmen, dann hinter den Kamm zurück und aufdecken.", [(300, 760), (390, 610)]),
    ("=S1", "B", "Häuserreihe vor der Mitte: von hier hältst du B. An den Häuserecken anwinkeln, der Platz selbst liegt tiefer und hat kaum Deckung."),
    ("=M3", "B"), ("=L1", "B"), ("=J1", "B"),
    ("M", (650, 560), "B", "Westrand der Stadt neben dem Bahndamm: B im Blick, die Häuser schützen dich zur Stadt hin.", [(640, 780), (635, 660)]),
    ("=S2", "C", "Äußere Häuserreihe: von hier hältst du C. Als Gruppe bleiben und gemeinsam schießen."),
    ("L", (955, 560), "C", "Außen herum: C früh einnehmen, dann hinter die Häuser zurück. Die Schweren halten die Basis.", [(880, 790), (960, 680)]),
    ("J", (880, 660), "C", "Zweite Reihe hinter den Schweren: gerade Linie auf C.", [(850, 770)]),
]

_DR = [
    ("=S1", "A"), ("=S2", "A"), ("=J1", "A", "Büsche am Kartenrand: Blick in die Senke und auf A."), ("=J2", "A"), ("=M3", "A"),
    ("L", (165, 600), "A", "Westlicher Weg: A früh einnehmen, dann in den Baumreihen aufdecken.", [(250, 880), (190, 740)]),
    ("=S3", "B", "Eigener Dorfrand: B zu zweit oder zu dritt halten, die Häuser geben Deckung."),
    ("=S4", "B"), ("=M4", "B"),
    ("L", (430, 615), "B", "Vor dem ersten Haus im Dorf: B früh einnehmen und sofort hierher zurück.", [(420, 800)]),
    ("=M1", "C"), ("=M2", "C"), ("=L1", "C"),
    ("=L2", "C", "Felsen vor C: die Basis früh einnehmen, dann von hier aufdecken."),
    ("J", (930, 640), "C", "Bäume am Ostrand: gerade Linie auf C, mit dem Kartenrand im Rücken.", [(700, 880), (880, 850), (945, 740)]),
]

# Malinowka, Start unten; für Start oben an der Diagonale gespiegelt
_MW = [
    ("S", (935, 205), "C", "Am Kartenrand direkt vor C: die Basis hinter der Windmühle halten, Hügel und Bäume als Deckung nutzen.", [(940, 600), (965, 480), (940, 320)]),
    ("L", (945, 135), "C", "C früh einnehmen, bevor die Schweren da sind. Danach zurück und aufdecken.", [(940, 600), (965, 480), (950, 280)]),
    ("J", (950, 345), "C", "Baumgruppe am Kartenrand: Linie auf den Weg zu C, hinter den eigenen Schweren.", [(940, 600), (970, 480)]),
    ("M", (735, 425), "B", "Höfe am eigenen Rand von B: die Häuser geben Deckung. Einnehmen, dann hinter die Hauswand zurück.", [(710, 720), (770, 560)]),
    ("M", (375, 805), "A", "Hügel neben A: hier kämpfen meist nur wenige Gegner. Zu zweit mit einem Leichten nehmen und halten.", [(660, 860), (620, 945), (450, 945), (340, 880)]),
    ("L", (290, 840), "A", "Am eigenen Rand entlang statt über das Eis: A früh einnehmen, dann hinter dem Hügel aufdecken.", [(660, 860), (620, 945), (450, 945)]),
    ("J", (440, 865), "A", "Hügel am Ufer des Sees: von hier triffst du Gegner, die über das Eis zu A fahren.", [(660, 860), (620, 945), (500, 940)]),
]

STELLEN = {
    "copperfield": {
        "rechts": _CF + [
            ("S", (665, 510), "B", "Hinter den abgestellten Fahrzeugen neben der Halle: nur, wenn A sicher ist. Von hier hältst du Gegner von der Basis in der Mitte fern.", [(850, 600), (780, 500)]),
        ],
        "links": _CF + [
            ("S", (330, 510), "B", "An der Südseite der großen Halle: nur, wenn A sicher ist. Von hier hältst du Gegner von der Basis in der Mitte fern.", [(120, 590), (200, 510)]),
        ],
    },
    "alpenstadt": {
        "unten": [
            ("=M1", "A"), ("=L1", "A", "Nordwesten aufdecken und A früh einnehmen. Danach neben den Hügeln bleiben, nicht im Kreis stehen."),
            ("=J2", "A"), ("=J1", "A"), ("=S3", "A"),
            ("=M2", "B", "Mitte am Fluss: von hier hilfst du an A und triffst Gegner auf der Brücke zu B."),
            ("=L2", "B"),
            ("=S1", "B", "Stadt von Südwesten: langsam und gerade Richtung B. An Hausecken anwinkeln."),
            ("S", (487, 595), "B", "Westrand der Stadt direkt an der Basis: einnehmen, dann hinter die Hausecke zurück. Hier treffen die Schweren aufeinander.", [(300, 770), (470, 715)]),
            ("=S2", "C", "Südausgang der Stadt: von hier hältst du Gegner auf, die von der Burg bei C kommen."),
            ("M", (740, 935), "C", "Am Südrand entlang zur Burg: C einnehmen, wenn die Gegner in der Stadt gebunden sind.", [(270, 940), (480, 965), (620, 955)]),
            ("J", (650, 960), "C", "Südrand hinter der Brücke: Gegner beschießen, die an der Burg C einnehmen wollen.", [(270, 940), (480, 970)]),
        ],
        "oben": [
            ("=L1", "A", "Nordwesten aufdecken und A früh einnehmen. Danach neben den Hügeln bleiben, nicht im Kreis stehen."),
            ("=M1", "A"), ("=S4", "A"), ("=M2", "A"), ("=J2", "A"), ("=J1", "A"), ("=M3", "A"),
            ("=L2", "B"),
            ("=S1", "B", "Stadt von Norden über die Ostbrücke: langsam Richtung B. An Hausecken anwinkeln."),
            ("S", (635, 490), "B", "Straße am Nordrand der Stadt: von hier kommst du an B heran, ohne über den offenen Platz zu fahren.", [(850, 400), (820, 480)]),
            ("=S3", "B"), ("=S2", "C"), ("=J3", "C"),
            ("L", (950, 745), "C", "C an der Burg liegt nah an eurem Start: früh einnehmen, dann weiter aufdecken.", [(945, 420), (965, 600)]),
            ("M", (805, 710), "C", "Ostrand der Stadt: von hier hilfst du an C und den Schweren in der Stadt.", [(870, 400), (880, 560)]),
        ],
    },
    "yukon": {
        "oben": [
            ("=S3", "A"), ("=S2", "A"), ("=S1", "A"), ("=J1", "A"),
            ("S", (315, 262), "C", "Zwischen den beiden Felsen: C liegt nah an eurem Start. Einnehmen und mit den Felsen als Deckung halten.", [(230, 180)]),
            ("M", (445, 262), "C", "Ostseite von C: die Basis halten und Gegner beschießen, die vom Sägewerk kommen.", [(250, 180), (330, 255)]),
            ("L", (383, 215), "C", "C sofort einnehmen, dann weiter zum Aufdecken in die Mitte.", [(280, 130), (290, 250)]),
            ("J", (240, 255), "C", "Hinter C nahe dem Start: Gegner beschießen, die auf die Basis fahren.", []),
            ("=M1", "C"), ("=L2", "B"), ("=J2", "D"), ("=M2", "D"), ("=L1", "D"),
            ("S", (300, 595), "D", "Zwischen Felsen und D: die Basis auf eurer Westseite halten. Nicht gleichzeitig allein am Holzplatz kämpfen, sonst ist das Team geteilt.", [(110, 370), (330, 440), (345, 530)]),
        ],
        "unten": [
            ("=S2", "A"), ("=S1", "A"), ("=S3", "A"),
            ("S", (700, 385), "B", "Zwischen den Felsen nördlich von B: die Basis einnehmen und hinter dem Felsen halten.", [(870, 560), (875, 430), (830, 370)]),
            ("=M1", "B"), ("=J1", "B"),
            ("L", (630, 375), "B", "B früh einnehmen, dann hinter dem Felsen Richtung Holzplatz aufdecken.", [(870, 560), (880, 420), (800, 350)]),
            ("=L2", "B"),
            ("S", (355, 695), "D", "Felsen neben D: die Basis halten und hinter dem Felsen nachladen.", [(700, 825), (560, 790), (470, 730)]),
            ("=L1", "D"), ("=M2", "D"), ("=J2", "D"),
        ],
    },
    "faust": {
        "unten": [
            ("=S2", "D"),
            ("L", (915, 500), "D", "Außen an D vorbei: die Basis früh einnehmen und dabei hinter der Mauer bleiben, die Mitte sieht D.", [(940, 740), (930, 620)]),
            ("J", (815, 705), "D", "Unterhalb von D nahe dem Start: Gegner beschießen, die auf die Basis fahren.", [(890, 780)]),
            ("=L2", "B"), ("=M3", "B", "Büsche an B: den Nordosten aufdecken, wenn genug Verbündete im Südwesten sind."), ("=J1", "B"),
            ("=M1", "A", "Südwestecke früh nehmen: hier entscheidet sich das Gefecht, denn A ist die einzige Basis im Südwesten. Bunker und Senke für hull-down nutzen."),
            ("=S1", "A"), ("=L1", "A"), ("=M2", "A"), ("=J2", "A"),
            ("L", (225, 865), "A", "A früh einnehmen, dann hinter das Raketensilo zurück und aufdecken.", [(700, 945), (400, 940)]),
        ],
        "oben": [
            ("=S2", "C"),
            ("S", (445, 150), "C", "Rampe vor C: hinter den Mauern einnehmen und halten. Die Mitte sieht C, also nicht offen stehen.", [(250, 100), (350, 120)]),
            ("L", (570, 55), "C", "Oben an C vorbei: die Basis früh einnehmen, dann den Nordosten aufdecken.", [(260, 50), (420, 45)]),
            ("J", (300, 140), "C", "Vor dem eigenen Start: Gegner beschießen, die auf C fahren.", []),
            ("=L1", "B"), ("=M3", "B", "Büsche an B: den Nordosten aufdecken, wenn genug Verbündete im Südwesten sind."), ("=J1", "B"),
            ("=M1", "A", "Südwestecke früh nehmen: hier entscheidet sich das Gefecht, denn A ist die einzige Basis im Südwesten. Bunker und Senke für hull-down nutzen."),
            ("=S1", "A"), ("=M2", "A"),
            ("L", (125, 785), "A", "A früh einnehmen, dann hinter die Bunker zurück und aufdecken.", [(35, 280), (30, 600), (60, 760)]),
        ],
    },
    "molendijk": {
        "unten": [
            ("=L1", "A", "Dorf im Nordwesten: A früh einnehmen, dann Gegner-Leichte und -Mittlere aufdecken. Grate und Hindernisse als Deckung nutzen."),
            ("=L2", "A"), ("=M1", "A"),
            ("M", (225, 350), "A", "Häuser südlich von A: die Basis halten und hinter den Häusern nachladen.", [(65, 700), (80, 480), (150, 400)]),
            ("=J1", "A"), ("=S3", "B"),
            ("J", (400, 665), "B", "Häuser am Fluss: von hier triffst du Gegner auf dem Hügel in der Mitte. Nicht in den Fluss fahren.", [(300, 780)]),
            ("=S1", "C"), ("=S2", "C"), ("=J2", "C"),
            ("L", (770, 820), "C", "Am Südrand der Stadt entlang: C einnehmen, wenn die Gegner-Schweren noch unterwegs sind.", [(320, 860), (520, 810), (680, 810)]),
        ],
        "oben": [
            ("=L1", "A", "Dorf im Nordwesten: A früh einnehmen, dann Gegner-Leichte und -Mittlere aufdecken. Grate und Hindernisse als Deckung nutzen."),
            ("=L2", "A"), ("=M1", "A"),
            ("M", (325, 215), "A", "Häuser nordöstlich von A: die Basis halten und hinter den Häusern nachladen.", [(620, 75), (400, 120)]),
            ("=S3", "B"),
            ("M", (610, 390), "B", "Hügel am nahen Flussufer: B im Blick, ohne durch den offenen Fluss zu fahren.", [(690, 230), (680, 340)]),
            ("J", (750, 370), "B", "Hügel vor der Brücke: Gegner in der Mitte beschießen, danach die Schweren in der Stadt unterstützen.", [(800, 290)]),
            ("=J1", "B"), ("=S1", "C"), ("=S2", "C"), ("=J2", "C"),
            ("L", (855, 745), "C", "Durch die Stadt zu C: die Basis früh einnehmen, danach hinter die Häuser zurück.", [(875, 400), (885, 560), (865, 660)]),
        ],
    },
    "newbay": {
        "unten": [
            ("=M1", "A"), ("=M2", "A"),
            ("L", (785, 295), "A", "Über die Rampe zu A: die Basis früh einnehmen und sofort wieder runter. Oben bist du vom Hang gegenüber gut zu treffen.", [(880, 660), (835, 560), (795, 410)]),
            ("=J1", "A"),
            ("=S1", "C", "Park neben C: hull-down gegen Gegner aus dem Westen. Von hier hältst du C."),
            ("L", (425, 885), "C", "C liegt nah an eurem Start: sofort einnehmen, dann im Park aufdecken.", [(720, 925), (560, 915)]),
            ("M", (475, 785), "C", "Straße zwischen Park und Häusern: C gegen Flanken aus der Mitte sichern. Auf Sniper von oben achten.", [(720, 925), (560, 905), (470, 870)]),
            ("=J2", "C"), ("=S2", "B"),
        ],
        "oben": [
            ("=M2", "A"), ("=M1", "A"),
            ("L", (725, 170), "A", "Obere Straße bis zu A: die Basis früh einnehmen und sofort wieder runter. Oben bist du vom Hang gegenüber gut zu treffen.", [(400, 200), (600, 200)]),
            ("=J2", "A"),
            ("=S1", "B"), ("=S2", "B"),
            ("L", (125, 600), "B", "B liegt nah an eurem Start: sofort einnehmen, dann Richtung Park aufdecken.", [(65, 400), (70, 530)]),
            ("M", (265, 590), "B", "Zwischen den Häusern östlich von B: die Basis gegen Flanken aus der Mitte sichern.", [(65, 400), (130, 510), (260, 525)]),
            ("J", (70, 470), "B", "Straße vom Start nach Süden: gerade Linie auf die freie Fläche bei B.", []), ("=J1", "B"),
        ],
    },
    "normandie": {
        "unten": [
            ("S", (250, 595), "A", "Hügel im Westen bei den Bunkern: A halten, die Stelle eignet sich für gepanzerte Schwere. Nur zu zweit, der Weg ist weit.", [(340, 860), (290, 760), (260, 680)]),
            ("=J2", "A"), ("=L2", "B"), ("=S3", "B"),
            ("=L1", "B", "Büsche am Rand der Mitte: B früh einnehmen, dann verstecken und aufdecken."),
            ("M", (440, 625), "B", "Westlich der Straße vor B: die Basis halten und Gegner beschießen, die vom Hang kommen.", [(420, 830), (435, 720)]),
            ("=M1", "B"), ("=S1", "C"), ("=S2", "C"), ("=M2", "C"), ("=J1", "C"),
            ("L", (810, 610), "C", "C liegt auf eurer Seite: sofort einnehmen, dann Richtung D aufdecken.", [(730, 800), (745, 660)]),
            ("S", (725, 655), "C", "Häuser direkt südlich von C: die Basis hält man am besten von hier. Die Böschungen an der Straße zu D verdecken lange Schusslinien.", [(725, 800)]),
        ],
        "oben": [
            ("S", (255, 390), "A", "Hügel im Westen bei den Bunkern: A halten, die Stelle eignet sich für gepanzerte Schwere. Nur zu zweit, der Weg ist weit.", [(395, 170), (380, 275), (310, 350)]),
            ("=J2", "A"), ("=L2", "B"), ("=S3", "B"),
            ("=L1", "B", "Büsche am Rand der Mitte: B früh einnehmen, dann verstecken und aufdecken."),
            ("M", (445, 335), "B", "Westlich der Straße vor B: die Basis halten und Gegner beschießen, die vom Hang kommen.", [(425, 190)]),
            ("=M1", "B"), ("=S1", "D"), ("=S2", "D"), ("=M2", "D"), ("=J1", "D"),
            ("L", (815, 385), "D", "D liegt auf eurer Seite: sofort einnehmen, dann Richtung C aufdecken.", [(720, 130), (750, 280)]),
            ("S", (725, 310), "D", "Häuser direkt nördlich von D: die Basis hält man am besten von hier. Die Böschungen an der Straße zu C verdecken lange Schusslinien.", [(715, 160)]),
        ],
    },
    "lagune": {
        "unten": _LG + [
            ("L", (125, 500), "D", "D früh einnehmen, dann an die Schweren übergeben und zur Mitte wechseln.", [(100, 680)]),
        ],
        # Die Karte ist an der Diagonale Nordwest-Südost gespiegelt; bei Start oben ist C die Ruinen-Basis
        "oben": [("S", (365, 85), "C", "Ruinen direkt an der Basis im Norden: hier kämpfen die Schweren. Einnehmen und zwischen den Ruinen als Wand halten.", [(660, 70), (480, 125)]),
                 ("=S2", "C"), ("=J1", "C"), ("=M1", "A"), ("=M2", "A"), ("=L1", "A"), ("=J2", "A")]
        + _spiegeln([e for e in _LG if len(e) == 5 and e[2] == "B"], lambda x, y: (y, x)) + [
            ("L", (500, 125), "C", "C früh einnehmen, dann an die Schweren übergeben und zur Mitte wechseln.", [(680, 100)]),
        ],
    },
    "himmelsdorf": {
        "unten": [
            ("=J1", "A"), ("=S3", "A"), ("=M1", "A"),
            ("=L1", "A", "Häuser neben den Gleisen: A am Bahnhof früh einnehmen, dann von den Häuserecken aufdecken."),
            ("M", (165, 640), "A", "Bahnsteig südlich von A: hinter den Waggons bleiben und die Basis halten.", [(200, 780)]),
            ("=M2", "B", "Häuser am Südrand des Platzes: B liegt nah an eurem Start. Gut für Panzer mit Rohrsenkung."),
            ("L", (520, 715), "B", "B sofort einnehmen, dann von hier auf den Platz schauen. Diese Basis darf nicht verloren gehen.", [(345, 830), (350, 720)]),
            ("S", (590, 705), "B", "Straße hinter der Häuserzeile: B gegen Gegner vom Platz halten, ohne selbst auf den Platz zu fahren.", [(640, 850), (640, 710)]),
            ("=J2", "B"),
            ("=J3", "C", "Straße vor dem Start: lange Linie nach Norden Richtung C. Du nimmst die Basis nicht ein, störst aber Gegner dort."),
            ("=S2", "D"), ("=S1", "D"), ("=J4", "D"),
            ("L", (915, 590), "D", "D in der Oststraße früh einnehmen, dann an die Schweren übergeben.", [(760, 795), (890, 745), (930, 680)]),
        ],
        "oben": [
            ("=J1", "A"), ("=S3", "A"), ("=M1", "A"),
            ("=L1", "A", "Häuser neben den Gleisen: A am Bahnhof früh einnehmen, dann von den Häuserecken aufdecken."),
            ("M", (165, 360), "A", "Bahnsteig nördlich von A: hinter den Waggons bleiben und die Basis halten.", [(200, 220)]),
            ("=M2", "B", "Häuser an der Nordwestecke des Platzes: von hier störst du Gegner, die B halten wollen, und bleibst in Deckung."),
            ("L", (640, 290), "C", "C sofort einnehmen, dann von hier auf den Platz schauen. Diese Basis darf nicht verloren gehen.", [(640, 160)]),
            ("S", (560, 315), "C", "Straße hinter der Häuserzeile: C gegen Gegner vom Platz halten, ohne selbst auf den Platz zu fahren.", [(640, 170), (635, 240)]),
            ("M", (725, 310), "C", "Hinter dem Haus neben C: Flanken von Osten abfangen.", [(650, 160), (655, 270)]),
            ("=J2", "C"), ("=J3", "C"),
            ("=S2", "D"), ("=S1", "D"), ("=J4", "D"),
            ("L", (925, 455), "D", "D in der Oststraße früh einnehmen, dann an die Schweren übergeben.", [(770, 190), (890, 235), (930, 330)]),
        ],
    },
    "wuestensand": {
        "unten": _WS,
        "oben": _spiegeln(_WS, lambda x, y: (x, 895 - y)),
    },
    "rockfield": {
        "unten": [
            ("=S1", "A"), ("=M1", "A"), ("=J4", "A"),
            ("=L1", "A"),
            ("L", (300, 800), "A", "Südlicher Weg: A früh einnehmen, bevor die Schweren da sind, dann in Deckung.", [(650, 860), (520, 870), (400, 835)]),
            ("=S2", "B"), ("=J1", "B"), ("=J3", "B"),
            ("M", (485, 560), "B", "Senke neben B: die Hügel ringsum decken dich. B nur einnehmen, wenn die Schweren die Mitte halten, die Senke wird beschossen.", [(640, 770), (510, 700), (535, 630)]),
            ("=S3", "C"), ("=S4", "C"), ("=M2", "C"), ("=J2", "C"),
            ("L", (735, 340), "C", "Äußerer Weg im Nordosten: C früh einnehmen, dann hinter die Felsen zurück.", [(870, 640), (880, 470), (840, 380)]),
        ],
        "oben": [
            ("=S3", "A"), ("=S4", "A"), ("=J2", "A"),
            ("L", (155, 700), "A", "Äußerer Weg im Südwesten: A früh einnehmen, dann hinter die Felsen zurück.", [(110, 360), (110, 580), (140, 640)]),
            ("=S2", "B"), ("=M2", "B", "Büsche am inneren Weg neben B: die Basis einnehmen helfen und den Weg im Südwesten aufdecken."), ("=J1", "B"), ("=J3", "B"),
            ("=M3", "B", "Von Hügeln umschlossene Stelle nördlich von B: verstecken und Gegner beschießen, die in die Senke fahren."),
            ("S", (610, 240), "C", "Hügel direkt an C: überblickt fast die ganze Karte. Mit starker Frontpanzerung hull-down hinter den Felsbrocken, die Basis im Rücken.", [(330, 170), (470, 215)]),
            ("=M1", "C"), ("=L1", "C"), ("=J4", "C"),
            ("L", (690, 240), "C", "C früh einnehmen, dann hinter den Felsen aufdecken.", [(330, 150), (590, 125), (640, 190)]),
        ],
    },
    "middleburg": {
        "unten": [
            ("=S1", "B"), ("=J1", "B"), ("=J2", "B"),
            ("S", (330, 575), "B", "Straße nördlich von B: die Basis liegt nah an eurem Start, hier hältst du Gegner aus der Nordstadt auf. Anwinkeln, nicht allein weiter.", [(345, 830), (330, 750), (300, 690), (335, 640)]),
            ("M", (225, 680), "B", "Schräge Straße westlich von B: Flanken durch die Stadt abfangen und auf den Brunnenplatz schießen.", [(305, 840), (255, 750)]),
            ("L", (365, 540), "B", "B sofort einnehmen, dann hier an der Kreuzung zur Kirche aufdecken.", [(345, 830), (300, 700), (340, 620)]),
            ("=M1", "C"), ("=M2", "C"), ("=S4", "C", "Auf dem Hügel direkt vor C: die Front halten. Nicht hinunterfahren, der Hügel bricht Sichtlinien."),
            ("=L1", "C", "Hügelaufgang: C früh einnehmen, dann hierher zurück und melden, ob Gegner-Schwere hochkommen."),
            ("=S3", "C"), ("=J3", "C"), ("=J4", "C"),
        ],
        "oben": [
            ("=S1", "A"), ("=S2", "A"), ("=J1", "A"), ("=J2", "A"),
            ("S", (160, 285), "A", "Straße nördlich von A: die Basis liegt nah an eurem Start. Von hier hältst du die lange Straße nach Süden.", [(300, 120), (220, 215)]),
            ("L", (155, 460), "A", "A sofort einnehmen, dann am Südende der Häuser auf den Brunnenplatz schauen.", [(300, 120), (220, 215), (155, 290)]),
            ("M", (315, 440), "A", "Oststraße der Stadt: Flanken abfangen, die östlich an A vorbeifahren.", [(330, 150), (330, 300)]),
            ("=M1", "C"), ("=M2", "C"), ("=S4", "C", "Auf dem Hügel vor C: die Front halten. Nicht hinunterfahren, der Hügel bricht Sichtlinien."),
            ("=L1", "C", "Hügelaufgang: C früh einnehmen, dann hierher zurück und melden, ob Gegner-Schwere hochkommen."),
            ("=S3", "C"), ("=J3", "C"), ("=J4", "C"),
        ],
    },
    "deadrail": {
        "unten": _DR,
        "oben": _spiegeln(_DR, lambda x, y: (x, 1030 - y)),
    },
    "fortdespair": {
        "unten": [
            ("=M1", "A", "Über den Rand Richtung A: zügig fahren, die Mitte sieht den Weg."),
            ("=M2", "A", "Hütten südlich von A: die Basis halten und Gegnern in die Seite schießen, die auf die Mitte zufahren."),
            ("L", (200, 310), "A", "A früh einnehmen, dann hinter die Mauerreste zurück und aufdecken.", [(150, 660), (165, 460)]),
            ("=J1", "A"),
            ("=L1", "B", "Ruinen vor der Mitte: B kurz aufdecken und zurück. Die Basis oben am Hügel nicht allein einnehmen."),
            ("M", (345, 475), "B", "Hinter der Westmauer unterhalb von B: von hier unterbrichst du Gegner, die die Basis einnehmen.", [(265, 690), (325, 610)]),
            ("=J2", "B"),
            ("=S1", "C"), ("=S2", "C"), ("=S3", "C"), ("=J3", "C"),
            ("L", (610, 755), "C", "An der Burgmauer entlang: C früh einnehmen, dann an die Schweren übergeben.", [(300, 780), (480, 770)]),
        ],
        "oben": [
            ("=M1", "A", "Über den Rand Richtung A: zügig fahren, die Mitte sieht den Weg."), ("=J2", "A"),
            ("M", (345, 290), "A", "Mauerreste östlich von A: die Basis halten und Gegnern in die Seite schießen, die auf die Mitte zufahren.", [(650, 150), (470, 190)]),
            ("=L2", "A"),
            ("L", (290, 195), "A", "A früh einnehmen, dann hinter die Hütten zurück und aufdecken.", [(670, 140), (450, 155)]),
            ("=L1", "B"), ("=J1", "B"),
            ("M", (480, 365), "B", "Ruinen nördlich von B: von hier unterbrichst du Gegner, die die Basis einnehmen.", [(650, 150), (480, 210), (450, 300)]),
            ("=S1", "C"), ("=S2", "C"), ("=S3", "C"), ("=J3", "C"),
            ("L", (745, 640), "C", "An der Burgmauer entlang: C früh einnehmen, dann an die Schweren übergeben.", [(795, 310), (790, 450), (760, 550)]),
        ],
    },
    "fallscreek": {
        "unten": [
            ("=J2", "A"), ("=L2", "A"),
            ("M", (215, 610), "A", "Südwestrand der Stadt: A halten und Gegner abfangen, die westlich um die Stadt fahren.", [(580, 835), (430, 840), (270, 700)]),
            ("L", (150, 565), "A", "A ist weit weg, darum sofort losfahren: früh einnehmen, dann hinter den Felsen aufdecken.", [(580, 835), (430, 840), (220, 710)]),
            ("=M2", "B", "Südlich von B an der Stadt: die Basis halten und die Schweren an der Brücke von der Seite beschießen."),
            ("=L1", "B", "Büsche direkt an B: früh einnehmen, dann von hier Gegner aufdecken, die über den Fluss wollen."),
            ("S", (545, 610), "B", "Felsen am Westufer: B gegen Gegner halten, die von der Brücke herüberkommen. Nur, wenn genug Schwere an C sind.", [(615, 755), (575, 680)]),
            ("=S1", "C"), ("=S2", "C"), ("=M1", "C"), ("=J1", "C"),
            ("L", (790, 595), "C", "C an der Brücke früh einnehmen, dann hinter die Felsen zurück. Die Schweren halten die Basis.", [(800, 720), (790, 660)]),
        ],
        "oben": [
            ("=J2", "A"), ("=L2", "A"),
            ("M", (225, 420), "A", "Nordwestrand der Stadt: A halten und Gegner abfangen, die westlich um die Stadt fahren.", [(390, 195), (190, 300)]),
            ("L", (150, 440), "A", "A ist weit weg, darum sofort losfahren: früh einnehmen, dann hinter den Felsen aufdecken.", [(390, 190), (180, 230), (150, 350)]),
            ("=M2", "B", "An der Stadt neben B: die Basis halten und die Schweren an der Brücke von der Seite beschießen."),
            ("=L1", "B"),
            ("S", (545, 430), "B", "Felsen am Westufer: B gegen Gegner halten, die von der Brücke herüberkommen. Nur, wenn genug Schwere an C sind.", [(495, 270), (520, 350)]),
            ("=S1", "C"), ("=S2", "C"), ("=M1", "C"), ("=J1", "C"),
            ("L", (790, 400), "C", "C an der Brücke früh einnehmen, dann hierher zurück. Die Schweren halten die Basis.", [(815, 230), (770, 330)]),
        ],
    },
    "castilla": {
        "unten": [
            ("=J1", "A"), ("=S4", "A"), ("=M1", "A"),
            ("=L1", "A", "Rand des Kirchhügels: A unten an der Straße früh einnehmen, dann von hier aufdecken."), ("=M2", "A"),
            ("L", (110, 575), "A", "Zwischen Straße und Hang: A einnehmen, danach hinter die Häuser zurück.", [(460, 795), (240, 795), (110, 720)]),
            ("=S2", "B", "Häuserbogen südlich von B: Häuser als Deckung, mehrere Stellen zum hull-down nutzen."), ("=J2", "B"),
            ("M", (545, 630), "B", "Südeingang der Stadt: B im Blick. Dicht an den Häusern bleiben, durch die Lücken wird geschossen.", [(460, 795), (350, 745), (430, 695), (500, 665)]),
            ("=S1", "C"), ("=S3", "C"), ("=L2", "C"), ("=J3", "C"),
            ("L", (885, 590), "C", "Ostroute: C früh einnehmen, dann hinter den Berg zurück. Die Schweren halten die Basis.", [(800, 870), (930, 760), (915, 660)]),
        ],
        "oben": [
            ("=L1", "A", "Rand des Kirchhügels: A unten an der Straße früh einnehmen, dann von hier aufdecken."), ("=M2", "A"),
            ("L", (90, 415), "A", "Straße über die Westbrücke: A früh einnehmen, dann hinter das Ufer zurück.", [(420, 215), (270, 255), (125, 270)]),
            ("J", (165, 265), "A", "Häuser vor der Westbrücke: lange Linie über den Fluss auf A.", [(420, 215), (280, 250)]),
            ("=M3", "B"), ("=J2", "B"), ("=J4", "B"), ("=S3", "B"), ("=M1", "B"), ("=J1", "B"),
            ("L", (555, 430), "B", "Nordeingang der Stadt: B früh einnehmen und sofort hinter die Häuser zurück.", [(500, 200), (490, 310)]),
            ("=S1", "C"), ("=S2", "C"), ("=S4", "C"), ("=L2", "C"), ("=J3", "C"),
            ("L", (850, 410), "C", "Ostroute: C früh einnehmen, dann hinter den Berg zurück. Die Schweren halten die Basis.", [(700, 180), (890, 230), (885, 330)]),
        ],
    },
    "kanal": {
        "unten": [
            ("=J3", "A", "Ecke im Nordwesten neben A: Jagdpanzer nehmen diese Basis am besten ein, Schwere kommen von dort schlecht wieder weg."),
            ("=L1", "A", "A früh einnehmen, dann in der Senke aufdecken. Später nicht in der Mitte klumpen, sonst wird das Team eingekreist."),
            ("=S4", "A"),
            ("=S2", "B", "Hügel in der roten Senke: nur, wenn ihr viele Schwere seid. Als Wand hull-down stehen, nie allein."),
            ("=S3", "B", "Senke westlich der Brücke: hier wechseln Schwere ungesehen zwischen A und der Mitte."),
            ("=S1", "C", "Fabrik an der Brücke: von hier hältst du C und die Mitte. Gebäude als Deckung, sonst gerätst du ins Kreuzfeuer von beiden Seiten."),
            ("L", (325, 700), "C", "C liegt nah an eurem Start: sofort einnehmen, dann weiter aufdecken.", [(230, 690)]),
            ("M", (470, 700), "C", "Hügel südöstlich von C: Gegner abfangen, die durch die Senke im Süden kommen.", [(250, 690), (380, 725)]),
            ("=J1", "C"), ("=J2", "C"),
            ("=M1", "D", "Vor D im Südosten: Hauptweg der Mittleren. Wer ihn hält, hält D und sieht in die Mitte. Nur mit mehreren hinfahren."),
            ("=M2", "D"), ("=M3", "D"),
            ("L", (735, 830), "D", "Am Südrand entlang: D früh einnehmen, dann hinter die Kuppe zurück.", [(420, 945), (580, 920), (690, 900)]),
            ("J", (640, 880), "D", "Zweite Reihe am Südrand: Gegner beschießen, die auf D fahren.", [(420, 945), (560, 925)]),
        ],
        "oben": [
            ("=J2", "A", "Ecke im Nordwesten neben A: Jagdpanzer nehmen diese Basis am besten ein, Schwere kommen von dort schlecht wieder weg."),
            ("=L1", "A", "A früh einnehmen, dann in der Senke aufdecken. Später nicht in der Mitte klumpen, sonst wird das Team eingekreist."),
            ("=S2", "A", "Rote Senke im Nordwesten: nur, wenn ihr viele Schwere seid. Als Wand hull-down stehen, nie allein."),
            ("=S3", "B", "Rand der Senke vor B: Schwere wechseln hier ungesehen zwischen A und der Mitte."),
            ("=S1", "B", "Dorf an der Brücke: von hier hältst du B und die Mitte. Gebäude als Deckung, sonst gerätst du ins Kreuzfeuer von beiden Seiten."),
            ("L", (520, 255), "B", "B liegt nah an eurem Start: sofort einnehmen, dann weiter aufdecken.", [(620, 200)]),
            ("M", (575, 330), "B", "Häuser östlich von B: die Basis halten und Gegner abfangen, die über die Brücken kommen.", [(620, 215), (600, 280)]),
            ("J", (650, 245), "B", "Haus am Feld in zweiter Reihe: Gegner beschießen, die auf B fahren.", [(660, 200)]),
            ("=M1", "D", "Vor D im Südosten: Hauptweg der Mittleren. Wer ihn hält, hält D und sieht in die Mitte. Nur mit mehreren hinfahren."),
            ("=M2", "D"), ("=M3", "D"), ("=J1", "D"),
            ("L", (840, 675), "D", "Am Ostrand entlang: D früh einnehmen, dann hinter die Kuppe zurück.", [(955, 460), (940, 600)]),
        ],
    },
    "malinowka": {
        "unten": [("=S2", "C"), ("=S3", "C"), ("=S1", "B"), ("=M1", "B"), ("=M2", "B"), ("=L1", "B"), ("=J1", "B"),
                  ("=L2", "A"), ("=J2", "A")] + _MW,
        "oben": [("=S2", "C"), ("=S3", "C"), ("=J1", "C"), ("=S1", "B"), ("=M1", "B"), ("=M2", "B"), ("=L1", "B"), ("=J2", "B"),
                 ("=L2", "A"), ("=J3", "A")] + _spiegeln(_MW, lambda x, y: (1000 - y, 1000 - x)),
    },
}
# Kupferfeld ist links/rechts gespiegelt, die „=“-Stellen gibt es auf beiden Seiten mit derselben Nummer.

# In der Begegnung gibt es keine Punkte A bis D: Ortsangaben in den Texten dort ohne Buchstaben
OHNE_PUNKTE = [
    ("Hügel bei Punkt A: verteidigen", "Hügel im Süden: verteidigen"),
    ("Weiter auf den Hügeln Richtung Punkt C", "Weiter auf den Hügeln im Norden"),
    ("Hügel im Nordwesten bei Punkt A", "Hügel im Nordwesten"),
    ("Graben Richtung Punkt A", "Graben im Nordwesten"),
    ("aufdecken und um Punkt A kämpfen", "aufdecken und dort um die Hügel kämpfen"),
    ("Hügel im Norden Richtung Punkt A", "Hügel im Norden"),
    ("Gebäudes beim Punkt D", "Gebäudes im Osten"),
    ("Gebäudes beim Punkt C", "Gebäudes im Norden"),
    ("die Mitte schießt auf beide Punkte", "aus der Mitte wirst du hier beschossen"),
    ("Hohlweg südlich von Punkt C", "Hohlweg südöstlich der Mitte"),
    ("Hohlweg nördlich von Punkt D", "Hohlweg nordöstlich der Mitte"),
    ("Hang zwischen Punkt A und B", "Hang westlich der Mitte"),
    ("Hügel im Nordwesten beim Punkt A", "Hügel im Nordwesten"),
    ("Beim Punkt A im Nordwesten", "Dorf im Nordwesten"),
    ("Hang vor Punkt A", "Hang im Nordosten"),
    ("Richtung Punkt A ganz im Nordosten", "Ganz im Nordosten"),
    ("Nicht allein Richtung Punkt A", "Nicht allein weiter nach Nordosten"),
    ("freien Fläche bei Punkt B", "freien Fläche im Westen"),
    ("Richtung Hafen und Punkt A", "Richtung Hafen"),
    ("nahe dem Start Richtung Punkt C", "nahe dem Start"),
    ("nahe dem Start Richtung Punkt A", "nahe dem Start"),
    ("Freie Fläche beim Punkt B", "Freie Fläche im Westen"),
    ("Rampe beim Punkt A", "Rampe im Nordosten"),
    ("Ruinen im Nordwesten beim Punkt D", "Ruinen im Nordwesten"),
    ("Ruinen im Norden beim Punkt C", "Ruinen im Norden"),
    ("Beim Punkt A am Strand", "Am Strand im Südosten"),
    ("Vor dem Strand bei Punkt A", "Vor dem Strand"),
    ("Hang nördlich von Punkt A", "Hang nördlich vom Strand"),
    ("den Schweren beim Punkt D helfen", "den Schweren dort helfen"),
    ("den Schweren beim Punkt C helfen", "den Schweren dort helfen"),
]


def ohne_punkte(text):
    for alt, neu in OHNE_PUNKTE:
        text = text.replace(alt, neu)
    return text
