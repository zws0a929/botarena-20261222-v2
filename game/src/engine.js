// BotArena engine: deterministic sealed-bid delivery duels.
// A bot is a function bid(visibleState) -> integer bid, or null to pass.
// visibleState: { order:{index,size,ceiling}, capacityLeft, opponentCapacityLeft,
//                 ordersLeft, score, opponentScore, seat, history }
// The same seed and the same two bots always produce the same duel log.

export const ORDERS_PER_DUEL = 30;
export const START_CAPACITY = 24;
export const COST_PER_UNIT = 3;

export function seededRandom(seed) {
  let a = (seed >>> 0) || 1;
  return function next() {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function hashText(text) {
  let h1 = 0x811c9dc5, h2 = 0x01000193;
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 0x01000193) >>> 0;
    h2 = Math.imul(h2 + c, 0x85ebca6b) >>> 0;
    h2 = (h2 ^ (h2 >>> 13)) >>> 0;
  }
  return h1.toString(16).padStart(8, '0') + h2.toString(16).padStart(8, '0');
}

export function generateOrders(seed) {
  const rng = seededRandom(seed * 2654435761 >>> 0);
  const orders = [];
  for (let i = 0; i < ORDERS_PER_DUEL; i++) {
    const size = 1 + Math.floor(rng() * 5);
    const ceiling = 8 + Math.floor(rng() * 21);
    orders.push({ index: i, size, ceiling });
  }
  return orders;
}

export function orderCost(order) { return order.size * COST_PER_UNIT; }

export function isValidBid(bid, order, capacityLeft) {
  return Number.isInteger(bid) && bid > orderCost(order)
    && bid <= order.ceiling && capacityLeft >= order.size;
}

// ---- Built-in reference bots (all deterministic) ----

function clampBid(want, state) {
  const cost = orderCost(state.order);
  if (state.capacityLeft < state.order.size) return null;
  const bid = Math.min(state.order.ceiling, Math.max(cost + 1, Math.round(want)));
  return bid > cost ? bid : null;
}

export const BOTS = [
  {
    id: 'sprint', name: 'Sprint', version: '1.0',
    blurb: 'Bids just above cost to win volume.',
    bid(state) { return clampBid(orderCost(state.order) + 1, state); },
  },
  {
    id: 'marge', name: 'Marge', version: '1.0',
    blurb: 'Bids for margin: only plays when the ceiling leaves real profit.',
    bid(state) {
      const cost = orderCost(state.order);
      const headroom = state.order.ceiling - cost;
      if (headroom < 4) return null;
      return clampBid(cost + Math.ceil(headroom * 0.55), state);
    },
  },
  {
    id: 'taktik1', name: 'Taktik', version: '1.0',
    blurb: 'Adapts margin to remaining capacity and orders left.',
    bid(state) {
      const cost = orderCost(state.order);
      const scarcity = state.capacityLeft / Math.max(1, state.ordersLeft);
      const margin = scarcity < 0.8 ? 5 : scarcity < 1.6 ? 3 : 2;
      if (state.order.ceiling - cost < margin) return null;
      return clampBid(cost + margin, state);
    },
  },
  {
    id: 'taktik2', name: 'Taktik', version: '2.0',
    blurb: 'Taktik 2.0: prices scarcity, size and the score gap together.',
    bid(state) {
      const cost = orderCost(state.order);
      const headroom = state.order.ceiling - cost;
      if (headroom < 2) return null;
      const perOrder = state.capacityLeft / Math.max(1, state.ordersLeft);
      let margin = perOrder < 0.7 ? 6 : perOrder < 1.4 ? 4 : 2;
      if (state.order.size >= 4) margin += 1;
      if (state.score < state.opponentScore && state.ordersLeft <= 8) margin -= 1;
      if (state.opponentCapacityLeft < state.order.size) margin = headroom;
      margin = Math.max(1, Math.min(headroom, margin));
      return clampBid(cost + margin, state);
    },
  },
  {
    id: 'zufall', name: 'Zufall-fix', version: '1.0',
    blurb: 'Seeded pseudo-random bids, reproducible from the order index.',
    bid(state) {
      const cost = orderCost(state.order);
      const headroom = state.order.ceiling - cost;
      if (headroom < 1 || state.capacityLeft < state.order.size) return null;
      const rng = seededRandom(977 + state.order.index * 131 + state.seat * 17);
      if (rng() < 0.18) return null;
      return clampBid(cost + 1 + Math.floor(rng() * headroom), state);
    },
  },
  {
    id: 'sniper', name: 'Sniper', version: '1.0',
    blurb: 'Passes small orders, strikes only on large profitable ones.',
    bid(state) {
      const cost = orderCost(state.order);
      if (state.order.size < 3 && state.ordersLeft > 6) return null;
      if (state.order.ceiling - cost < 5) return null;
      return clampBid(cost + 2, state);
    },
  },
];

export function botById(id) { return BOTS.find((b) => b.id === id) || BOTS[0]; }
export function botLabel(bot) { return `${bot.name} ${bot.version}`; }

// ---- Playing a duel ----

export function explainOrder(entry, nameA, nameB) {
  const { bidA, bidB, winner } = entry;
  if (winner === null) {
    if (bidA === null && bidB === null) return 'Both bots passed or could not bid validly: nobody takes the order.';
    return 'No valid bid: nobody takes the order.';
  }
  const winName = winner === 'A' ? nameA : nameB;
  const loseBid = winner === 'A' ? bidB : bidA;
  if (loseBid === null) return `${winName} wins unopposed: the other bot passed or had no valid bid.`;
  if (bidA === bidB) return `Equal bids at ${bidA}: fixed seat priority gives the order to ${winName}.`;
  return `${winName} wins with the lower bid (${Math.min(bidA, bidB)} vs ${Math.max(bidA, bidB)}).`;
}

function playHalf(orders, botSeat0, botSeat1, half) {
  const cap = [START_CAPACITY, START_CAPACITY];
  const score = [0, 0];
  const history = [];
  const entries = [];
  orders.forEach((order, i) => {
    const bots = [botSeat0, botSeat1];
    const bids = bots.map((bot, seat) => {
      const state = {
        order, seat,
        capacityLeft: cap[seat], opponentCapacityLeft: cap[1 - seat],
        ordersLeft: orders.length - i,
        score: score[seat], opponentScore: score[1 - seat],
        history: history.slice(),
      };
      const raw = bot.bid(state);
      return isValidBid(raw, order, cap[seat]) ? raw : null;
    });
    let winnerSeat = null;
    if (bids[0] !== null && bids[1] !== null) winnerSeat = bids[0] <= bids[1] ? 0 : 1;
    else if (bids[0] !== null) winnerSeat = 0;
    else if (bids[1] !== null) winnerSeat = 1;
    let profit = 0;
    if (winnerSeat !== null) {
      profit = bids[winnerSeat] - orderCost(order);
      cap[winnerSeat] -= order.size;
      score[winnerSeat] += profit;
    }
    const entry = {
      half, index: order.index, size: order.size, ceiling: order.ceiling,
      cost: orderCost(order),
      bidSeat0: bids[0], bidSeat1: bids[1], winnerSeat, profit,
      capacityAfter: cap.slice(), scoreAfter: score.slice(),
    };
    entries.push(entry);
    history.push(entry);
  });
  return { entries, score, capacityLeft: cap };
}

export function playDuel(seed, botAId, botBId) {
  const botA = botById(botAId), botB = botById(botBId);
  const orders = generateOrders(seed);
  const half1 = playHalf(orders, botA, botB, 1);
  const half2 = playHalf(orders, botB, botA, 2);
  const totalA = half1.score[0] + half2.score[1];
  const totalB = half1.score[1] + half2.score[0];
  const log = {
    format: 'botarena-duel/1', seed,
    botA: { id: botA.id, name: botLabel(botA) },
    botB: { id: botB.id, name: botLabel(botB) },
    orders, half1: half1.entries, half2: half2.entries,
    totalA, totalB,
    winner: totalA > totalB ? 'A' : totalB > totalA ? 'B' : 'draw',
  };
  log.hash = hashDuelLog(log);
  return log;
}

export function hashDuelLog(log) {
  const core = JSON.stringify([log.seed, log.botA.id, log.botB.id,
    log.half1, log.half2, log.totalA, log.totalB]);
  return hashText(core);
}

// ---- Leaderboard, version comparison, log export / import ----

export function roundRobin(seed) {
  const table = new Map(BOTS.map((b) => [b.id, {
    bot: b, played: 0, wins: 0, draws: 0, losses: 0, points: 0, scoreSum: 0,
  }]));
  const duels = [];
  for (let i = 0; i < BOTS.length; i++) {
    for (let j = 0; j < BOTS.length; j++) {
      if (i === j) continue;
      const log = playDuel(seed + i * 100 + j, BOTS[i].id, BOTS[j].id);
      duels.push(log);
      const a = table.get(BOTS[i].id), b = table.get(BOTS[j].id);
      a.played++; b.played++;
      a.scoreSum += log.totalA; b.scoreSum += log.totalB;
      if (log.winner === 'A') { a.wins++; b.losses++; a.points += 3; }
      else if (log.winner === 'B') { b.wins++; a.losses++; b.points += 3; }
      else { a.draws++; b.draws++; a.points++; b.points++; }
    }
  }
  const rows = [...table.values()].map((r) => ({
    ...r, averageScore: r.played ? r.scoreSum / r.played : 0,
  })).sort((x, y) => y.points - x.points || y.averageScore - x.averageScore);
  return { seed, rows, duels };
}

export function compareVersions(botXId, botYId, opponentIds, seeds) {
  const rows = [];
  const changedOrders = [];
  for (const oppId of opponentIds) {
    for (const seed of seeds) {
      const x = playDuel(seed, botXId, oppId);
      const y = playDuel(seed, botYId, oppId);
      rows.push({
        opponent: botLabel(botById(oppId)), seed,
        scoreX: x.totalA, scoreY: y.totalA,
        againstX: x.totalB, againstY: y.totalB,
        diff: y.totalA - x.totalA,
      });
      const flat = (log) => [...log.half1, ...log.half2];
      flat(x).forEach((ex, k) => {
        const ey = flat(y)[k];
        const wx = ex.winnerSeat, wy = ey.winnerSeat;
        if (wx !== wy || ex.profit !== ey.profit) {
          changedOrders.push({
            opponent: botLabel(botById(oppId)), seed,
            half: ex.half, index: ex.index, size: ex.size, ceiling: ex.ceiling,
            note: `winner seat ${wx === null ? 'none' : wx} -> ${wy === null ? 'none' : wy}, profit ${ex.profit} -> ${ey.profit}`,
          });
        }
      });
    }
  }
  const totalDiff = rows.reduce((s, r) => s + r.diff, 0);
  return { rows, changedOrders, totalDiff };
}

export function exportDuelLog(log) {
  return JSON.stringify(log, null, 2);
}

export function importDuelLog(text) {
  const log = JSON.parse(text);
  if (!log || log.format !== 'botarena-duel/1') throw new Error('Not a botarena-duel/1 log.');
  if (!Array.isArray(log.half1) || !Array.isArray(log.half2)) throw new Error('Log is missing its halves.');
  const replayed = playDuel(log.seed, log.botA.id, log.botB.id);
  if (replayed.hash !== log.hash) throw new Error('Log hash does not match a fresh replay of its seed and bots.');
  return replayed;
}
