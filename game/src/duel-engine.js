// BotArena duel engine: sealed-bid delivery orders, fully deterministic.
// Rules: 30 orders (1-5 capacity, ceiling 8-28), each bot starts a half with
// 24 capacity, cost is 3 points/unit, a valid bid is an integer above cost,
// at or below the ceiling, with enough capacity. Lowest valid bid wins;
// equal bids go to Seat A (fixed seat priority). Winner spends capacity and
// earns bid - cost. No valid bid: nobody wins. The same 30 orders are played
// twice with seats swapped; higher total wins the duel, equal totals draw.

export const ORDERS_PER_HALF = 30;
export const START_CAPACITY = 24;
export const COST_PER_UNIT = 3;
export const SEAT_PRIORITY = "Seat A wins ties";

/** Hash any seed (number or text) into a 32-bit integer. */
export function hashSeed(seed) {
  const text = String(seed);
  let h = 2166136261 >>> 0;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** mulberry32: small deterministic PRNG, same seed -> same stream. */
export function makeRng(seed) {
  let a = hashSeed(seed);
  return function next() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** The 30 delivery orders for a seed: size 1-5, ceiling 8-28 points. */
export function generateOrders(seed) {
  const rng = makeRng("orders:" + seed);
  const orders = [];
  for (let i = 0; i < ORDERS_PER_HALF; i++) {
    orders.push({
      index: i + 1,
      size: 1 + Math.floor(rng() * 5),
      ceiling: 8 + Math.floor(rng() * 21),
    });
  }
  return orders;
}

export function bidProblem(bid, order, capacity) {
  if (bid === null || bid === undefined) return "pass";
  if (!Number.isInteger(bid)) return "not an integer";
  if (capacity < order.size) return "not enough capacity";
  if (bid <= COST_PER_UNIT * order.size) return "not above cost";
  if (bid > order.ceiling) return "above ceiling";
  return null;
}

/**
 * Play one half: botA sits in Seat A (tie priority), botB in Seat B.
 * Each bot only sees the visible state passed to its bid() function.
 */
export function playHalf(orders, botA, botB, seed, half) {
  const seats = [
    { bot: botA, seat: "A", capacity: START_CAPACITY, score: 0 },
    { bot: botB, seat: "B", capacity: START_CAPACITY, score: 0 },
  ];
  const rows = [];
  for (const order of orders) {
    const bids = seats.map((s) => {
      const visibleState = {
        seed: String(seed),
        half,
        seat: s.seat,
        orderIndex: order.index,
        ordersLeft: ORDERS_PER_HALF - order.index + 1,
        size: order.size,
        ceiling: order.ceiling,
        cost: COST_PER_UNIT * order.size,
        capacity: s.capacity,
        score: s.score,
        // Deterministic per-order randomness for bots that want it.
        random: makeRng(`bot:${seed}:${half}:${s.seat}:${order.index}`)(),
      };
      const raw = s.bot.bid(visibleState);
      return raw === null || raw === undefined ? null : Math.round(raw);
    });
    const problems = bids.map((bid, i) => bidProblem(bid, order, seats[i].capacity));
    const valid = bids.map((bid, i) => (problems[i] === null ? bid : null));
    let winner = -1;
    if (valid[0] !== null && valid[1] !== null) winner = valid[0] <= valid[1] ? 0 : 1;
    else if (valid[0] !== null) winner = 0;
    else if (valid[1] !== null) winner = 1;

    let profit = 0;
    let why;
    if (winner >= 0) {
      profit = valid[winner] - COST_PER_UNIT * order.size;
      seats[winner].capacity -= order.size;
      seats[winner].score += profit;
      if (valid[0] !== null && valid[1] !== null && valid[0] === valid[1])
        why = `Equal bids ${valid[0]} — ${SEAT_PRIORITY}, so ${seats[0].bot.name} takes it.`;
      else if (valid[1 - winner] === null)
        why = `${seats[winner].bot.name} is the only valid bid (${valid[winner]}); the other ${problems[1 - winner] === "pass" ? "passed" : "bid was invalid: " + problems[1 - winner]}.`;
      else
        why = `${seats[winner].bot.name} bid lower (${valid[winner]} < ${valid[1 - winner]}), so it wins and earns ${valid[winner]} - ${COST_PER_UNIT * order.size} = ${profit}.`;
    } else {
      why = `No valid bid (${problems[0]} / ${problems[1]}), so nobody wins this order.`;
    }
    rows.push({
      half,
      order: order.index,
      size: order.size,
      ceiling: order.ceiling,
      cost: COST_PER_UNIT * order.size,
      bidA: bids[0],
      bidB: bids[1],
      problemA: problems[0],
      problemB: problems[1],
      winnerSeat: winner === -1 ? null : seats[winner].seat,
      winnerId: winner === -1 ? null : seats[winner].bot.id,
      profit,
      capacityA: seats[0].capacity,
      capacityB: seats[1].capacity,
      scoreA: seats[0].score,
      scoreB: seats[1].score,
      why,
    });
  }
  return { rows, scoreA: seats[0].score, scoreB: seats[1].score };
}

/** Short stable hash of a duel log (cyrb53), shown on arena + replay. */
export function logHash(log) {
  const text = JSON.stringify(log);
  let h1 = 0xdeadbeef;
  let h2 = 0x41c6ce57;
  for (let i = 0; i < text.length; i++) {
    const ch = text.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return ((h2 >>> 0).toString(16).padStart(8, "0") + (h1 >>> 0).toString(16).padStart(8, "0")).slice(0, 12);
}

/**
 * A full duel: botX vs botY on one seed. Half 1: X in Seat A, Y in Seat B.
 * Half 2: same 30 orders, seats swapped, both restart at 24 capacity.
 */
export function runDuel(botX, botY, seed) {
  const orders = generateOrders(seed);
  const half1 = playHalf(orders, botX, botY, seed, 1);
  const half2 = playHalf(orders, botY, botX, seed, 2);
  const totalX = half1.scoreA + half2.scoreB;
  const totalY = half1.scoreB + half2.scoreA;
  const log = {
    game: "BotArena sealed-bid delivery duel",
    seed: String(seed),
    botX: botX.id,
    botY: botY.id,
    seatPriority: SEAT_PRIORITY,
    orders,
    half1: half1.rows,
    half2: half2.rows,
    totalX,
    totalY,
    winnerId: totalX === totalY ? null : totalX > totalY ? botX.id : botY.id,
  };
  log.hash = logHash({ ...log });
  return log;
}
