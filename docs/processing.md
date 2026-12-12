# Record of processing activities (GDPR Art. 30)

Controller: see the imprint in `privacy.html`. No processor besides those below, no data protection
officer (not required). Keep in step with `privacy.html`.

| | Hosting the game | Leaderboard | Bot check |
|---|---|---|---|
| Purpose | deliver `index.html` and assets | public top lists, ranks, Daily and Endless boards, challenges | keep scripts from posting |
| Data subjects | every visitor | players who entered a name; players whose run someone challenged | players who post |
| Data | IP address, browser details (access logs) | player id (random), chosen name, country (from IP, by Cloudflare), score, grades, shape count, post time, hidden-flag, tap spread, seed and mutators of the Endless run kept on a board; per challenge a copy of the run challenged (name, country, score, shapes, seed, mutators, flag) and counters (tap times and tokens are received to check the score, not stored) | IP address, TLS fingerprint, User-Agent, site key and origin |
| Legal basis | Art. 6(1)(f) | Art. 6(1)(b); anti-cheat Art. 6(1)(f) | Art. 6(1)(f); device access § 165(3) TKG 2021 |
| Recipients | GitHub, Inc. (USA, DPF) | Cloudflare, Inc. (USA, DPF + SCC, processor under its DPA); name, country, scores public | Cloudflare, Inc.: processor for the check, independent controller for improving its bot detection |
| Retention | GitHub's own | Daily boards 90 days, weekly boards 13 weeks, challenges with their boards 90 days (cron `sweep()`); all-time best until the player deletes it (`/forget`) or the leaderboard shuts down; IP not stored (rate limits count it in Cloudflare only); error logs (where and message, no personal data) 3 days in Cloudflare Workers Logs | Cloudflare's own; token single use |
| Security | HTTPS | HTTPS, no IP stored, pid is a 128-bit random secret, rate limits | HTTPS |

Local storage on the player's device (`pulse_*` keys, see `CLAUDE.md`) is not processing by the
controller: it never leaves the device, except the leaderboard data above.
