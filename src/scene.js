import * as THREE from 'three';
import {
  HEX_RADIUS_WORLD,
  HEX_APOTHEM_WORLD,
  hexToWorld,
  hexCorners,
  dirNormal,
  edgeKey,
} from './hex.js';

export const WALL_HEIGHT = 1.35;
export const LID_HEIGHT = 1.05;
export const WALL_THICKNESS = 0.28;
export const POST_RADIUS = 0.165;
export const EDGE_SPAN = HEX_RADIUS_WORLD - POST_RADIUS * 1.75; // meets corner posts flush -> zero overlap/z-fighting

export const BACKGROUND_THEMES = {
  default: {
    id: 'default',
    label: 'Default',
    bg: '#060a13',
    fog: '#060a13',
    fogDensity: 0.0018,
    hemiSky: '#d8eeff',
    hemiGround: '#131d30',
    rim: '#38bdf8',
    board: {
      wall: '#273954',
      frame: '#334a6b',
      post: '#2e4361',
      floor: '#0d1522',
      roughness: 0.52,
      metalness: 0.42,
      clueBg: '#0d182b',
      lidHidden: ['#141f33', '#0d1525'],
      lidFrontier: ['#233756', '#17263f'],
      qColor: '#7dd3fc',
      qGlow: '#38bdf8',
      rimWall: '#6882a3',
    },
  },
  space: {
    id: 'space',
    label: 'Deep Space',
    bg: '#040712',
    fog: '#040712',
    fogDensity: 0.00085,
    hemiSky: '#dbeafe',
    hemiGround: '#11182f',
    rim: '#60a5fa',
    board: {
      wall: '#1e2954',
      frame: '#2a3970',
      post: '#243163',
      floor: '#090d21',
      roughness: 0.42,
      metalness: 0.58,
      clueBg: '#0b112c',
      lidHidden: ['#141d42', '#0b1029'],
      lidFrontier: ['#213370', '#131f47'],
      qColor: '#93c5fd',
      qGlow: '#60a5fa',
      rimWall: '#6b8ad6',
    },
  },
  indigo: {
    id: 'indigo',
    label: 'Cyber Grid',
    bg: '#080a20',
    fog: '#080a20',
    fogDensity: 0.00105,
    hemiSky: '#e0d7ff',
    hemiGround: '#1a1438',
    rim: '#a78bfa',
    board: {
      wall: '#2d225c',
      frame: '#3d2f7a',
      post: '#35286b',
      floor: '#100b26',
      roughness: 0.36,
      metalness: 0.62,
      clueBg: '#150e33',
      lidHidden: ['#21184a', '#130d2e'],
      lidFrontier: ['#372678', '#21164d'],
      qColor: '#d8b4fe',
      qGlow: '#a855f7',
      rimWall: '#8d70e0',
    },
  },
  emerald: {
    id: 'emerald',
    label: 'Emerald Aurora',
    bg: '#031216',
    fog: '#031216',
    fogDensity: 0.001,
    hemiSky: '#ccfbf1',
    hemiGround: '#0a2626',
    rim: '#34d399',
    board: {
      wall: '#184240',
      frame: '#225956',
      post: '#1d4d4a',
      floor: '#07191a',
      roughness: 0.68,
      metalness: 0.24,
      clueBg: '#082120',
      lidHidden: ['#113332', '#091f1f'],
      lidFrontier: ['#19524d', '#0f3331'],
      qColor: '#6ee7b7',
      qGlow: '#34d399',
      rimWall: '#3b878c',
    },
  },
  volcanic: {
    id: 'volcanic',
    label: 'Volcanic Dusk',
    bg: '#13070b',
    fog: '#13070b',
    fogDensity: 0.00105,
    hemiSky: '#fde68a',
    hemiGround: '#2b1015',
    rim: '#fb923c',
    board: {
      wall: '#452220',
      frame: '#5c2e29',
      post: '#4f2723',
      floor: '#180a0b',
      roughness: 0.86,
      metalness: 0.16,
      clueBg: '#200d0d',
      lidHidden: ['#2e1516', '#1c0b0c'],
      lidFrontier: ['#54231a', '#33130f'],
      qColor: '#fdba74',
      qGlow: '#f97316',
      rimWall: '#ba6d4c',
    },
  },
  arctic: {
    id: 'arctic',
    label: 'Arctic Frost',
    bg: '#0c192b',
    fog: '#0c192b',
    fogDensity: 0.00095,
    hemiSky: '#f0f9ff',
    hemiGround: '#1d324d',
    rim: '#93c5fd',
    board: {
      wall: '#34557a',
      frame: '#456e99',
      post: '#3c618a',
      floor: '#112136',
      roughness: 0.48,
      metalness: 0.32,
      clueBg: '#13263d',
      lidHidden: ['#223d5c', '#162b45'],
      lidFrontier: ['#315b85', '#1f3f61'],
      qColor: '#e0f2fe',
      qGlow: '#38bdf8',
      rimWall: '#8abbe3',
    },
  },
};

function makeSoftGlowTexture(innerColor, midColor) {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const g = ctx.createRadialGradient(128, 128, 4, 128, 128, 124);
  g.addColorStop(0, innerColor);
  g.addColorStop(0.45, midColor);
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// Deterministic hash & ridged fractal noise for rough, rigid, natural low-poly landscapes
function hash2(ix, iz, seed) {
  const n = Math.sin(ix * 127.1 + iz * 311.7 + seed * 74.7) * 43758.5453123;
  return n - Math.floor(n);
}

function valueNoise2D(x, z, seed) {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const fx = x - ix;
  const fz = z - iz;
  const ux = fx * fx * (3 - 2 * fx);
  const uz = fz * fz * (3 - 2 * fz);

  const a = hash2(ix, iz, seed);
  const b = hash2(ix + 1, iz, seed);
  const c = hash2(ix, iz + 1, seed);
  const d = hash2(ix + 1, iz + 1, seed);

  return a + (b - a) * ux + (c - a) * uz + (a - b - c + d) * ux * uz;
}

function ridgedNoise2D(x, z, seed, octaves = 3) {
  let sum = 0;
  let amp = 0.55;
  let freq = 1;
  let norm = 0;
  for (let o = 0; o < octaves; o++) {
    const n = valueNoise2D(x * freq, z * freq, seed + o * 19.3);
    const ridge = 1 - Math.abs(n * 2 - 1);
    sum += ridge * ridge * amp;
    norm += amp;
    freq *= 2.13;
    amp *= 0.48;
  }
  return sum / norm;
}

function makeSkyDomeMesh(stops, radius = 640) {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  const grad = ctx.createLinearGradient(0, 0, 0, 512);
  for (const [offset, color] of stops) {
    grad.addColorStop(offset, color);
  }
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 512);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const geo = new THREE.SphereGeometry(radius, 24, 18);
  const mat = new THREE.MeshBasicMaterial({
    map: tex,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
  });
  return new THREE.Mesh(geo, mat);
}

function makeAuroraCurtainTexture(c1, c2) {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, 256, 256);

  // Vertical streaky bands for organic aurora curtains
  for (let i = 0; i < 42; i++) {
    const x = (i / 42) * 256;
    const w = 6 + (i % 4) * 5;
    const g = ctx.createLinearGradient(0, 256, 0, 0);
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(0.22, i % 2 === 0 ? c1 : c2);
    g.addColorStop(0.62, i % 3 === 0 ? c2 : c1);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(x, 0, w, 256);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Builds a rough, rigid, flat-shaded low-poly landscape spanning far beneath the honeycomb
 * and all the way to the horizon in every direction, with per-vertex color variation.
 */
function createRoughTerrainMesh({
  size = 860,
  segments = 60,
  seed = 1,
  heightFn,
  colorFn,
  roughness = 0.92,
  metalness = 0.08,
  emissive = '#000000',
  emissiveIntensity = 0,
}) {
  const baseGeo = new THREE.PlaneGeometry(size, size, segments, segments);
  baseGeo.rotateX(-Math.PI / 2);

  const posAttr = baseGeo.attributes.position;
  const cellStep = size / segments;

  for (let i = 0; i < posAttr.count; i++) {
    let x = posAttr.getX(i);
    let z = posAttr.getZ(i);

    // Subtle deterministic XZ jitter on interior vertices breaks grid regularity -> more natural rough rock!
    if (Math.abs(x) < size * 0.48 && Math.abs(z) < size * 0.48) {
      const jx = (hash2(Math.round(x), Math.round(z), seed + 3.1) - 0.5) * cellStep * 0.48;
      const jz = (hash2(Math.round(x), Math.round(z), seed + 9.7) - 0.5) * cellStep * 0.48;
      x += jx;
      z += jz;
    }

    const dist = Math.hypot(x, z);
    const y = heightFn(x, z, dist);
    posAttr.setXYZ(i, x, y, z);
  }

  // Convert to non-indexed so every triangle facet has razor-sharp rigid flat normals!
  const geo = baseGeo.toNonIndexed();
  baseGeo.dispose();
  geo.computeVertexNormals();

  const p = geo.attributes.position;
  const colors = new Float32Array(p.count * 3);
  const tmpColor = new THREE.Color();

  // Color per triangle face so facets look crisp and chiseled (not smooth-interpolated)
  for (let i = 0; i < p.count; i += 3) {
    const cx = (p.getX(i) + p.getX(i + 1) + p.getX(i + 2)) / 3;
    const cy = (p.getY(i) + p.getY(i + 1) + p.getY(i + 2)) / 3;
    const cz = (p.getZ(i) + p.getZ(i + 1) + p.getZ(i + 2)) / 3;
    const cDist = Math.hypot(cx, cz);
    colorFn(cx, cy, cz, cDist, tmpColor);
    for (let k = 0; k < 3; k++) {
      colors[(i + k) * 3] = tmpColor.r;
      colors[(i + k) * 3 + 1] = tmpColor.g;
      colors[(i + k) * 3 + 2] = tmpColor.b;
    }
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

  const mat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    flatShading: true,
    roughness,
    metalness,
    emissive,
    emissiveIntensity,
  });

  return new THREE.Mesh(geo, mat);
}

/**
 * Rough, faceted, craggy 3D rock / asteroid / irregular low-poly planet (never a smooth sphere!).
 */
function createCraggyRockGeometry(radius, detail = 1, jitter = 0.28, seed = 1) {
  const base = new THREE.IcosahedronGeometry(radius, detail);
  const pos = base.attributes.position;
  const v = new THREE.Vector3();

  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const dir = v.clone().normalize();
    // Deterministic 3D ridged displacement based on direction -> seamless closed faceted rock
    const n1 = Math.sin(dir.x * 4.3 + seed * 1.7) * Math.cos(dir.y * 5.1 - seed * 0.9) * Math.sin(dir.z * 4.7 + seed * 2.3);
    const n2 = Math.cos(dir.x * 9.2 - dir.z * 7.8 + seed * 3.1) * Math.sin(dir.y * 8.4 + seed);
    const scale = 1 + (n1 * 0.65 + n2 * 0.35) * jitter;
    v.multiplyScalar(scale);
    pos.setXYZ(i, v.x, v.y, v.z);
  }

  const geo = base.toNonIndexed();
  base.dispose();
  geo.computeVertexNormals();
  return geo;
}

/**
 * Jagged, crooked, rough mountain crag / volcanic peak / glacial iceberg spire (not a smooth cone!).
 */
function createJaggedPeakGeometry(baseRadius, height, radialSegs = 7, heightSegs = 5, seed = 1) {
  const base = new THREE.CylinderGeometry(baseRadius * 0.08, baseRadius, height, radialSegs, heightSegs, false);
  const pos = base.attributes.position;

  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);
    const t = (y + height / 2) / height; // 0 at base, 1 at tip
    const ang = Math.atan2(z, x);
    const r = Math.hypot(x, z);

    // Jagged ridge displacement + slight natural lean
    const n = Math.sin(ang * 3 + seed * 2.1 + t * 4.2) * 0.26 + Math.cos(ang * 5 - seed * 1.3 - t * 3.1) * 0.16;
    const radScale = 1 + n * (1 - t * 0.35);
    const leanX = Math.sin(seed * 4.7) * t * baseRadius * 0.32;
    const leanZ = Math.cos(seed * 3.9) * t * baseRadius * 0.32;

    if (r > 0.001) {
      x = x * radScale + leanX;
      z = z * radScale + leanZ;
    } else {
      x += leanX;
      z += leanZ;
    }
    if (t > 0.05 && t < 0.95) {
      y += Math.sin(ang * 2 + seed) * height * 0.035;
    }
    pos.setXYZ(i, x, y, z);
  }

  const geo = base.toNonIndexed();
  base.dispose();
  geo.computeVertexNormals();
  return geo;
}

const CLUE_COLORS = {
  0: '#22d3ee',
  1: '#38bdf8',
  2: '#34d399',
  3: '#facc15',
  4: '#a78bfa',
  5: '#fb923c',
  6: '#e879f9',
};

/**
 * Exact pointy-top hexagon mesh in XZ plane with upward (+Y) normals and centered [0..1] UVs.
 * Never uses a square bounding quad, so neighboring rooms never suffer depth/alpha conflicts.
 */
function createHexDiskGeometry(radius) {
  const positions = [0, 0, 0];
  const normals = [0, 1, 0];
  const uvs = [0.5, 0.5];

  const corners = hexCorners(0, 0, radius);
  for (const c of corners) {
    positions.push(c.x, 0, c.z);
    normals.push(0, 1, 0);
    uvs.push(0.5 + c.x / (2 * radius), 0.5 - c.z / (2 * radius));
  }

  const indices = [];
  for (let i = 0; i < 6; i++) {
    const cur = i + 1;
    const next = ((i + 1) % 6) + 1;
    // Counter-clockwise when viewed from +Y -> +Y upward normal
    indices.push(0, next, cur);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  return geo;
}

/**
 * Crisp 3D flat hexagonal border ring in XZ plane (consistent thickness from all camera angles).
 */
function createHexRingGeometry(innerR, outerR) {
  const inner = hexCorners(0, 0, innerR);
  const outer = hexCorners(0, 0, outerR);
  const positions = [];
  const normals = [];
  const indices = [];

  for (let i = 0; i < 6; i++) {
    positions.push(inner[i].x, 0, inner[i].z);
    normals.push(0, 1, 0);
  }
  for (let i = 0; i < 6; i++) {
    positions.push(outer[i].x, 0, outer[i].z);
    normals.push(0, 1, 0);
  }

  for (let i = 0; i < 6; i++) {
    const ni = (i + 1) % 6;
    const i0 = i;
    const i1 = ni;
    const o0 = i + 6;
    const o1 = ni + 6;
    indices.push(i0, i1, o1);
    indices.push(i0, o1, o0);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setIndex(indices);
  return geo;
}

function makeFloatingClueTexture(numberText, color) {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, size, size);

  const cx = size / 2;
  const cy = size / 2;

  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, 98, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(7, 13, 28, 0.92)';
  ctx.fill();
  ctx.lineWidth = 14;
  ctx.strokeStyle = color;
  ctx.shadowColor = color;
  ctx.shadowBlur = 22;
  ctx.stroke();
  ctx.restore();

  ctx.fillStyle = color;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '900 132px "Segoe UI", system-ui, sans-serif';
  ctx.shadowColor = 'rgba(0,0,0,0.85)';
  ctx.shadowBlur = 12;
  ctx.fillText(String(numberText), cx, cy + 5);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeEndpointMarkerTexture(label, accentColor, bgColor) {
  const w = 384;
  const h = 152;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, w, h);

  const pad = 16;
  const r = 34;
  const x = pad;
  const y = pad;
  const rw = w - pad * 2;
  const rh = h - pad * 2;

  ctx.save();
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + rw - r, y);
  ctx.quadraticCurveTo(x + rw, y, x + rw, y + r);
  ctx.lineTo(x + rw, y + rh - r);
  ctx.quadraticCurveTo(x + rw, y + rh, x + rw - r, y + rh);
  ctx.lineTo(x + r, y + rh);
  ctx.quadraticCurveTo(x, y + rh, x, y + rh - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();

  ctx.fillStyle = bgColor;
  ctx.fill();
  ctx.lineWidth = 10;
  ctx.strokeStyle = accentColor;
  ctx.shadowColor = accentColor;
  ctx.shadowBlur = 18;
  ctx.stroke();
  ctx.restore();

  ctx.fillStyle = accentColor;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '900 72px "Segoe UI", system-ui, sans-serif';
  ctx.shadowColor = 'rgba(0,0,0,0.85)';
  ctx.shadowBlur = 10;
  ctx.fillText(label, w / 2, h / 2 + 4);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeIdentityTagTexture(label, accentColor, { isYou = false } = {}) {
  const w = 448;
  const h = 128;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, w, h);

  const pad = 14;
  const r = 46;
  const x = pad;
  const y = pad;
  const rw = w - pad * 2;
  const rh = h - pad * 2;

  ctx.save();
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + rw - r, y);
  ctx.quadraticCurveTo(x + rw, y, x + rw, y + r);
  ctx.lineTo(x + rw, y + rh - r);
  ctx.quadraticCurveTo(x + rw, y + rh, x + rw - r, y + rh);
  ctx.lineTo(x + r, y + rh);
  ctx.quadraticCurveTo(x, y + rh, x, y + rh - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();

  ctx.fillStyle = isYou ? 'rgba(6, 28, 44, 0.95)' : 'rgba(11, 17, 32, 0.94)';
  ctx.fill();
  ctx.lineWidth = isYou ? 11 : 9;
  ctx.strokeStyle = accentColor || '#38bdf8';
  ctx.shadowColor = accentColor || '#38bdf8';
  ctx.shadowBlur = 16;
  ctx.stroke();
  ctx.restore();

  // Crisp colored indicator dot on left
  ctx.save();
  ctx.beginPath();
  ctx.arc(x + 48, h / 2, 18, 0, Math.PI * 2);
  ctx.fillStyle = accentColor || '#38bdf8';
  ctx.shadowColor = accentColor || '#38bdf8';
  ctx.shadowBlur = 12;
  ctx.fill();
  ctx.restore();

  ctx.fillStyle = isYou ? '#f8fafc' : '#f1f5f9';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const fontSize = label.length > 10 ? 44 : 50;
  ctx.font = `900 ${fontSize}px "Segoe UI", system-ui, sans-serif`;
  ctx.shadowColor = 'rgba(0,0,0,0.85)';
  ctx.shadowBlur = 8;
  ctx.fillText(label, w / 2 + 18, h / 2 + 3);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeHexFloorTexture(
  text,
  subtext,
  accentColor,
  _bgStyle = '#0c1526',
  { sideOffset = false } = {}
) {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  // Transparent background with no inner hexagon border/fill — text sits cleanly directly on the room floor
  ctx.clearRect(0, 0, size, size);
  const cx = size / 2;
  const cy = size / 2;

  if (text) {
    ctx.save();
    ctx.fillStyle = accentColor;
    ctx.shadowColor = accentColor;
    ctx.shadowBlur = sideOffset ? 10 : 16;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    if (sideOffset) {
      // Smaller clue tucked cleanly inside the left side of the hex so the larger player in the middle never blocks it
      ctx.font = '900 118px "Segoe UI", system-ui, sans-serif';
      ctx.fillText(text, cx - 140, cy + 4);
    } else {
      const mainSize = text.length > 2 ? 108 : 235;
      ctx.font = `900 ${mainSize}px "Segoe UI", system-ui, sans-serif`;
      ctx.fillText(text, cx, subtext ? cy - 22 : cy + 6);
    }
    ctx.restore();
  }

  if (subtext) {
    ctx.save();
    ctx.fillStyle = '#e2e8f0';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '800 42px "Segoe UI", system-ui, sans-serif';
    ctx.fillText(subtext, cx, cy + 124);
    ctx.restore();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function makeLidTexture(mode, boardStyle = BACKGROUND_THEMES.default.board) {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  ctx.clearRect(0, 0, size, size);
  const cx = size / 2;
  const cy = size / 2;
  const rad = 252;

  ctx.save();
  ctx.beginPath();
  for (let i = 0; i < 6; i++) {
    const a = (Math.PI / 3) * i - Math.PI / 6;
    const x = cx + rad * Math.cos(a);
    const y = cy + rad * Math.sin(a);
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();

  const grad = ctx.createRadialGradient(cx, cy, 18, cx, cy, rad);
  if (mode === 'frontier') {
    grad.addColorStop(0, boardStyle.lidFrontier[0]);
    grad.addColorStop(1, boardStyle.lidFrontier[1]);
  } else if (mode === 'flagged') {
    grad.addColorStop(0, '#4c1622');
    grad.addColorStop(1, '#260a12');
  } else {
    grad.addColorStop(0, boardStyle.lidHidden[0]);
    grad.addColorStop(1, boardStyle.lidHidden[1]);
  }
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.clip();

  if (mode === 'flagged') {
    ctx.strokeStyle = 'rgba(239, 68, 68, 0.28)';
    ctx.lineWidth = 22;
    for (let x = -size; x < size * 2; x += 64) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x - 220, size);
      ctx.stroke();
    }
  }

  // No inner hexagon outline on ?, unseen, or flagged lids — the 3D walls cleanly frame every room!
  if (mode === 'frontier') {
    ctx.beginPath();
    ctx.arc(cx, cy, 80, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(7, 12, 24, 0.72)';
    ctx.fill();
    ctx.lineWidth = 7;
    ctx.strokeStyle = boardStyle.qColor;
    ctx.shadowColor = boardStyle.qGlow;
    ctx.shadowBlur = 16;
    ctx.stroke();

    ctx.fillStyle = boardStyle.qColor;
    ctx.font = '800 96px "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('?', cx, cy + 4);
  }

  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function vertexKey(x, z) {
  return `${Math.round(x * 100)},${Math.round(z * 100)}`;
}

export class HoneycombScene {
  constructor(container) {
    this.container = container;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#060a13');
    this.scene.fog = new THREE.FogExp2('#060a13', 0.002);

    this.camera = new THREE.PerspectiveCamera(
      46,
      container.clientWidth / Math.max(1, container.clientHeight),
      0.5,
      1400
    );

    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(container.clientWidth, container.clientHeight);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.18;
    container.appendChild(this.renderer.domElement);

    // Studio overhead lighting (stored so background themes can re-tint cleanly)
    this.hemiLight = new THREE.HemisphereLight('#d8eeff', '#131d30', 1.25);
    this.scene.add(this.hemiLight);

    const keyLight = new THREE.DirectionalLight('#e2f2ff', 1.15);
    keyLight.position.set(22, 48, 28);
    this.scene.add(keyLight);

    this.rimLight = new THREE.DirectionalLight('#38bdf8', 0.55);
    this.rimLight.position.set(-28, 30, -24);
    this.scene.add(this.rimLight);

    // Rich themed 3D background container (lazily built & cached per theme; Default stays clean!)
    this.bgRoot = new THREE.Group();
    this.scene.add(this.bgRoot);
    this.bgThemeGroups = new Map();
    this.activeThemeId = 'default';

    this.characterLight = new THREE.PointLight('#f8fafc', 7.2, 12, 1.4);
    this.scene.add(this.characterLight);

    this.fxLight = new THREE.PointLight('#ef4444', 0, 28, 1.2);
    this.scene.add(this.fxLight);

    // Lazily cached per-theme board texture packs (floor badges + vault lids match active theme!)
    this.themeTexturePacks = new Map();
    this._lastSyncState = null;
    const defaultPack = this._getThemeTexturePack('default');
    this.floorTextures = defaultPack.floorTextures;
    this.lidTextures = defaultPack.lidTextures;

    // Shared architectural materials (dynamically re-styled when background style changes!)
    const defBoard = BACKGROUND_THEMES.default.board;
    this.matWall = new THREE.MeshStandardMaterial({
      color: defBoard.wall,
      roughness: defBoard.roughness,
      metalness: defBoard.metalness,
    });
    this.matFrame = new THREE.MeshStandardMaterial({
      color: defBoard.frame,
      roughness: Math.max(0.2, defBoard.roughness - 0.08),
      metalness: Math.min(0.8, defBoard.metalness + 0.08),
    });
    this.matPost = new THREE.MeshStandardMaterial({
      color: defBoard.post,
      roughness: Math.max(0.2, defBoard.roughness - 0.06),
      metalness: Math.min(0.8, defBoard.metalness + 0.08),
    });
    this.matFloor = new THREE.MeshStandardMaterial({
      color: defBoard.floor,
      roughness: 0.74,
      metalness: 0.22,
    });

    this.boardGroup = new THREE.Group();
    this.scene.add(this.boardGroup);

    // Camera parameters (starts in 45° rotating 3D showcase at Start menu; bird's-eye during gameplay)
    this.camTarget = new THREE.Vector3(0, 0, 0);
    this.camTargetDesired = new THREE.Vector3(0, 0, 0);
    this.camAzimuth = 0.45;
    this.camAzimuthDesired = 0;
    this.camPolar = Math.PI / 4;
    this.camPolarDesired = 0.08;
    this.camDistance = 98;
    this.camDistanceDesired = 98;
    this.defaultCamDistance = 98;
    this.menuShowcaseActive = true;
    this._cameraTransitioning = false;

    this.rooms = new Map();
    this.interiorEdges = [];
    this.outerEdges = [];
    this.cornerPosts = new Map();
    this.pickMeshes = [];
    this.explosionParticles = [];
    this.teleportRings = [];
    this.shakeTime = 0;
    this.shakeIntensity = 0;

    // Floating overhead clue textures (1..6) so standing on a numbered hex shows the clue cleanly ABOVE the player!
    this.floatingClueTextures = new Map();
    for (let n = 1; n <= 6; n++) {
      this.floatingClueTextures.set(n, makeFloatingClueTexture(String(n), CLUE_COLORS[n]));
    }
    this.startMarkerTex = makeEndpointMarkerTexture('START', '#34d399', 'rgba(5, 36, 28, 0.94)');
    this.exitMarkerTex = makeEndpointMarkerTexture('EXIT', '#fbbf24', 'rgba(42, 27, 4, 0.94)');
    this.startMarkerSprite = null;
    this.exitMarkerSprite = null;

    this.playerClueSprite = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: this.floatingClueTextures.get(1),
        transparent: true,
        depthTest: false,
        depthWrite: false,
      })
    );
    this.playerClueSprite.scale.set(3.5, 3.5, 1);
    this.playerClueSprite.position.set(0, 7.3, 0);
    this.playerClueSprite.renderOrder = 12;
    this.playerClueSprite.visible = false;

    this.playerIdentitySprite = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: makeIdentityTagTexture('YOU', '#0ea5e9', { isYou: true }),
        transparent: true,
        depthTest: false,
        depthWrite: false,
      })
    );
    this.playerIdentitySprite.scale.set(6.4, 1.85, 1);
    this.playerIdentitySprite.position.set(0, 7.6, 0);
    this.playerIdentitySprite.renderOrder = 13;
    this.playerIdentitySprite.visible = false;

    this.hoveredKey = null;
    this.hoverRing = null;
    this.character = this._createCharacterPiece({
      jacketColor: '#0ea5e9',
      skinColor: '#f5cba7',
      hairColor: '#1e293b',
      themeId: this.activeThemeId,
    });
    this.character.add(this.playerClueSprite, this.playerIdentitySprite);
    this.characterPos = new THREE.Vector3(0, 0, 0);
    this.characterJumpHeight = 0;
    this.characterYaw = Math.PI / 2;

    // Rival character for Multiplayer & VS AI Race mode
    this.rivalCharacter = this._createCharacterPiece({
      jacketColor: '#f43f5e',
      skinColor: '#f5cba7',
      hairColor: '#1e293b',
      themeId: this.activeThemeId,
    });
    this.rivalCharacter.visible = false;
    this.rivalPos = new THREE.Vector3(0, 0, 0);
    this.rivalJumpHeight = 0;
    this.rivalYaw = Math.PI / 2;

    // Live visible multiplayer remote player pieces (used in Crossfire Duel mode, up to 5 opponents!)
    this.remotePlayers = new Map();

    this.raycaster = new THREE.Raycaster();
    this._ndc = new THREE.Vector2();

    this._onResize = () => this.resize();
    window.addEventListener('resize', this._onResize);
    window.addEventListener('orientationchange', this._onResize);
    window.addEventListener('pageshow', this._onResize);
    if (window.visualViewport) {
      window.visualViewport.addEventListener('resize', this._onResize);
    }
    // Re-fit after iOS Standalone PWA finishes expanding to full screen height
    setTimeout(() => this.resize(), 180);
  }

  _buildBackgroundThemeGroup(themeId) {
    const group = new THREE.Group();
    const animators = [];

    if (themeId === 'space') {
      // 1. Full 360° deep-space gradient sky dome (covers zenith, horizon, AND nadir below the game!)
      group.add(
        makeSkyDomeMesh([
          [0.0, '#02040a'],
          [0.32, '#060c1f'],
          [0.5, '#0c1530'],
          [0.68, '#070c1c'],
          [1.0, '#03050d'],
        ])
      );

      // 2. Full-sphere 360° starfield (uniformly covers ALL heights from -420 to +420 & underneath!)
      const starCount = 1500;
      const pos = new Float32Array(starCount * 3);
      const col = new Float32Array(starCount * 3);
      const palette = [
        new THREE.Color('#ffffff'),
        new THREE.Color('#93c5fd'),
        new THREE.Color('#c4b5fd'),
        new THREE.Color('#fde68a'),
        new THREE.Color('#67e8f9'),
      ];
      for (let i = 0; i < starCount; i++) {
        // Uniform random direction on sphere -> zero poles/height cutoff!
        const u = Math.random() * 2 - 1;
        const theta = Math.random() * Math.PI * 2;
        const sqrtOneMinusU2 = Math.sqrt(Math.max(0, 1 - u * u));
        const r = 165 + Math.random() * 340;
        pos[i * 3] = r * sqrtOneMinusU2 * Math.cos(theta);
        pos[i * 3 + 1] = r * u;
        pos[i * 3 + 2] = r * sqrtOneMinusU2 * Math.sin(theta);
        const c = palette[i % palette.length];
        col[i * 3] = c.r;
        col[i * 3 + 1] = c.g;
        col[i * 3 + 2] = c.b;
      }
      const starGeo = new THREE.BufferGeometry();
      starGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      starGeo.setAttribute('color', new THREE.BufferAttribute(col, 3));
      const stars = new THREE.Points(
        starGeo,
        new THREE.PointsMaterial({
          size: 2.1,
          vertexColors: true,
          transparent: true,
          opacity: 0.9,
          depthWrite: false,
          fog: false,
        })
      );
      group.add(stars);

      // 3. Rough fractured asteroid-cratered planetary floor far below the honeycomb (fills view under the board!)
      const lunarFloor = createRoughTerrainMesh({
        size: 880,
        segments: 56,
        seed: 11,
        roughness: 0.95,
        metalness: 0.08,
        heightFn: (x, z, dist) => {
          const n = ridgedNoise2D(x * 0.014, z * 0.014, 11, 3);
          const crater = valueNoise2D(x * 0.032, z * 0.032, 23);
          const outerRise = Math.max(0, (dist - 105) * 0.14);
          return -58 + n * 14 - crater * 5 + outerRise * (0.4 + n * 0.9);
        },
        colorFn: (_x, y, _z, _d, out) => {
          const t = THREE.MathUtils.clamp((y + 64) / 38, 0, 1);
          out.setRGB(0.06 + t * 0.1, 0.08 + t * 0.12, 0.16 + t * 0.18);
        },
      });
      group.add(lunarFloor);

      // 4. Cosmic nebula clouds distributed around & far below/above (outside safe board zone)
      const nebTexBlue = makeSoftGlowTexture('rgba(56,189,248,0.28)', 'rgba(37,99,235,0.10)');
      const nebTexPurple = makeSoftGlowTexture('rgba(168,85,247,0.26)', 'rgba(109,40,217,0.09)');
      const nebTexPink = makeSoftGlowTexture('rgba(244,114,182,0.20)', 'rgba(190,24,93,0.08)');
      const nebSpecs = [
        { x: -130, y: -42, z: -95, s: 190, tex: nebTexBlue, rx: -Math.PI / 2 },
        { x: 145, y: -46, z: 85, s: 210, tex: nebTexPurple, rx: -Math.PI / 2 },
        { x: 0, y: -50, z: 0, s: 240, tex: nebTexBlue, rx: -Math.PI / 2 },
        { x: -170, y: 65, z: -160, s: 220, tex: nebTexPurple, rx: 0 },
        { x: 185, y: 85, z: 140, s: 210, tex: nebTexPink, rx: 0 },
        { x: -155, y: 90, z: 165, s: 195, tex: nebTexBlue, rx: 0 },
      ];
      const nebGeo = new THREE.PlaneGeometry(1, 1);
      for (const n of nebSpecs) {
        const mesh = new THREE.Mesh(
          nebGeo,
          new THREE.MeshBasicMaterial({
            map: n.tex,
            transparent: true,
            depthWrite: false,
            side: THREE.DoubleSide,
            fog: false,
          })
        );
        mesh.position.set(n.x, n.y, n.z);
        if (n.rx !== 0) {
          mesh.rotation.x = n.rx;
        } else {
          mesh.lookAt(0, n.y * 0.4, 0);
        }
        mesh.scale.set(n.s, n.s, 1);
        group.add(mesh);
      }

      // 5. Rough craggy faceted planets + jagged tumbling asteroid belt (strictly outside r >= 105!)
      const planetOrbit = new THREE.Group();
      const p1 = new THREE.Group();
      const p1Body = new THREE.Mesh(
        createCraggyRockGeometry(12.5, 2, 0.2, 4.2),
        new THREE.MeshStandardMaterial({
          color: '#3b82f6',
          emissive: '#0c4a6e',
          emissiveIntensity: 0.4,
          roughness: 0.92,
          flatShading: true,
        })
      );
      // Ring made of rough jagged asteroid chunks instead of a smooth flat ring!
      const shardGeo = createCraggyRockGeometry(1.15, 0, 0.42, 7.1);
      const shardMat = new THREE.MeshStandardMaterial({
        color: '#93c5fd',
        roughness: 0.9,
        flatShading: true,
      });
      const ringGroup = new THREE.Group();
      for (let i = 0; i < 34; i++) {
        const a = (i / 34) * Math.PI * 2;
        const rr = 17.5 + (i % 4) * 1.6;
        const s = new THREE.Mesh(shardGeo, shardMat);
        s.position.set(Math.cos(a) * rr, (hash2(i, 3, 9) - 0.5) * 1.4, Math.sin(a) * rr);
        s.scale.setScalar(0.55 + hash2(i, 7, 2) * 0.95);
        s.rotation.set(i * 0.8, i * 1.3, i * 0.5);
        ringGroup.add(s);
      }
      ringGroup.rotation.x = 0.48;
      ringGroup.rotation.z = 0.28;
      p1.add(p1Body, ringGroup);
      p1.position.set(-148, 28, -112);
      planetOrbit.add(p1);

      const p2 = new THREE.Mesh(
        createCraggyRockGeometry(8.5, 2, 0.25, 8.6),
        new THREE.MeshStandardMaterial({
          color: '#a855f7',
          emissive: '#3b0764',
          emissiveIntensity: 0.45,
          roughness: 0.94,
          flatShading: true,
        })
      );
      p2.position.set(158, 42, 108);
      planetOrbit.add(p2);

      // Outer 3D craggy asteroid field spanning from below (-42) to high sky (+135) outside r >= 105
      const asteroids = [];
      const rockGeos = [
        createCraggyRockGeometry(3.4, 1, 0.38, 1.3),
        createCraggyRockGeometry(2.6, 0, 0.42, 5.7),
        createCraggyRockGeometry(4.2, 1, 0.34, 9.2),
      ];
      const rockMat = new THREE.MeshStandardMaterial({
        color: '#475569',
        emissive: '#0f172a',
        roughness: 0.96,
        flatShading: true,
      });
      for (let i = 0; i < 42; i++) {
        const a = (i / 42) * Math.PI * 2 + hash2(i, 1, 5) * 0.35;
        const r = 108 + hash2(i, 2, 5) * 155;
        const y = -42 + hash2(i, 3, 5) * 175;
        const mesh = new THREE.Mesh(rockGeos[i % rockGeos.length], rockMat);
        mesh.position.set(Math.cos(a) * r, y, Math.sin(a) * r);
        mesh.scale.set(
          0.7 + hash2(i, 4, 5) * 1.1,
          0.6 + hash2(i, 5, 5) * 0.9,
          0.7 + hash2(i, 6, 5) * 1.1
        );
        mesh.rotation.set(i * 0.7, i * 1.1, i * 0.4);
        planetOrbit.add(mesh);
        asteroids.push({ mesh, rx: 0.08 + (i % 4) * 0.04, ry: 0.1 + (i % 3) * 0.05 });
      }
      group.add(planetOrbit);

      animators.push((dt) => {
        stars.rotation.y += dt * 0.005;
        planetOrbit.rotation.y += dt * 0.016;
        p1Body.rotation.y += dt * 0.12;
        p2.rotation.y -= dt * 0.1;
        for (const a of asteroids) {
          a.mesh.rotation.x += dt * a.rx;
          a.mesh.rotation.y += dt * a.ry;
        }
      });
    } else if (themeId === 'indigo') {
      // Cyber Grid: full-sky violet/indigo dome + stepped rough angular digital canyon floor + jagged neon wireframe ridges + high-altitude data polyhedra
      group.add(
        makeSkyDomeMesh([
          [0.0, '#040514'],
          [0.34, '#0c0e2e'],
          [0.5, '#1d144a'],
          [0.66, '#0b0c26'],
          [1.0, '#040512'],
        ])
      );

      // Rough stepped/quantized rigid dark basalt cyber canyon extending directly under the board and out to r = 440
      const cyberHeight = (x, z, dist) => {
        const n = ridgedNoise2D(x * 0.013, z * 0.013, 31, 3);
        const outer = THREE.MathUtils.clamp((dist - 88) / 210, 0, 1);
        const raw = -40 + n * 11 + outer * outer * 64 * (0.45 + n * 0.85);
        // Quantize slightly for rigid angular digital canyon terraces
        return Math.round(raw / 3.5) * 3.5;
      };
      const cyberTerrain = createRoughTerrainMesh({
        size: 880,
        segments: 60,
        seed: 31,
        roughness: 0.88,
        metalness: 0.25,
        heightFn: cyberHeight,
        colorFn: (_x, y, _z, dist, out) => {
          const ridge = THREE.MathUtils.clamp((y + 38) / 55, 0, 1);
          const edgeTint = dist > 95 ? ridge * 0.22 : 0;
          out.setRGB(0.06 + ridge * 0.14 + edgeTint * 0.35, 0.05 + ridge * 0.08, 0.16 + ridge * 0.28);
        },
      });
      group.add(cyberTerrain);

      // Crisp glowing wireframe grid hugging the stepped cyber canyon floor
      const wireOverlay = new THREE.Mesh(
        cyberTerrain.geometry,
        new THREE.MeshBasicMaterial({
          color: '#6366f1',
          wireframe: true,
          transparent: true,
          opacity: 0.26,
        })
      );
      wireOverlay.position.y = 0.25;
      group.add(wireOverlay);

      // Jagged angular crystal monolith spires solidly rooted into the outer canyon (strictly r >= 102)
      const monoMat = new THREE.MeshStandardMaterial({
        color: '#25215c',
        emissive: '#4c1d95',
        emissiveIntensity: 0.38,
        roughness: 0.82,
        metalness: 0.3,
        flatShading: true,
      });
      const monoWireMat = new THREE.MeshBasicMaterial({
        color: '#38bdf8',
        wireframe: true,
        transparent: true,
        opacity: 0.42,
      });
      for (let i = 0; i < 20; i++) {
        const a = (i / 20) * Math.PI * 2 + 0.14;
        const r = 104 + (i % 4) * 32;
        const px = Math.cos(a) * r;
        const pz = Math.sin(a) * r;
        const groundY = cyberHeight(px, pz, r);
        const h = 48 + (i % 5) * 18;
        const geo = createJaggedPeakGeometry(8.5 + (i % 3) * 3.2, h, 5, 4, 40 + i * 2.3);
        const spire = new THREE.Mesh(geo, monoMat);
        spire.position.set(px, groundY - 16 + h * 0.5, pz);
        group.add(spire);
        if (i % 2 === 0) {
          const wire = new THREE.Mesh(geo, monoWireMat);
          wire.position.copy(spire.position);
          wire.scale.setScalar(1.015);
          group.add(wire);
        }
      }

      // High-altitude tumbling faceted data polyhedra across the full height (-30 to +195, strictly r >= 98)
      const shards = [];
      const shardGeo = new THREE.OctahedronGeometry(2.1, 0);
      for (let i = 0; i < 64; i++) {
        const a = (i / 64) * Math.PI * 2 + hash2(i, 2, 19) * 0.35;
        const r = 98 + hash2(i, 4, 19) * 165;
        const mesh = new THREE.Mesh(
          shardGeo,
          new THREE.MeshBasicMaterial({
            color: i % 2 === 0 ? '#a78bfa' : '#22d3ee',
            transparent: true,
            opacity: 0.5,
            wireframe: i % 2 === 0,
          })
        );
        mesh.position.set(Math.cos(a) * r, -30 + hash2(i, 6, 19) * 225, Math.sin(a) * r);
        mesh.scale.setScalar(0.65 + (i % 3) * 0.45);
        group.add(mesh);
        shards.push({ mesh, speed: 1.2 + (i % 5) * 0.45 });
      }

      animators.push((dt) => {
        for (const s of shards) {
          s.mesh.position.y += dt * s.speed;
          s.mesh.rotation.x += dt * 0.45;
          s.mesh.rotation.y += dt * 0.65;
          if (s.mesh.position.y > 195) s.mesh.position.y = -32;
        }
      });
    } else if (themeId === 'emerald') {
      // Emerald Aurora: full-sky polar night dome + rough faceted fjord/mountain terrain below & around + towering folded aurora curtains + outer fireflies
      group.add(
        makeSkyDomeMesh([
          [0.0, '#010a0d'],
          [0.28, '#041d21'],
          [0.48, '#0a3330'],
          [0.64, '#04181b'],
          [1.0, '#020b0e'],
        ])
      );

      // Rough craggy jade/slate fjord valley floor directly below the honeycomb rising into jagged mountains outside r > 86
      const fjordHeight = (x, z, dist) => {
        const n = ridgedNoise2D(x * 0.015, z * 0.015, 55, 3);
        const fine = valueNoise2D(x * 0.045, z * 0.045, 71);
        const outer = THREE.MathUtils.clamp((dist - 84) / 210, 0, 1);
        const basin = outer * outer * 68;
        return -40 + n * 10 + fine * 3.5 + basin * (0.45 + n * 0.9);
      };
      const fjordTerrain = createRoughTerrainMesh({
        size: 880,
        segments: 60,
        seed: 55,
        roughness: 0.93,
        metalness: 0.06,
        heightFn: fjordHeight,
        colorFn: (_x, y, _z, _d, out) => {
          const t = THREE.MathUtils.clamp((y + 42) / 60, 0, 1);
          // Deep teal-emerald crevices transitioning to rough dark slate-jade mountain stone
          out.setRGB(0.03 + t * 0.1, 0.14 + t * 0.22, 0.15 + t * 0.16);
        },
      });
      group.add(fjordTerrain);

      // Jagged rocky coastal crags solidly rooted into the outer fjord (r >= 104)
      const cragMat = new THREE.MeshStandardMaterial({
        color: '#133b39',
        emissive: '#064e3b',
        emissiveIntensity: 0.16,
        roughness: 0.95,
        flatShading: true,
      });
      for (let i = 0; i < 18; i++) {
        const a = (i / 18) * Math.PI * 2 + 0.18;
        const r = 108 + (i % 3) * 38;
        const px = Math.cos(a) * r;
        const pz = Math.sin(a) * r;
        const groundY = fjordHeight(px, pz, r);
        const h = 46 + (i % 4) * 18;
        const peak = new THREE.Mesh(
          createJaggedPeakGeometry(12 + (i % 3) * 4, h, 7, 5, 61 + i * 3.1),
          cragMat
        );
        peak.position.set(px, groundY - 16 + h * 0.5, pz);
        group.add(peak);
      }

      // Tall pleated/folded aurora curtains sweeping high across the sky (y = -5..+185, strictly r >= 155!)
      const auroraTex1 = makeAuroraCurtainTexture('rgba(52,211,153,0.45)', 'rgba(6,182,212,0.22)');
      const auroraTex2 = makeAuroraCurtainTexture('rgba(45,212,191,0.38)', 'rgba(16,185,129,0.18)');
      const ribbons = [];
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        const r = 165 + (i % 2) * 48;
        const curGeo = new THREE.PlaneGeometry(185, 165, 16, 4);
        const p = curGeo.attributes.position;
        for (let k = 0; k < p.count; k++) {
          const px = p.getX(k);
          const py = p.getY(k);
          // Pleated wave fold so curtains look sculpted and organic instead of flat cards
          const fold = Math.sin(px * 0.045 + i * 1.4) * 16 + Math.cos(px * 0.09 + py * 0.02) * 7;
          p.setZ(k, fold);
        }
        curGeo.computeVertexNormals();
        const mesh = new THREE.Mesh(
          curGeo,
          new THREE.MeshBasicMaterial({
            map: i % 2 === 0 ? auroraTex1 : auroraTex2,
            transparent: true,
            opacity: 0.62,
            side: THREE.DoubleSide,
            depthWrite: false,
            fog: false,
          })
        );
        mesh.position.set(Math.cos(a) * r, 72 + (i % 3) * 18, Math.sin(a) * r);
        mesh.lookAt(0, 55, 0);
        group.add(mesh);
        ribbons.push({ mesh, baseY: mesh.position.y, phase: i * 1.1 });
      }

      // High-altitude polar stars + drifting outer aurora motes (strictly r >= 92, full height -36..+210)
      const moteCount = 460;
      const mPos = new Float32Array(moteCount * 3);
      for (let i = 0; i < moteCount; i++) {
        const a = Math.random() * Math.PI * 2;
        const r = 92 + Math.random() * 195;
        mPos[i * 3] = Math.cos(a) * r;
        mPos[i * 3 + 1] = -36 + Math.random() * 245;
        mPos[i * 3 + 2] = Math.sin(a) * r;
      }
      const mGeo = new THREE.BufferGeometry();
      mGeo.setAttribute('position', new THREE.BufferAttribute(mPos, 3));
      const motes = new THREE.Points(
        mGeo,
        new THREE.PointsMaterial({
          color: '#5eead4',
          size: 1.9,
          transparent: true,
          opacity: 0.72,
          depthWrite: false,
          fog: false,
        })
      );
      group.add(motes);

      animators.push((dt, elapsed) => {
        motes.rotation.y += dt * 0.018;
        for (const r of ribbons) {
          r.mesh.position.y = r.baseY + Math.sin(elapsed * 0.65 + r.phase) * 5.0;
        }
      });
    } else if (themeId === 'volcanic') {
      // Volcanic Dusk: smoky ember sky dome + rough fractured basalt caldera floor with magma cracks below + jagged volcanic crags + full-height outer embers
      group.add(
        makeSkyDomeMesh([
          [0.0, '#090305'],
          [0.3, '#1f0a0f'],
          [0.5, '#471513'],
          [0.66, '#1e080b'],
          [1.0, '#0a0305'],
        ])
      );

      // Rough fractured basalt volcanic caldera floor directly under the game (magma glows in deepest fractures!)
      const volcanicHeight = (x, z, dist) => {
        const n = ridgedNoise2D(x * 0.016, z * 0.016, 77, 3);
        const crack = valueNoise2D(x * 0.048, z * 0.048, 89);
        const outer = THREE.MathUtils.clamp((dist - 84) / 205, 0, 1);
        const rim = outer * outer * 72;
        return -42 + n * 12 - (crack < 0.34 ? 4.5 : 0) + rim * (0.45 + n * 0.95);
      };
      const volcanicTerrain = createRoughTerrainMesh({
        size: 880,
        segments: 62,
        seed: 77,
        roughness: 0.95,
        metalness: 0.06,
        emissive: '#3b0806',
        emissiveIntensity: 0.22,
        heightFn: volcanicHeight,
        colorFn: (_x, y, _z, dist, out) => {
          if (y < -40.5 && dist < 170) {
            // Glowing molten lava veins in the deepest basalt cracks!
            out.setRGB(0.95, 0.34, 0.08);
          } else if (y < -37.5 && dist < 185) {
            // Heated ember-crust rock bordering the cracks
            out.setRGB(0.38, 0.11, 0.08);
          } else {
            const t = THREE.MathUtils.clamp((y + 38) / 72, 0, 1);
            // Rough dark charcoal-basalt rock ridges
            out.setRGB(0.14 + t * 0.14, 0.07 + t * 0.06, 0.08 + t * 0.06);
          }
        },
      });
      group.add(volcanicTerrain);

      // Jagged, crooked, rough volcanic mountain crags solidly rooted deep into the outer caldera (r >= 98)
      const cragMat = new THREE.MeshStandardMaterial({
        color: '#2b1619',
        emissive: '#7f1d1d',
        emissiveIntensity: 0.2,
        roughness: 0.96,
        flatShading: true,
      });
      for (let i = 0; i < 24; i++) {
        const a = (i / 24) * Math.PI * 2 + hash2(i, 1, 77) * 0.2;
        const r = 104 + (i % 4) * 34;
        const px = Math.cos(a) * r;
        const pz = Math.sin(a) * r;
        const groundY = volcanicHeight(px, pz, r);
        const h = 48 + (i % 5) * 18;
        const crag = new THREE.Mesh(
          createJaggedPeakGeometry(12 + (i % 3) * 4.5, h, 7, 5, 90 + i * 2.7),
          cragMat
        );
        crag.position.set(px, groundY - 18 + h * 0.5, pz);
        group.add(crag);
      }

      // Full-height rising fiery embers & volcanic ash (strictly outside r >= 88, spanning -38 to +215!)
      const emberCount = 520;
      const ePos = new Float32Array(emberCount * 3);
      for (let i = 0; i < emberCount; i++) {
        const a = Math.random() * Math.PI * 2;
        const r = 88 + Math.random() * 190;
        ePos[i * 3] = Math.cos(a) * r;
        ePos[i * 3 + 1] = -38 + Math.random() * 255;
        ePos[i * 3 + 2] = Math.sin(a) * r;
      }
      const eGeo = new THREE.BufferGeometry();
      eGeo.setAttribute('position', new THREE.BufferAttribute(ePos, 3));
      const embers = new THREE.Points(
        eGeo,
        new THREE.PointsMaterial({
          color: '#fb923c',
          size: 2.1,
          transparent: true,
          opacity: 0.85,
          depthWrite: false,
          fog: false,
        })
      );
      group.add(embers);

      animators.push((dt, elapsed) => {
        const arr = eGeo.attributes.position.array;
        for (let i = 0; i < emberCount; i++) {
          arr[i * 3 + 1] += dt * (2.6 + (i % 5) * 0.65);
          if (arr[i * 3 + 1] > 215) arr[i * 3 + 1] = -38;
        }
        eGeo.attributes.position.needsUpdate = true;
        volcanicTerrain.material.emissiveIntensity = 0.2 + Math.sin(elapsed * 1.9) * 0.06;
      });
    } else if (themeId === 'arctic') {
      // Arctic Frost: full polar twilight sky dome + rough fractured glacier & snowfield terrain below & around + jagged low-poly icebergs & alpine peaks + full-height snowfall
      group.add(
        makeSkyDomeMesh([
          [0.0, '#07101f'],
          [0.32, '#10243f'],
          [0.5, '#25486e'],
          [0.66, '#122640'],
          [1.0, '#081322'],
        ])
      );

      // Rough faceted snow & glacial crevasse floor extending right under the honeycomb and rising into alpine peaks outside r > 84
      const glacierHeight = (x, z, dist) => {
        const n = ridgedNoise2D(x * 0.015, z * 0.015, 103, 3);
        const crevasse = valueNoise2D(x * 0.042, z * 0.042, 117);
        const outer = THREE.MathUtils.clamp((dist - 84) / 205, 0, 1);
        const alpine = outer * outer * 72;
        return -40 + n * 11 - (crevasse < 0.32 ? 4 : 0) + alpine * (0.48 + n * 0.9);
      };
      const glacierTerrain = createRoughTerrainMesh({
        size: 880,
        segments: 60,
        seed: 103,
        roughness: 0.89,
        metalness: 0.08,
        heightFn: glacierHeight,
        colorFn: (_x, y, _z, _d, out) => {
          if (y < -38.5) {
            // Deep icy blue glacial crevasses
            out.setRGB(0.11, 0.25, 0.42);
          } else {
            const t = THREE.MathUtils.clamp((y + 38) / 58, 0, 1);
            // Crisp matte frosted snow & slate-ice facets
            out.setRGB(0.24 + t * 0.46, 0.38 + t * 0.4, 0.54 + t * 0.34);
          }
        },
      });
      group.add(glacierTerrain);

      // Jagged rough low-poly icebergs & craggy snowy alpine peaks solidly rooted into the glacier (r >= 102)
      const icePeakMat = new THREE.MeshStandardMaterial({
        color: '#cbd5e1',
        emissive: '#0c4a6e',
        emissiveIntensity: 0.16,
        roughness: 0.84,
        metalness: 0.12,
        flatShading: true,
      });
      const glacierBlockMat = new THREE.MeshStandardMaterial({
        color: '#7dd3fc',
        emissive: '#0369a1',
        emissiveIntensity: 0.2,
        roughness: 0.72,
        metalness: 0.18,
        flatShading: true,
      });
      for (let i = 0; i < 22; i++) {
        const a = (i / 22) * Math.PI * 2 + 0.1;
        const r = 104 + (i % 4) * 34;
        const px = Math.cos(a) * r;
        const pz = Math.sin(a) * r;
        const groundY = glacierHeight(px, pz, r);
        const h = 48 + (i % 5) * 18;
        const peak = new THREE.Mesh(
          createJaggedPeakGeometry(12 + (i % 3) * 4, h, 6, 5, 130 + i * 2.9),
          i % 3 === 0 ? glacierBlockMat : icePeakMat
        );
        peak.position.set(px, groundY - 18 + h * 0.5, pz);
        group.add(peak);
      }

      // Rough jagged ice boulders solidly seated into the glacial valley outside the board (r >= 94)
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * Math.PI * 2 + 0.27;
        const r = 96 + (i % 3) * 28;
        const px = Math.cos(a) * r;
        const pz = Math.sin(a) * r;
        const groundY = glacierHeight(px, pz, r);
        const berg = new THREE.Mesh(
          createCraggyRockGeometry(5.5 + (i % 3) * 2.2, 1, 0.38, 150 + i * 1.9),
          i % 2 === 0 ? glacierBlockMat : icePeakMat
        );
        berg.position.set(px, groundY - 1.5, pz);
        berg.scale.set(1.2, 0.75, 1.1);
        group.add(berg);
      }

      // Full-height drifting snowfall in the outer shell & high sky (strictly r >= 86, y = -38..+215!)
      const snowCount = 560;
      const sPos = new Float32Array(snowCount * 3);
      for (let i = 0; i < snowCount; i++) {
        const a = Math.random() * Math.PI * 2;
        const r = 86 + Math.random() * 195;
        sPos[i * 3] = Math.cos(a) * r;
        sPos[i * 3 + 1] = -38 + Math.random() * 255;
        sPos[i * 3 + 2] = Math.sin(a) * r;
      }
      const sGeo = new THREE.BufferGeometry();
      sGeo.setAttribute('position', new THREE.BufferAttribute(sPos, 3));
      const snow = new THREE.Points(
        sGeo,
        new THREE.PointsMaterial({
          color: '#e0f2fe',
          size: 1.9,
          transparent: true,
          opacity: 0.78,
          depthWrite: false,
          fog: false,
        })
      );
      group.add(snow);

      animators.push((dt) => {
        const arr = sGeo.attributes.position.array;
        for (let i = 0; i < snowCount; i++) {
          arr[i * 3 + 1] -= dt * (2.2 + (i % 4) * 0.55);
          if (arr[i * 3 + 1] < -38) arr[i * 3 + 1] = 215;
        }
        sGeo.attributes.position.needsUpdate = true;
        snow.rotation.y += dt * 0.012;
      });
    }

    group.userData.animators = animators;
    this.bgRoot.add(group);
    return group;
  }

  _getThemeTexturePack(themeId) {
    const id = BACKGROUND_THEMES[themeId] ? themeId : 'default';
    if (this.themeTexturePacks.has(id)) {
      return this.themeTexturePacks.get(id);
    }

    const boardStyle = BACKGROUND_THEMES[id].board;
    const floorTextures = new Map();
    for (let n = 1; n <= 6; n++) {
      floorTextures.set(
        `clue-${n}`,
        makeHexFloorTexture(String(n), '', CLUE_COLORS[n], boardStyle.clueBg)
      );
      floorTextures.set(
        `clue-side-${n}`,
        makeHexFloorTexture(String(n), '', CLUE_COLORS[n], boardStyle.clueBg, { sideOffset: true })
      );
    }
    floorTextures.set('start', makeHexFloorTexture('START', '', '#34d399', '#07211a'));
    floorTextures.set('goal', makeHexFloorTexture('EXIT', '', '#fbbf24', '#261a05'));
    const bombThemeBadge = {
      default: ['#ef4444', '✹'],
      space: ['#a855f7', '✦'],
      indigo: ['#f43f5e', '❖'],
      emerald: ['#84cc16', '✹'],
      volcanic: ['#f97316', '✹'],
      arctic: ['#38bdf8', '❄'],
    }[id] || ['#ef4444', '✹'];
    floorTextures.set('bomb', makeHexFloorTexture(bombThemeBadge[1], '', bombThemeBadge[0], '#2c090e'));

    const lidTextures = {
      hidden: makeLidTexture('hidden', boardStyle),
      frontier: makeLidTexture('frontier', boardStyle),
      flagged: makeLidTexture('flagged', boardStyle),
    };

    const pack = { floorTextures, lidTextures };
    this.themeTexturePacks.set(id, pack);
    return pack;
  }

  setBackgroundTheme(themeId) {
    const id = BACKGROUND_THEMES[themeId] ? themeId : 'default';
    const theme = BACKGROUND_THEMES[id];
    const b = theme.board;
    this.activeThemeId = id;

    this.scene.background.set(theme.bg);
    if (typeof document !== 'undefined') {
      document.documentElement.style.background = theme.bg;
      document.body.style.background = theme.bg;
      const metaTheme = document.querySelector('meta[name="theme-color"]');
      if (metaTheme) metaTheme.setAttribute('content', theme.bg);
    }
    if (this.scene.fog) {
      this.scene.fog.color.set(theme.fog);
      this.scene.fog.density = theme.fogDensity;
    }
    this.hemiLight.color.set(theme.hemiSky);
    this.hemiLight.groundColor.set(theme.hemiGround);
    this.rimLight.color.set(theme.rim);

    // Match the entire honeycomb board (walls, frames, corner posts, floors, lids & rims) to the selected style!
    this.matWall.color.set(b.wall);
    this.matWall.roughness = b.roughness;
    this.matWall.metalness = b.metalness;
    this.matWall.needsUpdate = true;

    this.matFrame.color.set(b.frame);
    this.matFrame.roughness = Math.max(0.2, b.roughness - 0.08);
    this.matFrame.metalness = Math.min(0.8, b.metalness + 0.08);
    this.matFrame.needsUpdate = true;

    this.matPost.color.set(b.post);
    this.matPost.roughness = Math.max(0.2, b.roughness - 0.06);
    this.matPost.metalness = Math.min(0.8, b.metalness + 0.08);
    this.matPost.needsUpdate = true;

    this.matFloor.color.set(b.floor);
    this.matFloor.needsUpdate = true;

    const pack = this._getThemeTexturePack(id);
    this.floorTextures = pack.floorTextures;
    this.lidTextures = pack.lidTextures;

    // Hide all cached background theme groups, then show/build the active one (Default stays clean!)
    for (const grp of this.bgThemeGroups.values()) {
      grp.visible = false;
    }
    if (id !== 'default') {
      if (!this.bgThemeGroups.has(id)) {
        this.bgThemeGroups.set(id, this._buildBackgroundThemeGroup(id));
      }
      this.bgThemeGroups.get(id).visible = true;
    }

    // Update themed 3D player character outfit & all 3D room bomb models to match the active background style!
    this._applyCharacterTheme(this.character, id);
    this._applyCharacterTheme(this.rivalCharacter, id);
    for (const entry of this.remotePlayers.values()) {
      this._applyCharacterTheme(entry.group, id);
    }
    this._rebuildRoomBombsForTheme(id);

    // Re-sync existing board rooms, lids, and rims immediately so style changes appear live!
    if (this.board && this._lastSyncState) {
      this.syncState(this._lastSyncState);
    }
  }

  _buildThemedBombVisual(themeId) {
    const id = BACKGROUND_THEMES[themeId] ? themeId : 'default';
    const root = new THREE.Group();

    if (id === 'space') {
      // Deep Space: Glowing violet-blue plasma singularity core with two crossed spinning energy rings
      const core = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.68, 1),
        new THREE.MeshStandardMaterial({
          color: '#7c3aed',
          emissive: '#c084fc',
          emissiveIntensity: 1.5,
          roughness: 0.2,
          metalness: 0.65,
        })
      );
      const ringMatA = new THREE.MeshBasicMaterial({ color: '#38bdf8' });
      const ringMatB = new THREE.MeshBasicMaterial({ color: '#f43f5e' });
      const ringA = new THREE.Mesh(new THREE.TorusGeometry(1.02, 0.09, 8, 24), ringMatA);
      ringA.rotation.x = Math.PI / 3;
      const ringB = new THREE.Mesh(new THREE.TorusGeometry(0.95, 0.08, 8, 24), ringMatB);
      ringB.rotation.y = Math.PI / 3;
      ringB.rotation.x = -Math.PI / 4;
      root.add(core, ringA, ringB);
    } else if (id === 'indigo') {
      // Cyber Grid: Rotating neon magenta wireframe glitch cube with glowing crimson core
      const inner = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.62, 0),
        new THREE.MeshStandardMaterial({
          color: '#f43f5e',
          emissive: '#fb7185',
          emissiveIntensity: 1.6,
          roughness: 0.2,
          metalness: 0.7,
        })
      );
      const outerCage = new THREE.Mesh(
        new THREE.BoxGeometry(1.38, 1.38, 1.38),
        new THREE.MeshBasicMaterial({
          color: '#d946ef',
          wireframe: true,
        })
      );
      outerCage.rotation.set(0.55, 0.75, 0.3);
      const scanRing = new THREE.Mesh(
        new THREE.TorusGeometry(1.05, 0.06, 6, 6),
        new THREE.MeshBasicMaterial({ color: '#22d3ee' })
      );
      scanRing.rotation.x = Math.PI / 2;
      root.add(inner, outerCage, scanRing);
    } else if (id === 'emerald') {
      // Emerald Aurora: Bioluminescent toxic spore pod with glowing radial tendrils
      const bulb = new THREE.Mesh(
        new THREE.DodecahedronGeometry(0.76, 0),
        new THREE.MeshStandardMaterial({
          color: '#65a30d',
          emissive: '#a3e635',
          emissiveIntensity: 1.15,
          roughness: 0.45,
          metalness: 0.2,
          flatShading: true,
        })
      );
      const spikeGeo = new THREE.ConeGeometry(0.18, 0.72, 5);
      const spikeMat = new THREE.MeshStandardMaterial({
        color: '#ef4444',
        emissive: '#dc2626',
        emissiveIntensity: 1.1,
        roughness: 0.4,
      });
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        const sp = new THREE.Mesh(spikeGeo, spikeMat);
        sp.position.set(Math.cos(a) * 0.85, 0.05, Math.sin(a) * 0.85);
        sp.rotation.z = -Math.PI / 2;
        sp.rotation.y = -a;
        root.add(sp);
      }
      const cap = new THREE.Mesh(new THREE.SphereGeometry(0.28, 8, 8), spikeMat);
      cap.position.y = 0.76;
      root.add(bulb, cap);
    } else if (id === 'volcanic') {
      // Volcanic Dusk: Jagged cracked obsidian magma boulder glowing molten orange-red
      const rock = new THREE.Mesh(
        createCraggyRockGeometry(0.92, 1, 0.34, 42.1),
        new THREE.MeshStandardMaterial({
          color: '#2a0c0a',
          emissive: '#f97316',
          emissiveIntensity: 1.35,
          roughness: 0.85,
          metalness: 0.15,
          flatShading: true,
        })
      );
      const emberMat = new THREE.MeshBasicMaterial({ color: '#fde047' });
      const emberGeo = new THREE.OctahedronGeometry(0.2, 0);
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * Math.PI * 2;
        const sh = new THREE.Mesh(emberGeo, emberMat);
        sh.position.set(Math.cos(a) * 1.12, 0.25 - i * 0.2, Math.sin(a) * 1.12);
        root.add(sh);
      }
      root.add(rock);
    } else if (id === 'arctic') {
      // Arctic Frost: Razor-sharp 6-pointed crystalline cryo frost mine with glowing red-cyan core
      const core = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.58, 0),
        new THREE.MeshStandardMaterial({
          color: '#ef4444',
          emissive: '#f43f5e',
          emissiveIntensity: 1.4,
          roughness: 0.2,
          metalness: 0.3,
        })
      );
      const iceMat = new THREE.MeshStandardMaterial({
        color: '#bae6fd',
        emissive: '#38bdf8',
        emissiveIntensity: 0.85,
        roughness: 0.18,
        metalness: 0.35,
        flatShading: true,
      });
      const crystalGeo = new THREE.ConeGeometry(0.24, 1.15, 4);
      const dirs = [
        [1, 0, 0, 0, 0, -Math.PI / 2],
        [-1, 0, 0, 0, 0, Math.PI / 2],
        [0, 0, 1, Math.PI / 2, 0, 0],
        [0, 0, -1, -Math.PI / 2, 0, 0],
        [0, 1, 0, 0, 0, 0],
        [0, -1, 0, Math.PI, 0, 0],
      ];
      for (const [dx, dy, dz, rx, ry, rz] of dirs) {
        const c = new THREE.Mesh(crystalGeo, iceMat);
        c.position.set(dx * 0.68, dy * 0.68, dz * 0.68);
        c.rotation.set(rx, ry, rz);
        root.add(c);
      }
      root.add(core);
    } else {
      // Default: Classic spiked naval crimson-steel mine
      const sphere = new THREE.Mesh(
        new THREE.SphereGeometry(0.76, 16, 12),
        new THREE.MeshStandardMaterial({
          color: '#991b1b',
          emissive: '#ef4444',
          emissiveIntensity: 1.1,
          roughness: 0.3,
          metalness: 0.65,
        })
      );
      const spikeGeo = new THREE.CylinderGeometry(0.06, 0.16, 0.48, 6);
      const spikeMat = new THREE.MeshStandardMaterial({
        color: '#e2e8f0',
        emissive: '#dc2626',
        emissiveIntensity: 0.35,
        roughness: 0.35,
        metalness: 0.75,
      });
      const dirs = [
        [1, 0, 0, 0, 0, -Math.PI / 2],
        [-1, 0, 0, 0, 0, Math.PI / 2],
        [0, 0, 1, Math.PI / 2, 0, 0],
        [0, 0, -1, -Math.PI / 2, 0, 0],
        [0, 1, 0, 0, 0, 0],
        [0, -1, 0, Math.PI, 0, 0],
      ];
      for (const [dx, dy, dz, rx, ry, rz] of dirs) {
        const sp = new THREE.Mesh(spikeGeo, spikeMat);
        sp.position.set(dx * 0.84, dy * 0.84, dz * 0.84);
        sp.rotation.set(rx, ry, rz);
        root.add(sp);
      }
      root.add(sphere);
    }

    return root;
  }

  _rebuildRoomBombsForTheme(themeId) {
    if (!this.rooms || this.rooms.size === 0) return;
    for (const room of this.rooms.values()) {
      while (room.bombGroup.children.length > 0) {
        room.bombGroup.remove(room.bombGroup.children.pop());
      }
      room.bombGroup.add(this._buildThemedBombVisual(themeId));
    }
  }

  _buildThemedAnimalModel(themeId, matJacket) {
    const root = new THREE.Group();

    if (themeId === 'space') {
      // Deep Space -> Cosmic Cat (pointy ears, glowing cyan inner ears, whiskers, astro collar, curved star-tip tail)
      const furMain = new THREE.MeshStandardMaterial({
        color: '#e2e8f0',
        emissive: '#38bdf8',
        emissiveIntensity: 0.14,
        roughness: 0.45,
        metalness: 0.15,
      });
      const furAccent = new THREE.MeshStandardMaterial({
        color: '#94a3b8',
        roughness: 0.5,
        metalness: 0.2,
      });
      const earInnerMat = new THREE.MeshBasicMaterial({ color: '#38bdf8' });
      const eyeMat = new THREE.MeshBasicMaterial({ color: '#fbbf24' });
      const noseMat = new THREE.MeshBasicMaterial({ color: '#f472b6' });

      // Sitting / upright sleek cat torso
      const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.5, 1.08, 12), furMain);
      torso.position.set(0, 0.72, -0.02);
      root.add(torso);

      // Paws
      const pawGeo = new THREE.SphereGeometry(0.16, 10, 8);
      for (const [px, py, pz] of [
        [-0.22, 0.16, 0.3],
        [0.22, 0.16, 0.3],
        [-0.32, 0.18, -0.18],
        [0.32, 0.18, -0.18],
      ]) {
        const paw = new THREE.Mesh(pawGeo, furAccent);
        paw.position.set(px, py, pz);
        paw.scale.set(1, 0.72, 1.25);
        root.add(paw);
      }

      // Cosmic collar using player's chosen Profile accent color + star charm
      const collar = new THREE.Mesh(new THREE.TorusGeometry(0.38, 0.09, 8, 16), matJacket);
      collar.rotation.x = Math.PI / 2;
      collar.position.set(0, 1.26, 0.02);
      const starCharm = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.14, 0),
        new THREE.MeshBasicMaterial({ color: '#fde047' })
      );
      starCharm.position.set(0, 1.18, 0.42);
      root.add(collar, starCharm);

      // Cat head + snout
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.46, 16, 14), furMain);
      head.position.set(0, 1.66, 0.08);
      head.scale.set(1.08, 0.96, 1.0);
      root.add(head);

      const muzzle = new THREE.Mesh(new THREE.SphereGeometry(0.18, 10, 8), furMain);
      muzzle.position.set(0, 1.56, 0.44);
      muzzle.scale.set(1.25, 0.85, 0.9);
      const nose = new THREE.Mesh(new THREE.ConeGeometry(0.065, 0.09, 3), noseMat);
      nose.position.set(0, 1.59, 0.59);
      nose.rotation.x = Math.PI / 2;
      root.add(muzzle, nose);

      // Eyes
      const eyeGeo = new THREE.SphereGeometry(0.075, 10, 8);
      for (const sx of [-0.17, 0.17]) {
        const eye = new THREE.Mesh(eyeGeo, eyeMat);
        eye.position.set(sx, 1.72, 0.47);
        root.add(eye);
      }

      // Whiskers
      const whiskerGeo = new THREE.BoxGeometry(0.38, 0.02, 0.02);
      const whiskerMat = new THREE.MeshBasicMaterial({ color: '#bae6fd' });
      for (const sx of [-1, 1]) {
        for (const dy of [-0.04, 0.04]) {
          const w = new THREE.Mesh(whiskerGeo, whiskerMat);
          w.position.set(sx * 0.36, 1.56 + dy, 0.48);
          w.rotation.z = sx * (dy > 0 ? 0.14 : -0.14);
          root.add(w);
        }
      }

      // Prominent pointed triangular cat ears
      const earGeo = new THREE.ConeGeometry(0.21, 0.52, 4);
      const earInGeo = new THREE.ConeGeometry(0.11, 0.34, 4);
      for (const sx of [-0.3, 0.3]) {
        const ear = new THREE.Mesh(earGeo, furAccent);
        ear.position.set(sx, 2.16, 0.06);
        ear.rotation.z = sx < 0 ? 0.24 : -0.24;
        const inner = new THREE.Mesh(earInGeo, earInnerMat);
        inner.position.set(sx * 0.97, 2.13, 0.14);
        inner.rotation.z = sx < 0 ? 0.24 : -0.24;
        root.add(ear, inner);
      }

      // Sweeping upright cosmic tail with glowing star orb tip
      const tailA = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.12, 0.78, 8), furAccent);
      tailA.position.set(0, 0.65, -0.56);
      tailA.rotation.x = -0.68;
      const tailB = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.09, 0.72, 8), furMain);
      tailB.position.set(0, 1.24, -0.82);
      tailB.rotation.x = -0.12;
      const tailStar = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.18, 0),
        new THREE.MeshBasicMaterial({ color: '#67e8f9' })
      );
      tailStar.position.set(0, 1.66, -0.84);
      root.add(tailA, tailB, tailStar);
    } else if (themeId === 'indigo') {
      // Cyber Grid -> Neon Night Owl (wide sculpted wings, big glowing cyan eyes, ear tufts, golden beak)
      const bodyMat = new THREE.MeshStandardMaterial({
        color: '#2e1f5e',
        emissive: '#4c1d95',
        emissiveIntensity: 0.32,
        roughness: 0.45,
        metalness: 0.3,
      });
      const wingMat = new THREE.MeshStandardMaterial({
        color: '#1e1b4b',
        emissive: '#6d28d9',
        emissiveIntensity: 0.38,
        roughness: 0.4,
        metalness: 0.35,
      });
      const discMat = new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.6 });
      const eyeMat = new THREE.MeshBasicMaterial({ color: '#22d3ee' });
      const beakMat = new THREE.MeshStandardMaterial({
        color: '#f59e0b',
        emissive: '#d97706',
        emissiveIntensity: 0.35,
        roughness: 0.35,
      });

      // Plump owl body + accent-colored chest plumage
      const torso = new THREE.Mesh(new THREE.SphereGeometry(0.56, 14, 12), bodyMat);
      torso.position.set(0, 0.92, 0);
      torso.scale.set(1.0, 1.32, 0.9);
      const belly = new THREE.Mesh(new THREE.SphereGeometry(0.42, 12, 10), matJacket);
      belly.position.set(0, 0.88, 0.24);
      belly.scale.set(0.95, 1.2, 0.55);
      root.add(torso, belly);

      // Broad angled wings + neon wing trim
      const wingGeo = new THREE.BoxGeometry(0.24, 1.02, 0.62);
      const trimGeo = new THREE.BoxGeometry(0.06, 0.92, 0.1);
      const trimMat = new THREE.MeshBasicMaterial({ color: '#e879f9' });
      for (const sx of [-1, 1]) {
        const wing = new THREE.Mesh(wingGeo, wingMat);
        wing.position.set(sx * 0.64, 0.98, -0.05);
        wing.rotation.z = sx * 0.34;
        const trim = new THREE.Mesh(trimGeo, trimMat);
        trim.position.set(sx * 0.76, 0.98, 0.16);
        trim.rotation.z = sx * 0.34;
        root.add(wing, trim);
      }

      // Fanned tail feathers
      const tail = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.12, 0.56), wingMat);
      tail.position.set(0, 0.44, -0.58);
      tail.rotation.x = 0.45;
      root.add(tail);

      // Owl talons
      const footGeo = new THREE.BoxGeometry(0.22, 0.1, 0.32);
      for (const sx of [-0.24, 0.24]) {
        const foot = new THREE.Mesh(footGeo, beakMat);
        foot.position.set(sx, 0.12, 0.14);
        root.add(foot);
      }

      // Big round owl head
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.49, 16, 14), bodyMat);
      head.position.set(0, 1.82, 0.04);
      head.scale.set(1.12, 0.95, 0.98);
      root.add(head);

      // Oversized glowing cyan eyes inside dark discs
      const discGeo = new THREE.CylinderGeometry(0.19, 0.19, 0.06, 14);
      discGeo.rotateX(Math.PI / 2);
      const eyeGeo = new THREE.SphereGeometry(0.11, 10, 8);
      for (const sx of [-0.2, 0.2]) {
        const disc = new THREE.Mesh(discGeo, discMat);
        disc.position.set(sx, 1.86, 0.45);
        const eye = new THREE.Mesh(eyeGeo, eyeMat);
        eye.position.set(sx, 1.86, 0.49);
        root.add(disc, eye);
      }

      // Sharp golden beak
      const beak = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.32, 4), beakMat);
      beak.position.set(0, 1.72, 0.56);
      beak.rotation.x = Math.PI * 0.62;
      root.add(beak);

      // Feathery ear tufts
      const tuftGeo = new THREE.ConeGeometry(0.13, 0.48, 4);
      for (const sx of [-0.36, 0.36]) {
        const tuft = new THREE.Mesh(tuftGeo, matJacket);
        tuft.position.set(sx, 2.28, 0.04);
        tuft.rotation.z = sx < 0 ? 0.42 : -0.42;
        root.add(tuft);
      }
    } else if (themeId === 'emerald') {
      // Emerald Aurora -> Enchanted Forest Stag (branching glowing emerald antlers, graceful deer body, ears, tail)
      const coatMat = new THREE.MeshStandardMaterial({
        color: '#a1622b',
        emissive: '#3f2008',
        emissiveIntensity: 0.18,
        roughness: 0.72,
      });
      const bellyMat = new THREE.MeshStandardMaterial({ color: '#fef3c7', roughness: 0.8 });
      const hoofMat = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.6 });
      const antlerMat = new THREE.MeshStandardMaterial({
        color: '#34d399',
        emissive: '#10b981',
        emissiveIntensity: 0.9,
        roughness: 0.25,
      });
      const eyeMat = new THREE.MeshBasicMaterial({ color: '#0f172a' });

      // Slender quadruped stag legs + hooves
      const legGeo = new THREE.CylinderGeometry(0.085, 0.065, 0.86, 8);
      const hoofGeo = new THREE.CylinderGeometry(0.08, 0.095, 0.14, 8);
      for (const [lx, lz] of [
        [-0.24, 0.34],
        [0.24, 0.34],
        [-0.24, -0.36],
        [0.24, -0.36],
      ]) {
        const leg = new THREE.Mesh(legGeo, coatMat);
        leg.position.set(lx, 0.48, lz);
        const hoof = new THREE.Mesh(hoofGeo, hoofMat);
        hoof.position.set(lx, 0.08, lz);
        root.add(leg, hoof);
      }

      // Deer torso + accent-colored woodland mantle
      const torso = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.56, 1.06), coatMat);
      torso.position.set(0, 1.06, -0.02);
      const mantle = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.24, 0.62), matJacket);
      mantle.position.set(0, 1.24, 0.08);
      const tail = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.34, 6), bellyMat);
      tail.position.set(0, 1.18, -0.62);
      tail.rotation.x = -0.7;
      root.add(torso, mantle, tail);

      // Upright neck + deer head + snout
      const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.26, 0.64, 10), coatMat);
      neck.position.set(0, 1.54, 0.32);
      neck.rotation.x = 0.22;
      const head = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.38, 0.56), coatMat);
      head.position.set(0, 1.9, 0.48);
      const snout = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.24, 0.34), coatMat);
      snout.position.set(0, 1.84, 0.8);
      const nose = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 8), hoofMat);
      nose.position.set(0, 1.88, 0.97);
      root.add(neck, head, snout, nose);

      // Eyes & deer ears
      const eyeGeo = new THREE.SphereGeometry(0.055, 8, 8);
      const earGeo = new THREE.ConeGeometry(0.11, 0.34, 4);
      for (const sx of [-1, 1]) {
        const eye = new THREE.Mesh(eyeGeo, eyeMat);
        eye.position.set(sx * 0.22, 1.94, 0.64);
        const ear = new THREE.Mesh(earGeo, coatMat);
        ear.position.set(sx * 0.34, 2.1, 0.36);
        ear.rotation.z = sx * -0.72;
        root.add(eye, ear);
      }

      // Tall branching glowing emerald antlers!
      for (const sx of [-1, 1]) {
        const mainBeam = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.065, 0.78, 6), antlerMat);
        mainBeam.position.set(sx * 0.26, 2.38, 0.42);
        mainBeam.rotation.z = sx * -0.45;
        mainBeam.rotation.x = -0.15;

        const upperFork = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.05, 0.48, 6), antlerMat);
        upperFork.position.set(sx * 0.56, 2.66, 0.36);
        upperFork.rotation.z = sx * -0.18;

        const browTine = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.045, 0.38, 6), antlerMat);
        browTine.position.set(sx * 0.34, 2.48, 0.62);
        browTine.rotation.x = 0.65;
        browTine.rotation.z = sx * -0.25;

        root.add(mainBeam, upperFork, browTine);
      }
    } else if (themeId === 'volcanic') {
      // Volcanic Dusk -> Wingless Magma Dragon (obsidian horns, fiery snout, armored belly, dorsal lava spikes, spade tail)
      const scaleMat = new THREE.MeshStandardMaterial({
        color: '#2b1418',
        emissive: '#7c2d12',
        emissiveIntensity: 0.34,
        roughness: 0.55,
        metalness: 0.35,
        flatShading: true,
      });
      const lavaMat = new THREE.MeshStandardMaterial({
        color: '#f97316',
        emissive: '#ea580c',
        emissiveIntensity: 0.95,
        roughness: 0.25,
      });
      const eyeMat = new THREE.MeshBasicMaterial({ color: '#fde047' });

      // Dragon legs + clawed feet
      const legGeo = new THREE.BoxGeometry(0.24, 0.64, 0.28);
      for (const sx of [-0.28, 0.28]) {
        const leg = new THREE.Mesh(legGeo, scaleMat);
        leg.position.set(sx, 0.36, 0.02);
        const claw = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.14, 0.42), lavaMat);
        claw.position.set(sx, 0.1, 0.14);
        root.add(leg, claw);
      }

      // Armored dragon torso + sturdy clawed forelimbs (no wings, clean dark-obsidian chest)
      const torso = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.96, 0.68), scaleMat);
      torso.position.set(0, 1.06, 0);
      root.add(torso);

      const armGeo = new THREE.BoxGeometry(0.18, 0.48, 0.2);
      for (const sx of [-0.48, 0.48]) {
        const arm = new THREE.Mesh(armGeo, scaleMat);
        arm.position.set(sx, 1.18, 0.18);
        arm.rotation.x = -0.45;
        const armClaw = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.12, 0.22), lavaMat);
        armClaw.position.set(sx, 0.98, 0.32);
        root.add(arm, armClaw);
      }

      // Dragon head, snout, glowing eyes & curved horns
      const head = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.48, 0.58), scaleMat);
      head.position.set(0, 1.84, 0.12);
      const snout = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.3, 0.44), scaleMat);
      snout.position.set(0, 1.76, 0.56);
      root.add(head, snout);

      const eyeGeo = new THREE.BoxGeometry(0.11, 0.08, 0.08);
      const hornGeo = new THREE.ConeGeometry(0.11, 0.58, 5);
      for (const sx of [-1, 1]) {
        const eye = new THREE.Mesh(eyeGeo, eyeMat);
        eye.position.set(sx * 0.24, 1.9, 0.4);
        const horn = new THREE.Mesh(hornGeo, lavaMat);
        horn.position.set(sx * 0.24, 2.28, -0.06);
        horn.rotation.x = -0.58;
        horn.rotation.z = sx * -0.25;
        root.add(eye, horn);
      }

      // Dorsal spine ridge + spiked dragon tail
      const spikeGeo = new THREE.ConeGeometry(0.1, 0.32, 4);
      for (let i = 0; i < 4; i++) {
        const sp = new THREE.Mesh(spikeGeo, lavaMat);
        sp.position.set(0, 1.66 - i * 0.3, -0.4);
        sp.rotation.x = -Math.PI / 2;
        root.add(sp);
      }
      const tail = new THREE.Mesh(new THREE.ConeGeometry(0.24, 1.12, 6), scaleMat);
      tail.position.set(0, 0.52, -0.8);
      tail.rotation.x = -1.25;
      const tailSpade = new THREE.Mesh(new THREE.OctahedronGeometry(0.2, 0), lavaMat);
      tailSpade.position.set(0, 0.32, -1.3);
      root.add(tail, tailSpade);
    } else {
      // Arctic Frost -> Polar Bear (chunky snowy bear body, round bear ears, snout + black button nose, cozy scarf!)
      const bearFur = new THREE.MeshStandardMaterial({
        color: '#f8fafc',
        emissive: '#bae6fd',
        emissiveIntensity: 0.14,
        roughness: 0.82,
      });
      const earInMat = new THREE.MeshStandardMaterial({ color: '#93c5fd', roughness: 0.7 });
      const darkMat = new THREE.MeshBasicMaterial({ color: '#0f172a' });

      // Chunky polar bear legs & paws
      const legGeo = new THREE.CylinderGeometry(0.18, 0.2, 0.58, 10);
      for (const sx of [-0.28, 0.28]) {
        const leg = new THREE.Mesh(legGeo, bearFur);
        leg.position.set(sx, 0.34, 0.04);
        root.add(leg);
      }

      // Chunky bear torso + round stubby bear tail
      const torso = new THREE.Mesh(new THREE.SphereGeometry(0.58, 14, 12), bearFur);
      torso.position.set(0, 0.98, 0);
      torso.scale.set(1.06, 1.24, 0.94);
      const bearTail = new THREE.Mesh(new THREE.SphereGeometry(0.18, 10, 8), bearFur);
      bearTail.position.set(0, 0.74, -0.56);
      root.add(torso, bearTail);

      // Stubby polar bear arms
      const armGeo = new THREE.CylinderGeometry(0.16, 0.14, 0.62, 10);
      for (const sx of [-0.62, 0.62]) {
        const arm = new THREE.Mesh(armGeo, bearFur);
        arm.position.set(sx, 1.12, 0.08);
        arm.rotation.z = sx < 0 ? 0.34 : -0.34;
        root.add(arm);
      }

      // Cozy player-accent winter scarf around neck!
      const scarfRing = new THREE.Mesh(new THREE.TorusGeometry(0.44, 0.13, 8, 16), matJacket);
      scarfRing.rotation.x = Math.PI / 2;
      scarfRing.position.set(0, 1.54, 0.02);
      const scarfTail = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.54, 0.09), matJacket);
      scarfTail.position.set(0.24, 1.28, 0.42);
      scarfTail.rotation.z = 0.16;
      root.add(scarfRing, scarfTail);

      // Big round polar bear head, muzzle, black button nose, friendly eyes & round bear ears
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.48, 16, 14), bearFur);
      head.position.set(0, 1.94, 0.06);
      const muzzle = new THREE.Mesh(new THREE.SphereGeometry(0.22, 12, 10), bearFur);
      muzzle.position.set(0, 1.84, 0.48);
      muzzle.scale.set(1.15, 0.88, 1.05);
      const nose = new THREE.Mesh(new THREE.SphereGeometry(0.095, 10, 8), darkMat);
      nose.position.set(0, 1.9, 0.68);
      nose.scale.set(1.25, 0.85, 0.9);
      root.add(head, muzzle, nose);

      const eyeGeo = new THREE.SphereGeometry(0.065, 8, 8);
      const earGeo = new THREE.SphereGeometry(0.17, 10, 8);
      const earInGeo = new THREE.SphereGeometry(0.09, 8, 8);
      for (const sx of [-1, 1]) {
        const eye = new THREE.Mesh(eyeGeo, darkMat);
        eye.position.set(sx * 0.18, 2.02, 0.46);
        const ear = new THREE.Mesh(earGeo, bearFur);
        ear.position.set(sx * 0.36, 2.34, 0.02);
        const earIn = new THREE.Mesh(earInGeo, earInMat);
        earIn.position.set(sx * 0.36, 2.34, 0.12);
        root.add(eye, ear, earIn);
      }
    }

    root.traverse((obj) => {
      if (obj.isMesh) obj.renderOrder = 2;
    });
    return root;
  }

  _applyCharacterTheme(piece, themeId) {
    if (!piece || !piece.userData || !piece.userData.humanGroup || !piece.userData.animalGroup) {
      return;
    }
    const id = BACKGROUND_THEMES[themeId] ? themeId : 'default';
    const { humanGroup, animalGroup, matJacket } = piece.userData;

    while (animalGroup.children.length > 0) {
      animalGroup.remove(animalGroup.children.pop());
    }

    if (id === 'default') {
      // Default style: hatless human explorer with fresh swept hairstyle!
      humanGroup.visible = true;
      animalGroup.visible = false;
    } else {
      // All 5 themed styles: unique 3D animal matching the background style!
      humanGroup.visible = false;
      animalGroup.visible = true;
      animalGroup.add(this._buildThemedAnimalModel(id, matJacket));
    }
  }

  _createCharacterPiece({
    jacketColor = '#0ea5e9',
    skinColor = '#f5cba7',
    hairColor = '#1e293b',
    themeId = 'default',
  } = {}) {
    const group = new THREE.Group();
    const PLAYER_SCALE = 2.45;

    // Clean bold base rings scaled to frame the giant 3D player model cleanly inside the hex
    const haloGeo = new THREE.RingGeometry(1.42, 1.92, 24);
    haloGeo.rotateX(-Math.PI / 2);
    const halo = new THREE.Mesh(
      haloGeo,
      new THREE.MeshBasicMaterial({
        color: jacketColor,
        transparent: true,
        opacity: 0.9,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    halo.position.y = 0.08;
    group.add(halo);

    const innerRimGeo = new THREE.RingGeometry(1.24, 1.42, 24);
    innerRimGeo.rotateX(-Math.PI / 2);
    const innerRim = new THREE.Mesh(
      innerRimGeo,
      new THREE.MeshBasicMaterial({
        color: '#f8fafc',
        transparent: true,
        opacity: 0.95,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    innerRim.position.y = 0.09;
    group.add(innerRim);

    const bodyGroup = new THREE.Group();
    bodyGroup.scale.setScalar(PLAYER_SCALE);

    const matSkin = new THREE.MeshStandardMaterial({
      color: skinColor,
      emissive: skinColor,
      emissiveIntensity: 0.14,
      roughness: 0.5,
      metalness: 0.05,
    });
    const matHair = new THREE.MeshStandardMaterial({
      color: hairColor,
      emissive: '#334155',
      emissiveIntensity: 0.12,
      roughness: 0.65,
      metalness: 0.12,
    });
    const matJacket = new THREE.MeshStandardMaterial({
      color: jacketColor,
      emissive: jacketColor,
      emissiveIntensity: 0.34,
      roughness: 0.4,
      metalness: 0.15,
    });
    const matPants = new THREE.MeshStandardMaterial({
      color: '#1e293b',
      roughness: 0.65,
      metalness: 0.1,
    });
    const matShoe = new THREE.MeshStandardMaterial({
      color: '#f8fafc',
      roughness: 0.4,
      metalness: 0.1,
    });
    const matPack = new THREE.MeshStandardMaterial({
      color: '#334155',
      roughness: 0.55,
      metalness: 0.2,
    });
    const matEye = new THREE.MeshBasicMaterial({
      color: '#0f172a',
    });
    const matPackStrip = new THREE.MeshBasicMaterial({
      color: jacketColor,
    });

    const charMaterials = [
      matSkin,
      matHair,
      matJacket,
      matPants,
      matShoe,
      matPack,
      matEye,
      matPackStrip,
    ];

    function makeLeg(sideX) {
      const pivot = new THREE.Group();
      pivot.position.set(sideX, 0.92, 0);

      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.74, 0.28), matPants);
      leg.position.y = -0.37;
      pivot.add(leg);

      const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.2, 0.42), matShoe);
      shoe.position.set(0, -0.82, 0.07);
      pivot.add(shoe);

      return pivot;
    }

    const humanGroup = new THREE.Group();

    const leftLegPivot = makeLeg(-0.2);
    const rightLegPivot = makeLeg(0.2);
    humanGroup.add(leftLegPivot, rightLegPivot);

    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.86, 0.44), matJacket);
    torso.position.y = 1.35;
    humanGroup.add(torso);

    const pack = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.62, 0.24), matPack);
    pack.position.set(0, 1.38, -0.32);
    humanGroup.add(pack);

    const packStrip = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.1, 0.04), matPackStrip);
    packStrip.position.set(0, 1.44, -0.44);
    humanGroup.add(packStrip);

    function makeArm(sideX) {
      const pivot = new THREE.Group();
      pivot.position.set(sideX, 1.7, 0);

      const sleeve = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.62, 0.24), matJacket);
      sleeve.position.y = -0.28;
      pivot.add(sleeve);

      const hand = new THREE.Mesh(new THREE.SphereGeometry(0.13, 10, 8), matSkin);
      hand.position.y = -0.64;
      pivot.add(hand);

      return pivot;
    }

    const leftArmPivot = makeArm(-0.52);
    const rightArmPivot = makeArm(0.52);
    humanGroup.add(leftArmPivot, rightArmPivot);

    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 0.16, 10), matSkin);
    neck.position.y = 1.84;
    humanGroup.add(neck);

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.36, 16, 14), matSkin);
    head.position.y = 2.18;
    humanGroup.add(head);

    // Stylish hatless layered swept hairstyle (no cap/hat!)
    const hairCrown = new THREE.Mesh(
      new THREE.SphereGeometry(0.375, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.52),
      matHair
    );
    hairCrown.position.set(0, 2.22, -0.04);
    humanGroup.add(hairCrown);

    // Swept side-part bangs across forehead
    const bangMain = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.16, 0.24), matHair);
    bangMain.position.set(0.06, 2.42, 0.22);
    bangMain.rotation.z = -0.18;
    bangMain.rotation.x = 0.22;
    humanGroup.add(bangMain);

    // Layered styled hair tufts on top
    const tuftGeo = new THREE.ConeGeometry(0.15, 0.34, 5);
    const tuftSpecs = [
      { x: -0.14, y: 2.58, z: 0.08, rx: 0.32, rz: 0.26 },
      { x: 0.06, y: 2.63, z: 0.0, rx: -0.15, rz: -0.14 },
      { x: 0.2, y: 2.55, z: -0.06, rx: -0.25, rz: -0.34 },
    ];
    for (const t of tuftSpecs) {
      const tuft = new THREE.Mesh(tuftGeo, matHair);
      tuft.position.set(t.x, t.y, t.z);
      tuft.rotation.set(t.rx, 0, t.rz);
      humanGroup.add(tuft);
    }

    // Sculpted side locks & tapered back hair
    for (const sx of [-0.34, 0.34]) {
      const sideLock = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.32, 0.34), matHair);
      sideLock.position.set(sx, 2.2, -0.06);
      humanGroup.add(sideLock);
    }
    const hairBack = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.36, 0.24), matHair);
    hairBack.position.set(0, 2.12, -0.24);
    humanGroup.add(hairBack);

    const eyeGeo = new THREE.SphereGeometry(0.05, 8, 8);
    const leftEye = new THREE.Mesh(eyeGeo, matEye);
    leftEye.position.set(-0.12, 2.19, 0.33);
    const rightEye = new THREE.Mesh(eyeGeo, matEye);
    rightEye.position.set(0.12, 2.19, 0.33);
    humanGroup.add(leftEye, rightEye);

    const animalGroup = new THREE.Group();
    animalGroup.visible = false;

    bodyGroup.add(humanGroup, animalGroup);

    bodyGroup.traverse((obj) => {
      if (obj.isMesh) obj.renderOrder = 2;
    });
    group.add(bodyGroup);
    group.userData = {
      bodyGroup,
      humanGroup,
      animalGroup,
      baseScale: PLAYER_SCALE,
      halo,
      innerRim,
      leftArmPivot,
      rightArmPivot,
      leftLegPivot,
      rightLegPivot,
      charMaterials,
      matJacket,
      matSkin,
      matHair,
      matPackStrip,
    };
    this._applyCharacterTheme(group, themeId);
    return group;
  }

  setCharacterAppearance(which, { jacketColor, skinColor, hairColor } = {}) {
    const piece = which === 'rival' ? this.rivalCharacter : this.character;
    if (!piece || !piece.userData) return;
    const { matJacket, matSkin, matHair, matPackStrip, halo } = piece.userData;
    if (jacketColor) {
      matJacket.color.set(jacketColor);
      matJacket.emissive.set(jacketColor);
      matPackStrip.color.set(jacketColor);
      halo.material.color.set(jacketColor);
      if (which === 'player') {
        this.characterLight.color.set('#f8fafc');
      }
    }
    if (skinColor) {
      matSkin.color.set(skinColor);
      matSkin.emissive.set(skinColor);
    }
    if (hairColor) matHair.color.set(hairColor);
  }

  resize() {
    const w = Math.max(
      1,
      this.container.clientWidth || 0,
      window.innerWidth || 0,
      document.documentElement.clientWidth || 0
    );
    const h = Math.max(
      1,
      this.container.clientHeight || 0,
      window.innerHeight || 0,
      document.documentElement.clientHeight || 0
    );
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
    if (this.board) {
      this.defaultCamDistance = this._computeFitDistance(this.board.radius);
      if (this.menuShowcaseActive || w <= 780) {
        this.resetCamera({ instant: true });
      }
    }
  }

  clearBoard() {
    while (this.boardGroup.children.length > 0) {
      this.boardGroup.remove(this.boardGroup.children.pop());
    }
    this.rooms.clear();
    this.interiorEdges = [];
    this.outerEdges = [];
    this.cornerPosts.clear();
    this.pickMeshes = [];
    this.explosionParticles = [];
    this.teleportRings = [];
    this.hoveredKey = null;
    this.hoverRing = null;
    this.startMarkerSprite = null;
    this.exitMarkerSprite = null;
    this.fxLight.intensity = 0;
    this.clearRemotePlayers();
  }

  setPlayerCrossfireBadge({ visible = false, label = 'YOU', color = '#0ea5e9' } = {}) {
    if (!this.playerIdentitySprite) return;
    if (!visible) {
      this.playerIdentitySprite.visible = false;
      return;
    }
    const key = `${label}|${color}`;
    if (this.playerIdentitySprite.userData.tagKey !== key) {
      if (this.playerIdentitySprite.material.map) {
        this.playerIdentitySprite.material.map.dispose();
      }
      this.playerIdentitySprite.material.map = makeIdentityTagTexture(label, color, { isYou: true });
      this.playerIdentitySprite.material.needsUpdate = true;
      this.playerIdentitySprite.userData.tagKey = key;
    }
    this.playerIdentitySprite.visible = true;
  }

  _cellSurfaceY(cellKey) {
    const room = this.rooms.get(cellKey);
    if (!room) return 0;
    return room.lidMesh && room.lidMesh.visible ? LID_HEIGHT + 0.02 : 0;
  }

  clearRemotePlayers() {
    for (const entry of this.remotePlayers.values()) {
      if (entry.group && entry.group.parent) {
        entry.group.parent.remove(entry.group);
      }
    }
    this.remotePlayers.clear();
  }

  upsertRemotePlayer(
    peerId,
    {
      name = 'Player',
      icon = '',
      jacketColor = '#f43f5e',
      skinColor = '#f5cba7',
      hairColor = '#1e293b',
      cellKey = null,
      visible = true,
    } = {}
  ) {
    if (!peerId) return;
    let entry = this.remotePlayers.get(peerId);

    if (!entry) {
      const group = this._createCharacterPiece({
        jacketColor,
        skinColor,
        hairColor,
        themeId: this.activeThemeId,
      });
      // Invisible generous hover hit cylinder around the bigger character so hovering reveals their name cleanly!
      const hitMesh = new THREE.Mesh(
        new THREE.CylinderGeometry(2.35, 2.35, 6.4, 10),
        new THREE.MeshBasicMaterial({ visible: false })
      );
      hitMesh.position.y = 3.2;
      hitMesh.userData = { remotePeerId: peerId };
      group.add(hitMesh);

      // Clear color-coded identity badge floating above each opponent in Crossfire Duel so it's obvious who's who!
      const tagLabel = `${icon ? `${icon} ` : ''}${name}`.trim();
      const tagSprite = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: makeIdentityTagTexture(tagLabel, jacketColor, { isYou: false }),
          transparent: true,
          depthTest: false,
          depthWrite: false,
        })
      );
      tagSprite.scale.set(6.8, 1.95, 1);
      tagSprite.position.set(0, 7.6, 0);
      tagSprite.renderOrder = 13;
      tagSprite.userData.tagKey = `${tagLabel}|${jacketColor}`;
      group.add(tagSprite);

      entry = {
        peerId,
        group,
        hitMesh,
        tagSprite,
        name,
        icon,
        jacketColor,
        cellKey: null,
        pos: new THREE.Vector3(0, 0, 0),
        fromPos: new THREE.Vector3(0, 0, 0),
        toPos: new THREE.Vector3(0, 0, 0),
        yaw: Math.PI / 2,
        isJumping: false,
        jumpProgress: 0,
        jumpHeight: 0,
        hopParity: 1,
        alive: true,
      };
      this.remotePlayers.set(peerId, entry);
      this.boardGroup.add(group);
    } else {
      entry.name = name;
      entry.icon = icon;
      entry.jacketColor = jacketColor;
      const { matJacket, matSkin, matHair, matPackStrip, halo } = entry.group.userData;
      if (jacketColor) {
        matJacket.color.set(jacketColor);
        matJacket.emissive.set(jacketColor);
        matPackStrip.color.set(jacketColor);
        halo.material.color.set(jacketColor);
      }
      if (skinColor) {
        matSkin.color.set(skinColor);
        matSkin.emissive.set(skinColor);
      }
      if (hairColor) matHair.color.set(hairColor);

      // Refresh Crossfire opponent floating identity pill if name/icon/color changed
      if (entry.tagSprite) {
        const tagLabel = `${icon ? `${icon} ` : ''}${name}`.trim();
        const tagKey = `${tagLabel}|${jacketColor}`;
        if (entry.tagSprite.userData.tagKey !== tagKey) {
          if (entry.tagSprite.material.map) entry.tagSprite.material.map.dispose();
          entry.tagSprite.material.map = makeIdentityTagTexture(tagLabel, jacketColor, {
            isYou: false,
          });
          entry.tagSprite.material.needsUpdate = true;
          entry.tagSprite.userData.tagKey = tagKey;
        }
      }

      if (!entry.group.parent) {
        this.boardGroup.add(entry.group);
      }
    }

    entry.group.visible = Boolean(visible && entry.alive);

    if (cellKey && this.board?.cells.has(cellKey) && entry.cellKey === null) {
      const cell = this.board.cells.get(cellKey);
      const { x, z } = hexToWorld(cell.q, cell.r);
      const y = this._cellSurfaceY(cellKey);
      entry.cellKey = cellKey;
      entry.pos.set(x, y, z);
      entry.fromPos.set(x, y, z);
      entry.toPos.set(x, y, z);
      entry.group.position.set(x, y, z);
      // Face toward center of honeycomb initially
      entry.yaw = Math.atan2(-x, -z);
      entry.group.rotation.y = entry.yaw;
    }
  }

  removeRemotePlayer(peerId) {
    const entry = this.remotePlayers.get(peerId);
    if (!entry) return;
    if (entry.group && entry.group.parent) {
      entry.group.parent.remove(entry.group);
    }
    this.remotePlayers.delete(peerId);
  }

  /**
   * Returns peerIds of visible remote players under the cursor (either directly hitting their
   * 3D character mesh or standing on the hovered hex cell).
   */
  pickRemotePlayersAtClientPos(clientX, clientY, pickedHexKey = null) {
    const found = new Set();
    const hitMeshes = [];
    for (const entry of this.remotePlayers.values()) {
      if (!entry.group.visible || !entry.alive) continue;
      if (pickedHexKey && entry.cellKey === pickedHexKey) {
        found.add(entry.peerId);
      }
      if (entry.hitMesh) {
        hitMeshes.push(entry.hitMesh);
      }
    }

    if (hitMeshes.length > 0) {
      const rect = this.renderer.domElement.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        this._ndc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
        this._ndc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
        this.raycaster.setFromCamera(this._ndc, this.camera);
        const hits = this.raycaster.intersectObjects(hitMeshes, false);
        for (const h of hits) {
          const pid = h.object?.userData?.remotePeerId;
          if (pid) found.add(pid);
        }
      }
    }

    return [...found];
  }

  animateRemoteJump(peerId, fromKey, toKey) {
    const entry = this.remotePlayers.get(peerId);
    if (!entry || !this.board) return;
    const toCell = this.board.cells.get(toKey);
    if (!toCell) return;

    const toWorld = hexToWorld(toCell.q, toCell.r);
    const toY = this._cellSurfaceY(toKey);

    let fromX = entry.pos.x;
    let fromY = entry.pos.y;
    let fromZ = entry.pos.z;
    if (!entry.cellKey && fromKey && this.board.cells.has(fromKey)) {
      const fc = this.board.cells.get(fromKey);
      const fw = hexToWorld(fc.q, fc.r);
      fromX = fw.x;
      fromY = this._cellSurfaceY(fromKey);
      fromZ = fw.z;
    }

    entry.alive = true;
    entry.group.visible = true;
    entry.cellKey = toKey;
    entry.fromPos.set(fromX, fromY, fromZ);
    entry.toPos.set(toWorld.x, toY, toWorld.z);

    if (Math.hypot(toWorld.x - fromX, toWorld.z - fromZ) < 0.15) {
      entry.pos.copy(entry.toPos);
      entry.group.position.copy(entry.toPos);
      entry.isJumping = false;
      entry.jumpProgress = 0;
      entry.jumpHeight = 0;
      return;
    }

    entry.isJumping = true;
    entry.jumpProgress = 0;
    entry.jumpHeight = 0;
    entry.hopParity *= -1;
  }

  respawnRemotePlayer(peerId, cellKey) {
    const entry = this.remotePlayers.get(peerId);
    if (!entry || !this.board) return;
    const cell = this.board.cells.get(cellKey);
    if (!cell) return;

    const { x, z } = hexToWorld(cell.q, cell.r);
    const y = this._cellSurfaceY(cellKey);
    entry.alive = true;
    entry.cellKey = cellKey;
    entry.isJumping = false;
    entry.jumpProgress = 0;
    entry.jumpHeight = 0;
    entry.pos.set(x, y, z);
    entry.fromPos.set(x, y, z);
    entry.toPos.set(x, y, z);
    entry.yaw = Math.atan2(-x, -z);
    entry.group.position.set(x, y, z);
    entry.group.rotation.y = entry.yaw;
    entry.group.visible = true;

    // Subtle arrival ring pulse
    const ringGeo = new THREE.RingGeometry(0.55, 0.92, 24);
    ringGeo.rotateX(-Math.PI / 2);
    const ringMat = new THREE.MeshBasicMaterial({
      color: entry.jacketColor || '#f43f5e',
      transparent: true,
      opacity: 0.9,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const ringMesh = new THREE.Mesh(ringGeo, ringMat);
    ringMesh.position.set(x, y + 0.2, z);
    this.boardGroup.add(ringMesh);
    this.teleportRings.push({ mesh: ringMesh, life: 1.0 });
  }

  triggerRemoteExplosion(peerId, cellKey) {
    const entry = this.remotePlayers.get(peerId);
    const targetKey = cellKey || entry?.cellKey;
    if (entry) {
      entry.alive = false;
      entry.isJumping = false;
      entry.group.visible = false;
    }
    const cell = targetKey ? this.board?.cells.get(targetKey) : null;
    if (!cell) return;
    const { x, z } = hexToWorld(cell.q, cell.r);
    const baseY = this._cellSurfaceY(targetKey);
    const accent = entry?.jacketColor || '#f43f5e';

    const sparkGeo = new THREE.OctahedronGeometry(0.26, 0);
    const colors = [accent, '#ef4444', '#fbbf24', '#f8fafc'];
    for (let i = 0; i < 28; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: colors[i % colors.length],
        transparent: true,
        opacity: 1,
      });
      const mesh = new THREE.Mesh(sparkGeo, mat);
      mesh.position.set(x, baseY + 1.3, z);
      const a = Math.random() * Math.PI * 2;
      const spd = 3.2 + Math.random() * 8.5;
      const vy = 4.5 + Math.random() * 8.5;
      this.boardGroup.add(mesh);
      this.explosionParticles.push({
        mesh,
        vx: Math.cos(a) * spd,
        vy,
        vz: Math.sin(a) * spd,
        rx: (Math.random() - 0.5) * 11,
        ry: (Math.random() - 0.5) * 11,
        rz: 0,
        life: 1.05,
        decay: 0.95,
        bounce: true,
      });
    }
  }

  buildBoard(board) {
    this.clearBoard();
    this.board = board;

    this.defaultCamDistance = this._computeFitDistance(board.radius);
    this.resetCamera({ instant: true });

    // Clean hexagonal geometries (lids fit flush wall-to-wall -> no inner shadow gap or neighbor conflicts!)
    const floorGeo = createHexDiskGeometry(HEX_RADIUS_WORLD * 0.99);
    const lidGeo = createHexDiskGeometry(HEX_RADIUS_WORLD * 0.955);
    const badgeGeo = createHexDiskGeometry(HEX_RADIUS_WORLD * 0.78);
    const pickGeo = createHexDiskGeometry(HEX_RADIUS_WORLD * 0.96);
    const hoverRingGeo = createHexRingGeometry(HEX_RADIUS_WORLD * 0.78, HEX_RADIUS_WORLD * 0.93);

    // Solid full-height architectural wall geometries (no doors — clear, crisp, conflict-free honeycomb walls!)
    const solidWallGeo = new THREE.BoxGeometry(EDGE_SPAN, WALL_HEIGHT, WALL_THICKNESS);
    const topRimBarGeo = new THREE.BoxGeometry(EDGE_SPAN, 0.1, WALL_THICKNESS + 0.04);
    const postGeo = new THREE.CylinderGeometry(POST_RADIUS, POST_RADIUS, WALL_HEIGHT, 6);
    const postCapGeo = new THREE.CylinderGeometry(POST_RADIUS + 0.02, POST_RADIUS + 0.02, 0.104, 6);

    // 3D Red Flag beacon shared geometries
    const poleGeo = new THREE.CylinderGeometry(0.08, 0.1, 1.85, 8);
    const pennantGeo = new THREE.ConeGeometry(0.55, 1.05, 3);
    pennantGeo.rotateZ(-Math.PI / 2);

    // 1. Build deduplicated corner posts across all hex vertices (0.004m cap lift eliminates coplanar corner z-fighting!)
    for (const cell of board.cells.values()) {
      const { x, z } = hexToWorld(cell.q, cell.r);
      const corners = hexCorners(x, z, HEX_RADIUS_WORLD);
      for (const c of corners) {
        const vKey = vertexKey(c.x, c.z);
        if (!this.cornerPosts.has(vKey)) {
          const post = new THREE.Mesh(postGeo, this.matPost);
          post.position.set(c.x, WALL_HEIGHT / 2, c.z);
          this.boardGroup.add(post);

          const capMat = new THREE.MeshBasicMaterial({ color: '#6882a3' });
          const cap = new THREE.Mesh(postCapGeo, capMat);
          cap.position.set(c.x, WALL_HEIGHT + 0.052, c.z);
          this.boardGroup.add(cap);

          this.cornerPosts.set(vKey, { capMat, touchingCells: new Set([cell.key]) });
        } else {
          this.cornerPosts.get(vKey).touchingCells.add(cell.key);
        }
      }
    }

    // 2. Build rooms
    for (const cell of board.cells.values()) {
      const { x, z } = hexToWorld(cell.q, cell.r);
      const roomGroup = new THREE.Group();
      roomGroup.position.set(x, 0, z);

      const floorMesh = new THREE.Mesh(floorGeo, this.matFloor);
      roomGroup.add(floorMesh);

      // Floor clue/label text (transparent overlay directly on room floor — no inner hexagon!)
      const badgeMat = new THREE.MeshBasicMaterial({
        transparent: true,
        depthWrite: false,
      });
      const badgeMesh = new THREE.Mesh(badgeGeo, badgeMat);
      badgeMesh.position.y = 0.035;
      badgeMesh.visible = false;
      roomGroup.add(badgeMesh);

      // Exact hexagonal vault lid (no square overhang -> zero adjacent wall/room conflicts!)
      const lidMat = new THREE.MeshBasicMaterial({
        map: this.lidTextures.hidden,
      });
      const lidMesh = new THREE.Mesh(lidGeo, lidMat);
      lidMesh.position.y = LID_HEIGHT;
      roomGroup.add(lidMesh);

      // 3D Red Flag Beacon
      const flagGroup = new THREE.Group();
      flagGroup.position.y = LID_HEIGHT;
      flagGroup.visible = false;
      const pole = new THREE.Mesh(
        poleGeo,
        new THREE.MeshStandardMaterial({ color: '#e2e8f0', metalness: 0.7, roughness: 0.3 })
      );
      pole.position.y = 0.92;
      flagGroup.add(pole);

      const pennant = new THREE.Mesh(
        pennantGeo,
        new THREE.MeshStandardMaterial({
          color: '#ef4444',
          emissive: '#dc2626',
          emissiveIntensity: 0.9,
          roughness: 0.3,
        })
      );
      pennant.position.set(0.48, 1.48, 0);
      flagGroup.add(pennant);

      const flagRing = new THREE.Mesh(
        new THREE.RingGeometry(0.45, 0.68, 6),
        new THREE.MeshBasicMaterial({ color: '#ef4444', side: THREE.DoubleSide })
      );
      flagRing.rotation.x = -Math.PI / 2;
      flagRing.position.y = 0.06;
      flagGroup.add(flagRing);
      roomGroup.add(flagGroup);

      // Theme-specific 3D Bomb Model (matches the player's chosen Background Style!)
      const bombGroup = new THREE.Group();
      bombGroup.position.y = 1.05;
      bombGroup.visible = false;
      bombGroup.add(this._buildThemedBombVisual(this.activeThemeId));
      roomGroup.add(bombGroup);

      // Dedicated invisible hex pick mesh (cylinder glow on Exit removed so EXIT text stays completely clear!)
      const pickMesh = new THREE.Mesh(
        pickGeo,
        new THREE.MeshBasicMaterial({ visible: false })
      );
      pickMesh.position.y = LID_HEIGHT;
      pickMesh.userData = { cellKey: cell.key };
      roomGroup.add(pickMesh);
      this.pickMeshes.push(pickMesh);

      this.boardGroup.add(roomGroup);
      this.rooms.set(cell.key, {
        cell,
        group: roomGroup,
        badgeMesh,
        badgeMat,
        lidMesh,
        lidMat,
        flagGroup,
        bombGroup,
        pickMesh,
      });
    }

    // 3. Build solid non-overlapping walls on every hex edge (outer and interior — doors completely filled!)
    const builtEdges = new Set();

    for (const cell of board.cells.values()) {
      const cPos = hexToWorld(cell.q, cell.r);

      for (let dir = 0; dir < 6; dir++) {
        const nKey = cell.neighborByDir[dir];
        const normal = dirNormal(dir);
        const mx = cPos.x + normal.x * HEX_APOTHEM_WORLD;
        const mz = cPos.z + normal.z * HEX_APOTHEM_WORLD;
        const wallRotY = Math.atan2(normal.x, normal.z);

        if (!nKey) {
          const wallGroup = new THREE.Group();
          wallGroup.position.set(mx, 0, mz);
          wallGroup.rotation.y = wallRotY;

          const wall = new THREE.Mesh(solidWallGeo, this.matWall);
          wall.position.y = WALL_HEIGHT / 2;
          wallGroup.add(wall);

          const rimMat = new THREE.MeshBasicMaterial({ color: '#6882a3' });
          const topRim = new THREE.Mesh(topRimBarGeo, rimMat);
          topRim.position.y = WALL_HEIGHT + 0.05;
          wallGroup.add(topRim);

          this.boardGroup.add(wallGroup);
          this.outerEdges.push({ cellKey: cell.key, rimMat });
          continue;
        }

        const eKey = edgeKey(cell.key, nKey);
        if (builtEdges.has(eKey)) continue;
        builtEdges.add(eKey);

        const wallGroup = new THREE.Group();
        wallGroup.position.set(mx, 0, mz);
        wallGroup.rotation.y = wallRotY;

        const wall = new THREE.Mesh(solidWallGeo, this.matFrame);
        wall.position.y = WALL_HEIGHT / 2;
        wallGroup.add(wall);

        const rimMat = new THREE.MeshBasicMaterial({ color: '#6882a3' });
        const topRim = new THREE.Mesh(topRimBarGeo, rimMat);
        topRim.position.y = WALL_HEIGHT + 0.05;
        wallGroup.add(topRim);

        this.boardGroup.add(wallGroup);
        this.interiorEdges.push({ sideA: cell.key, sideB: nKey, rimMat });
      }
    }

    // 4. Crisp 3D Hover Highlight Hexagon (highlights ONLY valid reachable hexes — no path line!)
    this.hoverRingMat = new THREE.MeshBasicMaterial({
      color: '#22d3ee',
      transparent: true,
      opacity: 0.92,
    });
    this.hoverRing = new THREE.Mesh(hoverRingGeo, this.hoverRingMat);
    this.hoverRing.visible = false;
    this.boardGroup.add(this.hoverRing);

    // 5. Add player character pieces (restore visibility on new board / retry)
    this.character.visible = true;
    this.characterLight.intensity = 4.5;
    this.shockwaveRing = null;
    this.boardGroup.add(this.character);
    this.boardGroup.add(this.rivalCharacter);

    // 6. Always-visible floating START & EXIT signs placed cleanly just outside their outer hex rims (never covered by giant player models!)
    const placeEndpointSign = (cellKey, texture) => {
      const cell = board.cells.get(cellKey);
      if (!cell) return null;
      const { x, z } = hexToWorld(cell.q, cell.r);
      const len = Math.hypot(x, z) || 1;
      const outX = (x / len) * (HEX_RADIUS_WORLD * 1.14);
      const outZ = (z / len) * (HEX_RADIUS_WORLD * 1.14);
      const sprite = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: texture,
          transparent: true,
          depthTest: false,
          depthWrite: false,
        })
      );
      sprite.position.set(x + outX, 3.2, z + outZ);
      sprite.scale.set(6.2, 2.45, 1);
      sprite.renderOrder = 11;
      this.boardGroup.add(sprite);
      return sprite;
    };
    this.startMarkerSprite = placeEndpointSign(board.startKey, this.startMarkerTex);
    this.exitMarkerSprite = placeEndpointSign(board.goalKey, this.exitMarkerTex);
  }

  respawnPlayer() {
    this.character.visible = true;
    this.characterLight.intensity = 4.5;
  }

  setRivalVisible(visible) {
    this.rivalCharacter.visible = Boolean(visible);
  }

  setRivalTransform(x, z, yaw, jumpY = 0) {
    this.rivalPos.set(x, jumpY, z);
    this.rivalJumpHeight = jumpY;
    this.rivalYaw = yaw;
    this.rivalCharacter.position.set(x, 0, z);
    this.rivalCharacter.rotation.y = yaw;
  }

  /**
   * Teleports the rival/AI directly to `cellKey` with a crisp coral ring pulse VFX.
   */
  teleportRivalToCell(cellKey, offsetZ = 0) {
    const cell = this.board?.cells.get(cellKey);
    if (!cell) return null;
    const { x, z } = hexToWorld(cell.q, cell.r);
    const prevX = this.rivalPos.x;
    const prevZ = this.rivalPos.z;
    const targetZ = z + offsetZ;

    // Face direction of teleport travel if moved
    if (Math.hypot(x - prevX, targetZ - prevZ) > 0.2) {
      this.rivalYaw = Math.atan2(x - prevX, targetZ - prevZ);
    }

    this.setRivalTransform(x, targetZ, this.rivalYaw, 0);
    this.setRivalVisible(true);

    // Spawn expanding teleport ring matching rival's jacket color on arrival
    const rivalAccent = this.rivalCharacter?.userData?.matJacket?.color?.getStyle() || '#fb7185';
    const ringGeo = new THREE.RingGeometry(0.55, 0.92, 24);
    ringGeo.rotateX(-Math.PI / 2);
    const ringMat = new THREE.MeshBasicMaterial({
      color: rivalAccent,
      transparent: true,
      opacity: 0.92,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const ringMesh = new THREE.Mesh(ringGeo, ringMat);
    ringMesh.position.set(x, 0.22, targetZ);
    this.boardGroup.add(ringMesh);
    this.teleportRings.push({ mesh: ringMesh, life: 1.0 });

    return { x, z: targetZ };
  }

  triggerRivalExplosion(cellKey) {
    const cell = this.board?.cells.get(cellKey);
    if (!cell) return;
    const { x, z } = hexToWorld(cell.q, cell.r);
    this.rivalCharacter.visible = false;

    const sparkGeo = new THREE.OctahedronGeometry(0.24, 0);
    const colors = ['#f43f5e', '#fb7185', '#fbbf24', '#f8fafc'];
    for (let i = 0; i < 24; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: colors[i % colors.length],
        transparent: true,
        opacity: 1,
      });
      const mesh = new THREE.Mesh(sparkGeo, mat);
      mesh.position.set(x, 1.3, z);
      const a = Math.random() * Math.PI * 2;
      const spd = 3 + Math.random() * 8;
      const vy = 4 + Math.random() * 8;
      this.boardGroup.add(mesh);
      this.explosionParticles.push({
        mesh,
        vx: Math.cos(a) * spd,
        vy,
        vz: Math.sin(a) * spd,
        rx: (Math.random() - 0.5) * 10,
        ry: (Math.random() - 0.5) * 10,
        rz: 0,
        life: 1.0,
        decay: 1.0,
        bounce: true,
      });
    }
  }

  setCharacterTransform(x, z, yaw, jumpY = 0) {
    this.characterPos.set(x, jumpY, z);
    this.characterJumpHeight = jumpY;
    this.characterYaw = yaw;
    this.character.position.set(x, 0, z);
    this.character.rotation.y = yaw;
    this.characterLight.position.set(x, 3.4 + jumpY, z);
  }

  _computeFitDistance(radius) {
    const aspect = Math.max(0.4, this.camera.aspect || 1.0);
    const halfFovRad = THREE.MathUtils.degToRad(this.camera.fov * 0.5);
    const tanHalfFov = Math.tan(halfFovRad);
    const boardHalfW = (radius * 2 + 1) * HEX_APOTHEM_WORLD;
    const boardHalfH = (radius * 1.5 + 1) * HEX_RADIUS_WORLD;
    const padW = aspect < 0.85 ? 1.32 : 1.46;
    const padH = aspect < 0.85 ? 1.56 : 1.46;
    // Fits full honeycomb + floating START/EXIT markers cleanly on both portrait iPhone screens and desktop widescreen!
    const distW = (boardHalfW * padW) / (tanHalfFov * aspect);
    const distH = (boardHalfH * padH) / tanHalfFov;
    return Math.max(54, Math.min(340, Math.max(distW, distH)));
  }

  setMenuShowcase(active, { instant = false } = {}) {
    this.menuShowcaseActive = Boolean(active);
    if (this.board) {
      this.defaultCamDistance = this._computeFitDistance(this.board.radius);
    }
    if (this.menuShowcaseActive) {
      this._cameraTransitioning = false;
      this.camTargetDesired.set(0, 0, 0);
      this.camPolarDesired = Math.PI / 4; // Crisp 45-degree 3D angle!
      this.camDistanceDesired = this.defaultCamDistance * 0.84;
      if (instant) {
        this.camPolar = this.camPolarDesired;
        this.camDistance = this.camDistanceDesired;
        this.camTarget.copy(this.camTargetDesired);
      }
    } else {
      this.resetCamera({ instant });
    }
  }

  resetCamera({ instant = false, focusPos = null } = {}) {
    if (this.board) {
      this.defaultCamDistance = this._computeFitDistance(this.board.radius);
    }
    if (this.menuShowcaseActive) {
      this.camTargetDesired.set(0, 0, 0);
      this.camPolarDesired = Math.PI / 4;
      this.camDistanceDesired = this.defaultCamDistance * 0.84;
      if (instant) {
        this.camPolar = this.camPolarDesired;
        this.camDistance = this.camDistanceDesired;
        this.camTarget.copy(this.camTargetDesired);
      }
      return;
    }

    this.camAzimuthDesired = 0;
    this.camPolarDesired = 0.08;
    this.camDistanceDesired = this.defaultCamDistance;
    if (focusPos) {
      this.camTargetDesired.set(focusPos.x, 0, focusPos.z);
    } else {
      this.camTargetDesired.set(0, 0, 0);
    }
    if (instant) {
      this._cameraTransitioning = false;
      this.camAzimuth = 0;
      this.camPolar = 0.08;
      this.camDistance = this.camDistanceDesired;
      this.camTarget.copy(this.camTargetDesired);
    } else {
      this._cameraTransitioning = true;
    }
  }

  orbitCamera(deltaAzimuth, deltaPolar) {
    if (this.menuShowcaseActive) return;
    this._cameraTransitioning = false;
    this.camAzimuth += deltaAzimuth;
    this.camPolar = Math.max(0.04, Math.min(1.12, this.camPolar + deltaPolar));
  }

  panCamera(screenDx, screenDy) {
    const panScale = this.camDistance * 0.0018;
    const rightX = Math.cos(this.camAzimuth);
    const rightZ = -Math.sin(this.camAzimuth);
    const fwdX = -Math.sin(this.camAzimuth);
    const fwdZ = -Math.cos(this.camAzimuth);

    this.camTargetDesired.x -= (rightX * screenDx - fwdX * screenDy) * panScale;
    this.camTargetDesired.z -= (rightZ * screenDx - fwdZ * screenDy) * panScale;

    const maxPan = this.board ? HEX_RADIUS_WORLD * (this.board.radius * 1.8) : 40;
    this.camTargetDesired.x = Math.max(-maxPan, Math.min(maxPan, this.camTargetDesired.x));
    this.camTargetDesired.z = Math.max(-maxPan, Math.min(maxPan, this.camTargetDesired.z));
  }

  zoomCamera(delta) {
    this.camDistanceDesired = Math.max(18, Math.min(260, this.camDistanceDesired + delta));
  }

  pickHexAtClientPos(clientX, clientY) {
    const rect = this.renderer.domElement.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return null;
    this._ndc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    this._ndc.y = -((clientY - rect.top) / rect.height) * 2 + 1;

    this.raycaster.setFromCamera(this._ndc, this.camera);
    const hits = this.raycaster.intersectObjects(this.pickMeshes, false);
    if (hits.length > 0) {
      return hits[0].object.userData.cellKey;
    }
    return null;
  }

  /**
   * Highlights ONLY the target room's hexagon (no connecting path line).
   */
  setHoverHex(hoveredKey, status) {
    this.hoveredKey = hoveredKey;

    if (!hoveredKey || !status || !this.rooms.has(hoveredKey)) {
      if (this.hoverRing) this.hoverRing.visible = false;
      return;
    }

    const room = this.rooms.get(hoveredKey);
    const pos = hexToWorld(room.cell.q, room.cell.r);
    const y = room.lidMesh.visible ? LID_HEIGHT + 0.05 : 0.08;
    this.hoverRing.position.set(pos.x, y, pos.z);
    this.hoverRing.visible = true;

    const b = (BACKGROUND_THEMES[this.activeThemeId] || BACKGROUND_THEMES.default).board;
    if (status === 'flagged') this.hoverRingMat.color.set('#ef4444');
    else if (status === 'goal') this.hoverRingMat.color.set('#fbbf24');
    else if (status === 'frontier') this.hoverRingMat.color.set(b.qGlow);
    else this.hoverRingMat.color.set('#34d399');
  }

  _edgeRimColor(cellA, cellB, { detonatedKey }) {
    const board = this.board;
    const b = (BACKGROUND_THEMES[this.activeThemeId] || BACKGROUND_THEMES.default).board;
    // Uniform crisp wall outline across the board — only START (green), EXIT (gold), and detonated bomb (red) get accents so wall colors never conflict!
    if (detonatedKey && (cellA === detonatedKey || cellB === detonatedKey)) return '#ef4444';
    if (cellA === board.startKey || cellB === board.startKey) return '#34d399';
    if (cellA === board.goalKey || cellB === board.goalKey) return '#eab308';
    return b.rimWall;
  }

  syncState(state) {
    const board = this.board;
    if (!board) return;
    this._lastSyncState = state;
    const { visited, flags, gameOver, won, detonatedKey, currentRoomKey } = state;
    const b = (BACKGROUND_THEMES[this.activeThemeId] || BACKGROUND_THEMES.default).board;

    const frontier = new Set();
    for (const vKey of visited) {
      for (const nKey of board.cells.get(vKey).neighbors) {
        if (!visited.has(nKey)) frontier.add(nKey);
      }
    }

    // 1. Update rooms
    for (const [key, room] of this.rooms.entries()) {
      const isVisited = visited.has(key);
      const isFrontier = frontier.has(key);
      const isFlagged = flags.has(key);
      const isMine = board.mines.has(key);
      const isGoal = key === board.goalKey;
      const isStart = key === board.startKey;
      const revealBomb = key === detonatedKey || ((gameOver || won) && isMine);

      if (revealBomb) {
        room.lidMesh.visible = false;
        room.flagGroup.visible = false;
        room.bombGroup.visible = true;
        room.badgeMesh.visible = true;
        room.badgeMat.map = this.floorTextures.get('bomb');
        room.badgeMat.needsUpdate = true;
        room.pickMesh.position.y = 0.05;
      } else if (isGoal) {
        room.lidMesh.visible = false;
        room.flagGroup.visible = false;
        room.bombGroup.visible = false;
        room.badgeMesh.visible = false;
        room.pickMesh.position.y = 0.05;
      } else if (isStart) {
        room.lidMesh.visible = false;
        room.flagGroup.visible = false;
        room.bombGroup.visible = false;
        room.badgeMesh.visible = false;
        room.pickMesh.position.y = 0.05;
      } else if (isVisited) {
        room.lidMesh.visible = false;
        room.flagGroup.visible = false;
        room.bombGroup.visible = false;
        const clue = board.clues.get(key);
        if (clue === 0) {
          // Blank room: completely empty floor (no dot in the middle)
          room.badgeMesh.visible = false;
        } else {
          room.badgeMesh.visible = true;
          room.badgeMat.map = this.floorTextures.get(`clue-${clue}`);
          room.badgeMat.needsUpdate = true;
        }
        room.pickMesh.position.y = 0.05;
      } else {
        room.lidMesh.visible = true;
        room.badgeMesh.visible = false;
        room.bombGroup.visible = false;
        room.flagGroup.visible = isFlagged;
        room.pickMesh.position.y = LID_HEIGHT;

        const lidTex = isFlagged
          ? this.lidTextures.flagged
          : isFrontier
          ? this.lidTextures.frontier
          : this.lidTextures.hidden;

        if (room.lidMat.map !== lidTex) {
          room.lidMat.map = lidTex;
          room.lidMat.needsUpdate = true;
        }
      }
    }

    // 2. Update outer boundary wall rims
    for (const edge of this.outerEdges) {
      edge.rimMat.color.set(this._edgeRimColor(edge.cellKey, null, { detonatedKey }));
    }

    // 3. Update solid interior wall rims
    for (const edge of this.interiorEdges) {
      edge.rimMat.color.set(this._edgeRimColor(edge.sideA, edge.sideB, { detonatedKey }));
    }

    // 4. Update corner post caps to seamlessly match wall rims (zero patchy/conflicting colors!)
    for (const post of this.cornerPosts.values()) {
      let col = b.rimWall;
      const cellsArr = [...post.touchingCells];
      if (detonatedKey && cellsArr.includes(detonatedKey)) col = '#ef4444';
      else if (cellsArr.includes(board.startKey)) col = '#34d399';
      else if (cellsArr.includes(board.goalKey)) col = '#eab308';
      post.capMat.color.set(col);
    }

    // 5. Float the current room's number cleanly ABOVE the player's head whenever standing on a numbered hex!
    if (this.playerClueSprite) {
      const curClue =
        currentRoomKey &&
        currentRoomKey !== board.startKey &&
        currentRoomKey !== board.goalKey &&
        visited.has(currentRoomKey) &&
        !gameOver
          ? board.clues.get(currentRoomKey) || 0
          : 0;
      if (curClue >= 1 && curClue <= 6 && this.character.visible) {
        this.playerClueSprite.material.map = this.floatingClueTextures.get(curClue);
        this.playerClueSprite.material.needsUpdate = true;
        this.playerClueSprite.visible = true;
        if (this.playerIdentitySprite) {
          this.playerIdentitySprite.position.y = 10.1;
        }
      } else {
        this.playerClueSprite.visible = false;
        if (this.playerIdentitySprite) {
          this.playerIdentitySprite.position.y = 7.6;
        }
      }
    }
  }

  triggerExplosion(cellKey) {
    const cell = this.board.cells.get(cellKey);
    if (!cell) return;
    const { x, z } = hexToWorld(cell.q, cell.r);

    // Explode the player character piece!
    this.character.visible = false;
    this.characterLight.intensity = 0;

    this.fxLight.position.set(x, 3.2, z);
    this.fxLight.color.set('#ff3b30');
    this.fxLight.intensity = 24;
    this.shakeTime = 1.05;
    this.shakeIntensity = 0.95;

    // Expanding glowing blast shockwave ring
    const ringGeo = new THREE.RingGeometry(0.45, 1.0, 24);
    ringGeo.rotateX(-Math.PI / 2);
    const ringMat = new THREE.MeshBasicMaterial({
      color: '#ff6b35',
      transparent: true,
      opacity: 0.95,
      side: THREE.DoubleSide,
    });
    const ringMesh = new THREE.Mesh(ringGeo, ringMat);
    ringMesh.position.set(x, 0.25, z);
    this.boardGroup.add(ringMesh);
    this.shockwaveRing = { mesh: ringMesh, life: 1.0 };

    // 1. Tumbling 3D player character fragments (jacket, backpack, shoes, sparks)
    const pieceSpecs = [
      { geo: new THREE.BoxGeometry(0.42, 0.44, 0.3), color: '#0ea5e9', y: 1.4 },
      { geo: new THREE.BoxGeometry(0.36, 0.38, 0.26), color: '#0284c7', y: 1.2 },
      { geo: new THREE.BoxGeometry(0.44, 0.42, 0.22), color: '#334155', y: 1.35 },
      { geo: new THREE.BoxGeometry(0.26, 0.44, 0.26), color: '#1e293b', y: 0.65 },
      { geo: new THREE.BoxGeometry(0.26, 0.44, 0.26), color: '#1e293b', y: 0.65 },
      { geo: new THREE.BoxGeometry(0.26, 0.18, 0.36), color: '#f8fafc', y: 0.25 },
      { geo: new THREE.BoxGeometry(0.26, 0.18, 0.36), color: '#f8fafc', y: 0.25 },
      { geo: new THREE.SphereGeometry(0.26, 10, 8), color: '#f5cba7', y: 2.1 },
      { geo: new THREE.TetrahedronGeometry(0.26, 0), color: '#38bdf8', y: 1.5, emissive: true },
      { geo: new THREE.TetrahedronGeometry(0.24, 0), color: '#fbbf24', y: 1.6, emissive: true },
    ];

    for (const spec of pieceSpecs) {
      const mat = spec.emissive
        ? new THREE.MeshBasicMaterial({ color: spec.color, transparent: true, opacity: 1 })
        : new THREE.MeshStandardMaterial({
            color: spec.color,
            emissive: '#ef4444',
            emissiveIntensity: 0.45,
            roughness: 0.35,
            metalness: 0.5,
            transparent: true,
            opacity: 1,
          });
      const mesh = new THREE.Mesh(spec.geo, mat);
      mesh.position.set(x, spec.y, z);
      const a = Math.random() * Math.PI * 2;
      const spd = 4.5 + Math.random() * 7.5;
      const vy = 6.5 + Math.random() * 8.5;
      this.boardGroup.add(mesh);
      this.explosionParticles.push({
        mesh,
        vx: Math.cos(a) * spd,
        vy,
        vz: Math.sin(a) * spd,
        rx: (Math.random() - 0.5) * 14,
        ry: (Math.random() - 0.5) * 14,
        rz: (Math.random() - 0.5) * 14,
        life: 1.45,
        decay: 0.65,
        bounce: true,
      });
    }

    // 2. Fiery explosion blast sparks & embers
    const sparkGeo = new THREE.OctahedronGeometry(0.28, 0);
    const sparkColors = ['#ef4444', '#f97316', '#fbbf24', '#fff7ed'];
    for (let i = 0; i < 48; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: sparkColors[i % sparkColors.length],
        transparent: true,
        opacity: 1,
      });
      const mesh = new THREE.Mesh(sparkGeo, mat);
      mesh.position.set(x, 1.2 + Math.random() * 0.6, z);
      const a = Math.random() * Math.PI * 2;
      const spd = 3.5 + Math.random() * 11;
      const vy = 4 + Math.random() * 10;
      this.boardGroup.add(mesh);
      this.explosionParticles.push({
        mesh,
        vx: Math.cos(a) * spd,
        vy,
        vz: Math.sin(a) * spd,
        rx: (Math.random() - 0.5) * 10,
        ry: (Math.random() - 0.5) * 10,
        rz: 0,
        life: 1.0,
        decay: 0.95,
        bounce: false,
      });
    }
  }

  _syncCharacterPose(piece, jumpHeight) {
    if (!piece || !piece.visible || !piece.userData) return;
    const {
      bodyGroup,
      baseScale = 2.45,
      halo,
      innerRim,
      leftArmPivot,
      rightArmPivot,
      leftLegPivot,
      rightLegPivot,
    } = piece.userData;

    bodyGroup.position.y = jumpHeight;
    bodyGroup.rotation.set(0, 0, 0);
    bodyGroup.scale.setScalar(baseScale);

    if (leftArmPivot) leftArmPivot.rotation.set(0, 0, -0.06);
    if (rightArmPivot) rightArmPivot.rotation.set(0, 0, 0.06);
    if (leftLegPivot) leftLegPivot.rotation.set(0, 0, 0);
    if (rightLegPivot) rightLegPivot.rotation.set(0, 0, 0);

    halo.scale.set(1, 1, 1);
    halo.material.opacity = 0.86;
    if (innerRim) {
      innerRim.scale.set(1, 1, 1);
      innerRim.material.opacity = 0.92;
    }
  }

  update(dt, elapsed) {
    this._syncCharacterPose(this.character, this.characterJumpHeight);
    this._syncCharacterPose(this.rivalCharacter, this.rivalJumpHeight);

    // Update all live remote player pieces (Crossfire Duel mode)
    for (const entry of this.remotePlayers.values()) {
      if (!entry.group.visible) continue;

      if (entry.isJumping) {
        entry.jumpProgress += dt * 3.4;
        const dx = entry.toPos.x - entry.fromPos.x;
        const dz = entry.toPos.z - entry.fromPos.z;
        const targetYaw = Math.atan2(dx, dz);
        let diff = targetYaw - entry.yaw;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        entry.yaw += diff * Math.min(1, dt * 18);

        if (entry.jumpProgress >= 1) {
          entry.isJumping = false;
          entry.jumpProgress = 0;
          entry.jumpHeight = 0;
          const landY = this._cellSurfaceY(entry.cellKey);
          entry.toPos.y = landY;
          entry.pos.copy(entry.toPos);
          entry.group.position.copy(entry.pos);
          entry.group.rotation.y = entry.yaw;
        } else {
          const t = entry.jumpProgress;
          const smooth = t * t * (3 - 2 * t);
          entry.jumpHeight = Math.sin(Math.PI * t) * 3.0;
          entry.pos.x = entry.fromPos.x + dx * smooth;
          entry.pos.y = entry.fromPos.y + (entry.toPos.y - entry.fromPos.y) * smooth;
          entry.pos.z = entry.fromPos.z + dz * smooth;
          entry.group.position.copy(entry.pos);
          entry.group.rotation.y = entry.yaw;
        }
      } else if (entry.cellKey) {
        // Keep standing height synced if local player just uncovered the hex a remote player is standing on!
        const surfaceY = this._cellSurfaceY(entry.cellKey);
        entry.pos.y += (surfaceY - entry.pos.y) * Math.min(1, dt * 14);
        entry.group.position.y = entry.pos.y;
      }

      this._syncCharacterPose(entry.group, entry.jumpHeight);
    }

    // Animate active detailed background environment
    const activeBg = this.bgThemeGroups.get(this.activeThemeId);
    if (activeBg && activeBg.visible && activeBg.userData.animators) {
      for (const fn of activeBg.userData.animators) {
        fn(dt, elapsed);
      }
    }

    // Subtle pulse on hover ring
    if (this.hoverRing && this.hoverRing.visible) {
      this.hoverRingMat.opacity = 0.72 + 0.24 * Math.sin(elapsed * 6);
    }

    // Animate bombs & flags
    for (const room of this.rooms.values()) {
      if (room.bombGroup.visible) {
        room.bombGroup.rotation.y += dt * 1.8;
        room.bombGroup.position.y = 0.9 + Math.sin(elapsed * 4.5) * 0.12;
      }
      if (room.flagGroup.visible) {
        room.flagGroup.rotation.y = Math.sin(elapsed * 2.2) * 0.18;
      }
    }

    // Explosion shockwave ring & tumbling player fragments/sparks
    if (this.fxLight.intensity > 0) {
      this.fxLight.intensity = Math.max(0, this.fxLight.intensity - dt * 18);
    }
    if (this.shockwaveRing) {
      this.shockwaveRing.life -= dt * 1.4;
      const s = 1 + (1 - Math.max(0, this.shockwaveRing.life)) * 8.5;
      this.shockwaveRing.mesh.scale.set(s, s, 1);
      this.shockwaveRing.mesh.material.opacity = Math.max(0, this.shockwaveRing.life * 0.9);
      if (this.shockwaveRing.life <= 0) {
        this.boardGroup.remove(this.shockwaveRing.mesh);
        this.shockwaveRing = null;
      }
    }
    for (let i = this.teleportRings.length - 1; i >= 0; i--) {
      const tr = this.teleportRings[i];
      tr.life -= dt * 1.85;
      const s = 1 + (1 - Math.max(0, tr.life)) * 3.8;
      tr.mesh.scale.set(s, s, 1);
      tr.mesh.material.opacity = Math.max(0, tr.life * 0.9);
      if (tr.life <= 0) {
        this.boardGroup.remove(tr.mesh);
        this.teleportRings.splice(i, 1);
      }
    }
    for (let i = this.explosionParticles.length - 1; i >= 0; i--) {
      const p = this.explosionParticles[i];
      p.vy -= 18 * dt;
      p.mesh.position.x += p.vx * dt;
      p.mesh.position.y += p.vy * dt;
      p.mesh.position.z += p.vz * dt;
      if (p.mesh.position.y < 0.16) {
        p.mesh.position.y = 0.16;
        if (p.bounce) {
          p.vy = -p.vy * 0.42;
          p.vx *= 0.72;
          p.vz *= 0.72;
        } else {
          p.vy = 0;
        }
      }
      p.mesh.rotation.x += (p.rx || 0) * dt;
      p.mesh.rotation.y += (p.ry || 0) * dt;
      p.mesh.rotation.z += (p.rz || 0) * dt;
      p.life -= dt * (p.decay || 0.95);
      p.mesh.material.opacity = Math.max(0, Math.min(1, p.life));
      if (p.life <= 0) {
        this.boardGroup.remove(p.mesh);
        this.explosionParticles.splice(i, 1);
      }
    }

    // Smooth camera interpolation + 45-degree slow-orbit Start menu 3D showcase
    const damp = Math.min(1, dt * 8);
    if (this.menuShowcaseActive) {
      this.camAzimuth += dt * 0.22;
      this.camPolar += (Math.PI / 4 - this.camPolar) * damp;
      this.camDistanceDesired = this.defaultCamDistance * 0.84;
      this.camTargetDesired.set(0, 0, 0);
    } else if (this._cameraTransitioning) {
      let azDiff = this.camAzimuthDesired - this.camAzimuth;
      while (azDiff > Math.PI) azDiff -= Math.PI * 2;
      while (azDiff < -Math.PI) azDiff += Math.PI * 2;
      this.camAzimuth += azDiff * damp;
      this.camPolar += (this.camPolarDesired - this.camPolar) * damp;
      if (Math.abs(azDiff) < 0.002 && Math.abs(this.camPolarDesired - this.camPolar) < 0.002) {
        this.camAzimuth = this.camAzimuthDesired;
        this.camPolar = this.camPolarDesired;
        this._cameraTransitioning = false;
      }
    }
    this.camDistance += (this.camDistanceDesired - this.camDistance) * damp;
    this.camTarget.lerp(this.camTargetDesired, damp);

    let sx = 0;
    let sy = 0;
    if (this.shakeTime > 0) {
      this.shakeTime = Math.max(0, this.shakeTime - dt);
      const amt = this.shakeIntensity * (this.shakeTime / 0.85);
      sx = (Math.random() - 0.5) * amt;
      sy = (Math.random() - 0.5) * amt;
    }

    const horiz = this.camDistance * Math.sin(this.camPolar);
    const camX = this.camTarget.x + horiz * Math.sin(this.camAzimuth) + sx;
    const camY = this.camDistance * Math.cos(this.camPolar) + sy;
    const camZ = this.camTarget.z + horiz * Math.cos(this.camAzimuth);

    this.camera.position.set(camX, camY, camZ);
    this.camera.lookAt(this.camTarget.x, 0.3, this.camTarget.z);

    this.renderer.render(this.scene, this.camera);
  }
}
