// Pointy-top axial hex grid utilities (consistent between 3D XZ world and 2D minimap)

export const HEX_RADIUS_WORLD = 4.2; // circumradius S in meters (also side length of each wall)
export const HEX_APOTHEM_WORLD = (HEX_RADIUS_WORLD * Math.sqrt(3)) / 2; // center-to-wall distance

// 6 axial neighbor directions: 0:E, 1:NE, 2:NW, 3:W, 4:SW, 5:SE
export const HEX_DIRS = [
  { dq: 1, dr: 0, name: 'E', angle: 0 },
  { dq: 1, dr: -1, name: 'NE', angle: -Math.PI / 3 },
  { dq: 0, dr: -1, name: 'NW', angle: (-2 * Math.PI) / 3 },
  { dq: -1, dr: 0, name: 'W', angle: Math.PI },
  { dq: -1, dr: 1, name: 'SW', angle: (2 * Math.PI) / 3 },
  { dq: 0, dr: 1, name: 'SE', angle: Math.PI / 3 },
];

export function hexKey(q, r) {
  return `${q},${r}`;
}

export function parseHexKey(key) {
  const [q, r] = key.split(',').map(Number);
  return { q, r };
}

export function hexDistance(q1, r1, q2, r2) {
  const dq = q1 - q2;
  const dr = r1 - r2;
  return (Math.abs(dq) + Math.abs(dq + dr) + Math.abs(dr)) / 2;
}

export function distanceToExit(cells, cellKey, goalKey) {
  const cur = cells?.get(cellKey);
  const goal = cells?.get(goalKey);
  if (!cur || !goal) return 0;
  return hexDistance(cur.q, cur.r, goal.q, goal.r);
}

export function oppositeDir(dir) {
  return (dir + 3) % 6;
}

export function createHexGrid(radius) {
  const cells = new Map();
  for (let q = -radius; q <= radius; q++) {
    const r1 = Math.max(-radius, -q - radius);
    const r2 = Math.min(radius, -q + radius);
    for (let r = r1; r <= r2; r++) {
      const key = hexKey(q, r);
      cells.set(key, { q, r, key });
    }
  }

  // Precompute neighbor lists and directional neighbor maps
  for (const cell of cells.values()) {
    cell.neighbors = [];
    cell.neighborByDir = new Array(6).fill(null);
    for (let dir = 0; dir < 6; dir++) {
      const nKey = hexKey(cell.q + HEX_DIRS[dir].dq, cell.r + HEX_DIRS[dir].dr);
      if (cells.has(nKey)) {
        cell.neighbors.push(nKey);
        cell.neighborByDir[dir] = nKey;
      }
    }
  }

  return cells;
}

export function hexToWorld(q, r, size = HEX_RADIUS_WORLD) {
  const x = size * Math.sqrt(3) * (q + r / 2);
  const z = size * 1.5 * r;
  return { x, z };
}

export function worldToHex(x, z, size = HEX_RADIUS_WORLD) {
  const qf = ((Math.sqrt(3) / 3) * x - (1 / 3) * z) / size;
  const rf = ((2 / 3) * z) / size;
  const sf = -qf - rf;

  let q = Math.round(qf);
  let r = Math.round(rf);
  const s = Math.round(sf);

  const qDiff = Math.abs(q - qf);
  const rDiff = Math.abs(r - rf);
  const sDiff = Math.abs(s - sf);

  if (qDiff > rDiff && qDiff > sDiff) {
    q = -r - s;
  } else if (rDiff > sDiff) {
    r = -q - s;
  }
  return { q, r, key: hexKey(q, r) };
}

// Returns the 6 corner points of a pointy-top hex around (cx, cz).
// Edge connecting corner[i] and corner[(i+1)%6] has outward normal matching:
// i=0 -> E (dir 0), i=1 -> SE (dir 5), i=2 -> SW (dir 4), i=3 -> W (dir 3), i=4 -> NW (dir 2), i=5 -> NE (dir 1)
export function hexCorners(cx, cz, size = HEX_RADIUS_WORLD) {
  const corners = [];
  for (let i = 0; i < 6; i++) {
    const angle = (Math.PI / 3) * i - Math.PI / 6;
    corners.push({
      x: cx + size * Math.cos(angle),
      z: cz + size * Math.sin(angle),
    });
  }
  return corners;
}

// Outward unit normal in XZ plane for axial direction dir (0..5)
export function dirNormal(dir) {
  const a = HEX_DIRS[dir].angle;
  return { x: Math.cos(a), z: Math.sin(a) };
}

// Canonical key for an undirected edge (doorway) between two hexes
export function edgeKey(k1, k2) {
  return k1 < k2 ? `${k1}|${k2}` : `${k2}|${k1}`;
}

/**
 * Finds the shortest room-to-room path from `fromKey` to `toKey`
 * where every intermediate room is in `visited` (and `toKey` may either be
 * in `visited` or be an unvisited frontier neighbor adjacent to `visited`).
 */
export function shortestExploredPath(cells, visited, fromKey, toKey) {
  if (!cells.has(fromKey) || !cells.has(toKey)) return null;
  if (fromKey === toKey) return [fromKey];

  const queue = [fromKey];
  const prev = new Map([[fromKey, null]]);
  let head = 0;

  while (head < queue.length) {
    const cur = queue[head++];
    const cell = cells.get(cur);
    for (const nKey of cell.neighbors) {
      if (prev.has(nKey)) continue;
      if (nKey === toKey) {
        const path = [toKey];
        let node = cur;
        while (node !== null) {
          path.push(node);
          node = prev.get(node);
        }
        return path.reverse();
      }
      if (visited.has(nKey)) {
        prev.set(nKey, cur);
        queue.push(nKey);
      }
    }
  }

  return null;
}

