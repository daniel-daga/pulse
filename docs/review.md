# Code-Review: Bereiche und Ergebnisse

Stand 2026-12-19, Commit `e72d067`. Zeilennummern beziehen sich auf diesen Stand und verschieben
sich mit jedem Commit: Funktionsnamen sind der verlässliche Anker.

## Bereiche

Technisch abgrenzbar, nach Risiko geordnet. Jeder Bereich lässt sich für sich reviewen; die
Kopplungen unten müssen jeweils mitgeprüft werden.

| | Bereich | Wo | Worauf achten |
|---|---|---|---|
| A | Spielregeln (deterministisch, mit dem Server geteilt) | `index.html`: Konstanten `GR` … `DPF`, `grd()`, `mbon()`, `mulberry()` (~518–575); `spec()`, `plan()`, `solo()`, `pas()`, `mb()`, `mr()`, `sr()`, `rad()`, `mult()`, `step()` (~984–1268); Bewertung in `judge()` (~1396) | Determinismus, Reihenfolge der RNG-Aufrufe, Gates `d >=`, Rules-Bits, kein `Math.random`; `pspec()` (Practice) muss getrennt bleiben |
| B | Server (Leaderboard-Backend) | `server/worker.js`, `replay.js`, `schema.sql`, `migrate-*.sql`, `test.mjs`, `wrangler.toml` | Token, Turnstile, Rate-Limits, Write-Budget, `hist`-Konsistenz, Shadow-Ban, Retention, D1-Lesekosten, pid nie in URLs |
| C | Leaderboard-Client | `index.html` ~2237–2570 (`lbSeed`, `lbTake`, `lbFlush`, `lbRetry`, `tsToken`, `lbScreen`, Challenges, `lbForget`) | Races (`LBQ`), Retry, kein Request vor dem Opt-in, Fehlerzustände `off`/`busy`/`human` |
| D | Run-Ablauf und Zustand | `index.html` ~1272–1450, ~1529–1600, `frame()` ~1988 | virtuelle Uhr `vt()`, `G.pend`, Pause/Resume, Auto-Miss, Salvo-Indizes, halb gespielter Daily |
| E | Lokaler Speicher, Fortschritt, Statistik | `index.html` ~652–780 (Achievements, `seen`, `ST`/`rec`, `retro`, Toasts), ~1552–1580 (anonyme Stats) | Schema der Storage-Keys, alte Saves, `real()`, Einwilligung für `/stat` |
| F | Rendering (Canvas) | `index.html` ~1791–1990, ~1482–1550 | Kosten pro Frame (kein `shadowBlur`, Caches), Reduced Motion, nur Optik |
| G | Audio | `index.html` ~789–980 (`<music>`), Unlock ~2572; `tools/gen_midi.mjs` | Scheduler auf `ac.currentTime`, Unlock auf iOS/Android, MIDI aktuell |
| H | UI-Screens, Navigation, Eingabe | CSS/Markup ~26–510, Menü/Onboarding ~1624–1690, Sheets ~1684–1790, `go()`/`show()`/`guard()`, Events ~2104–2160 | History-Guard, View Transitions, Tastatur, Design-Tokens |
| I | Teilen | Share-Card ~2161–2236, Share-Text, Challenge-Links, OG-Tags, `tools/gen_images.mjs` | — |
| J | Recht und Doku | `privacy.html`, `docs/processing.md`, `README.md` | jeder Storage-Key, Request und jedes Post-Feld beschrieben; „no tracking“ und „one file“ stimmen |
| K | Dev-Tooling | `tools/lab.mjs`, `tools/gen_rules.mjs` | Robustheit beim Herausschneiden aus `index.html` |
| L | PWA (seit 19.12.) | `sw.js`, Registrierung am Ende von `index.html`, `manifest.webmanifest` | Caching (alte Seite gegen deployten Worker), Umleitungen, Offline, `PRE`-Liste, `C` |

Kopplungen:
- A ↔ B: `gen_rules.mjs` kopiert den Regelcode nach `server/rules.js`; `replay.js` bildet `judge()`
  und `timing()` nach (von Hand, siehe A1).
- C ↔ B: Payloads von `/post`, `/start`, `/chal`, `/top`, `/forget`, `/stat`.
- E/C ↔ J: Storage-Keys und Datenflüsse stehen in `privacy.html`.
- D ↔ F: reine Optik (Strobe, Shapeshift, `spots()`, Formen) darf nie in `spec()` oder einen
  Spiel-RNG gelangen.

## Review A: Spielregeln

Geprüft: `spec()`, `plan()`, `solo()`, `pas()`, `mb()`, `mr()`, `sr()`, `rad()`, `pose()`, `tgt()`,
`step()`, `mult()`, `grd()`, `judge()`, Auto-Miss in `frame()`, `start()`/`lbTake()` (Seed und RNG),
`timing()`; `node tools/gen_rules.mjs --check` (aktuell), `cd server && npm test` (31 grün).

Ohne Befund:
- Kein `Math.random` im Regelcode; Practice läuft getrennt über `pspec()`.
- Alle Radiuskurven sind in `t` monoton (Reverse, Wobble mit Ableitung `-v(1-.7cos)`, Breath,
  Bounce mit `vb`, Mitglieder einer Passage über `mb()`/`mr()`). Damit ist die Bisektion in
  `ideal()`/`idealT()` eindeutig.
- `pose()` passt zu `rad()`: Tick landet bei `N*P` auf dem Ziel, Bounce wendet bei `rt+d`
  (gezeichnet `rt-d`), Breath trifft das Ziel bei `t = g`.
- `step()`: Punkte bleiben ganzzahlig (GR und MB sind Vielfache von 10), der Multiplikator gilt vor
  dem Hochzählen, das Schild lädt nur ohne gehaltenes Schild.
- Tap-Zeiten gehen ungerundet in `G.taps`, der Server rechnet mit denselben Floats.
- Daily: `DAY` und `SEED` beide aus dem lokalen Datum; `seedOf(DAY)` auf dem Server ergibt denselben
  Seed. Fortsetzen stellt den RNG her, indem es `spec()` für die gespielten Formen noch einmal aufruft
  (inklusive `rnd.pl`).
- `lbTake()` erzeugt `G.rng` nach dem Wechsel auf den Server-Seed neu.

Befunde:
- **A1 (P2) Bewertung einer Salvo doppelt implementiert.** *Behoben 19.12.: `salvoG()` und `dcG()`
  in `index.html`, genutzt von `judge()`, über `gen_rules.mjs` in `rules.js`, importiert von
  `replay.js`. `idealT()`/`ideal()` bleiben doppelt.* Die Zusammenfassung zu einer Note (Miss
  bei mehr als der Hälfte Misses, sonst gerundeter Mittelwert; Feint = Note der echten Form, Miss bei
  getipptem Decoy; Decoy getippt = Miss, durchgelassen = Perfect) steht einmal in `judge()` und
  einmal von Hand in `server/replay.js`. `gen_rules.mjs` deckt das nicht ab, und die Servertests
  prüfen nur `rules.js`, nie `judge()`. Ändert sich eine Seite allein, lehnt der Server Posts mit
  `score mismatch` ab, und kein Test merkt es. Vorschlag: eine Top-Level-Funktion (etwa
  `agg(R,sub)` plus Decoy-Note) in `index.html`, die `judge()` aufruft und die `gen_rules.mjs` mit
  nach `rules.js` kopiert. Ebenso doppelt, aber weniger kritisch: `idealT()` (Spiel, `timing()`)
  und `ideal()` (Server, `exact`/`spread`).
- **A2 (P3) Verdeckter RNG-Zustand.** `rnd.pl`, `rnd.sl`, `rnd.dc`, `rnd.bc` und `rnd.tc` hängen als
  Properties an der RNG-Funktion. Das ist korrekt, solange `spec()` pro Run genau einmal je `n` in
  aufsteigender Reihenfolge läuft (Spiel, `timing()`, `retro()` und `replay()` erzeugen dafür jeweils
  einen frischen RNG). Ein künftiger Aufruf außer der Reihe, etwa als Vorschau der nächsten Form,
  würde den Run still verschieben. In CLAUDE.md unter Key mechanics als Regel festhalten.
- **A3 (P3) Fragile Extraktion in `gen_rules.mjs`.** `fn()` schneidet bis zur ersten Zeile mit `}`
  in Spalte 0. Eine Funktion mit so einer Zeile im Inneren würde abgeschnitten; `--check` bliebe grün
  (gleiche Ausgabe), erst der Import in `npm test` würde scheitern. Die Tests gehören deshalb zu jeder
  Regeländerung, nicht nur `--check`.

## Review B: Server

Geprüft: `worker.js` vollständig (Routen, Token, Turnstile, `best()`, `spend()`, `rank()`,
`histRow()`, `forget()`, `stat()`, `sweep()`), `replay.js`, `schema.sql`, Migrationen,
`wrangler.toml`, Moderation in `server/README.md`.

Ohne Befund:
- Kein Score wird übernommen: Replay, Abgleich `score mismatch`, gespeichert wird nur der eigene
  Wert. Mutatoren sind ins Token signiert, Challenge-Tokens getrennt (`c|id|…`).
- Reihenfolge in `/post`: Größe → JSON → pid/Name → Rate-Limits (IP, Post-IP, Spieler) → Replay →
  Turnstile → Token und Dauer → Ban → Budget → Batch.
- `hist` wird in derselben Batch aus der Zeile selbst nachgeführt; erster Daily-Post und erster
  Challenge-Versuch laufen über `NOT EXISTS` in derselben Batch, das verträgt auch Races.
- `forget()`: Gegenbuchung der Zähler fremder Challenges (nur sichtbare Zeilen, wie beim Post), die
  Zählung `others` passt zur Reihenfolge der Batch, Budget wird immer belastet.
- `sweep()`: begrenzt auf `SWEEP` und das Restbudget, nie eine leere Batch, `hist` erst nach der
  letzten Zeile, Challenges erst bei leerem Board.
- `mut` und `flag` sind `NOT NULL DEFAULT 0`, also gibt es keine `null`-Falle in `mutOk()` für alte
  Zeilen.
- `TS_HOSTS` ist gesetzt; die pid wird von `/top` per GET ignoriert und steht nie in einer Antwort.

Befunde:
- **B1 (P2) Shadow-Ban über Challenges umgehbar.** *Behoben 19.12.: `shown()` in `worker.js`;
  `/chal`, `/start {c}`, `/post` (chal) und `/top` (Board `c<id>`) antworten für andere 404 `gone`,
  die Moderation setzt auch `chal.flag`; Tests in `server/test.mjs`. Braucht einen Worker-Deploy.* Eine versteckte Zeile darf ihr eigener Spieler zur
  Challenge machen (`chal()`, bewusst, damit er nichts merkt). `/chal {id}` gibt Name und Score dann
  aber jedem mit dem Link aus (`chalOut()` prüft `x.flag` nicht). Ein markierter Spieler kann seinen
  versteckten Score also per Challenge-Link verbreiten. Außerdem setzt die Moderation in
  `server/README.md` nur `scores.flag`, nicht `chal.flag`: Challenges gebannter Spieler bleiben voll
  sichtbar. Vorschlag: `chalOut()`/`/chal {id}` antworten für `x.flag <> 0` und `p <> x.pid` mit
  `gone`, `/start {c}` ebenso; in der Moderation zusätzlich
  `UPDATE chal SET flag=flag|8 WHERE pid IN (SELECT pid FROM ban)`.
- **B2 (P3) Run-Tokens sind mehrfach verwendbar.** Ein Endless- oder Challenge-Token gilt 6 h für
  beliebig viele Posts desselben Seeds (jeder mit eigenem Turnstile). Wer die Devtools bedienen kann,
  lernt einen Seed und postet ihn wiederholt mit besseren Taps. Das liegt im dokumentierten
  Bedrohungsmodell (berechnete Taps aus dem eigenen Browser verhindert der Server ohnehin nicht).
  Einmal-Tokens bräuchten eine Schreiboperation pro Run. Erst angehen, wenn das Board echte
  Konkurrenz hat.
- **B3 (P3) Ein falsch markierter Lauf verdrängt den sauberen Bestwert.** `best()` übernimmt beim
  besseren Score auch `flag`. Ein Fehlalarm (`F_FAST` durch eine schiefe Uhr, `F_STEADY`) versteckt
  den Spieler, und ein früherer sauberer Bestwert ist überschrieben. Die Moderation kann nur den
  markierten Lauf freischalten, nicht den alten zurückholen. Bewusst so (kein Signal an Cheater), aber
  wissen sollte man es; Alternative: eine markierte Zeile ersetzt nur eine markierte oder fehlende.
- **B4 (P3) Body-Größe ungeprüft.** `/forget` liest den Body ohne Längenlimit, `/start` prüft erst
  nach dem vollständigen Lesen (wie die anderen Routen auch). Cloudflare begrenzt den Body selbst,
  der Rest ist Kosmetik: `if (t.length > 1000) return err('size', 413)` wie bei `/chal`.
- ~~**B5 (P3) Umbenennen erreicht die Daily-Boards nicht.**~~ *Kein Befund (Review J5): Endless-
  und Daily-Zeilen behalten den alten Namen, bis neu gepostet wird; `privacy.html` sagt das seit
  12.12. („entries already posted keep the old one (delete your scores to remove it)“).*
- **B6 (P3, bekannt) Vorhersagbarer Daily.** Der Seed ist das Datum; künftige Dailies lassen sich mit
  verstellter Geräteuhr üben, und eine neue pid ist ein neuer erster Versuch. Ohne Konten ist das
  hinzunehmen.


## Review C–L (19.12., Stand `8c6bf95`)

Von je einem Subagent geprüft (nur gelesen, Tests headless in Chromium mit abgefangenen Requests,
kein Request an den Live-Server). Stichproben im Code und an Screenshots bestätigt: C1, C3, D2, D3,
E3, F1, G1, H4, I1, I3, J5, K1, L1. „Getestet“ heißt: im Test nachgestellt; sonst aus dem Code.
Doppelt gefundene Befunde stehen einmal, mit allen IDs.

### P2: zuerst beheben

✅ = behoben (19.12., Branch `claude/eloquent-clarke-4n6ih2`; getestet mit den Skripten der Review und einer Gegenprobe gegen den alten Stand).

| ID | Bereich | Befund | Fix |
|---|---|---|---|
| D1 ✅ | Run | **Daily: angefangene Salvo neu spielbar.** `judge()` schreibt `pulse_d<N>` erst nach der ganzen Salvo; Pause → Menu (oder Reload) mitten in einer Reihe spielt sie frisch, der Miss ist weg (getestet). Seit Daily #8 hat fast jeder Daily Reihen: ein Reroll trotz fehlendem Restart. | Teilstand (`sub`, `ts`) bei jedem Salvo-Tap mit speichern und beim Fortsetzen wiederherstellen, oder offene Mitglieder beim Fortsetzen als Miss werten. |
| D3 = E1 = H2 ✅ | Run | **Restart verwirft einen Endless-Bestwert.** `bRestart` → `start()` ohne `saveBest()`/`lbKeep()`, `quit()` hat beides: `pulse_hi` bleibt alt, der Run wird nie gepostet (getestet, dreimal unabhängig). | Für Endless vor `start()` `saveBest()` wie in `quit()`. |
| D4 = H1 ✅ | Run | **Pause im 950-ms-Fenster vor `finish()`** (nach der letzten Form oder dem letzten Miss; auch Auto-Pause beim App-Wechsel): Menu überspringt das Rundenende (kein Endscreen, kein `lbFlush`, `dailyAch`, `sendStat`, `ST.r`/`eh`, `OB.r`: ein neuer Spieler sieht die Kacheln weiter nicht), Restart verliert den Endless-Run (getestet). | `pause()` führt ein anstehendes `finish`/`endTutorial` sofort aus, statt zu pausieren. |
| D2 ✅ | Eingabe | **Gehaltene Taste tippt mehrfach** (kein `e.repeat`-Filter, keydown-Handler): Enter auf „Got it“ gehalten → die Form wird bei t ≈ 0,005 s angetippt, Miss (getestet, Daily #11); in Endless ohne Schild ist der Run vorbei. | `if(e.repeat)return` vor Tap und Enter. |
| C1 | LB-Client | **Ein Netzfehler beim Laden des Boards schaltet das Leaderboard für die Sitzung ab.** `lbTab()` setzt bei Timeout/Netzfehler `LBON=false`; das sperrt `lbSeed`, `chTok`, `lbFlush`, `lbRetry` und `G.chp`. Bestwerte dieser Sitzung gehen verloren, ein Challenge-Versuch wird verbraucht, ohne gepostet zu werden (getestet). | `LBON=false` nur bei `off`; bei Netzfehlern nur die Meldung. |
| C2 | LB-Client | **`lbFlush()` schreibt einen veralteten `pulse_lb` zurück:** gelesen am Anfang, gespeichert nach allen Posts (bis 90 s je Post). Ein neuer Name während eines Posts geht verloren (getestet); `L.d` wird erst am Ende gespeichert, ein Seiten-Schluss dazwischen postet den Daily erneut. | Nach jedem Post frisch lesen und nur die eigenen Felder mergen. |
| C3 | LB-Client | **„Delete my scores“ leert `pulse_lbc` nicht:** wartende Challenge-Versuche gehen nach erneutem Namen unter der neuen pid raus (getestet). Außerdem: ein `lbRetry` während `/forget` kann nach dem Delete posten (Zeile, die niemand mehr löschen kann); `G.lbp`/`CHF` bleiben, „Challenge friends“ teilt die gelöschte Challenge. | `pulse_lbc` mit leeren, Flush während `/forget` sperren, `G.lbp=false`, `CHF=null`. |
| L2 | PWA | **Alte Seite aus dem Cache verliert Posts still.** Netz über 3 s, HTTP 500 oder offline → alte `index.html` (getestet: Start nach 3,08 s mit der alten Version). Nach einem Regel-Deploy antwortet `/post` 400 `score mismatch`, `lbFlush()` verwirft den Post. Szenario: offline Daily gespielt, Deploy, wieder online → nie auf dem Board. | Regel-Version (Hash von `rules.js`) mitsenden; der Server antwortet mit einem eigenen Fehler, den das Spiel behält und nach `registration.update()` + Reload erneut versucht. |
| K1 | Tooling | **`npm test` prüft nicht, ob `rules.js` aktuell ist** (getestet: `PW` geändert, 31 grün). Eine Regeländerung ohne Neugenerieren geht grün durch, danach `score mismatch` auf jeden betroffenen Post. | Den Abgleich von `gen_rules.mjs --check` als ersten Test in `test.mjs`. |
| L1 | PWA | **Service Worker zerbricht bei einer Umleitung** (`sw.js` `page()`): eine umgeleitete Antwort für eine Navigation → `ERR_FAILED` (getestet mit 301). Bei einer eigenen Domain sieht jeder Wiederkehrer und jeder alte Share-Link eine Fehlerseite, und das SW-Update kommt nie an. | Vor jedem Umzug live: `if (r.redirected) return Response.redirect(r.url, 301)` ohne Cache; vor dem Umzug eine `sw.js`, die sich selbst abmeldet. |
| F1 | Rendering | **Text- und Icon-Cache `TXC` läuft bei jeder Form leer und neu voll:** der Schlüssel enthält die gerade überblendende Neonfarbe (`setPal()` in `next()`), etwa 10 neue `shadowBlur`-Canvases je Form (getestet: 296 in 60 s). Genau die Firefox-Last, gegen die `TXC` gebaut wurde; Kandidat für „Firefox nachtesten“ in `ideas.md`. | Als Standardfarbe die Zielfarbe `css(fieldOf(pal[0]).neon)` statt der Überblendung. |
| G1 | Audio | **Ab dem 5. Treffer einer Salvo kein Ton:** `[0,4,7,12][step]` ist ab 4 `undefined`, die Frequenz `NaN`, der Fehler wird in `tone()` geschluckt (getestet). Betrifft Salvos mit 5–6 Formen (10. Form ab Level 4, Daily-Reihen, Practice). | `[0,4,7,12,16,19]` oder `Math.min(step,3)`. |
| H3 | UI | **Endscreen läuft auf kleinen Phones über und scrollt nicht:** mit „Challenge friends“, Stats-Frage, Timing-Chip und zwei Grid-Zeilen endet er bei 669 px (360x640), 758 px (412x732); „Share stats“/„No thanks“ unerreichbar. Ein 6-stelliger Score ragt über den Rand (getestet). | `#end{overflow-y:auto;justify-content:safe center}`, Score nach Ziffernzahl verkleinern wie im HUD. |
| H4 | UI | **Menü im Querformat kaputt** (667x375 bis 844x390): Logo über dem oberen Rand, Coffee-Link auf dem Endless-Button, die Kacheln unter dem Rand (Screenshot). Im Browser spielen Leute quer. | `.ov` mit `safe center` + `overflow-y:auto`, Regel für niedrige Höhen (kleines Logo, Coffee-Link im Fluss). |
| I1 | Teilen | **Score auf der Share-Karte wird nicht eingepasst:** 250 px Unbounded, „99999“ ist 1084 px, „123450“ 1217 px breit bei 1080 px Karte; starke Endless-Runs sind an beiden Rändern abgeschnitten (PNG). | Mit `measureText` auf höchstens ~960 px skalieren. |
| I3 | Teilen | **`og.png` ist 826 KB.** WhatsApp zeigt Vorschauen über etwa 300 KB oft nicht an (Limit nicht live geprüft). | In `gen_images.mjs` als JPEG oder quantisiertes PNG unter 300 KB. |

### P3

Leaderboard-Client
- **C4** Ein verworfener Daily-Post (`gone`) setzt `L.d=DAY`, lässt `L.rd` stehen: die Menükachel zeigt den Rang von gestern. Fix: `delete L.rd`.
- **C5** Der Client prüft das Token-Alter nie. Scheitert Turnstile dauerhaft, hängt ein Post für immer. `lbKeep()` ersetzt einen wartenden Run nur durch einen besseren, so geht nach dessen Ablauf ein Run verloren, der besser war als der gepostete. `onload` ohne `window.turnstile` (Captive Portal) setzt `TSL` nicht zurück: keine Posts bis Reload. Fix: Token-Zeit prüfen, abgelaufene immer ersetzen, `TSL=null` im Fehlerfall.
- **C6** `WEEK`/`DAY` sind Konstanten vom Seitenstart. Ein Tab über Montag 00:00 UTC (PWA!) zeigt die alte Woche, postet jeden Run und setzt `G.lbp` falsch. Fix: neu berechnen (Funktion oder bei `visibilitychange`).
- **C7** `lbTab('c')` auf 404 `gone` (Challenge erst nach dem Öffnen versteckt, B1) zeigt „Can't reach…“ und lässt Play stehen, Play verbraucht den Versuch. Fix: wie `chOpen()` behandeln, `CH=null`.
- **C8** `chOpen()` hat keinen `LBQ`-Schutz: späte Antworten überschreiben eine andere Ansicht. Fix: `q=++LBQ` prüfen.
- **C9** `lbKeep()`/`chKeep()` während eines laufenden Flush: der neue Run geht erst beim nächsten Anlass raus, der Endscreen zeigt keinen Rang. Fix: Flag, danach einmal neu flushen.
- **C10 = H9** Das Turnstile-Widget `#ts` bleibt über einem neuen Run sichtbar, Taps landen im iframe. Ein Check, der während eines Runs startet, bleibt unsichtbar, und `lbBusy` hängt 90 s. Fix: in `start()` verstecken, in `finish()`/`menu()` wieder zeigen.
- **C11** `chTok()` schützt nur global mit `CHP`: Challenge B wird ohne Token gespielt und der Versuch trotzdem verbraucht. Fix: pro id oder Retry wie bei Endless.

Run-Ablauf
- **D5** Zweimal Pause innerhalb von `HOLD`: `resume()` addiert `HOLD` erneut, `vt()` steht nach „Ready“ bis 700 ms weiter. Fix: `G.off=n-G.vfrz+HOLD`.
- **D6** Bei Ruckeln trifft ein Tap zwischen einer Überquerung und dem nächsten Frame die alte Form: ein durchgelassener Decoy zählt als Miss, Salvo-Mitglied k statt k+1. Der Server repliziert identisch. Fix: in `tap()` erst Abgelaufenes auflösen.
- **D7** (latent) Die erste Begegnung zeigt nur die erste neue Art; `see()` markiert alle Arten der Form. In Daily #8–#40 kommt das nicht vor.
- **D8** (nicht getestet) Wird die Seite genau im Frame einer View Transition verborgen, setzt `start()` oder Resume `paused=false` nach `pause()`. Fix: `if(document.hidden)pause()`.

Speicher und Statistik
- **E2** ✅ *(behoben 19.12.; seit dem Import von Save-Dateien wichtiger)* `store.get` gibt ein gespeichertes `null` zurück und prüft keine Typen. `pulse_ach`, `pulse_look` oder `pulse_lb` = `null` bzw. `pulse_d<N>` ohne `r` legen das Spiel beim Laden lahm, bis die Website-Daten gelöscht werden (getestet). Das Spiel schreibt so etwas nie. Fix: `null` und einen falschen Grundtyp auf den Default abbilden.
- **E3** `kOf()` zählt eine Feint immer als `no`, auch die echte Form samt Timing (getestet). Das betrifft `ST.k`, den Practice-Decoy-Button und die anonymen Stats und widerspricht dem Kommentar „never timed“.

Rendering und Audio
- **F2** Reduced Motion schaltet das Miss-Wackeln (±6 px, 320 ms) nicht ab.
- **F3** Scatter-Spots sind in Pixeln gespeichert. Nach einer Drehung mitten in der Reihe kann ein Ziel außerhalb oder unter dem HUD liegen (berechnet).
- **F4** `field()`: `k=(now-w.t)/1300` ohne Klemmung, ein negativer Radius wirft in `arc` (nur mit einem synthetischen Bot gesehen). Fix: `Math.max(0,…)`.
- **G2** Die Jukebox-Vorschau von „Daily“/„Endless“ spielt den aktuellen Playlist-Song statt des Themas (getestet). Fix: `music(id||'menu',true)`.
- **G3** (Owner klären) Mute schaltet nur die Musik. Tap-, Tick- und Strobe-Töne klingen weiter, ein Weg, sie leise zu schalten, fehlt.

UI und Teilen
- **H5** 320 px breit: Logo unter dem `#np`-Pill, Coffee-Link überlappt die Kacheln, „+120 %“ bricht um.
- **H6** `go()` während eines laufenden `go()` führt `fn` sofort aus. Zweimal Back in einem Frame ergibt `mode='menu'` bei sichtbarer Pause (simuliert). Fix: einreihen.
- **H7** Die HUD-Unterzeile einer Challenge mit Mutatoren läuft bei 360 px beidseitig aus dem Bild. Fix: Namen mit Ellipsis.
- **H8** „20 %“ und „+120 %“ brechen vor dem „%“ um. Fix: NBSP.
- **H10** Kleine Touch-Ziele: `.cx` 32 px, „Change · Delete my scores“ direkt nebeneinander.
- **H11** Ein unvollständiges Grid (1 oder 7 Kacheln) steht im 5er-Raster linksbündig, auf dem Endscreen und auf der Karte.
- **I2** Das Kartenlabel „Challenge · vs Name“ mit Mutatoren ist bis 1169 px breit. Fix: skalieren oder zweite Zeile.
- **I4** `og.png` zeigt noch den Tunnel aus Ring-Echos, den das Spiel entfernt hat, und nur Kreise.
- **I5** (Risiko, iOS nicht geprüft) Der erste Tap auf „Challenge friends“ wartet auf `/chal`, danach ist die Nutzergeste für `navigator.share` in Safari wohl abgelaufen. Fix: Challenge schon bei `G.lbp` anlegen.

Recht und Doku
- **J1** `privacy.html` „On your device“: Es fehlen `pulse_mut`, `pulse_ch`, `pulse_lbr`/`pulse_lbc` (Tap-Zeiten, Token), `pulse_achv` und `pulse_ob.s`.
- **J2** `privacy.html`: Ein Post enthalte „the grades of a Daily and the number of shapes“, die rechnet aber der Server aus den Taps. Nicht erwähnt ist die pid bei `/chal {id,p}` und `/top`. `README.md`: Die Seed-Richtung ist vertauscht, Mutatoren fehlen, „hears nothing until…“ stimmt nicht für die Stats.
- **J3** `server/README.md` „What it stores“: Die Spalte `mut` fehlt. „Nothing is sent until a player enters a name“ ist falsch (`/top`, `/chal`, `/stat`).
- **J4** In `docs/processing.md` fehlt die `ban`-Tabelle (pid und Zeit, unbefristet).
- **J5** B5 war kein Befund (siehe oben, korrigiert).

Tooling und PWA
- **K2** Die Regel-Bits stehen dreifach von Hand: `runM()`, `mutOk()` und `lab.mjs`. Ein neues Bit ohne `mutOk` führt dazu, dass `/start` still `m=0` signiert und alle neuen Endless-Posts verworfen werden. Fix: `RALL` in `index.html`, über `gen_rules` exportiert.
- **K3** `gen_rules` prüft seine Ausgabe nicht. Eine neue Konstante in `spec()`/`pas()` fehlt dann in `rules.js`, `--check` bleibt grün, es kommt erst ein `ReferenceError` im betroffenen Zweig (getestet). Fix: Ausgabe importieren und auf freie Bezeichner prüfen (ESLint `no-undef` findet sie).
- **K4** (nicht getestet) `node:sqlite` geht ohne Flag erst ab Node 22.13, die Doku sagt 22.5+. Fix: 22.13+ und `engines` in `package.json`.
- **K5** `lab.mjs` hat `DAYS` von Hand aus `plan()` kopiert (heute gleich). Fix: per Regex lesen.
- **L3** Fehlt eine Datei aus `PRE` (404), bricht `addAll` ab und es gibt still keinen Offline-Modus (getestet). Fix: ein Test, der die `PRE`-Pfade prüft; `C` hochzählen, wenn Dateien wegfallen.
- **L4** (nicht getestet) Die iOS-Home-Bildschirm-App hat einen eigenen Speicher: neue pid, der Daily ist erneut spielbar, und „Delete“ in der App löscht die Safari-Zeilen nicht. Gehört in `privacy.html`. Owner klären: `orientation: portrait` im Manifest sperrt das Querformat der installierten App.

Regeln (A)
- **A4** (Owner klären) Daily #10 und #11 haben dieselbe Abfolge von Formarten (in, bnc×4, ghost, lock, bnc, lock, bnc), nur mit anderen Werten. Ist das gewollt, oder soll `plan()` zwei Tage in Folge denselben Zweig vermeiden?

### Ohne Befund (Auswahl)

Opt-in (kein Request vor Leaderboard, Link oder Stats; Turnstile nur beim Post mit Namen), die pid nie in einer URL, keine doppelten Posts (`lbBusy`), Fehlercodes passend zum Worker, Challenge-Fluss. Alle Spieltimer laufen auf `vt()`, kein doppeltes Urteil, Fortsetzen des Daily stellt den RNG her, Tap-Arrays passen zu `replay.js`. `real()` schützt alle Achievements, anonyme Stats nur mit Einwilligung und ohne pid/Name. Aufbewahrung wie `KEEP_*`, „one file“ und „no tracking“ stimmen. MIDI aktuell, der Scheduler auf `ac.currentTime`, keine Node-Lecks, Render-Arrays begrenzt, Optik zieht keinen Spiel-RNG. Back-Button in allen Wegen, kein Aufstauen der History. Share-Text in allen Modi. `rules.js` ohne freie Bezeichner, `lab.html` in `.gitignore`. Der SW lässt Leaderboard und Turnstile durch, `?c=` offline.

## Nächste Schritte

- Die P2 oben beheben. Zuerst die vier, die Spieler direkt treffen: D1, D3, D4 und D2. Dann C1–C3, K1 und L2 (Leaderboard-Daten), dann H3, H4 und I1 (Layout). L1 muss vor einem Domainwechsel live sein.
- G3, L4 (Querformat) und A4 entscheidet der Owner.
