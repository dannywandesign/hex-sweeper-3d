import { hexToWorld, hexDistance, edgeKey, shortestExploredPath } from './hex.js';
import { generateSolvableBoard, getLogicalHint } from './solver.js';
import { HoneycombScene } from './scene.js';
import { HexMinimap } from './minimap.js';
import { SoundFX } from './audio.js';

const CLUE_CSS_COLORS = {
  0: '#22d3ee',
  1: '#38bdf8',
  2: '#34d399',
  3: '#f87171',
  4: '#a78bfa',
  5: '#fb923c',
  6: '#f43f5e',
};

// DOM references
const viewport = document.getElementById('viewport');
const diffSelect = document.getElementById('difficulty-select');
const btnNew = document.getElementById('btn-new');
const btnPlay = document.getElementById('btn-play');
const btnFlagMode = document.getElementById('btn-flag-mode');
const btnHint = document.getElementById('btn-hint');
const btnRecenter = document.getElementById('btn-recenter');
const btnMapMode = document.getElementById('btn-map-mode');
const btnMute = document.getElementById('btn-mute');
const btnToggleControls = document.getElementById('btn-toggle-controls');
const btnCloseControls = document.getElementById('btn-close-controls');
const controlsDrawer = document.getElementById('controls-drawer');

const btnRetrySame = document.getElementById('btn-retry-same');
const btnPlayAgain = document.getElementById('btn-play-again');
const btnInspect = document.getElementById('btn-inspect');
const btnInspectRetry = document.getElementById('btn-inspect-retry');
const btnInspectNew = document.getElementById('btn-inspect-new');

const hudRight = document.getElementById('hud-right');
const minimapCanvas = document.getElementById('minimap-canvas');
const exitBearingEl = document.getElementById('exit-bearing');
const statExplored = document.getElementById('stat-explored');
const statFlags = document.getElementById('stat-flags');
const statTime = document.getElementById('stat-time');
const roomClueBadge = document.getElementById('room-clue-badge');
const roomTitle = document.getElementById('room-title');
const roomSub = document.getElementById('room-sub');
const hoverStatusEl = document.getElementById('hover-status');
const toastEl = document.getElementById('toast');

const overlayStart = document.getElementById('overlay-start');
const overlayEnd = document.getElementById('overlay-end');
const endBadge = document.getElementById('end-badge');
const endTitle = document.getElementById('end-title');
const endDesc = document.getElementById('end-desc');
const endStats = document.getElementById('end-stats');
const inspectBar = document.getElementById('inspect-bar');
const inspectStatus = document.getElementById('inspect-status');

// Core subsystems
const scene3d = new HoneycombScene(viewport);
const sfx = new SoundFX();

// Game state
let board = null;
let visited = new Set();
let flags = new Set();
let activeHint = null;
let gameOver = false;
let won = false;
let detonatedKey = null;
let startedAt = 0;
let finishedElapsedSec = 0;
let hintsUsed = 0;
let flagMode = false;
let showMap = false;
let controlsExpanded = false;
let startedModalOpen = true;

// Character piece state (walks smoothly from room to room!)
const piecePos = { x: 0, z: 0 };
let pieceYaw = Math.PI / 2; // facing East (+X) toward Exit
let currentRoomKey = null;
let moveQueue = []; // array of hex keys remaining in current walk
let moveSegment = null; // { fromKey, toKey, fromPos, toPos, progress, entersUnvisited }
let previewOpenEdge = null;

// Mouse / camera state
let hoveredKey = null;
let pointerDown = false;
let pointerButton = 0;
let pointerStartX = 0;
let pointerStartY = 0;
let lastPointerX = 0;
let lastPointerY = 0;
let draggedCamera = false;
let lastClientX = 0;
let lastClientY = 0;
const keysHeld = new Set();
let toastTimer = null;

const minimap = new HexMinimap(minimapCanvas, (cellKey) => {
  if (!board || gameOver || won) return;
  toggleFlag(cellKey);
});

function showToast(message, variant = '', durationMs = 3400) {
  toastEl.textContent = message;
  toastEl.className = `toast ${variant}`;
  if (toastTimer) clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    toastEl.classList.add('hidden');
  }, durationMs);
}

function formatTime(sec) {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${String(m).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

function isFrontierCell(cellKey) {
  if (!board || visited.has(cellKey)) return false;
  const cell = board.cells.get(cellKey);
  return Boolean(cell && cell.neighbors.some((n) => visited.has(n)));
}

function startNewGame(difficultyId = diffSelect.value, forcedSeed = null) {
  const seed = forcedSeed !== null ? forcedSeed : Math.floor(Math.random() * 1e9);
  board = generateSolvableBoard(difficultyId, seed);

  visited = new Set();
  flags = new Set();
  activeHint = null;
  gameOver = false;
  won = false;
  detonatedKey = null;
  hintsUsed = 0;
  startedAt = performance.now();
  finishedElapsedSec = 0;
  moveQueue = [];
  moveSegment = null;
  previewOpenEdge = null;
  hoveredKey = null;

  const startCell = board.cells.get(board.startKey);
  const worldStart = hexToWorld(startCell.q, startCell.r);
  piecePos.x = worldStart.x;
  piecePos.z = worldStart.z;
  pieceYaw = Math.PI / 2;
  currentRoomKey = board.startKey;

  scene3d.buildBoard(board);
  scene3d.setCharacterTransform(piecePos.x, piecePos.z, pieceYaw);

  // Initial safe flood-fill from Start (clue 0) without auto-entering Goal
  revealSafeRoom(board.startKey, { silent: true });

  overlayEnd.classList.add('hidden');
  inspectBar.classList.add('hidden');
  syncAllVisuals();
  updateHUD();
}

function revealSafeRoom(cellKey, { silent = false } = {}) {
  const newlyRevealed = [];
  const queue = [cellKey];

  while (queue.length > 0) {
    const key = queue.shift();
    if (visited.has(key)) continue;
    if (board.mines.has(key)) continue;

    visited.add(key);
    flags.delete(key);
    newlyRevealed.push(key);

    // Classic Minesweeper 0-cascade (never auto-enters the golden Goal room!)
    if (board.clues.get(key) === 0) {
      const cell = board.cells.get(key);
      for (const nKey of cell.neighbors) {
        if (nKey === board.goalKey) continue;
        if (!visited.has(nKey) && !board.mines.has(nKey)) {
          queue.push(nKey);
        }
      }
    }
  }

  if (activeHint && visited.has(activeHint.cell)) {
    activeHint = null;
  }

  if (!silent && newlyRevealed.length > 0) {
    sfx.playDoorOpen();
    newlyRevealed.forEach((_, idx) => sfx.playSafeReveal(idx));
    if (newlyRevealed.length > 1) {
      showToast(`Clear chamber! ${newlyRevealed.length} connected safe rooms unlocked.`, 'safe', 2400);
    }
  }

  return newlyRevealed;
}

function handleRoomClick(cellKey) {
  if (!board || gameOver || won || startedModalOpen || !cellKey) return;

  // If currently entering a sealed unvisited door, wait a fraction of a second for reveal
  if (moveSegment && moveSegment.entersUnvisited) return;

  if (flagMode) {
    if (!visited.has(cellKey)) {
      toggleFlag(cellKey);
      return;
    }
  }

  const isVis = visited.has(cellKey);
  const isFront = isFrontierCell(cellKey);

  if (!isVis && !isFront) {
    sfx.playBlocked();
    showToast('Move to rooms connected by a door to your explored area first.', 'warn', 2400);
    return;
  }

  if (flags.has(cellKey)) {
    sfx.playBlocked();
    showToast('Room is locked with a Bomb Flag! Right-click to unflag first.', 'warn', 2600);
    return;
  }

  if (cellKey === currentRoomKey && !moveSegment) {
    return;
  }

  // Compute shortest safe room-to-room path from current room (or current walk target)
  const originKey = moveSegment ? moveSegment.toKey : currentRoomKey;
  const path = shortestExploredPath(board.cells, visited, originKey, cellKey);
  if (!path || path.length < 1) {
    sfx.playBlocked();
    return;
  }

  // Queue the steps after originKey
  moveQueue = path.slice(1);
  if (!moveSegment && moveQueue.length > 0) {
    beginNextMoveStep();
  }
}

function beginNextMoveStep() {
  if (moveQueue.length === 0) {
    moveSegment = null;
    previewOpenEdge = null;
    syncAllVisuals();
    return;
  }

  const nextKey = moveQueue.shift();
  const fromCell = board.cells.get(currentRoomKey);
  const toCell = board.cells.get(nextKey);
  const fromPos = hexToWorld(fromCell.q, fromCell.r);
  const toPos = hexToWorld(toCell.q, toCell.r);
  const entersUnvisited = !visited.has(nextKey);

  // If stepping through a sealed door into an unvisited room, slide that door open as we walk!
  if (entersUnvisited) {
    previewOpenEdge = edgeKey(currentRoomKey, nextKey);
    sfx.playDoorOpen();
    syncAllVisuals();
  } else {
    previewOpenEdge = null;
  }

  moveSegment = {
    fromKey: currentRoomKey,
    toKey: nextKey,
    fromPos,
    toPos,
    progress: 0,
    entersUnvisited,
  };
}

function completeMoveStep(seg) {
  currentRoomKey = seg.toKey;
  piecePos.x = seg.toPos.x;
  piecePos.z = seg.toPos.z;
  scene3d.setCharacterTransform(piecePos.x, piecePos.z, pieceYaw);
  previewOpenEdge = null;
  moveSegment = null;

  if (seg.entersUnvisited) {
    if (board.mines.has(currentRoomKey)) {
      // Bomb detonated!
      moveQueue = [];
      gameOver = true;
      detonatedKey = currentRoomKey;
      finishedElapsedSec = (performance.now() - startedAt) / 1000;
      activeHint = null;
      sfx.playExplosion();
      scene3d.triggerExplosion(currentRoomKey);
      syncAllVisuals();
      updateHUD();
      setTimeout(() => {
        if (gameOver) showEndModal(false);
      }, 950);
      return;
    }

    // Safe chamber entered!
    revealSafeRoom(currentRoomKey);
    syncAllVisuals();
    updateHUD();

    if (currentRoomKey === board.goalKey) {
      moveQueue = [];
      triggerVictory();
      return;
    }
  } else {
    updateHUD();
  }

  if (moveQueue.length > 0) {
    beginNextMoveStep();
  } else {
    refreshHover();
  }
}

function toggleFlag(cellKey) {
  if (!board || gameOver || won) return;
  if (visited.has(cellKey)) return;
  if (cellKey === board.goalKey) {
    showToast('The golden Exit chamber is always safe!', 'safe', 2200);
    return;
  }

  if (!isFrontierCell(cellKey)) {
    showToast('You can only flag sealed ? rooms next to your explored area.', 'warn', 2200);
    return;
  }

  if (flags.has(cellKey)) {
    flags.delete(cellKey);
    sfx.playFlag(false);
  } else {
    flags.add(cellKey);
    sfx.playFlag(true);
    if (activeHint && activeHint.type === 'mine' && activeHint.cell === cellKey) {
      activeHint = null;
    }
  }

  syncAllVisuals();
  updateHUD();
  refreshHover();
}

function setFlagMode(next) {
  flagMode = next;
  btnFlagMode.textContent = flagMode ? '⚑ Flag: ON' : '⚑ Flag: OFF';
  btnFlagMode.classList.toggle('btn-flag-active', flagMode);
}

function setControlsExpanded(next) {
  controlsExpanded = next;
  controlsDrawer.classList.toggle('hidden', !controlsExpanded);
  btnToggleControls.setAttribute('aria-expanded', String(controlsExpanded));
  btnToggleControls.textContent = controlsExpanded ? 'Keybinds & Help ▾' : 'Keybinds & Help ▴';
}

function setShowMap(next) {
  showMap = next;
  hudRight.classList.toggle('hidden-map', !showMap);
  btnMapMode.textContent = showMap ? 'Hide Map' : '2D Map';
}

function triggerHint() {
  if (!board || gameOver || won) return;
  const hint = getLogicalHint(board.cells, board.clues, visited, flags, board.goalKey);
  if (!hint) {
    showToast('Click an adjacent ? room to uncover new clues.', '', 2400);
    return;
  }
  hintsUsed++;
  activeHint = hint;
  sfx.playHint();
  syncAllVisuals();
  showToast(`HINT: ${hint.message}`, hint.type === 'safe' ? 'safe' : 'warn', 5500);
}

function triggerVictory() {
  if (won || gameOver) return;
  won = true;
  finishedElapsedSec = (performance.now() - startedAt) / 1000;
  activeHint = null;
  sfx.playVictory();
  syncAllVisuals();
  updateHUD();
  showEndModal(true);
}

function showEndModal(isVictory) {
  const safeTotal = board.cells.size - board.mines.size;
  if (isVictory) {
    endBadge.textContent = '★ ESCAPED';
    endBadge.className = 'modal-badge victory';
    endTitle.textContent = 'Honeycomb Escaped!';
    endDesc.textContent =
      'You guided your piece from Start to the golden Exit without triggering a single bomb.';
  } else {
    endBadge.textContent = '✹ DETONATED';
    endBadge.className = 'modal-badge danger';
    endTitle.textContent = 'Bomb Triggered!';
    endDesc.textContent =
      'Your explorer stepped into a chamber hiding a bomb. Inspect the board to see every bomb and the safe route.';
  }

  endStats.innerHTML = `
    <div class="stat-box">
      <span class="stat-label">TIME</span>
      <span class="stat-val">${formatTime(finishedElapsedSec)}</span>
    </div>
    <div class="stat-box">
      <span class="stat-label">ROOMS CLEARED</span>
      <span class="stat-val">${visited.size} / ${safeTotal}</span>
    </div>
    <div class="stat-box">
      <span class="stat-label">HINTS USED</span>
      <span class="stat-val">${hintsUsed}</span>
    </div>
  `;
  overlayEnd.classList.remove('hidden');
}

function syncAllVisuals() {
  scene3d.syncState({
    visited,
    flags,
    activeHint,
    gameOver,
    won,
    detonatedKey,
    previewOpenEdge,
  });
}

function updateHUD() {
  if (!board) return;
  const safeTotal = board.cells.size - board.mines.size;
  statExplored.textContent = `${visited.size} / ${safeTotal}`;
  statFlags.textContent = `${flags.size} / ${board.mines.size}`;

  const curKey = currentRoomKey || board.startKey;
  const cell = board.cells.get(curKey);
  if (cell) {
    const clue = board.clues.get(curKey);
    const adjFlags = cell.neighbors.filter((n) => flags.has(n)).length;
    const adjClosed = cell.neighbors.filter((n) => !visited.has(n)).length;

    if (curKey === board.goalKey) {
      roomClueBadge.textContent = '★';
      roomClueBadge.style.color = '#fbbf24';
      roomClueBadge.style.borderColor = '#fbbf24';
      roomTitle.textContent = 'EXIT CHAMBER';
      roomSub.textContent = 'Safe destination reached!';
    } else {
      const col = CLUE_CSS_COLORS[clue] || '#22d3ee';
      roomClueBadge.textContent = String(clue);
      roomClueBadge.style.color = col;
      roomClueBadge.style.borderColor = col;
      roomTitle.textContent =
        curKey === board.startKey ? 'START CHAMBER' : `CHAMBER (${cell.q}, ${cell.r})`;
      if (clue === 0) {
        roomSub.textContent = 'Clear — 0 adjacent bombs';
      } else {
        roomSub.textContent = `${clue} bomb${clue === 1 ? '' : 's'} nearby • ${adjFlags} flagged • ${adjClosed} closed`;
      }
    }

    const goalCell = board.cells.get(board.goalKey);
    const distRooms = hexDistance(cell.q, cell.r, goalCell.q, goalCell.r);
    exitBearingEl.textContent =
      distRooms === 0 ? '★ AT EXIT' : `★ EXIT: ${distRooms} ROOM${distRooms === 1 ? '' : 'S'}`;
  }
}

function refreshHover() {
  if (!board || startedModalOpen || gameOver || won || pointerDown) {
    scene3d.setHoverAndPreview(null, null, null);
    hoverStatusEl.classList.add('hidden');
    viewport.classList.remove('can-click');
    return;
  }

  const picked = scene3d.pickHexAtClientPos(lastClientX, lastClientY);
  hoveredKey = picked;

  if (!picked) {
    scene3d.setHoverAndPreview(null, null, null);
    hoverStatusEl.classList.add('hidden');
    viewport.classList.remove('can-click');
    return;
  }

  const isVis = visited.has(picked);
  const isFront = isFrontierCell(picked);
  const isFlagged = flags.has(picked);
  const isGoal = picked === board.goalKey;

  let status = 'locked';
  let previewPath = null;

  if (isFlagged) {
    status = 'flagged';
    viewport.classList.add('can-click');
    hoverStatusEl.className = 'hover-status flagged';
    hoverStatusEl.textContent = '⚑ Flagged Bomb • Right-Click to Unflag';
  } else if (isGoal && isFront) {
    status = 'goal';
    previewPath = shortestExploredPath(board.cells, visited, currentRoomKey, picked);
    viewport.classList.add('can-click');
    hoverStatusEl.className = 'hover-status goal';
    hoverStatusEl.textContent = '★ Golden Exit — Click to Move & Escape!';
  } else if (isFront) {
    status = 'frontier';
    previewPath = shortestExploredPath(board.cells, visited, currentRoomKey, picked);
    viewport.classList.add('can-click');
    hoverStatusEl.className = 'hover-status';
    hoverStatusEl.textContent = flagMode
      ? '⚑ Flag Mode Active — Left-Click to Flag Bomb'
      : 'Sealed Room (?) — Left-Click to Move & Open • Right-Click to Flag';
  } else if (isVis) {
    status = 'visited';
    if (picked !== currentRoomKey) {
      previewPath = shortestExploredPath(board.cells, visited, currentRoomKey, picked);
    }
    viewport.classList.add('can-click');
    const clue = board.clues.get(picked);
    hoverStatusEl.className = 'hover-status safe';
    hoverStatusEl.textContent =
      picked === currentRoomKey
        ? `Your Explorer is here (${clue} adjacent bomb${clue === 1 ? '' : 's'})`
        : `Safe Chamber (${clue} adjacent bomb${clue === 1 ? '' : 's'}) — Click to Move Here`;
  } else {
    viewport.classList.remove('can-click');
    hoverStatusEl.classList.add('hidden');
  }

  scene3d.setHoverAndPreview(picked, previewPath, status);
}

// --- Event Listeners ---

btnPlay.addEventListener('click', () => {
  startedModalOpen = false;
  overlayStart.classList.add('hidden');
});

btnNew.addEventListener('click', () => startNewGame(diffSelect.value));
diffSelect.addEventListener('change', () => startNewGame(diffSelect.value));
btnFlagMode.addEventListener('click', () => setFlagMode(!flagMode));
btnHint.addEventListener('click', () => triggerHint());
btnRecenter.addEventListener('click', () => scene3d.resetCamera({ instant: false }));
btnMapMode.addEventListener('click', () => setShowMap(!showMap));
btnToggleControls.addEventListener('click', () => setControlsExpanded(!controlsExpanded));
btnCloseControls.addEventListener('click', () => setControlsExpanded(false));

btnMute.addEventListener('click', () => {
  const muted = sfx.toggleMute();
  btnMute.textContent = muted ? '🔇' : '🔊';
});

btnRetrySame.addEventListener('click', () => startNewGame(board.difficulty.id, board.seed));
btnPlayAgain.addEventListener('click', () => startNewGame(diffSelect.value));

btnInspect.addEventListener('click', () => {
  overlayEnd.classList.add('hidden');
  inspectBar.classList.remove('hidden');
  inspectStatus.textContent = won ? 'Inspecting escaped honeycomb' : 'Inspecting detonated honeycomb';
  setShowMap(true);
});

btnInspectRetry.addEventListener('click', () => startNewGame(board.difficulty.id, board.seed));
btnInspectNew.addEventListener('click', () => startNewGame(diffSelect.value));

// Mouse & Wheel Point-and-Click + Orbit/Pan/Zoom
viewport.addEventListener('contextmenu', (e) => e.preventDefault());

viewport.addEventListener('mousedown', (e) => {
  if (startedModalOpen) return;
  pointerDown = true;
  pointerButton = e.button;
  pointerStartX = e.clientX;
  pointerStartY = e.clientY;
  lastPointerX = e.clientX;
  lastPointerY = e.clientY;
  draggedCamera = false;
});

window.addEventListener('mousemove', (e) => {
  lastClientX = e.clientX;
  lastClientY = e.clientY;

  if (pointerDown && !startedModalOpen) {
    const dx = e.clientX - lastPointerX;
    const dy = e.clientY - lastPointerY;
    lastPointerX = e.clientX;
    lastPointerY = e.clientY;

    if (Math.hypot(e.clientX - pointerStartX, e.clientY - pointerStartY) > 6) {
      draggedCamera = true;
      viewport.classList.add('dragging');
    }

    if (draggedCamera) {
      // Right-drag, Middle-drag, or Shift+Left-drag = Pan; Left-drag = Orbit
      if (pointerButton === 1 || pointerButton === 2 || e.shiftKey) {
        scene3d.panCamera(dx, dy);
      } else if (pointerButton === 0) {
        scene3d.orbitCamera(-dx * 0.0065, -dy * 0.0055);
      }
    }
    return;
  }

  refreshHover();
});

window.addEventListener('mouseup', (e) => {
  if (!pointerDown) return;
  const wasDragged = draggedCamera;
  const btn = pointerButton;
  pointerDown = false;
  draggedCamera = false;
  viewport.classList.remove('dragging');

  if (!wasDragged && !startedModalOpen && !gameOver && !won) {
    const clickedKey = scene3d.pickHexAtClientPos(e.clientX, e.clientY);
    if (clickedKey) {
      if (btn === 0) {
        handleRoomClick(clickedKey);
      } else if (btn === 2) {
        toggleFlag(clickedKey);
      }
    }
  }
  refreshHover();
});

viewport.addEventListener(
  'wheel',
  (e) => {
    if (startedModalOpen) return;
    e.preventDefault();
    scene3d.zoomCamera(Math.sign(e.deltaY) * 3.6);
  },
  { passive: false }
);

// Keyboard shortcuts (NO WASD movement controls!)
window.addEventListener('keydown', (e) => {
  if (e.target.tagName === 'SELECT' || e.target.tagName === 'INPUT') return;
  const code = e.code;

  if (startedModalOpen) {
    if (code === 'Enter' || code === 'Space') {
      startedModalOpen = false;
      overlayStart.classList.add('hidden');
    }
    return;
  }

  keysHeld.add(code);

  if (code === 'KeyF') {
    setFlagMode(!flagMode);
    refreshHover();
  } else if (code === 'KeyH') {
    triggerHint();
  } else if (code === 'KeyC') {
    scene3d.resetCamera({ instant: false });
  } else if (code === 'KeyM') {
    setShowMap(!showMap);
  } else if (code === 'KeyR') {
    startNewGame(diffSelect.value);
  } else if (code === 'KeyK' || e.key === '?') {
    setControlsExpanded(!controlsExpanded);
  } else if (code === 'Escape' && controlsExpanded) {
    setControlsExpanded(false);
  } else if (e.key === '+' || e.key === '=') {
    scene3d.zoomCamera(-4);
  } else if (e.key === '-' || e.key === '_') {
    scene3d.zoomCamera(4);
  }
});

window.addEventListener('keyup', (e) => keysHeld.delete(e.code));
window.addEventListener('blur', () => {
  keysHeld.clear();
  pointerDown = false;
  draggedCamera = false;
});

// --- Main Animation Loop ---
let prevTime = performance.now();

function animate(now) {
  requestAnimationFrame(animate);
  const dt = Math.min(0.05, (now - prevTime) / 1000);
  prevTime = now;
  const elapsed = now / 1000;

  // Optional keyboard camera orbit (Q/E or Left/Right arrows)
  if (!startedModalOpen) {
    if (keysHeld.has('KeyQ') || keysHeld.has('ArrowLeft')) {
      scene3d.orbitCamera(1.8 * dt, 0);
    }
    if (keysHeld.has('KeyE') || keysHeld.has('ArrowRight')) {
      scene3d.orbitCamera(-1.8 * dt, 0);
    }
  }

  // Smooth room-to-room character walking animation
  let isWalking = false;
  if (moveSegment && !gameOver && !won) {
    isWalking = true;
    const stepSpeed = moveSegment.entersUnvisited ? 3.0 : 4.8; // brisk through open rooms, dramatic step through newly opened door
    moveSegment.progress += dt * stepSpeed;

    const dx = moveSegment.toPos.x - moveSegment.fromPos.x;
    const dz = moveSegment.toPos.z - moveSegment.fromPos.z;
    const targetYaw = Math.atan2(dx, dz);
    let diff = targetYaw - pieceYaw;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    pieceYaw += diff * Math.min(1, dt * 16);

    if (moveSegment.progress >= 1) {
      completeMoveStep(moveSegment);
    } else {
      const t = moveSegment.progress;
      const smooth = t * t * (3 - 2 * t);
      piecePos.x = moveSegment.fromPos.x + dx * smooth;
      piecePos.z = moveSegment.fromPos.z + dz * smooth;
      scene3d.setCharacterTransform(piecePos.x, piecePos.z, pieceYaw);
    }
  }

  if (board && !startedModalOpen && !gameOver && !won) {
    statTime.textContent = formatTime((now - startedAt) / 1000);
  }

  scene3d.update(dt, elapsed, isWalking);

  if (board && showMap) {
    minimap.render({
      board,
      visited,
      flags,
      playerPos: piecePos,
      yaw: null,
      activeHint,
      gameOver,
      won,
      detonatedKey,
      elapsed,
    });
  }
}

// Boot initial game
startNewGame('medium');
requestAnimationFrame(animate);
