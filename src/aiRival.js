import { hexDistance, shortestExploredPath } from './hex.js';
import { solveLogically } from './solver.js';

export const AI_LEVELS = {
  easy: {
    id: 'easy',
    label: 'Easy',
    thinkMinMs: 1450,
    thinkMaxMs: 2250,
    mistakeChance: 0.12,
    wanderChance: 0.38,
    jumpSpeed: 2.7,
  },
  medium: {
    id: 'medium',
    label: 'Medium',
    thinkMinMs: 820,
    thinkMaxMs: 1320,
    mistakeChance: 0.04,
    wanderChance: 0.14,
    jumpSpeed: 3.5,
  },
  hard: {
    id: 'hard',
    label: 'Hard',
    thinkMinMs: 360,
    thinkMaxMs: 620,
    mistakeChance: 0.0,
    wanderChance: 0.0,
    jumpSpeed: 4.5,
  },
};

/**
 * Genuine Minesweeper-deducing AI opponent with its own fog of war.
 * Uses only logical deduction on its own visited rooms (never cheats on Hard,
 * and occasionally makes realistic human-like mistakes on Easy/Medium).
 */
export class AiRival {
  constructor(board, levelId = 'medium') {
    this.board = board;
    this.level = AI_LEVELS[levelId] || AI_LEVELS.medium;
    this.visited = new Set();
    this.flags = new Set();
    this.currentKey = board.startKey;
    this.bombsHit = 0;

    // Initial safe 0-cascade from Start (same as human player)
    this._revealSafe(board.startKey);
  }

  _revealSafe(startKey) {
    const queue = [startKey];
    while (queue.length > 0) {
      const k = queue.shift();
      if (this.visited.has(k) || this.board.mines.has(k)) continue;
      this.visited.add(k);
      this.flags.delete(k);

      if (this.board.clues.get(k) === 0) {
        const cell = this.board.cells.get(k);
        for (const nKey of cell.neighbors) {
          if (nKey === this.board.goalKey) continue;
          if (!this.visited.has(nKey) && !this.board.mines.has(nKey)) {
            queue.push(nKey);
          }
        }
      }
    }
  }

  nextThinkDelayMs() {
    const { thinkMinMs, thinkMaxMs } = this.level;
    return thinkMinMs + Math.random() * (thinkMaxMs - thinkMinMs);
  }

  /**
   * Decides the next target room for the AI to jump to, returning
   * { path, targetKey, isBomb } or null if no move exists.
   */
  chooseNextMove() {
    const { cells, clues, goalKey } = this.board;

    // 1. Collect all unvisited frontier rooms
    const frontier = new Set();
    for (const vKey of this.visited) {
      for (const nKey of cells.get(vKey).neighbors) {
        if (!this.visited.has(nKey)) frontier.add(nKey);
      }
    }

    // If Goal is already on the frontier, jump straight to EXIT!
    if (frontier.has(goalKey)) {
      const path = shortestExploredPath(cells, this.visited, this.currentKey, goalKey);
      if (path) {
        return { path, targetKey: goalKey, isBomb: false };
      }
    }

    // 2. Run pure logical deduction strictly on AI's own visited clues
    const solved = solveLogically(cells, clues, this.board.startKey, goalKey, this.visited);
    for (const mKey of solved.knownMines) {
      this.flags.add(mKey);
    }

    const safeFrontier = [...frontier].filter(
      (k) => solved.knownSafe.has(k) && !this.flags.has(k)
    );
    const riskyFrontier = [...frontier].filter(
      (k) => !solved.knownSafe.has(k) && !this.flags.has(k)
    );

    let chosenKey = null;

    // Easy / Medium AI occasionally makes a hasty guess on an unflagged frontier room
    if (riskyFrontier.length > 0 && Math.random() < this.level.mistakeChance) {
      chosenKey = riskyFrontier[Math.floor(Math.random() * riskyFrontier.length)];
    } else if (safeFrontier.length > 0) {
      const goalCell = cells.get(goalKey);
      const curCell = cells.get(this.currentKey);

      // Score candidates by closeness to Goal + closeness to current AI position
      safeFrontier.sort((a, b) => {
        const ca = cells.get(a);
        const cb = cells.get(b);
        const scoreA =
          hexDistance(ca.q, ca.r, goalCell.q, goalCell.r) * 2.2 +
          hexDistance(ca.q, ca.r, curCell.q, curCell.r) * 0.45;
        const scoreB =
          hexDistance(cb.q, cb.r, goalCell.q, goalCell.r) * 2.2 +
          hexDistance(cb.q, cb.r, curCell.q, curCell.r) * 0.45;
        return scoreA - scoreB;
      });

      if (safeFrontier.length > 1 && Math.random() < this.level.wanderChance) {
        const pickIdx = Math.min(safeFrontier.length - 1, 1 + Math.floor(Math.random() * 2));
        chosenKey = safeFrontier[pickIdx];
      } else {
        chosenKey = safeFrontier[0];
      }
    } else if (riskyFrontier.length > 0) {
      // Fallback if all safe frontier cells were somehow blocked
      chosenKey = riskyFrontier[0];
    }

    if (!chosenKey) return null;

    const path = shortestExploredPath(cells, this.visited, this.currentKey, chosenKey);
    if (!path || path.length < 2) return null;

    return {
      path,
      targetKey: chosenKey,
      isBomb: this.board.mines.has(chosenKey),
    };
  }

  /**
   * Applies landing on `targetKey`. Returns 'win' | 'bomb' | 'safe'.
   */
  applyArrival(targetKey) {
    this.currentKey = targetKey;
    if (this.board.mines.has(targetKey)) {
      this.bombsHit++;
      this.flags.add(targetKey);
      return 'bomb';
    }
    this._revealSafe(targetKey);
    if (targetKey === this.board.goalKey) {
      return 'win';
    }
    return 'safe';
  }

  respawnAtStart() {
    this.currentKey = this.board.startKey;
  }

  /**
   * Syncs AI state to an active human player's explored rooms & current room
   * so Hard AI Auto-Pilot can seamlessly take over mid-game from any room.
   */
  syncFromPlayerState(visitedSet, currentKey) {
    this.visited = new Set(visitedSet);
    this.flags = new Set();
    this.currentKey = currentKey || this.board.startKey;
  }
}
