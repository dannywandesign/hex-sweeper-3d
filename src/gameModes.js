import { hexKey } from './hex.js';

export const MAX_CROSSFIRE_PLAYERS = 6;
export const MAX_DISPLAY_NAME_LENGTH = 12;
export const BATTLE_ROUND_MS = 6000;
export const BATTLE_SUDDEN_DEATH_MS = 5000;
export const BATTLE_IMMUNITY_MS = 3000;
export const CROSSFIRE_ALLOWED_DIFFICULTIES = ['large', 'honeycomb', 'extreme'];
export const CROSSFIRE_DISTINCT_COLORS = [
  '#0ea5e9',
  '#f43f5e',
  '#f59e0b',
  '#10b981',
  '#a855f7',
  '#fb923c',
];

export const GAME_MODES = {
  classic: {
    id: 'classic',
    label: 'Classic Race',
    shortLabel: 'Classic',
    desc: 'All players share the exact same maze from START to EXIT. Opponents stay hidden so nobody can copy paths.',
  },
  crossfire: {
    id: 'crossfire',
    label: 'Crossfire Duel',
    shortLabel: 'Crossfire',
    desc: 'Opposite hexagon corners (max 6 players, Hard / Expert / Master boards), unique mazes for each player, live visible moves, and 2–6 player Hex Clash battles on shared tiles!',
  },
};

/**
 * Enforces minimum board size for Crossfire Duel (Hard / Expert / Master only — Easy & Medium are too small).
 */
export function sanitizeDifficultyForMode(difficultyId, gameMode = 'classic') {
  const valid = difficultyId || 'medium';
  if (gameMode === 'crossfire' && !CROSSFIRE_ALLOWED_DIFFICULTIES.includes(valid)) {
    return 'large';
  }
  return valid;
}

/**
 * Guarantees every player in Crossfire Duel receives a visually distinct signature color
 * so players can tell who's who immediately even if two people picked the same Profile color.
 */
export function assignDistinctCrossfireColors(orderedPlayerIds, preferredColorsById = {}) {
  const result = {};
  const used = new Set();
  const ids = [...new Set(orderedPlayerIds || [])].filter(Boolean);

  for (const id of ids) {
    const rawPref = String(preferredColorsById[id] || '').trim().toLowerCase();
    if (rawPref && !used.has(rawPref)) {
      result[id] = rawPref;
      used.add(rawPref);
    } else {
      const nextColor =
        CROSSFIRE_DISTINCT_COLORS.find((c) => !used.has(c.toLowerCase())) ||
        CROSSFIRE_DISTINCT_COLORS[used.size % CROSSFIRE_DISTINCT_COLORS.length];
      result[id] = nextColor;
      used.add(nextColor.toLowerCase());
    }
  }
  return result;
}

export const BATTLE_MOVES = [
  {
    id: 'strike',
    icon: '⚔️',
    label: 'Strike',
    beats: 'surge',
    hint: 'Beats ⚡ Surge',
    keyHint: '1',
  },
  {
    id: 'shield',
    icon: '🛡️',
    label: 'Shield',
    beats: 'strike',
    hint: 'Beats ⚔️ Strike',
    keyHint: '2',
  },
  {
    id: 'surge',
    icon: '⚡',
    label: 'Surge',
    beats: 'shield',
    hint: 'Beats 🛡️ Shield',
    keyHint: '3',
  },
];

const MOVE_MAP = new Map(BATTLE_MOVES.map((m) => [m.id, m]));

export function getBattleMove(moveId) {
  return MOVE_MAP.get(moveId) || null;
}

/**
 * Normalizes and enforces the maximum Profile display name length (12 chars).
 */
export function clampDisplayName(raw, fallback = 'Player') {
  const clean = String(raw ?? '').trim().slice(0, MAX_DISPLAY_NAME_LENGTH);
  return clean || fallback;
}

/**
 * Returns the 6 corner Start -> Opposite Exit pairs for a pointy-top hex grid of given radius.
 */
export function getCrossfireCornerPairs(radius) {
  const r = Math.max(1, Math.floor(Number(radius) || 4));
  return [
    { slot: 0, startKey: hexKey(-r, 0), goalKey: hexKey(r, 0), cornerName: 'West' },
    { slot: 1, startKey: hexKey(r, 0), goalKey: hexKey(-r, 0), cornerName: 'East' },
    { slot: 2, startKey: hexKey(0, -r), goalKey: hexKey(0, r), cornerName: 'North-West' },
    { slot: 3, startKey: hexKey(0, r), goalKey: hexKey(0, -r), cornerName: 'South-East' },
    { slot: 4, startKey: hexKey(r, -r), goalKey: hexKey(-r, r), cornerName: 'North-East' },
    { slot: 5, startKey: hexKey(-r, r), goalKey: hexKey(r, -r), cornerName: 'South-West' },
  ];
}

const MAX_CODE_SEED = 36 ** 6;

export function derivePlayerMazeSeed(baseSeed, slotIndex) {
  const s = (Number(baseSeed) || 1) >>> 0;
  const idx = (Number(slotIndex) || 0) >>> 0;
  const mixed = (Math.imul(s ^ ((idx + 1) * 2654435761), 2246822519) + idx * 97531) >>> 0;
  return mixed % MAX_CODE_SEED;
}

/**
 * Deterministically assigns up to 6 players to opposite corner Start -> Exit pairs
 * with distinct maze seeds per player.
 */
export function assignCrossfireCorners(playerIds, radius, baseSeed) {
  const unique = [...new Set(playerIds || [])].filter(Boolean).slice(0, MAX_CROSSFIRE_PLAYERS);
  const pairs = getCrossfireCornerPairs(radius);
  const assignments = {};

  unique.forEach((playerId, index) => {
    const pair = pairs[index];
    assignments[playerId] = {
      playerId,
      slot: pair.slot,
      cornerName: pair.cornerName,
      startKey: pair.startKey,
      goalKey: pair.goalKey,
      playerSeed: derivePlayerMazeSeed(baseSeed, index),
    };
  });

  return assignments;
}

/**
 * Battles NEVER initiate on any participating player's Start or Exit hexagon tile.
 */
export function isBattleSafeTile(cellKey, assignA, assignB) {
  if (!cellKey) return true;
  if (Array.isArray(assignA)) {
    return assignA.some((a) => a && (cellKey === a.startKey || cellKey === a.goalKey));
  }
  if (assignA && (cellKey === assignA.startKey || cellKey === assignA.goalKey)) return true;
  if (assignB && (cellKey === assignB.startKey || cellKey === assignB.goalKey)) return true;
  return false;
}

function pickFastestWinner(contenders, picks, tieBreakSeed = 0) {
  const sorted = [...contenders].sort((a, b) => {
    const tA = Number.isFinite(picks[a]?.elapsedMs) ? picks[a].elapsedMs : Infinity;
    const tB = Number.isFinite(picks[b]?.elapsedMs) ? picks[b].elapsedMs : Infinity;
    if (tA !== tB) return tA - tB;
    return String(a).localeCompare(String(b));
  });
  const bestTime = Number.isFinite(picks[sorted[0]]?.elapsedMs)
    ? picks[sorted[0]].elapsedMs
    : Infinity;
  const tiedBest = sorted.filter(
    (id) => (Number.isFinite(picks[id]?.elapsedMs) ? picks[id].elapsedMs : Infinity) === bestTime
  );
  if (tiedBest.length === 1) return tiedBest[0];
  return tiedBest[Math.abs(Math.floor(tieBreakSeed)) % tiedBest.length];
}

/**
 * Resolves a 2-way, 3-way, 4-way, 5-way, or 6-way Hex Clash battle round deterministically.
 * - `contenders`: array of active playerIds still alive in this round.
 * - `picks`: map/object of `{ [playerId]: { move: 'strike'|'shield'|'surge'|null, elapsedMs: number } }`.
 * - Eliminates timed-out players first; if 2 distinct moves appear, winning move survives and losing move is eliminated.
 * - If 2+ survivors remain (or 1 move / 3-way deadlock):
 *    - Round 1 -> advances surviving contenders to Round 2 (Sudden Death!).
 *    - Round 2+ -> fastest reaction time among surviving contenders wins outright!
 * - Always resolves to a SINGLE `winnerId` and `eliminatedIds` (so everyone else dies and goes back to START!).
 */
export function resolveMultiBattleRound({
  contenders,
  picks = {},
  round = 1,
  tieBreakSeed = 0,
}) {
  const active = [...new Set(contenders || [])].filter(Boolean);
  if (active.length === 0) {
    return { status: 'resolved', winnerId: null, eliminatedIds: [], movesByPlayer: {}, reason: 'empty' };
  }
  if (active.length === 1) {
    return {
      status: 'resolved',
      winnerId: active[0],
      eliminatedIds: [],
      movesByPlayer: { [active[0]]: MOVE_MAP.has(picks[active[0]]?.move) ? picks[active[0]].move : null },
      reason: 'forfeit',
    };
  }

  const movesByPlayer = {};
  const validPickers = [];
  const timedOut = [];

  for (const id of active) {
    const rawMove = picks[id]?.move;
    const valid = MOVE_MAP.has(rawMove) ? rawMove : null;
    movesByPlayer[id] = valid;
    if (valid) validPickers.push(id);
    else timedOut.push(id);
  }

  // Nobody picked -> deterministic single winner
  if (validPickers.length === 0) {
    const winnerId = active[Math.abs(Math.floor(tieBreakSeed)) % active.length];
    return {
      status: 'resolved',
      winnerId,
      eliminatedIds: active.filter((id) => id !== winnerId),
      movesByPlayer,
      reason: 'double-timeout',
    };
  }

  // Only 1 player picked -> instant timeout victory!
  if (validPickers.length === 1) {
    const winnerId = validPickers[0];
    return {
      status: 'resolved',
      winnerId,
      eliminatedIds: active.filter((id) => id !== winnerId),
      movesByPlayer,
      reason: 'timeout',
    };
  }

  // 2+ valid pickers: check distinct moves among valid pickers
  const distinctMoves = [...new Set(validPickers.map((id) => movesByPlayer[id]))];
  let survivors = validPickers;
  let roundEliminated = [...timedOut];

  if (distinctMoves.length === 2) {
    const [m1, m2] = distinctMoves;
    const winningMove = MOVE_MAP.get(m1).beats === m2 ? m1 : m2;
    survivors = validPickers.filter((id) => movesByPlayer[id] === winningMove);
    const moveLosers = validPickers.filter((id) => movesByPlayer[id] !== winningMove);
    roundEliminated = [...timedOut, ...moveLosers];

    if (survivors.length === 1) {
      return {
        status: 'resolved',
        winnerId: survivors[0],
        eliminatedIds: active.filter((id) => id !== survivors[0]),
        movesByPlayer,
        reason: 'clash',
      };
    }
  }

  // Still 2+ contenders tied (same move, 3-way deadlock, or multiple winners of the 2-move clash)
  if (round < 2) {
    return {
      status: 'next-round',
      nextRound: round + 1,
      survivors,
      eliminatedIds: roundEliminated,
      movesByPlayer,
      deadlock: distinctMoves.length === 3,
    };
  }

  // Round 2+ (Sudden Death): fastest reaction time among surviving contenders wins outright!
  const winnerId = pickFastestWinner(survivors, picks, tieBreakSeed);
  return {
    status: 'resolved',
    winnerId,
    eliminatedIds: active.filter((id) => id !== winnerId),
    movesByPlayer,
    reason: 'speed',
  };
}

/**
 * Convenience wrapper for 2-player clash resolution.
 */
export function resolveBattleRound({
  playerA,
  playerB,
  moveA = null,
  moveB = null,
  elapsedA = Infinity,
  elapsedB = Infinity,
  round = 1,
  tieBreakSeed = 0,
}) {
  const res = resolveMultiBattleRound({
    contenders: [playerA, playerB],
    picks: {
      [playerA]: { move: moveA, elapsedMs: elapsedA },
      [playerB]: { move: moveB, elapsedMs: elapsedB },
    },
    round,
    tieBreakSeed,
  });

  if (res.status === 'next-round') {
    return {
      status: 'tie',
      nextRound: res.nextRound,
      moveA: res.movesByPlayer[playerA],
      moveB: res.movesByPlayer[playerB],
    };
  }
  return {
    status: 'resolved',
    winnerId: res.winnerId,
    loserId: res.winnerId === playerA ? playerB : playerA,
    moveA: res.movesByPlayer[playerA],
    moveB: res.movesByPlayer[playerB],
    reason: res.reason,
  };
}

/**
 * Checks whether EVERY player currently in a multiplayer room has voted to rematch.
 * Works for 2, 3, 4, 5, or 6 players.
 */
export function checkRematchConsensus(allPlayerIds, votedIds) {
  const unique = [...new Set(allPlayerIds || [])].filter(Boolean);
  if (unique.length < 2) {
    return { ready: false, votedCount: 0, totalCount: unique.length };
  }
  const votedSet = votedIds instanceof Set ? votedIds : new Set(votedIds || []);
  let votedCount = 0;
  for (const id of unique) {
    if (votedSet.has(id)) votedCount++;
  }
  return {
    ready: votedCount === unique.length,
    votedCount,
    totalCount: unique.length,
  };
}
