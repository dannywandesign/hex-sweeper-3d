import { Peer } from 'peerjs';

const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const LOCAL_ROOM_CODE = 'LOCAL';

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
 * Free peer-to-peer 2-player race transport for static hosting (GitHub Pages).
 * - Supports automatic Local Room entry (`enterLocalRoom`): first player in automatically
 *   becomes Host, second player automatically joins as Guest, and Host can transfer Host anytime!
 * - Also supports private `HEX-XXXX` Room Codes & Invite Links via WebRTC (PeerJS) + BroadcastChannel.
 */
export class RaceSession {
  constructor({ onStatus, onWaitingHost, onConnected, onMessage, onDisconnected }) {
    this.onStatus = onStatus || (() => {});
    this.onWaitingHost = onWaitingHost || (() => {});
    this.onConnected = onConnected || (() => {});
    this.onMessage = onMessage || (() => {});
    this.onDisconnected = onDisconnected || (() => {});

    this.role = null; // 'host' | 'guest'
    this.roomCode = null;
    this.isLocalRoom = false;
    this.peer = null;
    this.conn = null;
    this.bc = null;
    this.transport = null; // 'webrtc' | 'local'
    this.connected = false;
    this.closed = false;
    this.localClientId = Math.random().toString(36).slice(2, 10);
    this._joinRetryTimer = null;
    this._localProbeTimer = null;
  }

  _peerIdForCode(code) {
    return `hexsweeper3d-race-${code.toLowerCase().replace(/[^a-z0-9]/g, '')}`;
  }

  setRole(newRole) {
    this.role = newRole;
  }

  /**
   * Automatic Local Room: checks if someone is already hosting the Local Room
   * (on this browser or same Wi-Fi). If yes, joins them as Guest; if no, becomes Host!
   */
  enterLocalRoom() {
    this.disconnect();
    this.closed = false;
    this.isLocalRoom = true;
    this.roomCode = LOCAL_ROOM_CODE;
    this.role = 'guest'; // probe as guest first
    this.onStatus('Checking Local Room for an existing host...', 'connecting');

    let promoted = false;
    const becomeLocalHost = () => {
      if (this.closed || this.connected || promoted) return;
      promoted = true;
      if (this._localProbeTimer) {
        clearTimeout(this._localProbeTimer);
        this._localProbeTimer = null;
      }
      // Cleanly take over LOCAL_ROOM_CODE as Host!
      if (this.peer) {
        try {
          this.peer.destroy();
        } catch {
          // ignore
        }
        this.peer = null;
      }
      this.role = 'host';
      this.onWaitingHost(LOCAL_ROOM_CODE);
      this.onStatus('You are first in the Local Room (Host) — waiting for Player 2...', 'waiting');

      // Re-open PeerJS under the LOCAL host peer ID for cross-device same-Wi-Fi players
      const peerId = this._peerIdForCode(LOCAL_ROOM_CODE);
      try {
        this.peer = new Peer(peerId, { debug: 0 });
        this.peer.on('open', () => {
          if (this.closed || this.connected) return;
          this.onStatus('Local Room open (Host) — waiting for another player to join...', 'waiting');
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
            // Someone else on the same Wi-Fi grabbed Host at the exact same instant -> join them!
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
        role: 'guest',
      });
    }

    // 2. PeerJS same-Wi-Fi host probe (tries connecting to existing LOCAL host)
    const hostPeerId = this._peerIdForCode(LOCAL_ROOM_CODE);
    try {
      this.peer = new Peer(undefined, { debug: 0 });
      this.peer.on('open', () => {
        if (this.closed || this.connected || promoted) return;
        const conn = this.peer.connect(hostPeerId, { reliable: true });
        this._attachWebRTC(conn);
      });
      this.peer.on('error', (err) => {
        if (this.closed || this.connected || promoted) return;
        if (err && err.type === 'peer-unavailable') {
          // Confirmed no remote WebRTC host yet; wait a brief moment for local BC reply, then become Host
          if (!this._localProbeTimer) {
            this._localProbeTimer = setTimeout(becomeLocalHost, 280);
          }
        }
      });
    } catch {
      // Fallback straight to short BC probe timeout
    }

    // If no existing local or Wi-Fi host responds within 1.1s, automatically become Host!
    this._localProbeTimer = setTimeout(becomeLocalHost, 1100);
    return LOCAL_ROOM_CODE;
  }

  host(roomCode = generateRoomCode()) {
    this.disconnect();
    this.closed = false;
    this.isLocalRoom = false;
    this.role = 'host';
    this.roomCode = normalizeRoomCode(roomCode) || generateRoomCode();
    this.onStatus(`Opening waiting room ${this.roomCode}...`, 'connecting');
    this.onWaitingHost(this.roomCode);

    // 1. BroadcastChannel fast-path
    this._setupBroadcastChannel();

    // 2. PeerJS WebRTC Host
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
    this.roomCode = code;
    this.onStatus(`Joining waiting room ${code}...`, 'connecting');

    // 1. BroadcastChannel handshake
    this._setupBroadcastChannel();
    if (this.bc) {
      this.bc.postMessage({
        __sys: 'hello',
        from: this.localClientId,
        role: 'guest',
      });
    }

    // 2. PeerJS WebRTC connect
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

  _setupBroadcastChannel() {
    if (typeof BroadcastChannel === 'undefined' || !this.roomCode) return;
    try {
      this.bc = new BroadcastChannel(`hexsweeper3d-race-${this.roomCode}`);
      this.bc.onmessage = (event) => {
        if (this.closed) return;
        const data = event.data;
        if (!data || data.from === this.localClientId) return;

        if (data.__sys === 'hello' && this.role === 'host' && !this.connected) {
          if (this._localProbeTimer) {
            clearTimeout(this._localProbeTimer);
            this._localProbeTimer = null;
          }
          this.transport = 'local';
          this.connected = true;
          this.bc.postMessage({ __sys: 'accept', from: this.localClientId });
          this.onStatus('Player 2 joined the waiting room! Click Start Race when ready.', 'connected');
          this.onConnected('host');
          return;
        }

        if (data.__sys === 'accept' && this.role === 'guest' && !this.connected) {
          if (this._joinRetryTimer) clearTimeout(this._joinRetryTimer);
          if (this._localProbeTimer) {
            clearTimeout(this._localProbeTimer);
            this._localProbeTimer = null;
          }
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
      if (this._localProbeTimer) {
        clearTimeout(this._localProbeTimer);
        this._localProbeTimer = null;
      }
      this.transport = 'webrtc';
      this.connected = true;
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
    if (this._joinRetryTimer) {
      clearTimeout(this._joinRetryTimer);
      this._joinRetryTimer = null;
    }
    if (this._localProbeTimer) {
      clearTimeout(this._localProbeTimer);
      this._localProbeTimer = null;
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
    this.isLocalRoom = false;
  }
}
