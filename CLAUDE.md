# CLAUDE.md — Pulse

One-tap timing game for phones: a shape (circle or 3–6 sides) shrinks (or grows) toward a thin target outline
(`disc()`), the player taps when they line up. Graded Perfect / Great / Okay / Miss. Working title
"Pulse". Player-facing text says "shapes", never "rings". The code still calls them `ring`
(`G.ring`, `G.rings`, `rings()`), in identifiers only; the prose below says "shape".

What the game is (rules, modes, shape kinds, virality, competitors): `docs/briefing.md`. Ideas,
playtest feedback, open questions and what was built or rejected, triaged: `docs/ideas.md`. The
original claude.ai briefing (https://claude.ai/artifact/HSjqtfie3pprwzJbXtAAEu) is no longer kept up
to date. The game was prototyped in a claude.ai project ("RingGame"); the original artifact
is https://claude.ai/artifact/Y8tkLmDDMPXYzj2RSWVfwc. This repo is now the source of truth for
the code.

## Hard constraints

- Goal: spread by sharing, not by ads. No monetisation, no tracking, for now. Only exception, at the
  owner's request: a plain "Buy me a coffee" link at the bottom of the menu (`.bmc`, no script or
  image from them). Opt-in anonymous stats (owner, 12-17) are no tracking: a switch, off by default,
  daily totals per kind of shape, no id (see Leaderboard, `/stat`).
- Cheap: one `index.html` (canvas + vanilla JS), no accounts, no build. No feature that needs a
  server without the owner's explicit OK. Only server so far (OK'd 2026-12-11): the optional online
  leaderboard in `server/` (Cloudflare Worker + D1).
- Web game by link first; App Store / Google Play (via Capacitor) only once it works.
- Game UI in English with minimal text. Talk to the owner in German, direct and short.
- Test every idea for virality: understood in one second? Do people want to share it?
- Prototype, not launched yet (owner, 2026-12-13): no backward compatibility needed. A rules change
  may change past Dailies, old seeds, tokens, challenges and pending posts; no new rules bit or Daily
  gate for it (the existing ones `RV`, `RTK`, `RSR` and the `d >=` gates stay until someone clears
  them out). Still regenerate `server/rules.js` and redeploy the worker with the game, or posts with the
  changed shapes are refused. This ends with the soft launch: from then on gate every change again.

## Layout

- `index.html` — the whole game. Open it in a browser; no install.
- Live for testing at https://daniel-daga.github.io/pulse/ (GitHub Pages from `main`, repo is
  public). Every push to `main` goes live within a minute or two.
- `docs/briefing.md` — the game as it is (German). Ideas never go here.
- `docs/ideas.md` — the one backlog (German): open ideas and feedback by priority (P1–P3, to decide),
  built (archive) and rejected, with reasons. New feedback and ideas go there; move an entry to
  built or rejected when that happens.
- `docs/review.md` — code review (German): the technically separate areas (A–L) with where they sit
  and what to check, and the findings of each review done. Fixes still go through `docs/ideas.md`.
- `fonts/` — Unbounded and DM Sans, self-hosted (latin subset, variable weight, OFL). No request may go
  to a third party (HN/Reddit audience checks); keep it that way. Only exception (owner's call,
  2026-12-11): Cloudflare Turnstile, loaded only for a post of a player who entered a name.
- Link preview and icons: `og.png` (1200x630), `apple-touch-icon.png`, `icon-192.png`, `icon-512.png`,
  `icon-mask.png` (maskable, motif in the inner 80 %), written by `node tools/gen_images.mjs`; `icon.svg` and `manifest.webmanifest` by hand. The `og:`/`twitter:`
  tags in `index.html` use absolute URLs on `URL_`'s host: change them with the domain, and with it
  `TS_HOSTS` in `server/wrangler.toml` and the Turnstile widget's hostname (else every post is refused).
- `sw.js` — service worker (installable PWA, offline; owner 12-19), registered at the end of
  `index.html` (https or localhost only). Same-origin GETs only; other origins (`LB_`, Turnstile) pass
  untouched. Pages network-first (`cache:'no-cache'`, 3 s, then cache; one entry per path, query
  ignored, so `?c=` works offline), everything else cache-first with a background refresh. A new file
  the game loads goes into `PRE`; bump `C` only when its caching changes. No install button (owner).
- `README.md` — public face of the repo; keep its claims (no tracking, one file) true.
- `privacy.html` — privacy policy (GDPR Art. 13) and imprint, linked from the menu (`.legal`) and the
  leaderboard name form. Describes every data flow; change it with the code (new storage key, new
  request, new field in a post) and update its date. `docs/processing.md` is the matching record of
  processing (Art. 30).
- `music/*.mid` — every in-game song as MIDI, written by `node tools/gen_midi.mjs`. The game does
  not load them: `index.html` composes the notes at runtime and plays them with Web Audio. The
  exporter evaluates the code between `// <music>` and `// </music>` in `index.html`, so the song
  table there is the single source; re-run the exporter after changing it.

## Key mechanics in code

- Daily seed: date as `YYYYMMDD` into mulberry32; Daily #1 = 2026-12-09 (`DAY` in `index.html`).
  Changing `spec()`, `rad()` or the RNG call order changes every past and future Daily; gate a change
  by the Daily number, the 5th argument `d` of `spec()` (the game passes `DAY`, `server/replay.js`
  `dayOf(seed)`), as the Wobble does (`d >= 5`).
- Daily passages (from `DP` = Daily #8): `spec()` hands the Daily to `pas()`. `plan()` composes the
  day on the Daily's RNG before shape 0 (`rnd.pl`, so a replay from 0 finds it): one operator (`salvo`
  Verdichten, `sp` Scatter, `ghost` Blind, `no` Decoy/Feint) and what it works with (`DAYS`: one
  movement or a pair; `out`, `tick`, `lock`, `bnc`, `br`), acts warm-up / movements alone (never Lock)
  / operator on a plain shape / twist / breather / finale (a pair mixed in one row; one movement or
  Blind: harder rows, `hard` 1-2, Blind singles at 1.15x / 1.3x), lengths from the RNG. Each passage is one square (max 1000 stays). Rows
  are Salvos whose members carry their own movement (`R.ms`, field `mv`; `gh` Blind, `sp` Scatter, `bt`
  Breath target, growing once): `sr()` reads `mr()` (`mb()` plus what the Breath target has left to grow) shifted onto `R.rt`, so grading,
  `timing()`, `rec()` and `server/replay.js` stay as for any Salvo; `at` is set from when members
  arrive, not start. One Decoy per row (`no`). Drawing: `mpose()` (member pose),
  `ttg()` (Scatter member targets), `G.hq` (pose at the hit); `mlab()` labels ("Salvo · Tick").
  Owner's rules (Daily-Lab 12-18, `DAYS` in `plan()`; `tools/lab.mjs` plays them): Salvo only Reverse,
  Decoy/Feint only Tick, Blind only single Bounce and Lock (no Blind rows), Scatter Reverse+Lock,
  Reverse+Breath, Tick+Lock or Bounce alone; Bounce and Breath never in a row on one target (Scatter:
  own targets, `bt` per member).
- Tick (`type:'tick'`, replaced the Wobble 2026-12-12; playtest: Wobble too hard, a Brake tried in
  between was dull): drawn in `N` = 4 jumps, one every `P` s (.32-.5 s from the speed; `pose()`, each
  jump eases in over 90 ms and lands on the tick), the 4th lands on the target; a click on every jump
  (the 4th higher) and a flash as it lands. `rad()` is that of a plain shape arriving at `N*P`, so
  grading, auto-miss, `timing()` and the server replay are unchanged. `spec()` turns a `'wob'` into it
  only with the rules bit `RTK` = 2048 in `m` (every Endless run since 2026-12-13, `runM()`, like
  `RV`) and in the Daily from #5; without it the old Wobble (`rad()` adds a sine, 0.3x-1.7x; `w`:
  1.25 periods, Endless without `RTK`; no `w` = fixed 5, older Dailies). Warm-up and
  Practice use the Tick. Achievement `wob3` ("On the beat") counts both.
- Endless levels (in `spec()`): 10 shapes each. Speed climbs through a level (+0.035 per shape) and
  drops back at the next, each level starting 0.18 faster than the last up to 0.6 (level 3 on).
  Between levels a longer gap (1.5 s, `G.lv`): "Level N" over the target, a flash and two waves of
  light; the dust speeds up through a level (`FL.lv`, look only). From level 5 shapes carry no type
  label (`next()`): the type shows only in how they move.
- Salvo (`type:'salvo'`, Endless only, from level 2): chance rises through a level (5 % on its first
  4 shapes, then 10 % up to 42 %), its 10th shape is always one. Size by level 3/4/5/5/6 (level 6
  on: 6) for the 10th, others one less half the time (at least 3); gaps shrink with the size. With the
  rules bit `RSR` = 4096 in `m` (every Endless run since 2026-12-13, like `RV`) those sizes are only
  the cap: the first Salvo of a run has 2 shapes, each later one at most 1 more than the biggest so
  far (`rnd.sl`, on the run's RNG); a Salvo of 2 earns no Salvo achievements.
  Scatter (`R.sp`, from level 3, 40 % of Salvos, always the 10th of level 3; label "Scatter"):
  small shapes (`r0` .24) each at its own spot (`R.pos` from `spots()`, look only, targets never
  overlap), coming in one by one; the next target bright, later ones dim; hit feedback, ripples and
  shatter at the spot (`G.hi`, `G.hp`). Shrinking shapes in a row, offsets
  in `at` (s), radius via `sr()`, `k` = next shape to tap, `sub` = its grades. Counts as one shape in
  `res`/score: Miss if more than half its taps missed, else the rounded mean. Never in the Daily
  pool without a `DAY >= N` gate. Shapes of a row still far out are drawn squeezed toward the screen
  edge (`farR()`, look only, identity up to the knee near `r0`), so a whole row shows at speed and in
  landscape.
- Shapes (`shape()`, `R.sh`): circle or 3–6 sides, tint from `TINT`, optional spin that lines up
  exactly at the target (`ang()`; never on Reverse, Blind or with the Blind mutator, playtest 12-17:
  the spin is still drawn, then zeroed in `shape(n,kind,R)`), optional tint shift (`tint()`). Look only: grading stays on the
  radius (circumradius). Daily shapes use their own RNG per shape index (`mulberry(SEED*64+n+7)`),
  never the RNG of `spec()`. Warm-up shapes are fixed in `TUT` (one triangle); first shapes (Daily 2, Endless 4) are plain circles.
  Between shapes the target morphs (300 ms, `G.morph`, `morphPath()`) from the old shape and size
  into the new one, during the gap before the shape starts.
  The menu logo does the same: one shape per 3.4 s cycle (`msh()`, `G.msh`/`G.mnx`, never the same
  twice in a row), morphing after the pulse has faded so the next shape comes in with the new shape.
- Strobe and Shapeshift (look only, set in `next()` on `Math.random`, never in `spec()`, so the replay
  never sees them): Strobe (`R.st`) is a Blind shape (Endless from level 3, half of them; Blind practice
  from shape 5) seen whole for the first fifth of its way in, then only in flashes at 2/5, 3/5, 4/5
  (`STB`, `strobe()` inside `blind()`), with a soft click on each, label "Strobe". Shapeshift (`R.mu`,
  the shape it starts as): a quarter of the plain Endless shapes from level 2 that don't spin morph into
  the target's shape between 30 % and 70 % of the way in (`fsh()`, drawn by `path()` via `morphPath()`).
- Kind icons instead of words (playtest 12-17: labels too hard to read in time): `next()` sets `G.icon`
  (`icons()`: the `ICO` keys of `ptKeys(R)`, e.g. Salvo and Tick for a Salvo of Ticks), drawn by `ico()` in the target for
  the label's 1.1 s, only on the way in (`far()`: gone once the shape has under 30 % of its way left; owner
  12-18: the middle was crowded) (Scatter: in the next target, `R.pos[R.k]`); the word then goes (`G.label` ''), except in the
  warm-up (both). Words stay where they explain: the first Decoy ("Don't tap"), the first Bounce (with its icon, playtest 12-18), Strobe,
  plain shapes have none. First meeting, warm-up, Practice sheet and Stats teach icon and name together.
  Icons (`ICO`, part of the icon library; owner's design from an image model, 12-18, redrawn as vectors): one per `PT` key plus
  the mutators `m0`-`m3`, 24x24 strokes `[d, width, dash, opacity]`; `svgI(k)` gives inline SVG in the
  text colour (`.si`) for the DOM, `ico(k,...)` draws one on the canvas (light core, neon glow, cached
  in `TXC` like `text()`), `icoTo()` onto any context (the share card). No image files. Stats rows for plain and Wobble keep their characters (`KN`).
  Endless level 5 on: neither.
- Icon library (owner 12-18): every icon of the game sits in one of two tables in `index.html`, all
  24x24 strokes, no image files, nothing loaded. `ICO`: own designs for what is the game's own, the kinds
  of shape (`PT` keys, the interactions) and the mutators (`m0`-`m3`); drawn on the canvas and in the DOM
  (see Kind icons). `UI`: plain interface icons of the DOM (corner buttons, menu tiles, locks, jukebox
  note, challenge swords), 2 px round strokes in `currentColor` (`.ui`), `ui(k, cls)` in JS, `<svg
  data-ui="k">` in static markup (filled at load). Most of `UI` comes from Lucide (lucide.dev, ISC; the
  notice sits above the tables): copy the paths from `lucide-static` on npm (`package/icons/<name>.svg`),
  only the ones in use, never a CDN or a package in the game; own ones there are marked (the bare `?`, the
  mute slash). A new kind of shape or mutator gets its own icon in `ICO`, in its style; a plain UI icon
  comes from Lucide. Emoji stay where they are.
- Grade windows (`GR`): radius error < 0.008 / 0.02 / 0.04 of the short screen side. Perfect is `PW`
  = 0.011 (playtest 12-17: too hard) with the rules bit `RBL` (Endless), in the Daily from #`DPF` (11)
  and in unscored runs: `grd(e,kind,m,d)`, shared with the server (`rules.js`); grade nothing else
  with `GR` directly.
- Rules bit `RBL` = 8192 (every Endless run since 2026-12-17, `runM()`, like `RV`): `PW`; the first
  Ticks of a run start slow (at least .56 s per jump, .05 less per Tick before, `rnd.tc`); Bounces come
  back at 60 % (`vb`: `rad()` turns at `rt+d` and falls at `vb` from there, so the window to tap is
  longer) and the first one of a run keeps the label "Tap on the way back" all the way (`ex`, `rnd.bc`).
  It takes no draw of the RNG. Practice Bounces have `vb` too; Daily Bounces don't.
- Endless score (`step()`, `mult()`, state `G.P` = `{s,c,q,sh}`, shared with the server via
  `rules.js`): points per grade (`GR`) times a multiplier, ×1 plus 1 for every 5 shapes in a row graded
  Great or better, up to ×4 (Okay or Miss start it over). Shield: 10 Perfect shapes fill one (one at a
  time); a Miss with a shield breaks it instead of the run. HUD (`hud()`): the score alone at the top
  centre (neon, bumps on every gain, shrinks only with its digit count), the multiplier as a badge right
  of it (`#hm`, from ×2, coloured per step: `MC`, classes `m2`-`m4`; on a step-up `×N` pops at the target
  and flies to the badge, `G.mup`, `mupFly()`; `hud()` holds the old value until it lands, then the badge pops), five pips under it for the shapes in a row toward the next step (`#hx`), then
  one sub line (`#hr`: Endless shapes · Best / New best, Daily #N · k / 10, Warm-up · k / 5). The
  shield sits alone at the bottom centre (`#hsw`: `#hs` fills from below, `#hq` = "Shield k/10" /
  "Shield on"), above the now-playing label and hidden while the hint shows. While a shield is held a
  blue bubble of light rests around the target (`shield()`: faint wash brightening to the rim, three lit
  arcs drifting round it; never a whole crisp line, not dashed, never changing size, so it can't be read
  as a shape or Decoy); it closes in when one fills and breaks into arcs on a save
  (`G.shf`). Notes below the target (`G.note`). The run ends at
  the first Miss without a shield. The Daily stays a plain sum (max 1000).
- Decoy (`type:'no'`, Endless from level 2, also one inside a non-Scatter Salvo of 4+ from level 3,
  `R.no` = its index): dashed, red (`decoy()`); a tap is a Miss, slipping past a Perfect ("Dodged",
  tap `null`, no burst, not in `ST` or `timing()`). It is passed the moment it crosses the target
  (playtest: a tap meant for the next shape must never hit it). In every Salvo the shape to tap next is bright, the later ones dim. A toast during a
  run sits lower (`.toast.lo`), below the score, pips and sub line.
  Playtests: some did not get it, and once understood, not tapping was easy. So the first solo Decoy
  of a run comes alone (`f1`, remembered as `rnd.dc` on the run's RNG, so the server replay agrees):
  its label "Don't tap" stays the whole flight and its icon sits in the target in red (`ico()` with a colour). Every later solo Decoy is
  a Feint (`fe`): a Salvo of two, the Decoy first (`no:0`), a real shape .3-.45 s behind it; it counts
  as the real shape's grade, a Miss if the Decoy was tapped (game and `server/replay.js`), and earns
  no Salvo achievements. Any tapped Decoy shows the note "Red = let it pass".
- Lock (`type:'lock'`, Endless from level 2): the shape sits at the target size (`lr`, larger than
  other targets) and turns into place by less than one symmetry step, so outlines match once. `rad()`
  returns `rt` plus the arc its corners still travel, so grading, auto-miss and replay are unchanged;
  `pose()` turns that into size and angle for drawing. Sides `sd` come from `spec()`.
- Bounce, Breath (Endless from level 2, 6 % each, only with the rules bit `RV` = 1024 in
  `m`): `rad()` stays one falling curve per shape, so grading, auto-miss, `timing()` and the server
  replay are unchanged; `pose(R,r,t)` turns it into what is drawn. Bounce (`bnc`): overshoots the
  target by `d`, bounces and comes back out; only the way back counts (`r0` is 2d further out, so the
  first crossing is a Miss). On the way in it is drawn dim, thin and dashed (still, in its tint, 24
  short dashes: not the Decoy's marching red), so it reads as not to tap without its label; at the turn it goes solid, a click and a short flash light it up (`bnc()`,
  look only, also for Daily Scatter members). Breath (`br`): the target grows once (`tgt(R,t)`), from `rt*(1-A)` (`A` = .5) to `rt`
  over the shape's way in (`g` s), and meets the shape there (owner, 12-13: the old breathing target was too hard); `rad()` = `rt` plus the gap between shape
  and target, falling throughout. No rules bit (prototype, see Hard constraints). Converge (one shape from
  outside, one from the middle) is gone everywhere (owner, Lab 12-18: one tap anyway). `RV` is no mutator: `runM()` = picked mutators | `RV` for every new Endless run, it
  is signed into the token and stored with the run (`scores.mut`, `chal.mut`) like one, never shown
  (`mutTag()` masks it, display checks use `G.m&MALL`). `RTK` (Tick) and `RSR` (Salvo ramp) work the same way. Without it `spec()` is as before, so older
  seeds, tokens, pending posts and challenges keep their shapes. `mutOk()` in `server/replay.js`
  accepts it (and `RTK`, `RSR`, `RBL`); they come into `rules.js` via `gen_rules.mjs`.
- Storage: `localStorage` keys `pulse_hi` (Endless best points), `pulse_best` (Endless best shapes), `pulse_d<N>` (`{s,r,t,p}`; written after every shape, so
  fewer than 10 entries in `r` = a Daily left halfway, which the menu offers to continue — the RNG
  is restored by replaying `spec()` for the shapes already played; `p` = `{sub,ts}` of a Salvo left
  halfway, written after each of its taps and restored by `next()` (`G.part`), so leaving can't replay
  graded shapes), `pulse_tut` (tutorial done), `pulse_ob` (`{r,h,s}`: onboarding, see there; `s` the stats question),
  `pulse_ach` (achievement id -> unlock time), `pulse_achv` (`{a,l,m}`: when each tab of the Achievements screen was
  last opened; newer unlocks get a dot there, on the tab and on the menu link; old saves: one number), `pulse_stat` (`{p,c,sh,v,k,r,eh,dg}`: Perfects in total, longest Perfect run, shapes with a Perfect, `dg` Decoys let pass in a row, `k` per kind of shape (`kOf()`: PT keys plus `in` plain and `wob`) `[taps, Perfect, Great, Okay, Miss, timed taps, sum ms off signed, sum ms off]` written by `rec()` in `judge()` for real runs, `r` Endless runs, `eh` last 30 Endless runs `[points, shapes]`; `v` = `k` was rebuilt once from the Dailies' tap times in `retro()`),
  `pulse_look` (`{t,b,m}`: chosen theme, Perfect burst, jukebox song; no `m` = shuffle), `pulse_mut`
  (mutator bits picked for Endless; only unlocked ones count, `mutOn()`), `pulse_seen` (`{b,v}`: bits of
  `PT` met in a Daily/Endless run, bits already shown in the Practice sheet), `pulse_prd` (Practice difficulty, index into `PD`), `pulse_data` (1 = share anonymous stats, the switch in the Stats tab).
- Save file (owner 12-19; the installed app on iPhone has its own storage, apart from Safari): Stats
  tab, section "Your progress": "Save to a file" (`saveOut()`: every `pulse_*` key as stored, in one
  JSON file `{pulse:1, t, d}`, `pulse-save-YYYY-MM-DD.json`; share sheet on touch devices where it takes
  the file, else a download) and "Load from a file" (`saveIn()`, `#svF`: checks the file, confirms,
  replaces every `pulse_*` key, restores the old ones if writing fails, reloads; hidden from pause). On
  the first visit "Load a save" (`#bSvM`, `.ldsv`) sits where the coffee link comes later. The file
  holds the player id too, so the leaderboard identity moves with it. A new storage key needs nothing
  here (all `pulse_*` go along). Nothing is sent.
- Mutators (Endless only, `G.m`, bits): risks picked before a run for more points. 1 Blind (every
  shape but Decoys and Locks fades out on the way in, `blind()`, look only), 2 Fast (×1.2 speed in
  `spec()`, Locks turn faster), 4 Decoys (from shape 5, twice as often, also inside Salvos from level
  2: `spec()`), 8 No shield (no shield fills: `step()`; the HUD shield hides). Bonus per bit in `MB`
  (%, summed by `mbon()`, multiplies every point in `step()`; GR and MB are multiples of 10, so points
  stay whole). With `m` = 0 `spec()` and `step()` are exactly as before (keep it so: past runs and
  the Daily). Never in the Daily. UI table `MUT` (`[emoji, name, what, need]`, index = bit): each is
  unlocked by an achievement that asks for skill any run can offer, never luck with its shapes
  (playtest 12-17): Night vision (a Blind practice round on Normal or Hard without a Miss, the one practice
  unlock besides `drill`), Full power (×4 held for 5 shapes: 20 in a row Great or better), Steady hand
  (10 Decoys let pass in a row across runs, `ST.dg`, a tapped one resets it), Shield up (a shield
  filled within the first 20 shapes of an Endless run); `Daredevil` for 25
  shapes with all on. Screen `mutScreen()` (mode `mut`, switch rows, "Play endless"), reached from a
  third menu tile (`#bMutM`, shown once one is unlocked: the picked bonus, else just the icon, new-dot via
  `pulse_achv.x`). Shown as icons by `mutH()` on the Endless button, HUD sub line, pause, Mutators
  screen, leaderboard and end label, drawn as icons on the share card (`icoTo()`), each in its own colour (`MCOL`, `mutI()`: Blind violet, Fast yellow, Decoys red, No shield blue); as emoji by
  `mutTag()` (`🙈⏩ +80 %`) only in the share text. Leaderboard: same boards; the post carries `m`, the server replays
  with it, and `/start {m}` signs it into the token (`'r|seed|t|m'`; `m` = 0 signs as before), so a
  run can't be posted with mutators it didn't have (Blind and No shield would be free points). Each
  row keeps the mutators of its best run (`mut` column, `/top` answers `m`), shown as icons under the
  name (`.mu`). One ladder on purpose (as osu! and Beat Saber: modifiers scale the score, icons show
  them): a small player base split in two leaves both boards empty; balance via `MB` instead.
- Achievements + unlocks: `ACH` (45, earned only by playing, sharing or placing on the leaderboard; no real money, ever; ids in
  `SECRET` show as ??? until unlocked; per-run counts in `G.run`, Perfect per shape in `ST.sh`).
  Leaderboard ones (`LBA`, dropped from `ACH` when `LB_` is empty) come from `lbAch()`, fed by
  every rank the server reports (post answers, own row in `lbTab()`); minimum player counts keep
  them from being free while boards are small.
  Daily scores are sums of 100/60/30/0, so they are always multiples of 10 (`REP` lists the
  repdigits that can happen). Some unlock a theme (`THEMES`, its own `[bg, deep]` palettes, used by
  `setPal()` and the share card), a Perfect burst (`BURSTS`, particle style in `pdraw()`) or a bonus
  song (`BONUS`, keys in `SONG`: only in the playlist and jukebox once unlocked); `need` = the
  achievement id.
  Looks are cosmetic only and must never touch `spec()`, `rad()` or any RNG. `ach(id)` unlocks and
  queues a toast (`#toast`); `milestones()` checks the counted ones (streak, Endless shapes, Perfect
  runs/totals); `retro()` at load silently credits play from before achievements existed. Screen:
  "Achievements" tile in the menu (`achScreen()`, mode `ach`), four tabs (`tab()`): Achievements
  (the list, opens first), Looks (theme and burst pickers), Music (jukebox: shuffle or one song on
  repeat in runs, `jbox()`; a tap previews it), Stats (`stats()`, local only: Daily and Endless tiles
  with a small bar chart each, Perfects and grade split, then accuracy (mean points) and timing per
  kind of shape from `ST.k`; the weakest open kind with 8+ taps under 95 % gets a "Practice X" button,
  hidden when opened from pause). New things are marked with the dot, never a badge.
- Now playing (`#np`, `npUp()`, polled by the music scheduler): song name at the bottom edge. In a
  run only a faint label (`pointer-events:none`, the whole screen is the tap target; hidden while the
  hint shows and in the warm-up); on menu and pause a button in the top bar, between the corner
  buttons, that opens the Music tab (`achScreen('m')`). From pause the run stays paused behind it (`JBP`, blurred like the
  pause screen), Back/Esc return to pause, and a picked song becomes `PL.cur` so Resume plays it.
  Hidden when muted, on the end screen and on the Achievements screen.
- Game time runs on a virtual clock `vt()` that stops while paused and stays frozen `HOLD` ms after
  Resume. All game timers (`t0`, `hitT`, `labelT`, `G.pend`) use it; never schedule game steps with
  `setTimeout` (it keeps running during pause). `G.pend` runs at the top of `frame()`, before the
  shape is drawn or auto-missed.
- Pause: button top-left, Esc/P, and automatically when the page is hidden. Daily has no Restart
  (that would allow rerolling the shared score), only Resume and Menu (progress kept). A run that is
  over and only waits for its end screen (`G.pend.fn` = `finish`/`endTutorial`) goes there instead of
  pausing. Restart in Endless keeps the best like Menu (`saveBest()`). Held keys don't repeat taps
  (`e.repeat`). `store.get()` reads a value of the wrong outer type (null, array for object, a Daily
  without `r`) as the default, so a hand-edited save file never stops the game at load.
- Tutorial (`TUT`): five slow shapes (normal, triangle, Reverse, Tick, Blind); a miss repeats the step. Runs
  from the first-visit "Play" (`#bGo`) and ends in the menu, or from "How to play" in Practice; skippable
  in the pause menu. Only a challenge (Play on a `?c=` link) goes on into its run after it (`G.after`).
  Shown to players as "Warm-up" with a banner (`#ban`) saying it is not scored and what follows.
- Onboarding (`menu()`, `OB` = `pulse_ob`): first visit (no `pulse_tut`) shows only the logo and "Play"
  (plus Privacy); after the warm-up Daily, Endless, the `?` and the coffee link, and once a label under
  the `?` ("Warm-up & practice", `#coach`, gone at the next tap, `OB.h`); Leaderboard and Achievements
  tiles (`.duo`) after the first finished Daily or Endless round (`finish()`, `OB.r`); the warm-up's achievement unlocks without a toast (its dot waits on the tile); Mutators as
  before, once one is unlocked. Saves from before it with play in them start with both set.
- First meeting (`G.intro`, playtest 12-17): when a Daily or Endless run deals a kind of shape whose
  `PT` key is not yet in `pulse_seen.b`, its start waits (`t0` far off) while a faint ghost of the shape
  moves over the target as it will, in a loop (`ghost()`, at `GK` = 0.8 of its speed, `I.d` ms, then a
  rest, `I.L`; a Perfect-coloured flash at each shape's ideal time from `intro()`, a Decoy shrinks on
  and fades), in a popup over the dimmed field (`#intro`, `inUi()`: head "New shape" with the kind's
  icon and name, a window `#inW`, foot with the description from `PT` and "Got it"). The demo is drawn on
  the canvas under the window (`inDemo()`: targets and ghost scaled down by setting `S` for the moment,
  clipped to the window, shapes coming in from its edge; Scatter's spots fit inside); the field's target
  is not drawn meanwhile, the HUD hides but for the pause button. Playtest 12-18: the ghost looked like
  play (taps seemed lost), starting on its own came too soon, and it should look like a popup, so the
  shape starts only 700 ms after "Got it" (`inGo()`, also Enter); a tap or Space meanwhile only nudges
  the button (`inNudge()`). The popup hides while paused. Only look and time before the start: `spec()`, the
  RNG and tap times (measured from the start) are unchanged. `see()` marks the kind seen after the shape.
- Practice (kind `prac`, `G.pt`): one kind of shape (`PT`: Reverse, Tick, Blind, Salvo, Scatter, Decoy,
  Lock, Bounce, Breath) for 10 shapes, not scored. Sheet `prScreen()` (mode `pr`, `#prac`)
  behind the `?` in the menu: Warm-up first, then one row per kind. A kind opens when the player first
  finishes one in a Daily/Endless/challenge run (`see(ptKeys(R))` in `judge()`, toast "New in
  Practice"); the warm-up's three open with it, `retro()` credits Salvo/Lock/Decoy from achievements.
  Locked rows show ??? and where to meet it; new ones get the dot there and on the `?`. Shapes come
  from `pspec(k,n,d)`, built like `spec()` but on `Math.random` and apart from it (never touch `spec()`
  for Practice): difficulty `d` climbs per shape, drops 2 per Miss, never below where it started; difficulty
  chips Easy / Normal / Hard on the sheet (`#prD`, `PD` = [name, start `d`, gain per shape]: −2/.5, 0/1,
  4/1; stored as `pulse_prd`, shown after the kind as "Tick · Easy" unless Normal, `prT()`); Salvos grow 2 to 6, Decoys mixed
  with real shapes and Feints. No points, stats, achievements or unlocks from a practice run (`real()`),
  except `drill` (a round with only Greats and Perfects) and `blind3` (a Blind round on Normal or Hard without a Miss, unlocks the Blind mutator); `guide` = everything in Practice unlocked. Player text never names the category (no "kinds", "tricks", "twists"): rows, toast and button only name the shape itself. End screen: hits
  of 10, tally, timing chip (`timing('prac', G.prs, G.taps)`), Again / Pick another / Menu. Music: the
  Endless playlist (`musK()`).
- Menu: logo, Daily, Endless, then two quiet tiles (`.duo`: Leaderboard with today's rank, Achievements
  with count and the new-dot); Practice (with the warm-up) is the `?` top left (`#bHow`), mute top right, now playing
  between them, coffee link at the bottom. Without `LB_` only the Achievements tile shows (full width).
- Design system (UI audit 12-18): tokens in `:root`, use them instead of new values. `--col` (400px):
  one column width for every screen (`.btns`, sheets, `.res`, `#eAsk`, banner, preview card, bot check),
  so nothing in a column is narrower or wider than the rest. Radii `--r1` 10 (small controls), `--r2` 14
  (rows, tiles, corner buttons, inner tabs), `--r3` 20 (buttons, panels, cards); a nested outer radius
  is the inner one plus the padding (`.tabs`). Outlines `--o1` quiet, `--o2` glowing panel (also `.b2`),
  `--o3` selected (tab, chip, pick, switch row, own leaderboard row), `--sel` the fill of a selected tab
  or chip, `--row` a row or tile at rest, `--float` the floating cards. Fonts `--fd` (Unbounded), `--fb`
  (DM Sans). Sheets (`#lb`, `#ach`, `#mut`, `#prac`) share `.sheet`: title, tabs or chips (filling the
  row), one `.sub` line, content, Back as `.b2` over the column (a `.b3` link only under a primary
  button, as in pause and Mutators). Corner buttons are `.cb` (`.cb.r` top right).
- Backgrounds: the menu shows the field sharp; every other screen (pause, end, achievements,
  leaderboard) sits on the same frosted glass (one CSS rule: 52 % `--bg` + 22 px blur). The scrolling
  sheets (`#ach`, `#lb`) have a sticky strip (`::before`) under the corner buttons so lists fade out
  there instead of running under them.
- Screen changes all go through `go(fn, origin)`: a View Transition whose new view grows as a circle
  from the tap point (pause: the pause button; end screen and tutorial end: the disc). Never call
  `show()` for a visible screen change outside `go()`. Without View Transitions it just switches.
- Back button (browser, Android, iOS swipe): every screen but the menu sits on one extra history entry
  (`guard()`, pushed by `show()`; state `{pulse:1}`, same URL), so Back fires `popstate` and steps back in
  the game like the screen's own Back/Esc: run → pause → menu, sheets and end screen → menu, Leaderboard
  from the end screen → end screen, jukebox over pause → pause. Back in the menu leaves the page (on a
  leftover guard the handler calls `history.back()` itself).
- Neon look, everywhere (`field()`, `tube()`): on every screen the canvas paints a dark field: a
  near-black tint of `pal[0]`, centre glow (behind the logo in the menu), vignette, and crisp neon dust
  (`DUST`, 70 motes, `Math.random`) drifting slowly in toward the target (in the menu: the logo) with
  a little sway and depth parallax, fading out near it and respawning at the edge, brighter on the
  song's beat (`beatK()`, from `bpm` on the composed song) and heating up with the Perfect combo
  (`FL.heat`). Each hit (not Miss) sends a soft band of light out from the target (`FL.wv`, at most 4,
  strongest on Perfect, drawn as soft strokes, not a gradient fill) that lights up the dust it passes. Nothing in the field may have the shape's
  outline: playtesters found the old tunnel of shape echoes confusing.
  Perfect flashes, Miss dims. The Miss that ends an Endless run breaks the shape into pieces that
  tumble outward and fade (`shatter()`, `shards`, `SHD` ms; `G.shat` hides the whole missed shape
  then, also behind the end screen). Shapes and target are neon tubes (additive halo passes plus
  a crisp core on the outline; no `shadowBlur`). Canvas text (`text()`) draws its glow once per word,
  size and colour into a cached canvas (`TXC`): `shadowBlur` per frame and full-screen gradients per
  wave made Firefox hitch late in Endless runs. Colours come from `fieldOf()`/`glowOf()` (same hue,
  saturation pushed up, greys stay grey), so every theme works without its own neon colours.
  `setPal()` puts them into CSS as `--bg` (field) and `--neon`; all DOM screens build on those
  (`--line`, `--soft`, `--panel`, `--tglow`): glowing outlines and panels instead of filled slabs,
  neon lettering for titles and scores, grade tiles glowing in their colour. Reduced motion: still
  dust, no waves, no beat, no flash, no shatter. Look only, like themes.
- Music: `SONG` table (13 songs plus 2 bonus remixes, 32 bars each: intro, A, B, A' with harmony,
  break; optional 11th field `{drive, mot}`: harmony throughout, crash on the loop start and a snare
  build-up instead of the quiet break, fixed motif A — the remixes reuse the menu song's seed and the
  game over jingle's phrase) plus the game
  over `jingle()`. Sound is deliberately soft (modern chiptune, not harsh NES): low-passed pulse
  waves, gentle envelopes, chorus on the lead, round drums, all through `bus()` (reverb + compressor).
  `music(k)`: `menu` loops; `daily`/`endless` play their own theme first, then a
  shuffled playlist of all other songs (`POOL`, `nextSong()`, no repeat until all have played);
  a new run moves on to the next song, Resume replays the one cut off; `over` is one-shot; `null` =
  silence (pause). Own mulberry seed per song, never the Daily RNG. Scheduler runs on
  `ac.currentTime`, not `vt()`. Mute: note icon top right (`#bMus`) on menu, pause and end screens,
  stored as `pulse_mute`. `audio()` runs at load (plays at once where autoplay is allowed) and on
  every gesture kind (pointerup, touchend, click, keydown), since on phones pointerdown does not unlock
  audio. On iPhone the silent switch mutes Web Audio.

## Sharing

End screen (`result()`): label, score, one sub line (Endless: shapes and "New best" or the best), then one
panel (`.res`) holding the grid, the grade tally (`.tally`: four columns, count in the grade's colour
over a small label, zero counts dimmed; Endless counts the whole run, the grid shows its last 10) and
the timing type as its last line (`#eType`), then the buttons, one line each, no sub text (Endless: "Challenge friends", `#bChF`,
once the run is posted as a best, `G.lbp`: `/chal {p, seed}` makes it a challenge, then its link is
shared like "Share challenge", `chShare()`; without a name "Post to the leaderboard" (Daily) / "Join the
leaderboard" (Endless: only the next best can post), `#bLbJ`, in its place and
in place of the Leaderboard link, `lbTag()`: opens the leaderboard with the name field focused), and, once
or twice ever, the stats question (`#eAsk`, `statAsk()`, see Anonymous stats), which then takes the join
button's place. No Daily countdown here (the menu's Daily card has it). Short phones (under 700 px high)
get a smaller score and tighter buttons. Keep it to these blocks; new info goes
into one of them, not into another line of text.
"Share result" (`#bCopy`): on touch devices the native share sheet with a 1080x1350 PNG card (`card()`, drawn like the end screen at 3x: neon field, glowing Unbounded score, glowing panel with grid and tally, timing chip) plus the text; elsewhere it copies the text. The text (`G.share`) is the emoji grid with "can you beat it?" plus the site link (`URL_`), always; the card has no link.
Timing type (`timing()`, `TYPES`): from the run's tap times (`G.taps`, Daily: `t` in `pulse_d<N>`) by
replaying `spec()` with the run's seed, like `server/replay.js`; error = tap time minus the ideal time,
scored taps only (no Miss). Mean error under 12 ms = Sniper, else Rusher (mostly early), Lingerer
(mostly late) or Wildcard; needs 5 scored taps. One line under the grid in the share text
("🎯 Sniper · 6 ms off"), on the end screen (`#eType`, a chip) and the card. Never stored.

## Leaderboard

`server/` (see its README): Worker + D1, boards `d<N>` (Daily, first post per player counts), `w<N>`
(Endless this week, `WEEK`: weeks start Monday 00:00 UTC, week 1 = 2026-12-07) and `e` (Endless all
time); Endless keeps the best per player. Each row has the country Cloudflare reads from the request
(`cc`, no IP stored): flag beside the name, and a World / own-country filter (`LBC`, `LBCC`). Opt-in: nothing is sent until the player enters a name in the
Leaderboard screen (`lbScreen()`, mode `lb`, tabs Daily/Endless, chips This week/All time and
World/country; links in menu and end screen); then `lbFlush()` posts finished Dailies and new
Endless bests (of the week or of all time) on its own. A post that fails (no Turnstile token,
offline, busy) waits and is tried again at load, on `online`, when the page is shown again and when
the leaderboard opens (`lbRetry()`, `lbWait()`); meanwhile the board says "Posting your score…". Loading never shifts the layout (`lbLoad()`, `#lbB`): no "Loading…" text but a small pulse (`.ld`, `LDR`: a circle shrinking onto its target, flash, ripple; still with reduced motion), shown after .15 s; an empty list holds 300 px, a list being swapped stays dimmed, the chips' row is kept (`#lbF.rsv`); a challenge link shows its head at once (`#lbC.wait`, the pulse in place of the score). Built for D1 Free (5 million rows read a
day): no query reads a whole board. A `hist` table (score buckets per board and country) gives
totals and "top N %", exact ranks are counted only up to 100 (beyond: `rank` null, `pct`;
`place()` in the game), top lists are cached 20 s per isolate, every route is rate-limited per IP
(counted by Cloudflare, not stored). `hist` is updated in the same D1 batch as the score, read from
the row itself, so concurrent posts can't break it. A post carries the run's tap
times (`G.taps`: seconds after each shape started, `null` = slipped past, an array for a Salvo; Daily
saves them as `t` in `pulse_d<N>`) and Endless runs a seeded RNG (`G.seed`) so the server can replay
the run; it stores its own score and refuses a mismatch. Anti-cheat (`server/README.md`): suspect
runs are never refused but hidden (shadow ban, `flag` <> 0: out of top lists, ranks and `hist`, while
their player still sees them at their place, so scripts get nothing to tune against): taps within
0.2 ms of the ideal time in more than max(5, a quarter) of a run, taps scattering under 2 ms
(`spread`, `spreadOf()` in `server/replay.js`, stored for review), an Endless post sooner than the
run can have taken, players in the `ban` table. Endless runs of a player with a name use a seed the server
picks: `/start` answers `{seed, tok}` (tok signed with the secret `LB_KEY`), fetched ahead by
`lbSeed()` (`LBS`, fresh 30 min, same week, same mutators) and taken by `lbTake()` before the first shape, which
waits for it up to 1.5 s of game time; without one the run plays its own seed and can't post. Never
let the game pick the seed of a postable run (that let players choose or replay seeds). No token
after 6 h; the run counts for the week the token was issued in. Runs from before the name don't
post. Writes are capped per IP (20 posts/min) and per UTC day (`LB_WRITES` rows written, `budget`
table, shared by posts, `/forget` and the retention cron; past it 503 `busy`, which the game keeps
and retries like `off`), so fake player ids can't use up D1's writes. Run `schema.sql` on the remote
database before every worker deploy (new indexes, e.g. `scores_pid` for `/forget`). Worker errors are
logged (`log()`: where and message only, never IP, player id or name; Workers Logs, 3 days, no
invocation logs). The player id never goes into a URL (it is the key to `/forget`): `/top` with an
id is a POST with it in the body; the worker ignores a `p` in the query string. Every post needs a fresh Cloudflare Turnstile token (`ts`, single use, checked by the worker
with the secret `TS_SECRET`, only from a page on `TS_HOSTS` in `server/wrangler.toml`; 403 `human` if
not, which the game keeps and retries), so a bot can't
post on its own: `tsToken()` in the game, site key `TS_`, script loaded on the first post only,
invisible unless Cloudflare wants a click (then `#ts` at the bottom, never during a run). It does
not stop a person who posts computed taps from their own browser, only unattended scripts. Optional secret `LB_BLOCK` (words names may not contain; the
game then asks for another name, `nb`). Names: letters with marks (NFC), digits, space `_.-`,
2–14, at most 2 marks in a row (`LBN` in the game, `NAME` in the worker). Server tests:
`cd server && npm test` (Node 22.5+, in-memory SQLite). Deploying from a cloud session: only in the cloud environment
"pulse" (owner's, personal), which holds a Cloudflare API token as a network secret for `api.cloudflare.com`
(account-scoped: Workers Scripts and D1 edit, account settings read; no zone, the owner's other domain stays
out of reach). The proxy injects it; wrangler only needs a placeholder: `cd server && npm ci &&
CLOUDFLARE_API_TOKEN=proxy-injected WRANGLER_SEND_METRICS=false npx wrangler d1 execute pulse-lb --remote
--file schema.sql && ... npx wrangler deploy`. Deploy only with the owner's OK, together with the push of
the game to `main`. In any other environment (e.g. Default) there is no token: say so, don't work around it. `server/rules.js` is generated from
`index.html` (`node tools/gen_rules.mjs`, `--check`): re-run and redeploy after changing `GR`, `MB`, `DP`, `mbon()`,
`spec()`, `plan()`, `solo()`, `pas()`, `mb()`, `mr()`, `sr()`, `rad()`, `step()`, `dcG()`, `salvoG()` or `mulberry()`. Grade a Salvo
as a whole and a Decoy only with `salvoG()`/`dcG()` (game `judge()` and `server/replay.js` share them), never by hand. Storage: `pulse_lb` (`{p,n,d,e,wk,rd,re,nb}`: player id,
name, Daily posted, best Endless posted, `[week, best that week]`, last ranks, name refused),
`pulse_lbr` (best Endless run not posted yet, with its token `tok` and week `w`), `pulse_ch` (ids of
challenges played here: a later try never posts), `pulse_lbc` (challenge first tries waiting to post,
`{c,tok,taps,s}`, at most 5).
Deleting: "Delete my scores" in the leaderboard (`lbForget()`) posts the pid to `/forget`, which
deletes all its rows; then `pulse_lb` and `pulse_lbr` are cleared. Retention: a daily cron in the
worker (`sweep()`) deletes Daily boards after 90 days and weekly boards after 13 weeks.
Challenges (instead of a ghost duel): every Endless row that has a seed (`scores.seed`, rows posted
since 2026-12-12) ends in a swords button (`.cx`, `SW2`) with the number of challengers once there are
some (`x: [tried, beat]` from `/top`). It calls `/chal {b, r: k}` (`chOpen()`), which makes on first use
a challenge: a copy of that run in the `chal` table under a random id, with its own board `c<id>`
starting with the run challenged (`o` marks it). The leaderboard then shows the challenge view
(`LBT 'c'`, `CH`, head `#lbC` via `chHead()`: who, score, tried/beat, Play, Share challenge; the list is
the challenge's board; Back returns to the tab it came from, `LBP`). Play (`chPlay()`, `G.ch`) is an
Endless run on the challenge's seed and mutators (`scores.mut`/`chal.mut`, `G.ch.m`; played even if not
unlocked) (`start()`), no Restart, HUD sub line "Name 1580" / "Name beaten";
its token comes from `/start {c}` (`chTok()`, `CHT`, signed `c|` so it can't post to `w`/`e`), taken
in `lbTake()`. Only the first try here with a name posts (`G.chp`, `chKeep()`, `pulse_lbc`, `k:'chal'`
in `lbFlush()`); the server counts the first post per player too, and the player challenged can't play
their own (`mine`). A challenge of a hidden run (`chal.flag`) is its player's alone: to anyone else the
worker answers 404 `gone` (`shown()`), so a link can't spread a hidden score. A challenge run never touches the Endless best or `pulse_lbr`, and its ranks never
feed `lbAch()`. End screen: "Challenge · vs Name", sub line "You beat Name" / "Name 1580", share text
`PULSE ⚔ …` with the link `?c=<id>` (`chLink()`), which opens the challenge view at load (the address
is reset). Challenges go after 90 days (`KEEP_C`) and with `/forget` of their player.
Anonymous stats (owner's OK 12-17): a switch at the bottom of the Stats tab ("Share anonymous stats",
`#bData`, `pulse_data`, off by default, hidden without `LB_`, not tied to the name). The end screen of an
Endless run that reached level 3 asks for it while it is off (`statAsk()`, at most twice, `pulse_ob.s`
counts, 9 = answered): "Share stats" switches it on and sends that run (`statAns()`; its sums wait in memory
only, `G.skq`, never stored), "No thanks" ends the asking. When on, `sendStat()` in
`finish()` posts each finished Daily or Endless run without mutators to `/stat` once (`keepalive`, no
retry): the run's sums per kind (`G.sk`, filled by `rec(...,G.sk)` like `ST.k`; null for a Daily
resumed halfway), Endless `v` = rules bits, shapes, level and the kind that ended it, Daily `v` = its
number. No pid, name or Turnstile. The worker only adds it to `stat` (totals per UTC day, mode, `v`,
kind; queries in `server/README.md`), kept 400 days by `sweep()`.
Feature toggle: `LB_` in `index.html` is the Worker URL, empty = leaderboard hidden. No request before the
player opens the leaderboard or a challenge link or switches on anonymous stats (keep it that way: "no tracking"); after they enter a name, posts (each
with its Turnstile check) and `/start` go out on their own. Server down (6 s) or switched off
(`LB_OFF = "1"` in `server/wrangler.toml`, redeploy; answers 503 `off`): the screen says so and
the links hide until the next load (`LBON`).

## Next step

See `docs/ideas.md` (P1 first).
