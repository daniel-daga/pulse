# Pulse – Projektbriefing (Zusammenfassung)

Stand 2026-12-10. Das Original ist das claude.ai-Doc
[Pulse – Handy-Game Projektbriefing](https://claude.ai/artifact/HSjqtfie3pprwzJbXtAAEu). Bei
Widersprüchen gilt der Code in `index.html`.

## Ziel und Rahmen

Ein Handy-Game, das sich über Teilen von selbst verbreitet: minimalistisch, billig, vorerst ohne
Monetarisierung.

- Budget praktisch null: keine Server, keine Accounts, kein Backend
- Keine Werbung, kein Tracking
- Zuerst Web-Game per Link, später optional App-Store-Version
- Weltweit, englische Oberfläche mit minimalem Text

## Spielkonzept

Eine Form (Kreis oder 3–6 Ecken) läuft auf eine dünne Zielkontur zu, der Spieler tippt, wenn beide übereinanderliegen. Eine
Geste, etwa 15 Sekunden pro Runde.

| Bewertung | Abweichung (Anteil der kurzen Seite) | Daily-Punkte | Farbe |
| --- | --- | --- | --- |
| Perfect | unter 0,8 % | 100 | Grün |
| Great | unter 2 % | 60 | Gelb |
| Okay | unter 4 % | 30 | Orange |
| Miss | darüber oder verpasst | 0 | Rot |

Formtypen: Normal (schrumpft), Reverse (wächst aus der Mitte), Wobble (Tempo schwankt), Blind
(verschwindet kurz vor dem Ziel), Salvo (nur Endless ab Form 12: 3–4 Formen im Takt, seit
2026-12-10).

Modi:
- **Daily #N:** 10 Formen, für alle gleich, ein Versuch pro Tag, maximal 1000 Punkte. Form 3 ist
  immer Reverse, ab Form 7 sind Blind-Runden möglich.
- **Endless:** bis zum ersten Miss, Bestwert lokal gespeichert.

Geteiltes Ergebnis:

```
PULSE #1  870/1000
🟩🟩🟨🟩🟩
🟧🟩🟥🟩🟩
```

## Viralitäts-Hebel

Gleiches Daily für alle, ein Versuch pro Tag, Emoji-Ergebnis per Knopf kopieren, kein Download,
in einer Sekunde verstanden, Clip-Momente (Blind-Runden, Perfect-Serien). Vorbild Wordle.

## Wettbewerb

Die Timing-Mechanik mit schrumpfenden Ringen gibt es mehrfach im App Store (RingLock, PulseHit, TapRingsAlign, Circle
TapTap, Ring Rush), alle als klassische Apps mit Werbung und ohne Link zum Teilen. Der
Unterschied muss in der Verbreitung liegen: Browser-Link statt App, Daily als Hauptmodus, keine
Werbung.

## Geplante Hooks (alle ohne Server)

| Hook | Idee | Aufwand |
| --- | --- | --- |
| Duell-Link | Gebaut 2026-12-12 als Challenge statt Geist (braucht den Leaderboard-Server): jeder Endless-Lauf im Leaderboard lässt sich herausfordern und als Link `?c=<id>` teilen, man spielt dieselben Formen gegen den Score, der erste Versuch zählt, eigenes Brett pro Challenge, Zähler „versucht / geschlagen“ an der Zeile. Ursprüngliche Idee: Seed und eigener Lauf in der URL, der Freund spielt gegen deinen Geist | mittel |
| Timing-Typ | Gebaut 2026-12-12 als 🎯 Sniper / ⚡ Rusher / 🐢 Lingerer / 🎲 Wildcard plus „6 ms off“ (eigene Zeile unter dem Raster, im Endscreen und auf der Karte). Idee: Sniper / Rusher / Zögerer / Chaot plus „Ø 6 ms daneben“ in der Share-Zeile | gering |
| Ring-Kette | Mini-Rangliste im `#`-Teil der URL, bis etwa 20 Glieder, nur für die Daily des Tages | mittel |
| Auto-Clip | 6-Sekunden-Clip im Hochformat per Nachrendern und MediaRecorder; braucht eigene Domain, iOS Safari testen | mittel |

Weitere Ideen: Rhythmus statt Reflex (Formen im Takt eines Beats, ausgearbeitet unten),
weltweiter Live-Wert (braucht einen kleinen Server, also nur mit Zustimmung).

## Ideen: Rhythmuspassagen und mehrere Kreise (Stand 2026-12-10)

Gebaut: Salve in Endless (2026-12-10). Empfohlene Reihenfolge: zuerst Salve in Endless, dann Doppelform.

| Idee | Was passiert | In 1 Sekunde verstanden? |
| --- | --- | --- |
| **Salve** | 3–4 Formen hintereinander im festen Abstand (z. B. 450 ms), alle von Anfang an konzentrisch sichtbar: der Abstand der Formen zeigt den Rhythmus. Jeder Treffer ein Ton, zusammen ein Motiv. Varianten: ungleiche Abstände (lang-kurz-kurz), beschleunigende Salve | ja |
| **Echo** | Ein Muster läuft einmal mit Ton vor, danach dasselbe Muster unsichtbar (wie Blind) aus dem Gedächtnis nachtippen | mit kurzem Moment |
| **Metronom-Form** | Leiser Beat im Hintergrund (pulsierender Rand), die Form landet absichtlich auf einem Off-Beat | mit kurzem Moment |
| **Doppelform** | Auf einer Scheibe schrumpft eine Form von außen, eine wächst von innen. Gleichzeitig = ein Tipp, versetzt = zwei Tipps | ja |
| **Zwei Scheiben** | Links und rechts je eine Scheibe mit eigener Form, ein Tipp zählt für die Form, die seinem Ziel zeitlich am nächsten ist; Polyrhythmus 2:3 möglich. Zwei-Daumen-Variante (Bildschirmhälften) bricht Ein-Tap, höchstens für Endless | mit kurzem Moment |
| **Köder** | Zwei Formen, nur die in voller Farbe zählt, Tipp auf den blassen = Miss | eher Frust als Share-Moment |

Technisch zu beachten:
- `G.ring` wird zu `G.rings[]`; `judge()` braucht pro Form die Zeit bis zum Ziel, also die
  Umkehrung von `rad()` (bei Wobble nur numerisch). Auto-Miss pro Form.
- Neue Typen nie einfach in den Daily-Pool von `spec()` aufnehmen, sonst ändern sich alle
  vergangenen Dailies. Nur ab einem Stichtag (`DAY >= N`) oder zuerst nur in Endless.
- Eine Passage bleibt im Share-Text ein Quadrat (z. B. die schlechteste Note der Salve), damit das
  Ergebnis bei 10 Emojis bleibt.

## Ideen: Formtyp ankündigen oder verstecken (Stand 2026-12-10, nur Ideen)

Heute steht der Typ (Reverse, Wobble, Blind) beim Start einer Form etwa 1,1 s lang über der
Scheibe (`NAMES`, `G.label` in `index.html`). Jede Form ist in `INK` gezeichnet, unabhängig vom
Typ. Zwei Stellschrauben in entgegengesetzte Richtung:

- **Schwerer: keine Beschriftung.** Der Typ zeigt sich erst an der Bewegung. Wobble und Blind
  werden so zur Überraschung, ein mögliches Clip-Moment.
- **Leichter: Farbe pro Typ.** Die Form trägt die Farbe seines Typs, die Beschriftung kann dann
  wegfallen und das Spiel kommt ohne Text aus. Achtung: Der Hintergrund wechselt pro Form durch
  `PAL` (8 Farben), jede Typfarbe muss auf allen gut lesbar sein. Für Farbenblinde lieber Farbe
  plus Strichmuster (z. B. gestrichelt für Wobble).

Beides lässt sich als Schwierigkeitskurve kombinieren: Beschriftung oder Farbe in den ersten
Formen bzw. im Warm-up, später ohne. Im Daily ändert das nur die Darstellung, nicht die Formen.

## Spielfluss: wo die Ideen hinpassen (Vorschlag, Stand 2026-12-10)

Fasst die beiden Ideen-Abschnitte oben zusammen. Gebaut ist bisher nur die Salve in Endless
(2026-12-10): ab Form 12 mit 22 % Wahrscheinlichkeit, 3 Formen im Abstand 0,42 s bei 80 % des
Tempos; ab Form 18 auch lang-kurz-kurz, ab Form 20 auch 4 Formen. Jeder Treffer spielt den
nächsten Ton eines Dur-Akkords. Die Salve zählt als eine Form (ein Quadrat, ein Punkt): Miss,
wenn mehr als die Hälfte der Tipps Miss sind, sonst der gerundete Durchschnitt der Noten.
Noch offen: Bei hohem Tempo oder im Querformat liegen die hinteren Formen anfangs außerhalb des
Bildschirms, man sieht den Rhythmus also nicht ganz von Anfang an. Am Handy prüfen.

**Endless als Eskalationsleiter.** Neues kommt zuerst in Endless (kein geteilter Seed, keine
Rücksicht auf vergangene Dailies). Die Ideen werden nicht zu eigenen Modi, sondern zu Stufen:

| Ab Form | Neu dazu |
| --- | --- |
| 1–4 | Normal |
| 5–8 | Reverse, Wobble (heute schon so) |
| 9+ | Blind (heute schon so) |
| ~12+ | Salve |
| ~16+ | Doppelform |
| ~20+ | Beschriftung fällt weg |
| ~25+ | Echo oder Zwei Scheiben |

Spätere Stufen werden zum Ziel und Gesprächsanlass („Hast du schon die Salven gesehen?“), ohne
mehr Text im Menü. Jedes neue Element zeigt beim ersten Auftauchen im Lauf kurz seinen Namen, wie
ein Mini-Warm-up, danach nicht mehr. Ein Lauf endet bei einer Salve erst, wenn die Salve als
Ganzes Miss ist, nicht bei einem einzelnen Fehltipp.

**Daily mit Twist des Tages (später).** Erst wenn sich etwas in Endless bewährt hat: ab einem
Stichtag (`DAY >= N`) bekommt jedes Daily einen Twist, z. B. Montag Salve, Dienstag Doppelform.
Der Twist steht in der Share-Zeile (`PULSE #23 · Echo  840/1000`), alle reden am selben Tag über
dasselbe. Eine Passage bleibt ein Quadrat, das Ergebnis bei 10 Emojis.

**Darstellung als Schwierigkeitskurve, kein Schalter.** Kein „Hard Mode“ im Menü. Farbe pro Typ
immer; Beschriftung nur beim ersten Auftauchen eines Typs pro Lauf, im Warm-up und in frühen
Endless-Formen; ganz oben in Endless auch keine Farbe mehr.

**Warm-up** bleibt bei den 4 Grundtypen; neue Elemente stellen sich in Endless selbst vor.

| Idee | Wo | Priorität |
| --- | --- | --- |
| Salve | Endless ab 12 (gebaut), später Daily-Twist | 1 |
| Beschriftung nur beim ersten Mal | überall | 2 (billig, testet „schwerer“) |
| Doppelform | Endless ab ~16, später Daily-Twist | 3 |
| Farbe pro Typ | überall, falls 2 sich als zu schwer zeigt | 4 |
| Echo, Metronom | Endless spät | später |
| Zwei Scheiben | Endless ganz spät, nur Ein-Tap-Variante | später |
| Köder | – | eher streichen |

Reihenfolge: Salve in Endless bauen, am Handy testen, erst dann über den Daily-Twist entscheiden.

## Ideen-Dump 2026-12-10 (vom Owner)

- **Endless mit Punkten:** gebaut. Punkte pro Note wie im Daily (`GR`), dazu die Formanzahl
  (HUD rechts: Formen und Best). Best = Punkte (`pulse_hi`), Share: `PULSE ∞  290 · 4 shapes · 2 perfect`.
- **„Daily Challenge“** statt „Daily“. Gebaut: Menü, Pause, Endscreen, Warm-up-Banner, Karte. Im
  HUD bleibt „Daily #N“ (sonst dreizeilig am Handy), Share-Zeile bleibt `PULSE #N`.
- **Ziel als dünne Kontur** statt gefüllter Scheibe. Gebaut: dunkle dünne Kontur (`disc()`), Innenfläche
  nur angedeutet, kein Schatten; beim Treffer kurz größer und dicker.
- **Mehr Formen:** gebaut (Kreis, 3–6 Ecken, 4 helle Farbtöne, Drehung ab Daily-Form 6 / Endless
  9, Farbwechsel ab Daily-Form 4 / Endless 7; Bewertung weiter über den Radius). Ursprüngliche Idee: Dreieck, Viereck, Fünfeck, Sechseck, Kreis, in verschiedenen Farben, mit
  verschiedenen Animationen (nur Zoom wie bisher, mit Drehung, Farbwechsel …). Zu beachten:
  Ziel und Form brauchen dieselbe Gestalt; bei Drehung beide gleich drehen oder Bewertung weiter
  über den Radius. Im Daily nur ab Stichtag (`DAY >= N`) oder mit eigenem RNG, damit `spec()`
  und vergangene Dailies gleich bleiben. Passt zur Idee „Farbe pro Typ“ oben.

## Ideen-Dump 2026-12-11 (vom Owner, nur Ideen, nichts gebaut)

- **Levels in Endless: Speedup, dann Ruhe.** Gebaut 2026-12-11 (Formen und Staub; die Musik bleibt
  gleich): Level = 10 Formen, Tempo als Sägezahn, Details in `CLAUDE.md`. Idee: Ein Abschnitt wird kurz schneller (Formen, Staub,
  Musik), am Ende des „Levels“ beruhigt sich alles und das nächste startet wieder etwas
  entspannter. Tempo also als Sägezahn statt als stetige Kurve. Zu beachten: Tempo steckt in
  `spec()`/`rad()` und muss für den Server-Replay (`server/rules.js`) gleich bleiben; der
  Staub-/Beat-Effekt ist reine Optik (`FL`, `beatK()`).
- **Salven eskalieren zum Levelende.** Gebaut 2026-12-11: Chance steigt im Level, die 10. Form
  ist ab Level 2 immer eine Salve. Idee: Mehr und dichtere Salven gegen Ende eines Levels, danach
  wieder Pause. Passt zum Sägezahn oben; heute ist die Salve eine feste 22-%-Chance ab Form 12.
- **Mehrere Formen nebeneinander.** Gebaut 2026-12-11 als „Scatter“ (ab Level 3, eine Salven-Variante
  mit kleinen Formen an eigenen Stellen, Ziele überlappen nie). Dazu: Salven wachsen bis 6 Formen,
  ab Level 5 keine Beschriftung mehr. Doppelform verworfen (Owner, 2026-12-11). Idee: Spielerisch wie eine Salve (mehrere Tipps hintereinander),
  aber an verschiedenen Stellen des Bildschirms, damit der Blick nicht immer in der Mitte klebt.
  Nah an „Zwei Scheiben“ oben, nur ohne Zwei-Daumen-Bedienung: weiter ein Tipp irgendwo zählt für
  die Form, die zeitlich dran ist.
- **Form zerbricht beim Miss.** Gebaut 2026-12-11: Beim Miss, der einen Endless-Lauf beendet,
  zerspringt die Form in Splitter (`shatter()`, 0,9 s). Reine Optik. Reduced motion: ohne Splitter.
- **Modus mit Leben.** Ein Miss kostet ein Leben statt den Lauf; Extraleben vielleicht mit Punkten
  erspielen (z. B. alle N Punkte, wie 1-Up). Noch zu bewerten: eigener Modus oder Endless-Variante,
  wie das zum Leaderboard passt (eigenes Board? Replay muss die Leben kennen).
- **Visual Transition alle 10 Formen („Wellen“).** Gebaut 2026-12-11 als einfache Version: Pause,
  „Level N“, Lichtblitz und Welle; die Palette wechselt wie bei jeder Form. Idee: Ein sichtbarer Levelwechsel, z. B. Wechsel von
  Theme-Palette oder Feld. Passt zu den Levels oben: Welle 10 = Levelende.
- **Spielfeldrand pulsiert im Beat.** Gebaut und wieder entfernt 2026-12-11: wirkte eher
  schwindelerregend.
- **Formen aus Partikeln.** Die Form ist eine Wolke aus Partikeln statt einer Neonröhre. Jede
  getroffene Form vermischt sich mit der Zielform in der Mitte, die Wolke wird mit jeder Welle
  dichter. Bei Welle 10 ist sie fest, explodiert („bäm“), nächste Welle beginnt leer. Gibt dem
  Level einen sichtbaren Fortschritt und ein Finale. Zu beachten: Die Kontur muss trotz Partikeln
  scharf genug zum Timen bleiben (Bewertung über den Radius); Performance am Handy prüfen (heute
  70 Staubpartikel, eine Form bräuchte deutlich mehr). Reine Optik, darf `spec()`/RNG nicht
  berühren.

## Parameter des Prototyps

- Startradius 62 % der kurzen Bildschirmseite, Zielkreis 10 bis 20 %
- Tempo Daily: 0,32 + 0,045 pro Form (Bildschirmanteil pro Sekunde)
- Tempo Endless: 0,28 + 0,022 pro Form, maximal 0,95
- Reverse-Formen laufen mit 55 % des Tempos

## Roadmap

1. Prototyp am Handy spielen, Schwierigkeit justieren (Treffer-Fenster, Tempo)
2. Duell-Link einbauen (als Challenge gebaut 2026-12-12)
3. Eigene Domain und kostenloses Hosting (GitHub Pages oder Netlify)
4. Soft-Launch im Freundeskreis, messen ob Ergebnisse geteilt werden
5. Kurze TikTok-Clips mit Blind-Runden und Perfect-Serien
6. Erst bei Erfolg: App-Store- und Google-Play-Version per Capacitor

## Offene Fragen

- Ist das Timing zu leicht oder zu schwer?
- Bleibt der Name Pulse? Domain verfügbar?
- Duell-Link, Rhythmus oder Live-Wert als Haupt-Twist?
- Salve, vorläufig entschieden: Note = gerundeter Durchschnitt (Miss bei mehr als der Hälfte
  Fehltipps), zählt als eine Form. Nach Handy-Test bestätigen oder ändern.
- Englische Oberfläche beibehalten oder zusätzlich Deutsch?
- GitHub Pages braucht bei einem privaten Repo einen bezahlten Plan, sonst Netlify oder ein
  eigenes öffentliches Pages-Repo.

## Ideen: neue Interaktionstypen und Bindung ohne Social (Stand 2026-12-12)

Alle unten gelten als machbar: ein Tap, Wertung bleibt nach `GR`, neue Typen zuerst nur in Endless
(nie ohne `DAY >= N` in den Daily-Pool). Bewusst verworfen: Stall (Form hält kurz an), Rush/Drift
(nicht lineares Tempo), Ghost des eigenen Bestlaufs.

Gebaut 2026-12-12: **Decoy**, **Lock**, **Bounce**, **Breath**, **Converge**, **Combo-Multiplikator**, **Shield**, **Mutators** (siehe `CLAUDE.md`).

### Formtypen

| Idee | Was passiert | Stand |
| --- | --- | --- |
| **Decoy** | Gestrichelte rote Form: Tipp = Miss, durchlassen = Perfect („Dodged“). Auch einzeln in einer Salve | gebaut |
| **Lock** | Form in Zielgröße dreht sich ein, Tipp wenn die Konturen deckungsgleich sind; Wertung nach dem Bogen, den die Ecken noch laufen müssen | gebaut |
| **Bounce** | Form schießt übers Ziel, prallt ab, erst der zweite Durchgang zählt; Tipp beim ersten = Miss | gebaut |
| **Breath** | Das Ziel atmet (Größe schwankt), die Form läuft linear; der Treffpunkt wandert. Wertung gegen den Zielradius zum Tippzeitpunkt | gebaut |
| **Converge** | Eine Form von außen, eine von innen; gleichzeitig ein Tipp, versetzt zwei (wie Doppelform oben) | gebaut (versetzt = Salve aus 2) |
| **Beat** | Form bewegt sich nur auf dem Beat (`bpm` des Songs) und landet auf einer Zählzeit; nach Gehör spielbar | machbar, Songtempo muss in `spec()`-Daten |
| **Strobe** | Blind-Variante: Form nur auf dem Beat sichtbar | machbar |

### Bindung (ohne Social)

| Idee | Was passiert | Stand |
| --- | --- | --- |
| **Combo-Multiplikator** | ×1 bis ×4, +1 je 5 Formen in Folge mit Great oder besser | gebaut |
| **Shield** | 10 Perfect-Formen laden einen Schild, der einen Miss abfängt | gebaut |
| **Mutators** | Vor dem Endless-Lauf Risiken wählen gegen Punktebonus: Blind +50 %, Fast (+20 % Tempo) +30 %, Decoys (ab Form 5, doppelt so oft) +20 %, No shield +20 %; Boni addieren sich. Je ein Achievement schaltet sie frei (Night vision, Full power, Steady hand, Close call). Rangliste: dieselben Boards, `m` im Post und im Token, der Server rechnet mit | gebaut 2026-12-12 |
| **Profil pro Typ** | Mittlere Abweichung pro Formtyp („auf Reverse 14 ms zu früh“) aus den Tippzeiten, dazu ein Trainingsmodus für den schwächsten Typ | machbar, baut auf `timing()` auf |
| **Biome** | Alle 5 Level wechseln Palette, Song und Staub (nur Optik) | machbar |
| **Daily Twist** | Jeder Daily stellt einen Typ oder Mutator in den Mittelpunkt | machbar, nur mit Stichtag |

Folge des Multiplikators: Endless-Punkte steigen deutlich; alte Bestwerte (lokal und auf den
Endless-Boards) sind damit nicht mehr vergleichbar. Der Endless-`hist`-Bucket im Worker endet bei
20 000 Punkten (`MIN(score/50,400)`), darüber nur grobe Prozente.
