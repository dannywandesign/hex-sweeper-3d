import { Peer } from 'peerjs';

const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const LOCAL_ROOM_CODE = 'LOCAL';
export const MAX_ROOM_PLAYERS = 6;

export function generateRoomCode() {
  let out = '';
  for (let i = 0; i < 4; i++) {
    out += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)];
  }
  return `HEX-${out}`;
}

export function normalizeRoomCode(raw) {
  const trimmed = String(raw || '').trim().toUpperCase();
  if (!trimmed) return '';
  if (trimmed === LOCAL_ROOM_CODE || trimmed === 'LOCAL-ROOM') return LOCAL_ROOM_CODE;

  const cleaned = trimmed.replace(/[^A-Z0-9]/g, '');
  if (!cleaned) return '';
  if (cleaned.startsWith('HEX') && cleaned.length >= 7) {
    return `HEX-${cleaned.slice(3, 7)}`;
  }
  if (cleaned.length === 4) {
    return `HEX-${cleaned}`;
  }
  return cleaned.slice(0, 10);
}

/**
 * Free multi-player (2–6 players) peer-to-peer race transport for static hosting (GitHub Pages).
 * - Automatic Local Room (`enterLocalRoom`): first player in becomes Room Hub & Host;
 *   additional players on the same Wi-Fi or browser join the same Waiting Room automatically.
 * - Private `HEX-XXXX` Room Codes & Invite Links via WebRTC (PeerJS star hub) + BroadcastChannel.
 * - Supports targeted messaging `send(payload, targetPeerId)` (for multiplayer trolls!) as well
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
  }) {
    this.onStatus = onStatus || (() => {});
    this.onWaitingHost = onWaitingHost || (() => {});
    this.onConnected = onConnected || (() => {});
    this.onPeerJoined = onPeerJoined || (() => {});
    this.onPeerLeft = onPeerLeft || (() => {});
    this.onMessage = onMessage || (() => {});
    this.onDisconnected = onDisconnected || (() => {});

    this.role = null; // logical game role: 'host' | 'guest'
    this.isRoomHub = false; // true for the transport hub (first creator of the room)
    this.hostId = null; // clientId of current logical Host
    this.roomCode = null;
    this.isLocalRoom = false;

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
    this._localProbeTimer = null;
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

  getPeerIds() {
    return [...this.peers];
  }

  hasPeers() {
    return this.peers.size > 0;
  }

  /**
   * Automatic Local Room: probes for an existing Local Room Hub on this browser or same Wi-Fi.
   * Joins as Guest if one exists, otherwise opens the Local Room as Hub + Host!
   */
  enterLocalRoom() {
    this.disconnect();
    this.closed = false;
    this.isLocalRoom = true;
    this.roomCode = LOCAL_ROOM_CODE;
    this.role = 'guest';
    this.isRoomHub = false;
    this.onStatus('Checking Local Room for an existing host...', 'connecting');

    let promoted = false;
    const becomeLocalHost = () => {
      if (this.closed || this.connected || promoted) return;
      promoted = true;
      if (this._localProbeTimer) {
        clearTimeout(this._localProbeTimer);
        this._localProbeTimer = null;
      }
      if (this.peer) {
        try {
          this.peer.destroy();
        } catch {
          // ignore
        }
        this.peer = null;
      }
      this.role = 'host';
      this.isRoomHub = true;
      this.hostId = this.localClientId;
      this.transport = 'hub';
      this.onWaitingHost(LOCAL_ROOM_CODE);
      this.onStatus('You are first in the Local Room (Host) — waiting for players...', 'waiting');

      // Open PeerJS under the LOCAL hub peer ID for cross-device same-Wi-Fi players
      const peerId = this._peerIdForCode(LOCAL_ROOM_CODE);
      try {
        this.peer = new Peer(peerId, { debug: 0 });
        this.peer.on('open', () => {
          if (this.closed || this.peers.size > 0) return;
          this.onStatus('Local Room open (Host) — waiting for players to join...', 'waiting');
        });
        this.peer.on('connection', (conn) => {
          if (this.closed || this.peers.size >= MAX_ROOM_PLAYERS - 1) {
            conn.close();
            return;
          }
          this._attachHubGuestConn(conn);
        });
        this.peer.on('error', (err) => {
          if (this.closed || this.peers.size > 0) return;
          if (err && err.type === 'unavailable-id') {
            this.join(LOCAL_ROOM_CODE, { isLocalRoom: true });
          }
        });
      } catch {
        // BroadcastChannel remains active for same-browser play
      }
    };

    // 1. Instant same-browser BroadcastChannel probe
    this._setupBroadcastChannel();
    if (this.bc) {
      this.bc.postMessage({
        __sys: 'hello',
        from: this.localClientId,
      });
    }

    // 2. PeerJS same-Wi-Fi hub probe
    const hostPeerId = this._peerIdForCode(LOCAL_ROOM_CODE);
    try {
      this.peer = new Peer(undefined, { debug: 0 });
      this.peer.on('open', () => {
        if (this.closed || this.connected || promoted) return;
        const conn = this.peer.connect(hostPeerId, { reliable: true });
        this._attachGuestToHubConn(conn);
      });
      this.peer.on('error', (err) => {
        if (this.closed || this.connected || promoted) return;
        if (err && err.type === 'peer-unavailable') {
          if (!this._localProbeTimer) {
            this._localProbeTimer = setTimeout(becomeLocalHost, 280);
          }
        }
      });
    } catch {
      // Fallback straight to BC timeout
    }

    this._localProbeTimer = setTimeout(becomeLocalHost, 1100);
    return LOCAL_ROOM_CODE;
  }

  host(roomCode = generateRoomCode()) {
    this.disconnect();
    this.closed = false;
    this.isLocalRoom = false;
    this.role = 'host';
    this.isRoomHub = true;
    this.hostId = this.localClientId;
    this.transport = 'hub';
    this.roomCode = normalizeRoomCode(roomCode) || generateRoomCode();
    this.onStatus(`Opening waiting room ${this.roomCode}...`, 'connecting');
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
          `Waiting Room ${this.roomCode} is open — waiting for players to join...`,
          'waiting'
        );
      });

      this.peer.on('connection', (conn) => {
        if (this.closed || this.peers.size >= MAX_ROOM_PLAYERS - 1) {
          conn.close();
          return;
        }
        this._attachHubGuestConn(conn);
      });

      this.peer.on('error', (err) => {
        if (this.closed || this.peers.size > 0) return;
        if (err && err.type === 'unavailable-id') {
          this.host(generateRoomCode());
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
    this.isLocalRoom = isLocalRoom || code === LOCAL_ROOM_CODE;
    this.role = 'guest';
    this.isRoomHub = false;
    this.roomCode = code;
    this.onStatus(`Joining waiting room ${code}...`, 'connecting');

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

    // Forward to WebRTC guests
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

    // Forward to BroadcastChannel local tabs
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

        // Hub receives a new local tab joining
        if (data.__sys === 'hello' && this.isRoomHub) {
          if (this.peers.size >= MAX_ROOM_PLAYERS - 1) return;
          const joinerId = data.from;
          const existingPeers = [this.localClientId, ...this.peers];

          // Welcome the new peer with everyone currently in the room
          this.bc.postMessage({
            __sys: 'welcome',
            from: this.localClientId,
            to: joinerId,
            peers: existingPeers,
            hostId: this.hostId || this.localClientId,
          });

          // Announce the newcomer to all existing peers (both WebRTC and BC)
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

        // Guest receives welcome from Hub
        if (data.__sys === 'welcome' && !this.isRoomHub && data.to === this.localClientId) {
          if (this._joinRetryTimer) clearTimeout(this._joinRetryTimer);
          if (this._localProbeTimer) {
            clearTimeout(this._localProbeTimer);
            this._localProbeTimer = null;
          }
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
            // Room hub closed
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

        if (data.__sys === 'msg' && data.payload) {
          const to = data.to || '*';
          if (this.isRoomHub) {
            // Relay BC message to any WebRTC peers too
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

      if (data.__sys === 'hello' && data.from) {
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

        // Tell everyone else this player joined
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

      if (data.__sys === 'msg' && data.payload) {
        const senderId = data.from || remoteClientId;
        const to = data.to || '*';
        // Relay to all other WebRTC & BC peers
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
        if (this._localProbeTimer) {
          clearTimeout(this._localProbeTimer);
          this._localProbeTimer = null;
        }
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

  /**
   * Sends a message to all connected players (`targetPeerId = null`) or to a single player (`targetPeerId`).
   */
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
    if (this._joinRetryTimer) {
      clearTimeout(this._joinRetryTimer);
      this._joinRetryTimer = null;
    }
    if (this._localProbeTimer) {
      clearTimeout(this._localProbeTimer);
      this._localProbeTimer = null;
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
