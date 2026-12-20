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
  TROLL_OPTIONS,
  TROLL_COOLDOWN_MS,
  TROLL_POPUP_MESSAGES,
  getTrollById,
  resolveTrollTarget,
  checkRematchConsensus,
} from './trolls.js';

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
  const clean = String(raw ?? '').trim().slice(0, 16);
  return clean || fallback;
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
const btnPlay = document.getElementById('btn-play');
const btnProfile = document.getElementById('btn-profile');
const btnRace = document.getElementById('btn-race');
const btnRecenter = document.getElementById('btn-recenter');
const btnMute = document.getElementById('btn-mute');
const btnToggleControls = document.getElementById('btn-toggle-controls');
const controlsCaret = document.getElementById('controls-caret');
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
const hoverStatusEl = document.getElementById('hover-status');
const toastEl = document.getElementById('toast');

// Profile Modal elements
const overlayProfile = document.getElementById('overlay-profile');
const btnCloseProfile = document.getElementById('btn-close-profile');
const profileNameInput = document.getElementById('profile-name-input');
const iconPickBtns = [...document.querySelectorAll('#swatch-icon .icon-pick-btn')];
const jacketSwatches = [...document.querySelectorAll('#swatch-jacket .swatch-btn')];
const skinSwatches = [...document.querySelectorAll('#swatch-skin .swatch-btn')];
const hairSwatches = [...document.querySelectorAll('#swatch-hair .swatch-btn')];
const themeBtns = [...document.querySelectorAll('#theme-grid .theme-btn')];

// Race Lobby Modal elements
const overlayStart = document.getElementById('overlay-start');
const overlayRace = document.getElementById('overlay-race');
const btnCloseRace = document.getElementById('btn-close-race');
const raceTabsEl = document.getElementById('race-tabs');
const tabLocal = document.getElementById('tab-local');
const tabHost = document.getElementById('tab-host');
const tabJoin = document.getElementById('tab-join');
const tabAi = document.getElementById('tab-ai');
const panelLocal = document.getElementById('panel-local');
const panelHost = document.getElementById('panel-host');
const panelJoin = document.getElementById('panel-join');
const panelAi = document.getElementById('panel-ai');

const raceLocalDiffSelect = document.getElementById('race-local-diff-select');
const btnEnterLocal = document.getElementById('btn-enter-local');
const localOpenRoomsListEl = document.getElementById('local-open-rooms-list');
const btnRefreshLocalRooms = document.getElementById('btn-refresh-local-rooms');
const localRefreshStatusEl = document.getElementById('local-refresh-status');
const raceHostDiffSelect = document.getElementById('race-host-diff-select');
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
const waitingDiffSelect = document.getElementById('waiting-diff-select');
const btnHostStartRace = document.getElementById('btn-host-start-race');
const waitingGuestControls = document.getElementById('waiting-guest-controls');
const guestDiffLabel = document.getElementById('guest-diff-label');
const guestWaitingBanner = document.getElementById('guest-waiting-banner');
const raceLobbyStatus = document.getElementById('race-lobby-status');

// Top-center live race bar, Troll UI & countdown
const raceBar = document.getElementById('race-bar');
const racePlayersListEl = document.getElementById('race-players-list');
const btnTrollToggle = document.getElementById('btn-troll-toggle');
const btnLeaveRace = document.getElementById('btn-leave-race');
const raceCountdownEl = document.getElementById('race-countdown');

const trollMenuEl = document.getElementById('troll-menu');
const trollMenuTitleEl = document.getElementById('troll-menu-title');
const btnTrollClose = document.getElementById('btn-troll-close');
const trollOptionsGridEl = document.getElementById('troll-options-grid');
const trollTargetViewEl = document.getElementById('troll-target-view');
const btnTrollBack = document.getElementById('btn-troll-back');
const trollTargetSubtitleEl = document.getElementById('troll-target-subtitle');
const trollTargetListEl = document.getElementById('troll-target-list');

const trollAlertBannerEl = document.getElementById('troll-alert-banner');
const trollFogOverlayEl = document.getElementById('troll-fog-overlay');
const trollPopupsLayerEl = document.getElementById('troll-popups-layer');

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

function applyProfileToUIAndScene() {
  playerProfile.name = normalizeDisplayName(playerProfile.name, DEFAULT_DISPLAY_NAME);
  playerProfile.icon = normalizeProfileIcon(playerProfile.icon, DEFAULT_PROFILE_ICON);
  const displayName = playerProfile.name;
  const icon = playerProfile.icon;

  if (document.activeElement !== profileNameInput) {
    profileNameInput.value = displayName;
  }

  iconPickBtns.forEach((b) => b.classList.toggle('active', b.dataset.icon === icon));
  jacketSwatches.forEach((b) => b.classList.toggle('active', b.dataset.color === playerProfile.jacketColor));
  skinSwatches.forEach((b) => b.classList.toggle('active', b.dataset.color === playerProfile.skinColor));
  hairSwatches.forEach((b) => b.classList.toggle('active', b.dataset.color === playerProfile.hairColor));
  themeBtns.forEach((b) => b.classList.toggle('active', b.dataset.theme === playerProfile.theme));

  scene3d.setCharacterAppearance('player', playerProfile);
  scene3d.setBackgroundTheme(playerProfile.theme);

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

    const details = document.createElement('span');
    const diffShort = (DIFFICULTIES[room.difficultyId]?.label || room.difficultyLabel || 'Medium').split(' ')[0];
    details.textContent = `${diffShort} • ${room.playerCount || 1}/${room.maxPlayers || MAX_ROOM_PLAYERS} players`;

    meta.append(tag, details);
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

// Live Multiplayer Troll state
let trollMenuOpen = false;
let pendingTrollId = null;
let trollCooldownUntil = 0;
let trollCooldownTickTimer = null;
let slowMoUntil = 0;
let trollAlertTimer = null;
let trollFogTimer = null;
let trollPopupsTimer = null;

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
    // Share our profile with the newcomer & send current lobby difficulty if we are Host
    raceSession.send({ type: 'profile', profile: { ...playerProfile } });
    if (raceSession.role === 'host') {
      raceSession.send({
        type: 'lobby-config',
        difficultyId: waitingDiffId,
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

    // If the logical Host disconnected and we are the Room Hub, reclaim Host automatically so nobody gets stuck!
    if (peerId === raceSession.hostId && raceSession.isRoomHub) {
      raceSession.setRole('host', raceSession.localClientId);
      raceSession.send({
        type: 'transfer-host',
        newHostId: raceSession.localClientId,
        difficultyId: waitingDiffId,
      });
      showToast(`${leavingName} left — Host returned to you.`, 'warn', 2800);
    } else if (raceMode && raceType === 'online') {
      showToast(`${leavingName} left the room.`, 'warn', 2600);
    } else if (inWaitingRoom) {
      showToast(`${leavingName} left the waiting room.`, 'warn', 2400);
    }

    if (trollMenuOpen) renderTrollMenu();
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
    clearAllTrolls();
    rematchVotes.clear();
    rematchLaunching = false;
    onlinePeers.clear();
    lobbyDirectory.unpublishRoom();
    raceMode = false;
    raceType = null;
    aiRival = null;
    inWaitingRoom = false;
    raceBar.classList.add('hidden');
    overlayEnd.classList.add('hidden');
    scene3d.setRivalVisible(false);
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
      updateRaceHUD();
      if (inWaitingRoom) {
        renderWaitingRoomState();
        publishCurrentRoomToDirectory(false);
      }
      if (trollMenuOpen) renderTrollMenu();
    } else if (msg.type === 'lobby-config') {
      if (msg.hostId) {
        raceSession.setRole(
          msg.hostId === raceSession.localClientId ? 'host' : 'guest',
          msg.hostId
        );
      }
      if (DIFFICULTIES[msg.difficultyId]) {
        waitingDiffId = msg.difficultyId;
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
      renderWaitingRoomState();
      publishCurrentRoomToDirectory(false);
      if (iAmNewHost) {
        showToast('You are now the Host! Choose a difficulty and click Start Race.', 'safe', 3200);
        sfx.playSafeReveal(3);
      } else {
        showToast(`${getHostDisplayName()} is now the Host.`, '', 2400);
      }
    } else if (msg.type === 'back-to-waiting') {
      if (raceSession.connected) {
        clearTimers();
        clearAllTrolls();
        rematchVotes.clear();
        rematchLaunching = false;
        raceMode = false;
        raceBar.classList.add('hidden');
        overlayEnd.classList.add('hidden');
        scene3d.setRivalVisible(false);
        inWaitingRoom = true;
        if (msg.difficultyId && DIFFICULTIES[msg.difficultyId]) {
          waitingDiffId = msg.difficultyId;
          waitingDiffSelect.value = waitingDiffId;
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
      beginSyncedRace(msg.difficultyId, msg.seed, 'online');
    } else if (msg.type === 'pos' && raceMode && raceType === 'online' && board && sender) {
      sender.exploredCount = msg.exploredCount ?? sender.exploredCount;
      if (typeof msg.distanceToExit === 'number') {
        sender.distanceToExit = msg.distanceToExit;
      } else if (msg.cellKey) {
        sender.distanceToExit = distanceToExit(board.cells, msg.cellKey, board.goalKey);
      }
      updateRaceHUD();
      if (trollMenuOpen && pendingTrollId) renderTrollMenu();
    } else if (msg.type === 'bomb' && raceMode && raceType === 'online' && board && sender) {
      sender.bombsHit++;
      showToast(`${sender.name} hit a bomb! 6s penalty before restarting at START.`, 'safe', 2800);
    } else if (msg.type === 'respawn' && raceMode && raceType === 'online' && board && sender) {
      sender.distanceToExit = distanceToExit(board.cells, board.startKey, board.goalKey);
      updateRaceHUD();
      if (trollMenuOpen && pendingTrollId) renderTrollMenu();
    } else if (msg.type === 'troll' && raceMode && raceType === 'online' && !won && !gameOver) {
      const troll = getTrollById(msg.trollId);
      if (troll) {
        const attackerName = sender
          ? sender.name
          : normalizeDisplayName(msg.senderName, 'An opponent');
        applyIncomingTroll(troll, attackerName);
      }
    } else if (msg.type === 'win' && raceMode && raceType === 'online' && !won && !gameOver) {
      if (sender) {
        sender.exploredCount = msg.roomsCleared ?? sender.exploredCount;
        sender.distanceToExit = 0;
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

function isAnyModalOpen() {
  return (
    startedModalOpen ||
    !overlayRace.classList.contains('hidden') ||
    !overlayProfile.classList.contains('hidden')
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

function updateTrollButtonState() {
  const showTroll = raceMode && raceType === 'online' && !won && !gameOver && onlinePeers.size > 0;
  btnTrollToggle.classList.toggle('hidden', !showTroll);
  if (!showTroll) {
    closeTrollMenu();
    return;
  }

  const remainingMs = trollCooldownUntil - performance.now();
  if (raceLockedCountdown) {
    btnTrollToggle.disabled = true;
    btnTrollToggle.textContent = '😈 Troll';
  } else if (remainingMs > 0) {
    btnTrollToggle.disabled = true;
    btnTrollToggle.textContent = `😈 ${Math.ceil(remainingMs / 1000)}s`;
  } else {
    btnTrollToggle.disabled = false;
    btnTrollToggle.textContent = '😈 Troll';
  }
}

function updateRaceHUD() {
  if (!raceMode) return;
  racePlayersListEl.innerHTML = '';

  const youPill = makeRacerPillEl({
    icon: normalizeProfileIcon(playerProfile.icon, DEFAULT_PROFILE_ICON),
    borderColor: playerProfile.jacketColor,
    name: normalizeDisplayName(playerProfile.name, DEFAULT_DISPLAY_NAME),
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
          borderColor: peer.jacketColor,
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

  updateTrollButtonState();
}

// --- Live Multiplayer Troll System (auto-targets in 2P, lets you pick target in 3+P!) ---

function closeTrollMenu() {
  trollMenuOpen = false;
  pendingTrollId = null;
  trollMenuEl.classList.add('hidden');
}

function positionTrollMenuBelowRaceBar() {
  const rect = raceBar.getBoundingClientRect();
  const topPx = Math.max(72, Math.round(rect.bottom + 10));
  trollMenuEl.style.top = `${topPx}px`;
}

function openTrollMenu() {
  if (!raceMode || raceType !== 'online' || won || gameOver || raceLockedCountdown) return;
  if (performance.now() < trollCooldownUntil) return;
  trollMenuOpen = true;
  pendingTrollId = null;
  renderTrollMenu();
  positionTrollMenuBelowRaceBar();
  trollMenuEl.classList.remove('hidden');
}

function sendTrollToPeer(troll, targetPeer) {
  if (!troll || !targetPeer || !raceMode || raceType !== 'online') return;
  raceSession.send(
    {
      type: 'troll',
      trollId: troll.id,
      senderName: normalizeDisplayName(playerProfile.name, DEFAULT_DISPLAY_NAME),
      senderIcon: normalizeProfileIcon(playerProfile.icon, DEFAULT_PROFILE_ICON),
    },
    targetPeer.id
  );

  trollCooldownUntil = performance.now() + TROLL_COOLDOWN_MS;
  if (trollCooldownTickTimer) clearInterval(trollCooldownTickTimer);
  trollCooldownTickTimer = setInterval(() => {
    updateTrollButtonState();
    if (performance.now() >= trollCooldownUntil) {
      clearInterval(trollCooldownTickTimer);
      trollCooldownTickTimer = null;
      updateTrollButtonState();
    }
  }, 250);

  closeTrollMenu();
  updateTrollButtonState();
  sfx.playTrollSent();
  showToast(`😈 Sent ${troll.icon} ${troll.name} to ${targetPeer.name}!`, 'safe', 2800);
}

function handleTrollOptionClick(trollId) {
  const troll = getTrollById(trollId);
  if (!troll) return;
  const resolution = resolveTrollTarget(getPeerList());
  if (resolution.mode === 'none') {
    closeTrollMenu();
    return;
  }
  if (resolution.mode === 'direct') {
    // Only 2 players total -> immediately troll the other player!
    sendTrollToPeer(troll, resolution.target);
    return;
  }
  // 3+ players total -> let the player choose which opponent gets trolled!
  pendingTrollId = troll.id;
  renderTrollMenu();
}

function renderTrollMenu() {
  if (!trollMenuOpen) return;
  const peers = getPeerList();
  if (peers.length === 0) {
    closeTrollMenu();
    return;
  }

  if (!pendingTrollId) {
    trollMenuTitleEl.textContent =
      peers.length === 1 ? `😈 TROLL ${peers[0].name.toUpperCase()}` : '😈 PICK A TROLL';
    trollOptionsGridEl.classList.remove('hidden');
    trollTargetViewEl.classList.add('hidden');

    trollOptionsGridEl.innerHTML = '';
    for (const troll of TROLL_OPTIONS) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'troll-option-btn';
      btn.dataset.trollId = troll.id;

      const top = document.createElement('div');
      top.className = 'troll-option-top';
      top.textContent = `${troll.icon} ${troll.name}`;

      const desc = document.createElement('div');
      desc.className = 'troll-option-desc';
      desc.textContent = troll.desc;

      btn.append(top, desc);
      btn.addEventListener('click', () => handleTrollOptionClick(troll.id));
      trollOptionsGridEl.appendChild(btn);
    }
    return;
  }

  // Multi-opponent target picker (3+ players!)
  const selectedTroll = getTrollById(pendingTrollId);
  if (!selectedTroll) {
    pendingTrollId = null;
    renderTrollMenu();
    return;
  }
  trollMenuTitleEl.textContent = `${selectedTroll.icon} ${selectedTroll.name.toUpperCase()}`;
  trollOptionsGridEl.classList.add('hidden');
  trollTargetViewEl.classList.remove('hidden');
  trollTargetSubtitleEl.textContent = `Select which player gets hit by ${selectedTroll.name}:`;

  // Sort opponents closest to EXIT first so you can quickly spot who is about to win!
  const sortedPeers = [...peers].sort((a, b) => (a.distanceToExit ?? 99) - (b.distanceToExit ?? 99));
  trollTargetListEl.innerHTML = '';
  for (const peer of sortedPeers) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'troll-target-btn';
    btn.dataset.targetPeerId = peer.id;

    const left = document.createElement('span');
    left.className = 'troll-target-left';

    const badge = document.createElement('span');
    badge.className = 'profile-avatar-badge';
    setAvatarBadge(badge, peer.icon, peer.jacketColor, true);

    const nameSpan = document.createElement('span');
    nameSpan.textContent = peer.name;
    left.append(badge, nameSpan);

    const distSpan = document.createElement('span');
    distSpan.className = 'troll-target-rooms';
    distSpan.textContent = formatDistanceToExit(peer.distanceToExit);

    btn.append(left, distSpan);
    btn.addEventListener('click', () => sendTrollToPeer(selectedTroll, peer));
    trollTargetListEl.appendChild(btn);
  }
}

function showTrollAlertBanner(text, durationMs) {
  const rect = raceBar.getBoundingClientRect();
  trollAlertBannerEl.style.top = `${Math.max(74, Math.round(rect.bottom + 10))}px`;
  trollAlertBannerEl.textContent = text;
  trollAlertBannerEl.classList.remove('hidden');
  if (trollAlertTimer) clearTimeout(trollAlertTimer);
  trollAlertTimer = setTimeout(() => {
    trollAlertBannerEl.classList.add('hidden');
    trollAlertTimer = null;
  }, durationMs);
}

function spawnTrollPopups(durationMs) {
  trollPopupsLayerEl.innerHTML = '';
  trollPopupsLayerEl.classList.remove('hidden');

  const slots = [
    { left: '16%', top: '24%' },
    { left: '58%', top: '20%' },
    { left: '24%', top: '58%' },
    { left: '62%', top: '54%' },
    { left: '40%', top: '38%' },
  ];

  TROLL_POPUP_MESSAGES.forEach((item, idx) => {
    const card = document.createElement('div');
    card.className = 'troll-fake-popup';
    const slot = slots[idx % slots.length];
    card.style.left = slot.left;
    card.style.top = slot.top;

    const head = document.createElement('div');
    head.className = 'troll-popup-head';
    const title = document.createElement('span');
    title.textContent = item.title;
    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'troll-popup-close';
    closeBtn.textContent = '✕';
    closeBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      card.remove();
      if (trollPopupsLayerEl.children.length === 0) {
        trollPopupsLayerEl.classList.add('hidden');
      }
    });
    head.append(title, closeBtn);

    const body = document.createElement('div');
    body.className = 'troll-popup-body';
    body.textContent = item.body;

    card.append(head, body);
    trollPopupsLayerEl.appendChild(card);
  });

  if (trollPopupsTimer) clearTimeout(trollPopupsTimer);
  trollPopupsTimer = setTimeout(() => {
    trollPopupsLayerEl.innerHTML = '';
    trollPopupsLayerEl.classList.add('hidden');
    trollPopupsTimer = null;
  }, durationMs);
}

function applyIncomingTroll(troll, attackerName) {
  const durMs = Math.round(troll.durationSec * 1000);
  sfx.playTrollIncoming();
  showTrollAlertBanner(
    `😈 ${attackerName} hit you with ${troll.icon} ${troll.name} (${troll.durationSec}s)!`,
    durMs
  );

  if (troll.id === 'spin' || troll.id === 'flip' || troll.id === 'disco') {
    scene3d.triggerTrollEffect(troll.id, troll.durationSec);
  } else if (troll.id === 'fog') {
    scene3d.triggerTrollEffect('fog', troll.durationSec);
    trollFogOverlayEl.classList.remove('hidden');
    if (trollFogTimer) clearTimeout(trollFogTimer);
    trollFogTimer = setTimeout(() => {
      trollFogOverlayEl.classList.add('hidden');
      trollFogTimer = null;
    }, durMs);
  } else if (troll.id === 'popups') {
    spawnTrollPopups(durMs);
  } else if (troll.id === 'slowmo') {
    slowMoUntil = Math.max(slowMoUntil, performance.now() + durMs);
  }
}

function clearAllTrolls() {
  closeTrollMenu();
  slowMoUntil = 0;
  trollCooldownUntil = 0;
  if (trollCooldownTickTimer) {
    clearInterval(trollCooldownTickTimer);
    trollCooldownTickTimer = null;
  }
  if (trollAlertTimer) {
    clearTimeout(trollAlertTimer);
    trollAlertTimer = null;
  }
  if (trollFogTimer) {
    clearTimeout(trollFogTimer);
    trollFogTimer = null;
  }
  if (trollPopupsTimer) {
    clearTimeout(trollPopupsTimer);
    trollPopupsTimer = null;
  }
  trollAlertBannerEl.classList.add('hidden');
  trollFogOverlayEl.classList.add('hidden');
  trollPopupsLayerEl.innerHTML = '';
  trollPopupsLayerEl.classList.add('hidden');
  scene3d.clearTrollEffects();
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

function startNewGame(difficultyId = diffSelect.value, forcedSeed = null, { isRace = false } = {}) {
  clearTimers();
  const seed = forcedSeed !== null ? forcedSeed : randomMazeSeed();
  board = generateSolvableBoard(difficultyId, seed);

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
  cheatProgress = 0;
  startedAt = performance.now();
  finishedElapsedSec = 0;
  moveQueue = [];
  moveSegment = null;
  clearAllTrolls();

  const startCell = board.cells.get(board.startKey);
  const worldStart = hexToWorld(startCell.q, startCell.r);
  piecePos.x = worldStart.x;
  piecePos.z = worldStart.z;
  pieceYaw = Math.PI / 2;
  currentRoomKey = board.startKey;

  scene3d.buildBoard(board);
  scene3d.setCharacterAppearance('player', playerProfile);
  applyRivalAppearance();
  scene3d.setCharacterTransform(piecePos.x, piecePos.z, pieceYaw, 0);
  // Opponents (online players & AI) stay hidden from your 3D board during races
  scene3d.setRivalVisible(false);

  revealSafeRoom(board.startKey, { silent: true });
  const startDist = distanceToExit(board.cells, board.startKey, board.goalKey);
  aiDistanceToExit = startDist;
  for (const peer of onlinePeers.values()) {
    peer.exploredCount = visited.size;
    peer.distanceToExit = startDist;
    peer.bombsHit = 0;
  }

  overlayEnd.classList.add('hidden');
  inspectBar.classList.add('hidden');
  statTime.textContent = '00:00';
  syncAllVisuals();
  updateRaceHUD();
}

function beginSyncedRace(difficultyId, seed, type = 'online') {
  inWaitingRoom = false;
  rematchVotes.clear();
  rematchLaunching = false;
  raceMode = true;
  raceType = type;
  startedModalOpen = false;
  overlayStart.classList.add('hidden');
  overlayRace.classList.add('hidden');
  overlayProfile.classList.add('hidden');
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

  startNewGame(difficultyId, seed, { isRace: true });
  if (type === 'online') {
    publishCurrentRoomToDirectory(true);
  }

  if (type === 'ai') {
    aiRival = new AiRival(board, selectedAiLevel);
    aiDistanceToExit = distanceToExit(board.cells, aiRival.currentKey, board.goalKey);
  } else {
    aiRival = null;
  }
  updateRaceHUD();

  raceLockedCountdown = true;
  updateTrollButtonState();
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
      updateTrollButtonState();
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
  clearAllTrolls();
  rematchVotes.clear();
  rematchLaunching = false;
  onlinePeers.clear();
  raceMode = false;
  raceType = null;
  aiRival = null;
  inWaitingRoom = false;
  raceBar.classList.add('hidden');
  scene3d.setRivalVisible(false);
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
    if (newlyRevealed.length > 1) {
      showToast(`Clear chamber! ${newlyRevealed.length} connected safe rooms unlocked.`, 'safe', 2200);
    }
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
          pieceYaw = Math.PI / 2;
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
      exploredCount: visited.size,
      distanceToExit: getMyDistanceToExit(),
    });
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
  btnToggleControls.setAttribute('aria-expanded', String(controlsExpanded));
  if (controlsCaret) {
    controlsCaret.textContent = controlsExpanded ? '▾' : '▴';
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
        const difficultyId = waitingDiffId || board.difficulty.id;
        const seed = randomMazeSeed();
        raceSession.send({ type: 'start', difficultyId, seed });
        beginSyncedRace(difficultyId, seed, 'online');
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
  clearAllTrolls();
  rematchVotes.clear();
  rematchLaunching = false;
  won = youWon;
  gameOver = !youWon;
  finishedElapsedSec = (performance.now() - startedAt) / 1000;
  if (youWon) sfx.playVictory();
  else sfx.playBlocked();
  syncAllVisuals();
  updateTrollButtonState();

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

function refreshHover() {
  if (!board || isAnyModalOpen() || gameOver || won || pointerDown || raceLockedCountdown || respawning) {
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

// --- Race Lobby & Unified Waiting Room Management ---

function switchRaceTab(tabId) {
  if (inWaitingRoom) return;
  activeRaceTab = tabId;

  const tabs = [
    [tabLocal, panelLocal, 'local'],
    [tabHost, panelHost, 'host'],
    [tabJoin, panelJoin, 'join'],
    [tabAi, panelAi, 'ai'],
  ];
  for (const [btn, panel, id] of tabs) {
    const active = id === tabId;
    btn.classList.toggle('active', active);
    btn.setAttribute('aria-selected', String(active));
    panel.classList.toggle('hidden', !active);
  }
  waitingRoomView.classList.add('hidden');
  raceLobbyStatus.classList.add('hidden');
  if (tabId === 'local' || tabId === 'join') {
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
  panelAi.classList.add('hidden');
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

  waitingDiffSelect.value = waitingDiffId;
  guestDiffLabel.textContent = diff.label;

  if (isHost) {
    btnHostStartRace.disabled = !connected;
    btnHostStartRace.textContent = connected
      ? `Start Race (${peers.length + 1} Players)`
      : 'Waiting for Player 2...';
  } else {
    guestWaitingBanner.textContent = `Waiting for ${getHostDisplayName()} to start the race...`;
  }
}

function openRaceLobby(initialTab = 'local') {
  startedModalOpen = false;
  overlayStart.classList.add('hidden');
  overlayProfile.classList.add('hidden');
  overlayEnd.classList.add('hidden');

  raceLocalDiffSelect.value = diffSelect.value;
  raceHostDiffSelect.value = diffSelect.value;
  raceAiDiffSelect.value = diffSelect.value;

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

function openProfileModal() {
  startedModalOpen = false;
  overlayStart.classList.add('hidden');
  overlayRace.classList.add('hidden');
  applyProfileToUIAndScene();
  overlayProfile.classList.remove('hidden');
}

// --- Event Listeners ---

btnPlay.addEventListener('click', () => {
  startedModalOpen = false;
  overlayStart.classList.add('hidden');
});

btnProfile.addEventListener('click', () => openProfileModal());
btnCloseProfile.addEventListener('click', () => {
  profileNameInput.value = normalizeDisplayName(playerProfile.name, DEFAULT_DISPLAY_NAME);
  overlayProfile.classList.add('hidden');
});

profileNameInput.addEventListener('input', () => {
  playerProfile.name = normalizeDisplayName(profileNameInput.value, DEFAULT_DISPLAY_NAME);
  saveProfile();
  applyProfileToUIAndScene();
});

profileNameInput.addEventListener('blur', () => {
  playerProfile.name = normalizeDisplayName(profileNameInput.value, DEFAULT_DISPLAY_NAME);
  profileNameInput.value = playerProfile.name;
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

btnRace.addEventListener('click', () => openRaceLobby('local'));

tabLocal.addEventListener('click', () => switchRaceTab('local'));
tabHost.addEventListener('click', () => switchRaceTab('host'));
tabJoin.addEventListener('click', () => switchRaceTab('join'));
tabAi.addEventListener('click', () => switchRaceTab('ai'));

btnCloseRace.addEventListener('click', () => {
  overlayRace.classList.add('hidden');
  if (!raceMode && (inWaitingRoom || raceSession.role)) {
    lobbyDirectory.unpublishRoom();
    raceSession.disconnect();
    onlinePeers.clear();
    resetLobbyViews();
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
  waitingDiffId = raceLocalDiffSelect.value;
  waitingDiffSelect.value = waitingDiffId;
  const code = lobbyDirectory.pickNextFreeLocalCode();
  raceSession.hostLocalRoom(code);
});

btnHostRace.addEventListener('click', () => {
  waitingDiffId = raceHostDiffSelect.value;
  waitingDiffSelect.value = waitingDiffId;
  raceSession.host();
});

waitingDiffSelect.addEventListener('change', () => {
  if (raceSession.role !== 'host') return;
  waitingDiffId = waitingDiffSelect.value;
  raceHostDiffSelect.value = waitingDiffId;
  raceLocalDiffSelect.value = waitingDiffId;
  publishCurrentRoomToDirectory(false);
  if (raceSession.connected) {
    raceSession.send({
      type: 'lobby-config',
      difficultyId: waitingDiffId,
      hostId: raceSession.hostId || raceSession.localClientId,
    });
  }
});

btnTrollToggle.addEventListener('click', () => {
  if (trollMenuOpen) closeTrollMenu();
  else openTrollMenu();
});

btnTrollClose.addEventListener('click', () => closeTrollMenu());
btnTrollBack.addEventListener('click', () => {
  pendingTrollId = null;
  renderTrollMenu();
});

btnHostStartRace.addEventListener('click', () => {
  if (!raceSession.connected || raceSession.role !== 'host') return;
  const difficultyId = waitingDiffSelect.value;
  const seed = randomMazeSeed();
  raceSession.send({ type: 'start', difficultyId, seed });
  beginSyncedRace(difficultyId, seed, 'online');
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
  clearAllTrolls();
  raceMode = false;
  raceBar.classList.add('hidden');
  overlayEnd.classList.add('hidden');
  scene3d.setRivalVisible(false);

  inWaitingRoom = true;
  overlayRace.classList.remove('hidden');
  renderWaitingRoomState();
  publishCurrentRoomToDirectory(false);
  raceSession.send({ type: 'back-to-waiting', difficultyId: waitingDiffId });
});

btnNew.addEventListener('click', () => {
  if (!raceMode) startNewGame(diffSelect.value);
});
diffSelect.addEventListener('change', () => {
  if (!raceMode) startNewGame(diffSelect.value);
});
btnRecenter.addEventListener('click', () => scene3d.resetCamera({ instant: false }));
btnToggleControls.addEventListener('click', () => setControlsExpanded(!controlsExpanded));
btnCloseControls.addEventListener('click', () => setControlsExpanded(false));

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
      startedModalOpen = false;
      overlayStart.classList.add('hidden');
    }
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
  } else if (code === 'Escape' && trollMenuOpen) {
    closeTrollMenu();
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
    const isSlowMo = now < slowMoUntil;
    const baseSpeed = moveSegment.entersUnvisited ? 2.8 : 3.9;
    const jumpSpeed = isSlowMo ? baseSpeed * 0.36 : baseSpeed;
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
      const jumpPeak = isSlowMo ? 4.4 : 2.35;
      const jumpY = Math.sin(Math.PI * t) * jumpPeak;
      piecePos.x = moveSegment.fromPos.x + dx * smooth;
      piecePos.z = moveSegment.fromPos.z + dz * smooth;
      scene3d.setCharacterTransform(piecePos.x, piecePos.z, pieceYaw, jumpY);
    }
  }

  if (board && !isAnyModalOpen() && !gameOver && !won && !raceLockedCountdown) {
    statTime.textContent = formatTime((now - startedAt) / 1000);
  }

  scene3d.update(dt, elapsed, isJumping, jumpProgress, hopParity, false, 0, 1);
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
  openRaceLobby('join');
  joinRoomInput.value = raceParam.toUpperCase();
  raceSession.join(raceParam);
}

requestAnimationFrame(animate);
