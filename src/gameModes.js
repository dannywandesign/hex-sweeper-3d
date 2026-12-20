import { hexKey } from './hex.js';

export const MAX_CROSSFIRE_PLAYERS = 6;
export const BATTLE_ROUND_MS = 6000;
export const BATTLE_SUDDEN_DEATH_MS = 5000;
export const BATTLE_IMMUNITY_MS = 2800;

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
    desc: 'Opposite hexagon corners (max 6 players), unique mazes for each player, live visible moves, and head-to-head Hex Clash battles on shared tiles!',
  },
};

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
 * Returns the 6 corner Start -> Opposite Exit pairs for a pointy-top hex grid of given radius.
 * Pairing order guarantees:
 *  - 2 players: opposite corners West <-> East
 *  - 3 players: P1 & P2 opposite (West <-> East), P3 at NW corner -> SE corner
 *  - 4 players: P1 <-> P2 opposite, P3 <-> P4 opposite
 *  - 5-6 players: fills remaining NE <-> SW opposite pair (max 6 corners)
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
  // Large odd prime stride ensures every player gets a completely different solvable mine layout
  const mixed = (Math.imul(s ^ (idx + 1) * 2654435761, 2246822519) + idx * 97531) >>> 0;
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
 * Battles NEVER initiate on either combatant's Start or Exit hexagon tile.
 */
export function isBattleSafeTile(cellKey, assignA, assignB) {
  if (!cellKey) return true;
  if (assignA && (cellKey === assignA.startKey || cellKey === assignA.goalKey)) return true;
  if (assignB && (cellKey === assignB.startKey || cellKey === assignB.goalKey)) return true;
  return false;
}

/**
 * Resolves a single Hex Clash battle round deterministically.
 * - Valid moves: 'strike' | 'shield' | 'surge' (null if timed out).
 * - Round 1 identical moves -> { status: 'tie', nextRound: 2 } (Sudden Death!).
 * - Round 2+ identical moves -> faster lock-in time wins (guaranteed winner & loser!).
 * - Single timeout -> the player who chose wins.
 * - Double timeout -> deterministic tiebreak (guaranteed winner & loser!).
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
  const validA = MOVE_MAP.has(moveA) ? moveA : null;
  const validB = MOVE_MAP.has(moveB) ? moveB : null;

  if (validA && !validB) {
    return {
      status: 'resolved',
      winnerId: playerA,
      loserId: playerB,
      moveA: validA,
      moveB: null,
      reason: 'timeout',
    };
  }
  if (!validA && validB) {
    return {
      status: 'resolved',
      winnerId: playerB,
      loserId: playerA,
      moveA: null,
      moveB: validB,
      reason: 'timeout',
    };
  }
  if (!validA && !validB) {
    const aWins = (Math.abs(Math.floor(tieBreakSeed)) % 2) === 0;
    return {
      status: 'resolved',
      winnerId: aWins ? playerA : playerB,
      loserId: aWins ? playerB : playerA,
      moveA: null,
      moveB: null,
      reason: 'double-timeout',
    };
  }

  if (validA === validB) {
    if (round < 2) {
      return {
        status: 'tie',
        nextRound: round + 1,
        moveA: validA,
        moveB: validB,
      };
    }
    // Sudden death tie-break: faster reaction time wins!
    const tA = Number.isFinite(elapsedA) ? elapsedA : Infinity;
    const tB = Number.isFinite(elapsedB) ? elapsedB : Infinity;
    const aWins =
      tA !== tB ? tA < tB : (Math.abs(Math.floor(tieBreakSeed)) % 2) === 0;
    return {
      status: 'resolved',
      winnerId: aWins ? playerA : playerB,
      loserId: aWins ? playerB : playerA,
      moveA: validA,
      moveB: validB,
      reason: 'speed',
    };
  }

  const mA = MOVE_MAP.get(validA);
  const aWins = mA.beats === validB;
  return {
    status: 'resolved',
    winnerId: aWins ? playerA : playerB,
    loserId: aWins ? playerB : playerA,
    moveA: validA,
    moveB: validB,
    reason: 'clash',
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
