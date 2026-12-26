"""Herrschaft (Supremacy): Basen, Stellen und Laufwege je Karte.

Koordinaten sind 0..1000 im Spielfeld (wie im fertigen Bild), nicht Bildpixel wie in karten.py.
Die Basen stammen aus Spielbildern von Mathias, auf denen A bis D zu sehen sind. Karten ohne Eintrag haben
noch keine belegten Basen; karten.html zeigt dort „Herrschaft (folgt)“.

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
