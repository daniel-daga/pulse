# Pulse – Ideen, Feedback, offene Fragen

Stand 2026-12-12. Einzige Liste für alles, was noch nicht (oder nicht mehr) Spiel ist. Was das Spiel
heute ist: [`briefing.md`](briefing.md). Ersetzt die Ideen-Abschnitte des alten Briefings und
`docs/feedback.md` (Playtest-Notizen, Quelle unten jeweils als *Playtest* markiert).

Priorität ist ein Vorschlag (P1 = als Nächstes, P2 = lohnt sich, P3 = vielleicht später),
`entscheiden` = braucht erst eine Entscheidung des Owners. Neues Feedback und neue Ideen oben in
„Offen“ eintragen, mit Datum und Quelle.

Regeln für jede neue Formart oder Regeländerung: ein Tap, Wertung über den Radius (`GR`); zuerst nur
in Endless; in den Daily nur mit Stichtag (`DAY >= N`); Endless-Regeländerungen hinter einem
Rules-Bit in `m` (wie `RV`, `RTK`, `RSR`), damit alte Seeds, Tokens und Challenges gleich bleiben.
**Bis zum Soft Launch nicht nötig** (Owner, 12-13: Prototyp, keine Rückwärtskompatibilität): kein Stichtag,
kein Rules-Bit; nur `server/rules.js` neu erzeugen und den Worker mit deployen.

## Offen

### P1

| Was | Warum / Stand | Quelle |
| --- | --- | --- |
| **Firefox-Hänger** | Bug. Endless, Level 10, Firefox am PC (neueste Version). Unklar: kurzes Ruckeln oder Einfrieren. Nachstellen, Profiler | Playtest 12-12 |
| **Salvo am Handy prüfen** | Bei hohem Tempo oder im Querformat liegen die hinteren Formen anfangs außerhalb des Bildschirms, der Rhythmus ist nicht ganz zu sehen. Dazu bestätigen: Salvo-Note = gerundeter Durchschnitt, Miss bei mehr als der Hälfte Fehltipps | Briefing 12-10 |
| **Soft-Launch im Freundeskreis** | Wird geteilt? Ohne Tracking nur durch Nachfragen messbar. Schwierigkeit (Fenster, Tempo) dabei justieren | Roadmap |

### P2

| Was | Warum / Stand | Quelle |
| --- | --- | --- |
| **Endless-Verträge** | Arbeitsteilung: Daily = was alle teilen, Endless = worin man besser wird. Jeden Tag 3 Verträge, für alle gleich (aus dem Datum), über mehrere Läufe zu erfüllen, aber nur über Qualität, nicht Masse („5 Locks Perfect“, „3 Finten ohne Fehltipp“, „eine 4er-Salve nur Perfect“). Ein Vertrag kann Level verlangen (Lock erst ab Level 2): Grund, tiefer zu kommen. Kein drittes Fortschrittssystem: Fortschritt als Toast im Lauf, erfüllte Verträge zählen auf Achievements, ein nicht geschaffter Vertrag führt mit einem Tap in Practice zu genau dieser Art. Nur lokal (`pulse_q`), kein Server. Offen: Vertragskatalog, wo sie im Menü stehen (minimaler Text) | Playtest 12-12, Owner 12-12 |
| **Strobe / Blind mehrfach** | Blind-Variante: Form blendet mehrmals im Flug ein und aus, ggf. auf dem Beat. Reine Optik, Endless | Playtest 12-12, Briefing 12-12 |
| **Mutierende Form** | Form wechselt im Flug ihre Gestalt (Kreis → Dreieck). Reine Optik, Morph gibt es schon (`morphPath()`) | Playtest 12-12 |
| **Eigene Domain** | Nötig für Auto-Clip und App-Store; og-Tags, `TS_HOSTS` und Turnstile-Hostname ziehen mit. `entscheiden`: bleibt der Name Pulse? | Roadmap, offene Frage |

### P3

| Was | Warum / Stand | Quelle |
| --- | --- | --- |
| **Biome** | Alle 5 Level wechseln Palette, Song und Staub. Reine Optik | Briefing 12-12 |
| **Formen aus Partikeln** | Form als Partikelwolke, getroffene Formen verdichten die Zielwolke, Level 10 explodiert. Kontur muss scharf genug zum Timen bleiben; Performance am Handy (heute 70 Staubpartikel) | Owner 12-11 |
| **Echo** | Muster läuft einmal mit Ton vor, dann unsichtbar aus dem Gedächtnis nachtippen | Briefing 12-10 |
| **Beat / Metronom** | Form bewegt sich auf dem `bpm` des Songs bzw. landet auf einem Off-Beat. Tick deckt den Kern schon ab; Songtempo müsste in die `spec()`-Daten | Briefing 12-10, 12-12 |
| **Auto-Clip** | 6-s-Hochformat-Clip per Nachrendern + MediaRecorder. Braucht eigene Domain, iOS Safari testen | Briefing 12-10 |
| **Farbe pro Formart** | Nur falls „ohne Beschriftung“ (ab Level 5) zu schwer ist. Farbe plus Strichmuster wegen Farbenblindheit | Briefing 12-10 |
| **Modus mit Leben** | Miss kostet ein Leben, Extraleben über Punkte. Der Shield deckt das weitgehend ab; nur bei Bedarf | Owner 12-11 |
| **App-Store / Play per Capacitor** | Erst wenn das Web-Game sich verbreitet | Roadmap |
| **Endless-`hist` über 20 000** | Bucket endet bei 20 000 Punkten (`MIN(score/50,400)`), seit dem Multiplikator erreichbar; darüber nur grobe Prozente. Erweitern, wenn Scores dort ankommen | Briefing 12-12 |

### Entscheiden

| Frage | Einordnung |
| --- | --- |
| **Schwierigkeitsgrade / eigene Ladders** (Playtest 12-12) | Widerspricht zwei Entscheidungen: Daily braucht gleiche Regeln für alle, und Mutators laufen bewusst auf einer Ladder (kleine Spielerbasis, zwei Boards wären leer). Mutators sind schon die freiwillige Schwierigkeit. Vorschlag: ablehnen, höchstens ein Einsteigertempo nur in Practice |
| **Zusätzlich Deutsch?** | Widerspricht „minimaler Text, Englisch“ nicht hart, aber jeder Text wird doppelt. Vorschlag: nein |

## Gebaut (Archiv)

Kurz, mit Datum (2026); Details in `CLAUDE.md` und im Code.

| Idee | Gebaut als | Wann |
| --- | --- | --- |
| Leaderboard lädt ohne Layout-Shift | Statt „Loading…“ ein kleiner Pulse (Kreis schrumpft aufs Ziel, Blitz, Welle); Liste hält beim ersten Laden ihre Höhe, beim Wechsel bleiben die alten Zeilen gedimmt; Platz der Chips reserviert; Challenge-Link zeigt den Kopf sofort, Pulse statt Score | Owner 12-13 |
| Onboarding | Erstbesuch: nur „Play“ → Warm-up → Menü (Owner: dort selbst wählen, nicht direkt in den Daily); einmal Hinweis am `?`; Leaderboard und Achievements nach der ersten fertigen Runde; ausblenden statt ausgrauen. Challenge-Link: Warm-up, dann die Challenge | Owner 12-13 |
| Salve | Salvo in Endless, zählt als eine Form | 12-10 |
| Daily Twist → Daily aus 10 Passagen | ab Daily #8: komponiert aus Bewegungen × Operator (`plan()`, `pas()`), erst beibringen, dann prüfen; max 1000 und 2×5-Raster bleiben. Dazu ausgeschlossen: Lock × Täuschen (Locks einer Finte lägen übereinander); Bounce und Breath in Reihen auf einem Ziel (Owner: zu verrückt), nur allein und im Scatter; Verdichten nur mit Reverse und Tick (Owner: kein Converge, kein bewegtes Ziel in der Salve); Converge nur als Einzelform (Owner). Playtest offen: Schwierigkeit, Ghost-Finale (nur 2–3 Formen) evtl. zu klein | 12-12 |
| Endless mit Punkten | Punkte nach `GR`, Best = Punkte | 12-10 |
| „Daily Challenge“ statt „Daily“ | Menü, Pause, Endscreen, Karte (HUD bleibt „Daily #N“) | 12-10 |
| Ziel als dünne Kontur | `disc()` | 12-10 |
| Mehr Formen | Kreis, 3–6 Ecken, Tönung, Drehung, Farbwechsel | 12-10 |
| Levels mit Sägezahn-Tempo | 10 Formen pro Level; Musik bleibt gleich | 12-11 |
| Salven eskalieren zum Levelende | Chance steigt im Level, 10. Form ab Level 2 immer Salvo | 12-11 |
| Visual Transition alle 10 Formen | „Level N“, Lichtblitz, Wellen | 12-11 |
| Mehrere Formen nebeneinander / Zwei Scheiben | Scatter (ab Level 3), ohne Zwei-Daumen-Bedienung | 12-11 |
| Beschriftung weglassen | ab Endless-Level 5 kein Name mehr | 12-11 |
| Form zerbricht beim Miss | `shatter()` | 12-11 |
| Duell-Link | Challenges über das Leaderboard (`?c=<id>`) statt Geist in der URL | 12-12 |
| Timing-Typ | Sniper / Rusher / Lingerer / Wildcard + „6 ms off“ | 12-12 |
| Köder | Decoy (rot, gestrichelt); erster allein und erklärt, danach Finten (*Playtest*: nicht verstanden bzw. zu leicht) | 12-12 |
| Doppelform | Converge (gleichzeitig ein Tipp, versetzt Salvo aus 2) | 12-12 |
| Lock, Bounce, Breath | Endless ab Level 2 | 12-12 |
| Combo-Multiplikator, Shield | ×1–×4; Shield aus 10 Perfects | 12-12 |
| Mutators | Blind, Fast, Decoys, No shield gegen Bonus; eine Ladder | 12-12 |
| Bounce lesbar ohne Text (Owner) | Hinweg gedimmt und dünn (wie in der Salve die Formen, die noch nicht dran sind), an der Umkehr Klick und Aufblitzen, dann hell (`bnc()`, nur Optik) | 12-13 |
| Mutators-Kachel ohne k/4 (*Playtest*) | „4/4“ las sich wie „4 aktiv“; jetzt nur Icon + „Mutators“, Bonus nur wenn welche gewählt | 12-13 |
| Training Mode (*Playtest*) | Practice hinter dem `?` | 12-12 |
| Wobble balancen (*Playtest*) | erst 1,25 Perioden, dann ersetzt durch Tick (Endless `RTK`, Daily ab #5) | 12-12 |
| Breath einfacher (Owner) | Ziel atmet nicht mehr, sondern wächst einmal der Form entgegen (wie Converge, nur eine Form von außen); Endless, Daily ab #8 und Practice, ohne Rules-Bit | 12-13 |
| Salven aufbauen (*Playtest*) | erste Salve 2er, jede weitere höchstens +1 (`RSR`); auf Branch `claude/salvo-ramp`, noch nicht in `main` | 12-12 |
| Hosting | GitHub Pages (Repo öffentlich) | 12-10 |
| Weltweiter Live-Wert | Leaderboard mit „top N %“ deckt das ab (Vorschlag: erledigt) | 12-11 |
| Stats-Screen (lokal) | Tab „Stats“ im Achievements-Screen: Daily/Endless-Kacheln mit Verlauf, Perfects und Grade-Anteile, pro Formart Trefferquote und Timing („29 ms off, early“), Button in Practice für die schwächste Art. Endless-Verlauf und Formart-Zahlen erst ab jetzt (Dailies nachgerechnet) | 12-12 |

## Verworfen

| Idee | Warum | Wann |
| --- | --- | --- |
| Ring-Kette (Rangliste im URL-`#`) | überholt durch Daily-Board und Challenges (Vorschlag) | – |
| Ghost des eigenen Bestlaufs / Geist-Duell | durch Challenges ersetzt | 12-12 |
| Stall (Form hält kurz an), Rush/Drift (nicht lineares Tempo) | verworfen beim Design der neuen Formarten | 12-12 |
| Brake (schnell rein, bremst ab) | Playtest: zu fad | 12-12 |
| Atmendes Ziel (Breath alt) | Owner: zu schwer; ersetzt durch einmal wachsendes Ziel (ohne Rules-Bit: alte Runs ändern sich mit) | 12-13 |
| Wobble | Playtest: zu schwer, durch Tick ersetzt (alte Dailies/Runs behalten ihn) | 12-12 |
| Spielfeldrand pulsiert im Beat | gebaut und entfernt: schwindelerregend | 12-11 |
| Tunnel aus Formechos im Hintergrund | Playtest: verwirrend; nichts im Feld darf die Kontur der Form haben | – |
| Zwei-Daumen-Bedienung (Bildschirmhälften) | bricht das Ein-Tap-Prinzip (Vorschlag; Scatter löst es mit einem Tipp) | – |
| „Hard Mode“-Schalter im Menü | Schwierigkeit als Kurve in Endless, nicht als Schalter | 12-10 |
| Eigene Boards für Mutators | eine Ladder, Ausgleich über `MB` | 12-12 |
| Daily Twist (Thementage, z. B. Salvo-Montag) | Owner: lieber alle Formarten im Daily, ohne Rhythmus oder Thementage; ersetzt durch „Daily aus 10 Passagen“ | 12-12 |
| Längerer Daily (z. B. 15 Formen) | bricht 1000 Punkte, `REP`, Flawless und das 2×5-Raster; mehr Inhalt kommt stattdessen aus Passagen | 12-12 |
| Stats durch Messung von außen | widerspricht „kein Tracking“ | 12-12 |
