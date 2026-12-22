// BotArena UI: arena, replay, leaderboard, version comparison, developer page.
import { BOTS, botById, botLabel, playDuel, roundRobin, compareVersions,
  exportDuelLog, importDuelLog, explainOrder, START_CAPACITY } from './engine.js';

const $ = (s) => document.querySelector(s);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const params = new URLSearchParams(location.search);

function botOptions(selected) {
  return BOTS.map((b) => `<option value="${b.id}"${b.id === selected ? ' selected' : ''}>${esc(botLabel(b))}</option>`).join('');
}
function seedHashBanner(log) {
  return `<div class="seedhash"><small>SEED · DUEL-LOG HASH</small>${log.seed} · ${log.hash}</div>`;
}
function flatEntries(log) {
  // Normalise both halves to A/B terms for display.
  const norm = (e, swap) => ({
    ...e,
    bidA: swap ? e.bidSeat1 : e.bidSeat0,
    bidB: swap ? e.bidSeat0 : e.bidSeat1,
    winner: e.winnerSeat === null ? null : ((e.winnerSeat === 0) !== swap ? 'A' : 'B'),
    capA: swap ? e.capacityAfter[1] : e.capacityAfter[0],
    capB: swap ? e.capacityAfter[0] : e.capacityAfter[1],
    scoreA: swap ? e.scoreAfter[1] : e.scoreAfter[0],
    scoreB: swap ? e.scoreAfter[0] : e.scoreAfter[1],
  });
  return [...log.half1.map((e) => norm(e, false)), ...log.half2.map((e) => norm(e, true))];
}
function entryRows(log, upto) {
  const rows = flatEntries(log);
  return rows.map((e, i) => `<tr class="${i === upto - 1 ? 'now' : i >= upto ? 'dim' : ''}">
    <td>H${e.half} #${e.index + 1}</td><td>${e.size}</td><td>${e.ceiling}</td><td>${e.cost}</td>
    <td>${e.bidA ?? 'pass'}</td><td>${e.bidB ?? 'pass'}</td>
    <td class="win">${e.winner === null ? '—' : e.winner === 'A' ? esc(log.botA.name) : esc(log.botB.name)}</td>
    <td>${e.profit}</td><td>${e.capA} / ${e.capB}</td><td>${e.scoreA} : ${e.scoreB}</td></tr>`).join('');
}
function ordersTable(log, upto) {
  return `<table><thead><tr><th>Order</th><th>Size</th><th>Ceiling</th><th>Cost</th>
    <th>Bid ${esc(log.botA.name)}</th><th>Bid ${esc(log.botB.name)}</th><th>Winner</th>
    <th>Profit</th><th>Capacity A/B</th><th>Running score</th></tr></thead>
    <tbody>${entryRows(log, upto)}</tbody></table>`;
}

// ---- Arena / live duel ----
const arena = { botA: 'taktik2', botB: 'sprint', seed: 42, step: 0, timer: null, log: null };
function arenaRender() {
  arena.log = playDuel(arena.seed, arena.botA, arena.botB);
  const log = arena.log, rows = flatEntries(log);
  const cur = rows[Math.max(0, arena.step - 1)];
  const capA = arena.step ? cur.capA : START_CAPACITY;
  const capB = arena.step ? cur.capB : START_CAPACITY;
  const scoreA = arena.step ? cur.scoreA : 0, scoreB = arena.step ? cur.scoreB : 0;
  const done = arena.step >= rows.length;
  $('#tab-arena').innerHTML = `<div class="panel">
    <div class="controls">
      <label>Bot A<select id="a-bot">${botOptions(arena.botA)}</select></label>
      <label>Bot B<select id="b-bot">${botOptions(arena.botB)}</select></label>
      <label>Seed<input id="a-seed" type="number" value="${arena.seed}"></label>
      <button class="act" id="a-play">${arena.timer ? 'Pause' : 'Play'}</button>
      <button class="ghost" id="a-back">◀ Step back</button>
      <button class="ghost" id="a-step">Step forward ▶</button>
      <button class="ghost" id="a-reset">Reset</button>
    </div>
    ${seedHashBanner(log)}
    <p class="mut">30 orders, played twice with seats swapped (60 steps). Step ${arena.step} / ${rows.length}
    ${done ? `— final: <b>${esc(log.botA.name)} ${log.totalA} : ${log.totalB} ${esc(log.botB.name)}</b> (${log.winner === 'draw' ? 'draw' : 'winner ' + (log.winner === 'A' ? esc(log.botA.name) : esc(log.botB.name))})` : ''}</p>
    <div class="scoreboard">
      <div class="botcard"><h3>${esc(log.botA.name)}</h3><div class="big">${scoreA} pts</div>
        <p class="mut">Capacity left ${capA} / ${START_CAPACITY}</p><div class="bar"><i style="width:${capA / START_CAPACITY * 100}%"></i></div>
        <p class="mut">${esc(botById(arena.botA).blurb)}</p></div>
      <div class="botcard"><h3>${esc(log.botB.name)}</h3><div class="big">${scoreB} pts</div>
        <p class="mut">Capacity left ${capB} / ${START_CAPACITY}</p><div class="bar"><i style="width:${capB / START_CAPACITY * 100}%"></i></div>
        <p class="mut">${esc(botById(arena.botB).blurb)}</p></div>
    </div>
    ${arena.step ? `<p class="why">${esc(explainOrder(cur, log.botA.name, log.botB.name))}</p>` : '<p class="why">Press Play or Step forward to reveal the first sealed bids.</p>'}
    ${ordersTable(log, arena.step)}
  </div>`;
  const stop = () => { clearInterval(arena.timer); arena.timer = null; };
  $('#a-bot').onchange = (e) => { arena.botA = e.target.value; arena.step = 0; stop(); arenaRender(); };
  $('#b-bot').onchange = (e) => { arena.botB = e.target.value; arena.step = 0; stop(); arenaRender(); };
  $('#a-seed').onchange = (e) => { arena.seed = Number(e.target.value) || 0; arena.step = 0; stop(); arenaRender(); };
  $('#a-step').onclick = () => { arena.step = Math.min(rows.length, arena.step + 1); arenaRender(); };
  $('#a-back').onclick = () => { arena.step = Math.max(0, arena.step - 1); arenaRender(); };
  $('#a-reset').onclick = () => { arena.step = 0; stop(); arenaRender(); };
  $('#a-play').onclick = () => {
    if (arena.timer) { stop(); arenaRender(); return; }
    if (arena.step >= rows.length) arena.step = 0;
    arena.timer = setInterval(() => {
      arena.step++;
      if (arena.step >= rows.length) stop();
      arenaRender();
    }, 650);
    arenaRender();
  };
}

// ---- Replay ----
const replay = { botA: 'taktik2', botB: 'marge', seed: 42, step: 17 };
function replayRender() {
  const log = playDuel(replay.seed, replay.botA, replay.botB);
  const rows = flatEntries(log);
  replay.step = Math.max(1, Math.min(rows.length, replay.step));
  const cur = rows[replay.step - 1];
  $('#tab-replay').innerHTML = `<div class="panel">
    <h2>Replay a finished duel from its seed</h2>
    <div class="controls">
      <label>Bot A<select id="r-bot-a">${botOptions(replay.botA)}</select></label>
      <label>Bot B<select id="r-bot-b">${botOptions(replay.botB)}</select></label>
      <label>Seed<input id="r-seed" type="number" value="${replay.seed}"></label>
      <button class="ghost" id="r-back">◀ Previous order</button>
      <button class="ghost" id="r-fwd">Next order ▶</button>
      <label style="flex:1">Order ${replay.step} / ${rows.length}
        <input id="r-range" type="range" min="1" max="${rows.length}" value="${replay.step}"></label>
    </div>
    ${seedHashBanner(log)}
    <p class="why">Half ${cur.half}, order #${cur.index + 1} (size ${cur.size}, ceiling ${cur.ceiling}, cost ${cur.cost}):
      ${esc(log.botA.name)} bid <b>${cur.bidA ?? 'pass'}</b>, ${esc(log.botB.name)} bid <b>${cur.bidB ?? 'pass'}</b>.<br>
      ${esc(explainOrder(cur, log.botA.name, log.botB.name))}
      Profit ${cur.profit}. Capacity left ${cur.capA} / ${cur.capB}. Running score ${cur.scoreA} : ${cur.scoreB}.</p>
    <p class="mut">Final total ${log.totalA} : ${log.totalB} — ${log.winner === 'draw' ? 'draw' : 'winner ' + (log.winner === 'A' ? esc(log.botA.name) : esc(log.botB.name))}.
    Replaying this seed always reproduces hash ${log.hash}.</p>
    ${ordersTable(log, replay.step)}
  </div>`;
  $('#r-bot-a').onchange = (e) => { replay.botA = e.target.value; replayRender(); };
  $('#r-bot-b').onchange = (e) => { replay.botB = e.target.value; replayRender(); };
  $('#r-seed').onchange = (e) => { replay.seed = Number(e.target.value) || 0; replayRender(); };
  $('#r-back').onclick = () => { replay.step--; replayRender(); };
  $('#r-fwd').onclick = () => { replay.step++; replayRender(); };
  $('#r-range').oninput = (e) => { replay.step = Number(e.target.value); replayRender(); };
}

// ---- Leaderboard ----
function leagueRender() {
  const seed = 7;
  const { rows } = roundRobin(seed);
  $('#tab-league').innerHTML = `<div class="panel">
    <h2>Leaderboard — round-robin of all built-in bots</h2>
    <p class="mut">Every pair, both seat orders, base seed ${seed}. League points: 3 per win, 1 per draw.</p>
    <table><thead><tr><th># Bot</th><th>Played</th><th>Wins</th><th>Draws</th><th>Losses</th>
      <th>League points</th><th>Average score</th><th>Strategy</th></tr></thead><tbody>
    ${rows.map((r, i) => `<tr><td>${i + 1}. ${esc(botLabel(r.bot))}</td><td>${r.played}</td>
      <td>${r.wins}</td><td>${r.draws}</td><td>${r.losses}</td><td class="win">${r.points}</td>
      <td>${r.averageScore.toFixed(1)}</td><td style="text-align:left" class="mut">${esc(r.bot.blurb)}</td></tr>`).join('')}
    </tbody></table></div>`;
}

// ---- Version comparison ----
const compare = { x: 'taktik1', y: 'taktik2' };
function compareRender() {
  const opponents = ['sprint', 'marge', 'zufall'];
  const seeds = [11, 42, 99];
  const { rows, changedOrders, totalDiff } = compareVersions(compare.x, compare.y, opponents, seeds);
  const nameX = botLabel(botById(compare.x)), nameY = botLabel(botById(compare.y));
  $('#tab-compare').innerHTML = `<div class="panel">
    <h2>Version comparison — same opponents, same seeds</h2>
    <div class="controls">
      <label>Version X<select id="c-x">${botOptions(compare.x)}</select></label>
      <label>Version Y<select id="c-y">${botOptions(compare.y)}</select></label>
    </div>
    <p class="why">${esc(nameY)} vs ${esc(nameX)}: total score difference
      <b>${totalDiff >= 0 ? '+' : ''}${totalDiff}</b> over ${rows.length} duels
      (${changedOrders.length} orders changed outcome).</p>
    <table><thead><tr><th>Opponent</th><th>Seed</th><th>${esc(nameX)}</th><th>${esc(nameY)}</th>
      <th>Difference (Y − X)</th></tr></thead><tbody>
    ${rows.map((r) => `<tr><td>${esc(r.opponent)}</td><td>${r.seed}</td><td>${r.scoreX} (opp ${r.againstX})</td>
      <td>${r.scoreY} (opp ${r.againstY})</td><td class="win">${r.diff >= 0 ? '+' : ''}${r.diff}</td></tr>`).join('')}
    </tbody></table>
    <h3>Orders where the result changed (first 14)</h3>
    <table><thead><tr><th>Opponent</th><th>Seed</th><th>Half</th><th>Order</th><th>Size</th><th>Ceiling</th><th>Change</th></tr></thead><tbody>
    ${changedOrders.slice(0, 14).map((c) => `<tr><td>${esc(c.opponent)}</td><td>${c.seed}</td><td>${c.half}</td>
      <td>#${c.index + 1}</td><td>${c.size}</td><td>${c.ceiling}</td><td style="text-align:left">${esc(c.note)}</td></tr>`).join('')}
    </tbody></table></div>`;
  $('#c-x').onchange = (e) => { compare.x = e.target.value; compareRender(); };
  $('#c-y').onchange = (e) => { compare.y = e.target.value; compareRender(); };
}

// ---- Developer page: bot interface + duel-log JSON export / import ----
function devRender() {
  const log = playDuel(arena.seed, arena.botA, arena.botB);
  $('#tab-dev').innerHTML = `<div class="panel">
    <h2>Developer page</h2>
    <h3>Bot interface</h3>
    <p>A bot is a JavaScript function (or module exporting one) that receives the visible
    state and returns an integer bid, or <code>null</code> to pass. A bid is valid only above
    cost (3 points per capacity unit), at or below the ceiling, with enough capacity left.
    Lowest valid bid wins; equal bids go to the fixed seat priority.</p>
    <pre>// my-bot.js — add it to BOTS in game/src/engine.js
export const myBot = {
  id: 'my-bot', name: 'MyBot', version: '1.0',
  blurb: 'What it does, in one line.',
  bid(state) {
    // state: { order:{index,size,ceiling}, capacityLeft,
    //          opponentCapacityLeft, ordersLeft, score,
    //          opponentScore, seat, history }
    const cost = state.order.size * 3;
    if (state.capacityLeft &lt; state.order.size) return null;
    return Math.min(state.order.ceiling, cost + 2);
  },
};</pre>
    <h3>Export a full duel log (JSON)</h3>
    <p class="mut">Current arena duel: seed ${log.seed}, hash ${log.hash}.</p>
    <textarea id="d-export" readonly>${esc(exportDuelLog(log))}</textarea>
    <p><button class="act" id="d-download">Download duel log JSON</button></p>
    <h3>Import a duel log</h3>
    <textarea id="d-import" placeholder="Paste a botarena-duel/1 JSON log here"></textarea>
    <p><button class="act" id="d-import-btn">Import and verify by replay</button>
    <span id="d-msg" class="mut"></span></p>
  </div>`;
  $('#d-download').onclick = () => {
    const blob = new Blob([exportDuelLog(log)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `botarena-duel-seed${log.seed}-${log.hash}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
  };
  $('#d-import-btn').onclick = () => {
    try {
      const imported = importDuelLog($('#d-import').value);
      replay.seed = imported.seed; replay.botA = imported.botA.id; replay.botB = imported.botB.id;
      $('#d-msg').textContent = `Verified: replay reproduces hash ${imported.hash}. Open the Replay tab.`;
      replayRender();
    } catch (err) { $('#d-msg').textContent = 'Import failed: ' + err.message; }
  };
}

// ---- Tabs + screenshot modes (?shot=arena|replay|league|compare) ----
function showTab(name) {
  document.querySelectorAll('#tabs button').forEach((b) => b.classList.toggle('on', b.dataset.tab === name));
  ['arena', 'replay', 'league', 'compare', 'dev'].forEach((t) => { $('#tab-' + t).hidden = t !== name; });
}
document.querySelectorAll('#tabs button').forEach((b) => { b.onclick = () => showTab(b.dataset.tab); });
arena.step = params.get('shot') === 'arena' ? 23 : 0;
arenaRender(); replayRender(); leagueRender(); compareRender(); devRender();
showTab(params.get('shot') || 'arena');
