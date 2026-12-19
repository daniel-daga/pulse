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
- **B5 (P3) Umbenennen erreicht die Daily-Boards nicht.** Endless-Zeilen übernehmen den neuen Namen,
  Daily-Zeilen (`INSERT OR IGNORE`) behalten bis zu 90 Tage den alten. Falls ein Name aus
  Datenschutzgründen weg soll, hilft nur `/forget`; in `privacy.html` ist das nicht erwähnt.
- **B6 (P3, bekannt) Vorhersagbarer Daily.** Der Seed ist das Datum; künftige Dailies lassen sich mit
  verstellter Geräteuhr üben, und eine neue pid ist ein neuer erster Versuch. Ohne Konten ist das
  hinzunehmen.

## Nächste Schritte

- A1 und B1 sind behoben (Branch); Merge nach `main` und Worker-Deploy gehören zusammen (OK des Owners).
- Review C und D (C hängt an B1: Challenge-Ansicht bei `gone`).
