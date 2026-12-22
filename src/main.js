import { hexToWorld, shortestExploredPath, distanceToExit } from './hex.js';
import { generateSolvableBoard, randomMazeSeed, DIFFICULTIES } from './solver.js';
import { HoneycombScene, BACKGROUND_THEMES } from './scene.js';
import { SoundFX } from './audio.js';
import {
  RaceSession,
  LobbyDirectory,
  LOCAL_ROOM_CODE,
  MAX_ROOM_PLAYERS,
} from './multiplayer.js';
import { AiRival, AI_LEVELS } from './aiRival.js';
import {
  GAME_MODES,
  MAX_DISPLAY_NAME_LENGTH,
  BATTLE_ROUND_MS,
  BATTLE_SUDDEN_DEATH_MS,
  BATTLE_IMMUNITY_MS,
  CROSSFIRE_ALLOWED_DIFFICULTIES,
  sanitizeDifficultyForMode,
  assignDistinctCrossfireColors,
  clampDisplayName,
  getBattleMove,
  assignCrossfireCorners,
  isBattleSafeTile,
  resolveMultiBattleRound,
  checkRematchConsensus,
} from './gameModes.js';

const AI_DESC = {
  easy: '<strong>Easy AI:</strong> Relaxed pace, wanders a bit, and occasionally triggers bombs.',
  medium: '<strong>Medium AI:</strong> Smart deduction at a steady pace with rare missteps.',
  hard: '<strong>Hard AI:</strong> Fast, relentless logical solver that never hits a bomb.',
};

const PROFILE_STORAGE_KEY = 'hexsweeper3d_profile_v1';
const DEFAULT_DISPLAY_NAME = 'Player';
const DEFAULT_PROFILE_ICON = '⬡';
const VALID_PROFILE_ICONS = new Set(['⬡', '⚡', '🔥', '🦊', '👾', '🚀', '👑', '🐉', '💎', '🎯']);
const RACE_BOMB_PENALTY_MS = 6000;

function normalizeDisplayName(raw, fallback = DEFAULT_DISPLAY_NAME) {
  return clampDisplayName(raw, fallback);
}

function normalizeProfileIcon(raw, fallback = DEFAULT_PROFILE_ICON) {
  const clean = String(raw ?? '').trim();
  if (VALID_PROFILE_ICONS.has(clean)) return clean;
  return fallback;
}

function setAvatarBadge(el, icon, borderColor, glow = true) {
  const glyph = String(icon || DEFAULT_PROFILE_ICON);
  el.textContent = glyph;
  el.classList.toggle('is-hex', glyph === '⬡');
  if (borderColor) {
    el.style.borderColor = borderColor;
    el.style.boxShadow = glow ? `0 0 8px ${borderColor}66` : 'none';
  }
}

// DOM references
const viewport = document.getElementById('viewport');
const diffSelect = document.getElementById('difficulty-select');
const btnNew = document.getElementById('btn-new');
const btnStartSolo = document.getElementById('btn-start-solo');
const btnStartMultiplayer = document.getElementById('btn-start-multiplayer');
const btnStartAi = document.getElementById('btn-start-ai');
const startNameInput = document.getElementById('start-name-input');
const startNameCountEl = document.getElementById('start-name-count');
const btnBackMenu = document.getElementById('btn-back-menu');
const btnProfile = document.getElementById('btn-profile');
const btnRecenter = document.getElementById('btn-recenter');
const btnRecenterMobile = document.getElementById('btn-recenter-mobile');
const btnFlagMode = document.getElementById('btn-flag-mode');
const flagModeLabel = document.getElementById('flag-mode-label');
const btnMute = document.getElementById('btn-mute');
const btnToggleControls = document.getElementById('btn-toggle-controls');
const controlsCaret = document.getElementById('controls-caret');
const btnToggleControlsMobile = document.getElementById('btn-toggle-controls-mobile');
const controlsCaretMobile = document.getElementById('controls-caret-mobile');
const btnCloseControls = document.getElementById('btn-close-controls');
const controlsDrawer = document.getElementById('controls-drawer');

const btnRematch = document.getElementById('btn-rematch');
const btnBackWaiting = document.getElementById('btn-back-waiting');
const btnRetrySame = document.getElementById('btn-retry-same');
const btnPlayAgain = document.getElementById('btn-play-again');
const btnInspect = document.getElementById('btn-inspect');
const btnInspectRetry = document.getElementById('btn-inspect-retry');
const btnInspectNew = document.getElementById('btn-inspect-new');

const statTime = document.getElementById('stat-time');
const toastEl = document.getElementById('toast');

// Profile Modal elements
const overlayProfile = document.getElementById('overlay-profile');
const btnCloseProfile = document.getElementById('btn-close-profile');
const profileNameInput = document.getElementById('profile-name-input');
const profileNameCountEl = document.getElementById('profile-name-count');
const iconPickBtns = [...document.querySelectorAll('#swatch-icon .icon-pick-btn')];
const jacketSwatches = [...document.querySelectorAll('#swatch-jacket .swatch-btn')];
const skinSwatches = [...document.querySelectorAll('#swatch-skin .swatch-btn')];
const hairSwatches = [...document.querySelectorAll('#swatch-hair .swatch-btn')];
const themeBtns = [...document.querySelectorAll('#theme-grid .theme-btn')];

// Start, Multiplayer & VS AI Modal elements
const overlayStart = document.getElementById('overlay-start');
const overlayRace = document.getElementById('overlay-race');
const btnCloseRace = document.getElementById('btn-close-race');
const overlayAi = document.getElementById('overlay-ai');
const btnCloseAi = document.getElementById('btn-close-ai');
const raceTabsEl = document.getElementById('race-tabs');
const tabLocal = document.getElementById('tab-local');
const tabHost = document.getElementById('tab-host');
const tabJoin = document.getElementById('tab-join');
const panelLocal = document.getElementById('panel-local');
const panelHost = document.getElementById('panel-host');
const panelJoin = document.getElementById('panel-join');

const btnEnterLocal = document.getElementById('btn-enter-local');
const localOpenRoomsListEl = document.getElementById('local-open-rooms-list');
const btnRefreshLocalRooms = document.getElementById('btn-refresh-local-rooms');
const localRefreshStatusEl = document.getElementById('local-refresh-status');
const btnHostRace = document.getElementById('btn-host-race');
const joinOpenRoomsListEl = document.getElementById('join-open-rooms-list');
const btnRefreshJoinRooms = document.getElementById('btn-refresh-join-rooms');
const joinRefreshStatusEl = document.getElementById('join-refresh-status');
const joinRoomInput = document.getElementById('join-room-input');
const btnJoinRace = document.getElementById('btn-join-race');

const raceAiDiffSelect = document.getElementById('race-ai-diff-select');
const aiLevelBtns = [...document.querySelectorAll('.ai-level-btn')];
const aiLevelDescEl = document.getElementById('ai-level-desc');
const btnStartAiRace = document.getElementById('btn-start-ai-race');

// Unified Waiting Room elements
const waitingRoomView = document.getElementById('waiting-room-view');
const btnWaitingBack = document.getElementById('btn-waiting-back');
const waitingRoomBadge = document.getElementById('waiting-room-badge');
const waitingCodeBlock = document.getElementById('waiting-code-block');
const waitingRoomCodeEl = document.getElementById('waiting-room-code');
const btnCopyRoomCode = document.getElementById('btn-copy-room-code');
const btnCopyInviteLink = document.getElementById('btn-copy-invite-link');
const rosterListEl = document.getElementById('roster-list');
const waitingHostControls = document.getElementById('waiting-host-controls');
const waitingModeBtns = [...document.querySelectorAll('#waiting-mode-group .mode-toggle-btn')];
const waitingModeDescEl = document.getElementById('waiting-mode-desc');
const waitingDiffSelect = document.getElementById('waiting-diff-select');
const btnHostStartRace = document.getElementById('btn-host-start-race');
const waitingGuestControls = document.getElementById('waiting-guest-controls');
const guestModeLabel = document.getElementById('guest-mode-label');
const guestDiffLabel = document.getElementById('guest-diff-label');
const guestWaitingBanner = document.getElementById('guest-waiting-banner');
const raceLobbyStatus = document.getElementById('race-lobby-status');

// Top-center live race bar, hover tooltip, Battle modal & countdown
const raceBar = document.getElementById('race-bar');
const racePlayersListEl = document.getElementById('race-players-list');
const btnLeaveRace = document.getElementById('btn-leave-race');
const raceCountdownEl = document.getElementById('race-countdown');
const playerHoverTooltip = document.getElementById('player-hover-tooltip');

const overlayBattle = document.getElementById('overlay-battle');
const battleRoundPill = document.getElementById('battle-round-pill');
const battleTitleEl = document.getElementById('battle-title');
const battleSubtitleEl = document.getElementById('battle-subtitle');
const battleFightersListEl = document.getElementById('battle-fighters-list');
const battleTimerFill = document.getElementById('battle-timer-fill');
const battleTimerText = document.getElementById('battle-timer-text');
const battleStatusBanner = document.getElementById('battle-status-banner');
const battleMoveBtns = [...document.querySelectorAll('.battle-move-btn')];

const overlayEnd = document.getElementById('overlay-end');
const endBadge = document.getElementById('end-badge');
const endTitle = document.getElementById('end-title');
const endDesc = document.getElementById('end-desc');
const endStats = document.getElementById('end-stats');
const rematchVoteStatusEl = document.getElementById('rematch-vote-status');
const inspectBar = document.getElementById('inspect-bar');
const inspectStatus = document.getElementById('inspect-status');

// Core subsystems
const scene3d = new HoneycombScene(viewport);
const sfx = new SoundFX();

// Player Profile (persisted in localStorage)
function loadSavedProfile() {
  const defaults = {
    name: DEFAULT_DISPLAY_NAME,
    icon: DEFAULT_PROFILE_ICON,
    jacketColor: '#0ea5e9',
    skinColor: '#f5cba7',
    hairColor: '#1e293b',
    theme: 'default',
  };
  try {
    const raw = localStorage.getItem(PROFILE_STORAGE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw);
    return {
      name: normalizeDisplayName(parsed.name, defaults.name),
      icon: normalizeProfileIcon(parsed.icon, defaults.icon),
      jacketColor: parsed.jacketColor || defaults.jacketColor,
      skinColor: parsed.skinColor || defaults.skinColor,
      hairColor: parsed.hairColor || defaults.hairColor,
      theme: BACKGROUND_THEMES[parsed.theme] ? parsed.theme : defaults.theme,
    };
  } catch {
    return defaults;
  }
}

const playerProfile = loadSavedProfile();

function saveProfile() {
  playerProfile.name = normalizeDisplayName(playerProfile.name, DEFAULT_DISPLAY_NAME);
  playerProfile.icon = normalizeProfileIcon(playerProfile.icon, DEFAULT_PROFILE_ICON);
  try {
    localStorage.setItem(PROFILE_STORAGE_KEY, JSON.stringify(playerProfile));
  } catch {
    // ignore storage quota/privacy restrictions
  }
}

// Multi-player peer registry (supports 2–6 players cleanly!)
const onlinePeers = new Map(); // peerId -> { id, name, icon, jacketColor, skinColor, hairColor, exploredCount, bombsHit }

// AI Rival profile (used in VS AI mode)
let aiProfile = {
  name: 'AI (Medium)',
  icon: '🤖',
  jacketColor: '#f43f5e',
  skinColor: '#f5cba7',
  hairColor: '#1e293b',
};

function ensureOnlinePeer(peerId) {
  if (!peerId) return null;
  if (!onlinePeers.has(peerId)) {
    const idx = onlinePeers.size + 2;
    onlinePeers.set(peerId, {
      id: peerId,
      name: `Player ${idx}`,
      icon: DEFAULT_PROFILE_ICON,
      jacketColor: ['#f43f5e', '#f59e0b', '#8b5cf6', '#10b981', '#0ea5e9'][(idx - 2) % 5],
      skinColor: '#f5cba7',
      hairColor: '#1e293b',
      exploredCount: 0,
      distanceToExit: board ? board.radius * 2 : 8,
      bombsHit: 0,
      currentCellKey: null,
      startKey: null,
      goalKey: null,
      alive: true,
      inBattleId: null,
      battleImmunityUntil: 0,
    });
  }
  return onlinePeers.get(peerId);
}

function getPeerList() {
  return [...onlinePeers.values()];
}

function getHostDisplayName() {
  if (raceSession.role === 'host') return normalizeDisplayName(playerProfile.name, DEFAULT_DISPLAY_NAME);
  const hostPeer = raceSession.hostId ? onlinePeers.get(raceSession.hostId) : null;
  if (hostPeer) return normalizeDisplayName(hostPeer.name, 'Host');
  const firstPeer = getPeerList()[0];
  return firstPeer ? normalizeDisplayName(firstPeer.name, 'Host') : 'Host';
}

function getHostProfileInfo() {
  if (raceSession.role === 'host') {
    return {
      name: normalizeDisplayName(playerProfile.name, DEFAULT_DISPLAY_NAME),
      icon: normalizeProfileIcon(playerProfile.icon, DEFAULT_PROFILE_ICON),
      color: playerProfile.jacketColor || '#0ea5e9',
    };
  }
  const hostPeer = raceSession.hostId ? onlinePeers.get(raceSession.hostId) : getPeerList()[0];
  if (hostPeer) {
    return {
      name: normalizeDisplayName(hostPeer.name, 'Host'),
      icon: normalizeProfileIcon(hostPeer.icon, DEFAULT_PROFILE_ICON),
      color: hostPeer.jacketColor || '#f43f5e',
    };
  }
  return {
    name: normalizeDisplayName(playerProfile.name, DEFAULT_DISPLAY_NAME),
    icon: normalizeProfileIcon(playerProfile.icon, DEFAULT_PROFILE_ICON),
    color: playerProfile.jacketColor || '#0ea5e9',
  };
}

function formatDistanceToExit(dist) {
  const d = Math.max(0, Math.round(Number(dist) || 0));
  if (d === 0) return 'EXIT!';
  return `${d} to EXIT`;
}

function getMyDistanceToExit() {
  if (!board || !currentRoomKey) return 0;
  return distanceToExit(board.cells, currentRoomKey, board.goalKey);
}

function updateProfileNameCounter(currentVal) {
  const len = String(currentVal ?? '').length;
  const text = `${len} / ${MAX_DISPLAY_NAME_LENGTH}`;
  const atLim = len >= MAX_DISPLAY_NAME_LENGTH;
  if (profileNameCountEl) {
    profileNameCountEl.textContent = text;
    profileNameCountEl.classList.toggle('at-limit', atLim);
  }
  if (startNameCountEl) {
    startNameCountEl.textContent = text;
    startNameCountEl.classList.toggle('at-limit', atLim);
  }
}

function applyProfileToUIAndScene() {
  playerProfile.name = normalizeDisplayName(playerProfile.name, DEFAULT_DISPLAY_NAME);
  playerProfile.icon = normalizeProfileIcon(playerProfile.icon, DEFAULT_PROFILE_ICON);
  const displayName = playerProfile.name;
  const icon = playerProfile.icon;

  if (document.activeElement !== profileNameInput) {
    profileNameInput.value = displayName;
  }
  if (startNameInput && document.activeElement !== startNameInput) {
    startNameInput.value = displayName;
  }
  if (document.activeElement === profileNameInput) {
    updateProfileNameCounter(profileNameInput.value);
  } else if (startNameInput && document.activeElement === startNameInput) {
    updateProfileNameCounter(startNameInput.value);
  } else {
    updateProfileNameCounter(displayName);
  }

  iconPickBtns.forEach((b) => b.classList.toggle('active', b.dataset.icon === icon));
  jacketSwatches.forEach((b) => b.classList.toggle('active', b.dataset.color === playerProfile.jacketColor));
  skinSwatches.forEach((b) => b.classList.toggle('active', b.dataset.color === playerProfile.skinColor));
  hairSwatches.forEach((b) => b.classList.toggle('active', b.dataset.color === playerProfile.hairColor));
  themeBtns.forEach((b) => b.classList.toggle('active', b.dataset.theme === playerProfile.theme));

  scene3d.setCharacterAppearance('player', playerProfile);
  scene3d.setBackgroundTheme(playerProfile.theme);
  if (raceMode && raceType === 'online' && activeGameMode === 'crossfire') {
    refreshCrossfireDistinctColors();
  }

  updateRaceHUD();
  if (inWaitingRoom) {
    renderWaitingRoomState();
    publishCurrentRoomToDirectory(false);
  }

  if (raceSession.connected) {
    raceSession.send({ type: 'profile', profile: { ...playerProfile } });
  }
}

function applyRivalAppearance() {
  scene3d.setCharacterAppearance('rival', aiProfile);
}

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

// Secret QWERTY cheat code -> Hard AI Auto-Pilot takes over to win the current maze
const CHEAT_CODE = 'qwertyuiopasdfghjklzxcvbnm';
let cheatProgress = 0;
let autoPilotActive = false;
let autoPilotAi = null;
let autoPilotTimer = null;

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

// Race & Waiting Room state
let raceMode = false;
let raceType = null; // 'online' | 'ai'
let activeRaceTab = 'local'; // 'local' | 'host' | 'join' | 'ai'
let inWaitingRoom = false;
let waitingDiffId = 'medium';
let waitingGameMode = 'classic'; // 'classic' | 'crossfire'
let activeGameMode = 'classic'; // mode of the currently running match
let crossfireAssignments = null; // playerId -> { playerId, slot, cornerName, startKey, goalKey, playerSeed }
let crossfireColorMap = {}; // playerId -> distinct signature color in Crossfire Duel

function getEffectivePlayerColor(playerId) {
  if (raceMode && raceType === 'online' && activeGameMode === 'crossfire' && crossfireColorMap[playerId]) {
    return crossfireColorMap[playerId];
  }
  if (playerId === raceSession.localClientId) {
    return playerProfile.jacketColor || '#0ea5e9';
  }
  return onlinePeers.get(playerId)?.jacketColor || '#f43f5e';
}

function refreshCrossfireDistinctColors() {
  if (!raceMode || raceType !== 'online' || activeGameMode !== 'crossfire') {
    crossfireColorMap = {};
    scene3d.setPlayerCrossfireBadge({ visible: false });
    return;
  }
  const orderedIds = [raceSession.localClientId, ...[...onlinePeers.keys()].sort()];
  const preferred = { [raceSession.localClientId]: playerProfile.jacketColor };
  for (const peer of onlinePeers.values()) {
    preferred[peer.id] = peer.jacketColor;
  }
  crossfireColorMap = assignDistinctCrossfireColors(orderedIds, preferred);
  const myColor = getEffectivePlayerColor(raceSession.localClientId);
  const myIcon = normalizeProfileIcon(playerProfile.icon, DEFAULT_PROFILE_ICON);
  scene3d.setCharacterAppearance('player', { ...playerProfile, jacketColor: myColor });
  scene3d.setPlayerCrossfireBadge({
    visible: true,
    label: `${myIcon} YOU`,
    color: myColor,
  });
  for (const peer of onlinePeers.values()) {
    const peerColor = getEffectivePlayerColor(peer.id);
    scene3d.upsertRemotePlayer(peer.id, {
      name: peer.name,
      icon: peer.icon,
      jacketColor: peerColor,
      skinColor: peer.skinColor,
      hairColor: peer.hairColor,
      cellKey: peer.currentCellKey || peer.startKey,
      visible: peer.alive,
    });
  }
}
let selectedAiLevel = 'medium';
let aiRival = null;
let aiThinkTimer = null;
let aiTravelTimer = null;
let aiRespawnTimer = null;

let raceLockedCountdown = false;
let countdownTimer = null;
let myBombsHit = 0;
let aiDistanceToExit = 8;
const rematchVotes = new Set(); // clientIds who voted to rematch after an online race ends
let rematchLaunching = false;

// Crossfire Duel Battle state
let myBattleImmunityUntil = 0;
let myActiveBattle = null; // local player's active Hex Clash UI state
const hostActiveBattles = new Map(); // host-authoritative: battleId -> battle record
let battleCloseTimer = null;
let battleRespawnTimer = null;

// Live Open Rooms Directory (shows open Local & Host rooms so players can browse & join!)
const lobbyDirectory = new LobbyDirectory({
  onRoomsChanged: () => renderOpenRoomsLists(),
});

function publishCurrentRoomToDirectory(inProgress = false) {
  if (!raceSession.isRoomHub || !raceSession.roomCode || raceSession.closed) {
    raceSession.setRoomSummary(null);
    lobbyDirectory.unpublishRoom();
    return;
  }
  const hostInfo = getHostProfileInfo();
  const diff = DIFFICULTIES[waitingDiffId] || DIFFICULTIES.medium;
  const summary = {
    roomCode: raceSession.roomCode,
    isLocal: Boolean(raceSession.isLocalRoom),
    hostName: hostInfo.name,
    hostIcon: hostInfo.icon,
    hostColor: hostInfo.color,
    difficultyId: waitingDiffId,
    difficultyLabel: diff.label,
    gameMode: waitingGameMode,
    playerCount: onlinePeers.size + 1,
    maxPlayers: MAX_ROOM_PLAYERS,
    inProgress: Boolean(inProgress),
  };
  raceSession.setRoomSummary(summary);
  lobbyDirectory.publishRoom(summary);
}

function renderRoomListInto(container, rooms, emptyText) {
  if (!container) return;
  container.innerHTML = '';
  if (!rooms || rooms.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'open-rooms-empty';
    empty.textContent = emptyText;
    container.appendChild(empty);
    return;
  }

  for (const room of rooms) {
    const row = document.createElement('div');
    row.className = 'open-room-row';

    const info = document.createElement('div');
    info.className = 'open-room-info';

    const badge = document.createElement('span');
    badge.className = 'profile-avatar-badge';
    setAvatarBadge(
      badge,
      normalizeProfileIcon(room.hostIcon, DEFAULT_PROFILE_ICON),
      room.hostColor || '#0ea5e9',
      true
    );

    const textCol = document.createElement('div');
    textCol.className = 'open-room-text';

    const title = document.createElement('div');
    title.className = 'open-room-title';
    title.textContent = `${normalizeDisplayName(room.hostName, 'Player')}'s Room`;

    const meta = document.createElement('div');
    meta.className = 'open-room-meta';

    const tag = document.createElement('span');
    tag.className = `room-tag ${room.isLocal ? '' : 'tag-online'}`;
    tag.textContent = room.isLocal ? 'LOCAL' : room.roomCode;

    meta.appendChild(tag);
    if (room.gameMode === 'crossfire') {
      const modeTag = document.createElement('span');
      modeTag.className = 'room-tag tag-crossfire';
      modeTag.textContent = '⚔️ Crossfire';
      meta.appendChild(modeTag);
    }

    const details = document.createElement('span');
    const diffShort = (DIFFICULTIES[room.difficultyId]?.label || room.difficultyLabel || 'Medium').split(' ')[0];
    details.textContent = `${diffShort} • ${room.playerCount || 1}/${room.maxPlayers || MAX_ROOM_PLAYERS} players`;

    meta.appendChild(details);
    textCol.append(title, meta);
    info.append(badge, textCol);

    const joinBtn = document.createElement('button');
    joinBtn.type = 'button';
    joinBtn.className = 'btn btn-race btn-xs';
    joinBtn.textContent = 'Join';
    joinBtn.dataset.joinRoomCode = room.roomCode;
    joinBtn.addEventListener('click', () => {
      if (inWaitingRoom) return;
      raceSession.join(room.roomCode, { isLocalRoom: room.isLocal });
    });

    row.append(info, joinBtn);
    container.appendChild(row);
  }
}

function renderOpenRoomsLists() {
  const exclude = inWaitingRoom ? raceSession.roomCode : null;
  const localRooms = lobbyDirectory.getOpenRooms({ localOnly: true, excludeRoomCode: exclude });
  const allRooms = lobbyDirectory.getOpenRooms({ localOnly: false, excludeRoomCode: exclude });

  renderRoomListInto(
    localOpenRoomsListEl,
    localRooms,
    'No open Local rooms right now — create one below!'
  );
  renderRoomListInto(
    joinOpenRoomsListEl,
    allRooms,
    'No open rooms found yet — click Refresh or enter a Room Code below.'
  );
}

const raceSession = new RaceSession({
  onStatus: (text, state) => {
    raceLobbyStatus.textContent = text;
    raceLobbyStatus.className = `race-lobby-status ${state === 'error' ? 'error' : state === 'connected' ? 'connected' : ''}`;
  },
  onWaitingHost: () => {
    onlinePeers.clear();
    inWaitingRoom = true;
    renderWaitingRoomState();
    publishCurrentRoomToDirectory(false);
  },
  onPeerJoined: (peerId) => {
    const peer = ensureOnlinePeer(peerId);
    // Share our profile with the newcomer & send current lobby settings if we are Host
    raceSession.send({ type: 'profile', profile: { ...playerProfile } });
    if (raceSession.role === 'host') {
      raceSession.send({
        type: 'lobby-config',
        difficultyId: waitingDiffId,
        gameMode: waitingGameMode,
        hostId: raceSession.hostId || raceSession.localClientId,
      });
    }
    if (inWaitingRoom) {
      renderWaitingRoomState();
      publishCurrentRoomToDirectory(false);
    } else if (raceMode && raceType === 'online' && (won || gameOver)) {
      // Room re-opened after race ended -> newcomer enters Waiting Room & counts as ready for next match!
      rematchVotes.add(peerId);
      publishCurrentRoomToDirectory(false);
      updateRematchVoteUI();
      showToast(`${peer.name} joined the room for the next match!`, 'safe', 2800);
    }
    if (raceMode && raceType === 'online') updateRaceHUD();
    sfx.playSafeReveal(2);
  },
  onPeerLeft: (peerId) => {
    const leaving = onlinePeers.get(peerId);
    const leavingName = leaving ? leaving.name : 'A player';
    onlinePeers.delete(peerId);
    rematchVotes.delete(peerId);
    scene3d.removeRemotePlayer(peerId);

    // If this player was in an active Crossfire battle, forfeit/update cleanly!
    if (raceSession.role === 'host') {
      hostHandleBattleForfeit(peerId);
    } else if (myActiveBattle && myActiveBattle.participants.includes(peerId) && !myActiveBattle.resolved) {
      myActiveBattle.participants = myActiveBattle.participants.filter((id) => id !== peerId);
      myActiveBattle.contenders = myActiveBattle.contenders.filter((id) => id !== peerId);
      if (myActiveBattle.contenders.length <= 1) {
        clearBattleState();
        showToast(`${leavingName} left during the battle — you stay alive!`, 'safe', 2800);
      } else {
        renderBattleFighters();
      }
    }

    // If the logical Host disconnected and we are the Room Hub, reclaim Host automatically so nobody gets stuck!
    if (peerId === raceSession.hostId && raceSession.isRoomHub) {
      raceSession.setRole('host', raceSession.localClientId);
      raceSession.send({
        type: 'transfer-host',
        newHostId: raceSession.localClientId,
        difficultyId: waitingDiffId,
        gameMode: waitingGameMode,
      });
      showToast(`${leavingName} left — Host returned to you.`, 'warn', 2800);
    } else if (raceMode && raceType === 'online') {
      showToast(`${leavingName} left the room.`, 'warn', 2600);
    } else if (inWaitingRoom) {
      showToast(`${leavingName} left the waiting room.`, 'warn', 2400);
    }

    if (inWaitingRoom) {
      renderWaitingRoomState();
      publishCurrentRoomToDirectory(false);
    }
    if (raceMode && raceType === 'online') {
      updateRaceHUD();
      if (won || gameOver) {
        publishCurrentRoomToDirectory(false);
        updateRematchVoteUI();
      }
    }
  },
  onKicked: (wasLocal = false) => {
    clearTimers();
    clearBattleState();
    rematchVotes.clear();
    rematchLaunching = false;
    onlinePeers.clear();
    lobbyDirectory.unpublishRoom();
    raceMode = false;
    raceType = null;
    activeGameMode = 'classic';
    crossfireAssignments = null;
    crossfireColorMap = {};
    aiRival = null;
    inWaitingRoom = false;
    raceBar.classList.add('hidden');
    overlayEnd.classList.add('hidden');
    scene3d.setRivalVisible(false);
    scene3d.setPlayerCrossfireBadge({ visible: false });
    scene3d.clearRemotePlayers();
    diffSelect.disabled = false;
    btnNew.disabled = false;
    resetLobbyViews();
    switchRaceTab(wasLocal ? 'local' : 'join');
    overlayRace.classList.remove('hidden');
    sfx.playBlocked();
    showToast('You were kicked from the room by the Host.', 'warn', 3800);
  },
  onConnected: (role) => {
    inWaitingRoom = true;
    raceSession.send({ type: 'profile', profile: { ...playerProfile } });
    if (role === 'host') {
      raceSession.send({
        type: 'lobby-config',
        difficultyId: waitingDiffId,
        gameMode: waitingGameMode,
        hostId: raceSession.hostId || raceSession.localClientId,
      });
    }
    renderWaitingRoomState();
  },
  onMessage: (msg, fromPeerId) => {
    if (!msg || typeof msg !== 'object') return;
    const sender = fromPeerId ? ensureOnlinePeer(fromPeerId) : null;

    if (msg.type === 'profile' && msg.profile && sender) {
      sender.name = normalizeDisplayName(msg.profile.name, sender.name);
      sender.icon = normalizeProfileIcon(msg.profile.icon, DEFAULT_PROFILE_ICON);
      sender.jacketColor = msg.profile.jacketColor || sender.jacketColor;
      sender.skinColor = msg.profile.skinColor || sender.skinColor;
      sender.hairColor = msg.profile.hairColor || sender.hairColor;
      if (raceMode && raceType === 'online' && activeGameMode === 'crossfire') {
        refreshCrossfireDistinctColors();
      }
      updateRaceHUD();
      if (inWaitingRoom) {
        renderWaitingRoomState();
        publishCurrentRoomToDirectory(false);
      }
    } else if (msg.type === 'lobby-config') {
      if (msg.hostId) {
        raceSession.setRole(
          msg.hostId === raceSession.localClientId ? 'host' : 'guest',
          msg.hostId
        );
      }
      if (msg.gameMode && GAME_MODES[msg.gameMode]) {
        waitingGameMode = msg.gameMode;
      }
      if (DIFFICULTIES[msg.difficultyId]) {
        waitingDiffId = sanitizeDifficultyForMode(msg.difficultyId, waitingGameMode);
        waitingDiffSelect.value = waitingDiffId;
      }
      if (inWaitingRoom) {
        renderWaitingRoomState();
        publishCurrentRoomToDirectory(false);
      }
    } else if (msg.type === 'transfer-host') {
      const targetId = msg.newHostId || raceSession.localClientId;
      const iAmNewHost = targetId === raceSession.localClientId;
      raceSession.setRole(iAmNewHost ? 'host' : 'guest', targetId);
      if (msg.difficultyId && DIFFICULTIES[msg.difficultyId]) {
        waitingDiffId = msg.difficultyId;
        waitingDiffSelect.value = waitingDiffId;
      }
      if (msg.gameMode && GAME_MODES[msg.gameMode]) {
        waitingGameMode = msg.gameMode;
      }
      renderWaitingRoomState();
      publishCurrentRoomToDirectory(false);
      if (iAmNewHost) {
        showToast('You are now the Host! Choose a mode & difficulty and click Start Race.', 'safe', 3200);
        sfx.playSafeReveal(3);
      } else {
        showToast(`${getHostDisplayName()} is now the Host.`, '', 2400);
      }
    } else if (msg.type === 'back-to-waiting') {
      if (raceSession.connected) {
        clearTimers();
        clearBattleState();
        rematchVotes.clear();
        rematchLaunching = false;
        raceMode = false;
        activeGameMode = 'classic';
        crossfireAssignments = null;
        crossfireColorMap = {};
        raceBar.classList.add('hidden');
        overlayEnd.classList.add('hidden');
        scene3d.setRivalVisible(false);
        scene3d.setPlayerCrossfireBadge({ visible: false });
        scene3d.clearRemotePlayers();
        inWaitingRoom = true;
        if (msg.difficultyId && DIFFICULTIES[msg.difficultyId]) {
          waitingDiffId = msg.difficultyId;
          waitingDiffSelect.value = waitingDiffId;
        }
        if (msg.gameMode && GAME_MODES[msg.gameMode]) {
          waitingGameMode = msg.gameMode;
        }
        overlayRace.classList.remove('hidden');
        renderWaitingRoomState();
        publishCurrentRoomToDirectory(false);
      }
    } else if (msg.type === 'rematch-vote' && raceMode && raceType === 'online' && fromPeerId) {
      if (msg.voted) rematchVotes.add(fromPeerId);
      else rematchVotes.delete(fromPeerId);
      if (won || gameOver) {
        updateRematchVoteUI();
      }
    } else if (msg.type === 'start') {
      const mode = msg.gameMode && GAME_MODES[msg.gameMode] ? msg.gameMode : 'classic';
      waitingGameMode = mode;
      beginSyncedRace(msg.difficultyId, msg.seed, 'online', {
        gameMode: mode,
        assignments: msg.assignments || null,
      });
    } else if (msg.type === 'step' && raceMode && raceType === 'online' && board && sender) {
      if (activeGameMode === 'crossfire' && msg.toKey && board.cells.has(msg.toKey)) {
        sender.alive = true;
        sender.currentCellKey = msg.toKey;
        scene3d.animateRemoteJump(sender.id, msg.fromKey, msg.toKey);
      }
    } else if (msg.type === 'pos' && raceMode && raceType === 'online' && board && sender) {
      sender.exploredCount = msg.exploredCount ?? sender.exploredCount;
      sender.alive = true;
      if (msg.cellKey && board.cells.has(msg.cellKey)) {
        const prevRemote = scene3d.remotePlayers.get(sender.id);
        sender.currentCellKey = msg.cellKey;
        if (activeGameMode === 'crossfire' && prevRemote && prevRemote.cellKey !== msg.cellKey) {
          scene3d.animateRemoteJump(sender.id, msg.fromKey || prevRemote.cellKey, msg.cellKey);
        }
      }
      if (typeof msg.distanceToExit === 'number') {
        sender.distanceToExit = msg.distanceToExit;
      } else if (msg.cellKey) {
        const peerGoal = sender.goalKey || board.goalKey;
        sender.distanceToExit = distanceToExit(board.cells, msg.cellKey, peerGoal);
      }
      updateRaceHUD();
      if (activeGameMode === 'crossfire' && raceSession.role === 'host' && msg.cellKey) {
        hostCheckAndTriggerBattle(sender.id, msg.cellKey);
      }
    } else if (msg.type === 'bomb' && raceMode && raceType === 'online' && board && sender) {
      sender.bombsHit++;
      sender.alive = false;
      if (activeGameMode === 'crossfire') {
        scene3d.triggerRemoteExplosion(sender.id, msg.cellKey || sender.currentCellKey);
      }
      showToast(`${sender.name} hit a bomb! 6s penalty before restarting at START.`, 'safe', 2800);
    } else if (msg.type === 'respawn' && raceMode && raceType === 'online' && board && sender) {
      const respawnKey = msg.cellKey || sender.startKey || board.startKey;
      const peerGoal = sender.goalKey || board.goalKey;
      sender.alive = true;
      sender.currentCellKey = respawnKey;
      sender.distanceToExit = distanceToExit(board.cells, respawnKey, peerGoal);
      if (activeGameMode === 'crossfire') {
        scene3d.respawnRemotePlayer(sender.id, respawnKey);
      }
      updateRaceHUD();
    } else if (msg.type === 'battle-start' && raceMode && raceType === 'online' && activeGameMode === 'crossfire') {
      handleBattleStart(msg);
    } else if (msg.type === 'battle-choice' && raceMode && raceType === 'online' && activeGameMode === 'crossfire') {
      if (raceSession.role === 'host' && fromPeerId) {
        hostReceiveBattleChoice(msg.battleId, msg.round, fromPeerId, msg.move, msg.elapsedMs);
      }
    } else if (msg.type === 'battle-locked' && raceMode && raceType === 'online' && activeGameMode === 'crossfire') {
      handleBattleLocked(msg);
    } else if (msg.type === 'battle-next-round' && raceMode && raceType === 'online' && activeGameMode === 'crossfire') {
      handleBattleNextRound(msg);
    } else if (msg.type === 'battle-result' && raceMode && raceType === 'online' && activeGameMode === 'crossfire') {
      handleBattleResult(msg);
    } else if (msg.type === 'win' && raceMode && raceType === 'online' && !won && !gameOver) {
      if (sender) {
        sender.exploredCount = msg.roomsCleared ?? sender.exploredCount;
        sender.distanceToExit = 0;
        if (activeGameMode === 'crossfire' && sender.goalKey) {
          sender.currentCellKey = sender.goalKey;
          scene3d.animateRemoteJump(sender.id, null, sender.goalKey);
        }
      }
      updateRaceHUD();
      const winnerName = sender ? sender.name : normalizeDisplayName(msg.winnerName, 'Opponent');
      finishRace(false, msg.elapsedSec, winnerName);
    }
  },
  onDisconnected: () => {
    if (raceMode && raceType === 'online') {
      if (won || gameOver) {
        // Stay gracefully on end modal; room stays open if we're the Hub!
        rematchVotes.clear();
        rematchLaunching = false;
        if (raceSession.isRoomHub) {
          raceSession.setRole('host', raceSession.localClientId);
          publishCurrentRoomToDirectory(false);
          updateRematchVoteUI();
        } else {
          showToast('Host closed the room.', 'warn', 3200);
          leaveRaceMode(false);
        }
        return;
      }
      showToast('All other players disconnected from the race.', 'warn', 3500);
      leaveRaceMode(false);
    } else if (inWaitingRoom) {
      onlinePeers.clear();
      if (raceSession.isRoomHub) {
        raceSession.setRole('host', raceSession.localClientId);
        renderWaitingRoomState();
        publishCurrentRoomToDirectory(false);
      } else {
        resetLobbyViews();
        switchRaceTab(raceSession.isLocalRoom ? 'local' : 'join');
        showToast('Host closed the waiting room.', 'warn', 2800);
      }
    }
  },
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

let returnToStartOnClose = false;

function isAnyModalOpen() {
  return (
    startedModalOpen ||
    !overlayRace.classList.contains('hidden') ||
    !overlayAi.classList.contains('hidden') ||
    !overlayProfile.classList.contains('hidden') ||
    !overlayBattle.classList.contains('hidden')
  );
}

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
  const peers = getPeerList();
  if (peers.length === 1) return peers[0].name;
  if (peers.length > 1) return `${peers.length} Opponents`;
  return 'Rival';
}

function makeRacerPillEl({ icon, borderColor, name, distance, isYou = false }) {
  const pill = document.createElement('div');
  pill.className = `racer-pill ${isYou ? 'racer-you' : 'racer-rival'}`;

  const badge = document.createElement('span');
  badge.className = 'profile-avatar-badge';
  setAvatarBadge(badge, icon, borderColor, true);

  const label = document.createElement('span');
  label.textContent = name;

  const distEl = document.createElement('span');
  distEl.className = 'racer-dist';
  distEl.textContent = formatDistanceToExit(distance);

  pill.append(badge, label, distEl);
  return pill;
}

function updateRaceHUD() {
  if (!raceMode) return;
  racePlayersListEl.innerHTML = '';

  const youPill = makeRacerPillEl({
    icon: normalizeProfileIcon(playerProfile.icon, DEFAULT_PROFILE_ICON),
    borderColor: getEffectivePlayerColor(raceSession.localClientId),
    name: `${normalizeDisplayName(playerProfile.name, DEFAULT_DISPLAY_NAME)} (You)`,
    distance: getMyDistanceToExit(),
    isYou: true,
  });
  racePlayersListEl.appendChild(youPill);

  if (raceType === 'ai') {
    const vs = document.createElement('span');
    vs.className = 'race-vs';
    vs.textContent = 'VS';
    racePlayersListEl.appendChild(vs);

    racePlayersListEl.appendChild(
      makeRacerPillEl({
        icon: aiProfile.icon || '🤖',
        borderColor: aiProfile.jacketColor,
        name: rivalDisplayName(),
        distance: aiDistanceToExit,
      })
    );
  } else {
    const peers = getPeerList();
    if (peers.length === 1) {
      const vs = document.createElement('span');
      vs.className = 'race-vs';
      vs.textContent = 'VS';
      racePlayersListEl.appendChild(vs);
    }
    for (const peer of peers) {
      racePlayersListEl.appendChild(
        makeRacerPillEl({
          icon: normalizeProfileIcon(peer.icon, DEFAULT_PROFILE_ICON),
          borderColor: getEffectivePlayerColor(peer.id),
          name: normalizeDisplayName(peer.name, 'Player'),
          distance: peer.distanceToExit,
        })
      );
    }
  }

  const totalPlayers = raceType === 'ai' ? 2 : 1 + onlinePeers.size;
  raceBar.classList.remove('race-bar-compact', 'race-bar-ultra');
  if (totalPlayers >= 4) {
    raceBar.classList.add('race-bar-ultra');
  } else if (totalPlayers === 3) {
    raceBar.classList.add('race-bar-compact');
  } else {
    // Even with 2 players, if long names make the bar too wide for the viewport, step down cleanly!
    const availW = Math.max(320, window.innerWidth - 560);
    if (raceBar.scrollWidth > availW) {
      raceBar.classList.add('race-bar-compact');
    }
  }
}

// --- Crossfire Duel — 2-Way to 6-Way Hex Clash Battle System ---
const BATTLE_RESULT_DISPLAY_MS = 1600;

function getCombatantProfile(playerId) {
  if (playerId === raceSession.localClientId) {
    return {
      id: playerId,
      name: normalizeDisplayName(playerProfile.name, DEFAULT_DISPLAY_NAME),
      icon: normalizeProfileIcon(playerProfile.icon, DEFAULT_PROFILE_ICON),
      color: getEffectivePlayerColor(playerId),
    };
  }
  const peer = onlinePeers.get(playerId);
  if (peer) {
    return {
      id: playerId,
      name: normalizeDisplayName(peer.name, 'Player'),
      icon: normalizeProfileIcon(peer.icon, DEFAULT_PROFILE_ICON),
      color: getEffectivePlayerColor(playerId),
    };
  }
  return {
    id: playerId,
    name: 'Opponent',
    icon: DEFAULT_PROFILE_ICON,
    color: '#f43f5e',
  };
}

function clearBattleState() {
  if (myActiveBattle?.timerInterval) {
    clearInterval(myActiveBattle.timerInterval);
  }
  myActiveBattle = null;
  if (battleCloseTimer) {
    clearTimeout(battleCloseTimer);
    battleCloseTimer = null;
  }
  if (battleRespawnTimer) {
    clearTimeout(battleRespawnTimer);
    battleRespawnTimer = null;
  }
  for (const b of hostActiveBattles.values()) {
    if (b.roundTimer) clearTimeout(b.roundTimer);
    if (b.tieTimer) clearTimeout(b.tieTimer);
  }
  hostActiveBattles.clear();
  for (const peer of onlinePeers.values()) {
    peer.inBattleId = null;
  }
  overlayBattle.classList.add('hidden');
}

function getHostPlayerRecord(playerId) {
  if (playerId === raceSession.localClientId) {
    return {
      id: playerId,
      cellKey: currentRoomKey,
      alive: !respawning,
      inBattleId: myActiveBattle && !myActiveBattle.resolved ? myActiveBattle.battleId : null,
      immunityUntil: myBattleImmunityUntil,
      assignment: crossfireAssignments?.[playerId] || null,
    };
  }
  const peer = onlinePeers.get(playerId);
  if (!peer) return null;
  return {
    id: playerId,
    cellKey: peer.currentCellKey,
    alive: peer.alive,
    inBattleId: peer.inBattleId,
    immunityUntil: peer.battleImmunityUntil || 0,
    assignment: crossfireAssignments?.[playerId] || null,
  };
}

function hostCheckAndTriggerBattle(moverId, cellKey) {
  if (
    !raceMode ||
    raceType !== 'online' ||
    activeGameMode !== 'crossfire' ||
    raceSession.role !== 'host' ||
    won ||
    gameOver ||
    raceLockedCountdown ||
    !cellKey
  ) {
    return;
  }

  const now = performance.now();
  const mover = getHostPlayerRecord(moverId);
  if (!mover || !mover.alive || mover.inBattleId || now < mover.immunityUntil) return;

  // Never initiate or join a battle on the mover's own Start or Exit tile
  if (isBattleSafeTile(cellKey, mover.assignment, null)) return;

  // 1. If a 2+ player Hex Clash is ALREADY active on this exact hexagon, upgrade it live to a 3-way / N-way battle!
  for (const existing of hostActiveBattles.values()) {
    if (existing.resolved || existing.cellKey !== cellKey) continue;
    if (existing.participants.includes(moverId)) return;

    const existingAssigns = existing.participants.map((id) => crossfireAssignments?.[id] || null);
    if (isBattleSafeTile(cellKey, [mover.assignment, ...existingAssigns])) continue;

    existing.participants.push(moverId);
    existing.contenders.push(moverId);
    existing.round = 1;
    existing.moves = {};
    if (existing.roundTimer) clearTimeout(existing.roundTimer);
    if (existing.tieTimer) clearTimeout(existing.tieTimer);

    const moverPeer = onlinePeers.get(moverId);
    if (moverPeer) moverPeer.inBattleId = existing.battleId;

    const upgradeMsg = {
      type: 'battle-start',
      battleId: existing.battleId,
      cellKey,
      participants: [...existing.participants],
      contenders: [...existing.contenders],
      eliminated: [...existing.eliminated],
      round: 1,
      durationMs: BATTLE_ROUND_MS,
      joinedId: moverId,
    };
    raceSession.send(upgradeMsg);
    handleBattleStart(upgradeMsg);

    existing.roundTimer = setTimeout(() => {
      hostResolveBattleRound(existing.battleId);
    }, BATTLE_ROUND_MS + 450);
    return;
  }

  // 2. Otherwise collect ALL eligible players currently on `cellKey` (supports 2-way, 3-way, 4-way, 5-way, 6-way!)
  const allIds = [raceSession.localClientId, ...onlinePeers.keys()];
  const participants = [moverId];
  for (const otherId of allIds) {
    if (otherId === moverId) continue;
    const other = getHostPlayerRecord(otherId);
    if (!other || !other.alive || other.inBattleId || now < other.immunityUntil) continue;
    if (other.cellKey !== cellKey) continue;
    if (isBattleSafeTile(cellKey, mover.assignment, other.assignment)) continue;
    participants.push(otherId);
  }

  if (participants.length < 2) return;

  const battleId = `b_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
  const battle = {
    battleId,
    cellKey,
    participants: [...participants],
    contenders: [...participants],
    eliminated: [],
    round: 1,
    moves: {},
    roundTimer: null,
    tieTimer: null,
    resolved: false,
  };
  hostActiveBattles.set(battleId, battle);

  for (const pid of participants) {
    const p = onlinePeers.get(pid);
    if (p) p.inBattleId = battleId;
  }

  const startMsg = {
    type: 'battle-start',
    battleId,
    cellKey,
    participants: [...battle.participants],
    contenders: [...battle.contenders],
    eliminated: [],
    round: 1,
    durationMs: BATTLE_ROUND_MS,
  };
  raceSession.send(startMsg);
  handleBattleStart(startMsg);

  battle.roundTimer = setTimeout(() => {
    hostResolveBattleRound(battleId);
  }, BATTLE_ROUND_MS + 450);
}

function hostReceiveBattleChoice(battleId, round, playerId, move, elapsedMs) {
  const battle = hostActiveBattles.get(battleId);
  if (!battle || battle.resolved || battle.round !== round) return;
  if (!battle.contenders.includes(playerId)) return;
  if (battle.moves[playerId]) return;

  battle.moves[playerId] = {
    move,
    elapsedMs: Number.isFinite(Number(elapsedMs)) ? Number(elapsedMs) : BATTLE_ROUND_MS,
  };

  const lockMsg = { type: 'battle-locked', battleId, round, playerId };
  raceSession.send(lockMsg);
  handleBattleLocked(lockMsg);

  const allLocked = battle.contenders.every((id) => Boolean(battle.moves[id]));
  if (allLocked) {
    if (battle.roundTimer) {
      clearTimeout(battle.roundTimer);
      battle.roundTimer = null;
    }
    hostResolveBattleRound(battleId);
  }
}

function hostResolveBattleRound(battleId) {
  const battle = hostActiveBattles.get(battleId);
  if (!battle || battle.resolved) return;
  if (battle.roundTimer) {
    clearTimeout(battle.roundTimer);
    battle.roundTimer = null;
  }

  const res = resolveMultiBattleRound({
    contenders: battle.contenders,
    picks: battle.moves,
    round: battle.round,
    tieBreakSeed: Date.now() + battle.round * 31,
  });

  if (res.status === 'next-round') {
    for (const elimId of res.eliminatedIds || []) {
      if (!battle.eliminated.includes(elimId)) {
        battle.eliminated.push(elimId);
      }
    }
    battle.contenders = [...res.survivors];
    battle.round = res.nextRound;
    battle.moves = {};

    const nextMsg = {
      type: 'battle-next-round',
      battleId,
      nextRound: res.nextRound,
      contenders: [...battle.contenders],
      eliminated: [...battle.eliminated],
      movesByPlayer: res.movesByPlayer,
      deadlock: Boolean(res.deadlock),
      durationMs: BATTLE_SUDDEN_DEATH_MS,
    };
    raceSession.send(nextMsg);
    handleBattleNextRound(nextMsg);

    battle.tieTimer = setTimeout(() => {
      battle.tieTimer = null;
      if (battle.resolved || !hostActiveBattles.has(battleId)) return;
      battle.roundTimer = setTimeout(() => {
        hostResolveBattleRound(battleId);
      }, BATTLE_SUDDEN_DEATH_MS + 450);
    }, 1350);
    return;
  }

  const loserIds = battle.participants.filter((id) => id !== res.winnerId);
  hostFinalizeBattle(battle, res.winnerId, loserIds, res.movesByPlayer, res.reason);
}

function hostHandleBattleForfeit(leavingPeerId) {
  for (const battle of [...hostActiveBattles.values()]) {
    if (battle.resolved) continue;
    if (!battle.participants.includes(leavingPeerId)) continue;

    battle.participants = battle.participants.filter((id) => id !== leavingPeerId);
    battle.contenders = battle.contenders.filter((id) => id !== leavingPeerId);
    battle.eliminated = battle.eliminated.filter((id) => id !== leavingPeerId);
    delete battle.moves[leavingPeerId];

    if (battle.contenders.length <= 1) {
      const winnerId = battle.contenders[0] || battle.participants[0] || null;
      const loserIds = battle.participants.filter((id) => id !== winnerId);
      hostFinalizeBattle(battle, winnerId, loserIds, {}, 'forfeit');
    } else if (battle.contenders.every((id) => Boolean(battle.moves[id]))) {
      hostResolveBattleRound(battle.battleId);
    }
  }
}

function hostFinalizeBattle(battle, winnerId, loserIds, movesByPlayer, reason) {
  if (!battle || battle.resolved) return;
  battle.resolved = true;
  if (battle.roundTimer) clearTimeout(battle.roundTimer);
  if (battle.tieTimer) clearTimeout(battle.tieTimer);
  hostActiveBattles.delete(battle.battleId);

  const now = performance.now();
  // Grant a full 3.0s of active post-battle shield starting once the battle result overlay closes!
  const shieldUntil = now + BATTLE_RESULT_DISPLAY_MS + BATTLE_IMMUNITY_MS;

  for (const pid of battle.participants) {
    const p = onlinePeers.get(pid);
    if (p) p.inBattleId = null;
  }

  if (winnerId === raceSession.localClientId) {
    myBattleImmunityUntil = shieldUntil;
  } else if (winnerId) {
    const winPeer = onlinePeers.get(winnerId);
    if (winPeer) winPeer.battleImmunityUntil = shieldUntil;
  }

  for (const lid of loserIds || []) {
    const losePeer = onlinePeers.get(lid);
    if (losePeer) losePeer.alive = false;
  }

  const resultMsg = {
    type: 'battle-result',
    battleId: battle.battleId,
    cellKey: battle.cellKey,
    participants: [...battle.participants],
    winnerId,
    loserIds: [...(loserIds || [])],
    movesByPlayer: movesByPlayer || {},
    reason,
  };
  raceSession.send(resultMsg);
  handleBattleResult(resultMsg);
}

function updateBattleTimerBar() {
  if (!myActiveBattle || myActiveBattle.resolved || myActiveBattle.pausedForNextRound) return;
  const elapsed = performance.now() - myActiveBattle.roundStartMs;
  const remMs = Math.max(0, myActiveBattle.roundDurationMs - elapsed);
  const pct = Math.max(0, Math.min(100, (remMs / myActiveBattle.roundDurationMs) * 100));
  battleTimerFill.style.width = `${pct}%`;
  battleTimerText.textContent = `${(remMs / 1000).toFixed(1)}s`;
}

function setBattleMoveButtonsEnabled(enabled, selectedMove = null) {
  battleMoveBtns.forEach((btn) => {
    btn.disabled = !enabled;
    btn.classList.toggle('selected', selectedMove !== null && btn.dataset.battleMove === selectedMove);
  });
}

function renderBattleFighters({ revealMoves = null, winnerId = null } = {}) {
  if (!myActiveBattle || !battleFightersListEl) return;
  const myId = raceSession.localClientId;
  battleFightersListEl.innerHTML = '';

  // Keep local player first so you always spot yourself immediately
  const ordered = [
    ...myActiveBattle.participants.filter((id) => id === myId),
    ...myActiveBattle.participants.filter((id) => id !== myId),
  ];

  for (const pid of ordered) {
    const prof = getCombatantProfile(pid);
    const isYou = pid === myId;
    const isElim = myActiveBattle.eliminated.includes(pid);
    const isWin = winnerId && pid === winnerId;
    const isLoseFinal = winnerId && pid !== winnerId;

    const card = document.createElement('div');
    card.className = `battle-fighter${isYou ? ' is-you' : ''}${isElim || isLoseFinal ? ' is-eliminated' : ''}${isWin ? ' is-winner' : ''}`;

    const badge = document.createElement('span');
    badge.className = 'profile-avatar-badge battle-avatar';
    setAvatarBadge(badge, prof.icon, prof.color, true);

    const nameEl = document.createElement('span');
    nameEl.className = 'battle-fighter-name';
    nameEl.textContent = isYou ? `${prof.name} (You)` : prof.name;

    const chip = document.createElement('span');
    chip.className = 'battle-pick-chip';

    if (winnerId) {
      const m = revealMoves ? getBattleMove(revealMoves[pid]) : null;
      if (isWin) {
        chip.classList.add('win');
        chip.textContent = m ? `🏆 ${m.icon} ${m.label}` : '🏆 Winner';
      } else {
        chip.classList.add('lose');
        chip.textContent = m ? `💥 ${m.icon} ${m.label}` : isElim ? '💥 Out' : '💥 Timed Out';
      }
    } else if (revealMoves && pid in revealMoves) {
      const m = getBattleMove(revealMoves[pid]);
      if (isElim) {
        chip.classList.add('lose');
        chip.textContent = m ? `💥 ${m.icon} ${m.label}` : '💥 Eliminated';
      } else {
        chip.classList.add('locked');
        chip.textContent = m ? `${m.icon} ${m.label}` : 'Advancing';
      }
    } else if (isElim) {
      chip.classList.add('lose');
      chip.textContent = 'Eliminated 💥';
    } else if (isYou && myActiveBattle.myMove) {
      const m = getBattleMove(myActiveBattle.myMove);
      chip.classList.add('locked');
      chip.textContent = m ? `${m.icon} ${m.label} ✓` : 'Locked In ✓';
    } else if (myActiveBattle.lockedIds.has(pid)) {
      chip.classList.add('locked');
      chip.textContent = 'Locked In ✓';
    } else {
      chip.textContent = 'Choosing...';
    }

    card.append(badge, nameEl, chip);
    battleFightersListEl.appendChild(card);
  }
}

function startLocalBattleRoundUI(round, durationMs, statusOverride = null) {
  if (!myActiveBattle) return;
  const myId = raceSession.localClientId;
  const iAmContender = myActiveBattle.contenders.includes(myId);

  myActiveBattle.round = round;
  myActiveBattle.myMove = null;
  myActiveBattle.lockedIds = new Set();
  myActiveBattle.pausedForNextRound = false;
  myActiveBattle.roundStartMs = performance.now();
  myActiveBattle.roundDurationMs = durationMs;

  battleRoundPill.textContent = round === 1 ? 'ROUND 1' : 'SUDDEN DEATH';
  battleStatusBanner.className = 'battle-status-banner';
  if (statusOverride) {
    battleStatusBanner.textContent = statusOverride;
  } else if (!iAmContender) {
    battleStatusBanner.classList.add('lose');
    battleStatusBanner.textContent = 'You were eliminated — watching Sudden Death finish...';
  } else {
    battleStatusBanner.textContent =
      round === 1
        ? 'Pick Strike, Shield, or Surge! (Keys 1, 2, 3)'
        : 'Sudden Death! If tied again, fastest pick wins!';
  }

  setBattleMoveButtonsEnabled(iAmContender, null);
  renderBattleFighters();

  if (myActiveBattle.timerInterval) clearInterval(myActiveBattle.timerInterval);
  updateBattleTimerBar();
  myActiveBattle.timerInterval = setInterval(updateBattleTimerBar, 60);
}

function handleBattleStart(msg) {
  const myId = raceSession.localClientId;
  const participants = Array.isArray(msg.participants) ? msg.participants : [];
  const contenders = Array.isArray(msg.contenders) ? msg.contenders : [...participants];
  const eliminated = Array.isArray(msg.eliminated) ? msg.eliminated : [];
  const count = participants.length;
  const involvesMe = participants.includes(myId);

  if (!involvesMe) {
    const names = participants.map((id) => getCombatantProfile(id).name).join(' vs ');
    showToast(
      count >= 3
        ? `⚔️ ${count}-Way Hex Clash: ${names}!`
        : `⚔️ ${names} clashed on a hex!`,
      'warn',
      2600
    );
    return;
  }

  // Pause our local movement immediately when entering/upgrading a Hex Clash
  moveQueue = [];
  if (battleCloseTimer) {
    clearTimeout(battleCloseTimer);
    battleCloseTimer = null;
  }
  if (myActiveBattle?.timerInterval) {
    clearInterval(myActiveBattle.timerInterval);
  }

  myActiveBattle = {
    battleId: msg.battleId,
    cellKey: msg.cellKey,
    participants: [...participants],
    contenders: [...contenders],
    eliminated: [...eliminated],
    round: msg.round || 1,
    myMove: null,
    lockedIds: new Set(),
    pausedForNextRound: false,
    resolved: false,
    roundStartMs: performance.now(),
    roundDurationMs: msg.durationMs || BATTLE_ROUND_MS,
    timerInterval: null,
  };

  if (count >= 3) {
    battleTitleEl.textContent = `${count}-Way Hex Clash!`;
  } else {
    const oppId = participants.find((id) => id !== myId);
    const oppProf = getCombatantProfile(oppId);
    battleTitleEl.textContent = `Hex Clash vs ${oppProf.name}!`;
  }
  battleSubtitleEl.textContent =
    'Only 1 winner stays alive (with a 3s battle shield) — everyone else explodes and returns to START.';

  let joinNote = null;
  if (msg.joinedId && count >= 3) {
    const joiner = getCombatantProfile(msg.joinedId);
    joinNote = `⚡ ${joiner.name} jumped in! Now a ${count}-Way Hex Clash — pick your move!`;
  }

  startLocalBattleRoundUI(msg.round || 1, msg.durationMs || BATTLE_ROUND_MS, joinNote);
  overlayBattle.classList.remove('hidden');
  sfx.playBattleStart();
}

function submitLocalBattleMove(moveId) {
  const myId = raceSession.localClientId;
  if (
    !myActiveBattle ||
    myActiveBattle.resolved ||
    myActiveBattle.pausedForNextRound ||
    myActiveBattle.myMove ||
    !myActiveBattle.contenders.includes(myId)
  ) {
    return;
  }
  const move = getBattleMove(moveId);
  if (!move) return;

  const elapsedMs = Math.max(1, Math.round(performance.now() - myActiveBattle.roundStartMs));
  myActiveBattle.myMove = move.id;
  myActiveBattle.lockedIds.add(myId);
  setBattleMoveButtonsEnabled(false, move.id);
  renderBattleFighters();

  const remainingWait = myActiveBattle.contenders.filter((id) => !myActiveBattle.lockedIds.has(id)).length;
  battleStatusBanner.textContent =
    remainingWait === 0
      ? 'Everyone locked in! Resolving clash...'
      : `Locked in ${move.icon} ${move.label} — waiting for ${remainingWait} player${remainingWait === 1 ? '' : 's'}...`;
  sfx.playBattleLock();

  if (raceSession.role === 'host') {
    hostReceiveBattleChoice(
      myActiveBattle.battleId,
      myActiveBattle.round,
      myId,
      move.id,
      elapsedMs
    );
  } else {
    raceSession.send(
      {
        type: 'battle-choice',
        battleId: myActiveBattle.battleId,
        round: myActiveBattle.round,
        move: move.id,
        elapsedMs,
      },
      raceSession.hostId || null
    );
  }
}

function handleBattleLocked(msg) {
  if (!myActiveBattle || myActiveBattle.battleId !== msg.battleId || myActiveBattle.round !== msg.round) {
    return;
  }
  if (msg.playerId) {
    myActiveBattle.lockedIds.add(msg.playerId);
    renderBattleFighters();
  }
}

function handleBattleNextRound(msg) {
  if (!myActiveBattle || myActiveBattle.battleId !== msg.battleId) return;
  myActiveBattle.pausedForNextRound = true;
  if (myActiveBattle.timerInterval) {
    clearInterval(myActiveBattle.timerInterval);
    myActiveBattle.timerInterval = null;
  }

  myActiveBattle.contenders = Array.isArray(msg.contenders) ? [...msg.contenders] : myActiveBattle.contenders;
  myActiveBattle.eliminated = Array.isArray(msg.eliminated) ? [...msg.eliminated] : myActiveBattle.eliminated;

  renderBattleFighters({ revealMoves: msg.movesByPlayer || null });
  battleStatusBanner.className = 'battle-status-banner tie';
  battleStatusBanner.textContent = msg.deadlock
    ? `⚡ 3-WAY DEADLOCK! Sudden Death Round ${msg.nextRound} — fastest tiebreak wins!`
    : `⚡ CLASH! ${myActiveBattle.contenders.length} fighters advance to Sudden Death Round ${msg.nextRound}!`;
  setBattleMoveButtonsEnabled(false, null);
  sfx.playFlag(true);

  setTimeout(() => {
    if (!myActiveBattle || myActiveBattle.battleId !== msg.battleId || myActiveBattle.resolved) return;
    startLocalBattleRoundUI(msg.nextRound || 2, msg.durationMs || BATTLE_SUDDEN_DEATH_MS);
  }, 1350);
}

function handleBattleResult(msg) {
  const myId = raceSession.localClientId;
  const winnerProf = getCombatantProfile(msg.winnerId);
  const loserIds = Array.isArray(msg.loserIds) ? msg.loserIds : [];
  const involvesMe = myActiveBattle && myActiveBattle.battleId === msg.battleId;

  if (!involvesMe) {
    for (const lid of loserIds) {
      if (lid !== myId) {
        const losePeer = onlinePeers.get(lid);
        if (losePeer) losePeer.alive = false;
        scene3d.triggerRemoteExplosion(lid, msg.cellKey);
      }
    }
    const loserNames = loserIds.map((id) => getCombatantProfile(id).name).join(' & ');
    showToast(`⚔️ ${winnerProf.name} won the Hex Clash against ${loserNames}!`, 'safe', 2800);
    return;
  }

  myActiveBattle.resolved = true;
  if (myActiveBattle.timerInterval) {
    clearInterval(myActiveBattle.timerInterval);
    myActiveBattle.timerInterval = null;
  }
  setBattleMoveButtonsEnabled(false, myActiveBattle.myMove);
  renderBattleFighters({ revealMoves: msg.movesByPlayer || null, winnerId: msg.winnerId });

  const iWon = msg.winnerId === myId;
  let detail = '';
  if (msg.reason === 'speed') detail = ' (faster reaction!)';
  else if (msg.reason === 'timeout') detail = ' (timeout)';
  else if (msg.reason === 'forfeit') detail = ' (forfeit)';

  // Explode every defeated remote opponent visibly on the board!
  for (const lid of loserIds) {
    if (lid !== myId) {
      const losePeer = onlinePeers.get(lid);
      if (losePeer) losePeer.alive = false;
      scene3d.triggerRemoteExplosion(lid, msg.cellKey);
    }
  }

  if (iWon) {
    myBattleImmunityUntil = performance.now() + BATTLE_RESULT_DISPLAY_MS + BATTLE_IMMUNITY_MS;
    battleStatusBanner.className = 'battle-status-banner win';
    battleStatusBanner.textContent = `🏆 VICTORY${detail}! You stay alive with a 3s battle shield!`;
    sfx.playVictory();

    battleCloseTimer = setTimeout(() => {
      battleCloseTimer = null;
      overlayBattle.classList.add('hidden');
      myActiveBattle = null;
      showToast('🛡️ Battle Won — 3s battle shield active!', 'safe', 3000);
      refreshHover();
    }, BATTLE_RESULT_DISPLAY_MS);
  } else {
    battleStatusBanner.className = 'battle-status-banner lose';
    battleStatusBanner.textContent = `💥 DEFEATED${detail}! ${winnerProf.name} won — returning to START...`;
    sfx.playExplosion();
    moveQueue = [];
    moveSegment = null;
    respawning = true;
    scene3d.triggerExplosion(currentRoomKey || msg.cellKey);

    battleCloseTimer = setTimeout(() => {
      battleCloseTimer = null;
      overlayBattle.classList.add('hidden');
      myActiveBattle = null;

      battleRespawnTimer = setTimeout(() => {
        battleRespawnTimer = null;
        if (!raceMode || won || gameOver || !board) return;
        const startCell = board.cells.get(board.startKey);
        const ws = hexToWorld(startCell.q, startCell.r);
        currentRoomKey = board.startKey;
        piecePos.x = ws.x;
        piecePos.z = ws.z;
        pieceYaw = Math.atan2(-ws.x, -ws.z);
        respawning = false;
        scene3d.respawnPlayer();
        scene3d.setCharacterTransform(piecePos.x, piecePos.z, pieceYaw, 0);
        syncAllVisuals();
        updateRaceHUD();
        if (raceType === 'online') {
          raceSession.send({
            type: 'respawn',
            cellKey: board.startKey,
            distanceToExit: getMyDistanceToExit(),
          });
        }
        showToast('💥 Defeated in Hex Clash — back at START!', 'warn', 2400);
        refreshHover();
        if (autoPilotActive) {
          scheduleAutoPilotStep(220);
        }
      }, 650);
    }, BATTLE_RESULT_DISPLAY_MS);
  }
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
  stopAutoPilot();
  respawning = false;
  raceLockedCountdown = false;
  raceCountdownEl.classList.add('hidden');
}

function stopAutoPilot() {
  autoPilotActive = false;
  autoPilotAi = null;
  if (autoPilotTimer) {
    clearTimeout(autoPilotTimer);
    autoPilotTimer = null;
  }
}

function scheduleAutoPilotStep(delayMs = 190) {
  if (!autoPilotActive || !board || gameOver || won || respawning || raceLockedCountdown) return;
  if (autoPilotTimer) clearTimeout(autoPilotTimer);
  autoPilotTimer = setTimeout(() => {
    autoPilotTimer = null;
    runAutoPilotStep();
  }, delayMs);
}

function runAutoPilotStep() {
  if (!autoPilotActive || !board || gameOver || won || respawning || raceLockedCountdown) return;
  if (moveSegment || moveQueue.length > 0) return;

  if (!autoPilotAi || autoPilotAi.board !== board) {
    autoPilotAi = new AiRival(board, 'hard');
  }
  autoPilotAi.syncFromPlayerState(visited, currentRoomKey);

  const move = autoPilotAi.chooseNextMove();
  if (!move || !move.path || move.path.length < 2) {
    stopAutoPilot();
    return;
  }

  // Auto-flag logically proven mines on the frontier & clear any mistaken flag on our safe target
  for (const mineKey of autoPilotAi.flags) {
    if (!visited.has(mineKey) && mineKey !== board.goalKey && isFrontierCell(mineKey)) {
      flags.add(mineKey);
    }
  }
  flags.delete(move.targetKey);
  syncAllVisuals();

  moveQueue = move.path.slice(1);
  if (moveQueue.length > 0) {
    beginNextMoveStep();
  }
}

function activateHardAiAutoPilot() {
  if (!board || gameOver || won || raceLockedCountdown) return;
  if (autoPilotActive) return;

  autoPilotActive = true;
  autoPilotAi = new AiRival(board, 'hard');
  autoPilotAi.syncFromPlayerState(visited, currentRoomKey);
  sfx.playHint();
  showToast('🤖 Hard AI Auto-Pilot activated! Solving maze...', 'safe', 3000);

  if (!moveSegment && moveQueue.length === 0 && !respawning) {
    runAutoPilotStep();
  }
}

function startNewGame(
  difficultyId = diffSelect.value,
  forcedSeed = null,
  { isRace = false, startKey = null, goalKey = null } = {}
) {
  clearTimers();
  clearBattleState();
  const seed = forcedSeed !== null ? forcedSeed : randomMazeSeed();
  board = generateSolvableBoard(difficultyId, seed, { startKey, goalKey });

  if (diffSelect.value !== board.difficulty.id) {
    diffSelect.value = board.difficulty.id;
  }
  if (!isRace) {
    try {
      const url = new URL(window.location.href);
      url.searchParams.delete('race');
      url.searchParams.delete('maze');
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
  myBattleImmunityUntil = 0;
  cheatProgress = 0;
  startedAt = performance.now();
  finishedElapsedSec = 0;
  moveQueue = [];
  moveSegment = null;

  const startCell = board.cells.get(board.startKey);
  const worldStart = hexToWorld(startCell.q, startCell.r);
  piecePos.x = worldStart.x;
  piecePos.z = worldStart.z;
  pieceYaw = Math.atan2(-worldStart.x, -worldStart.z);
  currentRoomKey = board.startKey;

  scene3d.buildBoard(board);
  scene3d.setCharacterAppearance('player', playerProfile);
  applyRivalAppearance();
  scene3d.setCharacterTransform(piecePos.x, piecePos.z, pieceYaw, 0);
  // Single rival mesh stays hidden; Crossfire spawns live remotePlayers below!
  scene3d.setRivalVisible(false);

  revealSafeRoom(board.startKey, { silent: true });
  const startDist = distanceToExit(board.cells, board.startKey, board.goalKey);
  aiDistanceToExit = startDist;
  for (const peer of onlinePeers.values()) {
    const peerAssign =
      isRace && activeGameMode === 'crossfire' ? crossfireAssignments?.[peer.id] : null;
    peer.startKey = peerAssign?.startKey || board.startKey;
    peer.goalKey = peerAssign?.goalKey || board.goalKey;
    peer.currentCellKey = peer.startKey;
    peer.alive = true;
    peer.inBattleId = null;
    peer.battleImmunityUntil = 0;
    peer.exploredCount = visited.size;
    peer.distanceToExit = distanceToExit(board.cells, peer.startKey, peer.goalKey);
    peer.bombsHit = 0;
  }

  overlayEnd.classList.add('hidden');
  inspectBar.classList.add('hidden');
  statTime.textContent = '00:00';
  syncAllVisuals();
  updateRaceHUD();
}

function launchHostOnlineMatch() {
  if (!raceSession.connected || raceSession.role !== 'host') return;
  const gameMode = waitingGameMode === 'crossfire' ? 'crossfire' : 'classic';
  const difficultyId = sanitizeDifficultyForMode(
    waitingDiffId || waitingDiffSelect.value || 'medium',
    gameMode
  );
  waitingDiffId = difficultyId;
  const seed = randomMazeSeed();

  let assignments = null;
  if (gameMode === 'crossfire') {
    const radius = (DIFFICULTIES[difficultyId] || DIFFICULTIES.large).radius;
    const orderedIds = [raceSession.localClientId, ...[...onlinePeers.keys()].sort()];
    assignments = assignCrossfireCorners(orderedIds, radius, seed);
  }

  raceSession.send({ type: 'start', difficultyId, seed, gameMode, assignments });
  beginSyncedRace(difficultyId, seed, 'online', { gameMode, assignments });
}

function beginSyncedRace(
  difficultyId,
  seed,
  type = 'online',
  { gameMode = 'classic', assignments = null } = {}
) {
  inWaitingRoom = false;
  rematchVotes.clear();
  rematchLaunching = false;
  raceMode = true;
  raceType = type;
  activeGameMode = type === 'online' && gameMode === 'crossfire' ? 'crossfire' : 'classic';
  const resolvedDiffId = sanitizeDifficultyForMode(difficultyId, activeGameMode);
  crossfireAssignments = activeGameMode === 'crossfire' ? assignments : null;

  startedModalOpen = false;
  returnToStartOnClose = false;
  document.body.classList.remove('in-start-menu');
  overlayStart.classList.add('hidden');
  overlayRace.classList.add('hidden');
  overlayAi.classList.add('hidden');
  overlayProfile.classList.add('hidden');
  scene3d.setMenuShowcase(false, { instant: false });
  raceBar.classList.remove('hidden');
  diffSelect.disabled = true;
  btnNew.disabled = true;

  if (type === 'ai') {
    const aiColor = playerProfile.jacketColor === '#f43f5e' ? '#f59e0b' : '#f43f5e';
    aiProfile = {
      name: `AI (${AI_LEVELS[selectedAiLevel]?.label || 'Medium'})`,
      icon: '🤖',
      jacketColor: aiColor,
      skinColor: '#f5cba7',
      hairColor: '#1e293b',
    };
  }

  const myAssign =
    activeGameMode === 'crossfire' ? crossfireAssignments?.[raceSession.localClientId] : null;
  const effectiveSeed = myAssign ? myAssign.playerSeed : seed;
  startNewGame(resolvedDiffId, effectiveSeed, {
    isRace: true,
    startKey: myAssign?.startKey || null,
    goalKey: myAssign?.goalKey || null,
  });

  if (type === 'online') {
    publishCurrentRoomToDirectory(true);
    if (activeGameMode === 'crossfire') {
      refreshCrossfireDistinctColors();
    } else {
      scene3d.setPlayerCrossfireBadge({ visible: false });
    }
  } else {
    scene3d.setPlayerCrossfireBadge({ visible: false });
  }

  if (type === 'ai') {
    aiRival = new AiRival(board, selectedAiLevel);
    aiDistanceToExit = distanceToExit(board.cells, aiRival.currentKey, board.goalKey);
  } else {
    aiRival = null;
  }
  updateRaceHUD();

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

    aiTravelTimer = setTimeout(() => {
      aiTravelTimer = null;
      if (!raceMode || raceType !== 'ai' || !aiRival || won || gameOver) return;

      const outcome = aiRival.applyArrival(move.targetKey);
      aiDistanceToExit = distanceToExit(board.cells, aiRival.currentKey, board.goalKey);
      updateRaceHUD();

      if (outcome === 'win') {
        const elapsed = (performance.now() - startedAt) / 1000;
        aiDistanceToExit = 0;
        updateRaceHUD();
        finishRace(false, elapsed, rivalDisplayName());
        return;
      }

      if (outcome === 'bomb') {
        showToast(
          `${rivalDisplayName()} hit a bomb! 6s penalty before restarting at START.`,
          'safe',
          2800
        );

        aiRespawnTimer = setTimeout(() => {
          aiRespawnTimer = null;
          if (!raceMode || raceType !== 'ai' || !aiRival || won || gameOver) return;
          aiRival.respawnAtStart();
          aiDistanceToExit = distanceToExit(board.cells, board.startKey, board.goalKey);
          updateRaceHUD();
          scheduleNextAiMove();
        }, RACE_BOMB_PENALTY_MS);
        return;
      }

      scheduleNextAiMove();
    }, totalTravelMs);
  }, aiRival.nextThinkDelayMs());
}

function leaveRaceMode(sendDisconnect = true) {
  lobbyDirectory.unpublishRoom();
  if (sendDisconnect) {
    raceSession.disconnect();
  }
  clearTimers();
  clearBattleState();
  rematchVotes.clear();
  rematchLaunching = false;
  onlinePeers.clear();
  raceMode = false;
  raceType = null;
  activeGameMode = 'classic';
  crossfireAssignments = null;
  crossfireColorMap = {};
  aiRival = null;
  inWaitingRoom = false;
  raceBar.classList.add('hidden');
  scene3d.setRivalVisible(false);
  scene3d.setPlayerCrossfireBadge({ visible: false });
  scene3d.clearRemotePlayers();
  diffSelect.disabled = false;
  btnNew.disabled = false;
  resetLobbyViews();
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
  }

  updateRaceHUD();
  return newlyRevealed;
}

function handleRoomClick(cellKey) {
  if (
    !board ||
    gameOver ||
    won ||
    isAnyModalOpen() ||
    raceLockedCountdown ||
    respawning ||
    autoPilotActive ||
    !cellKey
  ) {
    return;
  }
  if (moveSegment && moveSegment.entersUnvisited) return;

  const isVis = visited.has(cellKey);
  const isFront = isFrontierCell(cellKey);
  if (!isVis && !isFront) return;

  if (flags.has(cellKey)) {
    sfx.playBlocked();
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

  if (raceMode && raceType === 'online' && activeGameMode === 'crossfire') {
    raceSession.send({ type: 'step', fromKey: currentRoomKey, toKey: nextKey });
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
          `BOOM! 6s penalty — restarting at START in ${secsLeft}s...`,
          'warn',
          RACE_BOMB_PENALTY_MS + 200
        );
        if (respawnTickTimer) clearInterval(respawnTickTimer);
        respawnTickTimer = setInterval(() => {
          secsLeft--;
          if (secsLeft > 0 && respawning && raceMode && !won && !gameOver) {
            showToast(
              `BOOM! 6s penalty — restarting at START in ${secsLeft}s...`,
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
          piecePos.z = ws.z;
          pieceYaw = Math.atan2(-ws.x, -ws.z);
          respawning = false;
          scene3d.respawnPlayer();
          scene3d.setCharacterTransform(piecePos.x, piecePos.z, pieceYaw, 0);
          syncAllVisuals();
          updateRaceHUD();
          if (raceType === 'online') {
            raceSession.send({
              type: 'respawn',
              cellKey: board.startKey,
              distanceToExit: getMyDistanceToExit(),
            });
          }
          showToast('Back at START — keep racing!', '', 1800);
          refreshHover();
          if (autoPilotActive) {
            scheduleAutoPilotStep(220);
          }
        }, RACE_BOMB_PENALTY_MS);
        return;
      }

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
            winnerName: normalizeDisplayName(playerProfile.name, DEFAULT_DISPLAY_NAME),
          });
        }
        finishRace(true, elapsed);
      } else {
        triggerVictory();
      }
      return;
    }
  }

  syncAllVisuals();
  updateRaceHUD();
  if (raceMode && raceType === 'online') {
    raceSession.send({
      type: 'pos',
      cellKey: currentRoomKey,
      fromKey: seg.fromKey,
      exploredCount: visited.size,
      distanceToExit: getMyDistanceToExit(),
    });
    if (activeGameMode === 'crossfire' && raceSession.role === 'host') {
      hostCheckAndTriggerBattle(raceSession.localClientId, currentRoomKey);
    }
  }

  if (myActiveBattle && !myActiveBattle.resolved) {
    return;
  }

  if (moveQueue.length > 0) {
    beginNextMoveStep();
  } else {
    refreshHover();
    if (autoPilotActive && !won && !gameOver && !respawning) {
      scheduleAutoPilotStep(160);
    }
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

function setControlsExpanded(next) {
  controlsExpanded = next;
  controlsDrawer.classList.toggle('hidden', !controlsExpanded);
  if (btnToggleControls) {
    btnToggleControls.setAttribute('aria-expanded', String(controlsExpanded));
  }
  if (controlsCaret) {
    controlsCaret.textContent = controlsExpanded ? '▾' : '▴';
  }
  if (btnToggleControlsMobile) {
    btnToggleControlsMobile.setAttribute('aria-expanded', String(controlsExpanded));
  }
  if (controlsCaretMobile) {
    controlsCaretMobile.textContent = controlsExpanded ? '▾' : '▴';
  }
}

function triggerVictory() {
  if (won || gameOver) return;
  stopAutoPilot();
  won = true;
  finishedElapsedSec = (performance.now() - startedAt) / 1000;
  sfx.playVictory();
  syncAllVisuals();
  showEndModal(true);
}

function updateRematchVoteUI() {
  if (!raceMode || raceType !== 'online' || !(won || gameOver)) {
    rematchVoteStatusEl.classList.add('hidden');
    btnRematch.classList.remove('btn-rematch-voted');
    return;
  }

  const allPlayerIds = [raceSession.localClientId, ...onlinePeers.keys()];
  const status = checkRematchConsensus(allPlayerIds, rematchVotes);
  const iVoted = rematchVotes.has(raceSession.localClientId);
  const isHostOnline = raceSession.role === 'host';

  btnBackWaiting.classList.toggle('hidden', !isHostOnline);

  if (onlinePeers.size === 0) {
    btnRematch.classList.add('hidden');
    rematchVoteStatusEl.classList.remove('hidden');
    rematchVoteStatusEl.className = 'rematch-vote-status';
    rematchVoteStatusEl.textContent =
      'Room is open for new players to join — return to Waiting Room or Exit to Solo.';
    return;
  }

  btnRematch.classList.remove('hidden');
  btnRematch.classList.toggle('btn-rematch-voted', iVoted);
  btnRematch.textContent = iVoted
    ? `✓ Voted Rematch (${status.votedCount}/${status.totalCount})`
    : `Vote Rematch (${status.votedCount}/${status.totalCount})`;

  rematchVoteStatusEl.classList.remove('hidden');
  if (status.ready) {
    rematchVoteStatusEl.className = 'rematch-vote-status ready';
    rematchVoteStatusEl.textContent = `Everyone voted Rematch (${status.votedCount}/${status.totalCount})! Starting a new maze...`;
    if (isHostOnline && !rematchLaunching) {
      rematchLaunching = true;
      setTimeout(() => {
        if (!raceMode || raceType !== 'online' || !raceSession.connected) {
          rematchLaunching = false;
          return;
        }
        launchHostOnlineMatch();
      }, 450);
    }
  } else {
    rematchVoteStatusEl.className = 'rematch-vote-status';
    rematchVoteStatusEl.textContent = `Rematch Votes: ${status.votedCount} / ${status.totalCount} — room is open for new players to join!`;
  }
}

function finishRace(youWon, winnerElapsedSec, winnerName = null) {
  if (won || gameOver) return;
  clearTimers();
  clearBattleState();
  rematchVotes.clear();
  rematchLaunching = false;
  won = youWon;
  gameOver = !youWon;
  finishedElapsedSec = (performance.now() - startedAt) / 1000;
  if (youWon) sfx.playVictory();
  else sfx.playBlocked();
  syncAllVisuals();

  const isOnline = raceType === 'online';
  const isHostOnline = isOnline && raceSession.role === 'host';
  const isAi = raceType === 'ai';

  // As soon as the game ends, re-open the multiplayer room so new players can see & join it!
  if (isOnline) {
    publishCurrentRoomToDirectory(false);
  }

  btnRematch.classList.remove('btn-rematch-voted');
  btnRematch.classList.toggle('hidden', !(isAi || (isOnline && onlinePeers.size > 0)));
  if (isAi) {
    btnRematch.textContent = 'Rematch (New Maze)';
    rematchVoteStatusEl.classList.add('hidden');
  }
  btnBackWaiting.classList.toggle('hidden', !isHostOnline);
  btnRetrySame.classList.add('hidden');
  btnPlayAgain.textContent = 'Exit to Solo';

  const oppName = winnerName || rivalDisplayName();
  if (youWon) {
    endBadge.textContent = '🏆 RACE VICTORY';
    endBadge.className = 'modal-badge victory';
    endTitle.textContent = `You Beat ${oppName}!`;
    endDesc.textContent = `You reached EXIT first in ${formatTime(winnerElapsedSec)}!`;
  } else {
    endBadge.textContent = '⚔ RACE FINISHED';
    endBadge.className = 'modal-badge danger';
    endTitle.textContent = `${oppName} Reached EXIT First!`;
    endDesc.textContent = isOnline
      ? `${oppName} finished in ${formatTime(winnerElapsedSec)}. Vote Rematch to play a brand-new maze with everyone!`
      : `${oppName} finished in ${formatTime(winnerElapsedSec)}. Ready for a rematch?`;
  }

  const diffShort = board.difficulty.label.split(' ')[0];
  endStats.innerHTML = `
    <div class="stat-box">
      <span class="stat-label">WINNING TIME</span>
      <span class="stat-val">${formatTime(winnerElapsedSec)}</span>
    </div>
    <div class="stat-box">
      <span class="stat-label">DIFFICULTY</span>
      <span class="stat-val">${diffShort}</span>
    </div>
    <div class="stat-box">
      <span class="stat-label">YOUR BOMBS HIT</span>
      <span class="stat-val">${myBombsHit}</span>
    </div>
  `;
  if (isOnline) {
    updateRematchVoteUI();
  }
  overlayEnd.classList.remove('hidden');
}

function showEndModal(isVictory) {
  btnRematch.classList.add('hidden');
  btnRematch.classList.remove('btn-rematch-voted');
  rematchVoteStatusEl.classList.add('hidden');
  btnBackWaiting.classList.add('hidden');
  btnRetrySame.classList.remove('hidden');
  btnPlayAgain.textContent = 'New Maze';

  const safeTotal = board.cells.size - board.mines.size;
  const diffShort = board.difficulty.label.split(' ')[0];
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
      <span class="stat-label">DIFFICULTY</span>
      <span class="stat-val">${diffShort}</span>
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
    currentRoomKey,
  });
}

function hidePlayerHoverTooltip() {
  if (playerHoverTooltip) {
    playerHoverTooltip.classList.add('hidden');
  }
}

function updatePlayerHoverTooltip(pickedHexKey) {
  if (
    !playerHoverTooltip ||
    !raceMode ||
    raceType !== 'online' ||
    activeGameMode !== 'crossfire' ||
    isAnyModalOpen() ||
    pointerDown ||
    gameOver ||
    won
  ) {
    hidePlayerHoverTooltip();
    return;
  }

  const peerIds = scene3d.pickRemotePlayersAtClientPos(lastClientX, lastClientY, pickedHexKey);
  if (!peerIds || peerIds.length === 0) {
    hidePlayerHoverTooltip();
    return;
  }

  playerHoverTooltip.innerHTML = '';
  for (const pid of peerIds) {
    const peer = onlinePeers.get(pid);
    if (!peer) continue;
    const row = document.createElement('div');
    row.className = 'hover-player-row';

    const badge = document.createElement('span');
    badge.className = 'profile-avatar-badge';
    setAvatarBadge(
      badge,
      normalizeProfileIcon(peer.icon, DEFAULT_PROFILE_ICON),
      peer.jacketColor || '#f43f5e',
      true
    );

    const nameSpan = document.createElement('span');
    nameSpan.textContent = normalizeDisplayName(peer.name, 'Player');

    row.append(badge, nameSpan);
    playerHoverTooltip.appendChild(row);
  }

  if (playerHoverTooltip.children.length === 0) {
    hidePlayerHoverTooltip();
    return;
  }

  const clampedX = Math.max(76, Math.min(window.innerWidth - 76, lastClientX));
  const clampedY = Math.max(58, lastClientY);
  playerHoverTooltip.style.left = `${Math.round(clampedX)}px`;
  playerHoverTooltip.style.top = `${Math.round(clampedY)}px`;
  playerHoverTooltip.classList.remove('hidden');
}

function refreshHover() {
  if (!board || isAnyModalOpen() || gameOver || won || pointerDown || raceLockedCountdown || respawning) {
    scene3d.setHoverHex(null, null);
    viewport.classList.remove('can-click');
    hidePlayerHoverTooltip();
    return;
  }

  const picked = scene3d.pickHexAtClientPos(lastClientX, lastClientY);
  updatePlayerHoverTooltip(picked);

  if (!picked) {
    scene3d.setHoverHex(null, null);
    viewport.classList.remove('can-click');
    return;
  }

  const isVis = visited.has(picked);
  const isFront = isFrontierCell(picked);

  if (!isVis && !isFront) {
    scene3d.setHoverHex(null, null);
    viewport.classList.remove('can-click');
    return;
  }

  const isFlagged = flags.has(picked);
  const isGoal = picked === board.goalKey;
  let status = 'visited';

  if (isFlagged) {
    status = 'flagged';
    viewport.classList.add('can-click');
  } else if (isGoal && isFront) {
    status = 'goal';
    viewport.classList.add('can-click');
  } else if (isFront) {
    status = 'frontier';
    viewport.classList.add('can-click');
  } else {
    status = 'visited';
    viewport.classList.add('can-click');
  }

  scene3d.setHoverHex(picked, status);
}

// --- Race Lobby & Unified Waiting Room Management ---

function switchRaceTab(tabId) {
  if (inWaitingRoom) return;
  const resolvedTab = tabId === 'host' || tabId === 'join' ? tabId : 'local';
  activeRaceTab = resolvedTab;

  const tabs = [
    [tabLocal, panelLocal, 'local'],
    [tabHost, panelHost, 'host'],
    [tabJoin, panelJoin, 'join'],
  ];
  for (const [btn, panel, id] of tabs) {
    const active = id === resolvedTab;
    btn.classList.toggle('active', active);
    btn.setAttribute('aria-selected', String(active));
    panel.classList.toggle('hidden', !active);
  }
  waitingRoomView.classList.add('hidden');
  raceLobbyStatus.classList.add('hidden');
  if (resolvedTab === 'local' || resolvedTab === 'join') {
    lobbyDirectory.scan();
    renderOpenRoomsLists();
  }
}

function resetLobbyViews() {
  inWaitingRoom = false;
  raceTabsEl.classList.remove('hidden');
  waitingRoomView.classList.add('hidden');
  raceLobbyStatus.classList.add('hidden');
}

function transferHostTo(peerId) {
  if (!raceSession.connected || raceSession.role !== 'host') return;
  const target = onlinePeers.get(peerId);
  if (!target) return;
  raceSession.setRole('guest', peerId);
  raceSession.send({
    type: 'transfer-host',
    newHostId: peerId,
    difficultyId: waitingDiffId,
    gameMode: waitingGameMode,
  });
  renderWaitingRoomState();
  showToast(`Transferred Host to ${target.name}.`, '', 2600);
}

function kickPeerFromRoom(peerId) {
  if (!raceSession.connected || raceSession.role !== 'host') return;
  const target = onlinePeers.get(peerId);
  if (!target) return;
  const targetName = target.name;
  raceSession.kickPeer(peerId);
  showToast(`Kicked ${targetName} from the room.`, 'warn', 2600);
}

function renderWaitingRoomState() {
  if (!inWaitingRoom) return;
  const isHost = raceSession.role === 'host';
  const peers = getPeerList();
  const connected = peers.length > 0;
  const isLocal = raceSession.isLocalRoom || raceSession.roomCode === LOCAL_ROOM_CODE;
  const diff = DIFFICULTIES[waitingDiffId] || DIFFICULTIES.medium;

  // Hide tabs so nobody can accidentally switch to Join/Host while inside the Waiting Room
  raceTabsEl.classList.add('hidden');
  panelLocal.classList.add('hidden');
  panelHost.classList.add('hidden');
  panelJoin.classList.add('hidden');
  waitingRoomView.classList.remove('hidden');

  waitingRoomBadge.textContent = isLocal
    ? `LOCAL WAITING ROOM (${peers.length + 1})`
    : `ROOM: ${raceSession.roomCode || ''} (${peers.length + 1})`;
  waitingCodeBlock.classList.toggle('hidden', isLocal);
  if (!isLocal && raceSession.roomCode) {
    waitingRoomCodeEl.textContent = raceSession.roomCode;
  }

  // Dynamically build multi-player roster (2–6 players!)
  rosterListEl.innerHTML = '';

  // 1. Local player's row
  const myRow = document.createElement('div');
  myRow.className = 'roster-row';
  const myLeft = document.createElement('span');
  const myBadge = document.createElement('span');
  myBadge.className = 'profile-avatar-badge';
  setAvatarBadge(
    myBadge,
    normalizeProfileIcon(playerProfile.icon, DEFAULT_PROFILE_ICON),
    playerProfile.jacketColor,
    true
  );
  const myNameSpan = document.createElement('span');
  myNameSpan.textContent = `${normalizeDisplayName(playerProfile.name, DEFAULT_DISPLAY_NAME)} (You)`;
  myLeft.append(myBadge, myNameSpan);

  const myRoleBadge = document.createElement('span');
  myRoleBadge.className = 'roster-badge ready';
  myRoleBadge.textContent = isHost ? 'Host' : 'Ready ✓';
  myRow.append(myLeft, myRoleBadge);
  rosterListEl.appendChild(myRow);

  // 2. Connected peers (or waiting placeholder if alone)
  if (connected) {
    for (const peer of peers) {
      const row = document.createElement('div');
      row.className = 'roster-row';

      const left = document.createElement('span');
      const badge = document.createElement('span');
      badge.className = 'profile-avatar-badge';
      setAvatarBadge(
        badge,
        normalizeProfileIcon(peer.icon, DEFAULT_PROFILE_ICON),
        peer.jacketColor || '#f43f5e',
        true
      );
      const nameSpan = document.createElement('span');
      nameSpan.textContent = normalizeDisplayName(peer.name, 'Player');
      left.append(badge, nameSpan);

      const right = document.createElement('div');
      right.className = 'roster-right-actions';
      if (isHost) {
        const makeHostBtn = document.createElement('button');
        makeHostBtn.type = 'button';
        makeHostBtn.className = 'btn-mini';
        makeHostBtn.textContent = 'Make Host';
        makeHostBtn.title = `Transfer Host control to ${peer.name}`;
        makeHostBtn.addEventListener('click', () => transferHostTo(peer.id));
        right.appendChild(makeHostBtn);

        const kickBtn = document.createElement('button');
        kickBtn.type = 'button';
        kickBtn.className = 'btn-mini btn-mini-danger';
        kickBtn.textContent = 'Kick';
        kickBtn.title = `Kick ${peer.name} from this room`;
        kickBtn.addEventListener('click', () => kickPeerFromRoom(peer.id));
        right.appendChild(kickBtn);
      }
      const statusBadge = document.createElement('span');
      statusBadge.className = 'roster-badge ready';
      statusBadge.textContent = peer.id === raceSession.hostId ? 'Host' : 'Connected ✓';
      right.appendChild(statusBadge);

      row.append(left, right);
      rosterListEl.appendChild(row);
    }
  } else {
    const emptyRow = document.createElement('div');
    emptyRow.className = 'roster-row';
    const left = document.createElement('span');
    const badge = document.createElement('span');
    badge.className = 'profile-avatar-badge';
    setAvatarBadge(badge, '?', '#475569', false);
    const nameSpan = document.createElement('span');
    nameSpan.textContent = 'Player 2';
    left.append(badge, nameSpan);

    const statusBadge = document.createElement('span');
    statusBadge.className = 'roster-badge waiting';
    statusBadge.textContent = 'Waiting...';
    emptyRow.append(left, statusBadge);
    rosterListEl.appendChild(emptyRow);
  }

  // Host controls vs Guest controls
  waitingHostControls.classList.toggle('hidden', !isHost);
  waitingGuestControls.classList.toggle('hidden', isHost);

  const modeInfo = GAME_MODES[waitingGameMode] || GAME_MODES.classic;
  waitingModeBtns.forEach((b) => b.classList.toggle('active', b.dataset.gameMode === modeInfo.id));
  if (waitingModeDescEl) {
    waitingModeDescEl.textContent = modeInfo.desc;
  }
  if (guestModeLabel) {
    guestModeLabel.textContent =
      modeInfo.id === 'crossfire' ? '⚔️ Crossfire Duel' : '🏁 Classic Race';
  }

  // Enforce Hard+ minimum board size for Crossfire Duel (disable Easy & Medium since they're too small!)
  const isCrossfire = modeInfo.id === 'crossfire';
  for (const opt of waitingDiffSelect.options) {
    const disallowed = isCrossfire && !CROSSFIRE_ALLOWED_DIFFICULTIES.includes(opt.value);
    opt.disabled = disallowed;
    opt.hidden = disallowed;
  }
  waitingDiffId = sanitizeDifficultyForMode(waitingDiffId, modeInfo.id);
  const resolvedDiff = DIFFICULTIES[waitingDiffId] || DIFFICULTIES.large;
  waitingDiffSelect.value = waitingDiffId;
  guestDiffLabel.textContent = resolvedDiff.label;

  if (isHost) {
    btnHostStartRace.disabled = !connected;
    btnHostStartRace.textContent = connected
      ? modeInfo.id === 'crossfire'
        ? `Start Crossfire Duel (${peers.length + 1} Players)`
        : `Start Race (${peers.length + 1} Players)`
      : 'Waiting for Player 2...';
  } else {
    guestWaitingBanner.textContent = `Waiting for ${getHostDisplayName()} to start the match...`;
  }
}

function openStartMenu({ instantCamera = false } = {}) {
  if (raceMode || inWaitingRoom || raceSession.role) {
    leaveRaceMode(true);
    startNewGame(diffSelect.value);
  } else if (gameOver || won) {
    startNewGame(diffSelect.value);
  }
  setControlsExpanded(false);
  returnToStartOnClose = false;
  startedModalOpen = true;
  document.body.classList.add('in-start-menu');
  overlayRace.classList.add('hidden');
  overlayAi.classList.add('hidden');
  overlayProfile.classList.add('hidden');
  overlayEnd.classList.add('hidden');
  inspectBar.classList.add('hidden');
  overlayStart.classList.remove('hidden');
  applyProfileToUIAndScene();
  scene3d.setMenuShowcase(true, { instant: instantCamera });
  refreshHover();
}

function dismissStartMenuToSolo() {
  commitStartUsername();
  returnToStartOnClose = false;
  startedModalOpen = false;
  document.body.classList.remove('in-start-menu');
  overlayStart.classList.add('hidden');
  scene3d.setMenuShowcase(false, { instant: false });
  refreshHover();
}

function openRaceLobby(initialTab = 'local', { fromStart = false } = {}) {
  startedModalOpen = false;
  returnToStartOnClose = fromStart;
  overlayStart.classList.add('hidden');
  overlayAi.classList.add('hidden');
  overlayProfile.classList.add('hidden');
  overlayEnd.classList.add('hidden');

  if (!fromStart) {
    document.body.classList.remove('in-start-menu');
    scene3d.setMenuShowcase(false, { instant: false });
  }

  if (!inWaitingRoom) {
    resetLobbyViews();
    switchRaceTab(initialTab);
    lobbyDirectory.scan();
    renderOpenRoomsLists();
  } else {
    renderWaitingRoomState();
  }
  overlayRace.classList.remove('hidden');
}

function openAiModal({ fromStart = false } = {}) {
  startedModalOpen = false;
  returnToStartOnClose = fromStart;
  overlayStart.classList.add('hidden');
  overlayRace.classList.add('hidden');
  overlayProfile.classList.add('hidden');
  overlayEnd.classList.add('hidden');

  raceAiDiffSelect.value = diffSelect.value;
  overlayAi.classList.remove('hidden');
}

function openProfileModal() {
  startedModalOpen = false;
  document.body.classList.remove('in-start-menu');
  overlayStart.classList.add('hidden');
  overlayRace.classList.add('hidden');
  overlayAi.classList.add('hidden');
  applyProfileToUIAndScene();
  overlayProfile.classList.remove('hidden');
}

// --- Event Listeners ---

function commitStartUsername() {
  if (!startNameInput) return;
  playerProfile.name = normalizeDisplayName(startNameInput.value, DEFAULT_DISPLAY_NAME);
  startNameInput.value = playerProfile.name;
  saveProfile();
  applyProfileToUIAndScene();
}

if (startNameInput) {
  startNameInput.addEventListener('input', () => {
    if (startNameInput.value.length > MAX_DISPLAY_NAME_LENGTH) {
      startNameInput.value = startNameInput.value.slice(0, MAX_DISPLAY_NAME_LENGTH);
    }
    updateProfileNameCounter(startNameInput.value);
    playerProfile.name = normalizeDisplayName(startNameInput.value, DEFAULT_DISPLAY_NAME);
    saveProfile();
    applyProfileToUIAndScene();
  });

  startNameInput.addEventListener('blur', () => {
    commitStartUsername();
  });

  startNameInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      commitStartUsername();
      startNameInput.blur();
    }
  });
}

btnStartSolo.addEventListener('click', () => {
  dismissStartMenuToSolo();
});

btnStartMultiplayer.addEventListener('click', () => {
  commitStartUsername();
  openRaceLobby('local', { fromStart: true });
});

btnStartAi.addEventListener('click', () => {
  commitStartUsername();
  openAiModal({ fromStart: true });
});

btnBackMenu.addEventListener('click', () => {
  openStartMenu({ instantCamera: false });
});

btnProfile.addEventListener('click', () => openProfileModal());
btnCloseProfile.addEventListener('click', () => {
  profileNameInput.value = normalizeDisplayName(playerProfile.name, DEFAULT_DISPLAY_NAME);
  updateProfileNameCounter(profileNameInput.value);
  overlayProfile.classList.add('hidden');
});

profileNameInput.addEventListener('input', () => {
  if (profileNameInput.value.length > MAX_DISPLAY_NAME_LENGTH) {
    profileNameInput.value = profileNameInput.value.slice(0, MAX_DISPLAY_NAME_LENGTH);
  }
  updateProfileNameCounter(profileNameInput.value);
  playerProfile.name = normalizeDisplayName(profileNameInput.value, DEFAULT_DISPLAY_NAME);
  saveProfile();
  applyProfileToUIAndScene();
});

profileNameInput.addEventListener('blur', () => {
  playerProfile.name = normalizeDisplayName(profileNameInput.value, DEFAULT_DISPLAY_NAME);
  profileNameInput.value = playerProfile.name;
  updateProfileNameCounter(profileNameInput.value);
  saveProfile();
  applyProfileToUIAndScene();
});

iconPickBtns.forEach((btn) => {
  btn.addEventListener('click', () => {
    playerProfile.icon = normalizeProfileIcon(btn.dataset.icon, DEFAULT_PROFILE_ICON);
    saveProfile();
    applyProfileToUIAndScene();
  });
});

jacketSwatches.forEach((btn) => {
  btn.addEventListener('click', () => {
    playerProfile.jacketColor = btn.dataset.color;
    saveProfile();
    applyProfileToUIAndScene();
  });
});

skinSwatches.forEach((btn) => {
  btn.addEventListener('click', () => {
    playerProfile.skinColor = btn.dataset.color;
    saveProfile();
    applyProfileToUIAndScene();
  });
});

hairSwatches.forEach((btn) => {
  btn.addEventListener('click', () => {
    playerProfile.hairColor = btn.dataset.color;
    saveProfile();
    applyProfileToUIAndScene();
  });
});

themeBtns.forEach((btn) => {
  btn.addEventListener('click', () => {
    playerProfile.theme = btn.dataset.theme;
    saveProfile();
    applyProfileToUIAndScene();
  });
});

tabLocal.addEventListener('click', () => switchRaceTab('local'));
tabHost.addEventListener('click', () => switchRaceTab('host'));
tabJoin.addEventListener('click', () => switchRaceTab('join'));

btnCloseRace.addEventListener('click', () => {
  overlayRace.classList.add('hidden');
  if (!raceMode && (inWaitingRoom || raceSession.role)) {
    lobbyDirectory.unpublishRoom();
    raceSession.disconnect();
    onlinePeers.clear();
    resetLobbyViews();
  }
  if (returnToStartOnClose && !raceMode) {
    openStartMenu({ instantCamera: false });
  }
});

btnCloseAi.addEventListener('click', () => {
  overlayAi.classList.add('hidden');
  if (returnToStartOnClose && !raceMode) {
    openStartMenu({ instantCamera: false });
  }
});

let refreshVisualTimer = null;

function triggerRoomRefreshFeedback(btnEl, statusEl, scanMessage) {
  lobbyDirectory.scan();
  renderOpenRoomsLists();

  const labelEl = btnEl?.querySelector('.refresh-label');
  if (btnEl) {
    btnEl.classList.add('is-refreshing');
    btnEl.disabled = true;
  }
  if (labelEl) labelEl.textContent = 'Refreshing...';
  if (statusEl) {
    statusEl.textContent = scanMessage;
    statusEl.classList.remove('hidden');
  }

  if (refreshVisualTimer) clearTimeout(refreshVisualTimer);
  refreshVisualTimer = setTimeout(() => {
    refreshVisualTimer = null;
    renderOpenRoomsLists();
    if (btnEl) {
      btnEl.classList.remove('is-refreshing');
      btnEl.disabled = false;
    }
    if (labelEl) labelEl.textContent = 'Refresh';
    if (statusEl) {
      statusEl.classList.add('hidden');
    }
  }, 900);
}

btnRefreshLocalRooms.addEventListener('click', () => {
  triggerRoomRefreshFeedback(
    btnRefreshLocalRooms,
    localRefreshStatusEl,
    'Scanning for local rooms...'
  );
});

btnRefreshJoinRooms.addEventListener('click', () => {
  triggerRoomRefreshFeedback(
    btnRefreshJoinRooms,
    joinRefreshStatusEl,
    'Scanning for open rooms...'
  );
});

btnEnterLocal.addEventListener('click', () => {
  waitingDiffId = diffSelect.value || 'medium';
  waitingDiffSelect.value = waitingDiffId;
  const code = lobbyDirectory.pickNextFreeLocalCode();
  raceSession.hostLocalRoom(code);
});

btnHostRace.addEventListener('click', () => {
  waitingDiffId = diffSelect.value || 'medium';
  waitingDiffSelect.value = waitingDiffId;
  raceSession.host();
});

waitingModeBtns.forEach((btn) => {
  btn.addEventListener('click', () => {
    if (raceSession.role !== 'host') return;
    const nextMode = btn.dataset.gameMode === 'crossfire' ? 'crossfire' : 'classic';
    if (waitingGameMode === nextMode) return;
    waitingGameMode = nextMode;
    waitingDiffId = sanitizeDifficultyForMode(waitingDiffId, waitingGameMode);
    renderWaitingRoomState();
    publishCurrentRoomToDirectory(false);
    if (raceSession.connected) {
      raceSession.send({
        type: 'lobby-config',
        difficultyId: waitingDiffId,
        gameMode: waitingGameMode,
        hostId: raceSession.hostId || raceSession.localClientId,
      });
    }
  });
});

waitingDiffSelect.addEventListener('change', () => {
  if (raceSession.role !== 'host') return;
  waitingDiffId = sanitizeDifficultyForMode(waitingDiffSelect.value, waitingGameMode);
  waitingDiffSelect.value = waitingDiffId;
  publishCurrentRoomToDirectory(false);
  if (raceSession.connected) {
    raceSession.send({
      type: 'lobby-config',
      difficultyId: waitingDiffId,
      gameMode: waitingGameMode,
      hostId: raceSession.hostId || raceSession.localClientId,
    });
  }
});

battleMoveBtns.forEach((btn) => {
  btn.addEventListener('click', () => {
    submitLocalBattleMove(btn.dataset.battleMove);
  });
});

btnHostStartRace.addEventListener('click', () => {
  launchHostOnlineMatch();
});

btnWaitingBack.addEventListener('click', () => {
  const wasLocal = raceSession.isLocalRoom;
  const wasHost = raceSession.role === 'host';
  lobbyDirectory.unpublishRoom();
  raceSession.disconnect();
  onlinePeers.clear();
  resetLobbyViews();
  switchRaceTab(wasLocal ? 'local' : wasHost ? 'host' : 'join');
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
  if (!raceMode || raceType !== 'online' || !raceSession.connected) {
    leaveRaceMode(true);
    startNewGame(diffSelect.value);
    return;
  }

  // Every player (Host and Guests alike, across 2–6 players) casts a Rematch vote!
  const myId = raceSession.localClientId;
  const nextVoted = !rematchVotes.has(myId);
  if (nextVoted) rematchVotes.add(myId);
  else rematchVotes.delete(myId);

  raceSession.send({ type: 'rematch-vote', voted: nextVoted });
  sfx.playFlag(nextVoted);
  updateRematchVoteUI();
});

btnBackWaiting.addEventListener('click', () => {
  if (!raceSession.connected || raceSession.role !== 'host') return;
  clearTimers();
  clearBattleState();
  raceMode = false;
  activeGameMode = 'classic';
  crossfireAssignments = null;
  crossfireColorMap = {};
  raceBar.classList.add('hidden');
  overlayEnd.classList.add('hidden');
  scene3d.setRivalVisible(false);
  scene3d.setPlayerCrossfireBadge({ visible: false });
  scene3d.clearRemotePlayers();

  inWaitingRoom = true;
  overlayRace.classList.remove('hidden');
  renderWaitingRoomState();
  publishCurrentRoomToDirectory(false);
  raceSession.send({
    type: 'back-to-waiting',
    difficultyId: waitingDiffId,
    gameMode: waitingGameMode,
  });
});

btnNew.addEventListener('click', () => {
  if (!raceMode) startNewGame(diffSelect.value);
});
diffSelect.addEventListener('change', () => {
  if (!raceMode) startNewGame(diffSelect.value);
});
btnRecenter.addEventListener('click', () => scene3d.resetCamera({ instant: false }));
if (btnRecenterMobile) {
  btnRecenterMobile.addEventListener('click', () => scene3d.resetCamera({ instant: false }));
}
btnToggleControls.addEventListener('click', () => setControlsExpanded(!controlsExpanded));
if (btnToggleControlsMobile) {
  btnToggleControlsMobile.addEventListener('click', () => setControlsExpanded(!controlsExpanded));
}
btnCloseControls.addEventListener('click', () => setControlsExpanded(false));

// Mobile / Touch Flag Mode & 3D Touch Controls (1-finger drag to orbit, 2-finger pinch/drag to zoom & pan, long-press to flag)
let touchFlagMode = false;
let touchTooltipTimer = null;

function updateFlagModeUI() {
  if (!btnFlagMode) return;
  btnFlagMode.classList.toggle('active', touchFlagMode);
  btnFlagMode.setAttribute('aria-pressed', String(touchFlagMode));
  if (flagModeLabel) {
    flagModeLabel.textContent = touchFlagMode ? 'Flag: ON' : 'Flag: OFF';
  }
}

if (btnFlagMode) {
  btnFlagMode.addEventListener('click', () => {
    touchFlagMode = !touchFlagMode;
    updateFlagModeUI();
    sfx.playFlag(touchFlagMode);
  });
}

// Unlock iOS Safari Web Audio on first touch
window.addEventListener(
  'touchstart',
  () => {
    sfx._ensureContext();
  },
  { once: true, passive: true }
);

let touchActive = false;
let touchStartX = 0;
let touchStartY = 0;
let lastTouchX = 0;
let lastTouchY = 0;
let touchMoved = false;
let touchLongPressed = false;
let touchLongPressTimer = null;
let pinchActive = false;
let lastPinchDist = 0;
let lastPinchMidX = 0;
let lastPinchMidY = 0;

function clearTouchLongPress() {
  if (touchLongPressTimer) {
    clearTimeout(touchLongPressTimer);
    touchLongPressTimer = null;
  }
}

viewport.addEventListener(
  'touchstart',
  (e) => {
    if (isAnyModalOpen()) return;
    e.preventDefault();
    clearTouchLongPress();

    if (e.touches.length === 1) {
      const t = e.touches[0];
      pinchActive = false;
      touchActive = true;
      touchStartX = t.clientX;
      touchStartY = t.clientY;
      lastTouchX = t.clientX;
      lastTouchY = t.clientY;
      lastClientX = t.clientX;
      lastClientY = t.clientY;
      touchMoved = false;
      touchLongPressed = false;

      touchLongPressTimer = setTimeout(() => {
        touchLongPressTimer = null;
        if (!touchActive || touchMoved || pinchActive || isAnyModalOpen() || gameOver || won) return;
        const holdKey = scene3d.pickHexAtClientPos(touchStartX, touchStartY);
        if (holdKey && (flags.has(holdKey) || isFrontierCell(holdKey))) {
          touchLongPressed = true;
          toggleFlag(holdKey);
          if (navigator.vibrate) {
            try {
              navigator.vibrate(18);
            } catch {
              // ignore
            }
          }
        }
      }, 380);
    } else if (e.touches.length >= 2) {
      touchActive = false;
      touchMoved = true;
      pinchActive = true;
      const t0 = e.touches[0];
      const t1 = e.touches[1];
      lastPinchDist = Math.hypot(t1.clientX - t0.clientX, t1.clientY - t0.clientY);
      lastPinchMidX = (t0.clientX + t1.clientX) * 0.5;
      lastPinchMidY = (t0.clientY + t1.clientY) * 0.5;
    }
  },
  { passive: false }
);

viewport.addEventListener(
  'touchmove',
  (e) => {
    if (isAnyModalOpen()) return;
    e.preventDefault();

    if (e.touches.length >= 2) {
      const t0 = e.touches[0];
      const t1 = e.touches[1];
      const dist = Math.hypot(t1.clientX - t0.clientX, t1.clientY - t0.clientY);
      const midX = (t0.clientX + t1.clientX) * 0.5;
      const midY = (t0.clientY + t1.clientY) * 0.5;

      if (pinchActive) {
        const pinchDelta = dist - lastPinchDist;
        if (Math.abs(pinchDelta) > 0.5) {
          scene3d.zoomCamera(-pinchDelta * 0.24);
        }
        const panDx = midX - lastPinchMidX;
        const panDy = midY - lastPinchMidY;
        if (Math.abs(panDx) > 0.3 || Math.abs(panDy) > 0.3) {
          scene3d.panCamera(panDx, panDy);
        }
      }
      pinchActive = true;
      touchActive = false;
      touchMoved = true;
      clearTouchLongPress();
      lastPinchDist = dist;
      lastPinchMidX = midX;
      lastPinchMidY = midY;
      return;
    }

    if (touchActive && e.touches.length === 1) {
      const t = e.touches[0];
      const dx = t.clientX - lastTouchX;
      const dy = t.clientY - lastTouchY;
      lastTouchX = t.clientX;
      lastTouchY = t.clientY;
      lastClientX = t.clientX;
      lastClientY = t.clientY;

      if (!touchMoved && Math.hypot(t.clientX - touchStartX, t.clientY - touchStartY) > 10) {
        touchMoved = true;
        clearTouchLongPress();
      }
      if (touchMoved) {
        scene3d.orbitCamera(-dx * 0.0075, -dy * 0.0065);
      }
    }
  },
  { passive: false }
);

viewport.addEventListener(
  'touchend',
  (e) => {
    clearTouchLongPress();
    if (e.touches.length < 2) {
      pinchActive = false;
    }
    if (e.touches.length === 0) {
      if (touchActive && !touchMoved && !touchLongPressed && !isAnyModalOpen() && !gameOver && !won) {
        const t = e.changedTouches[0];
        if (t) {
          lastClientX = t.clientX;
          lastClientY = t.clientY;
          const tappedKey = scene3d.pickHexAtClientPos(t.clientX, t.clientY);

          if (raceMode && raceType === 'online' && activeGameMode === 'crossfire') {
            const hitPeers = scene3d.pickRemotePlayersAtClientPos(t.clientX, t.clientY, tappedKey);
            if (hitPeers.length > 0) {
              updatePlayerHoverTooltip(tappedKey);
              if (touchTooltipTimer) clearTimeout(touchTooltipTimer);
              touchTooltipTimer = setTimeout(() => {
                hidePlayerHoverTooltip();
                touchTooltipTimer = null;
              }, 2600);
            } else {
              hidePlayerHoverTooltip();
            }
          }

          if (tappedKey) {
            if (touchFlagMode && (flags.has(tappedKey) || isFrontierCell(tappedKey))) {
              toggleFlag(tappedKey);
            } else {
              handleRoomClick(tappedKey);
            }
          }
        }
      }
      touchActive = false;
      touchMoved = false;
      touchLongPressed = false;
    }
  },
  { passive: false }
);

viewport.addEventListener('touchcancel', () => {
  clearTouchLongPress();
  touchActive = false;
  pinchActive = false;
  touchMoved = false;
  touchLongPressed = false;
});

// Register lightweight PWA Service Worker for iPhone / Mobile Home Screen installation
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  });
}

btnMute.addEventListener('click', () => {
  const muted = sfx.toggleMute();
  btnMute.textContent = muted ? '🔇' : '🔊';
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
  if (isAnyModalOpen()) return;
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

  if (pointerDown && !isAnyModalOpen()) {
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

  if (!wasDragged && !isAnyModalOpen() && !gameOver && !won) {
    const clickedKey = scene3d.pickHexAtClientPos(e.clientX, e.clientY);
    if (clickedKey) {
      if (btn === 0) {
        if (touchFlagMode && (flags.has(clickedKey) || isFrontierCell(clickedKey))) {
          toggleFlag(clickedKey);
        } else {
          handleRoomClick(clickedKey);
        }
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
    if (isAnyModalOpen()) return;
    e.preventDefault();
    scene3d.zoomCamera(Math.sign(e.deltaY) * 4.2);
  },
  { passive: false }
);

// Keyboard shortcuts & secret QWERTY Hard AI Auto-Pilot cheat code
window.addEventListener('keydown', (e) => {
  if (e.target.tagName === 'SELECT' || e.target.tagName === 'INPUT') return;
  const code = e.code;

  if (startedModalOpen) {
    if (code === 'Enter' || code === 'Space') {
      dismissStartMenuToSolo();
    }
    return;
  }

  if (!overlayBattle.classList.contains('hidden')) {
    if (e.key === '1') submitLocalBattleMove('strike');
    else if (e.key === '2') submitLocalBattleMove('shield');
    else if (e.key === '3') submitLocalBattleMove('surge');
    return;
  }

  if (!overlayProfile.classList.contains('hidden')) {
    if (code === 'Escape') overlayProfile.classList.add('hidden');
    return;
  }

  if (!overlayRace.classList.contains('hidden')) {
    if (code === 'Escape') btnCloseRace.click();
    return;
  }

  if (!overlayAi.classList.contains('hidden')) {
    if (code === 'Escape') btnCloseAi.click();
    return;
  }

  // Track exact cheat code sequence: qwertyuiopasdfghjklzxcvbnm
  const keyLower = typeof e.key === 'string' && e.key.length === 1 ? e.key.toLowerCase() : '';
  let typingCheat = false;
  if (keyLower && /^[a-z]$/.test(keyLower)) {
    if (keyLower === CHEAT_CODE[cheatProgress]) {
      cheatProgress++;
      typingCheat = cheatProgress >= 2;
      if (cheatProgress === CHEAT_CODE.length) {
        cheatProgress = 0;
        activateHardAiAutoPilot();
        return;
      }
    } else {
      cheatProgress = keyLower === CHEAT_CODE[0] ? 1 : 0;
    }
  } else if (code !== 'ShiftLeft' && code !== 'ShiftRight') {
    cheatProgress = 0;
  }

  // While actively typing qwertyuiop... suppress single-letter shortcuts (like R/A/C/K/E) so the maze never resets mid-code!
  if (typingCheat) {
    return;
  }

  keysHeld.add(code);

  if (code === 'KeyA') {
    if (!gameOver && !won) {
      const targetKey = scene3d.pickHexAtClientPos(lastClientX, lastClientY);
      if (targetKey) toggleFlag(targetKey);
    }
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

  if (!isAnyModalOpen()) {
    if (keysHeld.has('KeyQ') || keysHeld.has('ArrowLeft')) {
      scene3d.orbitCamera(1.8 * dt, 0);
    }
    if (keysHeld.has('KeyE') || keysHeld.has('ArrowRight')) {
      scene3d.orbitCamera(-1.8 * dt, 0);
    }
  }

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
      const jumpPeak = 3.0;
      const jumpY = Math.sin(Math.PI * t) * jumpPeak;
      piecePos.x = moveSegment.fromPos.x + dx * smooth;
      piecePos.z = moveSegment.fromPos.z + dz * smooth;
      scene3d.setCharacterTransform(piecePos.x, piecePos.z, pieceYaw, jumpY);
    }
  }

  if (board && !isAnyModalOpen() && !gameOver && !won && !raceLockedCountdown) {
    statTime.textContent = formatTime((now - startedAt) / 1000);
  }

  scene3d.update(dt, elapsed);
}

window.addEventListener('resize', () => {
  if (raceMode) updateRaceHUD();
});

window.addEventListener('beforeunload', () => {
  lobbyDirectory.unpublishRoom();
  raceSession.disconnect();
});

// Boot initial game & apply saved profile
applyProfileToUIAndScene();

const urlParams = new URLSearchParams(window.location.search);
const raceParam = urlParams.get('race');
startNewGame('medium');

if (raceParam) {
  openRaceLobby('join', { fromStart: false });
  joinRoomInput.value = raceParam.toUpperCase();
  raceSession.join(raceParam);
} else {
  document.body.classList.add('in-start-menu');
  scene3d.setMenuShowcase(true, { instant: true });
}

requestAnimationFrame(animate);
