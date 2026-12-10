# CLAUDE.md — Pulse

One-tap timing game for phones: a ring shrinks (or grows) toward a solid circle, the player taps
when they line up. Graded Perfect / Great / Okay / Miss. Working title "Pulse".

The full project briefing (concept, virality levers, competitors, roadmap, open questions) is the
claude.ai doc "Pulse – Handy-Game Projektbriefing":
https://claude.ai/artifact/HSjqtfie3pprwzJbXtAAEu — `docs/briefing.md` is a summary of it as of
2026-12-10. The game was prototyped in a claude.ai project ("RingGame"); the original artifact
is https://claude.ai/artifact/Y8tkLmDDMPXYzj2RSWVfwc. This repo is now the source of truth for
the code.

## Hard constraints

- Goal: spread by sharing, not by ads. No monetisation, no tracking, for now.
- Cheap: one `index.html` (canvas + vanilla JS), no server, no accounts, no backend, no build.
  No feature that needs a server without the owner's explicit OK.
- Web game by link first; App Store / Google Play (via Capacitor) only once it works.
- Game UI in English with minimal text. Talk to the owner in German, direct and short.
- Test every idea for virality: understood in one second? Do people want to share it?

## Layout

- `index.html` — the whole game. Open it in a browser; no install.
- `docs/briefing.md` — concept, parameters, roadmap.

## Key mechanics in code

- Daily seed: date as `YYYYMMDD` into mulberry32; Daily #1 = 2026-12-09 (`DAY` in `index.html`).
  Changing `spec()`, `rad()` or the RNG call order changes every past and future Daily.
- Grade windows (`GR`): radius error < 0.008 / 0.02 / 0.04 of the short screen side.
- Storage: `localStorage` keys `pulse_best`, `pulse_d<N>`.

## Next step

Duel link: seed and own run in the URL, friend plays the same rings against your ghost.
