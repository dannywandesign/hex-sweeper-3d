import { Peer } from 'peerjs';

const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const LOCAL_ROOM_CODE = 'LOCAL';
export const LOCAL_ROOM_SLOTS = ['LOCAL', 'LOCAL-2', 'LOCAL-3', 'LOCAL-4'];
export const MAX_ROOM_PLAYERS = 6;
const DIRECTORY_BC_NAME = 'hexsweeper3d-lobby-directory-v1';
const DIRECTORY_PEER_ID = 'hexsweeper3d-lobby-directory-v1';
const ROOM_STALE_MS = 6000;

export function generateRoomCode() {
  let out = '';
  for (let i = 0; i < 4; i++) {
    out += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)];
  }
  return `HEX-${out}`;
}

export function isLocalRoomCode(raw) {
  const s = String(raw || '').trim().toUpperCase();
  return /^LOCAL(-[A-Z0-9]+)?$/.test(s);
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

export function normalizeRoomCode(raw) {
  const trimmed = String(raw || '').trim().toUpperCase();
  if (!trimmed) return '';
  if (trimmed === LOCAL_ROOM_CODE || trimmed === 'LOCAL-ROOM') return LOCAL_ROOM_CODE;
  if (/^LOCAL-[A-Z0-9]{1,6}$/.test(trimmed)) return trimmed;

  const cleaned = trimmed.replace(/[^A-Z0-9]/g, '');
  if (!cleaned) return '';
  if (cleaned.startsWith('LOCAL') && cleaned.length > 5) {
    return `LOCAL-${cleaned.slice(5, 11)}`;
  }
  if (cleaned.startsWith('HEX') && cleaned.length >= 7) {
    return `HEX-${cleaned.slice(3, 7)}`;
  }
  if (cleaned.length === 4) {
    return `HEX-${cleaned}`;
  }
  return cleaned.slice(0, 10);
}

/**
 * Live Open-Rooms Discovery Directory (100% free on static GitHub Pages!).
 * - Same-browser tabs: instant discovery via BroadcastChannel (Local & Host rooms).
 * - Cross-device / Wi-Fi: discovers rooms via a lightweight PeerJS directory hub
 *   plus direct peek probes of well-known LOCAL room slots.
 */
export class LobbyDirectory {
  constructor({ onRoomsChanged } = {}) {
    this.onRoomsChanged = onRoomsChanged || (() => {});
    this.rooms = new Map(); // roomCode -> { roomCode, isLocal, hostName, hostIcon, hostColor, difficultyId, difficultyLabel, playerCount, maxPlayers, inProgress, updatedAt }
    this.bc = null;
    this.localId = `dir_${Math.random().toString(36).slice(2, 10)}`;
    this.publishedRoom = null; // room summary currently hosted by THIS client

    this._heartbeatTimer = null;
    this._pruneTimer = null;
    this._dirPeer = null;
    this._dirHostConns = new Set();
    this._dirClientConn = null;
    this._isDirHub = false;
    this._peekPeer = null;

    this._initBroadcastChannel();
    this._pruneTimer = setInterval(() => this._pruneStale(), 2000);
  }

  _initBroadcastChannel() {
    if (typeof BroadcastChannel === 'undefined') return;
    try {
      this.bc = new BroadcastChannel(DIRECTORY_BC_NAME);
      this.bc.onmessage = (event) => {
        const data = event.data;
        if (!data || data.from === this.localId) return;

        if (data.type === 'room-query') {
          if (this.publishedRoom && !this.publishedRoom.inProgress) {
            this._broadcastPublish();
          }
          return;
        }

        if (data.type === 'room-announce' && data.room?.roomCode) {
          this._upsertRoom(data.room);
          return;
        }

        if (data.type === 'room-remove' && data.roomCode) {
          this._deleteRoom(data.roomCode);
        }
      };
    } catch {
      this.bc = null;
    }
  }

  _upsertRoom(info) {
    if (!info || !info.roomCode) return;
    if (info.inProgress) {
      this._deleteRoom(info.roomCode);
      return;
    }
    const existing = this.rooms.get(info.roomCode);
    const next = {
      ...info,
      firstSeenAt: existing?.firstSeenAt || Date.now(),
      updatedAt: Date.now(),
    };

    // Only re-render the Open Rooms UI if this is a new room or a visible field actually changed
    // (prevents constant DOM flickering/swapping on 1.8s heartbeats while clicking Join!)
    const visibleChanged =
      !existing ||
      existing.isLocal !== next.isLocal ||
      existing.hostName !== next.hostName ||
      existing.hostIcon !== next.hostIcon ||
      existing.hostColor !== next.hostColor ||
      existing.difficultyId !== next.difficultyId ||
      existing.difficultyLabel !== next.difficultyLabel ||
      existing.gameMode !== next.gameMode ||
      existing.playerCount !== next.playerCount ||
      existing.maxPlayers !== next.maxPlayers;

    this.rooms.set(info.roomCode, next);
    if (visibleChanged) {
      this._emit();
    }
  }

  _deleteRoom(roomCode) {
    if (!roomCode) return;
    if (this.rooms.delete(roomCode)) {
      this._emit();
    }
  }

  _pruneStale() {
    const now = Date.now();
    let changed = false;
    for (const [code, info] of this.rooms.entries()) {
      if (this.publishedRoom && this.publishedRoom.roomCode === code) continue;
      if (now - (info.updatedAt || 0) > ROOM_STALE_MS) {
        this.rooms.delete(code);
        changed = true;
      }
    }
    if (changed) this._emit();
  }

  _emit() {
    this.onRoomsChanged(this.getOpenRooms());
  }

  getOpenRooms({ localOnly = false, excludeRoomCode = null } = {}) {
    const list = [];
    for (const info of this.rooms.values()) {
      if (info.inProgress) continue;
      if (excludeRoomCode && info.roomCode === excludeRoomCode) continue;
      if (localOnly && !info.isLocal) continue;
      list.push(info);
    }
    // Stable deterministic order (Local first, then roomCode) — NEVER sort by heartbeat updatedAt!
    list.sort((a, b) => {
      if (a.isLocal !== b.isLocal) return a.isLocal ? -1 : 1;
      return String(a.roomCode || '').localeCompare(String(b.roomCode || ''));
    });
    return list;
  }

  pickNextFreeLocalCode() {
    for (const slot of LOCAL_ROOM_SLOTS) {
      if (!this.rooms.has(slot)) return slot;
    }
    let suffix = '';
    for (let i = 0; i < 4; i++) {
      suffix += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)];
    }
    return `LOCAL-${suffix}`;
  }

  /**
   * Publishes (or updates) a room hosted by this client so others can see & join it.
   */
  publishRoom(summary) {
    if (!summary || !summary.roomCode) {
      this.unpublishRoom();
      return;
    }
    const prevCode = this.publishedRoom?.roomCode;
    if (prevCode && prevCode !== summary.roomCode) {
      this._sendRemove(prevCode);
    }

    this.publishedRoom = { ...summary, updatedAt: Date.now() };
    if (summary.inProgress) {
      this._deleteRoom(summary.roomCode);
      this._sendRemove(summary.roomCode);
    } else {
      this._upsertRoom(this.publishedRoom);
      this._broadcastPublish();
      this._ensurePeerDirectoryConnected();
    }

    if (!this._heartbeatTimer) {
      this._heartbeatTimer = setInterval(() => {
        if (this.publishedRoom && !this.publishedRoom.inProgress) {
          this.publishedRoom.updatedAt = Date.now();
          this._broadcastPublish();
        }
      }, 1800);
    }
  }

  unpublishRoom() {
    if (this._heartbeatTimer) {
      clearInterval(this._heartbeatTimer);
      this._heartbeatTimer = null;
    }
    if (this.publishedRoom?.roomCode) {
      const code = this.publishedRoom.roomCode;
      this.publishedRoom = null;
      this._deleteRoom(code);
      this._sendRemove(code);
    }
  }

  _broadcastPublish() {
    if (!this.publishedRoom) return;
    const msg = { type: 'room-announce', from: this.localId, room: this.publishedRoom };
    if (this.bc) {
      try {
        this.bc.postMessage(msg);
      } catch {
        // ignore
      }
    }
    this._sendToPeerDir(msg);
  }

  _sendRemove(roomCode) {
    const msg = { type: 'room-remove', from: this.localId, roomCode };
    if (this.bc) {
      try {
        this.bc.postMessage(msg);
      } catch {
        // ignore
      }
    }
    this._sendToPeerDir(msg);
  }

  _sendToPeerDir(msg) {
    if (this._isDirHub) {
      for (const conn of this._dirHostConns) {
        if (conn && conn.open) {
          try {
            conn.send(msg);
          } catch {
            // ignore
          }
        }
      }
    } else if (this._dirClientConn && this._dirClientConn.open) {
      try {
        this._dirClientConn.send(msg);
      } catch {
        // ignore
      }
    }
  }

  /**
   * Scans for open rooms on BroadcastChannel, the PeerJS lobby hub, and direct LOCAL slots.
   */
  scan() {
    if (this.bc) {
      try {
        this.bc.postMessage({ type: 'room-query', from: this.localId });
      } catch {
        // ignore
      }
    }
    this._ensurePeerDirectoryConnected();
    this._peekLocalPeerSlots();
  }

  _ensurePeerDirectoryConnected() {
    if (this._dirPeer && !this._dirPeer.destroyed) {
      if (this._dirClientConn && this._dirClientConn.open) {
        try {
          this._dirClientConn.send({ type: 'room-query', from: this.localId });
        } catch {
          // ignore
        }
      }
      return;
    }

    // Try connecting to the shared free PeerJS lobby directory hub; if unavailable, volunteer as hub!
    try {
      const peer = new Peer(undefined, { debug: 0 });
      this._dirPeer = peer;

      peer.on('open', () => {
        if (this._dirPeer !== peer) return;
        const conn = peer.connect(DIRECTORY_PEER_ID, { reliable: true });
        this._dirClientConn = conn;

        conn.on('open', () => {
          conn.send({ type: 'room-query', from: this.localId });
          if (this.publishedRoom && !this.publishedRoom.inProgress) {
            conn.send({ type: 'room-announce', from: this.localId, room: this.publishedRoom });
          }
        });

        conn.on('data', (data) => {
          if (!data || typeof data !== 'object') return;
          if (data.type === 'room-list' && Array.isArray(data.rooms)) {
            for (const r of data.rooms) this._upsertRoom(r);
          } else if (data.type === 'room-announce' && data.room?.roomCode) {
            this._upsertRoom(data.room);
          } else if (data.type === 'room-remove' && data.roomCode) {
            this._deleteRoom(data.roomCode);
          }
        });

        conn.on('close', () => {
          if (this._dirClientConn === conn) this._dirClientConn = null;
        });
      });

      peer.on('error', (err) => {
        if (this._dirPeer !== peer) return;
        if (err && err.type === 'peer-unavailable') {
          try {
            peer.destroy();
          } catch {
            // ignore
          }
          this._dirPeer = null;
          this._dirClientConn = null;
          this._becomePeerDirectoryHub();
        }
      });
    } catch {
      // BroadcastChannel remains fully active
    }
  }

  _becomePeerDirectoryHub() {
    if (this._isDirHub) return;
    try {
      const hub = new Peer(DIRECTORY_PEER_ID, { debug: 0 });
      this._dirPeer = hub;

      hub.on('open', () => {
        if (this._dirPeer !== hub) return;
        this._isDirHub = true;
      });

      hub.on('connection', (conn) => {
        this._dirHostConns.add(conn);
        conn.on('open', () => {
          conn.send({ type: 'room-list', rooms: this.getOpenRooms() });
        });
        conn.on('data', (data) => {
          if (!data || typeof data !== 'object') return;
          if (data.type === 'room-query') {
            conn.send({ type: 'room-list', rooms: this.getOpenRooms() });
          } else if (data.type === 'room-announce' && data.room?.roomCode) {
            this._upsertRoom(data.room);
            for (const other of this._dirHostConns) {
              if (other !== conn && other.open) {
                try {
                  other.send(data);
                } catch {
                  // ignore
                }
              }
            }
          } else if (data.type === 'room-remove' && data.roomCode) {
            this._deleteRoom(data.roomCode);
            for (const other of this._dirHostConns) {
              if (other !== conn && other.open) {
                try {
                  other.send(data);
                } catch {
                  // ignore
                }
              }
            }
          }
        });
        const cleanup = () => this._dirHostConns.delete(conn);
        conn.on('close', cleanup);
        conn.on('error', cleanup);
      });

      hub.on('error', () => {
        // Another tab/device claimed the hub simultaneously; silently stay client on next scan
        this._isDirHub = false;
        try {
          hub.destroy();
        } catch {
          // ignore
        }
        if (this._dirPeer === hub) this._dirPeer = null;
      });
    } catch {
      // ignore
    }
  }

  _peekLocalPeerSlots() {
    if (this._peekPeer && !this._peekPeer.destroyed) return;
    try {
      const peeker = new Peer(undefined, { debug: 0 });
      this._peekPeer = peeker;
      peeker.on('open', () => {
        for (const slot of LOCAL_ROOM_SLOTS) {
          if (this.publishedRoom?.roomCode === slot) continue;
          const targetId = `hexsweeper3d-race-${slot.toLowerCase().replace(/[^a-z0-9]/g, '')}`;
          try {
            const conn = peeker.connect(targetId, { reliable: true });
            conn.on('open', () => {
              conn.send({ __sys: 'peek' });
            });
            conn.on('data', (data) => {
              if (data && data.__sys === 'peek-info' && data.info?.roomCode) {
                this._upsertRoom(data.info);
              }
              try {
                conn.close();
              } catch {
                // ignore
              }
            });
          } catch {
            // ignore
          }
        }
        setTimeout(() => {
          try {
            peeker.destroy();
          } catch {
            // ignore
          }
          if (this._peekPeer === peeker) this._peekPeer = null;
        }, 3200);
      });
      peeker.on('error', () => {
        // peer-unavailable is normal for unoccupied local slots
      });
    } catch {
      // ignore
    }
  }
}

/**
 * Free multi-player (2–6 players) peer-to-peer race transport for static hosting (GitHub Pages).
 * - Supports Local Rooms (`hostLocalRoom`) & Private/Open Rooms (`host`) visible in `LobbyDirectory`.
 * - Supports joining any discovered room by code (`join`).
 * - Supports targeted messaging `send(payload, targetPeerId)` (for battle messages) as well
 *   as room-wide broadcasts `send(payload)` and Host Transfer to any connected player.
 */
export class RaceSession {
  constructor({
    onStatus,
    onWaitingHost,
    onConnected,
    onPeerJoined,
    onPeerLeft,
    onMessage,
    onDisconnected,
    onKicked,
  }) {
    this.onStatus = onStatus || (() => {});
    this.onWaitingHost = onWaitingHost || (() => {});
    this.onConnected = onConnected || (() => {});
    this.onPeerJoined = onPeerJoined || (() => {});
    this.onPeerLeft = onPeerLeft || (() => {});
    this.onMessage = onMessage || (() => {});
    this.onDisconnected = onDisconnected || (() => {});
    this.onKicked = onKicked || (() => {});

    this.role = null; // logical game role: 'host' | 'guest'
    this.isRoomHub = false; // true for the transport hub (first creator of the room)
    this.hostId = null; // clientId of current logical Host
    this.roomCode = null;
    this.isLocalRoom = false;
    this.roomSummary = null; // metadata answered to cross-device PeerJS `peek` probes

    this.peer = null;
    this.hubConn = null; // guest's WebRTC connection to the hub
    this.webrtcConns = new Map(); // hub: peerClientId -> DataConnection
    this.bc = null;
    this.transport = null; // 'webrtc' | 'local' | 'hub'
    this.connected = false;
    this.closed = false;

    this.localClientId = `p_${Math.random().toString(36).slice(2, 10)}`;
    this.peers = new Set(); // connected OTHER player clientIds

    this._joinRetryTimer = null;
  }

  _peerIdForCode(code) {
    return `hexsweeper3d-race-${code.toLowerCase().replace(/[^a-z0-9]/g, '')}`;
  }

  setRole(newRole, hostId = null) {
    this.role = newRole;
    if (hostId) {
      this.hostId = hostId;
    } else if (newRole === 'host') {
      this.hostId = this.localClientId;
    }
  }

  setRoomSummary(summary) {
    this.roomSummary = summary ? { ...summary } : null;
  }

  getPeerIds() {
    return [...this.peers];
  }

  hasPeers() {
    return this.peers.size > 0;
  }

  /**
   * Opens a visible Local Room as Hub + Host (e.g. `LOCAL`, `LOCAL-2`, ...).
   */
  hostLocalRoom(preferredCode = LOCAL_ROOM_CODE) {
    const code = normalizeRoomCode(preferredCode) || LOCAL_ROOM_CODE;
    return this.host(code, { isLocalRoom: true });
  }

  host(roomCode = generateRoomCode(), { isLocalRoom = false } = {}) {
    this.disconnect();
    this.closed = false;
    this.isLocalRoom = Boolean(isLocalRoom) || isLocalRoomCode(roomCode);
    this.role = 'host';
    this.isRoomHub = true;
    this.hostId = this.localClientId;
    this.transport = 'hub';
    this.roomCode = normalizeRoomCode(roomCode) || generateRoomCode();
    this.onStatus(
      this.isLocalRoom
        ? `Opening Local Room (${this.roomCode})...`
        : `Opening waiting room ${this.roomCode}...`,
      'connecting'
    );
    this.onWaitingHost(this.roomCode);

    // 1. BroadcastChannel fast-path
    this._setupBroadcastChannel();

    // 2. PeerJS WebRTC Star Hub (accepts up to MAX_ROOM_PLAYERS - 1 guests!)
    const peerId = this._peerIdForCode(this.roomCode);
    try {
      this.peer = new Peer(peerId, { debug: 0 });

      this.peer.on('open', () => {
        if (this.closed || this.peers.size > 0) return;
        this.onStatus(
          this.isLocalRoom
            ? 'Local Room open (Host) — others can see and join your room!'
            : `Waiting Room ${this.roomCode} is open — others can see it in Open Rooms or join by code!`,
          'waiting'
        );
      });

      this.peer.on('connection', (conn) => {
        if (this.closed) {
          conn.close();
          return;
        }
        this._attachHubGuestConn(conn);
      });

      this.peer.on('error', (err) => {
        if (this.closed || this.peers.size > 0) return;
        if (err && err.type === 'unavailable-id') {
          if (this.isLocalRoom) {
            // Try next local slot cleanly!
            const idx = LOCAL_ROOM_SLOTS.indexOf(this.roomCode);
            const nextCode =
              idx >= 0 && idx + 1 < LOCAL_ROOM_SLOTS.length
                ? LOCAL_ROOM_SLOTS[idx + 1]
                : `LOCAL-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
            this.host(nextCode, { isLocalRoom: true });
          } else {
            this.host(generateRoomCode(), { isLocalRoom: false });
          }
          return;
        }
        this.onStatus(`Waiting Room ${this.roomCode} open (local mode ready)...`, 'waiting');
      });
    } catch {
      this.onStatus(`Waiting Room ${this.roomCode} ready (local browser mode).`, 'waiting');
    }

    return this.roomCode;
  }

  join(rawCode, { isLocalRoom = false } = {}) {
    const code = normalizeRoomCode(rawCode);
    if (!code) {
      this.onStatus('Please enter a valid Room Code (e.g. HEX-7K4M).', 'error');
      return null;
    }

    this.disconnect();
    this.closed = false;
    this.isLocalRoom = Boolean(isLocalRoom) || isLocalRoomCode(code);
    this.role = 'guest';
    this.isRoomHub = false;
    this.roomCode = code;
    this.onStatus(`Joining room ${code}...`, 'connecting');

    // 1. BroadcastChannel handshake
    this._setupBroadcastChannel();
    if (this.bc) {
      this.bc.postMessage({
        __sys: 'hello',
        from: this.localClientId,
      });
    }

    // 2. PeerJS WebRTC connect to Hub
    const hostPeerId = this._peerIdForCode(code);
    try {
      this.peer = new Peer(undefined, { debug: 0 });

      this.peer.on('open', () => {
        if (this.closed || this.connected) return;
        const conn = this.peer.connect(hostPeerId, { reliable: true });
        this._attachGuestToHubConn(conn);
      });

      this.peer.on('error', (err) => {
        if (this.closed || this.connected) return;
        if (err && err.type === 'peer-unavailable') {
          this.onStatus(
            `Room ${code} not found. Ask the Host to open the waiting room first.`,
            'error'
          );
        } else {
          this.onStatus(`Connection error (${err?.type || 'network'}). Try again.`, 'error');
        }
      });
    } catch {
      this.onStatus('Unable to initialize connection.', 'error');
    }

    this._joinRetryTimer = setTimeout(() => {
      if (!this.closed && !this.connected) {
        this.onStatus(
          `Could not reach room ${code}. Make sure Host has the waiting room open.`,
          'error'
        );
      }
    }, 12000);

    return code;
  }

  _registerPeer(peerId) {
    if (!peerId || peerId === this.localClientId) return false;
    const isNew = !this.peers.has(peerId);
    this.peers.add(peerId);
    const wasConnected = this.connected;
    this.connected = this.peers.size > 0;
    if (isNew) {
      this.onPeerJoined(peerId);
    }
    if (!wasConnected && this.connected) {
      this.onConnected(this.role, peerId);
    }
    return isNew;
  }

  _removePeer(peerId) {
    if (!peerId || !this.peers.has(peerId)) return;
    this.peers.delete(peerId);
    this.webrtcConns.delete(peerId);
    this.connected = this.peers.size > 0;
    this.onPeerLeft(peerId);
    if (!this.connected) {
      this.onDisconnected();
    }
  }

  _relayPacketFromHub(packet, excludePeerId = null) {
    if (!this.isRoomHub || this.closed) return;
    const to = packet.to || '*';

    for (const [pid, conn] of this.webrtcConns.entries()) {
      if (pid === excludePeerId) continue;
      if (to !== '*' && to !== pid) continue;
      if (conn && conn.open) {
        try {
          conn.send(packet);
        } catch {
          // ignore
        }
      }
    }

    if (this.bc && excludePeerId !== '__bc__') {
      try {
        this.bc.postMessage(packet);
      } catch {
        // ignore
      }
    }
  }

  _setupBroadcastChannel() {
    if (typeof BroadcastChannel === 'undefined' || !this.roomCode) return;
    try {
      this.bc = new BroadcastChannel(`hexsweeper3d-race-${this.roomCode}`);
      this.bc.onmessage = (event) => {
        if (this.closed) return;
        const data = event.data;
        if (!data || data.from === this.localClientId) return;

        if (data.__sys === 'hello' && this.isRoomHub) {
          if (this.peers.size >= MAX_ROOM_PLAYERS - 1) return;
          const joinerId = data.from;
          const existingPeers = [this.localClientId, ...this.peers];

          this.bc.postMessage({
            __sys: 'welcome',
            from: this.localClientId,
            to: joinerId,
            peers: existingPeers,
            hostId: this.hostId || this.localClientId,
          });

          this._relayPacketFromHub(
            { __sys: 'peer-joined', from: this.localClientId, peerId: joinerId, to: '*' },
            joinerId
          );

          this._registerPeer(joinerId);
          const total = this.peers.size + 1;
          this.onStatus(
            `${total} players in Waiting Room! Click Start Race when ready.`,
            'connected'
          );
          return;
        }

        if (data.__sys === 'welcome' && !this.isRoomHub && data.to === this.localClientId) {
          if (this._joinRetryTimer) clearTimeout(this._joinRetryTimer);
          if (this.peer) {
            try {
              this.peer.destroy();
            } catch {
              // ignore
            }
            this.peer = null;
          }
          this.transport = 'local';
          this.hostId = data.hostId || data.from;
          const peerList = Array.isArray(data.peers) ? data.peers : [data.from];
          for (const pid of peerList) {
            if (pid && pid !== this.localClientId) {
              this.peers.add(pid);
            }
          }
          this.connected = this.peers.size > 0;
          this.onStatus('In Waiting Room — waiting for Host to start the race...', 'connected');
          for (const pid of this.peers) {
            this.onPeerJoined(pid);
          }
          this.onConnected('guest');
          return;
        }

        if (data.__sys === 'peer-joined' && data.peerId && data.peerId !== this.localClientId) {
          if (this.connected || this.isRoomHub) {
            this._registerPeer(data.peerId);
            if (this.isRoomHub) {
              const total = this.peers.size + 1;
              this.onStatus(
                `${total} players in Waiting Room! Click Start Race when ready.`,
                'connected'
              );
            }
          }
          return;
        }

        if (data.__sys === 'bye') {
          if (this.isRoomHub) {
            this._relayPacketFromHub(
              { __sys: 'peer-left', from: this.localClientId, peerId: data.from, to: '*' },
              '__bc__'
            );
            this._removePeer(data.from);
          } else if (data.isHub) {
            this.peers.clear();
            this.connected = false;
            this.onDisconnected();
          } else {
            this._removePeer(data.from);
          }
          return;
        }

        if (data.__sys === 'peer-left' && data.peerId) {
          this._removePeer(data.peerId);
          return;
        }

        if (data.__sys === 'kick-peer' && data.targetId) {
          if (data.targetId === this.localClientId) {
            const wasLocal = this.isLocalRoom;
            this.disconnect();
            this.onKicked(wasLocal);
            return;
          }
          if (this.isRoomHub) {
            this._executeHubKick(data.targetId);
          } else {
            this._removePeer(data.targetId);
          }
          return;
        }

        if (data.__sys === 'msg' && data.payload) {
          const to = data.to || '*';
          if (this.isRoomHub) {
            this._relayPacketFromHub(data, '__bc__');
          }
          if (to === '*' || to === this.localClientId) {
            this.onMessage(data.payload, data.from);
          }
        }
      };
    } catch {
      this.bc = null;
    }
  }

  _attachHubGuestConn(conn) {
    let remoteClientId = null;

    conn.on('data', (data) => {
      if (this.closed || !data || typeof data !== 'object') return;

      // Lightweight directory peek: reply with current room metadata without adding a player!
      if (data.__sys === 'peek') {
        if (this.roomSummary && !this.roomSummary.inProgress) {
          try {
            conn.send({ __sys: 'peek-info', info: this.roomSummary });
          } catch {
            // ignore
          }
        }
        setTimeout(() => {
          try {
            conn.close();
          } catch {
            // ignore
          }
        }, 200);
        return;
      }

      if (data.__sys === 'hello' && data.from) {
        if (this.peers.size >= MAX_ROOM_PLAYERS - 1) {
          conn.close();
          return;
        }
        remoteClientId = data.from;
        this.webrtcConns.set(remoteClientId, conn);

        const existingPeers = [this.localClientId, ...this.peers];
        conn.send({
          __sys: 'welcome',
          from: this.localClientId,
          to: remoteClientId,
          peers: existingPeers,
          hostId: this.hostId || this.localClientId,
        });

        this._relayPacketFromHub(
          { __sys: 'peer-joined', from: this.localClientId, peerId: remoteClientId, to: '*' },
          remoteClientId
        );

        this._registerPeer(remoteClientId);
        const total = this.peers.size + 1;
        this.onStatus(
          `${total} players in Waiting Room! Click Start Race when ready.`,
          'connected'
        );
        return;
      }

      if (data.__sys === 'kick-peer' && data.targetId) {
        this._executeHubKick(data.targetId);
        return;
      }

      if (data.__sys === 'msg' && data.payload) {
        const senderId = data.from || remoteClientId;
        const to = data.to || '*';
        this._relayPacketFromHub({ ...data, from: senderId }, remoteClientId);
        if (to === '*' || to === this.localClientId) {
          this.onMessage(data.payload, senderId);
        }
      }
    });

    const handleClose = () => {
      if (this.closed || !remoteClientId) return;
      const leavingId = remoteClientId;
      remoteClientId = null;
      this.webrtcConns.delete(leavingId);
      this._relayPacketFromHub(
        { __sys: 'peer-left', from: this.localClientId, peerId: leavingId, to: '*' },
        leavingId
      );
      this._removePeer(leavingId);
    };

    conn.on('close', handleClose);
    conn.on('error', handleClose);
  }

  _attachGuestToHubConn(conn) {
    this.hubConn = conn;
    conn.on('open', () => {
      if (this.closed || this.connected) {
        conn.close();
        return;
      }
      conn.send({ __sys: 'hello', from: this.localClientId });
    });

    conn.on('data', (data) => {
      if (this.closed || !data || typeof data !== 'object') return;

      if (data.__sys === 'welcome') {
        if (this._joinRetryTimer) clearTimeout(this._joinRetryTimer);
        this.transport = 'webrtc';
        this.hostId = data.hostId || data.from;
        const peerList = Array.isArray(data.peers) ? data.peers : [data.from];
        for (const pid of peerList) {
          if (pid && pid !== this.localClientId) {
            this.peers.add(pid);
          }
        }
        this.connected = this.peers.size > 0;
        this.onStatus('In Waiting Room — waiting for Host to start the race...', 'connected');
        for (const pid of this.peers) {
          this.onPeerJoined(pid);
        }
        this.onConnected('guest');
        return;
      }

      if (data.__sys === 'peer-joined' && data.peerId && data.peerId !== this.localClientId) {
        this._registerPeer(data.peerId);
        return;
      }

      if (data.__sys === 'peer-left' && data.peerId) {
        this._removePeer(data.peerId);
        return;
      }

      if (data.__sys === 'kick-peer' && data.targetId) {
        if (data.targetId === this.localClientId) {
          const wasLocal = this.isLocalRoom;
          this.disconnect();
          this.onKicked(wasLocal);
          return;
        }
        this._removePeer(data.targetId);
        return;
      }

      if (data.__sys === 'msg' && data.payload) {
        const to = data.to || '*';
        if (to === '*' || to === this.localClientId) {
          this.onMessage(data.payload, data.from);
        }
      }
    });

    const handleClose = () => {
      if (this.closed || this.transport !== 'webrtc') return;
      this.peers.clear();
      this.connected = false;
      this.onDisconnected();
    };

    conn.on('close', handleClose);
    conn.on('error', handleClose);
  }

  _executeHubKick(targetPeerId) {
    if (!this.isRoomHub || !targetPeerId || targetPeerId === this.localClientId) return;
    const kickPacket = {
      __sys: 'kick-peer',
      from: this.localClientId,
      targetId: targetPeerId,
      to: targetPeerId,
    };
    const conn = this.webrtcConns.get(targetPeerId);
    if (conn && conn.open) {
      try {
        conn.send(kickPacket);
      } catch {
        // ignore
      }
      setTimeout(() => {
        try {
          conn.close();
        } catch {
          // ignore
        }
      }, 120);
      this.webrtcConns.delete(targetPeerId);
    }
    if (this.bc) {
      try {
        this.bc.postMessage(kickPacket);
      } catch {
        // ignore
      }
    }
    this._relayPacketFromHub(
      { __sys: 'peer-left', from: this.localClientId, peerId: targetPeerId, to: '*' },
      targetPeerId
    );
    this._removePeer(targetPeerId);
  }

  /**
   * Host kicks a connected player from the room cleanly across WebRTC and BroadcastChannel.
   */
  kickPeer(targetPeerId) {
    if (this.closed || !targetPeerId || targetPeerId === this.localClientId) return;
    if (this.isRoomHub) {
      this._executeHubKick(targetPeerId);
      return;
    }
    const packet = { __sys: 'kick-peer', from: this.localClientId, targetId: targetPeerId, to: '*' };
    if (this.transport === 'webrtc' && this.hubConn && this.hubConn.open) {
      this.hubConn.send(packet);
    } else if (this.transport === 'local' && this.bc) {
      this.bc.postMessage(packet);
    }
    this._removePeer(targetPeerId);
  }

  send(payload, targetPeerId = null) {
    if (this.closed || !this.connected) return;
    const packet = {
      __sys: 'msg',
      from: this.localClientId,
      to: targetPeerId || '*',
      payload,
    };

    if (this.isRoomHub) {
      this._relayPacketFromHub(packet, null);
    } else if (this.transport === 'webrtc' && this.hubConn && this.hubConn.open) {
      this.hubConn.send(packet);
    } else if (this.transport === 'local' && this.bc) {
      this.bc.postMessage(packet);
    }
  }

  disconnect() {
    this.closed = true;
    this.roomSummary = null;
    if (this._joinRetryTimer) {
      clearTimeout(this._joinRetryTimer);
      this._joinRetryTimer = null;
    }
    if (this.bc) {
      try {
        this.bc.postMessage({
          __sys: 'bye',
          from: this.localClientId,
          isHub: this.isRoomHub,
        });
        this.bc.close();
      } catch {
        // ignore
      }
      this.bc = null;
    }
    if (this.hubConn) {
      try {
        this.hubConn.close();
      } catch {
        // ignore
      }
      this.hubConn = null;
    }
    for (const conn of this.webrtcConns.values()) {
      try {
        conn.close();
      } catch {
        // ignore
      }
    }
    this.webrtcConns.clear();
    if (this.peer) {
      try {
        this.peer.destroy();
      } catch {
        // ignore
      }
      this.peer = null;
    }
    this.peers.clear();
    this.connected = false;
    this.transport = null;
    this.role = null;
    this.isRoomHub = false;
    this.hostId = null;
    this.roomCode = null;
    this.isLocalRoom = false;
  }
}
