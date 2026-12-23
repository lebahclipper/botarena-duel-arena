// BotArena UI: arena/live duel, replay, leaderboard, version comparison and
// the developer page — every screen driven by the real duel engine.

import { runDuel, START_CAPACITY } from "./duel-engine.js";
import { BUILTIN_BOTS, botById } from "./builtin-bots.js";
import { computeLeaderboard, compareVersions, LEAGUE_SEEDS } from "./league.js";
import { BOT_INTERFACE_DOC, exportDuelLogJson, importDuelLogJson } from "./bot-interface.js";

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

function fillBotSelect(el, selectedId) {
  el.innerHTML = BUILTIN_BOTS.map(
    (b) => `<option value="${b.id}"${b.id === selectedId ? " selected" : ""}>${esc(b.name)}</option>`,
  ).join("");
}

// ---------- shared duel rendering ----------
function flatRows(log) {
  return [...log.half1, ...log.half2];
}
function seatBots(log, half) {
  const x = botById(log.botX);
  const y = botById(log.botY);
  return half === 1 ? [x, y] : [y, x];
}
function bidCell(bid, problem, won) {
  if (bid === null) return `<span class="pass">pass</span>`;
  if (problem) return `<span class="lose">${bid} ✗</span>`;
  return won ? `<span class="win">${bid} ★</span>` : `${bid}`;
}

function renderDuel(el, log, step, opts = {}) {
  const rows = flatRows(log);
  const shown = Math.max(0, Math.min(60, step));
  const cur = shown > 0 ? rows[shown - 1] : null;
  const half = cur ? cur.half : 1;
  const [botA, botB] = seatBots(log, half);
  // Running totals across both halves up to the current step.
  let totalX = 0;
  let totalY = 0;
  rows.slice(0, shown).forEach((r) => {
    if (r.winnerId === log.botX) totalX += r.profit;
    if (r.winnerId === log.botY) totalY += r.profit;
  });
  const capA = cur ? cur.capacityA : START_CAPACITY;
  const capB = cur ? cur.capacityB : START_CAPACITY;
  const scoreA = cur ? cur.scoreA : 0;
  const scoreB = cur ? cur.scoreB : 0;
  const finished = shown === 60;
  const winnerName = log.winnerId ? botById(log.winnerId).name : null;

  const botCard = (bot, seat, cap, halfScore, total, otherTotal) => `
    <div class="botcard${total > otherTotal ? " winning" : ""}">
      <div class="seat">SEAT ${seat}${seat === "A" ? " · TIE PRIORITY" : ""}</div>
      <h2>${esc(bot.name)}</h2>
      <div class="blurb">${esc(bot.blurb)}</div>
      <div class="bigscore">${total} <small>total pts · half ${halfScore}</small></div>
      <div class="capbar"><i style="width:${(cap / START_CAPACITY) * 100}%"></i></div>
      <div>Capacity left: <b>${cap} / ${START_CAPACITY}</b></div>
    </div>`;

  const orderCard = cur
    ? `<div class="ordercard">
        <div class="half">HALF ${cur.half} OF 2 ${cur.half === 2 ? "(seats swapped, capacity reset)" : ""}</div>
        <div class="orderno">Order ${cur.order} / 30</div>
        <div class="facts">size <b>${cur.size}</b> capacity · ceiling <b>${cur.ceiling}</b> pts · cost <b>${cur.cost}</b> pts</div>
        <div class="bidrow">
          <div class="bidbox${cur.winnerSeat === "A" ? " won" : ""}"><div class="who">${esc(botA.name)} (Seat A)</div><div class="bid">${cur.bidA === null ? "pass" : cur.bidA}</div></div>
          <div class="bidbox${cur.winnerSeat === "B" ? " won" : ""}"><div class="who">${esc(botB.name)} (Seat B)</div><div class="bid">${cur.bidB === null ? "pass" : cur.bidB}</div></div>
        </div>
        <div class="why">${esc(cur.why)}</div>
      </div>`
    : `<div class="ordercard"><div class="half">READY</div><div class="orderno">30 orders × 2 halves</div>
       <div class="facts">Press <b>Play</b> or <b>Step</b>. Lowest valid bid wins; Seat A wins ties.</div></div>`;

  const tableRows = rows
    .map((r, i) => {
      const [a, b] = seatBots(log, r.half);
      const cls = i === shown - 1 ? "current" : i >= shown ? "future" : "";
      return `<tr class="${cls}"><td>H${r.half} #${r.order}</td><td>${r.size}</td><td>${r.ceiling}</td><td>${r.cost}</td>
        <td>${esc(a.name)}: ${bidCell(r.bidA, r.problemA, r.winnerSeat === "A")}</td>
        <td>${esc(b.name)}: ${bidCell(r.bidB, r.problemB, r.winnerSeat === "B")}</td>
        <td>${r.winnerId ? `<span class="win">${esc(botById(r.winnerId).name)} +${r.profit}</span>` : '<span class="pass">nobody</span>'}</td>
        <td>${r.capacityA} / ${r.capacityB}</td><td>${r.scoreA} / ${r.scoreB}</td></tr>`;
    })
    .join("");

  el.innerHTML = `
    ${opts.bigSeed ? `<div class="bigseed"><div class="label">SEED</div><div class="value">${esc(log.seed)}</div>
      <div class="label">DUEL LOG HASH</div><div class="value">#${esc(log.hash)}</div>
      <div class="hint">${esc(botById(log.botX).name)} vs ${esc(botById(log.botY).name)} · final ${log.totalX} – ${log.totalY} · ${winnerName ? esc(winnerName) + " wins the duel" : "draw"}</div></div>` : ""}
    <div class="versus">
      ${botCard(botA, "A", capA, scoreA, half === 1 ? totalX : totalY, half === 1 ? totalY : totalX)}
      ${orderCard}
      ${botCard(botB, "B", capB, scoreB, half === 1 ? totalY : totalX, half === 1 ? totalX : totalY)}
    </div>
    ${finished ? `<div class="why" style="text-align:center;font-size:19px">🏁 Duel finished: <b>${esc(botById(log.botX).name)} ${log.totalX} – ${log.totalY} ${esc(botById(log.botY).name)}</b> — ${winnerName ? `<b>${esc(winnerName)}</b> wins` : "a draw"} · seed <b>${esc(log.seed)}</b> · log hash <b>#${esc(log.hash)}</b></div>` : ""}
    <div class="scrollbox"><table>
      <thead><tr><th>Order</th><th>Size</th><th>Ceiling</th><th>Cost</th><th>Seat A bid</th><th>Seat B bid</th><th>Winner</th><th>Capacity A/B</th><th>Half score A/B</th></tr></thead>
      <tbody>${tableRows}</tbody></table></div>`;
  $("global-seedhash").innerHTML = `seed <b>${esc(log.seed)}</b><br>log hash <b>#${esc(log.hash)}</b>`;
  const curRow = el.querySelector("tr.current");
  const box = el.querySelector(".scrollbox");
  if (curRow && box) box.scrollTop = Math.max(0, curRow.offsetTop - box.clientHeight / 2);
}

// ---------- tabs ----------
function showTab(name) {
  document.querySelectorAll(".tab").forEach((t) => t.classList.toggle("active", t.dataset.tab === name));
  document.querySelectorAll(".screen").forEach((s) => s.classList.toggle("active", s.id === "screen-" + name));
}
document.querySelectorAll(".tab").forEach((t) => t.addEventListener("click", () => showTab(t.dataset.tab)));

// ---------- 1 arena ----------
const arena = { log: null, step: 0, timer: null };
function arenaNew(step = 0) {
  arena.log = runDuel(botById($("arena-bot-a").value), botById($("arena-bot-b").value), $("arena-seed").value || "1");
  arena.step = step;
  arenaRender();
}
function arenaRender() {
  renderDuel($("arena-body"), arena.log, arena.step);
  $("arena-progress").textContent = `step ${arena.step} / 60`;
}
function arenaStop() {
  if (arena.timer) clearInterval(arena.timer);
  arena.timer = null;
}
$("arena-new").addEventListener("click", () => { arenaStop(); arenaNew(0); });
$("arena-step").addEventListener("click", () => { arenaStop(); arena.step = Math.min(60, arena.step + 1); arenaRender(); });
$("arena-back").addEventListener("click", () => { arenaStop(); arena.step = Math.max(0, arena.step - 1); arenaRender(); });
$("arena-pause").addEventListener("click", arenaStop);
$("arena-play").addEventListener("click", () => {
  arenaStop();
  if (arena.step >= 60) arena.step = 0;
  arena.timer = setInterval(() => {
    arena.step = Math.min(60, arena.step + 1);
    arenaRender();
    if (arena.step >= 60) arenaStop();
  }, 650);
});

// ---------- 2 replay ----------
const replay = { log: null, step: 0 };
function replayLoad(step = 0, log = null) {
  replay.log = log || runDuel(botById($("replay-bot-a").value), botById($("replay-bot-b").value), $("replay-seed").value || "1");
  replay.step = step;
  replayRender();
}
function replayRender() {
  renderDuel($("replay-body"), replay.log, replay.step, { bigSeed: true });
  $("replay-slider").value = replay.step;
  $("replay-progress").textContent = `order step ${replay.step} / 60`;
}
$("replay-load").addEventListener("click", () => replayLoad(0));
$("replay-step").addEventListener("click", () => { replay.step = Math.min(60, replay.step + 1); replayRender(); });
$("replay-back").addEventListener("click", () => { replay.step = Math.max(0, replay.step - 1); replayRender(); });
$("replay-slider").addEventListener("input", (e) => { replay.step = Number(e.target.value); replayRender(); });

// ---------- 3 leaderboard ----------
function renderLeaderboard() {
  const rows = computeLeaderboard(BUILTIN_BOTS);
  const medals = ["🥇", "🥈", "🥉"];
  $("leaderboard-body").innerHTML = `
    <h2 style="margin:4px 0">Leaderboard — round-robin, both seat orders</h2>
    <p class="hint">Every pair meets on seeds ${LEAGUE_SEEDS.join(" / ")} in both seat orders
    (A-first and B-first duels; each duel plays both halves with seats swapped, capacity reset to 24).
    League points: <b>3 per win, 1 per draw</b>. Deterministic — same table every load.</p>
    <table><thead><tr><th>#</th><th class="left">Bot</th><th>Played</th><th>Wins</th><th>Draws</th><th>Losses</th><th>League pts</th><th>Avg score / duel</th></tr></thead>
    <tbody>${rows.map((r, i) => `<tr class="${i === 0 ? "current" : ""}"><td class="medal">${medals[i] || i + 1}</td>
      <td class="left"><b>${esc(r.bot.name)}</b><br><span class="hint">${esc(r.bot.blurb)}</span></td>
      <td>${r.played}</td><td class="win">${r.wins}</td><td>${r.draws}</td><td class="lose">${r.losses}</td>
      <td class="podium"><b>${r.points}</b></td><td>${r.avgScore.toFixed(1)}</td></tr>`).join("")}</tbody></table>`;
}

// ---------- 4 version comparison ----------
function renderVersions() {
  const botX = botById($("version-x").value);
  const botY = botById($("version-y").value);
  const opponents = [botById("sprint-v1"), botById("marge"), botById("zufall-fix")].filter(
    (o) => o.id !== botX.id && o.id !== botY.id,
  );
  const cmp = compareVersions(botX, botY, opponents);
  const diffCls = cmp.diff > 0 ? "diffpos" : cmp.diff < 0 ? "diffneg" : "";
  $("versions-body").innerHTML = `
    <h2 style="margin:4px 0">${esc(botX.name)} (X) vs ${esc(botY.name)} (Y) — identical opponents, identical seeds ${cmp.seeds.join(" / ")}</h2>
    <table><thead><tr><th class="left">Opponent</th><th>${esc(botX.name)} score (wins)</th><th>${esc(botY.name)} score (wins)</th><th>Opponent vs X / vs Y</th><th>Difference (Y − X)</th></tr></thead>
    <tbody>${cmp.perOpponent.map((r) => `<tr><td class="left"><b>${esc(r.opponent.name)}</b></td>
      <td>${r.scoreX} (${r.winsX}W)</td><td>${r.scoreY} (${r.winsY}W)</td><td>${r.oppVsX} / ${r.oppVsY}</td>
      <td class="${r.diff > 0 ? "diffpos" : r.diff < 0 ? "diffneg" : ""}">${r.diff > 0 ? "+" : ""}${r.diff}</td></tr>`).join("")}
      <tr class="current"><td class="left"><b>Total</b></td><td><b>${cmp.totalX}</b></td><td><b>${cmp.totalY}</b></td><td></td>
      <td class="${diffCls}">${cmp.diff > 0 ? "+" : ""}${cmp.diff} pts</td></tr></tbody></table>
    <div class="devstrip"><b>Developer:</b> a bot is <code>bid(state) → integer bid | null (pass)</code> — state carries
    size, ceiling, cost, own capacity, orders left, seat, half and a deterministic <code>random</code>.
    Full interface + JSON export/import of a duel log live on the <b>Developer</b> tab.</div>
    <h3>Orders where the result changed (${cmp.changedOrders.length})</h3>
    <div class="scrollbox" style="max-height:240px"><table>
      <thead><tr><th class="left">Opponent</th><th>Seed</th><th>Half / Order</th><th>Size</th><th>Ceiling</th><th>X bid → result</th><th>Y bid → result</th></tr></thead>
      <tbody>${cmp.changedOrders.map((c) => `<tr><td class="left">${esc(c.opponent)}</td><td>${c.seed}</td><td>H${c.half} #${c.order}</td>
        <td>${c.size}</td><td>${c.ceiling}</td><td>${c.bidX === null ? "pass" : c.bidX} → ${esc(c.resultX)}</td>
        <td>${c.bidY === null ? "pass" : c.bidY} → ${esc(c.resultY)}</td></tr>`).join("") || '<tr><td colspan="7">No order changed.</td></tr>'}</tbody></table></div>
`;
}
$("version-run").addEventListener("click", renderVersions);

// ---------- 5 developer ----------
$("dev-interface").textContent = BOT_INTERFACE_DOC;
$("dev-bots").innerHTML = BUILTIN_BOTS.map((b) => `<li><b>${esc(b.name)}</b> (<code>${b.id}</code>) — ${esc(b.blurb)}</li>`).join("");
$("dev-export").addEventListener("click", () => {
  $("dev-json").value = exportDuelLogJson(arena.log);
  $("dev-status").textContent = `Exported ${botById(arena.log.botX).name} vs ${botById(arena.log.botY).name}, seed ${arena.log.seed}, hash #${arena.log.hash}.`;
});
$("dev-download").addEventListener("click", () => {
  if (!$("dev-json").value) $("dev-export").click();
  const url = URL.createObjectURL(new Blob([$("dev-json").value], { type: "application/json" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = `botarena-duel-seed-${arena.log.seed}.json`;
  a.click();
  URL.revokeObjectURL(url);
});
$("dev-import").addEventListener("click", () => {
  try {
    const { log, hashMatches, recomputedHash } = importDuelLogJson($("dev-json").value);
    $("dev-status").textContent = hashMatches
      ? `Imported OK — hash #${log.hash} verified. Opening in Replay…`
      : `Imported, but hash mismatch (log says #${log.hash}, recomputed #${recomputedHash}) — log may be edited. Opening in Replay…`;
    showTab("replay");
    replayLoad(60, log);
  } catch (err) {
    $("dev-status").textContent = "Import failed: " + err.message;
  }
});

// ---------- init + screenshot presets ----------
fillBotSelect($("arena-bot-a"), "taktik-v2");
fillBotSelect($("arena-bot-b"), "sprint-v1");
fillBotSelect($("replay-bot-a"), "taktik-v2");
fillBotSelect($("replay-bot-b"), "sprint-v1");
fillBotSelect($("version-x"), "taktik-v1");
fillBotSelect($("version-y"), "taktik-v2");
renderLeaderboard();
renderVersions();

const params = new URLSearchParams(location.search);
const shot = params.get("shot");
if (shot === "replay") {
  showTab("replay");
  arenaNew(0);
  replayLoad(37);
} else if (shot === "leaderboard") {
  showTab("leaderboard");
  arenaNew(0);
  replayLoad(0);
} else if (shot === "versions") {
  showTab("versions");
  arenaNew(0);
  replayLoad(0);
} else {
  showTab("arena");
  arenaNew(shot === "arena" ? 37 : 12);
  replayLoad(0);
}
