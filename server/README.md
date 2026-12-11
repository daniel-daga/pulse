# Pulse leaderboard server

A Cloudflare Worker with a D1 (SQLite) database. Free tier is plenty. The game works without it:
with `LB_ = ''` in `index.html` all leaderboard UI is hidden.

## What it stores

Per player and board (`d<N>` = Daily #N, `w<N>` = Endless week N, `e` = Endless all time): a random
player id (made by the game on the first post, not tied to anything), the chosen name, the country
Cloudflare reads from the request (`request.cf.country`), score, Endless shape count, Daily grade
grid, time. No IP, no cookies, no account. Nothing is sent until a player enters a name. Rate
limits count requests per IP (Cloudflare's counter, nothing stored here).

## Cheating

The game posts the tap times of a run, not just the score. The server replays them against the
game's own rules (`rules.js`, generated from `index.html` by `node tools/gen_rules.mjs`) and stores
the score it computes; a mismatch is refused. That stops edited scores. Since the rules are public,
a script can still compute ideal tap times. Three things make that harder:

- Machine-exact taps are refused (`run: machine`): more than max(5, a quarter) of the taps within
  0.2 ms of the ideal time. People land there almost never (simulated: 0.2 % of Dailies at a
  spread of 1 ms, none at 4 ms; real players spread 10 ms and more).
- Endless runs need a token: at the start of every run the game (only once the player has a name)
  posts its seed to `/start` and gets it back signed with the time (`LB_KEY`). The post must carry
  it, may not arrive sooner than the run can have taken (tap times plus the pauses between shapes,
  minus 7 s for a slow `/start`) and not more than 6 h later; it counts for the week the run started
  in. A forged 3000-shape run takes about an hour to post, and very long runs can't be posted at all.
  Runs played before entering a name are not posted.
- Rate limits: 60 requests a minute per IP, 10 posts a minute per player.

None of this stops someone who adds human-like noise to computed taps and waits: no web leaderboard
can. Ban such players by hand (Moderation, below).

After changing `GR`, `spec()`, `sr()`, `rad()` or `mulberry()` in `index.html`: run
`node tools/gen_rules.mjs` and redeploy, or new posts are refused as "score mismatch".

## Deploy (once)

```sh
cd server
npm install
npx wrangler login
npx wrangler d1 create pulse-lb          # copy the database_id into wrangler.toml
npx wrangler d1 execute pulse-lb --remote --file schema.sql
openssl rand -hex 32 | npx wrangler secret put LB_KEY   # signs Endless run tokens
npx wrangler deploy                      # prints https://pulse-lb.<you>.workers.dev
```

Then set `const LB_='https://pulse-lb.<you>.workers.dev'` in `index.html` and push.

Optional: `npx wrangler secret put LB_BLOCK` with comma-separated words names may not contain
(case, accents, spaces and punctuation ignored). A player whose name is refused is asked for another;
their scores wait until then. A secret, so the list is not in the public repo.

## Run locally

```sh
echo "LB_KEY=dev" > .dev.vars
npx wrangler d1 execute pulse-lb --local --file schema.sql
npx wrangler dev                         # http://localhost:8787, set LB_ to that in a local copy
```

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
  Once they have entered a name: posts after runs and a `/start` at the beginning of Endless runs.

## Moderation

A banned player's posts are refused (403 "banned"; the game drops them quietly). Ban, then delete
their rows, then rebuild the counts:

```sh
npx wrangler d1 execute pulse-lb --remote --command "SELECT board,pid,name,score FROM scores ORDER BY at DESC LIMIT 50"
npx wrangler d1 execute pulse-lb --remote --command "INSERT OR IGNORE INTO ban (pid) SELECT pid FROM scores WHERE name='...'"
npx wrangler d1 execute pulse-lb --remote --command "DELETE FROM scores WHERE pid IN (SELECT pid FROM ban)"
npx wrangler d1 execute pulse-lb --remote --file schema.sql   # afterwards: rebuild the counts
```

The ban is per player id: someone who clears their browser data gets a new one.
