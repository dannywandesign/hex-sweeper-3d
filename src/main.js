import { hexToWorld, shortestExploredPath } from './hex.js';
import { generateSolvableBoard, decodeMazeId, randomMazeSeed, DIFFICULTIES } from './solver.js';
import { HoneycombScene } from './scene.js';
import { SoundFX } from './audio.js';
import { RaceSession, createLocalRoomWatcher } from './multiplayer.js';
import { AiRival, AI_LEVELS } from './aiRival.js';

const AI_DESC = {
  easy: '<strong>Easy AI:</strong> Relaxed pace, wanders a bit, and occasionally triggers bombs.',
  medium: '<strong>Medium AI:</strong> Smart deduction at a steady pace with rare missteps.',
  hard: '<strong>Hard AI:</strong> Fast, relentless logical solver that never hits a bomb.',
};

// Every 5-10 seconds, the rival/AI teleports directly to their real current location (no live route copying!)
const RIVAL_TELEPORT_MIN_MS = 5000;
const RIVAL_TELEPORT_MAX_MS = 10000;
// Penalty freeze (ms) before restarting back at START after hitting a bomb in Race / VS AI
const RACE_BOMB_PENALTY_MS = 5000;

// DOM references
const viewport = document.getElementById('viewport');
const diffSelect = document.getElementById('difficulty-select');
const btnNew = document.getElementById('btn-new');
const btnPlay = document.getElementById('btn-play');
const btnRace = document.getElementById('btn-race');
const btnRecenter = document.getElementById('btn-recenter');
const btnMute = document.getElementById('btn-mute');
const btnToggleControls = document.getElementById('btn-toggle-controls');
const btnCloseControls = document.getElementById('btn-close-controls');
const controlsDrawer = document.getElementById('controls-drawer');

const btnRematch = document.getElementById('btn-rematch');
const btnBackWaiting = document.getElementById('btn-back-waiting');
const btnRetrySame = document.getElementById('btn-retry-same');
const btnEndCopyId = document.getElementById('btn-end-copy-id');
const btnPlayAgain = document.getElementById('btn-play-again');
const btnInspect = document.getElementById('btn-inspect');
const btnInspectRetry = document.getElementById('btn-inspect-retry');
const btnInspectNew = document.getElementById('btn-inspect-new');

const statTime = document.getElementById('stat-time');
const mazeIdInput = document.getElementById('maze-id-input');
const btnCopyId = document.getElementById('btn-copy-id');
const btnLoadId = document.getElementById('btn-load-id');
const hoverStatusEl = document.getElementById('hover-status');
const toastEl = document.getElementById('toast');

// Race Lobby Modal elements
const overlayStart = document.getElementById('overlay-start');
const overlayRace = document.getElementById('overlay-race');
const btnCloseRace = document.getElementById('btn-close-race');
const raceTabsEl = document.getElementById('race-tabs');
const tabHost = document.getElementById('tab-host');
const tabJoin = document.getElementById('tab-join');
const tabAi = document.getElementById('tab-ai');
const panelHost = document.getElementById('panel-host');
const panelJoin = document.getElementById('panel-join');
const panelAi = document.getElementById('panel-ai');

const hostSetupView = document.getElementById('host-setup-view');
const hostActiveView = document.getElementById('host-active-view');
const raceHostDiffSelect = document.getElementById('race-host-diff-select');
const hostWaitingDiffSelect = document.getElementById('host-waiting-diff-select');
const btnHostRace = document.getElementById('btn-host-race');
const btnHostBack = document.getElementById('btn-host-back');
const btnHostStartRace = document.getElementById('btn-host-start-race');
const hostP2StatusEl = document.getElementById('host-p2-status');
const hostRoomCodeEl = document.getElementById('host-room-code');
const btnCopyRoomCode = document.getElementById('btn-copy-room-code');
const btnCopyInviteLink = document.getElementById('btn-copy-invite-link');
const wifiHostBtns = [...document.querySelectorAll('.btn-wifi-host')];

const joinSetupView = document.getElementById('join-setup-view');
const guestWaitingView = document.getElementById('guest-waiting-view');
const btnGuestBack = document.getElementById('btn-guest-back');
const guestRoomBadge = document.getElementById('guest-room-badge');
const guestDiffLabel = document.getElementById('guest-diff-label');
const joinRoomInput = document.getElementById('join-room-input');
const btnJoinRace = document.getElementById('btn-join-race');
const wifiJoinBtns = [...document.querySelectorAll('.btn-wifi-join')];
const localRoomsSection = document.getElementById('local-rooms-section');
const localRoomsList = document.getElementById('local-rooms-list');

const raceAiDiffSelect = document.getElementById('race-ai-diff-select');
const aiLevelBtns = [...document.querySelectorAll('.ai-level-btn')];
const aiLevelDescEl = document.getElementById('ai-level-desc');
const btnStartAiRace = document.getElementById('btn-start-ai-race');
const raceLobbyStatus = document.getElementById('race-lobby-status');

// Top-center live race bar & countdown
const raceBar = document.getElementById('race-bar');
const raceYouRoomsEl = document.getElementById('race-you-rooms');
const raceRivalLabelEl = document.getElementById('race-rival-label');
const raceRivalRoomsEl = document.getElementById('race-rival-rooms');
const btnLeaveRace = document.getElementById('btn-leave-race');
const raceCountdownEl = document.getElementById('race-countdown');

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
let gameOver = false;
let won = false;
let detonatedKey = null;
let startedAt = 0;
let finishedElapsedSec = 0;
let controlsExpanded = false;
let startedModalOpen = true;
let playerTransparent = true;

// Local player character state
const piecePos = { x: 0, z: 0 };
let pieceYaw = Math.PI / 2;
let currentRoomKey = null;
let moveQueue = [];
let moveSegment = null;
let hopParity = 1;
let respawning = false;
let respawnTimer = null;
let respawnTickTimer = null;

// Race & Waiting Room state (supports 'online' 2P Wi-Fi/WebRTC and 'ai' opponents)
let raceMode = false;
let raceType = null; // 'online' | 'ai'
let activeRaceTab = 'host'; // 'host' | 'join' | 'ai'
let inWaitingRoom = false; // true while Host or Guest is inside a Waiting Room
let selectedAiLevel = 'medium';
let aiRival = null;
let aiThinkTimer = null;
let aiTravelTimer = null;
let aiRespawnTimer = null;
let rivalTeleportTimer = null;

let raceLockedCountdown = false;
let countdownTimer = null;
let myBombsHit = 0;
let rivalLatestRoomKey = null;
let rivalLatestExploredCount = 0;
let rivalDisplayedRoomsCount = 0;
let rivalIsExploded = false;
let rivalBombsHit = 0;

const raceSession = new RaceSession({
  onStatus: (text, state) => {
    raceLobbyStatus.textContent = text;
    raceLobbyStatus.className = `race-lobby-status ${state === 'error' ? 'error' : state === 'connected' ? 'connected' : ''}`;
  },
  onConnected: (role) => {
    if (role === 'host') {
      // Do NOT auto-start! Keep both players in the Waiting Room until Host clicks "Start Race".
      hostP2StatusEl.textContent = 'Connected ✓';
      hostP2StatusEl.className = 'roster-badge ready';
      btnHostStartRace.disabled = false;
      btnHostStartRace.textContent = 'Start Race';
      // Sync current chosen difficulty to Guest in the Waiting Room
      raceSession.send({ type: 'lobby-config', difficultyId: hostWaitingDiffSelect.value });
      sfx.playSafeReveal(2);
    } else if (role === 'guest') {
      enterGuestWaitingRoom();
      sfx.playSafeReveal(2);
    }
  },
  onMessage: (msg) => {
    if (!msg || typeof msg !== 'object') return;

    if (msg.type === 'lobby-config') {
      const diff = DIFFICULTIES[msg.difficultyId] || DIFFICULTIES.medium;
      guestDiffLabel.textContent = diff.label;
    } else if (msg.type === 'back-to-waiting') {
      if (raceSession.connected) {
        clearTimers();
        raceMode = false;
        raceBar.classList.add('hidden');
        overlayEnd.classList.add('hidden');
        scene3d.setRivalVisible(false);
        overlayRace.classList.remove('hidden');
        if (raceSession.role === 'guest') {
          enterGuestWaitingRoom();
          if (msg.difficultyId && DIFFICULTIES[msg.difficultyId]) {
            guestDiffLabel.textContent = DIFFICULTIES[msg.difficultyId].label;
          }
        }
      }
    } else if (msg.type === 'start') {
      beginSyncedRace(msg.difficultyId, msg.seed, 'online');
    } else if (msg.type === 'pos' && raceMode && raceType === 'online' && board) {
      // Silently track rival's real current room — visual teleport happens on 5-10s ping timer!
      rivalLatestRoomKey = msg.cellKey;
      rivalLatestExploredCount = msg.exploredCount ?? rivalLatestExploredCount;
    } else if (msg.type === 'bomb' && raceMode && raceType === 'online' && board) {
      rivalBombsHit++;
      rivalIsExploded = true;
      rivalLatestRoomKey = board.startKey;
      scene3d.setRivalVisible(false);
      showToast('Rival hit a bomb! 5s penalty before restarting at START.', 'safe', 2800);
    } else if (msg.type === 'respawn' && raceMode && raceType === 'online' && board) {
      rivalIsExploded = false;
      rivalLatestRoomKey = board.startKey;
      scene3d.teleportRivalToCell(board.startKey, 0.72);
    } else if (msg.type === 'win' && raceMode && raceType === 'online' && !won && !gameOver) {
      rivalLatestRoomKey = board.goalKey;
      rivalDisplayedRoomsCount = msg.roomsCleared ?? rivalLatestExploredCount;
      updateRaceHUD();
      scene3d.teleportRivalToCell(board.goalKey, 0);
      finishRace(false, msg.elapsedSec);
    }
  },
  onDisconnected: () => {
    if (raceMode && raceType === 'online') {
      showToast('Other player disconnected from the race.', 'warn', 3500);
      leaveRaceMode(false);
    } else if (inWaitingRoom) {
      if (raceSession.role === 'host') {
        hostP2StatusEl.textContent = 'Waiting...';
        hostP2StatusEl.className = 'roster-badge waiting';
        btnHostStartRace.disabled = true;
        btnHostStartRace.textContent = 'Waiting for Player 2...';
        showToast('Player 2 left the waiting room.', 'warn', 2600);
      } else {
        resetLobbyViews();
        switchRaceTab('join');
        showToast('Host closed the waiting room.', 'warn', 2800);
      }
    }
  },
});

// Watch local open rooms (for 1-click joining across local tabs)
const localRoomWatcher = createLocalRoomWatcher((rooms) => {
  const filtered = rooms.filter((r) => r.code !== raceSession.roomCode);
  if (filtered.length === 0) {
    localRoomsSection.classList.add('hidden');
    localRoomsList.innerHTML = '';
    return;
  }
  localRoomsSection.classList.remove('hidden');
  localRoomsList.innerHTML = '';
  for (const room of filtered) {
    const item = document.createElement('div');
    item.className = 'local-room-item';
    item.innerHTML = `<span><strong>${room.code}</strong> &nbsp;•&nbsp; ${room.difficultyLabel}</span>`;
    const btn = document.createElement('button');
    btn.className = 'btn btn-race btn-xs';
    btn.textContent = 'Join';
    btn.addEventListener('click', () => {
      joinRoomInput.value = room.code;
      raceSession.join(room.code);
    });
    item.appendChild(btn);
    localRoomsList.appendChild(item);
  }
});

// Mouse / camera state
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

function showToast(message, variant = '', durationMs = 3000) {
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

function rivalDisplayName() {
  if (raceType === 'ai') {
    const label = AI_LEVELS[selectedAiLevel]?.label || 'Medium';
    return `AI (${label})`;
  }
  return 'RIVAL';
}

function updateRaceHUD() {
  if (!raceMode) return;
  raceYouRoomsEl.textContent = `${visited.size}`;
  raceRivalLabelEl.textContent = rivalDisplayName();
  raceRivalRoomsEl.textContent = `${rivalDisplayedRoomsCount}`;
}

function clearTimers() {
  if (respawnTimer) {
    clearTimeout(respawnTimer);
    respawnTimer = null;
  }
  if (respawnTickTimer) {
    clearInterval(respawnTickTimer);
    respawnTickTimer = null;
  }
  if (countdownTimer) {
    clearInterval(countdownTimer);
    countdownTimer = null;
  }
  if (aiThinkTimer) {
    clearTimeout(aiThinkTimer);
    aiThinkTimer = null;
  }
  if (aiTravelTimer) {
    clearTimeout(aiTravelTimer);
    aiTravelTimer = null;
  }
  if (aiRespawnTimer) {
    clearTimeout(aiRespawnTimer);
    aiRespawnTimer = null;
  }
  if (rivalTeleportTimer) {
    clearTimeout(rivalTeleportTimer);
    rivalTeleportTimer = null;
  }
  respawning = false;
  raceLockedCountdown = false;
  raceCountdownEl.classList.add('hidden');
}

/**
 * Every 5–10 seconds, teleports the Rival / AI directly to wherever they are right now
 * (with a coral pulse ring) so players get periodic updates without being able to copy routes.
 */
function scheduleNextRivalTeleport() {
  if (rivalTeleportTimer) clearTimeout(rivalTeleportTimer);
  if (!raceMode || won || gameOver || !board) return;

  const waitMs =
    RIVAL_TELEPORT_MIN_MS + Math.random() * (RIVAL_TELEPORT_MAX_MS - RIVAL_TELEPORT_MIN_MS);

  rivalTeleportTimer = setTimeout(() => {
    rivalTeleportTimer = null;
    if (!raceMode || won || gameOver || !board) return;

    if (!rivalIsExploded && rivalLatestRoomKey) {
      const offsetZ = rivalLatestRoomKey === board.startKey ? 0.72 : 0;
      scene3d.teleportRivalToCell(rivalLatestRoomKey, offsetZ);
      rivalDisplayedRoomsCount = rivalLatestExploredCount;
      updateRaceHUD();
    }

    scheduleNextRivalTeleport();
  }, waitMs);
}

function startNewGame(difficultyId = diffSelect.value, forcedSeed = null, { isRace = false } = {}) {
  clearTimers();
  const seed = forcedSeed !== null ? forcedSeed : randomMazeSeed();
  board = generateSolvableBoard(difficultyId, seed);

  if (diffSelect.value !== board.difficulty.id) {
    diffSelect.value = board.difficulty.id;
  }
  mazeIdInput.value = board.mazeId;
  if (!isRace) {
    try {
      const url = new URL(window.location.href);
      url.searchParams.delete('race');
      url.searchParams.set('maze', board.mazeId);
      window.history.replaceState({}, '', url.toString());
    } catch {
      // Ignore history API restrictions
    }
  }

  visited = new Set();
  flags = new Set();
  gameOver = false;
  won = false;
  detonatedKey = null;
  myBombsHit = 0;
  rivalBombsHit = 0;
  rivalIsExploded = false;
  startedAt = performance.now();
  finishedElapsedSec = 0;
  moveQueue = [];
  moveSegment = null;

  const startCell = board.cells.get(board.startKey);
  const worldStart = hexToWorld(startCell.q, startCell.r);
  piecePos.x = worldStart.x;
  piecePos.z = isRace ? worldStart.z - 0.72 : worldStart.z;
  pieceYaw = Math.PI / 2;
  currentRoomKey = board.startKey;

  rivalLatestRoomKey = board.startKey;

  scene3d.buildBoard(board);
  scene3d.setPlayerTransparency(playerTransparent);
  scene3d.setCharacterTransform(piecePos.x, piecePos.z, pieceYaw, 0);
  scene3d.setRivalTransform(worldStart.x, worldStart.z + 0.72, Math.PI / 2, 0);
  scene3d.setRivalVisible(isRace);

  revealSafeRoom(board.startKey, { silent: true });
  rivalLatestExploredCount = visited.size;
  rivalDisplayedRoomsCount = visited.size;

  overlayEnd.classList.add('hidden');
  inspectBar.classList.add('hidden');
  statTime.textContent = '00:00';
  syncAllVisuals();
  updateRaceHUD();
}

function beginSyncedRace(difficultyId, seed, type = 'online') {
  inWaitingRoom = false;
  raceMode = true;
  raceType = type;
  startedModalOpen = false;
  overlayStart.classList.add('hidden');
  overlayRace.classList.add('hidden');
  raceBar.classList.remove('hidden');
  diffSelect.disabled = true;
  btnNew.disabled = true;
  mazeIdInput.disabled = true;
  btnLoadId.disabled = true;

  startNewGame(difficultyId, seed, { isRace: true });

  if (type === 'ai') {
    aiRival = new AiRival(board, selectedAiLevel);
    rivalLatestExploredCount = aiRival.visited.size;
    rivalDisplayedRoomsCount = aiRival.visited.size;
  } else {
    aiRival = null;
  }
  updateRaceHUD();

  // 3 - 2 - 1 - GO synchronized countdown
  raceLockedCountdown = true;
  let count = 3;
  raceCountdownEl.textContent = String(count);
  raceCountdownEl.classList.remove('hidden');
  sfx.playFlag(true);

  countdownTimer = setInterval(() => {
    count--;
    if (count > 0) {
      raceCountdownEl.textContent = String(count);
      sfx.playFlag(true);
    } else if (count === 0) {
      raceCountdownEl.textContent = 'GO!';
      sfx.playVictory();
      raceLockedCountdown = false;
      startedAt = performance.now();
      scheduleNextRivalTeleport();
      if (raceType === 'ai' && aiRival) {
        scheduleNextAiMove();
      }
    } else {
      clearInterval(countdownTimer);
      countdownTimer = null;
      raceCountdownEl.classList.add('hidden');
    }
  }, 820);
}

function scheduleNextAiMove() {
  if (!raceMode || raceType !== 'ai' || !aiRival || won || gameOver || raceLockedCountdown) return;
  if (aiThinkTimer) clearTimeout(aiThinkTimer);

  aiThinkTimer = setTimeout(() => {
    aiThinkTimer = null;
    if (!raceMode || raceType !== 'ai' || !aiRival || won || gameOver) return;

    const move = aiRival.chooseNextMove();
    if (!move || !move.path || move.path.length < 2) return;

    const steps = move.path.length - 1;
    const hopMs = 1000 / (aiRival.level.jumpSpeed || 3.5);
    const totalTravelMs = Math.max(220, steps * hopMs);

    // Real-time AI simulation; visual appearance teleports to latest cell every 5-10 seconds!
    aiTravelTimer = setTimeout(() => {
      aiTravelTimer = null;
      if (!raceMode || raceType !== 'ai' || !aiRival || won || gameOver) return;

      const outcome = aiRival.applyArrival(move.targetKey);
      rivalLatestRoomKey = aiRival.currentKey;
      rivalLatestExploredCount = aiRival.visited.size;
      rivalBombsHit = aiRival.bombsHit;

      if (outcome === 'win') {
        const elapsed = (performance.now() - startedAt) / 1000;
        rivalDisplayedRoomsCount = aiRival.visited.size;
        updateRaceHUD();
        scene3d.teleportRivalToCell(board.goalKey, 0);
        finishRace(false, elapsed);
        return;
      }

      if (outcome === 'bomb') {
        rivalIsExploded = true;
        rivalLatestRoomKey = board.startKey;
        scene3d.setRivalVisible(false);
        showToast(
          `${rivalDisplayName()} hit a bomb! 5s penalty before restarting at START.`,
          'safe',
          2800
        );

        aiRespawnTimer = setTimeout(() => {
          aiRespawnTimer = null;
          if (!raceMode || raceType !== 'ai' || !aiRival || won || gameOver) return;
          aiRival.respawnAtStart();
          rivalIsExploded = false;
          rivalLatestRoomKey = board.startKey;
          scene3d.teleportRivalToCell(board.startKey, 0.72);
          scheduleNextAiMove();
        }, RACE_BOMB_PENALTY_MS);
        return;
      }

      scheduleNextAiMove();
    }, totalTravelMs);
  }, aiRival.nextThinkDelayMs());
}

function leaveRaceMode(sendDisconnect = true) {
  if (sendDisconnect) {
    raceSession.disconnect();
  }
  clearTimers();
  raceMode = false;
  raceType = null;
  aiRival = null;
  inWaitingRoom = false;
  raceBar.classList.add('hidden');
  scene3d.setRivalVisible(false);
  diffSelect.disabled = false;
  btnNew.disabled = false;
  mazeIdInput.disabled = false;
  btnLoadId.disabled = false;
  resetLobbyViews();
}

function loadMazeFromInput() {
  if (raceMode) return;
  const decoded = decodeMazeId(mazeIdInput.value, diffSelect.value);
  if (!decoded) {
    showToast('Enter a valid Maze ID (e.g. M-4K9Z2B).', 'warn', 2400);
    if (board) mazeIdInput.value = board.mazeId;
    return;
  }
  mazeIdInput.blur();
  startNewGame(decoded.difficultyId, decoded.seed);
  showToast(`Loaded Maze ${decoded.mazeId} (${board.difficulty.label})`, 'safe', 2400);
}

async function copyText(text, label) {
  try {
    await navigator.clipboard.writeText(text);
    showToast(`Copied ${label}: ${text}`, 'safe', 2800);
  } catch {
    showToast(`${label}: ${text}`, 'safe', 3200);
  }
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

  if (!silent && newlyRevealed.length > 0) {
    newlyRevealed.forEach((_, idx) => sfx.playSafeReveal(idx));
    if (newlyRevealed.length > 1) {
      showToast(`Clear chamber! ${newlyRevealed.length} connected safe rooms unlocked.`, 'safe', 2200);
    }
  }

  updateRaceHUD();
  return newlyRevealed;
}

function handleRoomClick(cellKey) {
  if (!board || gameOver || won || startedModalOpen || raceLockedCountdown || respawning || !cellKey) {
    return;
  }
  if (moveSegment && moveSegment.entersUnvisited) return;

  const isVis = visited.has(cellKey);
  const isFront = isFrontierCell(cellKey);
  if (!isVis && !isFront) return;

  if (flags.has(cellKey)) {
    sfx.playBlocked();
    showToast('Room is locked with a Bomb Flag! Right-click or press A to unflag first.', 'warn', 2400);
    return;
  }

  if (cellKey === currentRoomKey && !moveSegment) {
    return;
  }

  const originKey = moveSegment ? moveSegment.toKey : currentRoomKey;
  const path = shortestExploredPath(board.cells, visited, originKey, cellKey);
  if (!path || path.length < 1) {
    sfx.playBlocked();
    return;
  }

  moveQueue = path.slice(1);
  if (!moveSegment && moveQueue.length > 0) {
    beginNextMoveStep();
  }
}

function beginNextMoveStep() {
  if (moveQueue.length === 0) {
    moveSegment = null;
    syncAllVisuals();
    return;
  }

  const nextKey = moveQueue.shift();
  const fromCell = board.cells.get(currentRoomKey);
  const toCell = board.cells.get(nextKey);
  const fromPos = hexToWorld(fromCell.q, fromCell.r);
  const toPos = hexToWorld(toCell.q, toCell.r);
  const entersUnvisited = !visited.has(nextKey);

  hopParity *= -1;
  sfx.playJump();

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
  scene3d.setCharacterTransform(piecePos.x, piecePos.z, pieceYaw, 0);
  moveSegment = null;

  if (seg.entersUnvisited) {
    if (board.mines.has(currentRoomKey)) {
      moveQueue = [];
      myBombsHit++;
      sfx.playExplosion();
      scene3d.triggerExplosion(currentRoomKey);

      if (raceMode) {
        flags.add(currentRoomKey);
        respawning = true;
        if (raceType === 'online') {
          raceSession.send({ type: 'bomb', cellKey: currentRoomKey });
        }
        syncAllVisuals();

        let secsLeft = Math.round(RACE_BOMB_PENALTY_MS / 1000);
        showToast(
          `BOOM! 5s penalty — restarting at START in ${secsLeft}s...`,
          'warn',
          RACE_BOMB_PENALTY_MS + 200
        );
        if (respawnTickTimer) clearInterval(respawnTickTimer);
        respawnTickTimer = setInterval(() => {
          secsLeft--;
          if (secsLeft > 0 && respawning && raceMode && !won && !gameOver) {
            showToast(
              `BOOM! 5s penalty — restarting at START in ${secsLeft}s...`,
              'warn',
              1500
            );
          } else {
            clearInterval(respawnTickTimer);
            respawnTickTimer = null;
          }
        }, 1000);

        respawnTimer = setTimeout(() => {
          if (respawnTickTimer) {
            clearInterval(respawnTickTimer);
            respawnTickTimer = null;
          }
          if (!raceMode || won || gameOver) return;
          const startCell = board.cells.get(board.startKey);
          const ws = hexToWorld(startCell.q, startCell.r);
          currentRoomKey = board.startKey;
          piecePos.x = ws.x;
          piecePos.z = ws.z - 0.72;
          pieceYaw = Math.PI / 2;
          respawning = false;
          scene3d.respawnPlayer();
          scene3d.setCharacterTransform(piecePos.x, piecePos.z, pieceYaw, 0);
          if (raceType === 'online') {
            raceSession.send({ type: 'respawn', cellKey: board.startKey });
          }
          showToast('Back at START — keep racing!', '', 1800);
          refreshHover();
        }, RACE_BOMB_PENALTY_MS);
        return;
      }

      // Solo mode: instant death
      gameOver = true;
      detonatedKey = currentRoomKey;
      finishedElapsedSec = (performance.now() - startedAt) / 1000;
      syncAllVisuals();
      setTimeout(() => {
        if (gameOver) showEndModal(false);
      }, 1350);
      return;
    }

    revealSafeRoom(currentRoomKey);
    syncAllVisuals();

    if (currentRoomKey === board.goalKey) {
      moveQueue = [];
      if (raceMode) {
        const elapsed = (performance.now() - startedAt) / 1000;
        if (raceType === 'online') {
          raceSession.send({
            type: 'win',
            elapsedSec: elapsed,
            roomsCleared: visited.size,
            bombsHit: myBombsHit,
          });
        }
        finishRace(true, elapsed);
      } else {
        triggerVictory();
      }
      return;
    }
  }

  // Send latest position silently so rival's 5-10s teleport ping always knows where we are
  if (raceMode && raceType === 'online') {
    raceSession.send({
      type: 'pos',
      cellKey: currentRoomKey,
      exploredCount: visited.size,
    });
  }

  if (moveQueue.length > 0) {
    beginNextMoveStep();
  } else {
    refreshHover();
  }
}

function toggleFlag(cellKey) {
  if (!board || gameOver || won || raceLockedCountdown || respawning) return;
  if (visited.has(cellKey)) return;
  if (cellKey === board.goalKey) return;
  if (!isFrontierCell(cellKey)) return;

  if (flags.has(cellKey)) {
    flags.delete(cellKey);
    sfx.playFlag(false);
  } else {
    flags.add(cellKey);
    sfx.playFlag(true);
  }

  syncAllVisuals();
  refreshHover();
}

function toggleTransparency() {
  playerTransparent = scene3d.setPlayerTransparency(!playerTransparent);
  showToast(
    `Character Transparency: ${playerTransparent ? 'ON' : 'OFF'} (Press T to toggle)`,
    '',
    2000
  );
}

function setControlsExpanded(next) {
  controlsExpanded = next;
  controlsDrawer.classList.toggle('hidden', !controlsExpanded);
  btnToggleControls.setAttribute('aria-expanded', String(controlsExpanded));
  btnToggleControls.textContent = controlsExpanded ? 'Keybinds & Help ▾' : 'Keybinds & Help ▴';
}

function triggerVictory() {
  if (won || gameOver) return;
  won = true;
  finishedElapsedSec = (performance.now() - startedAt) / 1000;
  sfx.playVictory();
  syncAllVisuals();
  showEndModal(true);
}

function finishRace(youWon, winnerElapsedSec) {
  if (won || gameOver) return;
  clearTimers();
  won = youWon;
  gameOver = !youWon;
  finishedElapsedSec = (performance.now() - startedAt) / 1000;
  if (youWon) sfx.playVictory();
  else sfx.playBlocked();
  syncAllVisuals();

  const isHostOnline = raceType === 'online' && raceSession.role === 'host';
  const isAi = raceType === 'ai';

  btnRematch.classList.toggle('hidden', !(isAi || isHostOnline));
  btnBackWaiting.classList.toggle('hidden', !isHostOnline);
  btnRetrySame.classList.add('hidden');
  btnPlayAgain.textContent = 'Exit to Solo';

  const oppName = rivalDisplayName();
  if (youWon) {
    endBadge.textContent = '🏆 RACE VICTORY';
    endBadge.className = 'modal-badge victory';
    endTitle.textContent = `You Beat ${oppName}!`;
    endDesc.textContent = `You reached EXIT first on Maze ${board.mazeId} in ${formatTime(winnerElapsedSec)}!`;
  } else {
    endBadge.textContent = '⚔ RACE FINISHED';
    endBadge.className = 'modal-badge danger';
    endTitle.textContent = `${oppName} Reached EXIT First!`;
    endDesc.textContent =
      raceType === 'online' && raceSession.role === 'guest'
        ? `${oppName} finished Maze ${board.mazeId} in ${formatTime(winnerElapsedSec)}. Waiting for Host to start a rematch or return to Waiting Room.`
        : `${oppName} finished Maze ${board.mazeId} in ${formatTime(winnerElapsedSec)}. Ready for a rematch?`;
  }

  endStats.innerHTML = `
    <div class="stat-box">
      <span class="stat-label">WINNING TIME</span>
      <span class="stat-val">${formatTime(winnerElapsedSec)}</span>
    </div>
    <div class="stat-box">
      <span class="stat-label">MAZE ID</span>
      <span class="stat-val">${board.mazeId}</span>
    </div>
    <div class="stat-box">
      <span class="stat-label">YOUR BOMBS HIT</span>
      <span class="stat-val">${myBombsHit}</span>
    </div>
  `;
  overlayEnd.classList.remove('hidden');
}

function showEndModal(isVictory) {
  btnRematch.classList.add('hidden');
  btnBackWaiting.classList.add('hidden');
  btnRetrySame.classList.remove('hidden');
  btnPlayAgain.textContent = 'New Maze';

  const safeTotal = board.cells.size - board.mines.size;
  if (isVictory) {
    endBadge.textContent = '★ ESCAPED';
    endBadge.className = 'modal-badge victory';
    endTitle.textContent = 'Honeycomb Escaped!';
    endDesc.textContent =
      'You jumped from START to EXIT without landing on a single bomb.';
  } else {
    endBadge.textContent = '✹ DETONATED';
    endBadge.className = 'modal-badge danger';
    endTitle.textContent = 'Bomb Triggered!';
    endDesc.textContent =
      'Your explorer landed on a hidden bomb and exploded. Inspect the board to see every bomb location.';
  }

  endStats.innerHTML = `
    <div class="stat-box">
      <span class="stat-label">TIME</span>
      <span class="stat-val">${formatTime(finishedElapsedSec)}</span>
    </div>
    <div class="stat-box">
      <span class="stat-label">MAZE ID</span>
      <span class="stat-val">${board.mazeId}</span>
    </div>
    <div class="stat-box">
      <span class="stat-label">ROOMS CLEARED</span>
      <span class="stat-val">${visited.size} / ${safeTotal}</span>
    </div>
  `;
  overlayEnd.classList.remove('hidden');
}

function syncAllVisuals() {
  scene3d.syncState({
    visited,
    flags,
    gameOver,
    won,
    detonatedKey,
  });
}

function refreshHover() {
  if (
    !board ||
    startedModalOpen ||
    !overlayRace.classList.contains('hidden') ||
    gameOver ||
    won ||
    pointerDown ||
    raceLockedCountdown ||
    respawning
  ) {
    scene3d.setHoverHex(null, null);
    hoverStatusEl.classList.add('hidden');
    viewport.classList.remove('can-click');
    return;
  }

  const picked = scene3d.pickHexAtClientPos(lastClientX, lastClientY);
  if (!picked) {
    scene3d.setHoverHex(null, null);
    hoverStatusEl.classList.add('hidden');
    viewport.classList.remove('can-click');
    return;
  }

  const isVis = visited.has(picked);
  const isFront = isFrontierCell(picked);

  if (!isVis && !isFront) {
    scene3d.setHoverHex(null, null);
    hoverStatusEl.classList.add('hidden');
    viewport.classList.remove('can-click');
    return;
  }

  const isFlagged = flags.has(picked);
  const isGoal = picked === board.goalKey;
  let status = 'visited';

  if (isFlagged) {
    status = 'flagged';
    viewport.classList.add('can-click');
    hoverStatusEl.className = 'hover-status flagged';
    hoverStatusEl.textContent = '⚑ Flagged Bomb • Right-Click / A to Unflag';
  } else if (isGoal && isFront) {
    status = 'goal';
    viewport.classList.add('can-click');
    hoverStatusEl.className = 'hover-status goal';
    hoverStatusEl.textContent = 'EXIT — Click to Jump & Escape!';
  } else if (isFront) {
    status = 'frontier';
    viewport.classList.add('can-click');
    hoverStatusEl.className = 'hover-status';
    hoverStatusEl.textContent = 'Sealed Room (?) — Left-Click to Jump • Right-Click / A to Flag';
  } else {
    status = 'visited';
    viewport.classList.add('can-click');
    const clue = board.clues.get(picked);
    hoverStatusEl.className = 'hover-status safe';
    hoverStatusEl.textContent =
      picked === currentRoomKey
        ? `Your Explorer is here (${clue} adjacent bomb${clue === 1 ? '' : 's'})`
        : `Safe Chamber (${clue} adjacent bomb${clue === 1 ? '' : 's'}) — Click to Jump Here`;
  }

  scene3d.setHoverHex(picked, status);
}

// --- Race Lobby & Waiting Room Management ---

function switchRaceTab(tabId) {
  if (inWaitingRoom) return; // Locked while inside a Waiting Room!
  activeRaceTab = tabId;

  tabHost.classList.toggle('active', tabId === 'host');
  tabHost.setAttribute('aria-selected', String(tabId === 'host'));
  tabJoin.classList.toggle('active', tabId === 'join');
  tabJoin.setAttribute('aria-selected', String(tabId === 'join'));
  tabAi.classList.toggle('active', tabId === 'ai');
  tabAi.setAttribute('aria-selected', String(tabId === 'ai'));

  panelHost.classList.toggle('hidden', tabId !== 'host');
  panelJoin.classList.toggle('hidden', tabId !== 'join');
  panelAi.classList.toggle('hidden', tabId !== 'ai');
  raceLobbyStatus.classList.add('hidden');

  if (tabId === 'join') {
    localRoomWatcher.refresh();
  }
}

function resetLobbyViews() {
  inWaitingRoom = false;
  raceTabsEl.classList.remove('hidden');
  hostSetupView.classList.remove('hidden');
  hostActiveView.classList.add('hidden');
  joinSetupView.classList.remove('hidden');
  guestWaitingView.classList.add('hidden');
  hostP2StatusEl.textContent = 'Waiting...';
  hostP2StatusEl.className = 'roster-badge waiting';
  btnHostStartRace.disabled = true;
  btnHostStartRace.textContent = 'Waiting for Player 2...';
  raceLobbyStatus.classList.add('hidden');
}

function enterHostWaitingRoom(customRoomCode = undefined) {
  const chosenDiffId = raceHostDiffSelect.value;
  const chosenDiff = DIFFICULTIES[chosenDiffId] || DIFFICULTIES.medium;
  const code = raceSession.host(customRoomCode, chosenDiff.label);

  inWaitingRoom = true;
  hostRoomCodeEl.textContent = code;
  hostWaitingDiffSelect.value = chosenDiffId;
  hostP2StatusEl.textContent = 'Waiting...';
  hostP2StatusEl.className = 'roster-badge waiting';
  btnHostStartRace.disabled = true;
  btnHostStartRace.textContent = 'Waiting for Player 2...';

  // Hide tabs so Host cannot accidentally switch to Join Race while hosting!
  raceTabsEl.classList.add('hidden');
  panelHost.classList.remove('hidden');
  panelJoin.classList.add('hidden');
  panelAi.classList.add('hidden');
  hostSetupView.classList.add('hidden');
  hostActiveView.classList.remove('hidden');
}

function enterGuestWaitingRoom() {
  inWaitingRoom = true;
  guestRoomBadge.textContent = `ROOM: ${raceSession.roomCode || 'JOINED'}`;
  raceTabsEl.classList.add('hidden');
  panelHost.classList.add('hidden');
  panelJoin.classList.remove('hidden');
  panelAi.classList.add('hidden');
  joinSetupView.classList.add('hidden');
  guestWaitingView.classList.remove('hidden');
}

function openRaceLobby(initialTab = 'host') {
  startedModalOpen = false;
  overlayStart.classList.add('hidden');
  overlayEnd.classList.add('hidden');

  raceHostDiffSelect.value = diffSelect.value;
  raceAiDiffSelect.value = diffSelect.value;

  if (!inWaitingRoom) {
    resetLobbyViews();
    switchRaceTab(initialTab);
  }
  overlayRace.classList.remove('hidden');
}

// --- Event Listeners ---

btnPlay.addEventListener('click', () => {
  startedModalOpen = false;
  overlayStart.classList.add('hidden');
});

btnRace.addEventListener('click', () => openRaceLobby('host'));

tabHost.addEventListener('click', () => switchRaceTab('host'));
tabJoin.addEventListener('click', () => switchRaceTab('join'));
tabAi.addEventListener('click', () => switchRaceTab('ai'));

btnCloseRace.addEventListener('click', () => {
  overlayRace.classList.add('hidden');
  if (!raceMode && (inWaitingRoom || raceSession.role)) {
    raceSession.disconnect();
    resetLobbyViews();
  }
});

btnHostRace.addEventListener('click', () => enterHostWaitingRoom());

wifiHostBtns.forEach((btn) => {
  btn.addEventListener('click', () => {
    enterHostWaitingRoom(btn.dataset.wifiCode);
  });
});

hostWaitingDiffSelect.addEventListener('change', () => {
  const diffId = hostWaitingDiffSelect.value;
  const diff = DIFFICULTIES[diffId] || DIFFICULTIES.medium;
  raceHostDiffSelect.value = diffId;
  raceSession.setDifficultyLabel(diff.label);
  if (raceSession.connected) {
    raceSession.send({ type: 'lobby-config', difficultyId: diffId });
  }
});

btnHostStartRace.addEventListener('click', () => {
  if (!raceSession.connected || raceSession.role !== 'host') return;
  const difficultyId = hostWaitingDiffSelect.value;
  const seed = randomMazeSeed();
  raceSession.send({ type: 'start', difficultyId, seed });
  beginSyncedRace(difficultyId, seed, 'online');
});

btnHostBack.addEventListener('click', () => {
  raceSession.disconnect();
  resetLobbyViews();
  switchRaceTab('host');
});

btnGuestBack.addEventListener('click', () => {
  raceSession.disconnect();
  resetLobbyViews();
  switchRaceTab('join');
});

btnCopyRoomCode.addEventListener('click', () => {
  if (raceSession.roomCode) {
    copyText(raceSession.roomCode, 'Room Code');
  }
});

btnCopyInviteLink.addEventListener('click', () => {
  if (raceSession.roomCode) {
    const url = new URL(window.location.href);
    url.searchParams.delete('maze');
    url.searchParams.set('race', raceSession.roomCode);
    copyText(url.toString(), 'Invite Link');
  }
});

wifiJoinBtns.forEach((btn) => {
  btn.addEventListener('click', () => {
    if (inWaitingRoom) return;
    joinRoomInput.value = btn.dataset.wifiCode;
    raceSession.join(btn.dataset.wifiCode);
  });
});

btnJoinRace.addEventListener('click', () => {
  if (inWaitingRoom) return;
  raceSession.join(joinRoomInput.value);
});

joinRoomInput.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') {
    e.preventDefault();
    if (!inWaitingRoom) raceSession.join(joinRoomInput.value);
  }
});

aiLevelBtns.forEach((btn) => {
  btn.addEventListener('click', () => {
    selectedAiLevel = btn.dataset.aiLevel || 'medium';
    aiLevelBtns.forEach((b) => b.classList.toggle('active', b === btn));
    aiLevelDescEl.innerHTML = AI_DESC[selectedAiLevel] || AI_DESC.medium;
  });
});

btnStartAiRace.addEventListener('click', () => {
  const difficultyId = raceAiDiffSelect.value;
  const seed = randomMazeSeed();
  beginSyncedRace(difficultyId, seed, 'ai');
});

btnLeaveRace.addEventListener('click', () => {
  leaveRaceMode(true);
  startNewGame(diffSelect.value);
  showToast('Left Race Mode. Back in Solo mode.', '', 2400);
});

btnRematch.addEventListener('click', () => {
  if (raceMode && raceType === 'ai') {
    const difficultyId = board.difficulty.id;
    const seed = randomMazeSeed();
    beginSyncedRace(difficultyId, seed, 'ai');
    return;
  }
  if (!raceMode || !raceSession.connected || raceSession.role !== 'host') {
    leaveRaceMode(true);
    startNewGame(diffSelect.value);
    return;
  }
  const difficultyId = hostWaitingDiffSelect.value || board.difficulty.id;
  const seed = randomMazeSeed();
  raceSession.send({ type: 'start', difficultyId, seed });
  beginSyncedRace(difficultyId, seed, 'online');
});

btnBackWaiting.addEventListener('click', () => {
  if (!raceSession.connected || raceSession.role !== 'host') return;
  clearTimers();
  raceMode = false;
  raceBar.classList.add('hidden');
  overlayEnd.classList.add('hidden');
  scene3d.setRivalVisible(false);

  inWaitingRoom = true;
  raceTabsEl.classList.add('hidden');
  panelHost.classList.remove('hidden');
  panelJoin.classList.add('hidden');
  panelAi.classList.add('hidden');
  hostSetupView.classList.add('hidden');
  hostActiveView.classList.remove('hidden');
  hostP2StatusEl.textContent = 'Connected ✓';
  hostP2StatusEl.className = 'roster-badge ready';
  btnHostStartRace.disabled = false;
  btnHostStartRace.textContent = 'Start Race';
  overlayRace.classList.remove('hidden');

  raceSession.send({ type: 'back-to-waiting', difficultyId: hostWaitingDiffSelect.value });
});

btnNew.addEventListener('click', () => {
  if (!raceMode) startNewGame(diffSelect.value);
});
diffSelect.addEventListener('change', () => {
  if (!raceMode) startNewGame(diffSelect.value);
});
btnCopyId.addEventListener('click', () => {
  if (board) copyText(board.mazeId, 'Maze ID');
});
btnLoadId.addEventListener('click', () => loadMazeFromInput());
mazeIdInput.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') {
    e.preventDefault();
    loadMazeFromInput();
  }
});
btnRecenter.addEventListener('click', () => scene3d.resetCamera({ instant: false }));
btnToggleControls.addEventListener('click', () => setControlsExpanded(!controlsExpanded));
btnCloseControls.addEventListener('click', () => setControlsExpanded(false));

btnMute.addEventListener('click', () => {
  const muted = sfx.toggleMute();
  btnMute.textContent = muted ? '🔇' : '🔊';
});

btnEndCopyId.addEventListener('click', () => {
  if (board) copyText(board.mazeId, 'Maze ID');
});
btnRetrySame.addEventListener('click', () => startNewGame(board.difficulty.id, board.seed));
btnPlayAgain.addEventListener('click', () => {
  if (raceMode) leaveRaceMode(true);
  startNewGame(diffSelect.value);
});

btnInspect.addEventListener('click', () => {
  overlayEnd.classList.add('hidden');
  inspectBar.classList.remove('hidden');
  inspectStatus.textContent = won ? 'Inspecting escaped honeycomb' : 'Inspecting detonated honeycomb';
});

btnInspectRetry.addEventListener('click', () => {
  if (raceMode) leaveRaceMode(true);
  startNewGame(board.difficulty.id, board.seed);
});
btnInspectNew.addEventListener('click', () => {
  if (raceMode) leaveRaceMode(true);
  startNewGame(diffSelect.value);
});

// Mouse & Wheel Point-and-Click + Orbit/Pan/Zoom
viewport.addEventListener('contextmenu', (e) => e.preventDefault());

viewport.addEventListener('mousedown', (e) => {
  if (startedModalOpen || !overlayRace.classList.contains('hidden')) return;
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

  if (!wasDragged && !startedModalOpen && !gameOver && !won && overlayRace.classList.contains('hidden')) {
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
    if (startedModalOpen || !overlayRace.classList.contains('hidden')) return;
    e.preventDefault();
    scene3d.zoomCamera(Math.sign(e.deltaY) * 4.2);
  },
  { passive: false }
);

// Keyboard shortcuts (A flags hovered room; T toggles transparency)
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

  if (!overlayRace.classList.contains('hidden')) {
    if (code === 'Escape') btnCloseRace.click();
    return;
  }

  keysHeld.add(code);

  if (code === 'KeyA') {
    if (!gameOver && !won) {
      const targetKey = scene3d.pickHexAtClientPos(lastClientX, lastClientY);
      if (targetKey) toggleFlag(targetKey);
    }
  } else if (code === 'KeyT') {
    toggleTransparency();
  } else if (code === 'KeyC') {
    scene3d.resetCamera({ instant: false });
  } else if (code === 'KeyR') {
    if (!raceMode) startNewGame(diffSelect.value);
  } else if (code === 'KeyK' || e.key === '?') {
    setControlsExpanded(!controlsExpanded);
  } else if (code === 'Escape' && controlsExpanded) {
    setControlsExpanded(false);
  } else if (e.key === '+' || e.key === '=') {
    scene3d.zoomCamera(-4.5);
  } else if (e.key === '-' || e.key === '_') {
    scene3d.zoomCamera(4.5);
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

  if (!startedModalOpen && overlayRace.classList.contains('hidden')) {
    if (keysHeld.has('KeyQ') || keysHeld.has('ArrowLeft')) {
      scene3d.orbitCamera(1.8 * dt, 0);
    }
    if (keysHeld.has('KeyE') || keysHeld.has('ArrowRight')) {
      scene3d.orbitCamera(-1.8 * dt, 0);
    }
  }

  // Local player jump arc
  let isJumping = false;
  let jumpProgress = 0;
  if (moveSegment && !gameOver && !won) {
    isJumping = true;
    const jumpSpeed = moveSegment.entersUnvisited ? 2.8 : 3.9;
    moveSegment.progress += dt * jumpSpeed;

    const dx = moveSegment.toPos.x - moveSegment.fromPos.x;
    const dz = moveSegment.toPos.z - moveSegment.fromPos.z;
    const targetYaw = Math.atan2(dx, dz);
    let diff = targetYaw - pieceYaw;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    pieceYaw += diff * Math.min(1, dt * 18);

    if (moveSegment.progress >= 1) {
      completeMoveStep(moveSegment);
      isJumping = false;
      jumpProgress = 0;
    } else {
      const t = moveSegment.progress;
      jumpProgress = t;
      const smooth = t * t * (3 - 2 * t);
      const jumpY = Math.sin(Math.PI * t) * 4.1;
      piecePos.x = moveSegment.fromPos.x + dx * smooth;
      piecePos.z = moveSegment.fromPos.z + dz * smooth;
      scene3d.setCharacterTransform(piecePos.x, piecePos.z, pieceYaw, jumpY);
    }
  }

  if (board && !startedModalOpen && !gameOver && !won && !raceLockedCountdown) {
    statTime.textContent = formatTime((now - startedAt) / 1000);
  }

  scene3d.update(dt, elapsed, isJumping, jumpProgress, hopParity, false, 0, 1);
}

// Boot initial game (supports ?race=HEX-XXXX / ?race=WIFI-1 invite links AND ?maze=M-XXXXXX links!)
const urlParams = new URLSearchParams(window.location.search);
const raceParam = urlParams.get('race');
const mazeParam = urlParams.get('maze');
const decodedFromUrl = mazeParam ? decodeMazeId(mazeParam, 'medium') : null;

if (decodedFromUrl) {
  startNewGame(decodedFromUrl.difficultyId, decodedFromUrl.seed);
} else {
  startNewGame('medium');
}

if (raceParam) {
  openRaceLobby('join');
  joinRoomInput.value = raceParam.toUpperCase();
  raceSession.join(raceParam);
}

requestAnimationFrame(animate);
