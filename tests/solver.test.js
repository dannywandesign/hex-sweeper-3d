import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createHexGrid,
  hexToWorld,
  worldToHex,
  oppositeDir,
  hexCorners,
  dirNormal,
  shortestExploredPath,
  distanceToExit,
  HEX_APOTHEM_WORLD,
} from '../src/hex.js';
import {
  DIFFICULTIES,
  generateSolvableBoard,
  solveLogically,
  getLogicalHint,
  encodeMazeId,
  decodeMazeId,
  computeInitialCascade,
  requiresOpeningUnknown,
} from '../src/solver.js';
import { AiRival } from '../src/aiRival.js';
import {
  TROLL_OPTIONS,
  TROLL_COOLDOWN_MS,
  resolveTrollTarget,
  getTrollById,
  checkRematchConsensus,
} from '../src/trolls.js';

test('hex grid size and round-trip world coordinates', () => {
  const expectedCounts = { 3: 37, 4: 61, 5: 91, 6: 127, 7: 169 };
  for (const [radiusStr, expected] of Object.entries(expectedCounts)) {
    const r = Number(radiusStr);
    const grid = createHexGrid(r);
    assert.equal(grid.size, expected, `radius ${r} should have ${expected} cells`);

    for (const cell of grid.values()) {
      const { x, z } = hexToWorld(cell.q, cell.r);
      const back = worldToHex(x, z);
      assert.equal(back.key, cell.key, `round-trip failed for ${cell.key}`);

      // Verify neighbor symmetry
      for (let dir = 0; dir < 6; dir++) {
        const nKey = cell.neighborByDir[dir];
        if (nKey) {
          const neighbor = grid.get(nKey);
          assert.equal(neighbor.neighborByDir[oppositeDir(dir)], cell.key);
          const nw = hexToWorld(neighbor.q, neighbor.r);
          const dist = Math.hypot(nw.x - x, nw.z - z);
          assert.ok(Math.abs(dist - 2 * HEX_APOTHEM_WORLD) < 1e-6);
        }
      }
    }
  }
});

test('hex wall midpoints match axial direction normals', () => {
  const corners = hexCorners(0, 0);
  // Corner edge i -> (i+1)%6 should align with directions [0, 5, 4, 3, 2, 1]
  const expectedDirForEdge = [0, 5, 4, 3, 2, 1];
  for (let i = 0; i < 6; i++) {
    const c1 = corners[i];
    const c2 = corners[(i + 1) % 6];
    const mx = (c1.x + c2.x) / 2;
    const mz = (c1.z + c2.z) / 2;
    const len = Math.hypot(mx, mz);
    assert.ok(Math.abs(len - HEX_APOTHEM_WORLD) < 1e-6);
    const n = dirNormal(expectedDirForEdge[i]);
    assert.ok(Math.abs(mx / len - n.x) < 1e-6);
    assert.ok(Math.abs(mz / len - n.z) < 1e-6);
  }
});

test('board generator produces 100% logically solvable boards across all difficulties', () => {
  for (const diffId of Object.keys(DIFFICULTIES)) {
    const startMs = performance.now();
    const trials = 12;
    let totalMines = 0;
    let totalDeductions = 0;

    for (let i = 0; i < trials; i++) {
      const board = generateSolvableBoard(diffId, 1000 + i * 73);
      assert.equal(board.mines.has(board.startKey), false, 'start must not be a mine');
      assert.equal(board.mines.has(board.goalKey), false, 'goal must not be a mine');
      assert.equal(board.clues.get(board.startKey), 0, 'start must have 0 adjacent mines');
      assert.ok(board.shortestPath && board.shortestPath.length >= 2, 'must have a valid path');

      const solved = solveLogically(board.cells, board.clues, board.startKey, board.goalKey);
      assert.equal(solved.consistent, true, 'solver state must be consistent');
      assert.equal(solved.reachedGoal, true, `board ${diffId} seed ${1000 + i * 73} must be logically solvable`);

      // Verify solver never makes a false deduction
      for (const safeKey of solved.knownSafe) {
        assert.equal(board.mines.has(safeKey), false, `solver wrongly marked mine ${safeKey} safe`);
      }
      for (const mineKey of solved.knownMines) {
        assert.equal(board.mines.has(mineKey), true, `solver wrongly marked safe ${mineKey} mine`);
      }

      totalMines += board.mines.size;
      totalDeductions += solved.mineDeductions;
    }

    const elapsedMs = performance.now() - startMs;
    console.log(
      `[${diffId}] ${trials} boards generated in ${elapsedMs.toFixed(1)}ms ` +
        `(avg ${(elapsedMs / trials).toFixed(1)}ms, avg mines ${(totalMines / trials).toFixed(1)}, avg deductions ${(totalDeductions / trials).toFixed(1)})`
    );
  }
});

test('logical hint guides player without cheating and detects wrong flags', () => {
  const board = generateSolvableBoard('medium', 4242);
  const visited = new Set([board.startKey]);
  const flags = new Set();

  // At start (clue 0), hint should identify a safe neighbor
  const firstHint = getLogicalHint(board.cells, board.clues, visited, flags, board.goalKey);
  assert.ok(firstHint, 'should find a hint from start');
  assert.equal(firstHint.type, 'safe');
  assert.equal(board.mines.has(firstHint.cell), false);

  // If player flags that safe cell, hint should warn them!
  flags.add(firstHint.cell);
  const wrongFlagHint = getLogicalHint(board.cells, board.clues, visited, flags, board.goalKey);
  assert.equal(wrongFlagHint.type, 'wrong-flag');
  assert.equal(wrongFlagHint.cell, firstHint.cell);
});

test('shortestExploredPath routes character only through visited rooms to frontier or visited targets', () => {
  const grid = createHexGrid(3);
  const visited = new Set(['-3,0', '-2,0', '-1,0']);

  // Reachable visited target
  const pathToVis = shortestExploredPath(grid, visited, '-3,0', '-1,0');
  assert.deepEqual(pathToVis, ['-3,0', '-2,0', '-1,0']);

  // Reachable frontier target adjacent to -1,0
  const pathToFrontier = shortestExploredPath(grid, visited, '-3,0', '0,0');
  assert.deepEqual(pathToFrontier, ['-3,0', '-2,0', '-1,0', '0,0']);

  // Unreachable deep target not adjacent to visited
  const unreachable = shortestExploredPath(grid, visited, '-3,0', '2,0');
  assert.equal(unreachable, null);
});

test('Maze ID encodes difficulty + seed and reproduces identical boards deterministically', () => {
  for (const diffId of Object.keys(DIFFICULTIES)) {
    const original = generateSolvableBoard(diffId, 987654);
    const id = encodeMazeId(diffId, original.seed);
    assert.equal(original.mazeId, id);

    // Decode from lowercase/messy input with a DIFFERENT fallback difficulty -> prefix must win!
    const decoded = decodeMazeId(`  ${id.toLowerCase()}  `, 'small');
    assert.equal(decoded.difficultyId, diffId);
    assert.equal(decoded.seed, original.seed);
    assert.equal(decoded.mazeId, id);

    const reproduced = generateSolvableBoard(decoded.difficultyId, decoded.seed);
    assert.deepEqual([...reproduced.mines].sort(), [...original.mines].sort());
    assert.equal(reproduced.mazeId, original.mazeId);
  }
});

test('Hard AiRival solves guaranteed boards logically from Start to Exit without hitting bombs', () => {
  const board = generateSolvableBoard('medium', 55555);
  const ai = new AiRival(board, 'hard');
  let outcome = null;
  let steps = 0;

  while (steps < 120) {
    const move = ai.chooseNextMove();
    assert.ok(move, 'Hard AI should always find a valid logical move');
    outcome = ai.applyArrival(move.targetKey);
    assert.notEqual(outcome, 'bomb', 'Hard AI should never hit a bomb');
    steps++;
    if (outcome === 'win') break;
  }

  assert.equal(outcome, 'win', 'Hard AI should reach EXIT');
  assert.equal(ai.bombsHit, 0);
});

test('Hard AiRival auto-pilot seamlessly solves mid-game after syncFromPlayerState', () => {
  const board = generateSolvableBoard('small', 88888);
  const ai = new AiRival(board, 'hard');
  const firstStep = ai.chooseNextMove();
  assert.ok(firstStep);
  ai.applyArrival(firstStep.targetKey);

  // Hand off mid-game state to a fresh Hard AI auto-pilot
  const pilot = new AiRival(board, 'hard');
  pilot.syncFromPlayerState(ai.visited, ai.currentKey);

  let outcome = null;
  let steps = 0;
  while (steps < 80) {
    const move = pilot.chooseNextMove();
    assert.ok(move);
    outcome = pilot.applyArrival(move.targetKey);
    assert.notEqual(outcome, 'bomb');
    steps++;
    if (outcome === 'win') break;
  }
  assert.equal(outcome, 'win');
});

test('generated mazes ALWAYS require opening at least one sealed ? room to reach EXIT', () => {
  for (const diffId of Object.keys(DIFFICULTIES)) {
    for (let i = 0; i < 30; i++) {
      const seed = 7000 + i * 137;
      const board = generateSolvableBoard(diffId, seed);
      const initialVisited = computeInitialCascade(
        board.cells,
        board.clues,
        board.mines,
        board.startKey,
        board.goalKey
      );
      assert.equal(
        initialVisited.has(board.goalKey),
        false,
        `${diffId} seed ${seed} should not reveal EXIT immediately`
      );
      assert.equal(
        requiresOpeningUnknown(board.cells, board.clues, board.mines, board.startKey, board.goalKey),
        true,
        `${diffId} seed ${seed} must require opening at least one sealed ? room before reaching EXIT`
      );
    }
  }
});

test('multiplayer troll targeting auto-targets in 2-player rooms and opens target picker for 3+ players', () => {
  assert.equal(TROLL_COOLDOWN_MS, 15000, 'troll button cooldown should be 15 seconds');
  assert.ok(TROLL_OPTIONS.length >= 6, 'should offer multiple troll options');
  for (const t of TROLL_OPTIONS) {
    assert.equal(getTrollById(t.id), t);
    assert.ok(t.durationSec >= 4 && t.durationSec <= 10, 'troll effects must be temporary');
  }

  // 0 opponents
  const noneRes = resolveTrollTarget([]);
  assert.equal(noneRes.mode, 'none');

  // 2-player room (1 opponent) -> direct send!
  const p2 = { id: 'p_two', name: 'Alex', icon: '🔥' };
  const directRes = resolveTrollTarget([p2]);
  assert.equal(directRes.mode, 'direct');
  assert.equal(directRes.target.id, 'p_two');

  // 3+ player room (2+ opponents) -> let sender pick who gets trolled!
  const p3 = { id: 'p_three', name: 'Sam', icon: '🚀' };
  const pickRes = resolveTrollTarget([p2, p3]);
  assert.equal(pickRes.mode, 'pick');
  assert.equal(pickRes.targets.length, 2);
});

test('distanceToExit accurately measures remaining hex steps to EXIT', () => {
  const board = generateSolvableBoard('medium', 12345);
  // Start (-4,0) to Exit (4,0) on Medium (radius 4) is exactly 8 steps
  assert.equal(distanceToExit(board.cells, board.startKey, board.goalKey), 8);
  // Center (0,0) to Exit (4,0) is 4 steps
  assert.equal(distanceToExit(board.cells, '0,0', board.goalKey), 4);
  // At Exit itself is 0 steps
  assert.equal(distanceToExit(board.cells, board.goalKey, board.goalKey), 0);
});

test('multiplayer rematch voting requires unanimous consensus across 2 and 3+ players', () => {
  // 2 players
  assert.deepEqual(checkRematchConsensus(['p1', 'p2'], ['p1']), {
    ready: false,
    votedCount: 1,
    totalCount: 2,
  });
  assert.deepEqual(checkRematchConsensus(['p1', 'p2'], ['p1', 'p2']), {
    ready: true,
    votedCount: 2,
    totalCount: 2,
  });

  // 3 players
  assert.deepEqual(checkRematchConsensus(['p1', 'p2', 'p3'], ['p1', 'p2']), {
    ready: false,
    votedCount: 2,
    totalCount: 3,
  });
  assert.deepEqual(checkRematchConsensus(['p1', 'p2', 'p3'], ['p1', 'p2', 'p3']), {
    ready: true,
    votedCount: 3,
    totalCount: 3,
  });

  // If 3rd player leaves while p1 & p2 already voted -> remaining 2/2 is ready!
  assert.deepEqual(checkRematchConsensus(['p1', 'p2'], ['p1', 'p2']), {
    ready: true,
    votedCount: 2,
    totalCount: 2,
  });
});
