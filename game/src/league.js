// Leaderboard (round-robin) and version comparison, both driven by the
// real duel engine on fixed seeds so the tables are deterministic.

import { runDuel } from "./duel-engine.js";

export const LEAGUE_SEEDS = [101, 202, 303];

/**
 * Round-robin: every pair of bots meets on every league seed in both seat
 * orders (A-first duel and B-first duel; each duel itself plays both halves
 * with seats swapped). League points: 3 per win, 1 per draw.
 */
export function computeLeaderboard(bots, seeds = LEAGUE_SEEDS) {
  const table = new Map(
    bots.map((b) => [b.id, { bot: b, played: 0, wins: 0, draws: 0, losses: 0, points: 0, scoreFor: 0 }]),
  );
  for (let i = 0; i < bots.length; i++) {
    for (let j = i + 1; j < bots.length; j++) {
      for (const seed of seeds) {
        for (const [x, y] of [
          [bots[i], bots[j]],
          [bots[j], bots[i]],
        ]) {
          const log = runDuel(x, y, seed);
          const rx = table.get(x.id);
          const ry = table.get(y.id);
          rx.played++;
          ry.played++;
          rx.scoreFor += log.totalX;
          ry.scoreFor += log.totalY;
          if (log.winnerId === null) {
            rx.draws++;
            ry.draws++;
            rx.points += 1;
            ry.points += 1;
          } else if (log.winnerId === x.id) {
            rx.wins++;
            ry.losses++;
            rx.points += 3;
          } else {
            ry.wins++;
            rx.losses++;
            ry.points += 3;
          }
        }
      }
    }
  }
  return [...table.values()]
    .map((r) => ({ ...r, avgScore: r.played ? r.scoreFor / r.played : 0 }))
    .sort((a, b) => b.points - a.points || b.avgScore - a.avgScore);
}

export const COMPARE_SEEDS = [11, 22, 33];

/**
 * Version comparison: version X and version Y each face the same opponents
 * on the same seeds. Reports per-opponent totals, the score difference, and
 * every order whose outcome (winner or profit) changed between X and Y.
 */
export function compareVersions(botX, botY, opponents, seeds = COMPARE_SEEDS) {
  const perOpponent = [];
  const changedOrders = [];
  for (const opp of opponents) {
    let scoreX = 0;
    let scoreY = 0;
    let oppVsX = 0;
    let oppVsY = 0;
    let winsX = 0;
    let winsY = 0;
    for (const seed of seeds) {
      const logX = runDuel(botX, opp, seed);
      const logY = runDuel(botY, opp, seed);
      scoreX += logX.totalX;
      oppVsX += logX.totalY;
      scoreY += logY.totalX;
      oppVsY += logY.totalY;
      if (logX.winnerId === botX.id) winsX++;
      if (logY.winnerId === botY.id) winsY++;
      for (const halfKey of ["half1", "half2"]) {
        for (let k = 0; k < 30; k++) {
          const rx = logX[halfKey][k];
          const ry = logY[halfKey][k];
          // In half1 the version bot sits in Seat A, in half2 in Seat B.
          const seat = halfKey === "half1" ? "A" : "B";
          const wonX = rx.winnerSeat === seat;
          const wonY = ry.winnerSeat === seat;
          const profitX = wonX ? rx.profit : 0;
          const profitY = wonY ? ry.profit : 0;
          if (wonX !== wonY || profitX !== profitY) {
            changedOrders.push({
              opponent: opp.name,
              seed,
              half: halfKey === "half1" ? 1 : 2,
              order: rx.order,
              size: rx.size,
              ceiling: rx.ceiling,
              bidX: seat === "A" ? rx.bidA : rx.bidB,
              bidY: seat === "A" ? ry.bidA : ry.bidB,
              oppBidX: seat === "A" ? rx.bidB : rx.bidA,
              oppBidY: seat === "A" ? ry.bidB : ry.bidA,
              resultX: wonX ? `won +${profitX}` : "lost/passed",
              resultY: wonY ? `won +${profitY}` : "lost/passed",
            });
          }
        }
      }
    }
    perOpponent.push({ opponent: opp, scoreX, scoreY, oppVsX, oppVsY, winsX, winsY, diff: scoreY - scoreX });
  }
  const totalX = perOpponent.reduce((s, r) => s + r.scoreX, 0);
  const totalY = perOpponent.reduce((s, r) => s + r.scoreY, 0);
  return { perOpponent, changedOrders, totalX, totalY, diff: totalY - totalX, seeds };
}
