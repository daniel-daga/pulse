# Pulse – Ideen, Feedback, offene Fragen

Stand 2026-12-18. Einzige Liste für alles, was noch nicht (oder nicht mehr) Spiel ist. Was das Spiel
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
| **Firefox nachtesten** | Hänger in Endless, Level 10 (Firefox, PC). Hier nicht nachstellbar (kein Firefox in der Umgebung; Chromium läuft bis Level 10 ohne Ruckler). Entschärft wurden die bekannten Firefox-Bremsen (siehe Gebaut 17.12.). Owner: in Firefox bis Level 10 spielen; falls es noch hängt, Profiler (about:profiling) | Playtest 12-12 |
| **Perfect zu schwer** (Playtest offen) | Umgesetzt: Perfect-Fenster 0,011 statt 0,008 der kurzen Seite (`PW`, `grd()`), Endless hinter Rules-Bit `RBL`, Daily ab #11 (`DPF`), Practice/Warm-up sofort; Server-Replay zieht mit. Offen: im Playtest prüfen (Vorschlag war 0,010–0,012); Shield und Perfect-Achievements werden damit leichter. | Playtest 12-17 |
| **Tick zu schwer, Rampe** (Playtest offen) | Umgesetzt (`RBL`): die ersten Ticks eines Endless-Laufs mit mindestens 0,56 s pro Sprung, jeder weitere 0,05 s schneller, bis das normale Tempo greift. Offen: reicht das, oder Tick erst ab Level 2 | Playtest 12-17 |
| **Bounce zu schwer** (Playtest offen) | Umgesetzt (`RBL`): Rückweg mit 60 % Tempo (`vb`, längeres Fenster), der erste Bounce eines Laufs behält das Label „Tap on the way back“, seit 18.12. mit seinem Icon im Ziel (Playtest: Text allein lehrt das Icon nicht); Practice gleich, Daily-Bounces unverändert. Offen: reicht das; kleinerer Overshoot nicht versucht | Playtest 12-17 |
| **Drehung entschärfen (Reverse, Blind)** (Playtest offen) | Umgesetzt: keine Drehung auf Reverse, Blind und mit dem Blind-Mutator (nur Optik). Offen: bestätigen, dass „blind spiral“ das meinte und es so passt | Playtest 12-17 |
| **Soft-Launch im Freundeskreis** | Wird geteilt? Ohne Tracking nur durch Nachfragen messbar. Schwierigkeit (Fenster, Tempo) dabei justieren, v. a. die Änderungen vom 17.12. (Perfect, Tick, Bounce) | Roadmap |
| **Salvo-Note bestätigen** | Salvo-Note = gerundeter Durchschnitt, Miss bei mehr als der Hälfte Fehltipps: im Soft-Launch fragen, ob das verstanden wird. Am Handy prüfen, ob die gestauchten hinteren Formen (17.12.) den Rhythmus zeigen | Briefing 12-10 |
| **Code-Review: P2-Befunde beheben** | 16 Befunde mit P2 aus der Review der Bereiche A–L (19.12.), nach Dringlichkeit: Daily-Reroll über eine angefangene Salvo (D1), Restart verwirft Endless-Bestwert (D3), Pause vor dem Rundenende (D4), gehaltene Taste (D2), dann Leaderboard-Daten (C1–C3, K1, L2), Layout (H3, H4, I1) und L1 vor jedem Domainwechsel. Dazu ~40 P3 und drei Owner-Fragen (G3 Mute, L4 Querformat, A4 Daily-Abfolge). Alles mit Fix-Vorschlag in `docs/review.md` | Review 19.12. |

### P2

| Was | Warum / Stand | Quelle |
| --- | --- | --- |
| **Endless-Verträge** | Arbeitsteilung: Daily = was alle teilen, Endless = worin man besser wird. Jeden Tag 3 Verträge, für alle gleich (aus dem Datum), über mehrere Läufe zu erfüllen, aber nur über Qualität, nicht Masse („5 Locks Perfect“, „3 Finten ohne Fehltipp“, „eine 4er-Salve nur Perfect“). Ein Vertrag kann Level verlangen (Lock erst ab Level 2): Grund, tiefer zu kommen. Kein drittes Fortschrittssystem: Fortschritt als Toast im Lauf, erfüllte Verträge zählen auf Achievements, ein nicht geschaffter Vertrag führt mit einem Tap in Practice zu genau dieser Art. Nur lokal (`pulse_q`), kein Server. Katalog: Entwurf unten (12-17), im Lab 12-18 abgesegnet (zwei verworfen, Converge gestrichen). Offen: wo sie im Menü stehen (minimaler Text) | Playtest 12-12, Owner 12-12 |
| **Feste Levels als längeres Onboarding** | Owner 12-17: etwa 20 feste Level (fest gebaute Formfolgen, für alle gleich), Endless wird nach Level 3 freigeschaltet. Ersetzt bzw. verlängert den Warm-up, bringt jede Formart einzeln bei und deckt so auch das Mini-Tutorial ab. Owner 12-17: auch der Daily erst nach Level 3 (nicht ins kalte Wasser werfen, gängiges Muster bei Puzzle- und Arcade-Spielen); Sterne-Wertung pro Level. Geteilte Links (Owner 12-17, Mischform): wer über einen Link kommt, spielt nach dem Warm-up sofort den geteilten Lauf (Challenge `?c=`, Daily); danach das Menü mit den Leveln, Daily und Endless gesperrt bis Level 3. Der Daily-Share-Text verlinkt heute nur die Seite (`URL_`): braucht einen eigenen Marker (z. B. `?d`), sonst landet ein Neuer vor Level 1. Offen: Menü (noch zu erarbeiten), Schwellen für die Sterne. Alte Saves mit Endless-Spiel gleich freischalten. Level fest im Code, nicht aus `spec()` | Playtest 12-17, Owner 12-17 |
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

### Entwurf: Katalog der Endless-Verträge (12-17)

Regeln für den Katalog:

- **3 Verträge pro Tag**, für alle gleich: aus dem Datum gezogen (eigener mulberry-Seed, nie das RNG
  eines Laufs), je einer pro Stufe. Nie zwei mit derselben Formart, kein Vertrag zu einer Art, die
  gestern schon dran war.
- **Qualität, nicht Masse:** Es zählen nur Perfects, saubere Reihen oder „ohne Fehltipp“, nie „spiel X
  Formen“. Zählende Verträge („3 Locks Perfect“) sammeln über alle Läufe des Tages; die mit „in einem
  Lauf“ müssen in einem Lauf klappen.
- **Stufe = Level, das man erreichen muss:** leicht = Level 1 (alles vor der ersten Salve), mittel =
  Level 2, schwer = Level 3+. So zieht jeder Tag einmal tiefer ins Endless.
- **Mit Mutators zählt alles mit**, ohne zählt auch. Keine Verträge, die einen Mutator verlangen:
  der ist nicht bei allen freigeschaltet, und die Verträge sind für alle gleich.
- **Spielertext Englisch, kurz:** Icon der Art plus eine Zeile, z. B. „↻ 3 Locks Perfect“.
- **Im Lab anspielbar:** `node tools/lab.mjs`, Abschnitt „Verträge“ (Artefakt „Pulse Daily-Lab“): jeder Vertrag als Runde aus Endless-Formen seines Levels, die verlangte Art jede zweite Form, Stand live im HUD; 👍/👎 pro Vertrag.
- **Lab 12-18 (Owner):** 👍 alle bis auf `snipe` und `lv4x` (verworfen, siehe unten); `cv2` fällt mit Converge weg. Geschafft im Lab: rev3, tick3, outl, lock3, feint3, bnc3, salvo4, scat; die übrigen 👍 ohne Abschluss. Bleiben 5 leicht, 8 mittel, 5 schwer.
- **Zahlen später aus den Anonymous Stats ziehen:** Ein Vertrag soll an einem Abend mit 3–5 Läufen
  schaffbar sein. Startwerte unten geschätzt, dann pro Art über die Trefferquote (`stat`, `p/taps`)
  nachstellen.

Leicht (Level 1):

| id | Text | Bedingung | Practice-Link |
| --- | --- | --- | --- |
| `rev3` | ↗ 3 Reverses Perfect | 3 Perfects auf Reverse, über Läufe | Reverse |
| `tick3` | ♩ 3 Ticks Perfect | 3 Perfects auf Tick | Tick |
| `blind2` | ◌ 2 Blind shapes Perfect | 2 Perfects auf Blind (ab Form 9, also eher selten: nur 2) | Blind |
| `row8` | 8 Perfects in a row | 8 Perfect-Formen hintereinander in einem Lauf | – |
| `outl` | ○△□⬠⬡ Perfect on every outline | an einem Tag ein Perfect auf Kreis, 3, 4, 5 und 6 Seiten | – |

Mittel (Level 2):

| id | Text | Bedingung | Practice-Link |
| --- | --- | --- | --- |
| `lock3` | ↻ 3 Locks Perfect | 3 Perfects auf Lock | Lock |
| `feint3` | ✕ 3 Feints clean | 3 Finten: Decoy durchgelassen, die echte Form Great oder besser | Decoy |
| `bnc3` | ↩ 3 Bounces Great+ | 3 Bounces Great oder besser | Bounce |
| `br3` | ◎ 3 Breaths Perfect | 3 Perfects auf Breath | Breath |
| `salvo4` | ⋯ A Salvo of 4, no Miss | eine Salve mit 4+ Formen ohne Miss | Salvo |
| `shift3` | 3 Shapeshifts Perfect | 3 Perfects auf mutierende Formen | – |
| `x4l2` | ×4 in level 2 | den ×4-Multiplikator innerhalb von Level 2 erreichen | – |
| `shield` | 🛡 Fill a shield | einen Shield füllen (10 Perfects in einem Lauf) | – |

Schwer (Level 3+):

| id | Text | Bedingung | Practice-Link |
| --- | --- | --- | --- |
| `scat` | ∴ A Scatter, no Miss | einen Scatter ohne Miss | Scatter |
| `strobe2` | ◌ 2 Strobes Perfect | 2 Perfects auf Strobe | Blind |
| `salvoP` | ⋯ A Salvo of 4, all Perfect | eine Salve mit 4+ Formen nur Perfect | Salvo |
| `clean3` | Level 3 without a Miss | Level 1–3 (30 Formen) in einem Lauf ohne Miss, also ohne Shield-Rettung | – |
| `dark5` | 5 Perfects in level 5 | 5 Perfects ab Level 5, wo keine Icons mehr helfen | – |

Belohnung und Bindung, ohne drittes Fortschrittssystem:

- Toast im Lauf bei Fortschritt („↻ Locks 2/3“), beim Erfüllen kurz im Ziel wie der Multiplikator.
- Neue Achievements: „Contractor“ (10 Verträge), „Full set“ (alle 3 an einem Tag), „Week of work“
  (an 7 Tagen in Folge mindestens einen). Eines davon könnte einen Theme freischalten.
- Ein nicht geschaffter Vertrag mit Practice-Link führt mit einem Tap in genau diese Practice. Practice
  selbst erfüllt keinen Vertrag.
- Platz im Menü (Vorschlag): drei kleine Punkte im Endless-Button (gefüllt = erfüllt); die Liste steht
  oben im Mutator-Screen, der dann „Endless“ heißt und auch ohne freigeschalteten Mutator erreichbar
  ist. Nur lokal (`pulse_q`: Tag, gezogene ids, Fortschritt), kein Server.

### Entscheiden

| Frage | Einordnung |
| --- | --- |
| **Schwierigkeitsgrade / eigene Ladders** (Playtest 12-12) | Widerspricht zwei Entscheidungen: Daily braucht gleiche Regeln für alle, und Mutators laufen bewusst auf einer Ladder (kleine Spielerbasis, zwei Boards wären leer). Mutators sind schon die freiwillige Schwierigkeit. Vorschlag: ablehnen, höchstens ein Einsteigertempo nur in Practice (12-17: Practice-Tempo gebaut, siehe Archiv) |
| **Zusätzlich Deutsch?** | Widerspricht „minimaler Text, Englisch“ nicht hart, aber jeder Text wird doppelt. Vorschlag: nein |
| **UI-Audit, Rest** (12-18) | Offen nach dem Konsistenz-Umbau: Shuffle in der Jukebox ist ein Emoji (🔀) neben Lucide-Noten, Achievements nutzen ★ als Zeichen, „Share anonymous stats“ ein 📊 (Regel: Emoji bleiben; Vorschlag: Shuffle als Lucide `shuffle`). Schriftgrößen noch frei (11–22 px), keine Skala. Pause-Button im HUD sitzt 6 px tiefer als die Eck-Buttons der Screens |

## Gebaut (Archiv)

Kurz, mit Datum (2026); Details in `CLAUDE.md` und im Code.

| Idee | Gebaut als | Wann |
| --- | --- | --- |
| Spielstand-Export/-Import (Owner 19.12.; iPhone-PWA hat eigenen Speicher) | Stats-Tab: „Save to a file“ (alle `pulse_*`-Keys als eine JSON-Datei, Teilen-Menü wo es Dateien nimmt, sonst Download), „Load from a file“ (ersetzt alle `pulse_*`-Keys, lädt neu; nicht aus der Pause); beim ersten Besuch „Load a save“ statt Kaffee-Link. Ohne Server, inkl. Leaderboard-Name und Player-ID | 19.12. |
| Installierbare PWA (Owner 19.12.) | Icons 192 und maskable 512 (`icon-192.png`, `icon-mask.png`, aus `gen_images.mjs`) im Manifest; Service Worker `sw.js`: Seiten network-first (3 s, dann Cache), Rest aus dem Cache mit Auffrischung, fremde Origins (Leaderboard, Turnstile) unberührt; offline spielbar. Kein Install-Button (bewusst). Auf iOS hat die installierte App eigenen Speicher: dafür der Spielstand-Export (nächste Zeile) | 19.12. |
| Review A1: Salvo-Note doppelt (Spiel und Server von Hand) | `salvoG()` und `dcG()` (Decoy) in `index.html`, von `judge()` genutzt und über `gen_rules.mjs` in `rules.js`, die `replay.js` importiert; Details `docs/review.md` | 19.12. |
| Review B1: Shadow-Ban über Challenge-Links umgehbar | Challenge eines versteckten Laufs (`chal.flag`) gehört nur seinem Spieler: für alle anderen antworten `/chal`, `/start {c}`, `/post` und sein Board in `/top` 404 `gone`; Moderation setzt auch `chal.flag` (`server/README.md`) | 19.12. |
| UI-Audit: einheitliche Breiten und Formen (Owner 18.12.: im Leaderboard war jedes Element anders breit) | Design-Tokens in `:root` (`--col` eine Spaltenbreite für alles, Radien `--r1`–`--r3`, Outlines `--o1` ruhig / `--o2` Panel / `--o3` ausgewählt, `--sel`, `--row`, `--float`, Schriften `--fd`/`--fb`); Sheets teilen eine Klasse `.sheet` (Titel, Tabs/Chips, eine Unterzeile, Inhalt, Back über die volle Spalte), Filter-Chips füllen die Zeile, Eck-Buttons eine Klasse `.cb`, Listenzeilen gleicher Ruhezustand und Abstand, Ergebnis-Panel so breit wie die Buttons, Practice-Back wie die anderen Sheets, Links überall gleich | 18.12. |
| Game-over-Screen entrümpelt (Owner 18.12.: mit dem Join-Button zu voll) | Countdown zur nächsten Daily raus (steht im Menü auf der Daily-Karte), Timing-Typ als letzte Zeile ins Ergebnis-Panel statt eigener Pille, Buttons ohne Untertitel: Daily „Post to the leaderboard“, Endless „Join the leaderboard“, „Challenge friends“ ohne Zusatz; Stats-Frage kürzer; unter 700 px Höhe kleinerer Score und engere Buttons. Passt jetzt auch mit Challenge + Stats-Frage aufs iPhone SE | 18.12. |
| Zurück-Taste bleibt im Spiel | Jeder Screen außer dem Menü bekommt einen History-Eintrag (`guard()`); Zurück: Lauf → Pause → Menü, Sheets/Endscreen → Menü; erst im Menü verlässt Zurück die Seite | 18.12. |
| Opt-ins sichtbarer (Owner 18.12.) | Leaderboard: ohne Namen steht im Game-over-Screen (Daily, Endless) statt des kleinen Links „Join the leaderboard“ als Button, Daily „Pick a name to post this score“, Endless „Pick a name · your next best goes up“ (ein Lauf ohne Namen hatte keinen Server-Seed); öffnet das Leaderboard mit dem Namensfeld fokussiert. Stats: nach einem Endless-Lauf bis Level 3 fragt der Endscreen einmal (höchstens zweimal, `OB.s`) „Help tune Pulse?“ mit „Share stats“ / „No thanks“; Ja schaltet `pulse_data` ein und schickt den gerade gespielten Lauf mit (bis dahin nur im Speicher, `G.skq`). Die Frage ersetzt in dem Lauf den Join-Button (Platz auf kleinen Handys). `privacy.html`, `processing.md` nachgezogen | 18.12. |
| Scatter-Icon (Owner 18.12.: wirkte deplatziert) | Neues Motiv: drei verstreute Ziele, hell → dunkel wie bei Salvo, statt Knoten mit Linien (las sich wie ein Teilen-Symbol). Sitzt jetzt im nächsten Ziel (`R.pos[R.k]`), wie bei den anderen Formen, statt frei über der Mitte; blendet im Anflug aus (`far()`) | 18.12. |
| Mitte entlasten (Owner 18.12.: Icons, ×N und kleine Formen überlagern sich) | Multiplikator-Aufstieg: `×N` poppt kurz am Ziel und fliegt mit Lichtschweif zum Badge, das erst bei der Landung umspringt und aufpoppt (`mupFly()`). Icon im Ziel nur im Anflug: weg, sobald die Form weniger als 30 % ihres Wegs vor sich hat (`far()`). Shield-Glow neu: Lichtblase mit hellerem Rand und drei langsam kreisenden Neon-Bögen statt des flachen Rings, Bruch als Neon-Röhren. Offen aus dem Brainstorm: Combo-Zahl raus aus „Perfect ×12“ (zweite ×-Zahl), ein Slot pro Zone mit Priorität | 18.12. |
| Daily-Lab: Passagen nach Owner-Urteil | `plan()` zieht pro Operator, was im Lab 👍 bekam (`DAYS`): Salvo nur Reverse, Finte nur Tick, Blind nur Einzelformen Bounce und Lock (keine Blind-Reihen mehr), Scatter Reverse+Lock, Reverse+Breath, Tick+Lock oder Bounce allein. Lock nie allein (zu leicht), kommt erst in der Wendung. Finale bei einem Paar wie bisher gemischt; bei einer Bewegung und bei Blind schwerere Reihen bzw. schnellere Einzelformen (1,15× / 1,3×), die letzte am schwersten. Ändert alle Dailies ab #8 (Prototyp). Lab zeigt die neuen Finals; ganze Dailies dort neu bewerten | 18.12. |
| Converge gestrichen | Owner, Lab 12-18: „ergibt keinen Sinn, ist eh nur ein Tap“. Raus aus Endless (die 6 % fallen weg, Bounce und Breath bleiben), Practice, Daily, Stats-Arten (`/stat`) und Lab | 18.12. |
| Eigene Icons (Owner-Design) | 13 Strich-Icons nach dem Grid des Owners (Bildmodell), als Vektoren nachgezeichnet (`ICO`): 9 Arten und 4 Mutators. Im Ziel, bei der ersten Begegnung, im Practice-Sheet, in Stats, im Toast, im Mutators-Screen, im HUD, auf dem Endless-Button und in der Bestenliste; Share-Text und Karte behalten die Emoji | 18.12. |
| Playtest: Icons statt Text | Das `PT`-Icon der Art (Salve aus Ticks: „⋯♩“) 1,1 s im Ziel statt des Schriftzugs; Worte bleiben beim ersten Decoy, ersten Bounce, Strobe und im Warm-up (dort beides). Farbe pro Formart (P3) bewusst nicht mitgebaut | 17.12. |
| Opt-in Datensammlung (Owner-OK) | Schalter „Share anonymous stats“ unten im Stats-Tab (`pulse_data`, aus, ohne Namen). Nach jedem fertigen Daily/Endless-Lauf ohne Mutators: Summen pro Formart (Treffer, Noten, ms daneben), Endless dazu Rules-Bits, Formen, Level und woran der Lauf endete. Worker `/stat` addiert nur zu Tagessummen (`stat`, keine Zeile pro Lauf, keine ID, kein Land), 400 Tage; Abfragen in `server/README.md`. `privacy.html`, `processing.md`, README nachgezogen. Live seit 17.12. (Schema + Worker deployt) | 17.12. |
| Playtest: Mutators per Können freischalten | Jede Freischaltung ist Können, kein Glück mit den Formen eines Laufs: Blind = eine Blind-Practice-Runde auf Normal/Hard ohne Miss (Night vision), Fast = ×4 fünf Formen lang gehalten (Full power), Decoys = 10 Decoys in Folge durchgelassen, über Läufe (Steady hand, `ST.dg`, ein getippter setzt zurück), No shield = Shield in den ersten 20 Formen gefüllt (neu: Shield up). Owner 12-17: etwas schwerer als zuerst gebaut | 17.12. |
| Playtest: Strobe | Blind-Variante (`st`, nur Optik, in `next()`): ab Endless-Level 3 jede zweite Blind-Form und in Blind-Practice ab Form 5. Erst ganz zu sehen, dann nur kurze Blitze bei 2/5, 3/5 und 4/5 des Wegs, gleichmäßig im Takt, mit leisem Klick; der Tap fällt auf den nächsten. Label „Strobe“ | 17.12. |
| Playtest: Mutierende Form | Shapeshift (`mu`, nur Optik, in `next()`): ab Endless-Level 2 ein Viertel der normalen Formen ohne Drehung startet als andere Form und morpht zwischen 30 und 70 % des Wegs in die des Ziels (`fsh()`, `morphPath()`); kein Label | 17.12. |
| Playtest: Practice-Schwierigkeit wählen | Chips Easy / Normal / Hard im Practice-Sheet (`PD`, `pulse_prd`): Start-`d` −2 / 0 / 4, Easy steigt nur halb so schnell; ein Miss fällt nie unter den Start. Normal wie bisher | 17.12. |
| Playtest: Erste Begegnung | Vor der ersten Form einer neuen Art (`pulse_seen`) zieht ein blasser Geist über das Ziel, wie die Form sich bewegen wird, mit Icon, Name und Satz aus `PT`; nur Zeit vor dem Formstart | 17.12. |
| Playtest: Erste Begegnung als Vorschau | Wirkte wie echtes Spiel (Taps schienen nicht zu zählen), und der automatische Start kam zu früh. Jetzt ein Popup über dem abgedunkelten Feld (Owner 18.12.: „wie in einem Popup“): Kopf mit Icon und Name, Fenster mit der verkleinerten Demo in Schleife, Fuß mit Satz und „Got it“; Start erst danach, Taps daneben lassen nur den Button wippen | 18.12. |
| Playtest: Shield und Multiplikator lesbar | Multiplikator größer, Farbe je Stufe, Aufstieg groß im Ziel; Shield gehalten = blaues Leuchten ums Ziel (keine Kontur, nicht gestrichelt), Bruch zerspringt in Bögen; Label „Shield k/10“ | 17.12. |
| Salvo am Handy | Hintere Formen weit draußen zum Bildrand hin gestaucht gezeichnet (`farR()`, nur Optik), so ist die ganze Reihe auch bei Tempo und im Querformat zu sehen | 17.12. |
| Firefox-Hänger (Verdacht) | Neon-Text mit Glow gecacht statt `shadowBlur` pro Frame; Lichtwellen als weiche Striche statt Vollbild-Gradienten, höchstens 4. Unter Last etwa 2,8× so viele Frames (Software-Canvas). In Firefox selbst noch nicht geprüft (P1) | 17.12. |
| Playtest: Perfect-Partikel zu schnell, Herzen nicht erkennbar | Partikel leben 900 statt 650 ms, langsamer; Herzen größer, 1,3 s, steigen sanft auf und blenden spät aus | 13.12. |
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
| Bounce: Hinweg gestrichelt (Owner) | Hinweg zusätzlich gestrichelt (24 kurze, stehende Striche in der eigenen Farbe; Decoy bleibt rot, gröber und wandernd), an der Umkehr durchgezogen. `ring(…,ds)`, `dsh()`; nur Optik | 18.12. |
| Mutators-Kachel ohne k/4 (*Playtest*) | „4/4“ las sich wie „4 aktiv“; jetzt nur Icon + „Mutators“, Bonus nur wenn welche gewählt | 12-13 |
| Training Mode (*Playtest*) | Practice hinter dem `?` | 12-12 |
| Wobble balancen (*Playtest*) | erst 1,25 Perioden, dann ersetzt durch Tick (Endless `RTK`, Daily ab #5) | 12-12 |
| Breath einfacher (Owner) | Ziel atmet nicht mehr, sondern wächst einmal der Form entgegen (wie Converge, nur eine Form von außen); Endless, Daily ab #8 und Practice, ohne Rules-Bit | 12-13 |
| Salven aufbauen (*Playtest*) | erste Salve 2er, jede weitere höchstens +1 (`RSR`) | 12-12 |
| Hosting | GitHub Pages (Repo öffentlich) | 12-10 |
| Weltweiter Live-Wert | Leaderboard mit „top N %“ deckt das ab (Vorschlag: erledigt) | 12-11 |
| Stats-Screen (lokal) | Tab „Stats“ im Achievements-Screen: Daily/Endless-Kacheln mit Verlauf, Perfects und Grade-Anteile, pro Formart Trefferquote und Timing („29 ms off, early“), Button in Practice für die schwächste Art. Endless-Verlauf und Formart-Zahlen erst ab jetzt (Dailies nachgerechnet) | 12-12 |

## Verworfen

| Idee | Warum | Wann |
| --- | --- | --- |
| Converge (eine Form von außen, eine von innen) | Owner, Lab 12-18: nur ein Tap, ergibt keinen Sinn | 12-18 |
| Daily-Kombinationen aus dem Lab | 👎 12-18: Lock allein (zu leicht), Salvo·Tick (zu chaotisch), Blind·Reverse (zu schnell), Blind·Tick (sinnlos), Blind·Breath, Decoy·Reverse (zu schwer), jedes Finale mit Reverse+Tick, Scatter-Paare mit Bounce („alle Scatter sollten dieselbe Interaktion sein“), Tick+Breath, Lock+Breath | 12-18 |
| Verträge `snipe` (10 Taps innerhalb 10 ms), `lv4x` (Level 4 mit ×3+) | Lab 12-18: viel zu schwer | 12-18 |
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
