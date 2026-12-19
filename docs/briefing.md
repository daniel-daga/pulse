# Pulse – Spielprinzip

Stand 2026-12-17. Was das Spiel **ist**, nicht was es werden könnte: Ideen, Feedback und offene
Fragen stehen in [`ideas.md`](ideas.md). Technische Details in `CLAUDE.md`; bei Widersprüchen gilt
der Code in `index.html`. Ursprung: claude.ai-Doc
[Pulse – Handy-Game Projektbriefing](https://claude.ai/artifact/HSjqtfie3pprwzJbXtAAEu) (Stand 2026-12-10,
nicht mehr gepflegt).

## Ziel und Rahmen

Ein Handy-Game, das sich über Teilen von selbst verbreitet. Vorbild Wordle.

- Keine Werbung, kein Tracking, keine Accounts, keine Monetarisierung (einzige Ausnahme: ein
  schlichter „Buy me a coffee“-Link).
- Budget praktisch null: eine `index.html`, kein Build. Einziger Server: das optionale Leaderboard
  (Cloudflare Worker + D1). Jeder weitere Server nur mit Zustimmung des Owners.
- Web-Game per Link zuerst (https://daniel-daga.github.io/pulse/); App Store / Google Play erst,
  wenn es sich verbreitet. Bis dahin als PWA installierbar („Zum Home-Bildschirm“) und offline
  spielbar, sobald einmal geladen (Leaderboard braucht Netz).
- Englische Oberfläche, so wenig Text wie möglich.
- Prüfstein für jede Idee: in einer Sekunde verstanden? Will man es teilen?

## Kern

Eine Form (Kreis oder 3–6 Ecken) läuft auf eine dünne Zielkontur zu; der Spieler tippt, wenn beide
übereinanderliegen. Eine Geste, überall auf dem Bildschirm.

| Note | Abweichung (Anteil der kurzen Seite) | Punkte | Emoji |
| --- | --- | --- | --- |
| Perfect | unter 1,1 % (Endless-Läufe seit 17.12., Daily ab #11; davor 0,8 %) | 100 | 🟩 |
| Great | unter 2 % | 60 | 🟨 |
| Okay | unter 4 % | 30 | 🟧 |
| Miss | darüber oder verpasst | 0 | 🟥 |

Bewertet wird immer der Radius; Form, Farbe, Drehung sind reine Optik. Reverse- und Blind-Formen drehen
sich nicht.

**Erste Begegnung:** trifft man eine Formart zum ersten Mal (Daily oder Endless), hält das Spiel vor ihrem
Start an und zeigt ein Popup über dem abgedunkelten Feld: oben „New shape“ mit Icon und Name, in der
Mitte ein Fenster, in dem die Form verkleinert in Schleife vorspielt, wie sie sich bewegen wird, unten
ein Satz, was sie tut, und der Button „Got it“. Erst danach kommt die Form; ein Tap daneben lässt nur den
Button wippen.

## Modi

- **Daily Challenge #N:** 10 Passagen, für alle gleich (Seed = Datum), ein Versuch pro Tag, maximal
  1000 Punkte. Teilen als Emoji-Raster. Neue Formtypen kommen nur mit Stichtag hinein (sonst
  ändern sich vergangene Dailies). Ab #8 (16.12.2026) ist jeder Daily komponiert wie ein Level,
  *erst beibringen, dann prüfen*: zwei Achsen, *Bewegungen* (Reverse, Tick, Lock, Bounce, Breath:
  wie sich eine Form bewegt) und *Operatoren* (Verdichten = Salvo, Verteilen = Scatter,
  Verblassen = Blind, Täuschen = Decoy/Finte: wie eine Passage gebaut ist). Das Datum wählt einen
  Operator und, was der Owner im Daily-Lab (18.12.) dafür freigegeben hat: Salvo nur mit Reverse,
  Finte nur mit Tick, Blind nur als Einzelformen mit Bounce und Lock, Scatter mit einem der Paare
  Reverse+Lock, Reverse+Breath, Tick+Lock oder mit Bounce allein. Akte: Einstieg (einfache Formen) →
  die Bewegungen allein (nie Lock: allein zu leicht, er kommt erst in der Wendung) → der Operator
  einmal an einer einfachen Form → Wendung (Operator auf jede Bewegung, evtl. eine dritte, schwerere)
  → evtl. Atempause (eine langsame Form) → Finale: ein Paar gemischt in einer Reihe; bei nur einer
  Bewegung und bei Blind schwerere Reihen bzw. schnellere Einzelformen, die letzte am schwersten.
  Aktlängen und Größe des Finales wechseln per Datum. Eine Passage ist eine Form oder eine Reihe
  und bleibt ein Quadrat im Raster. Bounce und Breath nie in einer Reihe auf einem Ziel.
- **Endless:** bis zum ersten Miss. Level à 10 Formen, Tempo als Sägezahn (steigt im Level, fällt
  zum nächsten). Punkte × Multiplikator (bis ×4 für Serien ab Great), Shield aus 10 Perfects fängt
  einen Miss ab (gehalten: blaues Leuchten ums Ziel, zerspringt beim Retten). Der Multiplikator steht
  farbig neben dem Score, jeder Aufstieg groß im Ziel. Mutators: freiwillige Risiken gegen
  Punktebonus, freigeschaltet durch Können, nicht durch Glück mit den Formen eines Laufs (Blind: eine
  Blind-Practice-Runde auf Normal oder Hard ohne Miss; Fast: ×4 fünf Formen lang gehalten; Decoys: 10
  Decoys in Folge durchgelassen, über Läufe hinweg; No shield: einen Shield in den ersten 20 Formen
  eines Endless-Laufs gefüllt). Neues kommt immer zuerst hier.
- **Warm-up:** 5 langsame Formen, nicht gewertet. Beim ersten Besuch zeigt das Menü nur „Play“,
  das startet das Warm-up; danach Menü mit Daily, Endless und einmal ein Hinweis auf das `?`
  (Warm-up & Practice). Leaderboard und Achievements erscheinen nach der ersten fertigen Runde,
  Mutators sobald einer freigeschaltet ist.
- **Spielstand umziehen:** im Stats-Tab „Save to a file“ (alles als eine Datei, Teilen-Menü oder
  Download) und „Load from a file“ (ersetzt den Stand hier); beim ersten Besuch steht „Load a save“
  unter „Play“. Für einen anderen Browser, ein neues Handy oder die installierte App auf dem iPhone,
  die ihren eigenen Speicher hat. Ohne Server.
- **Practice:** eine Formart, 10 Formen, nicht gewertet; eine Art öffnet sich, sobald man ihr im
  Spiel begegnet ist. Schwierigkeit wählbar: Easy, Normal, Hard (Starttempo, Salvengröße usw.).
- **Leaderboard** (opt-in mit Namen): Daily, Endless pro Woche und gesamt, Welt oder Land. Der
  Server spielt jeden Lauf aus den Tippzeiten nach.
- **Challenges:** jeden Endless-Lauf im Leaderboard herausfordern oder als Link teilen; gleiche
  Formen, erster Versuch zählt.

## Formarten

| Art | Was passiert | Wo |
| --- | --- | --- |
| Normal | schrumpft zum Ziel | überall |
| Reverse | wächst aus der Mitte | überall |
| Tick | springt in 4 Schritten im Takt, der 4. landet; die ersten eines Endless-Laufs langsam | Daily ab #5, Endless |
| Blind | blendet auf dem Weg aus | Daily (bis #7 ab Form 7), Endless |
| Strobe | Blind-Variante: erst ganz zu sehen, dann nur drei kurze Blitze im Takt, der Tap fällt auf den nächsten | Endless ab Level 3, Blind-Practice |
| Shapeshift | normale Form, die im Flug ihre Gestalt wechselt (z. B. Kreis → Dreieck) und als Form des Ziels ankommt; reine Optik | Endless ab Level 2 |
| Salvo | mehrere Formen im Takt, je ein Tipp, zählt als eine Form; weit draußen gestaucht gezeichnet, damit die ganze Reihe zu sehen ist | Endless ab Level 2, Daily ab #8 |
| Scatter | Salvo aus kleinen Formen an eigenen Stellen | Endless ab Level 3, Daily ab #8 |
| Decoy | rot, gestrichelt: nicht tippen | Endless ab Level 2, Daily ab #8 |
| Lock | sitzt in Zielgröße, dreht sich ein | Endless ab Level 2, Daily ab #8 |
| Bounce | kommt gedimmt und gestrichelt herein, schießt übers Ziel, leuchtet an der Umkehr auf; erst der Rückweg zählt, in Endless langsamer; der erste eines Laufs sagt „Tap on the way back“ | Endless ab Level 2, Daily ab #8 |
| Breath | das Ziel wächst einmal der Form entgegen | Endless ab Level 2, Daily ab #8 |

Statt des Namens steht kurz das Icon der Art im Ziel (eigene Strich-Icons, wie im Practice-Sheet; die Mutators haben auch eigene); Worte nur, wo sie erklären (erster Decoy „Don't tap“, erster Bounce, Strobe) und im Warm-up. Ab Endless-Level 5 weder Icon noch Name: die Art zeigt sich nur an der Bewegung.

## Teilen

Endscreen: Punkte, Emoji-Raster (10 Quadrate, eine Salve = ein Quadrat), Notenzählung,
Timing-Typ (🎯 Sniper, ⚡ Rusher, 🐢 Lingerer, 🎲 Wildcard). Teilen schickt am Handy eine Bildkarte
plus Text, sonst den Text in die Zwischenablage:

```
PULSE #1  870/1000 · can you beat it?
🟩🟩🟨🟩🟩
🟧🟩🟥🟩🟩
🎯 Sniper · 6 ms off
https://daniel-daga.github.io/pulse/
```

Dazu bindet ohne Social: Achievements (schalten Themes, Perfect-Bursts, Bonus-Songs und Mutators
frei, nur durch Spielen), Jukebox, Streaks.

## Wettbewerb

Schrumpfende-Ringe-Timing gibt es mehrfach im App Store (RingLock, PulseHit, TapRingsAlign, Circle
TapTap, Ring Rush), alle als Apps mit Werbung und ohne Link zum Teilen. Der Unterschied liegt in der
Verbreitung: Browser-Link statt App, Daily als Hauptmodus, keine Werbung.
