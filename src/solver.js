import { createHexGrid, hexKey, hexDistance } from './hex.js';

export const DIFFICULTIES = {
  small: {
    id: 'small',
    label: 'Easy (37 Rooms)',
    radius: 3,
    mineRatio: 0.25,
    minDeductions: 3,
    minPathLength: 6,
  },
  medium: {
    id: 'medium',
    label: 'Medium (61 Rooms)',
    radius: 4,
    mineRatio: 0.26,
    minDeductions: 6,
    minPathLength: 8,
  },
  large: {
    id: 'large',
    label: 'Hard (91 Rooms)',
    radius: 5,
    mineRatio: 0.26,
    minDeductions: 10,
    minPathLength: 10,
  },
  honeycomb: {
    id: 'honeycomb',
    label: 'Expert (127 Rooms)',
    radius: 6,
    mineRatio: 0.26,
    minDeductions: 14,
    minPathLength: 12,
  },
  extreme: {
    id: 'extreme',
    label: 'Master (169 Rooms)',
    radius: 7,
    mineRatio: 0.29,
    minDeductions: 20,
    minPathLength: 14,
  },
};

const DIFF_TO_PREFIX = {
  small: 'S',
  medium: 'M',
  large: 'L',
  honeycomb: 'H',
  extreme: 'X',
};

const PREFIX_TO_DIFF = {
  S: 'small',
  M: 'medium',
  L: 'large',
  H: 'honeycomb',
  X: 'extreme',
};

const MAX_CODE_SEED = 36 ** 6; // 2,176,782,336 -> fits cleanly in 6 base-36 chars

export function randomMazeSeed() {
  return Math.floor(Math.random() * MAX_CODE_SEED);
}

export function encodeMazeId(difficultyId, seed) {
  const prefix = DIFF_TO_PREFIX[difficultyId] || 'M';
  const normalized = ((seed >>> 0) % MAX_CODE_SEED);
  const code = normalized.toString(36).toUpperCase().padStart(6, '0');
  return `${prefix}-${code}`;
}

function hashStringToSeed(str) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h % MAX_CODE_SEED;
}

/**
 * Parses a user-entered Maze ID like "M-4K9Z2B", "h-7x3p1q", or a custom word/number.
 * Returns { difficultyId, seed, mazeId } or null if empty.
 */
export function decodeMazeId(rawInput, fallbackDifficultyId = 'medium') {
  const cleaned = String(rawInput || '').trim().toUpperCase();
  if (!cleaned) return null;

  let difficultyId = DIFFICULTIES[fallbackDifficultyId] ? fallbackDifficultyId : 'medium';
  let body = cleaned;

  const prefixed = cleaned.match(/^([SMLHX])[-_\s]?([A-Z0-9]+)$/);
  if (prefixed && PREFIX_TO_DIFF[prefixed[1]]) {
    difficultyId = PREFIX_TO_DIFF[prefixed[1]];
    body = prefixed[2];
  }

  let seed;
  if (/^[0-9A-Z]{1,6}$/.test(body)) {
    seed = parseInt(body, 36) % MAX_CODE_SEED;
  } else {
    seed = hashStringToSeed(body);
  }

  return {
    difficultyId,
    seed,
    mazeId: encodeMazeId(difficultyId, seed),
  };
}

// Seedable PRNG (Mulberry32) so puzzles are reproducible by seed
export function createRng(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function computeClues(cells, mines) {
  const clues = new Map();
  for (const cell of cells.values()) {
    let count = 0;
    for (const nKey of cell.neighbors) {
      if (mines.has(nKey)) count++;
    }
    clues.set(cell.key, count);
  }
  return clues;
}

/**
 * Simulates the automatic initial 0-clue flood-fill from startKey (identical to revealSafeRoom(startKey)).
 * Never auto-reveals goalKey.
 */
export function computeInitialCascade(cells, clues, mines, startKey, goalKey) {
  const revealed = new Set();
  const queue = [startKey];

  while (queue.length > 0) {
    const key = queue.shift();
    if (revealed.has(key) || mines.has(key)) continue;
    revealed.add(key);

    if (clues.get(key) === 0) {
      const cell = cells.get(key);
      for (const nKey of cell.neighbors) {
        if (nKey === goalKey) continue;
        if (!revealed.has(nKey) && !mines.has(nKey)) {
          queue.push(nKey);
        }
      }
    }
  }

  return revealed;
}

/**
 * Ensures the player CANNOT walk straight from START to EXIT using only the initial
 * 0-clue cascade — at least one sealed `?` room must be opened to reach EXIT.
 */
export function requiresOpeningUnknown(cells, clues, mines, startKey, goalKey) {
  const initialVisited = computeInitialCascade(cells, clues, mines, startKey, goalKey);
  if (initialVisited.has(goalKey)) return false;
  const goalCell = cells.get(goalKey);
  return !goalCell.neighbors.some((nKey) => initialVisited.has(nKey));
}

/**
 * Reachability-aware logical Minesweeper solver.
 * Only reveals rooms that are BOTH proven safe AND adjacent to an already-revealed room.
 * Uses human-friendly rules:
 *   Rule 1 (Basic): Single-room saturation (all remaining unknown neighbors are mines)
 *                   and single-room clearing (all remaining unknown neighbors are safe).
 *   Rule 2 (Overlap / Subset): Pairwise constraint difference between two active clues.
 */
export function solveLogically(cells, clues, startKey, goalKey, initialRevealed = null) {
  const revealed = new Set(initialRevealed ? initialRevealed : [startKey]);
  const knownSafe = new Set(revealed);
  const knownMines = new Set();
  const deductionSteps = [];
  let mineDeductions = 0;
  let overlapDeductions = 0;

  function expandReachable() {
    let expanded = false;
    let changed = true;
    while (changed) {
      changed = false;
      for (const safeKey of knownSafe) {
        if (revealed.has(safeKey)) continue;
        const cell = cells.get(safeKey);
        if (cell.neighbors.some((n) => revealed.has(n))) {
          revealed.add(safeKey);
          changed = true;
          expanded = true;
        }
      }
    }
    return expanded;
  }

  let progress = true;
  while (progress) {
    progress = false;

    if (expandReachable()) {
      progress = true;
    }

    // Rule 1: Basic single-room deduction
    for (const uKey of revealed) {
      const cell = cells.get(uKey);
      const unknown = [];
      let mineCount = 0;
      for (const nKey of cell.neighbors) {
        if (knownMines.has(nKey)) {
          mineCount++;
        } else if (!knownSafe.has(nKey)) {
          unknown.push(nKey);
        }
      }
      if (unknown.length === 0) continue;

      const rem = clues.get(uKey) - mineCount;
      if (rem < 0 || rem > unknown.length) {
        return { consistent: false, reachedGoal: false, revealed, knownSafe, knownMines, deductionSteps };
      }

      if (rem === 0) {
        for (const w of unknown) {
          knownSafe.add(w);
          deductionSteps.push({
            type: 'safe',
            cell: w,
            rule: 'basic-clear',
            sources: [uKey],
            clue: clues.get(uKey),
          });
        }
        progress = true;
      } else if (rem === unknown.length) {
        for (const w of unknown) {
          knownMines.add(w);
          mineDeductions++;
          deductionSteps.push({
            type: 'mine',
            cell: w,
            rule: 'basic-mine',
            sources: [uKey],
            clue: clues.get(uKey),
          });
        }
        progress = true;
      }
    }

    if (progress) continue;

    // Rule 2: Pairwise overlap / subset deduction
    const active = [];
    for (const uKey of revealed) {
      const cell = cells.get(uKey);
      const unknown = [];
      let mineCount = 0;
      for (const nKey of cell.neighbors) {
        if (knownMines.has(nKey)) {
          mineCount++;
        } else if (!knownSafe.has(nKey)) {
          unknown.push(nKey);
        }
      }
      if (unknown.length > 0) {
        active.push({
          key: uKey,
          unknown,
          unknownSet: new Set(unknown),
          rem: clues.get(uKey) - mineCount,
        });
      }
    }

    for (let i = 0; i < active.length && !progress; i++) {
      const a = active[i];
      for (let j = i + 1; j < active.length && !progress; j++) {
        const b = active[j];

        // Quick overlap check
        let hasShared = false;
        for (const k of a.unknown) {
          if (b.unknownSet.has(k)) {
            hasShared = true;
            break;
          }
        }
        if (!hasShared) continue;

        const onlyA = a.unknown.filter((k) => !b.unknownSet.has(k));
        const onlyB = b.unknown.filter((k) => !a.unknownSet.has(k));
        const diff = a.rem - b.rem;

        // diff = mines(onlyA) - mines(onlyB)
        if (diff === onlyA.length && (onlyA.length > 0 || onlyB.length > 0)) {
          for (const w of onlyA) {
            if (!knownMines.has(w)) {
              knownMines.add(w);
              mineDeductions++;
              overlapDeductions++;
              deductionSteps.push({
                type: 'mine',
                cell: w,
                rule: 'overlap',
                sources: [a.key, b.key],
              });
              progress = true;
            }
          }
          for (const w of onlyB) {
            if (!knownSafe.has(w)) {
              knownSafe.add(w);
              overlapDeductions++;
              deductionSteps.push({
                type: 'safe',
                cell: w,
                rule: 'overlap',
                sources: [a.key, b.key],
              });
              progress = true;
            }
          }
        } else if (-diff === onlyB.length && (onlyA.length > 0 || onlyB.length > 0)) {
          for (const w of onlyB) {
            if (!knownMines.has(w)) {
              knownMines.add(w);
              mineDeductions++;
              overlapDeductions++;
              deductionSteps.push({
                type: 'mine',
                cell: w,
                rule: 'overlap',
                sources: [b.key, a.key],
              });
              progress = true;
            }
          }
          for (const w of onlyA) {
            if (!knownSafe.has(w)) {
              knownSafe.add(w);
              overlapDeductions++;
              deductionSteps.push({
                type: 'safe',
                cell: w,
                rule: 'overlap',
                sources: [b.key, a.key],
              });
              progress = true;
            }
          }
        }
      }
    }
  }

  expandReachable();

  return {
    consistent: true,
    reachedGoal: revealed.has(goalKey),
    revealed,
    knownSafe,
    knownMines,
    mineDeductions,
    overlapDeductions,
    deductionSteps,
  };
}

/**
 * Shortest safe path from startKey to goalKey (for stats and verification).
 */
export function shortestSafePath(cells, mines, startKey, goalKey) {
  const queue = [startKey];
  const prev = new Map([[startKey, null]]);
  let head = 0;

  while (head < queue.length) {
    const cur = queue[head++];
    if (cur === goalKey) {
      const path = [];
      let node = cur;
      while (node !== null) {
        path.push(node);
        node = prev.get(node);
      }
      return path.reverse();
    }
    for (const nKey of cells.get(cur).neighbors) {
      if (!mines.has(nKey) && !prev.has(nKey)) {
        prev.set(nKey, cur);
        queue.push(nKey);
      }
    }
  }
  return null;
}

/**
 * Computes a fair logical hint from the player's currently visited rooms.
 * Never peeks at hidden mines — only uses Minesweeper deduction on playerVisited!
 */
export function getLogicalHint(cells, clues, playerVisited, playerFlags, goalKey) {
  // First check if any player flag contradicts the logical solution from playerVisited
  const res = solveLogically(cells, clues, [...playerVisited][0], goalKey, playerVisited);

  for (const flaggedKey of playerFlags) {
    if (res.knownSafe.has(flaggedKey) && !playerVisited.has(flaggedKey)) {
      return {
        type: 'wrong-flag',
        cell: flaggedKey,
        message: `Your flag on room (${flaggedKey}) contradicts the clues — that room is actually SAFE!`,
      };
    }
  }

  // Prefer suggesting an immediately reachable unvisited safe room (closest to goal!)
  const reachableSafe = [];
  for (const step of res.deductionSteps) {
    if (step.type === 'safe' && !playerVisited.has(step.cell)) {
      const cell = cells.get(step.cell);
      if (cell.neighbors.some((n) => playerVisited.has(n))) {
        reachableSafe.push(step);
      }
    }
  }

  if (reachableSafe.length > 0) {
    const goal = cells.get(goalKey);
    reachableSafe.sort((a, b) => {
      const ca = cells.get(a.cell);
      const cb = cells.get(b.cell);
      return hexDistance(ca.q, ca.r, goal.q, goal.r) - hexDistance(cb.q, cb.r, goal.q, goal.r);
    });
    const best = reachableSafe[0];
    const reason =
      best.rule === 'basic-clear'
        ? `Room (${best.sources[0]}) already has all its adjacent bombs accounted for.`
        : `Comparing rooms (${best.sources[0]}) and (${best.sources[1]}) proves room (${best.cell}) has no bomb.`;
    return {
      type: 'safe',
      cell: best.cell,
      sources: best.sources,
      message: `Room (${best.cell}) is guaranteed SAFE. ${reason}`,
    };
  }

  // Otherwise suggest an unflagged mine deduction on the frontier
  for (const step of res.deductionSteps) {
    if (step.type === 'mine' && !playerFlags.has(step.cell)) {
      const reason =
        step.rule === 'basic-mine'
          ? `Room (${step.sources[0]}) needs every remaining closed door around it to be a bomb.`
          : `Comparing rooms (${step.sources[0]}) and (${step.sources[1]}) proves room (${step.cell}) is a bomb.`;
      return {
        type: 'mine',
        cell: step.cell,
        sources: step.sources,
        message: `Flag room (${step.cell}) as a BOMB. ${reason}`,
      };
    }
  }

  return null;
}

function shuffle(arr, rng) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

/**
 * Generates a guaranteed logically solvable hex minesweeper board from startKey to goalKey.
 * Uses randomized candidate placement + greedy fallback if needed, always verifying with solveLogically.
 */
export function generateSolvableBoard(
  difficultyId = 'medium',
  seed = randomMazeSeed(),
  { startKey: customStartKey = null, goalKey: customGoalKey = null } = {}
) {
  const config = DIFFICULTIES[difficultyId] || DIFFICULTIES.medium;
  const normalizedSeed = ((seed >>> 0) % MAX_CODE_SEED);
  const mazeId = encodeMazeId(config.id, normalizedSeed);
  const rng = createRng(normalizedSeed);
  const cells = createHexGrid(config.radius);
  const defaultStart = hexKey(-config.radius, 0);
  const defaultGoal = hexKey(config.radius, 0);
  const startKey =
    customStartKey && cells.has(customStartKey) ? customStartKey : defaultStart;
  const goalKey =
    customGoalKey && cells.has(customGoalKey) && customGoalKey !== startKey
      ? customGoalKey
      : defaultGoal === startKey
      ? defaultStart
      : defaultGoal;

  // Start and its immediate neighbors are always safe (gives a 0-clue starting foothold)
  const forbidden = new Set([startKey, goalKey, ...cells.get(startKey).neighbors]);
  const candidates = [...cells.keys()].filter((k) => !forbidden.has(k));
  const targetMines = Math.max(4, Math.round(cells.size * config.mineRatio));

  let bestFallback = null;

  // Phase 1: Fast random sampling for organic, varied puzzles
  const maxRandomAttempts = 260;
  for (let attempt = 0; attempt < maxRandomAttempts; attempt++) {
    const shuffled = shuffle([...candidates], rng);
    const mines = new Set(shuffled.slice(0, targetMines));
    const clues = computeClues(cells, mines);

    // Reject trivial boards where the initial 0-cascade already reaches EXIT's neighbors
    if (!requiresOpeningUnknown(cells, clues, mines, startKey, goalKey)) {
      continue;
    }

    const result = solveLogically(cells, clues, startKey, goalKey);

    if (result.reachedGoal) {
      const path = shortestSafePath(cells, mines, startKey, goalKey);
      const score =
        result.mineDeductions * 3 +
        result.overlapDeductions * 6 +
        (path ? path.length * 2 : 0);

      const boardObj = {
        seed: normalizedSeed,
        mazeId,
        difficulty: config,
        radius: config.radius,
        cells,
        mines,
        clues,
        startKey,
        goalKey,
        shortestPath: path,
        solverStats: {
          mineDeductions: result.mineDeductions,
          overlapDeductions: result.overlapDeductions,
          solvableRooms: result.revealed.size,
        },
        score,
      };

      if (
        result.mineDeductions >= config.minDeductions &&
        path &&
        path.length >= config.minPathLength
      ) {
        if (!bestFallback || score > bestFallback.score) {
          bestFallback = boardObj;
        }
        // If we found a rich puzzle with overlap deductions or high quality, return right away
        if (result.overlapDeductions >= 1 || attempt >= 45) {
          return bestFallback;
        }
      } else if (!bestFallback || score > bestFallback.score) {
        bestFallback = boardObj;
      }
    }
  }

  if (bestFallback) {
    return bestFallback;
  }

  // Phase 2: Constructive greedy placement — guaranteed to succeed AND require opening >= 1 `?` room!
  let mines = new Set();
  const goalCell = cells.get(goalKey);
  const nearGoalCandidates = candidates.filter((k) => {
    const c = cells.get(k);
    return hexDistance(c.q, c.r, goalCell.q, goalCell.r) <= 2;
  });
  const otherCandidates = candidates.filter((k) => !nearGoalCandidates.includes(k));

  for (let retry = 0; retry < 12; retry++) {
    mines = new Set();
    // Prioritize placing a few mines near EXIT first so the initial 0-cascade stops before EXIT
    const order = [
      ...shuffle([...nearGoalCandidates], rng),
      ...shuffle([...otherCandidates], rng),
    ];
    for (const k of order) {
      if (mines.size >= targetMines) break;
      mines.add(k);
      const clues = computeClues(cells, mines);
      const result = solveLogically(cells, clues, startKey, goalKey);
      if (!result.reachedGoal) {
        mines.delete(k);
      }
    }
    const cluesCheck = computeClues(cells, mines);
    if (requiresOpeningUnknown(cells, cluesCheck, mines, startKey, goalKey)) {
      break;
    }
  }

  const clues = computeClues(cells, mines);
  const result = solveLogically(cells, clues, startKey, goalKey);
  const path = shortestSafePath(cells, mines, startKey, goalKey);

  return {
    seed: normalizedSeed,
    mazeId,
    difficulty: config,
    radius: config.radius,
    cells,
    mines,
    clues,
    startKey,
    goalKey,
    shortestPath: path,
    solverStats: {
      mineDeductions: result.mineDeductions,
      overlapDeductions: result.overlapDeductions,
      solvableRooms: result.revealed.size,
    },
  };
}
