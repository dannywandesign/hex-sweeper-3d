import { Peer } from 'peerjs';

const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const DISCOVERY_CHANNEL = 'hexsweeper3d-local-discovery';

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

  // Support Same-Wi-Fi Local Quick Rooms (e.g. WIFI-1, LOCAL-1, ROOM-1)
  const localMatch = trimmed.match(/^(?:WIFI|LOCAL|ROOM)[-\s_]?([1-9A-Z]{1,6})$/);
  if (localMatch) {
    return `WIFI-${localMatch[1]}`;
  }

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
 * Watches same-browser local hosted rooms via BroadcastChannel so players
 * on the same device can join in one click, while devices on the same Wi-Fi
 * connect directly via WebRTC LAN ICE candidates using Room Code or WIFI-1/2/3.
 */
export function createLocalRoomWatcher(onRoomsChange) {
  const rooms = new Map();
  let bc = null;
  let pruneTimer = null;

  function emit() {
    const now = Date.now();
    for (const [code, info] of rooms.entries()) {
      if (now - info.ts > 4500) rooms.delete(code);
    }
    onRoomsChange([...rooms.values()]);
  }

  if (typeof BroadcastChannel !== 'undefined') {
    try {
      bc = new BroadcastChannel(DISCOVERY_CHANNEL);
      bc.onmessage = (e) => {
        const d = e.data;
        if (!d) return;
        if (d.type === 'announce' && d.code) {
          rooms.set(d.code, {
            code: d.code,
            difficultyLabel: d.difficultyLabel || 'Medium',
            ts: Date.now(),
          });
          emit();
        } else if (d.type === 'close' && d.code) {
          rooms.delete(d.code);
          emit();
        }
      };
      bc.postMessage({ type: 'ping' });
      pruneTimer = setInterval(emit, 2000);
    } catch {
      bc = null;
    }
  }

  return {
    refresh() {
      if (bc) {
        try {
          bc.postMessage({ type: 'ping' });
        } catch {
          // ignore
        }
      }
      emit();
    },
    stop() {
      if (pruneTimer) clearInterval(pruneTimer);
      if (bc) {
        try {
          bc.close();
        } catch {
          // ignore
        }
      }
    },
  };
}

/**
 * Free peer-to-peer 2-player race transport for static hosting (GitHub Pages).
 * - Devices on the same Wi-Fi automatically negotiate direct local LAN WebRTC paths
 *   via ICE host candidates (with PeerJS signaling).
 * - Tabs on the same browser also have an instant BroadcastChannel fast-path + discovery.
 */
export class RaceSession {
  constructor({ onStatus, onConnected, onMessage, onDisconnected }) {
    this.onStatus = onStatus || (() => {});
    this.onConnected = onConnected || (() => {});
    this.onMessage = onMessage || (() => {});
    this.onDisconnected = onDisconnected || (() => {});

    this.role = null; // 'host' | 'guest'
    this.roomCode = null;
    this.difficultyLabel = 'Medium (61 Rooms)';
    this.peer = null;
    this.conn = null;
    this.bc = null;
    this.discoveryBc = null;
    this.announceTimer = null;
    this.transport = null; // 'webrtc' | 'local'
    this.connected = false;
    this.closed = false;
    this.localClientId = Math.random().toString(36).slice(2, 10);
    this._joinRetryTimer = null;
  }

  _peerIdForCode(code) {
    return `hexsweeper3d-race-${code.toLowerCase().replace(/[^a-z0-9]/g, '')}`;
  }

  setDifficultyLabel(label) {
    this.difficultyLabel = label;
    this._broadcastAnnounce();
  }

  _broadcastAnnounce() {
    if (this.closed || this.role !== 'host' || this.connected || !this.discoveryBc || !this.roomCode) {
      return;
    }
    try {
      this.discoveryBc.postMessage({
        type: 'announce',
        code: this.roomCode,
        difficultyLabel: this.difficultyLabel,
      });
    } catch {
      // ignore
    }
  }

  host(roomCode = generateRoomCode(), difficultyLabel = 'Medium (61 Rooms)') {
    this.disconnect();
    this.closed = false;
    this.role = 'host';
    this.roomCode = normalizeRoomCode(roomCode) || generateRoomCode();
    this.difficultyLabel = difficultyLabel;
    this.onStatus(`Opening waiting room ${this.roomCode}...`, 'connecting');

    // 1. Local BroadcastChannel + discovery heartbeat
    this._setupBroadcastChannel();
    if (typeof BroadcastChannel !== 'undefined') {
      try {
        this.discoveryBc = new BroadcastChannel(DISCOVERY_CHANNEL);
        this.discoveryBc.onmessage = (e) => {
          if (e.data && e.data.type === 'ping') this._broadcastAnnounce();
        };
        this._broadcastAnnounce();
        this.announceTimer = setInterval(() => this._broadcastAnnounce(), 1600);
      } catch {
        this.discoveryBc = null;
      }
    }

    // 2. PeerJS WebRTC Host (uses direct LAN ICE candidates on same Wi-Fi, plus works online)
    const peerId = this._peerIdForCode(this.roomCode);
    try {
      this.peer = new Peer(peerId, { debug: 0 });

      this.peer.on('open', () => {
        if (this.closed || this.connected) return;
        this.onStatus(
          `Waiting Room ${this.roomCode} is open — waiting for Player 2 to join...`,
          'waiting'
        );
      });

      this.peer.on('connection', (conn) => {
        if (this.closed || this.connected) {
          conn.close();
          return;
        }
        this._attachWebRTC(conn);
      });

      this.peer.on('error', (err) => {
        if (this.closed || this.connected) return;
        if (err && err.type === 'unavailable-id') {
          if (this.roomCode.startsWith('WIFI-')) {
            this.onStatus(
              `${this.roomCode} is already hosted on this Wi-Fi. Try another Local Wi-Fi room or Join it!`,
              'error'
            );
            return;
          }
          this.host(generateRoomCode(), this.difficultyLabel);
          return;
        }
        this.onStatus(`Waiting Room ${this.roomCode} open (local mode ready)...`, 'waiting');
      });
    } catch {
      this.onStatus(`Waiting Room ${this.roomCode} ready (local browser mode).`, 'waiting');
    }

    return this.roomCode;
  }

  join(rawCode) {
    const code = normalizeRoomCode(rawCode);
    if (!code) {
      this.onStatus('Please enter a Room Code (e.g. HEX-7K4M or WIFI-1).', 'error');
      return null;
    }

    this.disconnect();
    this.closed = false;
    this.role = 'guest';
    this.roomCode = code;
    this.onStatus(`Joining waiting room ${code}...`, 'connecting');

    // 1. Try local BroadcastChannel handshake immediately
    this._setupBroadcastChannel();
    if (this.bc) {
      this.bc.postMessage({
        __sys: 'hello',
        from: this.localClientId,
        role: 'guest',
      });
    }

    // 2. Connect via PeerJS WebRTC (direct LAN over same Wi-Fi or online)
    const hostPeerId = this._peerIdForCode(code);
    try {
      this.peer = new Peer(undefined, { debug: 0 });

      this.peer.on('open', () => {
        if (this.closed || this.connected) return;
        const conn = this.peer.connect(hostPeerId, { reliable: true });
        this._attachWebRTC(conn);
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
        this.onStatus(`Could not reach room ${code}. Make sure Host has the waiting room open.`, 'error');
      }
    }, 12000);

    return code;
  }

  _stopAnnouncing() {
    if (this.announceTimer) {
      clearInterval(this.announceTimer);
      this.announceTimer = null;
    }
    if (this.discoveryBc && this.roomCode) {
      try {
        this.discoveryBc.postMessage({ type: 'close', code: this.roomCode });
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

        if (data.__sys === 'hello' && this.role === 'host' && !this.connected) {
          this.transport = 'local';
          this.connected = true;
          this._stopAnnouncing();
          this.bc.postMessage({ __sys: 'accept', from: this.localClientId });
          this.onStatus('Player 2 joined the waiting room! Click Start Race when ready.', 'connected');
          this.onConnected('host');
          return;
        }

        if (data.__sys === 'accept' && this.role === 'guest' && !this.connected) {
          if (this._joinRetryTimer) clearTimeout(this._joinRetryTimer);
          this.transport = 'local';
          this.connected = true;
          this.onStatus('In Waiting Room — waiting for Host to start the race...', 'connected');
          this.onConnected('guest');
          return;
        }

        if (data.__sys === 'bye' && this.transport === 'local') {
          this.connected = false;
          this.onDisconnected();
          return;
        }

        if (data.__payload && this.transport === 'local') {
          this.onMessage(data.__payload);
        }
      };
    } catch {
      this.bc = null;
    }
  }

  _attachWebRTC(conn) {
    this.conn = conn;
    conn.on('open', () => {
      if (this.closed || this.connected) return;
      if (this._joinRetryTimer) clearTimeout(this._joinRetryTimer);
      this.transport = 'webrtc';
      this.connected = true;
      this._stopAnnouncing();
      this.onStatus(
        this.role === 'host'
          ? 'Player 2 joined the waiting room! Click Start Race when ready.'
          : 'In Waiting Room — waiting for Host to start the race...',
        'connected'
      );
      this.onConnected(this.role);
    });

    conn.on('data', (payload) => {
      if (this.closed || this.transport !== 'webrtc') return;
      this.onMessage(payload);
    });

    conn.on('close', () => {
      if (this.closed || this.transport !== 'webrtc') return;
      this.connected = false;
      this.onDisconnected();
    });

    conn.on('error', () => {
      if (this.closed || this.transport !== 'webrtc') return;
      this.connected = false;
      this.onDisconnected();
    });
  }

  send(payload) {
    if (this.closed || !this.connected) return;
    if (this.transport === 'webrtc' && this.conn && this.conn.open) {
      this.conn.send(payload);
    } else if (this.transport === 'local' && this.bc) {
      this.bc.postMessage({ from: this.localClientId, __payload: payload });
    }
  }

  disconnect() {
    this.closed = true;
    this._stopAnnouncing();
    if (this._joinRetryTimer) {
      clearTimeout(this._joinRetryTimer);
      this._joinRetryTimer = null;
    }
    if (this.discoveryBc) {
      try {
        this.discoveryBc.close();
      } catch {
        // ignore
      }
      this.discoveryBc = null;
    }
    if (this.transport === 'local' && this.bc) {
      try {
        this.bc.postMessage({ __sys: 'bye', from: this.localClientId });
      } catch {
        // ignore
      }
    }
    if (this.bc) {
      try {
        this.bc.close();
      } catch {
        // ignore
      }
      this.bc = null;
    }
    if (this.conn) {
      try {
        this.conn.close();
      } catch {
        // ignore
      }
      this.conn = null;
    }
    if (this.peer) {
      try {
        this.peer.destroy();
      } catch {
        // ignore
      }
      this.peer = null;
    }
    this.connected = false;
    this.transport = null;
    this.role = null;
    this.roomCode = null;
  }
}
