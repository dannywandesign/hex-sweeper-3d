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
  GAME_MODES,
  MAX_CROSSFIRE_PLAYERS,
  MAX_DISPLAY_NAME_LENGTH,
  BATTLE_IMMUNITY_MS,
  CROSSFIRE_ALLOWED_DIFFICULTIES,
  sanitizeDifficultyForMode,
  assignDistinctCrossfireColors,
  clampDisplayName,
  assignCrossfireCorners,
  isBattleSafeTile,
  resolveBattleRound,
  resolveMultiBattleRound,
  checkRematchConsensus,
} from '../src/gameModes.js';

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

test('Crossfire Duel assigns opposite hexagon corners up to 6 players with unique solvable mazes', () => {
  assert.equal(MAX_CROSSFIRE_PLAYERS, 6);
  assert.ok(GAME_MODES.classic && GAME_MODES.crossfire);

  // 2 players: strictly opposite corners (P1 Start == P2 Exit, P2 Start == P1 Exit)
  const two = assignCrossfireCorners(['p1', 'p2'], 4, 12345);
  assert.equal(two.p1.startKey, '-4,0');
  assert.equal(two.p1.goalKey, '4,0');
  assert.equal(two.p2.startKey, '4,0');
  assert.equal(two.p2.goalKey, '-4,0');
  assert.notEqual(two.p1.playerSeed, two.p2.playerSeed);

  // 3 players: P1 & P2 opposite, P3 placed on another corner going to its opposite
  const three = assignCrossfireCorners(['p1', 'p2', 'p3'], 4, 12345);
  assert.equal(three.p1.startKey, three.p2.goalKey);
  assert.equal(three.p3.startKey, '0,-4');
  assert.equal(three.p3.goalKey, '0,4');

  // 4 players: P1 <-> P2 opposite AND P3 <-> P4 opposite
  const four = assignCrossfireCorners(['p1', 'p2', 'p3', 'p4'], 4, 12345);
  assert.equal(four.p3.startKey, four.p4.goalKey);
  assert.equal(four.p4.startKey, four.p3.goalKey);

  // 6 players max (7th truncated): all 6 corners distinct and every player gets a solvable board!
  const six = assignCrossfireCorners(['p1', 'p2', 'p3', 'p4', 'p5', 'p6', 'p7'], 3, 77777);
  assert.equal(Object.keys(six).length, 6);
  const starts = new Set(Object.values(six).map((a) => a.startKey));
  assert.equal(starts.size, 6, 'all 6 players must start on distinct corners');

  const boardP1 = generateSolvableBoard('small', six.p1.playerSeed, {
    startKey: six.p1.startKey,
    goalKey: six.p1.goalKey,
  });
  const boardP2 = generateSolvableBoard('small', six.p2.playerSeed, {
    startKey: six.p2.startKey,
    goalKey: six.p2.goalKey,
  });
  const boardP3 = generateSolvableBoard('small', six.p3.playerSeed, {
    startKey: six.p3.startKey,
    goalKey: six.p3.goalKey,
  });
  for (const b of [boardP1, boardP2, boardP3]) {
    const solved = solveLogically(b.cells, b.clues, b.startKey, b.goalKey);
    assert.equal(solved.reachedGoal, true, `Crossfire board ${b.startKey}->${b.goalKey} must be solvable`);
    assert.equal(requiresOpeningUnknown(b.cells, b.clues, b.mines, b.startKey, b.goalKey), true);
  }
  assert.notDeepEqual(
    [...boardP1.mines].sort(),
    [...boardP2.mines].sort(),
    'each Crossfire player should receive a distinct maze layout'
  );
});

test('Crossfire Hex Clash battles never trigger on Start/Exit and always yield a winner and loser', () => {
  const two = assignCrossfireCorners(['p1', 'p2'], 4, 999);
  // Start and Exit corners are battle-safe
  assert.equal(isBattleSafeTile(two.p1.startKey, two.p1, two.p2), true);
  assert.equal(isBattleSafeTile(two.p1.goalKey, two.p1, two.p2), true);
  // Interior tile triggers battle
  assert.equal(isBattleSafeTile('0,0', two.p1, two.p2), false);

  // Triangle rules: strike > surge > shield > strike
  const r1 = resolveBattleRound({ playerA: 'p1', playerB: 'p2', moveA: 'strike', moveB: 'surge', round: 1 });
  assert.equal(r1.status, 'resolved');
  assert.equal(r1.winnerId, 'p1');
  assert.equal(r1.loserId, 'p2');

  const r2 = resolveBattleRound({ playerA: 'p1', playerB: 'p2', moveA: 'strike', moveB: 'shield', round: 1 });
  assert.equal(r2.status, 'resolved');
  assert.equal(r2.winnerId, 'p2');
  assert.equal(r2.loserId, 'p1');

  // Round 1 tie goes to Sudden Death Round 2
  const tie1 = resolveBattleRound({ playerA: 'p1', playerB: 'p2', moveA: 'shield', moveB: 'shield', round: 1 });
  assert.equal(tie1.status, 'tie');
  assert.equal(tie1.nextRound, 2);

  // Round 2 tie resolves by faster reaction time (guaranteed winner & loser!)
  const tie2 = resolveBattleRound({
    playerA: 'p1',
    playerB: 'p2',
    moveA: 'shield',
    moveB: 'shield',
    elapsedA: 1200,
    elapsedB: 950,
    round: 2,
  });
  assert.equal(tie2.status, 'resolved');
  assert.equal(tie2.winnerId, 'p2');
  assert.equal(tie2.loserId, 'p1');
  assert.equal(tie2.reason, 'speed');

  // Timeout gives victory to the player who picked
  const to = resolveBattleRound({ playerA: 'p1', playerB: 'p2', moveA: 'surge', moveB: null, round: 1 });
  assert.equal(to.status, 'resolved');
  assert.equal(to.winnerId, 'p1');
  assert.equal(to.loserId, 'p2');
});

test('3-way & 4-way Hex Clash battles, 3s battle shield, and 12-char Profile name limit', () => {
  assert.equal(BATTLE_IMMUNITY_MS, 3000, 'winner must get a 3-second battle shield');
  assert.equal(MAX_DISPLAY_NAME_LENGTH, 12);
  assert.equal(clampDisplayName('SuperLongDisplayName123'), 'SuperLongDis');
  assert.equal(clampDisplayName('   ', 'Player'), 'Player');

  // 3-way: 1 winner beats 2 losers directly (p1 Strike beats p2 & p3 Surge)
  const threeWin = resolveMultiBattleRound({
    contenders: ['p1', 'p2', 'p3'],
    picks: {
      p1: { move: 'strike', elapsedMs: 900 },
      p2: { move: 'surge', elapsedMs: 700 },
      p3: { move: 'surge', elapsedMs: 800 },
    },
    round: 1,
  });
  assert.equal(threeWin.status, 'resolved');
  assert.equal(threeWin.winnerId, 'p1');
  assert.deepEqual(threeWin.eliminatedIds.sort(), ['p2', 'p3']);

  // 3-way: 2 winners eliminate 1 loser -> 2 survivors advance to Sudden Death Round 2
  const twoSurvive = resolveMultiBattleRound({
    contenders: ['p1', 'p2', 'p3'],
    picks: {
      p1: { move: 'shield', elapsedMs: 1100 },
      p2: { move: 'shield', elapsedMs: 900 },
      p3: { move: 'strike', elapsedMs: 850 },
    },
    round: 1,
  });
  assert.equal(twoSurvive.status, 'next-round');
  assert.equal(twoSurvive.nextRound, 2);
  assert.deepEqual(twoSurvive.survivors.sort(), ['p1', 'p2']);
  assert.deepEqual(twoSurvive.eliminatedIds, ['p3']);

  // 3-way deadlock (Strike + Shield + Surge): Round 1 -> Round 2, Round 2 -> fastest player wins!
  const deadlock1 = resolveMultiBattleRound({
    contenders: ['p1', 'p2', 'p3'],
    picks: {
      p1: { move: 'strike', elapsedMs: 1200 },
      p2: { move: 'shield', elapsedMs: 800 },
      p3: { move: 'surge', elapsedMs: 950 },
    },
    round: 1,
  });
  assert.equal(deadlock1.status, 'next-round');
  assert.equal(deadlock1.deadlock, true);

  const deadlock2 = resolveMultiBattleRound({
    contenders: ['p1', 'p2', 'p3'],
    picks: {
      p1: { move: 'strike', elapsedMs: 1200 },
      p2: { move: 'shield', elapsedMs: 650 },
      p3: { move: 'surge', elapsedMs: 950 },
    },
    round: 2,
  });
  assert.equal(deadlock2.status, 'resolved');
  assert.equal(deadlock2.winnerId, 'p2');
  assert.deepEqual(deadlock2.eliminatedIds.sort(), ['p1', 'p3']);
  assert.equal(deadlock2.reason, 'speed');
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

test('Crossfire Duel disallows Easy & Medium boards and assigns distinct player colors', () => {
  assert.deepEqual(CROSSFIRE_ALLOWED_DIFFICULTIES, ['large', 'honeycomb', 'extreme']);
  // Easy & Medium are promoted to Hard ('large') for Crossfire Duel
  assert.equal(sanitizeDifficultyForMode('small', 'crossfire'), 'large');
  assert.equal(sanitizeDifficultyForMode('medium', 'crossfire'), 'large');
  // Hard / Expert / Master remain untouched
  assert.equal(sanitizeDifficultyForMode('large', 'crossfire'), 'large');
  assert.equal(sanitizeDifficultyForMode('honeycomb', 'crossfire'), 'honeycomb');
  assert.equal(sanitizeDifficultyForMode('extreme', 'crossfire'), 'extreme');
  // Classic Race still allows Easy & Medium
  assert.equal(sanitizeDifficultyForMode('small', 'classic'), 'small');
  assert.equal(sanitizeDifficultyForMode('medium', 'classic'), 'medium');

  // Even when 3 players choose the exact same Profile color, Crossfire assigns 3 unique colors!
  const colors = assignDistinctCrossfireColors(['p1', 'p2', 'p3'], {
    p1: '#0ea5e9',
    p2: '#0ea5e9',
    p3: '#0ea5e9',
  });
  assert.equal(colors.p1, '#0ea5e9');
  assert.equal(new Set(Object.values(colors)).size, 3);
});
