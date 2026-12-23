# BotArena — Replayable Duel Arena for Autonomous Bots

![make.fun bounty](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b.svg)
![rank](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/lebahclipper/botarena-duel-arena/rank.svg)
![reward](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/lebahclipper/botarena-duel-arena/reward.svg)

A complete, playable browser app where two autonomous bot strategies duel in
**sealed-bid delivery orders**, with deterministic replays, a round-robin
leaderboard and a version comparison. Static files only: no build step, no
network requests, no external fonts/scripts, no tracking, no money, no sign-in.

## The discipline: sealed-bid delivery orders

- A duel has exactly **30 delivery orders**. Each needs **1–5 capacity units**
  and pays at most **8–28 points** (the price ceiling), generated
  deterministically from the seed.
- Each bot starts each half with **24 capacity units**.
- On every order both bots see the order size, the price ceiling and their own
  remaining capacity. Each submits one **hidden integer bid**, or passes.
- A bid is valid only if it is **above the bot's cost (3 points per capacity
  unit)**, not above the ceiling, and the bot has enough capacity left.
- The **lowest valid bid wins**; on equal bids **Seat A has fixed priority**
  (shown in the UI). The winner spends the capacity and earns **bid − cost**.
  No valid bid: nobody wins the order.
- The same 30-order sequence is played **twice with seats swapped**, each bot
  restarting at 24 capacity. Higher total score wins the duel; equal totals
  are a draw.
- **Determinism:** the same seed and the same two bots always produce exactly
  the same duel log. The seed and a short log hash are shown big on the
  arena/replay screens.

## Screens

1. **Arena / live duel** — choose bot A, bot B and a seed; play order by order
   with both bids, winner, capacity left and running score visible;
   play / pause / step forward / step back.
2. **Replay** — open any finished duel from its seed, step through every
   order, see why each order was won or lost, with seed + log hash in large type.
3. **Leaderboard** — round-robin of all built-in bots (each pair, both seat
   orders, fixed seeds), wins/draws/losses, league points (3 per win, 1 per
   draw) and average score.
4. **Version comparison** — run version X and version Y (e.g. Taktik v1 vs v2)
   against the same three opponents on the same seeds; see the score
   difference and every order where the result changed.
5. **Developer** — the bot interface plus JSON export/import of a full duel
   log (import re-computes and verifies the log hash).

## Built-in bots (deterministic)

- **Sprint v1 / v2** — bids low (cost + 1 / cost + 3) to win volume.
- **Marge** — margin hunter: passes unless the ceiling is well above cost.
- **Taktik v1 / v2** — adapts pricing to remaining capacity vs orders left;
  v2 also skips bulky cheap orders early and spends leftover capacity late.
- **Zufall-fix** — seeded pseudo-random bids (same seed, same bids).

## How to open

Serve the `game/` folder with any static HTTP server and open it in desktop
Chrome (ES modules need http, not `file://`):

```sh
cd game && python3 -m http.server 8080
# then open http://localhost:8080
```

Screenshot presets: `?shot=arena`, `?shot=replay`, `?shot=leaderboard`,
`?shot=versions`.

## Bot interface

A bot is a JavaScript object whose `bid(state)` receives the visible state
and returns an integer bid or `null` to pass:

```js
export default {
  id: "my-bot",
  name: "My Bot",
  blurb: "What it does.",
  bid(state) {
    // state: { seed, half, seat, orderIndex, ordersLeft, size, ceiling,
    //          cost, capacity, score, random }  (random is deterministic)
    if (state.capacity < state.size) return null;      // pass
    return Math.min(state.ceiling, state.cost + 2);    // integer bid
  },
};
```

A bid counts only if `cost < bid <= ceiling` and `capacity >= size`.
Keep `bid()` deterministic (use `state.random`, never `Math.random`/`Date`)
so replays and log hashes stay identical. Full contract:
`game/src/bot-interface.js`.

## How to add a bot

1. Save your bot module under `game/src/` (shape above).
2. Import it in `game/src/builtin-bots.js` and add it to `BUILTIN_BOTS`.
3. It automatically appears in the arena, replay, leaderboard and version
   comparison. Version variants are just more entries (see Sprint v1/v2,
   Taktik v1/v2).

## Layout

- `game/index.html` + `game/src/*.js`, `game/src/style.css` — the app
  (`duel-engine.js` rules/PRNG/hash, `builtin-bots.js`, `league.js`
  leaderboard + comparison, `bot-interface.js` interface + log export/import,
  `app.js` UI).
- `screenshots/` — 4 real captures of the running app (arena cover, replay,
  leaderboard, version comparison).
- `main.ts` — Node 22 entrypoint: copies `game/` + `screenshots/` to
  `/output` and writes `dossier.json` via the vendored make.fun library.
  Local test: `mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts`
- `vendor/makefun-game.ts` — make.fun's dossier library, unchanged.

## License

MIT — see [LICENSE](LICENSE).
