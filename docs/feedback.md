# Feedback

Gesammeltes Feedback aus Playtests, neueste oben. Nur notiert, noch nichts gebaut.

## 2026-12-12

- **Salven aufbauen.** Salven immer steigern: erst 2er, dann 3er, dann 4er usw. Sprünge direkt
  auf große Salven kommen zu überraschend.
- **Training Mode.** Einzelne Effekte (Formtypen wie Reverse, Wobble, Blind, Salve, Scatter,
  Decoy, Lock …) gezielt üben können.
- **Daily-Aufgaben.** Tägliche Aufgaben, bei denen man mit Präzision High Scores machen kann.
- **Firefox-Hänger.** In Firefox gab es einen Hänger, muss untersucht werden. Aufgetreten in
  Endless, Level 10, Firefox am PC, neueste Version. Noch offen: kurzes Ruckeln oder Einfrieren.
- **Blind mehrfach.** Blind-Formen nicht nur am Ende unsichtbar, sondern mehrmals während des
  Flugs ein- und ausblenden.
- **Mutierende Form.** Eine Form, die ihre Gestalt während des Flugs ändert (z. B. Kreis wird
  Dreieck, Eckenzahl wechselt). Bewertung bliebe auf dem Radius, nur die Optik wechselt.
- **Wobble balancen.** Manchmal ist Wobble so schnell, dass man das Wobbeln gar nicht sieht.
- **Stats als Player Engagement.** Statistiken, die Spieler bei der Stange halten. Noch zu klären:
  Stats-Screen im Spiel (lokal, z. B. Läufe, Perfects, Serien, Verlauf) oder Messung von außen.
  Letzteres kollidiert mit „kein Tracking“ (CLAUDE.md, README, `privacy.html`).
- **Schwierigkeitsgrade.** Vermutlich verschiedene Stufen. Noch offen: was sich ändert (Treffer-
  Fenster `GR`, Tempo) und wie das zu Daily und Leaderboard passt (ein geteilter Seed braucht
  gleiche Regeln für alle).
- **Eigene Ladders.** Schwierigkeitsgrade brauchen wohl je ein eigenes Leaderboard, ebenso die
  Modifikationen (Training/Effekt-Varianten). Das hieße neue Boards in `server/` (heute `d<N>`,
  `w<N>`, `e`) und im Replay (`rules.js`).
