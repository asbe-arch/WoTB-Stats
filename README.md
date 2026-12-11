# WoT Blitz Rundenauswertung

Web-App, die deine gespielten Runden in **World of Tanks Blitz** erkennt, auswertet und mit einer Note (S/A/B/C/D, 0–100 Punkte) bewertet.

![Beispiel](docs/screenshot.png)

## So funktioniert es

1. Die App fragt über die offizielle Wargaming-API deine Panzerstatistik ab und merkt sich den Stand.
2. Du spielst. Bei der nächsten Prüfung (per Knopf oder automatisch jede Minute) vergleicht sie den neuen Stand mit dem alten.
3. Hat ein Panzer genau ein Gefecht mehr, sind das die exakten Werte dieser Runde: Schaden, erhaltener Schaden, Abschüsse, Aufklärung, Treffer, Sieg/Niederlage, Überleben, EP.
4. Jede Runde wird bewertet und bekommt konkrete Hinweise. Oben siehst du die Bewertung der ganzen Session.

Wurden zwischen zwei Prüfungen mehrere Runden mit demselben Panzer gespielt, werden sie zu einem Eintrag zusammengefasst. Wargaming aktualisiert die Statistik meist einige Minuten nach dem Gefecht.

### Bewertung

| Teil | Gewicht | Vergleich mit |
|---|---|---|
| Schaden | 45 % | deinem Schnitt auf dem Panzer (ab 10 Gefechten), sonst der HP des Panzers |
| Abschüsse | 15 % | deinem Schnitt |
| Sieg | 15 % | – |
| Überleben | 10 % | – |
| Trefferquote | 8 % | deinem Schnitt |
| Aufklärung | 7 % | deinem Schnitt |

50 Punkte heißen „so gut wie sonst“. S ab 80, A ab 65, B ab 50, C ab 35, darunter D.

## Benutzen

1. App öffnen (siehe unten).
2. Spielername und Server eingeben, „Auswerten“. Das geht für jeden Spieler, jeder hat seinen eigenen Verlauf. Zuletzt angesehene Spieler stehen als Schnellwahl darunter, „Spieler wechseln“ führt zurück.
3. Direktlink für einen Spieler: `index.html?spieler=Name&server=eu` (Server: `eu`, `com`, `asia`).
4. Ohne Wargaming-Verbindung kannst du alles mit „Demo ausprobieren“ testen.

Eine Wargaming Application-ID (Typ „Mobile“) ist in `index.html` hinterlegt (`window.WOTB_CONFIG`), niemand muss eine eigene eintragen. Unter „Erweitert“ kann man sie durch eine eigene ID von [developers.wargaming.net](https://developers.wargaming.net/applications/) ersetzen.

## Starten

Die App besteht nur aus statischen Dateien, kein Build nötig.

- Einfach `index.html` im Browser öffnen, oder
- lokal ausliefern: `npm start` (bzw. `python3 -m http.server 8080`) und http://localhost:8080 öffnen.

Alle Daten bleiben im Browser (localStorage).

## Entwicklung

- `js/rating.js` – Bewertungslogik
- `js/tracker.js` – Erkennung neuer Runden durch Vergleich der Statistik
- `js/api.js` – Wargaming-API (EU, NA, Asien)
- `js/demo.js` – simulierte API für den Demo-Modus
- `js/app.js` – Oberfläche

Tests: `npm test` (Node 18+).
