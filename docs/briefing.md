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

Ein Ring läuft auf einen soliden Kreis zu, der Spieler tippt, wenn beide übereinanderliegen. Eine
Geste, etwa 15 Sekunden pro Runde.

| Bewertung | Abweichung (Anteil der kurzen Seite) | Daily-Punkte | Farbe |
| --- | --- | --- | --- |
| Perfect | unter 0,8 % | 100 | Grün |
| Great | unter 2 % | 60 | Gelb |
| Okay | unter 4 % | 30 | Orange |
| Miss | darüber oder verpasst | 0 | Rot |

Ringtypen: Normal (schrumpft), Reverse (wächst aus der Mitte), Wobble (Tempo schwankt), Blind
(verschwindet kurz vor dem Ziel).

Modi:
- **Daily #N:** 10 Ringe, für alle gleich, ein Versuch pro Tag, maximal 1000 Punkte. Ring 3 ist
  immer Reverse, ab Ring 7 sind Blind-Runden möglich.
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

Die Ring-Timing-Mechanik gibt es mehrfach im App Store (RingLock, PulseHit, TapRingsAlign, Circle
TapTap, Ring Rush), alle als klassische Apps mit Werbung und ohne Link zum Teilen. Der
Unterschied muss in der Verbreitung liegen: Browser-Link statt App, Daily als Hauptmodus, keine
Werbung.

## Geplante Hooks (alle ohne Server)

| Hook | Idee | Aufwand |
| --- | --- | --- |
| Duell-Link (nächstes Feature) | Seed und eigener Lauf in der URL, der Freund spielt gegen deinen Geist | gering |
| Timing-Typ | Sniper / Rusher / Zögerer / Chaot plus „Ø 6 ms daneben“ in der Share-Zeile | gering |
| Ring-Kette | Mini-Rangliste im `#`-Teil der URL, bis etwa 20 Glieder, nur für die Daily des Tages | mittel |
| Auto-Clip | 6-Sekunden-Clip im Hochformat per Nachrendern und MediaRecorder; braucht eigene Domain, iOS Safari testen | mittel |

Weitere Ideen: Rhythmus statt Reflex (Ringe im Takt eines Beats), weltweiter Live-Wert (braucht
einen kleinen Server, also nur mit Zustimmung).

## Parameter des Prototyps

- Startradius 62 % der kurzen Bildschirmseite, Zielkreis 10 bis 20 %
- Tempo Daily: 0,32 + 0,045 pro Ring (Bildschirmanteil pro Sekunde)
- Tempo Endless: 0,28 + 0,022 pro Ring, maximal 0,95
- Reverse-Ringe laufen mit 55 % des Tempos

## Roadmap

1. Prototyp am Handy spielen, Schwierigkeit justieren (Treffer-Fenster, Tempo)
2. Duell-Link einbauen
3. Eigene Domain und kostenloses Hosting (GitHub Pages oder Netlify)
4. Soft-Launch im Freundeskreis, messen ob Ergebnisse geteilt werden
5. Kurze TikTok-Clips mit Blind-Runden und Perfect-Serien
6. Erst bei Erfolg: App-Store- und Google-Play-Version per Capacitor

## Offene Fragen

- Ist das Timing zu leicht oder zu schwer?
- Bleibt der Name Pulse? Domain verfügbar?
- Duell-Link, Rhythmus oder Live-Wert als Haupt-Twist?
- Englische Oberfläche beibehalten oder zusätzlich Deutsch?
- GitHub Pages braucht bei einem privaten Repo einen bezahlten Plan, sonst Netlify oder ein
  eigenes öffentliches Pages-Repo.
