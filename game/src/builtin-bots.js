// Built-in deterministic bots. A bot is a plain object with a bid(state)
// function: it receives only the visible state and returns an integer bid
// or null to pass. See bot-interface.js for the full contract.

function clampBid(state, wanted) {
  if (state.capacity < state.size) return null;
  const bid = Math.min(state.ceiling, Math.round(wanted));
  return bid > state.cost ? bid : null;
}

/** Sprint: bids just above cost to win volume. v2 shades a little higher. */
export function makeSprintBot(version) {
  const margin = version === 2 ? 3 : 1;
  return {
    id: `sprint-v${version}`,
    name: `Sprint v${version}`,
    family: "Sprint",
    version,
    blurb: version === 2 ? "Low bids, +3 over cost: volume with a cushion." : "Bids cost + 1 to win as many orders as possible.",
    bid(state) {
      return clampBid(state, state.cost + margin);
    },
  };
}

/** Marge: only plays when the ceiling leaves a healthy margin. */
export function makeMargeBot() {
  return {
    id: "marge",
    name: "Marge",
    family: "Marge",
    version: 1,
    blurb: "Margin hunter: passes unless the ceiling is well above cost, then bids ~72% of ceiling.",
    bid(state) {
      if (state.ceiling < state.cost + 6) return null;
      return clampBid(state, Math.max(state.cost + 4, state.ceiling * 0.72));
    },
  };
}

/**
 * Taktik: adapts to remaining capacity vs orders left. When capacity is
 * scarce relative to orders remaining it bids higher (protects capacity);
 * when capacity would otherwise go to waste it bids lower. v2 also skips
 * big low-ceiling orders early and spends leftover capacity late.
 */
export function makeTaktikBot(version) {
  return {
    id: `taktik-v${version}`,
    name: `Taktik v${version}`,
    family: "Taktik",
    version,
    blurb:
      version === 2
        ? "Adaptive v2: scarcity-aware pricing, skips bulky cheap orders early, dumps leftover capacity late."
        : "Adaptive v1: prices by capacity scarcity (capacity left vs orders left).",
    bid(state) {
      const { size, ceiling, cost, capacity, ordersLeft } = state;
      if (capacity < size) return null;
      const headroom = ceiling - cost;
      if (headroom <= 0) return null;
      const scarcity = capacity / Math.max(1, ordersLeft); // capacity per remaining order
      let share; // fraction of headroom to ask for
      if (scarcity >= 2.2) share = 0.18; // plenty of capacity: bid low, win volume
      else if (scarcity >= 1.4) share = 0.34;
      else if (scarcity >= 0.9) share = 0.52;
      else share = 0.72; // scarce: only win if it pays well
      if (version === 2) {
        if (ordersLeft > 18 && size >= 4 && headroom <= 5) return null; // bulky + cheap early: skip
        if (ordersLeft <= 6 && capacity >= size * 2) share = Math.min(share, 0.15); // spend it or lose it
        if (size === 1 && headroom >= 8) share = Math.min(share, 0.3); // cheap capacity, grab it
      }
      return clampBid(state, cost + Math.max(1, Math.round(headroom * share)));
    },
  };
}

/** Zufall-fix: seeded pseudo-random bids (state.random is deterministic). */
export function makeZufallBot() {
  return {
    id: "zufall-fix",
    name: "Zufall-fix",
    family: "Zufall-fix",
    version: 1,
    blurb: "Seeded pseudo-random: same seed, same bids, every replay.",
    bid(state) {
      if (state.random < 0.18) return null;
      const span = state.ceiling - state.cost;
      if (span <= 0) return null;
      return clampBid(state, state.cost + 1 + Math.floor(state.random * span));
    },
  };
}

/** All built-in bots, including version variants for comparison. */
export const BUILTIN_BOTS = [
  makeSprintBot(1),
  makeSprintBot(2),
  makeMargeBot(),
  makeTaktikBot(1),
  makeTaktikBot(2),
  makeZufallBot(),
];

export function botById(id) {
  return BUILTIN_BOTS.find((b) => b.id === id) || BUILTIN_BOTS[0];
}
