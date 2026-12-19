import { Peer } from 'peerjs';

const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function generateRoomCode() {
  let out = '';
  for (let i = 0; i < 4; i++) {
    out += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)];
  }
  return `HEX-${out}`;
}

export function normalizeRoomCode(raw) {
  const cleaned = String(raw || '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '');
  if (!cleaned) return '';
  if (cleaned.startsWith('HEX') && cleaned.length >= 7) {
    return `HEX-${cleaned.slice(3, 7)}`;
  }
  if (cleaned.length === 4) {
    return `HEX-${cleaned}`;
  }
  return cleaned.slice(0, 8);
}

/**
 * Free peer-to-peer 2-player race transport for static hosting (GitHub Pages).
 * Uses PeerJS (WebRTC) for cross-device online play + BroadcastChannel fast-path
 * for same-browser two-tab play or restricted networks.
 */
export class RaceSession {
  constructor({ onStatus, onConnected, onMessage, onDisconnected }) {
    this.onStatus = onStatus || (() => {});
    this.onConnected = onConnected || (() => {});
    this.onMessage = onMessage || (() => {});
    this.onDisconnected = onDisconnected || (() => {});

    this.role = null; // 'host' | 'guest'
    this.roomCode = null;
    this.peer = null;
    this.conn = null;
    this.bc = null;
    this.transport = null; // 'webrtc' | 'local'
    this.connected = false;
    this.closed = false;
    this.localClientId = Math.random().toString(36).slice(2, 10);
    this._joinRetryTimer = null;
  }

  _peerIdForCode(code) {
    return `hexsweeper3d-race-${code.toLowerCase().replace(/[^a-z0-9]/g, '')}`;
  }

  host(roomCode = generateRoomCode()) {
    this.disconnect();
    this.closed = false;
    this.role = 'host';
    this.roomCode = normalizeRoomCode(roomCode) || generateRoomCode();
    this.onStatus('Opening race room...', 'connecting');

    // 1. Local BroadcastChannel listener (instant same-browser two-tab support)
    this._setupBroadcastChannel();

    // 2. PeerJS WebRTC Host (online cross-device support)
    const peerId = this._peerIdForCode(this.roomCode);
    try {
      this.peer = new Peer(peerId, { debug: 0 });

      this.peer.on('open', () => {
        if (this.closed || this.connected) return;
        this.onStatus(`Room ${this.roomCode} ready — waiting for Player 2...`, 'waiting');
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
          // Rare code collision: regenerate cleanly
          this.host(generateRoomCode());
          return;
        }
        // Keep waiting on local BroadcastChannel even if public PeerJS signaling has a hiccup
        this.onStatus(
          `Room ${this.roomCode} open (local / retrying online)...`,
          'waiting'
        );
      });
    } catch {
      this.onStatus(`Room ${this.roomCode} ready (local browser mode).`, 'waiting');
    }

    return this.roomCode;
  }

  join(rawCode) {
    const code = normalizeRoomCode(rawCode);
    if (!code) {
      this.onStatus('Please enter a valid Room Code (e.g. HEX-7K4M).', 'error');
      return null;
    }

    this.disconnect();
    this.closed = false;
    this.role = 'guest';
    this.roomCode = code;
    this.onStatus(`Connecting to ${code}...`, 'connecting');

    // 1. Try local BroadcastChannel handshake immediately
    this._setupBroadcastChannel();
    if (this.bc) {
      this.bc.postMessage({
        __sys: 'hello',
        from: this.localClientId,
        role: 'guest',
      });
    }

    // 2. Connect via PeerJS WebRTC for cross-device online play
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
          this.onStatus(`Room ${code} not found. Check the code and ask Host to create it first.`, 'error');
        } else {
          this.onStatus(`Connection error (${err?.type || 'network'}). Try again.`, 'error');
        }
      });
    } catch {
      this.onStatus('Unable to initialize WebRTC connection.', 'error');
    }

    // Timeout if neither local nor WebRTC connects within 12s
    this._joinRetryTimer = setTimeout(() => {
      if (!this.closed && !this.connected) {
        this.onStatus(`Could not reach room ${code}. Make sure Host has the room open.`, 'error');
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
          this.transport = 'local';
          this.connected = true;
          this.bc.postMessage({ __sys: 'accept', from: this.localClientId });
          this.onStatus('Player 2 connected!', 'connected');
          this.onConnected('host');
          return;
        }

        if (data.__sys === 'accept' && this.role === 'guest' && !this.connected) {
          if (this._joinRetryTimer) clearTimeout(this._joinRetryTimer);
          this.transport = 'local';
          this.connected = true;
          this.onStatus('Connected to Host!', 'connected');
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
      this.onStatus(
        this.role === 'host' ? 'Player 2 connected!' : 'Connected to Host!',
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
