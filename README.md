# Pulse

**A one-tap timing game. Tap when the shapes line up.**

▶ **Play: https://daniel-daga.github.io/pulse/** (made for phones, works on desktop too: tap, click or Space)

[![Pulse](og.png)](https://daniel-daga.github.io/pulse/)

- **Daily Challenge**: 10 shapes, the same for everyone each day. Share your result as an emoji grid.
- **Endless**: it gets faster and stranger until your first miss. Shapes in a row build a multiplier, Perfects charge a shield that saves you once, and Decoys must not be tapped.
- Graded Perfect / Great / Okay / Miss on how close the shapes are when you tap.
- **Leaderboard** (optional): enter a name to post your Dailies and Endless bests. Daily, Endless this week and all time, worldwide or in your country.
- **Challenges**: tap the swords on any Endless run in the leaderboard to play the same shapes against its score, or share the link with a friend. Your first try counts.

## How it's built

- One `index.html`: canvas and vanilla JS. No framework, no build step, no accounts.
- Installable as an app (Add to Home Screen) and playable offline once loaded: a small service worker (`sw.js`) caches the game's own files. The leaderboard needs a connection. "Save to a file" in Stats moves your progress to another browser or device (no account, no server).
- No ads, no tracking, no cookies, no third-party requests. Fonts are self-hosted, and progress stays in your browser's `localStorage`. The one exception is the leaderboard's bot check (below), and only once you post scores.
- The only server is the optional leaderboard (`server/`, a Cloudflare Worker). It hears nothing from the game until you open the leaderboard or a challenge link, and gets nothing of yours until you enter a name; then it gets that name, your scores, the tap times of those runs, a random player id and, at the start of each Endless run, that run's random seed, and Cloudflare tells it your country (for the flag and the country filter; your IP is not stored). It replays the tap times to check every score. Before each post, Cloudflare Turnstile checks that a person's browser is posting, not a bot; its script loads only then, never for players who don't post.
- Anonymous stats (opt-in, a switch in Stats, off by default): after a finished run the game sends the same server sums of hits and timing per kind of shape, with no name, id or country; the server only adds them to daily totals, to tune the difficulty.
- The daily shapes come from a seeded PRNG (mulberry32, seeded with the date), so everyone gets the same Daily without a backend.
- The music (13 chiptune songs) is composed in code and played live with Web Audio. `node tools/gen_midi.mjs` exports it to `music/*.mid`.

- Leaderboard data can be deleted by the player at any time ("Delete my scores"); Daily boards are deleted after 90 days, weekly ones after 13 weeks, challenges after 90 days. GitHub Pages, which hosts the game, keeps its own access logs. Details: [privacy.html](privacy.html).

To run it locally, open `index.html` in a browser, or serve the folder with any static server.

## Credits

Fonts: [Unbounded](https://github.com/googlefonts/unbounded) and [DM Sans](https://github.com/googlefonts/dm-fonts), both under the SIL Open Font License (`fonts/OFL-*.txt`).
