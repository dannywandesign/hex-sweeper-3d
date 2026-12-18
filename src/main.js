import { hexToWorld, worldToHex, hexDistance } from './hex.js';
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
const crosshair = document.getElementById('crosshair');
const diffSelect = document.getElementById('difficulty-select');
const btnNew = document.getElementById('btn-new');
const btnPlay = document.getElementById('btn-play');
const btnHint = document.getElementById('btn-hint');
const btnMapMode = document.getElementById('btn-map-mode');
const btnMute = document.getElementById('btn-mute');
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
const doorPrompt = document.getElementById('door-prompt');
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
let mapMode = 'compact'; // 'compact' | 'expanded' | 'hidden'
let startedModalOpen = true;

// Player spatial state
const playerPos = { x: 0, z: 0 };
let yaw = -Math.PI / 2; // facing East (+X) toward Exit
let pitch = -0.06;
let currentRoomKey = null;
let targetedDoor = null;

// Input state
const keys = new Set();
let isDraggingLook = false;
let lastMouseX = 0;
let lastMouseY = 0;
let dragMoved = false;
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

  // Position player in Start room facing East toward Goal
  const startCell = board.cells.get(board.startKey);
  const worldStart = hexToWorld(startCell.q, startCell.r);
  playerPos.x = worldStart.x;
  playerPos.z = worldStart.z;
  yaw = -Math.PI / 2;
  pitch = -0.06;
  currentRoomKey = board.startKey;

  scene3d.buildBoard(board);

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

function attemptOpenDoor(doorInfo) {
  if (!doorInfo || gameOver || won) return;
  const { targetKey } = doorInfo;

  if (flags.has(targetKey)) {
    sfx.playBlocked();
    showToast('Door is locked with a Bomb Flag! Right-click or press F to unflag first.', 'warn', 2600);
    return;
  }

  if (board.mines.has(targetKey)) {
    // Instant death — bomb detonated!
    gameOver = true;
    detonatedKey = targetKey;
    finishedElapsedSec = (performance.now() - startedAt) / 1000;
    activeHint = null;
    sfx.playExplosion();
    scene3d.triggerExplosion(targetKey);
    syncAllVisuals();
    updateHUD();
    if (document.pointerLockElement) document.exitPointerLock();

    setTimeout(() => {
      if (gameOver) showEndModal(false);
    }, 950);
    return;
  }

  // Safe room!
  revealSafeRoom(targetKey);
  syncAllVisuals();
  updateHUD();

  if (targetKey === board.goalKey) {
    showToast('EXIT UNLOCKED! Step inside the golden chamber to escape!', 'safe', 4000);
  }
}

function toggleFlag(cellKey) {
  if (!board || gameOver || won) return;
  if (visited.has(cellKey)) return;
  if (cellKey === board.goalKey) {
    showToast('The golden Exit chamber is always safe!', 'safe', 2200);
    return;
  }

  // Only allow flagging frontier rooms (adjacent to at least one visited room)
  const cell = board.cells.get(cellKey);
  const isFrontier = cell && cell.neighbors.some((n) => visited.has(n));
  if (!isFrontier) {
    showToast('You can only flag rooms adjacent to explored chambers.', 'warn', 2000);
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
}

function triggerHint() {
  if (!board || gameOver || won) return;
  const hint = getLogicalHint(board.cells, board.clues, visited, flags, board.goalKey);
  if (!hint) {
    showToast('Explore more open rooms to uncover new clues.', '', 2400);
    return;
  }
  hintsUsed++;
  activeHint = hint;
  sfx.playHint();
  syncAllVisuals();
  showToast(
    `HINT: ${hint.message}`,
    hint.type === 'safe' ? 'safe' : 'warn',
    5500
  );
}

function triggerVictory() {
  if (won || gameOver) return;
  won = true;
  finishedElapsedSec = (performance.now() - startedAt) / 1000;
  activeHint = null;
  sfx.playVictory();
  syncAllVisuals();
  updateHUD();
  if (document.pointerLockElement) document.exitPointerLock();
  showEndModal(true);
}

function showEndModal(isVictory) {
  const safeTotal = board.cells.size - board.mines.size;
  if (isVictory) {
    endBadge.textContent = '★ ESCAPED';
    endBadge.className = 'modal-badge victory';
    endTitle.textContent = 'Honeycomb Escaped!';
    endDesc.textContent =
      'You deduced your way from Start to the golden Exit without detonating a single bomb.';
  } else {
    endBadge.textContent = '✹ DETONATED';
    endBadge.className = 'modal-badge danger';
    endTitle.textContent = 'Bomb Triggered!';
    endDesc.textContent =
      'You opened a chamber containing a hidden bomb. Check the radar map to see all bomb locations and the guaranteed safe path.';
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
    detonatedKey,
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

    // Distance & direction cue toward Exit
    const goalCell = board.cells.get(board.goalKey);
    const distRooms = hexDistance(cell.q, cell.r, goalCell.q, goalCell.r);
    const gw = hexToWorld(goalCell.q, goalCell.r);
    const toExitAngle = Math.atan2(gw.z - playerPos.z, gw.x - playerPos.x);
    const lookAngle = Math.atan2(-Math.cos(yaw), -Math.sin(yaw));
    let rel = toExitAngle - lookAngle;
    while (rel > Math.PI) rel -= Math.PI * 2;
    while (rel < -Math.PI) rel += Math.PI * 2;

    let arrow = '↑';
    if (rel > Math.PI * 0.75 || rel < -Math.PI * 0.75) arrow = '↓';
    else if (rel > Math.PI * 0.25) arrow = '→';
    else if (rel < -Math.PI * 0.25) arrow = '←';
    exitBearingEl.textContent = distRooms === 0 ? 'AT EXIT ★' : `EXIT ${arrow} ${distRooms}`;
  }
}

function updateDoorPrompt() {
  if (!targetedDoor || gameOver || won || startedModalOpen) {
    doorPrompt.classList.add('hidden');
    crosshair.className = '';
    return;
  }

  const { targetKey } = targetedDoor;
  if (flags.has(targetKey)) {
    crosshair.className = 'target-flagged';
    doorPrompt.className = 'door-prompt flagged';
    doorPrompt.innerHTML = '⚑ LOCKED BOMB FLAG &nbsp;•&nbsp; <kbd>Right-Click</kbd> / <kbd>F</kbd> Unflag';
  } else if (targetKey === board.goalKey) {
    crosshair.className = 'target-goal';
    doorPrompt.className = 'door-prompt goal';
    doorPrompt.innerHTML = '★ EXIT DOOR &nbsp;•&nbsp; <kbd>Click</kbd> / <kbd>E</kbd> Open & Escape!';
  } else {
    crosshair.className = 'target-door';
    doorPrompt.className = 'door-prompt';
    doorPrompt.innerHTML =
      '<kbd>Click</kbd> / <kbd>E</kbd> Open Door &nbsp;•&nbsp; <kbd>Right-Click</kbd> / <kbd>F</kbd> Flag Bomb';
  }
}

function cycleMapMode() {
  if (mapMode === 'compact') {
    mapMode = 'expanded';
    hudRight.classList.add('expanded');
    hudRight.classList.remove('hidden-map');
    btnMapMode.textContent = 'Hide';
  } else if (mapMode === 'expanded') {
    mapMode = 'hidden';
    hudRight.classList.remove('expanded');
    hudRight.classList.add('hidden-map');
    btnMapMode.textContent = 'Show';
  } else {
    mapMode = 'compact';
    hudRight.classList.remove('expanded', 'hidden-map');
    btnMapMode.textContent = 'Expand';
  }
}

// --- Event Listeners ---

function tryPointerLock() {
  try {
    const res = viewport.requestPointerLock?.();
    if (res && typeof res.catch === 'function') {
      res.catch(() => {});
    }
  } catch {
    // Ignore pointer lock rejections (fallback controls remain active)
  }
}

btnPlay.addEventListener('click', () => {
  startedModalOpen = false;
  overlayStart.classList.add('hidden');
  tryPointerLock();
});

btnNew.addEventListener('click', () => {
  startNewGame(diffSelect.value);
});

diffSelect.addEventListener('change', () => {
  startNewGame(diffSelect.value);
});

btnHint.addEventListener('click', () => triggerHint());
btnMapMode.addEventListener('click', () => cycleMapMode());

btnMute.addEventListener('click', () => {
  const muted = sfx.toggleMute();
  btnMute.textContent = muted ? '🔇' : '🔊';
});

btnRetrySame.addEventListener('click', () => {
  startNewGame(board.difficulty.id, board.seed);
  tryPointerLock();
});

btnPlayAgain.addEventListener('click', () => {
  startNewGame(diffSelect.value);
  tryPointerLock();
});

btnInspect.addEventListener('click', () => {
  overlayEnd.classList.add('hidden');
  inspectBar.classList.remove('hidden');
  inspectStatus.textContent = won ? 'Inspecting escaped maze' : 'Inspecting detonated maze';
  if (mapMode === 'hidden') cycleMapMode();
  if (mapMode === 'compact') cycleMapMode(); // open expanded radar
});

btnInspectRetry.addEventListener('click', () => {
  startNewGame(board.difficulty.id, board.seed);
});

btnInspectNew.addEventListener('click', () => {
  startNewGame(diffSelect.value);
});

// Keyboard controls
window.addEventListener('keydown', (e) => {
  if (e.target.tagName === 'SELECT' || e.target.tagName === 'INPUT') return;
  const code = e.code;

  if (startedModalOpen) {
    if (code === 'Enter' || code === 'Space') {
      startedModalOpen = false;
      overlayStart.classList.add('hidden');
      tryPointerLock();
    }
    return;
  }

  keys.add(code);

  if (code === 'KeyE' || code === 'Space') {
    if (targetedDoor) {
      e.preventDefault();
      attemptOpenDoor(targetedDoor);
    }
  } else if (code === 'KeyF') {
    if (targetedDoor) {
      e.preventDefault();
      toggleFlag(targetedDoor.targetKey);
    }
  } else if (code === 'KeyH') {
    triggerHint();
  } else if (code === 'KeyM') {
    cycleMapMode();
  } else if (code === 'KeyR') {
    startNewGame(diffSelect.value);
  }
});

window.addEventListener('keyup', (e) => {
  keys.delete(e.code);
});

window.addEventListener('blur', () => {
  keys.clear();
  isDraggingLook = false;
});

// Pointer Lock + Drag-to-Look + Click-to-Interact
viewport.addEventListener('contextmenu', (e) => e.preventDefault());

viewport.addEventListener('mousedown', (e) => {
  if (startedModalOpen) return;

  if (document.pointerLockElement === viewport) {
    if (e.button === 0 && targetedDoor) {
      attemptOpenDoor(targetedDoor);
    } else if (e.button === 2 && targetedDoor) {
      toggleFlag(targetedDoor.targetKey);
    }
    return;
  }

  // Fallback when pointer lock is not active: drag to look, click to interact or lock
  if (e.button === 0) {
    isDraggingLook = true;
    dragMoved = false;
    lastMouseX = e.clientX;
    lastMouseY = e.clientY;
  } else if (e.button === 2 && targetedDoor) {
    toggleFlag(targetedDoor.targetKey);
  }
});

window.addEventListener('mouseup', (e) => {
  if (e.button === 0 && isDraggingLook) {
    isDraggingLook = false;
    if (!dragMoved && !startedModalOpen && !gameOver && !won) {
      if (targetedDoor) {
        attemptOpenDoor(targetedDoor);
      } else {
        tryPointerLock();
      }
    }
  }
});

window.addEventListener('mousemove', (e) => {
  if (startedModalOpen) return;

  if (document.pointerLockElement === viewport) {
    const sens = 0.0022;
    yaw -= e.movementX * sens;
    pitch = Math.max(-1.15, Math.min(1.15, pitch - e.movementY * sens));
  } else if (isDraggingLook) {
    const dx = e.clientX - lastMouseX;
    const dy = e.clientY - lastMouseY;
    if (Math.hypot(dx, dy) > 3) dragMoved = true;
    lastMouseX = e.clientX;
    lastMouseY = e.clientY;
    yaw -= dx * 0.0045;
    pitch = Math.max(-1.15, Math.min(1.15, pitch - dy * 0.0045));
  }
});

// --- Main Loop ---
let prevTime = performance.now();

function animate(now) {
  requestAnimationFrame(animate);
  const dt = Math.min(0.05, (now - prevTime) / 1000);
  prevTime = now;
  const elapsed = now / 1000;

  if (board && !startedModalOpen && !gameOver && !won) {
    // Keyboard smooth turning (ArrowLeft / ArrowRight / Q)
    const turnSpeed = 2.1;
    if (keys.has('ArrowLeft')) yaw += turnSpeed * dt;
    if (keys.has('ArrowRight')) yaw -= turnSpeed * dt;

    // Movement vector relative to camera yaw
    let moveForward = 0;
    let moveRight = 0;
    if (keys.has('KeyW') || keys.has('ArrowUp')) moveForward += 1;
    if (keys.has('KeyS') || keys.has('ArrowDown')) moveForward -= 1;
    if (keys.has('KeyD')) moveRight += 1;
    if (keys.has('KeyA')) moveRight -= 1;

    if (moveForward !== 0 || moveRight !== 0) {
      const len = Math.hypot(moveForward, moveRight);
      moveForward /= len;
      moveRight /= len;

      const fx = -Math.sin(yaw);
      const fz = -Math.cos(yaw);
      const rx = Math.cos(yaw);
      const rz = -Math.sin(yaw);

      const moveSpeed = keys.has('ShiftLeft') || keys.has('ShiftRight') ? 6.6 : 4.5;
      const nextX = playerPos.x + (fx * moveForward + rx * moveRight) * moveSpeed * dt;
      const nextZ = playerPos.z + (fz * moveForward + rz * moveRight) * moveSpeed * dt;

      const resolved = scene3d.resolveCollision(nextX, nextZ);
      playerPos.x = resolved.x;
      playerPos.z = resolved.z;
    }

    // Track current room & check Victory entry into golden Goal chamber
    const curHex = worldToHex(playerPos.x, playerPos.z);
    if (board.cells.has(curHex.key)) {
      if (curHex.key !== currentRoomKey) {
        currentRoomKey = curHex.key;
        if (currentRoomKey === board.goalKey && visited.has(board.goalKey)) {
          triggerVictory();
        }
      }
    }

    // Update live timer
    statTime.textContent = formatTime((now - startedAt) / 1000);
  }

  // Update targeted closed door via crosshair raycast
  if (board && !startedModalOpen && !gameOver && !won) {
    const picked = scene3d.pickTargetedDoor(currentRoomKey);
    const prevKey = targetedDoor ? targetedDoor.edgeKey : null;
    const nextKey = picked ? picked.edgeKey : null;
    targetedDoor = picked;
    if (prevKey !== nextKey) {
      scene3d.highlightedDoorKey = nextKey;
      syncAllVisuals();
    }
  } else {
    targetedDoor = null;
  }

  updateHUD();
  updateDoorPrompt();
  scene3d.update(dt, playerPos, yaw, pitch, elapsed);

  if (board && mapMode !== 'hidden') {
    minimap.render({
      board,
      visited,
      flags,
      playerPos,
      yaw,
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
