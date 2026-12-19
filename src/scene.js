import * as THREE from 'three';
import {
  HEX_RADIUS_WORLD,
  HEX_APOTHEM_WORLD,
  hexToWorld,
  hexCorners,
  dirNormal,
  edgeKey,
} from './hex.js';

export const WALL_HEIGHT = 2.4;
export const LID_HEIGHT = 2.02;
export const WALL_THICKNESS = 0.26;
export const POST_RADIUS = 0.21;
export const EDGE_SPAN = HEX_RADIUS_WORLD - POST_RADIUS * 1.35; // strictly between corner posts -> zero corner overlap

export const BACKGROUND_THEMES = {
  default: {
    id: 'default',
    label: 'Default',
    bg: '#060a13',
    fog: '#060a13',
    fogDensity: 0.002,
    hemiSky: '#d8eeff',
    hemiGround: '#131d30',
    rim: '#38bdf8',
  },
  space: {
    id: 'space',
    label: 'Deep Space',
    bg: '#040712',
    fog: '#040712',
    fogDensity: 0.0014,
    hemiSky: '#dbeafe',
    hemiGround: '#11182f',
    rim: '#60a5fa',
  },
  indigo: {
    id: 'indigo',
    label: 'Cyber Grid',
    bg: '#090b22',
    fog: '#090b22',
    fogDensity: 0.0018,
    hemiSky: '#e0d7ff',
    hemiGround: '#1a1438',
    rim: '#a78bfa',
  },
  emerald: {
    id: 'emerald',
    label: 'Emerald Aurora',
    bg: '#031317',
    fog: '#031317',
    fogDensity: 0.0016,
    hemiSky: '#ccfbf1',
    hemiGround: '#0a2626',
    rim: '#34d399',
  },
  volcanic: {
    id: 'volcanic',
    label: 'Volcanic Dusk',
    bg: '#14070b',
    fog: '#14070b',
    fogDensity: 0.0017,
    hemiSky: '#fde68a',
    hemiGround: '#2b1015',
    rim: '#fb923c',
  },
  arctic: {
    id: 'arctic',
    label: 'Arctic Frost',
    bg: '#0e1b2e',
    fog: '#0e1b2e',
    fogDensity: 0.0015,
    hemiSky: '#f0f9ff',
    hemiGround: '#1d324d',
    rim: '#93c5fd',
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

const CLUE_COLORS = {
  0: '#22d3ee',
  1: '#38bdf8',
  2: '#34d399',
  3: '#f87171',
  4: '#a78bfa',
  5: '#fb923c',
  6: '#f43f5e',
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

function makeHexFloorTexture(text, subtext, accentColor, bgStyle = '#0c1526') {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  ctx.clearRect(0, 0, size, size);
  const cx = size / 2;
  const cy = size / 2;
  const rad = 248;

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
  ctx.fillStyle = bgStyle;
  ctx.fill();
  ctx.lineWidth = 14;
  ctx.strokeStyle = accentColor;
  ctx.stroke();
  ctx.restore();

  if (text) {
    ctx.save();
    ctx.fillStyle = accentColor;
    ctx.shadowColor = accentColor;
    ctx.shadowBlur = 16;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const mainSize = text.length > 2 ? 108 : 235;
    ctx.font = `900 ${mainSize}px "Segoe UI", system-ui, sans-serif`;
    ctx.fillText(text, cx, subtext ? cy - 22 : cy + 6);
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

function makeLidTexture(mode) {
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
    grad.addColorStop(0, '#223552');
    grad.addColorStop(1, '#142036');
  } else if (mode === 'flagged') {
    grad.addColorStop(0, '#4c1622');
    grad.addColorStop(1, '#260a12');
  } else {
    grad.addColorStop(0, '#111a2c');
    grad.addColorStop(1, '#09101d');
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

  // Subtle recessed inner hex frame
  ctx.beginPath();
  for (let i = 0; i < 6; i++) {
    const a = (Math.PI / 3) * i - Math.PI / 6;
    const x = cx + (rad - 24) * Math.cos(a);
    const y = cy + (rad - 24) * Math.sin(a);
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.lineWidth = 8;
  ctx.strokeStyle =
    mode === 'frontier'
      ? 'rgba(56, 189, 248, 0.48)'
      : mode === 'flagged'
      ? 'rgba(239, 68, 68, 0.85)'
      : 'rgba(51, 65, 85, 0.35)';
  ctx.stroke();

  if (mode === 'frontier') {
    ctx.beginPath();
    ctx.arc(cx, cy, 80, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(7, 12, 24, 0.72)';
    ctx.fill();
    ctx.lineWidth = 7;
    ctx.strokeStyle = '#7dd3fc';
    ctx.shadowColor = '#38bdf8';
    ctx.shadowBlur = 16;
    ctx.stroke();

    ctx.fillStyle = '#7dd3fc';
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
      500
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

    this.characterLight = new THREE.PointLight('#38bdf8', 4.5, 16, 1.4);
    this.scene.add(this.characterLight);

    this.fxLight = new THREE.PointLight('#ef4444', 0, 28, 1.2);
    this.scene.add(this.fxLight);

    // Cached floor badge textures (blank 0 rooms show clean empty floor; Start & Exit show centered text)
    this.floorTextures = new Map();
    for (let n = 1; n <= 6; n++) {
      this.floorTextures.set(
        `clue-${n}`,
        makeHexFloorTexture(String(n), '', CLUE_COLORS[n], '#0d182b')
      );
    }
    this.floorTextures.set('start', makeHexFloorTexture('START', '', '#34d399', '#07211a'));
    this.floorTextures.set('goal', makeHexFloorTexture('EXIT', '', '#fbbf24', '#261a05'));
    this.floorTextures.set('bomb', makeHexFloorTexture('✹', '', '#ef4444', '#2c090e'));

    // Cached vault lid textures
    this.lidTextures = {
      hidden: makeLidTexture('hidden'),
      frontier: makeLidTexture('frontier'),
      flagged: makeLidTexture('flagged'),
    };

    // Shared architectural materials
    this.matWall = new THREE.MeshStandardMaterial({
      color: '#1a263a',
      roughness: 0.52,
      metalness: 0.42,
    });
    this.matFrame = new THREE.MeshStandardMaterial({
      color: '#25354f',
      roughness: 0.44,
      metalness: 0.5,
    });
    this.matPost = new THREE.MeshStandardMaterial({
      color: '#223149',
      roughness: 0.45,
      metalness: 0.5,
    });
    this.matFloor = new THREE.MeshStandardMaterial({
      color: '#0e1624',
      roughness: 0.72,
      metalness: 0.25,
    });

    this.boardGroup = new THREE.Group();
    this.scene.add(this.boardGroup);

    // Camera parameters (starts in overhead bird's-eye view)
    this.camTarget = new THREE.Vector3(0, 0, 0);
    this.camTargetDesired = new THREE.Vector3(0, 0, 0);
    this.camAzimuth = 0;
    this.camPolar = 0.08;
    this.camDistance = 98;
    this.camDistanceDesired = 98;
    this.defaultCamDistance = 98;

    this.rooms = new Map();
    this.interiorEdges = [];
    this.outerEdges = [];
    this.cornerPosts = new Map();
    this.pickMeshes = [];
    this.explosionParticles = [];
    this.teleportRings = [];
    this.shakeTime = 0;
    this.shakeIntensity = 0;

    this.hoveredKey = null;
    this.hoverRing = null;
    // Starts solid/untransparent; user presses T to toggle transparency ON/OFF
    this.playerTransparent = false;
    this.character = this._createCharacterPiece({
      jacketColor: '#0ea5e9',
      skinColor: '#f5cba7',
      hairColor: '#1e293b',
    });
    this.characterPos = new THREE.Vector3(0, 0, 0);
    this.characterJumpHeight = 0;
    this.characterYaw = Math.PI / 2;

    // Rival human character for Multiplayer & VS AI Race mode
    this.rivalCharacter = this._createCharacterPiece({
      jacketColor: '#f43f5e',
      skinColor: '#f5cba7',
      hairColor: '#1e293b',
    });
    this.rivalCharacter.visible = false;
    this.rivalPos = new THREE.Vector3(0, 0, 0);
    this.rivalJumpHeight = 0;
    this.rivalYaw = Math.PI / 2;

    this.raycaster = new THREE.Raycaster();
    this._ndc = new THREE.Vector2();

    this._onResize = () => this.resize();
    window.addEventListener('resize', this._onResize);
  }

  _buildBackgroundThemeGroup(themeId) {
    const group = new THREE.Group();
    const animators = [];

    if (themeId === 'space') {
      // 1. Multi-colored crisp deep-space starfield
      const starCount = 700;
      const pos = new Float32Array(starCount * 3);
      const col = new Float32Array(starCount * 3);
      const palette = [
        new THREE.Color('#ffffff'),
        new THREE.Color('#93c5fd'),
        new THREE.Color('#c4b5fd'),
        new THREE.Color('#fde68a'),
      ];
      for (let i = 0; i < starCount; i++) {
        const r = 60 + Math.random() * 210;
        const a = Math.random() * Math.PI * 2;
        pos[i * 3] = Math.cos(a) * r;
        pos[i * 3 + 1] = -58 + Math.random() * 78;
        pos[i * 3 + 2] = Math.sin(a) * r;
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
          size: 1.55,
          vertexColors: true,
          transparent: true,
          opacity: 0.85,
          depthWrite: false,
        })
      );
      group.add(stars);

      // 2. Soft colorful nebula clouds glowing far below/around the honeycomb
      const nebTexBlue = makeSoftGlowTexture('rgba(56,189,248,0.34)', 'rgba(37,99,235,0.14)');
      const nebTexPurple = makeSoftGlowTexture('rgba(168,85,247,0.32)', 'rgba(109,40,217,0.12)');
      const nebTexPink = makeSoftGlowTexture('rgba(244,114,182,0.26)', 'rgba(190,24,93,0.1)');
      const nebSpecs = [
        { x: -62, y: -38, z: -48, s: 115, tex: nebTexBlue },
        { x: 68, y: -44, z: 36, s: 125, tex: nebTexPurple },
        { x: -35, y: -48, z: 62, s: 105, tex: nebTexPink },
        { x: 45, y: -36, z: -64, s: 95, tex: nebTexBlue },
      ];
      const nebGeo = new THREE.PlaneGeometry(1, 1);
      nebGeo.rotateX(-Math.PI / 2);
      for (const n of nebSpecs) {
        const mesh = new THREE.Mesh(
          nebGeo,
          new THREE.MeshBasicMaterial({ map: n.tex, transparent: true, depthWrite: false })
        );
        mesh.position.set(n.x, n.y, n.z);
        mesh.scale.set(n.s, 1, n.s);
        group.add(mesh);
      }

      // 3. Two distant orbiting ringed planets & asteroid specks
      const planetOrbit = new THREE.Group();
      const p1 = new THREE.Group();
      const p1Body = new THREE.Mesh(
        new THREE.SphereGeometry(6.8, 22, 18),
        new THREE.MeshStandardMaterial({ color: '#38bdf8', emissive: '#0c4a6e', roughness: 0.65 })
      );
      const p1Ring = new THREE.Mesh(
        new THREE.RingGeometry(9.2, 13.5, 36),
        new THREE.MeshBasicMaterial({
          color: '#7dd3fc',
          transparent: true,
          opacity: 0.42,
          side: THREE.DoubleSide,
        })
      );
      p1Ring.rotation.x = Math.PI * 0.42;
      p1Ring.rotation.y = 0.35;
      p1.add(p1Body, p1Ring);
      p1.position.set(-88, -14, -52);
      planetOrbit.add(p1);

      const p2 = new THREE.Mesh(
        new THREE.SphereGeometry(4.4, 20, 16),
        new THREE.MeshStandardMaterial({ color: '#c084fc', emissive: '#4c1d95', roughness: 0.6 })
      );
      p2.position.set(92, -18, 48);
      planetOrbit.add(p2);
      group.add(planetOrbit);

      animators.push((dt) => {
        stars.rotation.y += dt * 0.008;
        planetOrbit.rotation.y += dt * 0.025;
        p1Body.rotation.y += dt * 0.15;
      });
    } else if (themeId === 'indigo') {
      // Cyber Grid: infinite glowing neon wireframe grid + floating data cubes + perimeter neon rings
      const grid = new THREE.GridHelper(360, 48, '#a78bfa', '#312e81');
      grid.position.y = -20;
      grid.material.transparent = true;
      grid.material.opacity = 0.55;
      group.add(grid);

      const cyberGlow = new THREE.Mesh(
        new THREE.PlaneGeometry(175, 175).rotateX(-Math.PI / 2),
        new THREE.MeshBasicMaterial({
          map: makeSoftGlowTexture('rgba(139,92,246,0.28)', 'rgba(56,189,248,0.12)'),
          transparent: true,
          depthWrite: false,
        })
      );
      cyberGlow.position.y = -19.8;
      group.add(cyberGlow);

      // Outer concentric glowing neon circuit rings
      for (const rad of [68, 92, 118]) {
        const ring = new THREE.Mesh(
          new THREE.RingGeometry(rad, rad + 0.45, 6),
          new THREE.MeshBasicMaterial({
            color: rad === 92 ? '#38bdf8' : '#8b5cf6',
            transparent: true,
            opacity: 0.35,
            side: THREE.DoubleSide,
          })
        );
        ring.rotation.x = -Math.PI / 2;
        ring.position.y = -19.2;
        group.add(ring);
      }

      // Floating glowing neon data cubes rising gently around the outside
      const cubes = [];
      const cubeGeo = new THREE.BoxGeometry(1.15, 1.15, 1.15);
      for (let i = 0; i < 42; i++) {
        const a = (i / 42) * Math.PI * 2 + Math.random() * 0.2;
        const r = 64 + Math.random() * 62;
        const mesh = new THREE.Mesh(
          cubeGeo,
          new THREE.MeshBasicMaterial({
            color: i % 2 === 0 ? '#a78bfa' : '#22d3ee',
            transparent: true,
            opacity: 0.55,
            wireframe: i % 3 === 0,
          })
        );
        mesh.position.set(Math.cos(a) * r, -24 + Math.random() * 28, Math.sin(a) * r);
        group.add(mesh);
        cubes.push({ mesh, speed: 1.4 + Math.random() * 2.2 });
      }

      animators.push((dt, elapsed) => {
        for (const c of cubes) {
          c.mesh.position.y += dt * c.speed;
          c.mesh.rotation.x += dt * 0.7;
          c.mesh.rotation.y += dt * 0.9;
          if (c.mesh.position.y > 10) c.mesh.position.y = -24;
        }
        cyberGlow.material.opacity = 0.8 + Math.sin(elapsed * 1.4) * 0.15;
      });
    } else if (themeId === 'emerald') {
      // Emerald Aurora: glowing aurora curtains + translucent rings + floating bioluminescent motes
      const auroraTex1 = makeSoftGlowTexture('rgba(52,211,153,0.34)', 'rgba(6,182,212,0.14)');
      const auroraTex2 = makeSoftGlowTexture('rgba(45,212,191,0.30)', 'rgba(16,185,129,0.10)');
      const ribbons = [];
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        const r = 74 + (i % 2) * 20;
        const mesh = new THREE.Mesh(
          new THREE.PlaneGeometry(78, 30),
          new THREE.MeshBasicMaterial({
            map: i % 2 === 0 ? auroraTex1 : auroraTex2,
            transparent: true,
            opacity: 0.72,
            side: THREE.DoubleSide,
            depthWrite: false,
          })
        );
        mesh.position.set(Math.cos(a) * r, -16, Math.sin(a) * r);
        mesh.lookAt(0, -16, 0);
        group.add(mesh);
        ribbons.push({ mesh, baseY: -16, phase: i * 1.1 });
      }

      const pool = new THREE.Mesh(
        new THREE.PlaneGeometry(210, 210).rotateX(-Math.PI / 2),
        new THREE.MeshBasicMaterial({ map: auroraTex1, transparent: true, depthWrite: false })
      );
      pool.position.y = -28;
      group.add(pool);

      const moteCount = 260;
      const mPos = new Float32Array(moteCount * 3);
      for (let i = 0; i < moteCount; i++) {
        const a = Math.random() * Math.PI * 2;
        const r = 42 + Math.random() * 110;
        mPos[i * 3] = Math.cos(a) * r;
        mPos[i * 3 + 1] = -26 + Math.random() * 34;
        mPos[i * 3 + 2] = Math.sin(a) * r;
      }
      const mGeo = new THREE.BufferGeometry();
      mGeo.setAttribute('position', new THREE.BufferAttribute(mPos, 3));
      const motes = new THREE.Points(
        mGeo,
        new THREE.PointsMaterial({
          color: '#5eead4',
          size: 1.7,
          transparent: true,
          opacity: 0.78,
          depthWrite: false,
        })
      );
      group.add(motes);

      animators.push((dt, elapsed) => {
        motes.rotation.y += dt * 0.03;
        for (const r of ribbons) {
          r.mesh.position.y = r.baseY + Math.sin(elapsed * 0.9 + r.phase) * 3.2;
        }
      });
    } else if (themeId === 'volcanic') {
      // Volcanic Dusk: glowing lava pools below + obsidian spires around outside + rising fiery embers
      const lavaTex = makeSoftGlowTexture('rgba(249,115,22,0.44)', 'rgba(220,38,38,0.18)');
      const lavaSpecs = [
        { x: 0, z: 0, s: 170, y: -26 },
        { x: -65, z: -40, s: 105, y: -25 },
        { x: 68, z: 42, s: 110, y: -25 },
      ];
      const planeGeo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
      const lavaMeshes = [];
      for (const l of lavaSpecs) {
        const m = new THREE.Mesh(
          planeGeo,
          new THREE.MeshBasicMaterial({ map: lavaTex, transparent: true, depthWrite: false })
        );
        m.position.set(l.x, l.y, l.z);
        m.scale.set(l.s, 1, l.s);
        group.add(m);
        lavaMeshes.push(m);
      }

      // Obsidian volcanic spires around the far outer rim
      const spireMat = new THREE.MeshStandardMaterial({
        color: '#1c1014',
        emissive: '#7f1d1d',
        emissiveIntensity: 0.35,
        roughness: 0.85,
      });
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * Math.PI * 2 + 0.12;
        const r = 74 + (i % 3) * 14;
        const h = 14 + (i % 4) * 5;
        const spire = new THREE.Mesh(new THREE.ConeGeometry(4.2, h, 5), spireMat);
        spire.position.set(Math.cos(a) * r, -24 + h / 2, Math.sin(a) * r);
        spire.rotation.y = i * 0.7;
        group.add(spire);
      }

      // Rising fiery ash embers
      const emberCount = 260;
      const ePos = new Float32Array(emberCount * 3);
      for (let i = 0; i < emberCount; i++) {
        const a = Math.random() * Math.PI * 2;
        const r = 36 + Math.random() * 110;
        ePos[i * 3] = Math.cos(a) * r;
        ePos[i * 3 + 1] = -28 + Math.random() * 44;
        ePos[i * 3 + 2] = Math.sin(a) * r;
      }
      const eGeo = new THREE.BufferGeometry();
      eGeo.setAttribute('position', new THREE.BufferAttribute(ePos, 3));
      const embers = new THREE.Points(
        eGeo,
        new THREE.PointsMaterial({
          color: '#fb923c',
          size: 1.85,
          transparent: true,
          opacity: 0.85,
          depthWrite: false,
        })
      );
      group.add(embers);

      animators.push((dt, elapsed) => {
        const arr = eGeo.attributes.position.array;
        for (let i = 0; i < emberCount; i++) {
          arr[i * 3 + 1] += dt * (2.2 + (i % 5) * 0.55);
          if (arr[i * 3 + 1] > 16) arr[i * 3 + 1] = -28;
        }
        eGeo.attributes.position.needsUpdate = true;
        lavaMeshes[0].material.opacity = 0.78 + Math.sin(elapsed * 2.1) * 0.16;
      });
    } else if (themeId === 'arctic') {
      // Arctic Frost: glacial halo + floating faceted ice crystal shards + gently drifting snow
      const frostGlow = new THREE.Mesh(
        new THREE.PlaneGeometry(210, 210).rotateX(-Math.PI / 2),
        new THREE.MeshBasicMaterial({
          map: makeSoftGlowTexture('rgba(186,230,253,0.28)', 'rgba(56,189,248,0.10)'),
          transparent: true,
          depthWrite: false,
        })
      );
      frostGlow.position.y = -26;
      group.add(frostGlow);

      const crystalMat = new THREE.MeshStandardMaterial({
        color: '#bae6fd',
        emissive: '#0284c7',
        emissiveIntensity: 0.25,
        roughness: 0.2,
        metalness: 0.3,
        transparent: true,
        opacity: 0.72,
      });
      const crystals = [];
      const crystalGeo = new THREE.OctahedronGeometry(2.6, 0);
      for (let i = 0; i < 18; i++) {
        const a = (i / 18) * Math.PI * 2;
        const r = 72 + (i % 3) * 16;
        const c = new THREE.Mesh(crystalGeo, crystalMat);
        c.scale.set(0.75, 2.2 + (i % 3) * 0.5, 0.75);
        c.position.set(Math.cos(a) * r, -16 + (i % 4) * 3, Math.sin(a) * r);
        c.rotation.z = (Math.random() - 0.5) * 0.4;
        group.add(c);
        crystals.push({ mesh: c, baseY: c.position.y, phase: i * 0.9 });
      }

      const snowCount = 320;
      const sPos = new Float32Array(snowCount * 3);
      for (let i = 0; i < snowCount; i++) {
        const a = Math.random() * Math.PI * 2;
        const r = 28 + Math.random() * 125;
        sPos[i * 3] = Math.cos(a) * r;
        sPos[i * 3 + 1] = -26 + Math.random() * 48;
        sPos[i * 3 + 2] = Math.sin(a) * r;
      }
      const sGeo = new THREE.BufferGeometry();
      sGeo.setAttribute('position', new THREE.BufferAttribute(sPos, 3));
      const snow = new THREE.Points(
        sGeo,
        new THREE.PointsMaterial({
          color: '#e0f2fe',
          size: 1.5,
          transparent: true,
          opacity: 0.8,
          depthWrite: false,
        })
      );
      group.add(snow);

      animators.push((dt, elapsed) => {
        const arr = sGeo.attributes.position.array;
        for (let i = 0; i < snowCount; i++) {
          arr[i * 3 + 1] -= dt * (1.5 + (i % 4) * 0.4);
          if (arr[i * 3 + 1] < -26) arr[i * 3 + 1] = 22;
        }
        sGeo.attributes.position.needsUpdate = true;
        snow.rotation.y += dt * 0.015;
        for (const c of crystals) {
          c.mesh.rotation.y += dt * 0.35;
          c.mesh.position.y = c.baseY + Math.sin(elapsed * 1.1 + c.phase) * 1.4;
        }
      });
    }

    group.userData.animators = animators;
    this.bgRoot.add(group);
    return group;
  }

  setBackgroundTheme(themeId) {
    const id = BACKGROUND_THEMES[themeId] ? themeId : 'default';
    const theme = BACKGROUND_THEMES[id];
    this.activeThemeId = id;

    this.scene.background.set(theme.bg);
    if (this.scene.fog) {
      this.scene.fog.color.set(theme.fog);
      this.scene.fog.density = theme.fogDensity;
    }
    this.hemiLight.color.set(theme.hemiSky);
    this.hemiLight.groundColor.set(theme.hemiGround);
    this.rimLight.color.set(theme.rim);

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
  }

  _createCharacterPiece({
    jacketColor = '#0ea5e9',
    skinColor = '#f5cba7',
    hairColor = '#1e293b',
  } = {}) {
    const group = new THREE.Group();

    const charOpacity = this.playerTransparent ? 0.5 : 1.0;
    const haloOpacity = this.playerTransparent ? 0.45 : 0.82;

    const haloGeo = new THREE.RingGeometry(0.68, 0.9, 24);
    haloGeo.rotateX(-Math.PI / 2);
    const halo = new THREE.Mesh(
      haloGeo,
      new THREE.MeshBasicMaterial({
        color: jacketColor,
        transparent: true,
        opacity: haloOpacity,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    halo.position.y = 0.08;
    group.add(halo);

    const bodyGroup = new THREE.Group();

    const matSkin = new THREE.MeshStandardMaterial({
      color: skinColor,
      roughness: 0.55,
      metalness: 0.05,
      transparent: this.playerTransparent,
      opacity: charOpacity,
    });
    const matHair = new THREE.MeshStandardMaterial({
      color: hairColor,
      roughness: 0.7,
      metalness: 0.1,
      transparent: this.playerTransparent,
      opacity: charOpacity,
    });
    const matJacket = new THREE.MeshStandardMaterial({
      color: jacketColor,
      emissive: jacketColor,
      emissiveIntensity: 0.22,
      roughness: 0.45,
      metalness: 0.15,
      transparent: this.playerTransparent,
      opacity: charOpacity,
    });
    const matPants = new THREE.MeshStandardMaterial({
      color: '#1e293b',
      roughness: 0.65,
      metalness: 0.1,
      transparent: this.playerTransparent,
      opacity: charOpacity,
    });
    const matShoe = new THREE.MeshStandardMaterial({
      color: '#f8fafc',
      roughness: 0.4,
      metalness: 0.1,
      transparent: this.playerTransparent,
      opacity: charOpacity,
    });
    const matPack = new THREE.MeshStandardMaterial({
      color: '#334155',
      roughness: 0.55,
      metalness: 0.2,
      transparent: this.playerTransparent,
      opacity: charOpacity,
    });
    const matEye = new THREE.MeshBasicMaterial({
      color: '#0f172a',
      transparent: this.playerTransparent,
      opacity: charOpacity,
    });
    const matPackStrip = new THREE.MeshBasicMaterial({
      color: jacketColor,
      transparent: this.playerTransparent,
      opacity: charOpacity,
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

    const leftLegPivot = makeLeg(-0.2);
    const rightLegPivot = makeLeg(0.2);
    bodyGroup.add(leftLegPivot, rightLegPivot);

    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.86, 0.44), matJacket);
    torso.position.y = 1.35;
    bodyGroup.add(torso);

    const pack = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.62, 0.24), matPack);
    pack.position.set(0, 1.38, -0.32);
    bodyGroup.add(pack);

    const packStrip = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.1, 0.04), matPackStrip);
    packStrip.position.set(0, 1.44, -0.44);
    bodyGroup.add(packStrip);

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
    bodyGroup.add(leftArmPivot, rightArmPivot);

    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 0.16, 10), matSkin);
    neck.position.y = 1.84;
    bodyGroup.add(neck);

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.36, 16, 14), matSkin);
    head.position.y = 2.18;
    bodyGroup.add(head);

    const hairTop = new THREE.Mesh(
      new THREE.SphereGeometry(0.38, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.56),
      matHair
    );
    hairTop.position.set(0, 2.21, -0.02);
    bodyGroup.add(hairTop);

    const hairBack = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.34, 0.26), matHair);
    hairBack.position.set(0, 2.12, -0.22);
    bodyGroup.add(hairBack);

    const eyeGeo = new THREE.SphereGeometry(0.05, 8, 8);
    const leftEye = new THREE.Mesh(eyeGeo, matEye);
    leftEye.position.set(-0.12, 2.19, 0.33);
    const rightEye = new THREE.Mesh(eyeGeo, matEye);
    rightEye.position.set(0.12, 2.19, 0.33);
    bodyGroup.add(leftEye, rightEye);

    bodyGroup.traverse((obj) => {
      if (obj.isMesh) obj.renderOrder = 2;
    });
    group.add(bodyGroup);
    group.userData = {
      bodyGroup,
      halo,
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
        this.characterLight.color.set(jacketColor);
      }
    }
    if (skinColor) matSkin.color.set(skinColor);
    if (hairColor) matHair.color.set(hairColor);
  }

  setPlayerTransparency(enabled) {
    this.playerTransparent = Boolean(enabled);
    const opacity = this.playerTransparent ? 0.5 : 1.0;
    const haloOpacity = this.playerTransparent ? 0.45 : 0.82;

    for (const piece of [this.character, this.rivalCharacter]) {
      if (!piece || !piece.userData) continue;
      for (const mat of piece.userData.charMaterials) {
        mat.transparent = this.playerTransparent;
        mat.opacity = opacity;
        mat.depthWrite = true;
        mat.needsUpdate = true;
      }
      piece.userData.halo.material.opacity = haloOpacity;
      piece.userData.halo.material.needsUpdate = true;
    }
    return this.playerTransparent;
  }

  resize() {
    const w = this.container.clientWidth;
    const h = Math.max(1, this.container.clientHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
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
    this.fxLight.intensity = 0;
  }

  buildBoard(board) {
    this.clearBoard();
    this.board = board;

    this.defaultCamDistance = this._computeFitDistance(board.radius);
    this.resetCamera({ instant: true });

    // Clean hexagonal geometries (strictly inset inside walls -> zero neighbor conflicts!)
    const floorGeo = createHexDiskGeometry(HEX_RADIUS_WORLD * 0.99);
    const lidGeo = createHexDiskGeometry(HEX_RADIUS_WORLD * 0.91);
    const badgeGeo = createHexDiskGeometry(HEX_RADIUS_WORLD * 0.78);
    const pickGeo = createHexDiskGeometry(HEX_RADIUS_WORLD * 0.96);
    const hoverRingGeo = createHexRingGeometry(HEX_RADIUS_WORLD * 0.76, HEX_RADIUS_WORLD * 0.91);

    // Solid full-height architectural wall geometries (no doors — clean filled honeycomb walls!)
    const solidWallGeo = new THREE.BoxGeometry(EDGE_SPAN, WALL_HEIGHT, WALL_THICKNESS);
    const topRimBarGeo = new THREE.BoxGeometry(EDGE_SPAN, 0.09, WALL_THICKNESS + 0.02);
    const postGeo = new THREE.CylinderGeometry(POST_RADIUS, POST_RADIUS, WALL_HEIGHT, 6);
    const postCapGeo = new THREE.CylinderGeometry(POST_RADIUS + 0.01, POST_RADIUS + 0.01, 0.09, 6);

    // 3D Red Flag beacon shared geometries
    const poleGeo = new THREE.CylinderGeometry(0.08, 0.1, 1.85, 8);
    const pennantGeo = new THREE.ConeGeometry(0.55, 1.05, 3);
    pennantGeo.rotateZ(-Math.PI / 2);

    // 1. Build deduplicated corner posts across all hex vertices (zero overlapping wall joints!)
    for (const cell of board.cells.values()) {
      const { x, z } = hexToWorld(cell.q, cell.r);
      const corners = hexCorners(x, z, HEX_RADIUS_WORLD);
      for (const c of corners) {
        const vKey = vertexKey(c.x, c.z);
        if (!this.cornerPosts.has(vKey)) {
          const post = new THREE.Mesh(postGeo, this.matPost);
          post.position.set(c.x, WALL_HEIGHT / 2, c.z);
          this.boardGroup.add(post);

          const capMat = new THREE.MeshBasicMaterial({ color: '#1b3556' });
          const cap = new THREE.Mesh(postCapGeo, capMat);
          cap.position.set(c.x, WALL_HEIGHT + 0.045, c.z);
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

      // Floor clue badge (shown for Start, Goal, numbered rooms 1-6, and revealed bombs; blank 0 rooms stay empty)
      const badgeMat = new THREE.MeshBasicMaterial({
        transparent: false,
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

      // 3D Bomb Orb
      const bombGroup = new THREE.Group();
      bombGroup.position.y = 1.2;
      bombGroup.visible = false;
      const bombCore = new THREE.Mesh(
        new THREE.IcosahedronGeometry(0.85, 1),
        new THREE.MeshStandardMaterial({
          color: '#dc2626',
          emissive: '#ef4444',
          emissiveIntensity: 1.5,
          roughness: 0.25,
          metalness: 0.6,
        })
      );
      bombGroup.add(bombCore);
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

          const rimMat = new THREE.MeshBasicMaterial({ color: '#24364f' });
          const topRim = new THREE.Mesh(topRimBarGeo, rimMat);
          topRim.position.y = WALL_HEIGHT + 0.045;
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

        const rimMat = new THREE.MeshBasicMaterial({ color: '#1a283c' });
        const topRim = new THREE.Mesh(topRimBarGeo, rimMat);
        topRim.position.y = WALL_HEIGHT + 0.045;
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
  }

  respawnPlayer() {
    this.character.visible = true;
    this.characterLight.intensity = 4.5;
  }

  setRivalVisible(visible) {
    this.rivalCharacter.visible = Boolean(visible);
    if (visible) {
      this.setPlayerTransparency(this.playerTransparent);
    }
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
    const aspect = Math.max(0.7, this.camera.aspect || 1.6);
    const halfFovRad = THREE.MathUtils.degToRad(this.camera.fov * 0.5);
    const tanHalfFov = Math.tan(halfFovRad);
    const boardHalfW = (radius * 2 + 1) * HEX_APOTHEM_WORLD;
    const boardHalfH = (radius * 1.5 + 1) * HEX_RADIUS_WORLD;
    // Bird's-eye overhead framing with generous margin around the full honeycomb (supports up to Extreme 169 rooms)
    const distW = (boardHalfW * 1.44) / (tanHalfFov * aspect);
    const distH = (boardHalfH * 1.46) / tanHalfFov;
    return Math.max(54, Math.min(220, Math.max(distW, distH)));
  }

  resetCamera({ instant = false, focusPos = null } = {}) {
    if (this.board) {
      this.defaultCamDistance = this._computeFitDistance(this.board.radius);
    }
    this.camAzimuth = 0;
    this.camPolar = 0.08;
    this.camDistanceDesired = this.defaultCamDistance;
    if (focusPos) {
      this.camTargetDesired.set(focusPos.x, 0, focusPos.z);
    } else {
      this.camTargetDesired.set(0, 0, 0);
    }
    if (instant) {
      this.camDistance = this.camDistanceDesired;
      this.camTarget.copy(this.camTargetDesired);
    }
  }

  orbitCamera(deltaAzimuth, deltaPolar) {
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

    if (status === 'flagged') this.hoverRingMat.color.set('#ef4444');
    else if (status === 'goal') this.hoverRingMat.color.set('#fbbf24');
    else if (status === 'frontier') this.hoverRingMat.color.set('#38bdf8');
    else this.hoverRingMat.color.set('#34d399');
  }

  _edgeRimColor(cellA, cellB, { visited, flags, detonatedKey }) {
    const board = this.board;
    if (detonatedKey && (cellA === detonatedKey || cellB === detonatedKey)) return '#c9404a';
    if (cellA === board.startKey || cellB === board.startKey) return '#2ca378';
    if (cellA === board.goalKey || cellB === board.goalKey) return '#c99c35';
    if (flags.has(cellA) || (cellB && flags.has(cellB))) return '#c9404a';
    const aVis = visited.has(cellA);
    const bVis = cellB ? visited.has(cellB) : false;
    if (aVis && bVis) return '#4d647f';
    if (aVis || bVis) return '#3c526d';
    return '#1a283c';
  }

  syncState({ visited, flags, gameOver, won, detonatedKey }) {
    const board = this.board;
    if (!board) return;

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
        room.badgeMesh.visible = true;
        room.badgeMat.map = this.floorTextures.get('goal');
        room.badgeMat.needsUpdate = true;
        room.pickMesh.position.y = 0.05;
      } else if (isStart) {
        room.lidMesh.visible = false;
        room.flagGroup.visible = false;
        room.bombGroup.visible = false;
        room.badgeMesh.visible = true;
        room.badgeMat.map = this.floorTextures.get('start');
        room.badgeMat.needsUpdate = true;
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
      const col = this._edgeRimColor(edge.cellKey, null, { visited, flags, detonatedKey });
      edge.rimMat.color.set(col === '#1a283c' ? '#24364f' : col);
    }

    // 3. Update solid interior wall rims
    for (const edge of this.interiorEdges) {
      const rimColor = this._edgeRimColor(edge.sideA, edge.sideB, {
        visited,
        flags,
        detonatedKey,
      });
      edge.rimMat.color.set(rimColor);
    }

    // 4. Update corner post caps to seamlessly match subtle wall rims
    for (const post of this.cornerPosts.values()) {
      let col = '#1a283c';
      const cellsArr = [...post.touchingCells];
      if (detonatedKey && cellsArr.includes(detonatedKey)) col = '#c9404a';
      else if (cellsArr.includes(board.startKey)) col = '#2ca378';
      else if (cellsArr.includes(board.goalKey)) col = '#c99c35';
      else if (cellsArr.some((k) => flags.has(k))) col = '#c9404a';
      else if (cellsArr.some((k) => visited.has(k))) col = '#4d647f';
      else if (cellsArr.length < 3) col = '#24364f';
      post.capMat.color.set(col);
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

  _animateHumanPiece(piece, jumpHeight, elapsed, isJumping, jumpProgress, hopParity) {
    if (!piece || !piece.visible || !piece.userData) return;
    const {
      bodyGroup,
      halo,
      leftArmPivot,
      rightArmPivot,
      leftLegPivot,
      rightLegPivot,
    } = piece.userData;
    const baseHaloOpacity = this.playerTransparent ? 0.45 : 0.78;

    if (isJumping) {
      const arc = Math.sin(jumpProgress * Math.PI);
      bodyGroup.position.y = jumpHeight;
      bodyGroup.rotation.x = arc * 0.24;

      leftArmPivot.rotation.x = -arc * 1.35 * hopParity - arc * 0.45;
      rightArmPivot.rotation.x = arc * 1.15 * hopParity - arc * 0.45;
      leftArmPivot.rotation.z = -arc * 0.28;
      rightArmPivot.rotation.z = arc * 0.28;

      leftLegPivot.rotation.x = -arc * 0.95 * hopParity;
      rightLegPivot.rotation.x = arc * 0.95 * hopParity;

      const heightFactor = Math.max(0.35, 1 - jumpHeight * 0.14);
      halo.scale.set(heightFactor, heightFactor, 1);
      halo.material.opacity = baseHaloOpacity * heightFactor;
    } else {
      const breathe = Math.sin(elapsed * 2.8);
      bodyGroup.position.y = Math.max(0, breathe) * 0.04;
      bodyGroup.rotation.x = 0;

      leftArmPivot.rotation.x = breathe * 0.06;
      rightArmPivot.rotation.x = -breathe * 0.06;
      leftArmPivot.rotation.z = -0.08;
      rightArmPivot.rotation.z = 0.08;
      leftLegPivot.rotation.x = 0;
      rightLegPivot.rotation.x = 0;

      const haloScale = 1 + Math.sin(elapsed * 3.5) * 0.06;
      halo.scale.set(haloScale, haloScale, 1);
      halo.material.opacity = baseHaloOpacity;
    }
  }

  update(
    dt,
    elapsed,
    isJumping = false,
    jumpProgress = 0,
    hopParity = 1,
    rivalJumping = false,
    rivalJumpProgress = 0,
    rivalHopParity = 1
  ) {
    this._animateHumanPiece(
      this.character,
      this.characterJumpHeight,
      elapsed,
      isJumping,
      jumpProgress,
      hopParity
    );
    this._animateHumanPiece(
      this.rivalCharacter,
      this.rivalJumpHeight,
      elapsed + 1.2,
      rivalJumping,
      rivalJumpProgress,
      rivalHopParity
    );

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
        room.bombGroup.position.y = 1.2 + Math.sin(elapsed * 4.5) * 0.14;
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

    // Smooth camera interpolation
    const damp = Math.min(1, dt * 10);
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
