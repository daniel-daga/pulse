# Pulse leaderboard server

A Cloudflare Worker with a D1 (SQLite) database. Free tier is plenty. The game works without it:
with `LB_ = ''` in `index.html` all leaderboard UI is hidden.

## What it stores

Per player and board (`d<N>` = Daily #N, `w<N>` = Endless week N, `e` = Endless all time): a random
player id (made by the game on the first post, not tied to anything), the chosen name, the country
Cloudflare reads from the request (`request.cf.country`), score, Endless shape count, Daily grade
grid, time, for review a hidden-flag and how far the run's taps scatter (`spread`, ms), and for
Endless rows the seed of the run, so it can be challenged. No IP, no cookies, no account.

Challenges (`chal`): anyone can challenge an Endless row (`POST /chal {b, r}`, r = the row's `k` from
`/top`), a player their own posted run also by its seed (`POST /chal {p, seed}`, the end screen's
"Challenge friends"). That makes a copy of the run as it is then (player id, name, country, score, shapes, flag,
seed) under a random public id, the link `?c=<id>`, and a board `c<id>` that starts with the run
challenged. Challengers play the same seed with a token from `/start {c: id}` (signed `c|`, so it can't
post to the Endless boards) and post `k: 'chal'`; the first post per player counts, the player
challenged can't try their own, and `tried`/`beat` count the shown challengers (rebuilt by
`schema.sql`). A challenge run never counts for `w<N>` or `e`: its seed is public, so it can be
practised (in a modified game, even before the first try), which no seed-based challenge can avoid;
first try only keeps it fair among people who play straight. A hidden row can only be challenged by
its own player, and that challenge stays theirs alone (`chal.flag`, copied from the row): to anyone
else `/chal`, `/start {c}`, `/post` and its board in `/top` answer 404 `gone`, so its link can't
spread the hidden score. Nothing is sent until a player enters a name. Rate
limits count requests per IP (Cloudflare's counter, nothing stored here).

Deleting: `POST /forget {p}` deletes every row of a player (the game's "Delete my scores"; the
player id is the proof, it is never in an answer). Retention: a daily cron (`[triggers]` in
`wrangler.toml`, `scheduled()` in `worker.js`) deletes Daily boards older than 90 days, weekly
boards older than 13 weeks and challenges older than 90 days, with their boards and `hist` rows;
the all-time board stays. `/forget` also deletes the player's challenges with their boards and takes
their first tries out of other challenges' counters. To delete a player by
hand (email request), find their pid by name, then call `/forget` with it, which keeps `hist` in step:
`npx wrangler d1 execute pulse-lb --remote --command "SELECT pid, board, score, at FROM scores WHERE name='…'"`,
then `curl -X POST https://pulse-lb.<you>.workers.dev/forget -d '{"p":"<pid>"}'`. Keep
`privacy.html` true when any of this changes.

## Cheating

The game posts the tap times of a run, not just the score. The server replays them against the
game's own rules (`rules.js`, generated from `index.html` by `node tools/gen_rules.mjs`) and stores
the score it computes; a mismatch is refused. That stops edited scores. Since the rules are public,
a script can still compute ideal tap times. What makes that harder:

- Suspect runs are hidden, not refused (shadow ban): stored with a `flag`, left out of every top
  list, rank and count, while their player sees them where they would stand. So a script gets no
  answer to tune against. Flag bits:
  - 1: machine-exact, more than max(5, a quarter) of the taps within 0.2 ms of the ideal time.
  - 2: too steady, `spread` under 2 ms over at least 10 taps. `spread` (replay.js `spreadOf`) is
    the RMS distance of the taps from their own median after dropping the furthest 20 %, about 0.62
    times their standard deviation. People scatter 15 ms and more (touch input alone jitters by
    several ms); at 10 ms a person is taken for a script in about 0.2 % of Dailies. A script adding
    2 ms of noise is caught in 96 % of Dailies, 3 ms in 61 %, 4 ms in 25 %, 6 ms in 3 %.
  - 4: an Endless run posted sooner than it can have taken (below).
  - 8: the player is in the `ban` table.
- Endless runs need a token, and the server picks their seed: `/start` answers a random seed and a
  token that signs it with the time (`LB_KEY`). The game (only once the player has a name) asks
  ahead of its next Endless run, so the pair is usually there when the run starts; if not, the first
  shape waits for it up to 1.5 s, then the run goes on with a seed of its own and can't be posted.
  Nobody can choose a seed or play the same one again to learn its shapes. The token also signs the
  run's mutators (`/start {m}`, bits; none = signed as before), and the post must carry the same `m`:
  the replay plays them, and Blind or No shield can't be claimed after the run. The post must carry the
  token, may not arrive sooner than the run can have taken after the token was issued (tap times plus
  the pauses between shapes, minus 7 s) and not more than 6 h later; it counts for the week the
  token was issued in. A forged 3000-shape run takes about an hour to post, and very long runs can't be posted at all.
  Runs played before entering a name are not posted.
- Every post needs a fresh Cloudflare Turnstile token (`ts`; single use, valid 5 minutes), checked
  with the secret `TS_SECRET` against Cloudflare's siteverify (no IP sent along); it must be for the
  action `post` and come from a page on one of the hosts in `TS_HOSTS` (`wrangler.toml`; change it
  with the game's domain and the widget's hostname). So a post needs a
  browser that just passed the check: a script can't post on its own, nor a bot left playing under
  a name. 403 `human` if the check fails (the game keeps the run and tries again later), 500
  `server` if Cloudflare can't be asked. The game loads the Turnstile script on the first post of a
  player with a name, never before; the check is invisible unless Cloudflare wants a click.
  It does not stop a person who solves the check and posts computed taps by hand.
- Rate limits: 60 requests a minute per IP, of them 20 posts, and 10 posts a minute per player.
- A write budget: at most `LB_WRITES` rows written a UTC day (90000, `wrangler.toml`; D1 Free
  allows 100,000 and counts every index entry), counted in the `budget` table. A Daily post takes
  about 10, an Endless post about 27 (`W_DAILY`, `W_ENDLESS` in `worker.js`); making a challenge about 14, a challenge post about 11. Player ids cost
  nothing, so a flood of fake players could otherwise use up D1's daily writes and stop the
  leaderboard for everyone. Past the budget posts answer 503 `busy`; the game keeps the run and posts
  it later. `/forget` always runs and is charged; the retention sweep deletes at most 4000 rows a run
  and only what still fits, so a big backlog goes over the next days. It does not stop one person
  who passes Turnstile again and again from using up the day's budget (20 posts a minute per IP):
  a day without posts at worst, which ends at midnight UTC.

None of this stops a script that adds 6 ms or more of noise (it still makes about 980 of 1000 in
the Daily), nor a slowed-down game (a userscript slowing `performance.now` and
`requestAnimationFrame`) or practising the Daily in a private window first: no web leaderboard
can. Hide such players by hand (Moderation, below). A shadow-banned player who looks at the board
without their id (another browser) can tell; most won't.

After changing `GR`, `spec()`, `sr()`, `rad()` or `mulberry()` in `index.html`: run
`node tools/gen_rules.mjs` and redeploy, or new posts are refused as "score mismatch".

## Deploy (once)

```sh
cd server
npm install
npx wrangler login
npx wrangler d1 create pulse-lb          # copy the database_id into wrangler.toml
npx wrangler d1 execute pulse-lb --remote --file schema.sql   # an older database: migrate-1.sql (before hidden runs) and migrate-2.sql (before challenges) first
openssl rand -hex 32 | npx wrangler secret put LB_KEY   # signs Endless run tokens
npx wrangler secret put TS_SECRET        # Turnstile secret key (below)
npx wrangler deploy                      # prints https://pulse-lb.<you>.workers.dev
```

Turnstile: Cloudflare dashboard → Turnstile → Add widget, hostname of the game (e.g.
`daniel-daga.github.io`), widget mode Managed. It gives a site key (public) and a secret key.

**Updating the worker:** run `schema.sql` on the remote database before every `npx wrangler deploy`
(it is idempotent). For challenges (2026-12-12): `migrate-2.sql` once, then `schema.sql`, then
deploy; Endless rows posted before keep no seed and get no swords until their player posts a better
run. A game with challenges talking to an older worker shows no swords (rows carry no `k`) and can't open a
challenge link, so the order of deploy and push doesn't matter here. New code can need a new index: `/forget` looks rows up by `scores_pid`, and
without it every call reads the whole `scores` table. Deploy the worker and push the game together
when the API changes (as when `/start` started picking the seed: an older game keeps its own seed,
so its Endless runs are refused as `token` and dropped).

Then set `const LB_='https://pulse-lb.<you>.workers.dev'` and `const TS_='<site key>'` in
`index.html` and push. Deploy the worker and push the game together: an old game without `TS_`
can't post to a worker that wants a token (its runs wait in the browser), a new game can't get a
token without `TS_`.

Optional: `npx wrangler secret put LB_BLOCK` with comma-separated words names may not contain
(case, accents, spaces and punctuation ignored). A player whose name is refused is asked for another;
their scores wait until then. A secret, so the list is not in the public repo.

## Run locally

```sh
printf 'LB_KEY=dev\nTS_SECRET=1x0000000000000000000000000000000AA\nTS_HOSTS=""\n' > .dev.vars
npx wrangler d1 execute pulse-lb --local --file schema.sql
npx wrangler dev                         # http://localhost:8787, set LB_ to that in a local copy
```

In the local copy set `TS_` to one of Cloudflare's test site keys: `1x00000000000000000000AA`
always passes, `3x00000000000000000000FF` always wants a click (shows `#ts`). The test secret above
accepts their dummy token; its answer names no real host, hence the empty `TS_HOSTS`.

Errors (a route that threw, Turnstile's siteverify not reachable, a failed retention sweep) are
logged with `console.error`: where and the message, never an IP, player id or name. Cloudflare keeps
them 3 days (`[observability.logs]`, invocation logs off so no request details are stored): Workers
→ pulse-lb → Logs in the dashboard, or live with `npx wrangler tail`. A failed sweep also shows as
an exception among the worker's cron events.

Tests (Node 22.5+, no install): `npm test`. They run the worker against an in-memory SQLite.

## Free plan

Built to stay inside Cloudflare's free limits (D1: 5 million rows read, 100,000 written a day): no
query reads a whole board. Totals and "top N %" come from the `hist` table (score buckets per board
and country, kept in step by the worker inside the same batch as the score), exact ranks are counted
only up to place 100 (the top 50 come from the cached list, no count at all), top lists are cached
for 20 s in each worker instance, and every route is rate-limited per IP. A leaderboard view costs at
most a few hundred rows read, an Endless post under a thousand. If `hist` ever drifts (rows deleted by hand),
running `schema.sql` again rebuilds it from `scores`.

## Switching it off

- In the game: `const LB_=''` in `index.html` hides everything and sends nothing.
- On the server: `LB_OFF = "1"` in `wrangler.toml`, then `npx wrangler deploy`. `/top`, `/start` and
  `/post` answer 503 "off"; a player who opens the leaderboard reads "switched off" and the links hide until
  the next load. Scores waiting in players' browsers stay there and post once it is back on.
- Server down or not reachable within 6 s: the same, "can't reach".
- The game sends nothing at load; the first request comes when a player opens the leaderboard.
  Once they have entered a name: posts after runs and a `/start` ahead of Endless runs.

## Moderation

A banned player's posts are taken but hidden (flag 8), like the runs the server flags itself. Look
at the top and at what was hidden, ban (hide all their rows), or show a run wrongly taken for a
script; after any change to `flag`, rebuild the counts. A ban hides the player's challenges too
(`chal.flag`); a run shown again shows its challenge again:

```sh
npx wrangler d1 execute pulse-lb --remote --command "SELECT board,pid,name,score,spread,flag FROM scores WHERE flag=0 ORDER BY score DESC LIMIT 30"
npx wrangler d1 execute pulse-lb --remote --command "SELECT board,pid,name,score,spread,flag FROM scores WHERE flag<>0 ORDER BY at DESC LIMIT 50"
npx wrangler d1 execute pulse-lb --remote --command "INSERT OR IGNORE INTO ban (pid) SELECT pid FROM scores WHERE name='...'"
npx wrangler d1 execute pulse-lb --remote --command "UPDATE scores SET flag=flag|8 WHERE pid IN (SELECT pid FROM ban)"
npx wrangler d1 execute pulse-lb --remote --command "UPDATE chal SET flag=flag|8 WHERE pid IN (SELECT pid FROM ban)"
npx wrangler d1 execute pulse-lb --remote --command "UPDATE scores SET flag=0 WHERE board='...' AND pid='...'"   # wrongly hidden
npx wrangler d1 execute pulse-lb --remote --command "UPDATE chal SET flag=0 WHERE pid='...' AND seed=..."   # and its challenge, if it has one
npx wrangler d1 execute pulse-lb --remote --file schema.sql   # afterwards: rebuild the counts
```

The ban is per player id: someone who clears their browser data gets a new one. `spread` of shown
runs tells how people really scatter: if the lowest stay far above 2 ms, `SPREAD` in `worker.js` can
go up.

## Statistics (opt-in)

Players who switch on "Share anonymous stats" (Stats tab, off by default, not tied to a name) send
`POST /stat` after each finished Daily or Endless run without mutators: sums per kind of shape for
that run. The worker only adds them to the `stat` table: totals per UTC day, mode (`d`/`e`), `v`
(Endless: the run's rules bits, e.g. 15360 = `RV|RTK|RSR|RBL`; Daily: its number) and kind. Never a
row per run, no player id, name or country. Kept 400 days. No Turnstile: nothing of it is shown, and
the rate limits and the write budget hold a flood.

```sh
# per kind of shape, last 14 days of Endless: accuracy as in the Stats tab, Miss rate, mean ms off, runs it ended
npx wrangler d1 execute pulse-lb --remote --command "SELECT kind, SUM(taps) n, ROUND((SUM(p)*100+SUM(g)*60+SUM(o)*30)*1.0/SUM(taps),1) acc, ROUND(SUM(miss)*100.0/SUM(taps),1) miss_pct, ROUND(SUM(ams)/MAX(SUM(timed),1),1) ms_off, ROUND(SUM(ms)/MAX(SUM(timed),1),1) bias, SUM(ends) ended FROM stat WHERE mode='e' AND day>=CAST(unixepoch()/86400 AS INT)-14 AND kind NOT LIKE 'lv%' GROUP BY kind ORDER BY acc"
# where Endless runs end: runs per level
npx wrangler d1 execute pulse-lb --remote --command "SELECT kind, SUM(runs) FROM stat WHERE mode='e' AND kind LIKE 'lv%' GROUP BY kind ORDER BY CAST(SUBSTR(kind,3) AS INT)"
# one Daily, by number
npx wrangler d1 execute pulse-lb --remote --command "SELECT kind, SUM(runs), SUM(taps), SUM(p), SUM(g), SUM(o), SUM(miss) FROM stat WHERE mode='d' AND v=12 GROUP BY kind"
```

Compare `v` before and after a rules change (a new rules bit) to see what it did.
