# Pulse leaderboard server

A Cloudflare Worker with a D1 (SQLite) database. Free tier is plenty. The game works without it:
with `LB_ = ''` in `index.html` all leaderboard UI is hidden.

## What it stores

Per player and board (`d<N>` = Daily #N, `w<N>` = Endless week N, `e` = Endless all time): a random
player id (made by the game on the first post, not tied to anything), the chosen name, the country
Cloudflare reads from the request (`request.cf.country`), score, Endless shape count, Daily grade
grid, time. No IP, no cookies, no account. Nothing is sent until a player enters a name.

## Cheating

The game posts the tap times of a run, not just the score. The server replays them against the
game's own rules (`rules.js`, generated from `index.html` by `node tools/gen_rules.mjs`) and stores
the score it computes; a mismatch is refused. That stops edited scores. It does not stop someone who
writes a bot that taps at the exact times: no web leaderboard can. Delete such rows by hand (below).

After changing `GR`, `spec()`, `sr()`, `rad()` or `mulberry()` in `index.html`: run
`node tools/gen_rules.mjs` and redeploy, or new posts are refused as "score mismatch".

## Deploy (once)

```sh
cd server
npm install
npx wrangler login
npx wrangler d1 create pulse-lb          # copy the database_id into wrangler.toml
npx wrangler d1 execute pulse-lb --remote --file schema.sql
npx wrangler deploy                      # prints https://pulse-lb.<you>.workers.dev
```

Then set `const LB_='https://pulse-lb.<you>.workers.dev'` in `index.html` and push.

## Run locally

```sh
npx wrangler d1 execute pulse-lb --local --file schema.sql
npx wrangler dev                         # http://localhost:8787, set LB_ to that in a local copy
```

## Free plan

Built to stay inside Cloudflare's free limits (D1: 5 million rows read, 100,000 written a day): no
query reads a whole board. Totals and "top N %" come from the `hist` table (score buckets per board
and country, kept in step by the worker), exact ranks are counted only up to place 1000, and top
lists are cached for 20 s in each worker instance. If `hist` ever drifts (rows deleted by hand),
running `schema.sql` again rebuilds it from `scores`.

## Switching it off

- In the game: `const LB_=''` in `index.html` hides everything and sends nothing.
- On the server: `LB_OFF = "1"` in `wrangler.toml`, then `npx wrangler deploy`. `/top` and `/post`
  answer 503 "off"; a player who opens the leaderboard reads "switched off" and the links hide until
  the next load. Scores waiting in players' browsers stay there and post once it is back on.
- Server down or not reachable within 6 s: the same, "can't reach".
- The game sends nothing at load; the first request comes when a player opens the leaderboard.

## Moderation

```sh
npx wrangler d1 execute pulse-lb --remote --command "SELECT board,pid,name,score FROM scores ORDER BY at DESC LIMIT 50"
npx wrangler d1 execute pulse-lb --remote --command "DELETE FROM scores WHERE name='...'"
npx wrangler d1 execute pulse-lb --remote --file schema.sql   # afterwards: rebuild the counts
```
