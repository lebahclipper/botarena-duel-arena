// The BotArena bot interface + duel-log JSON export/import.
//
// A bot is a JavaScript object (or module default-exporting one) shaped like:
//
//   export default {
//     id: "my-bot",            // unique, lowercase, dashes ok
//     name: "My Bot",          // shown in the arena
//     blurb: "What it does.",  // one line
//     bid(state) {             // called once per order, per half
//       // state = the visible state only:
//       //   seed, half (1|2), seat ("A"|"B"), orderIndex (1..30),
//       //   ordersLeft, size (1..5), ceiling (8..28), cost (3*size),
//       //   capacity (your remaining capacity), score (your half score),
//       //   random (deterministic 0..1 for this seed/half/seat/order)
//       // Return an integer bid, or null to pass.
//       // A bid counts only if cost < bid <= ceiling and capacity >= size.
//       if (state.capacity < state.size) return null;
//       return Math.min(state.ceiling, state.cost + 2);
//     },
//   };
//
// To add a bot: save it as game/src/bots/my-bot.js, import it in
// builtin-bots.js and add it to BUILTIN_BOTS. It then appears in the arena,
// replay, leaderboard and version comparison automatically. Keep bid()
// deterministic (use state.random, never Math.random or Date) so replays
// and log hashes stay identical.

import { logHash } from "./duel-engine.js";

export const BOT_INTERFACE_DOC = `// A bot receives the visible state and returns a bid or pass:
{
  id: "my-bot",
  name: "My Bot",
  bid(state) {
    // state: { seed, half, seat, orderIndex, ordersLeft,
    //          size, ceiling, cost, capacity, score, random }
    if (state.capacity < state.size) return null; // pass
    return Math.min(state.ceiling, state.cost + 2); // integer bid
  }
}
// Valid bid: cost (3/unit) < bid <= ceiling, capacity >= size.
// Lowest valid bid wins; equal bids -> Seat A (fixed priority).`;

/** Serialize a full duel log to pretty JSON for export. */
export function exportDuelLogJson(log) {
  return JSON.stringify(log, null, 2);
}

/** Parse and validate an imported duel log; throws with a readable reason. */
export function importDuelLogJson(text) {
  let log;
  try {
    log = JSON.parse(text);
  } catch {
    throw new Error("That is not valid JSON.");
  }
  if (!log || typeof log !== "object") throw new Error("Log must be a JSON object.");
  for (const key of ["seed", "botX", "botY", "orders", "half1", "half2", "totalX", "totalY"]) {
    if (!(key in log)) throw new Error(`Log is missing "${key}".`);
  }
  if (!Array.isArray(log.orders) || log.orders.length !== 30) throw new Error("Log must hold exactly 30 orders.");
  if (!Array.isArray(log.half1) || log.half1.length !== 30) throw new Error("half1 must hold 30 rows.");
  if (!Array.isArray(log.half2) || log.half2.length !== 30) throw new Error("half2 must hold 30 rows.");
  const { hash, ...rest } = log;
  const recomputed = logHash(rest);
  return { log, hashMatches: hash === recomputed, recomputedHash: recomputed };
}
