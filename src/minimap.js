import { hexToWorld, hexCorners, HEX_RADIUS_WORLD } from './hex.js';

const CLUE_COLORS = {
  0: '#475569',
  1: '#38bdf8',
  2: '#34d399',
  3: '#f87171',
  4: '#a78bfa',
  5: '#fb923c',
  6: '#f43f5e',
};

export class HexMinimap {
  constructor(canvas, onToggleFlag) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.onToggleFlag = onToggleFlag;
    this.lastRenderTransform = null;

    this.canvas.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      this._handleCanvasClick(e);
    });
    this.canvas.addEventListener('click', (e) => {
      if (e.shiftKey) {
        this._handleCanvasClick(e);
      }
    });
  }

  _handleCanvasClick(e) {
    if (!this.lastRenderTransform || !this.onToggleFlag) return;
    const rect = this.canvas.getBoundingClientRect();
    const cx = e.clientX - rect.left;
    const cy = e.clientY - rect.top;
    const { board, scale, offsetX, offsetY } = this.lastRenderTransform;

    let bestKey = null;
    let bestDist = Infinity;
    for (const cell of board.cells.values()) {
      const w = hexToWorld(cell.q, cell.r, 1);
      const px = offsetX + w.x * scale;
      const py = offsetY + w.z * scale;
      const d = Math.hypot(px - cx, py - cy);
      if (d < scale * 0.92 && d < bestDist) {
        bestDist = d;
        bestKey = cell.key;
      }
    }
    if (bestKey) {
      this.onToggleFlag(bestKey);
    }
  }

  render({ board, visited, flags, playerPos, yaw, activeHint, gameOver, won, detonatedKey, elapsed }) {
    if (!board) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const cssW = this.canvas.clientWidth;
    const cssH = this.canvas.clientHeight;
    if (cssW === 0 || cssH === 0) return;

    if (this.canvas.width !== Math.round(cssW * dpr) || this.canvas.height !== Math.round(cssH * dpr)) {
      this.canvas.width = Math.round(cssW * dpr);
      this.canvas.height = Math.round(cssH * dpr);
    }

    const ctx = this.ctx;
    ctx.save();
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, cssW, cssH);

    // Compute scale so entire hex board fits cleanly with padding
    const padding = 14;
    const hexSpanX = Math.sqrt(3) * (2 * board.radius + 1);
    const hexSpanY = 3 * board.radius + 2;
    const scale = Math.min((cssW - padding * 2) / hexSpanX, (cssH - padding * 2) / hexSpanY);
    const offsetX = cssW / 2;
    const offsetY = cssH / 2;

    this.lastRenderTransform = { board, scale, offsetX, offsetY };

    // Identify frontier rooms (unvisited rooms adjacent to at least one visited room)
    const frontier = new Set();
    for (const vKey of visited) {
      for (const nKey of board.cells.get(vKey).neighbors) {
        if (!visited.has(nKey)) frontier.add(nKey);
      }
    }

    const pulse = 0.5 + 0.5 * Math.sin(elapsed * 5);

    // Draw every hex cell
    for (const cell of board.cells.values()) {
      const w = hexToWorld(cell.q, cell.r, 1);
      const px = offsetX + w.x * scale;
      const py = offsetY + w.z * scale;
      const corners = hexCorners(px, py, scale * 0.94);

      const isVisited = visited.has(cell.key);
      const isFrontier = frontier.has(cell.key);
      const isFlagged = flags.has(cell.key);
      const isGoal = cell.key === board.goalKey;
      const isStart = cell.key === board.startKey;
      const isMine = board.mines.has(cell.key);
      const isDetonated = cell.key === detonatedKey;

      ctx.beginPath();
      corners.forEach((c, idx) => {
        if (idx === 0) ctx.moveTo(c.x, c.z);
        else ctx.lineTo(c.x, c.z);
      });
      ctx.closePath();

      // Fill style
      if (isDetonated) {
        ctx.fillStyle = 'rgba(239, 68, 68, 0.85)';
      } else if ((gameOver || won) && isMine) {
        ctx.fillStyle = isFlagged ? 'rgba(239, 68, 68, 0.45)' : 'rgba(220, 38, 38, 0.65)';
      } else if (isGoal) {
        ctx.fillStyle = isVisited
          ? 'rgba(251, 191, 36, 0.45)'
          : `rgba(251, 191, 36, ${0.18 + pulse * 0.16})`;
      } else if (isStart) {
        ctx.fillStyle = 'rgba(16, 185, 129, 0.28)';
      } else if (isVisited) {
        ctx.fillStyle = 'rgba(30, 41, 59, 0.92)';
      } else if (isFlagged) {
        ctx.fillStyle = 'rgba(127, 29, 29, 0.65)';
      } else if (isFrontier) {
        ctx.fillStyle = 'rgba(51, 65, 85, 0.48)';
      } else {
        ctx.fillStyle = 'rgba(15, 23, 42, 0.35)';
      }
      ctx.fill();

      // Stroke style
      if (activeHint && activeHint.cell === cell.key) {
        ctx.lineWidth = 2.4;
        ctx.strokeStyle =
          activeHint.type === 'safe'
            ? `rgba(34, 197, 94, ${0.55 + pulse * 0.45})`
            : `rgba(249, 115, 22, ${0.55 + pulse * 0.45})`;
      } else if (isGoal) {
        ctx.lineWidth = 2;
        ctx.strokeStyle = '#fbbf24';
      } else if (isVisited) {
        ctx.lineWidth = 1.2;
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.55)';
      } else if (isFlagged) {
        ctx.lineWidth = 1.4;
        ctx.strokeStyle = '#ef4444';
      } else if (isFrontier) {
        ctx.lineWidth = 1;
        ctx.strokeStyle = 'rgba(148, 163, 184, 0.42)';
      } else {
        ctx.lineWidth = 0.7;
        ctx.strokeStyle = 'rgba(71, 85, 105, 0.22)';
      }
      ctx.stroke();

      // Label inside hex
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const fontSize = Math.max(9, Math.round(scale * 0.92));

      if (isDetonated || ((gameOver || won) && isMine)) {
        ctx.fillStyle = '#fecaca';
        ctx.font = `700 ${fontSize}px system-ui, sans-serif`;
        ctx.fillText('✹', px, py + 0.5);
      } else if (isGoal) {
        ctx.fillStyle = '#fde68a';
        ctx.font = `800 ${fontSize}px system-ui, sans-serif`;
        ctx.fillText('★', px, py + 0.5);
      } else if (isVisited) {
        const clue = board.clues.get(cell.key);
        if (clue === 0) {
          ctx.fillStyle = 'rgba(56, 189, 248, 0.35)';
          ctx.beginPath();
          ctx.arc(px, py, Math.max(1.8, scale * 0.16), 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.fillStyle = CLUE_COLORS[clue] || '#e2e8f0';
          ctx.font = `800 ${fontSize}px system-ui, sans-serif`;
          ctx.fillText(String(clue), px, py + 0.5);
        }
      } else if (isFlagged) {
        ctx.fillStyle = '#fca5a5';
        ctx.font = `800 ${fontSize}px system-ui, sans-serif`;
        ctx.fillText('⚑', px, py + 0.5);
      } else if (isFrontier) {
        ctx.fillStyle = 'rgba(148, 163, 184, 0.55)';
        ctx.font = `600 ${Math.max(8, Math.round(scale * 0.7))}px system-ui, sans-serif`;
        ctx.fillText('?', px, py + 0.5);
      }
    }

    // Draw optimal safe path on Game Over / Victory
    if ((gameOver || won) && board.shortestPath && board.shortestPath.length > 1) {
      ctx.save();
      ctx.beginPath();
      board.shortestPath.forEach((key, idx) => {
        const cell = board.cells.get(key);
        const w = hexToWorld(cell.q, cell.r, 1);
        const px = offsetX + w.x * scale;
        const py = offsetY + w.z * scale;
        if (idx === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      });
      ctx.strokeStyle = won ? 'rgba(52, 211, 153, 0.85)' : 'rgba(251, 191, 36, 0.65)';
      ctx.lineWidth = Math.max(2, scale * 0.16);
      ctx.setLineDash([4, 4]);
      ctx.stroke();
      ctx.restore();
    }

    // Draw player live position (with FOV cone only if yaw is provided)
    const pMapX = offsetX + (playerPos.x / HEX_RADIUS_WORLD) * scale;
    const pMapY = offsetY + (playerPos.z / HEX_RADIUS_WORLD) * scale;

    if (typeof yaw === 'number') {
      const fx = -Math.sin(yaw);
      const fz = -Math.cos(yaw);
      const lookAngle = Math.atan2(fz, fx);

      ctx.save();
      ctx.beginPath();
      ctx.moveTo(pMapX, pMapY);
      ctx.arc(pMapX, pMapY, scale * 1.45, lookAngle - 0.52, lookAngle + 0.52);
      ctx.closePath();
      const coneGrad = ctx.createRadialGradient(pMapX, pMapY, 1, pMapX, pMapY, scale * 1.45);
      coneGrad.addColorStop(0, 'rgba(34, 211, 238, 0.55)');
      coneGrad.addColorStop(1, 'rgba(34, 211, 238, 0.0)');
      ctx.fillStyle = coneGrad;
      ctx.fill();
      ctx.restore();
    } else {
      ctx.beginPath();
      ctx.arc(pMapX, pMapY, Math.max(6, scale * 0.52), 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(34, 211, 238, 0.85)';
      ctx.lineWidth = 2;
      ctx.stroke();
    }

    // Player dot
    ctx.beginPath();
    ctx.arc(pMapX, pMapY, Math.max(3.5, scale * 0.28), 0, Math.PI * 2);
    ctx.fillStyle = '#ffffff';
    ctx.shadowColor = '#22d3ee';
    ctx.shadowBlur = 8;
    ctx.fill();
    ctx.shadowBlur = 0;

    ctx.restore();
  }
}
