# World of Tanks Blitz – Stats

Web-App, die deine gespielten Runden in **World of Tanks Blitz** erkennt, auswertet und mit einer Note (S/A/B/C/D, 0–100 Punkte) bewertet.

![Beispiel](docs/screenshot.png)

## So funktioniert es

1. Die App fragt über die offizielle Wargaming-API deine Panzerstatistik ab und merkt sich den Stand.
2. Du spielst. Bei der nächsten Prüfung (automatisch alle 10 Sekunden, im Hintergrund-Tab etwa einmal pro Minute, solange die Seite offen ist, oder per Knopf) vergleicht sie den neuen Stand mit dem alten.
3. Hat ein Panzer genau ein Gefecht mehr, sind das die exakten Werte dieser Runde: Schaden, erhaltener Schaden, Abschüsse, Aufklärung, Treffer, Sieg/Niederlage, Überleben, EP.
4. Jede Runde wird bewertet und bekommt konkrete Hinweise. Oben siehst du die Bewertung der ganzen Session.

Wurden zwischen zwei Prüfungen mehrere Runden mit demselben Panzer gespielt, liefert Wargaming nur deren Summe. Sie erscheinen dann als einzelne Runden, aber ohne Einzelwerte und Note, und zählen in den Session-Werten mit. Das passiert, wenn die App beim Spielen geschlossen war. Wargaming aktualisiert die Statistik meist einige Minuten nach dem Gefecht.

### Spielerprofil

Oben in der App steht eine Übersicht über den ganzen Account:

- **Einschätzung**: Spielertyp mit kurzer Beschreibung, größte Stärke und größte Baustelle, Trend der letzten 7 und 30 Tage, stärkste und schwächste Panzer und Stufen, Veränderung seit dem letzten Besuch.
- **Übersichtskarten** für Schaden, Siege, Gefechte und Spielstil, jeweils mit Erklärung und konkretem Tipp.
- **Verlaufsdiagramme** für Schadensverhältnis, Schaden, EP und Siegquote. Die App speichert dafür bei jedem Besuch einen Stand pro Tag im Browser, der Verlauf wächst also mit der Zeit.
- **Spielstil im Detail**: Gefechte pro Jahr, Aufklärung, Schüsse, Feuerrate, Trefferquote, Abschüsse, Überlebensrate, Rest-HP, Lebenszeit und Meisterschaftsabzeichen, jeweils im Vergleich zum Server-Richtwert.

Wargaming veröffentlicht keine Serverdurchschnitte. Die Richtwerte (`js/profile.js`, `BENCH`) sind deshalb Näherungen für einen typischen aktiven Spieler. Schaden und EP werden an die gefahrenen Panzer angepasst (90 % der HP, gewichtet nach Gefechten).

### Bewertung

Die Gewichte hängen vom Panzertyp ab (`js/classes.js`), die Tabelle steht in der App unter „So funktioniert die Bewertung“. Schaden, Abschüsse, Aufklärung und Treffer werden mit dem ersten vorhandenen Wert verglichen:

1. Schnitt aller Spieler auf dem Panzer (BlitzStars-Werte geladen, mindestens 100 Spieler)
2. eigener Schnitt auf dem Panzer (ab 10 Gefechten)
3. Richtwert für Stufe und Typ

50 Punkte heißen etwa „so gut wie der Vergleichswert“. S ab 80, A ab 65, B ab 50, C ab 35, darunter D.

## Benutzen

1. App öffnen (siehe unten).
2. Spielername und Server eingeben, „Suchen“. Die Startseite zeigt immer zuerst die Spielerauswahl. Das geht für jeden Spieler, jeder hat seinen eigenen Verlauf. Zuletzt angesehene Spieler stehen als Schnellwahl darunter, „Spieler wechseln“ führt zurück.
3. Direktlink für einen Spieler: `https://asbe-arch.github.io/WoTB-Stats/Spielername` (z. B. `.../WoTB-Stats/Nameless_221`). Für andere Server `?server=com` oder `?server=asia` anhängen. Alte Links wie `?spieler=Name&server=eu` funktionieren weiter. Technik: GitHub Pages liefert für unbekannte Adressen `404.html`, die zur App weiterleitet; die App stellt die Adresse per `history` wieder her.

Eine Wargaming Application-ID (Typ „Mobile“) ist in `index.html` hinterlegt (`window.WOTB_CONFIG`), niemand muss eine eigene eintragen. Nutzer sehen und ändern sie in der App nicht; zum Tauschen den Wert in `index.html` ändern.

## Stream-Widget für OBS

Eine eigene Seite `widget.html` zeigt Battles, Winrate, Damage AVG und Damage Ratio der aktuellen Session (dieselben Werte wie „Aktuelle Session“ in der App), dazu EP, passend als Browserquelle in OBS. Aktualisiert sich alle 10 Sekunden.

Link: `https://asbe-arch.github.io/WoTB-Stats/widget.html?spieler=Name&server=eu`. In der App öffnen die Knöpfe „Stream-Widget öffnen“ und „Widget-Link kopieren“ den Link für den gewählten Spieler.

| Parameter | Wirkung |
|---|---|
| `spieler=Name` | Spielername (Pflicht) |
| `server=eu` | `eu`, `com` oder `asia` |
| `hintergrund=aus` | ohne dunklen Kasten, nur Schrift |
| `layout=senkrecht` | Werte untereinander |
| `neu=1` | Session beim Laden auf 0 setzen |
| `demo=1` | Testdaten ohne Wargaming-Verbindung |

Neue Session: Maus über das Widget, dann erscheint oben rechts „Neue Session“ (in OBS: Quelle rechtsklicken → „Interagieren“). Ist das Widget über „Stream-Widget öffnen“ im selben Browser offen, startet der Knopf auch in der App eine neue Session, und umgekehrt setzt „Neue Session“ in der App auch das Widget auf 0. Automatisch beginnt eine neue Session, sobald du nach mindestens 3 Stunden ohne Gefecht wieder spielst. App und Widget lesen dafür die Gefechtszeiten von Wargaming und kommen so auch in OBS (eigener Speicher) zum selben Ergebnis. Das Widget lädt neue Versionen selbst nach (Prüfung alle 5 Minuten), der Session-Stand bleibt dabei erhalten.

## Starten

Die App besteht nur aus statischen Dateien, kein Build nötig.

- Einfach `index.html` im Browser öffnen, oder
- lokal ausliefern: `npm start` (bzw. `python3 -m http.server 8080`) und http://localhost:8080 öffnen.

Alle Daten bleiben im Browser (localStorage).

## Replay auswerten

`replay.html` (Menü „Replay“) liest eine Replay-Datei (`.wotbreplay`) direkt im Browser, ohne Hochladen und ohne KI. Zu sehen sind Fahrweg, Schüsse und Treffer auf der Karte, der Zeitablauf und die Werte beider Teams. Gegner erscheinen nur, solange sie aufgedeckt waren. Das Replay wird nicht gespeichert.

Dazu berechnet die Seite einen **besseren Fahrweg** (gelb auf der Karte) und Tipps in Textform, ebenfalls ohne KI: Für jeden Ort und jeden Abschnitt der Runde prüft sie mit den Geländehöhen, Häusern und Felsen der Karte, welche aufgedeckten Gegner freie Schusslinie hatten, und sucht den fahrbaren Weg mit der besten Bilanz aus eigenen Zielen und Gefahr. Stellen der Kartenseite zählen etwas mehr, die Gegnerhälfte weniger. Grenzen: Nicht aufgedeckte Gegner fehlen, und auf einen anderen Weg hätten die Gegner anders reagiert.

In Chrome und Edge am PC lässt sich ein Replay-Ordner festlegen (`js/replay-folder.js`): Solange die Seite offen ist, zeigt sie automatisch das neueste Replay daraus. Der Browser gibt Ordner unter `AppData` nicht frei, dort speichert das Spiel aber normalerweise. Der Replay-Ordner muss deshalb woanders liegen, zum Beispiel in einem Unterordner von „Dokumente“, auf den eine Verzeichnisverbindung (`mklink /J`) am alten Ort zeigt.

## Daten sichern

„Alles exportieren“ (ganz unten in der App) legt alle Spieler, Runden, Tagesverläufe, Einstellungen und die BlitzStars-Werte als eine JSON-Datei im Download-Ordner ab. „Export importieren“ führt so eine Datei mit den vorhandenen Daten zusammen: Vorhandene Runden bleiben, fehlende kommen dazu, gleiche Gefechte zählen nicht doppelt. Ein vorhandener Sammeleintrag wird durch einzelne Runden ersetzt, wenn die Datei genau diese Gefechte vollständig enthält. Es bleibt bei höchstens 500 Einträgen je Spieler. Nicht enthalten ist der Zwischenspeicher mit Panzernamen von BlitzKit, er lädt sich selbst neu.

## Entwicklung

- `js/rating.js` – Bewertungslogik
- `js/replay-coach.js` – besserer Fahrweg und teure Momente, `js/replay-tips.js` – Texte dazu, `js/replay-terrain.js` – Sichtlinien und Fahrwege im Gelände
- `data/gelaende/` – Höhen und feste Hindernisse je Karte, erzeugt von `scripts/gelaende.py`; `js/replay-spots.js` – Stellen der Kartenseite, erzeugt von `scripts/replay_stellen.py` (nach Änderungen an den Karten neu aufrufen)
- `js/replay.js` – Leser für Replay-Dateien, `js/replay-view.js` – Oberfläche dazu, `js/replay-maps.js` – Kartendaten (Bilder in `img/replay/`)
- `js/profile.js` – Profil-Kennzahlen, Richtwerte, Verlauf, Einschätzung
- `js/profile-view.js` – Darstellung des Profils (Diagramme, Balken)
- `js/tracker.js` – Erkennung neuer Runden durch Vergleich der Statistik
- `js/api.js` – Wargaming-API (EU, NA, Asien)
- `js/app.js` – Oberfläche
- `js/backup.js` – Export und Import aller gespeicherten Daten
- `vergleich.html`, `js/compare.js`, `js/vergleich.js` – Seite „Panzervergleich“ (zwei Panzer nebeneinander)

Tests: `npm test` (Node 18+).
