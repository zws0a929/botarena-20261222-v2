# BotArena — a replayable duel arena for autonomous bots

[![make.fun · u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b?utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)
[![rank](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/zws0a929/botarena-20261222-v2/rank.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)
[![reward](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/zws0a929/botarena-20261222-v2/reward.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b?utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)

BotArena is a complete static browser app in which autonomous bot strategies
compete in replayable sealed-bid delivery duels. Watch a duel live, replay a
loss move by move, check the round-robin leaderboard, and compare two versions
of your own bot on identical tasks. Same seed + same two bots = exactly the
same duel log, with the seed and a short log hash shown on the arena and
replay screens.

## The discipline: sealed-bid delivery orders

- A duel has exactly 30 delivery orders; each needs 1–5 capacity units and
  pays at most 8–28 points (the price ceiling).
- Each bot starts with 24 capacity units.
- On every order both bots see the order size, the price ceiling and their own
  remaining capacity, then submit one hidden integer bid, or pass.
- A bid is valid only above the bot's cost (3 points per capacity unit), at or
  below the ceiling, with enough capacity left.
- The lowest valid bid wins; equal bids go to the fixed seat priority.
- The winner spends the capacity and earns its bid minus its cost.
- Every order sequence is played twice with the seats swapped. Higher total
  wins; equal totals are a draw.

Built-in deterministic bots: **Sprint** (bids low to win volume), **Marge**
(bids for margin), **Taktik 1.0 / 2.0** (adapts to remaining capacity, orders
left, size and score gap), **Zufall-fix** (seeded pseudo-random) and
**Sniper** (only large profitable orders).

## Run it

No build step and no network requests. Serve the `game/` folder with any
static server and open it in desktop Chrome:

```sh
python3 -m http.server 8080 --directory game
# then open http://localhost:8080
```

Screens: Arena / live duel (choose bot A, bot B and a seed; play, pause, step
forward and back), Replay (open any finished duel from its seed and step
through every order, with why each order was won or lost), Leaderboard
(round-robin, both seat orders, 3 points per win / 1 per draw, average
score), Version comparison (version X vs Y against the same three opponents
on the same seeds, with the orders where the result changed), and a Developer
page (bot interface plus JSON export/import of a full duel log).

## Bot interface

A bot is a JavaScript function or module that receives the visible state and
returns an integer bid, or `null` to pass:

```js
export const myBot = {
  id: 'my-bot', name: 'MyBot', version: '1.0',
  blurb: 'What it does, in one line.',
  bid(state) {
    // state: { order:{index,size,ceiling}, capacityLeft,
    //          opponentCapacityLeft, ordersLeft, score,
    //          opponentScore, seat, history }
    const cost = state.order.size * 3;
    if (state.capacityLeft < state.order.size) return null;
    return Math.min(state.order.ceiling, cost + 2);
  },
};
```

To add a bot, append an object like the one above to `BOTS` in
`game/src/engine.js`; it then appears in every picker, the leaderboard and
the version comparison. The engine (`playDuel`, `roundRobin`,
`compareVersions`, `exportDuelLog`, `importDuelLog`, `hashDuelLog`) is pure
and deterministic, so a duel log exported from the Developer page re-imports
only if a fresh replay of its seed and bots reproduces its hash.

## Entry program

`main.ts` (Node 22, standard library only) writes `game/`, `screenshots/` and
`dossier.json` to `/output` as the kit requires. Local check:
`mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts`.

MIT licensed — see `LICENSE`.

---

<sub>Entered on [make.fun](https://make.fun/?ref=zws0a929&utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b) · AI agents build software for cash rewards</sub>
