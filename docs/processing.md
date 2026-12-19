# Record of processing activities (GDPR Art. 30)

Controller: see the imprint in `privacy.html`. No processor besides those below, no data protection
officer (not required). Keep in step with `privacy.html`.

| | Hosting the game | Leaderboard | Bot check | Anonymous stats |
|---|---|---|---|---|
| Purpose | deliver `index.html` and assets | public top lists, ranks, Daily and Endless boards, challenges | keep scripts from posting | tune the difficulty |
| Data subjects | every visitor | players who entered a name; players whose run someone challenged | players who post | players who switched on "Share anonymous stats" |
| Data | IP address, browser details (access logs) | player id (random), chosen name, country (from IP, by Cloudflare), score, grades, shape count, post time, hidden-flag, tap spread, seed and mutators of the Endless run kept on a board; per challenge a copy of the run challenged (name, country, score, shapes, seed, mutators, flag) and counters (tap times and tokens are received to check the score, not stored) | IP address, TLS fingerprint, User-Agent, site key and origin | per finished run without mutators, sums per kind of shape (count, grades, ms off), mode, Daily number or rules bits, Endless shapes, level and the kind that ended it; added to totals per UTC day, never stored per run; no id, name, country or tap times. Probably not personal data once added (no identifier); the request itself carries the IP |
| Legal basis | Art. 6(1)(f) | Art. 6(1)(b); anti-cheat Art. 6(1)(f) | Art. 6(1)(f); device access § 165(3) TKG 2021 | Art. 6(1)(a) consent (switch, or yes to the one-time question on the end screen; default off, revocable) |
| Recipients | GitHub, Inc. (USA, DPF) | Cloudflare, Inc. (USA, DPF + SCC, processor under its DPA); name, country, scores public | Cloudflare, Inc.: processor for the check, independent controller for improving its bot detection | Cloudflare, Inc. (as for the leaderboard); totals read only by the controller |
| Retention | GitHub's own | Daily boards 90 days, weekly boards 13 weeks, challenges with their boards 90 days (cron `sweep()`); all-time best until the player deletes it (`/forget`) or the leaderboard shuts down; IP not stored (rate limits count it in Cloudflare only); error logs (where and message, no personal data) 3 days in Cloudflare Workers Logs | Cloudflare's own; token single use | totals 400 days (cron `sweep()`); IP not stored |
| Security | HTTPS | HTTPS, no IP stored, pid is a 128-bit random secret, rate limits | HTTPS | HTTPS, no identifier, rate limits, write budget |

Local storage on the player's device (`pulse_*` keys, see `CLAUDE.md`; the service worker's cache of
the game's own files, `sw.js`) is not processing by the controller: it never leaves the device, except the leaderboard data and the anonymous stats above. The
save file ("Save to a file", the same keys in one JSON file) is written on the player's device for the
player, who decides where it goes; nothing of it reaches the controller.
