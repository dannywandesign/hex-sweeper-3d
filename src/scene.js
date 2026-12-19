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
export const DOOR_WIDTH = 1.96;
export const DOOR_HEIGHT = 1.9;
export const WALL_THICKNESS = 0.26;
export const POST_RADIUS = 0.21;
export const EDGE_SPAN = HEX_RADIUS_WORLD - POST_RADIUS * 1.35; // strictly between corner posts -> zero corner overlap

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
      320
    );

    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(container.clientWidth, container.clientHeight);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.18;
    container.appendChild(this.renderer.domElement);

    // Studio overhead lighting
    const hemi = new THREE.HemisphereLight('#d8eeff', '#131d30', 1.25);
    this.scene.add(hemi);

    const keyLight = new THREE.DirectionalLight('#e2f2ff', 1.15);
    keyLight.position.set(22, 48, 28);
    this.scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight('#38bdf8', 0.55);
    rimLight.position.set(-28, 30, -24);
    this.scene.add(rimLight);

    this.characterLight = new THREE.PointLight('#38bdf8', 4.5, 16, 1.4);
    this.scene.add(this.characterLight);

    this.fxLight = new THREE.PointLight('#ef4444', 0, 28, 1.2);
    this.scene.add(this.fxLight);

    // Cached floor badge textures
    this.floorTextures = new Map();
    for (let n = 0; n <= 6; n++) {
      this.floorTextures.set(
        `clue-${n}`,
        makeHexFloorTexture(
          n === 0 ? '·' : String(n),
          n === 0 ? 'CLEAR' : '',
          CLUE_COLORS[n],
          n === 0 ? '#0b1626' : '#0d182b'
        )
      );
    }
    this.floorTextures.set('goal', makeHexFloorTexture('★', 'EXIT', '#fbbf24', '#261a05'));
    this.floorTextures.set('bomb', makeHexFloorTexture('✹', 'BOMB', '#ef4444', '#2c090e'));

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

    // Camera parameters
    this.camTarget = new THREE.Vector3(0, 0, 0);
    this.camTargetDesired = new THREE.Vector3(0, 0, 0);
    this.camAzimuth = 0;
    this.camPolar = 0.68;
    this.camDistance = 72;
    this.camDistanceDesired = 72;
    this.defaultCamDistance = 72;

    this.rooms = new Map();
    this.doors = new Map();
    this.outerEdges = [];
    this.cornerPosts = new Map();
    this.pickMeshes = [];
    this.explosionParticles = [];
    this.shakeTime = 0;
    this.shakeIntensity = 0;

    this.hoveredKey = null;
    this.hoverRing = null;
    this.character = this._createCharacterPiece();
    this.characterPos = new THREE.Vector3(0, 0, 0);
    this.characterYaw = Math.PI / 2;

    this.raycaster = new THREE.Raycaster();
    this._ndc = new THREE.Vector2();

    this._onResize = () => this.resize();
    window.addEventListener('resize', this._onResize);
  }

  _createCharacterPiece() {
    const group = new THREE.Group();

    const haloGeo = new THREE.RingGeometry(0.68, 0.96, 24);
    haloGeo.rotateX(-Math.PI / 2);
    const halo = new THREE.Mesh(
      haloGeo,
      new THREE.MeshBasicMaterial({
        color: '#22d3ee',
        transparent: true,
        opacity: 0.85,
        side: THREE.DoubleSide,
      })
    );
    halo.position.y = 0.08;
    group.add(halo);

    const bodyGroup = new THREE.Group();

    const baseMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.42, 0.56, 0.34, 12),
      new THREE.MeshStandardMaterial({
        color: '#0f172a',
        emissive: '#0284c7',
        emissiveIntensity: 0.55,
        roughness: 0.3,
        metalness: 0.7,
      })
    );
    baseMesh.position.y = 0.22;
    bodyGroup.add(baseMesh);

    const torsoMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.32, 0.5, 1.15, 10),
      new THREE.MeshStandardMaterial({
        color: '#e2e8f0',
        emissive: '#38bdf8',
        emissiveIntensity: 0.22,
        roughness: 0.28,
        metalness: 0.45,
      })
    );
    torsoMesh.position.y = 0.96;
    bodyGroup.add(torsoMesh);

    const collarMesh = new THREE.Mesh(
      new THREE.TorusGeometry(0.35, 0.08, 10, 20),
      new THREE.MeshBasicMaterial({ color: '#22d3ee' })
    );
    collarMesh.rotation.x = Math.PI / 2;
    collarMesh.position.y = 1.48;
    bodyGroup.add(collarMesh);

    const headMesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.36, 18, 14),
      new THREE.MeshStandardMaterial({
        color: '#f8fafc',
        emissive: '#38bdf8',
        emissiveIntensity: 0.35,
        roughness: 0.2,
        metalness: 0.4,
      })
    );
    headMesh.position.y = 1.88;
    bodyGroup.add(headMesh);

    const visorMesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.42, 0.16, 0.22),
      new THREE.MeshBasicMaterial({ color: '#00f5ff' })
    );
    visorMesh.position.set(0, 1.9, 0.25);
    bodyGroup.add(visorMesh);

    const beaconMesh = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.24, 0),
      new THREE.MeshBasicMaterial({ color: '#67e8f9' })
    );
    beaconMesh.position.y = 2.85;
    bodyGroup.add(beaconMesh);

    group.add(bodyGroup);
    group.userData = { bodyGroup, halo, beaconMesh };
    return group;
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
    this.doors.clear();
    this.outerEdges = [];
    this.cornerPosts.clear();
    this.pickMeshes = [];
    this.explosionParticles = [];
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
    const startGlowRingGeo = createHexRingGeometry(HEX_RADIUS_WORLD * 0.74, HEX_RADIUS_WORLD * 0.88);
    const hoverRingGeo = createHexRingGeometry(HEX_RADIUS_WORLD * 0.76, HEX_RADIUS_WORLD * 0.91);

    // Architectural wall & uniform door geometries
    const outerWallGeo = new THREE.BoxGeometry(EDGE_SPAN, WALL_HEIGHT, WALL_THICKNESS);
    const pillarWidth = (EDGE_SPAN - DOOR_WIDTH) / 2;
    const pillarGeo = new THREE.BoxGeometry(pillarWidth, WALL_HEIGHT, WALL_THICKNESS);
    const lintelHeight = WALL_HEIGHT - DOOR_HEIGHT;
    const lintelGeo = new THREE.BoxGeometry(DOOR_WIDTH, lintelHeight, WALL_THICKNESS);
    const doorSlabGeo = new THREE.BoxGeometry(DOOR_WIDTH - 0.04, DOOR_HEIGHT - 0.04, 0.14);
    const doorSeamGeo = new THREE.BoxGeometry(0.06, DOOR_HEIGHT - 0.08, 0.16);

    // 100% uniform LED top rim bar & uniform door highlight bars (exact same height & size everywhere!)
    const topRimBarGeo = new THREE.BoxGeometry(EDGE_SPAN, 0.09, WALL_THICKNESS + 0.02);
    const doorLintelStripGeo = new THREE.BoxGeometry(DOOR_WIDTH, 0.09, WALL_THICKNESS + 0.06);
    const doorFloorStripGeo = new THREE.BoxGeometry(DOOR_WIDTH, 0.06, WALL_THICKNESS + 0.08);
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

      // Emerald inner floor glow outline specifically for the Start chamber (no "START" text!)
      let startRing = null;
      if (cell.key === board.startKey) {
        startRing = new THREE.Mesh(
          startGlowRingGeo,
          new THREE.MeshBasicMaterial({ color: '#34d399' })
        );
        startRing.position.y = 0.045;
        roomGroup.add(startRing);
      }

      // Floor clue badge (hidden for Start; shown for explored rooms, Goal, and revealed bombs)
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

      // Golden Exit beacon column
      let goalBeacon = null;
      if (cell.key === board.goalKey) {
        const beaconMat = new THREE.MeshBasicMaterial({
          color: '#fbbf24',
          transparent: true,
          opacity: 0.22,
          side: THREE.DoubleSide,
          depthWrite: false,
        });
        goalBeacon = new THREE.Mesh(
          new THREE.CylinderGeometry(1.15, 1.45, 5.2, 6, 1, true),
          beaconMat
        );
        goalBeacon.position.y = 2.6;
        roomGroup.add(goalBeacon);
      }

      // Dedicated invisible hex pick mesh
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
        goalBeacon,
        startRing,
        pickMesh,
      });
    }

    // 3. Build non-overlapping outer walls & uniform interior doorways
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

          const wall = new THREE.Mesh(outerWallGeo, this.matWall);
          wall.position.y = WALL_HEIGHT / 2;
          wallGroup.add(wall);

          const rimMat = new THREE.MeshBasicMaterial({ color: '#0ea5e9' });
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

        const doorGroup = new THREE.Group();
        doorGroup.position.set(mx, 0, mz);
        doorGroup.rotation.y = wallRotY;

        // Left & right doorway pillars (strictly inside EDGE_SPAN -> zero corner collision)
        const leftPillar = new THREE.Mesh(pillarGeo, this.matFrame);
        leftPillar.position.set(-(DOOR_WIDTH / 2 + pillarWidth / 2), WALL_HEIGHT / 2, 0);
        doorGroup.add(leftPillar);

        const rightPillar = new THREE.Mesh(pillarGeo, this.matFrame);
        rightPillar.position.set(DOOR_WIDTH / 2 + pillarWidth / 2, WALL_HEIGHT / 2, 0);
        doorGroup.add(rightPillar);

        // Flush top lintel
        const lintel = new THREE.Mesh(lintelGeo, this.matFrame);
        lintel.position.set(0, DOOR_HEIGHT + lintelHeight / 2, 0);
        doorGroup.add(lintel);

        // Uniform top hex wall rim bar (exact same height & thickness as outer walls)
        const rimMat = new THREE.MeshBasicMaterial({ color: '#1b3556' });
        const topRim = new THREE.Mesh(topRimBarGeo, rimMat);
        topRim.position.y = WALL_HEIGHT + 0.045;
        doorGroup.add(topRim);

        // Clear, consistent door indicator bars (identical length, height & width on every doorway!)
        const doorIndicatorMat = new THREE.MeshBasicMaterial({ color: '#22d3ee' });
        const lintelStrip = new THREE.Mesh(doorLintelStripGeo, doorIndicatorMat);
        lintelStrip.position.y = DOOR_HEIGHT + 0.045;
        doorGroup.add(lintelStrip);

        const floorStrip = new THREE.Mesh(doorFloorStripGeo, doorIndicatorMat);
        floorStrip.position.y = 0.03;
        doorGroup.add(floorStrip);

        // Vertically retracting blast door (drops cleanly into floor -> NEVER protrudes into neighbor rooms!)
        const doorPivot = new THREE.Group();
        const doorSlab = new THREE.Mesh(
          doorSlabGeo,
          new THREE.MeshStandardMaterial({
            color: '#203048',
            roughness: 0.42,
            metalness: 0.58,
          })
        );
        doorSlab.position.y = DOOR_HEIGHT / 2;
        doorPivot.add(doorSlab);

        const doorSeam = new THREE.Mesh(
          doorSeamGeo,
          new THREE.MeshBasicMaterial({ color: '#0c1526' })
        );
        doorSeam.position.y = DOOR_HEIGHT / 2;
        doorPivot.add(doorSeam);
        doorGroup.add(doorPivot);

        this.boardGroup.add(doorGroup);

        this.doors.set(eKey, {
          edgeKey: eKey,
          sideA: cell.key,
          sideB: nKey,
          doorPivot,
          rimMat,
          doorIndicatorMat,
          isOpen: false,
          openProgress: 0,
        });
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

    // 5. Add player character piece
    this.boardGroup.add(this.character);
  }

  setCharacterTransform(x, z, yaw) {
    this.characterPos.set(x, 0, z);
    this.characterYaw = yaw;
    this.character.position.set(x, 0, z);
    this.character.rotation.y = yaw;
    this.characterLight.position.set(x, 3.4, z);
  }

  _computeFitDistance(radius) {
    const aspect = Math.max(0.7, this.camera.aspect || 1.6);
    const halfFovRad = THREE.MathUtils.degToRad(this.camera.fov * 0.5);
    const tanHalfFov = Math.tan(halfFovRad);
    const boardHalfW = (radius * 2 + 1) * HEX_APOTHEM_WORLD;
    const boardHalfH = (radius * 1.5 + 1) * HEX_RADIUS_WORLD * Math.cos(0.68);
    // Start comfortably zoomed out so the whole honeycomb has clean breathing room
    const distW = (boardHalfW * 1.44) / (tanHalfFov * aspect);
    const distH = (boardHalfH * 1.68) / tanHalfFov;
    return Math.max(48, Math.min(165, Math.max(distW, distH)));
  }

  resetCamera({ instant = false, focusPos = null } = {}) {
    if (this.board) {
      this.defaultCamDistance = this._computeFitDistance(this.board.radius);
    }
    this.camAzimuth = 0;
    this.camPolar = 0.68;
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
    this.camPolar = Math.max(0.22, Math.min(1.12, this.camPolar + deltaPolar));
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
    this.camDistanceDesired = Math.max(18, Math.min(180, this.camDistanceDesired + delta));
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
    if (detonatedKey && (cellA === detonatedKey || cellB === detonatedKey)) return '#ef4444';
    if (cellA === board.startKey || cellB === board.startKey) return '#34d399';
    if (cellA === board.goalKey || cellB === board.goalKey) return '#fbbf24';
    if (flags.has(cellA) || (cellB && flags.has(cellB))) return '#ef4444';
    const aVis = visited.has(cellA);
    const bVis = cellB ? visited.has(cellB) : false;
    if (aVis && bVis) return '#38bdf8';
    if (aVis || bVis) return '#22d3ee';
    return '#183254';
  }

  syncState({ visited, flags, gameOver, won, detonatedKey, previewOpenEdge = null }) {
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
        // Start room: NO "START" text — highlighted purely by its emerald green light outline!
        room.lidMesh.visible = false;
        room.flagGroup.visible = false;
        room.bombGroup.visible = false;
        room.badgeMesh.visible = false;
        if (room.startRing) room.startRing.visible = true;
        room.pickMesh.position.y = 0.05;
      } else if (isVisited) {
        room.lidMesh.visible = false;
        room.flagGroup.visible = false;
        room.bombGroup.visible = false;
        room.badgeMesh.visible = true;
        const clue = board.clues.get(key);
        room.badgeMat.map = this.floorTextures.get(`clue-${clue}`);
        room.badgeMat.needsUpdate = true;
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
      edge.rimMat.color.set(col === '#183254' ? '#1c4169' : col);
    }

    // 3. Update interior doorway rims & consistent door indicator bars
    for (const door of this.doors.values()) {
      const aVis = visited.has(door.sideA);
      const bVis = visited.has(door.sideB);
      const aDet = door.sideA === detonatedKey;
      const bDet = door.sideB === detonatedKey;

      door.isOpen =
        (aVis && bVis) || aDet || bDet || (previewOpenEdge && door.edgeKey === previewOpenEdge);

      const rimColor = this._edgeRimColor(door.sideA, door.sideB, {
        visited,
        flags,
        detonatedKey,
      });
      door.rimMat.color.set(rimColor);

      // Consistent doorway indicator color (clearly shows open vs sealed vs flagged vs Exit doors)
      if (aDet || bDet) {
        door.doorIndicatorMat.color.set('#ef4444');
      } else if (door.sideA === board.goalKey || door.sideB === board.goalKey) {
        door.doorIndicatorMat.color.set('#fbbf24');
      } else if (flags.has(door.sideA) || flags.has(door.sideB)) {
        door.doorIndicatorMat.color.set('#ef4444');
      } else if (door.isOpen) {
        door.doorIndicatorMat.color.set('#34d399');
      } else if (aVis || bVis) {
        door.doorIndicatorMat.color.set('#38bdf8');
      } else {
        door.doorIndicatorMat.color.set('#142742');
      }
    }

    // 4. Update corner post caps to seamlessly match adjacent glowing rims
    for (const post of this.cornerPosts.values()) {
      let col = '#183254';
      const cellsArr = [...post.touchingCells];
      if (cellsArr.includes(detonatedKey)) col = '#ef4444';
      else if (cellsArr.includes(board.startKey)) col = '#34d399';
      else if (cellsArr.includes(board.goalKey)) col = '#fbbf24';
      else if (cellsArr.some((k) => flags.has(k))) col = '#ef4444';
      else if (cellsArr.some((k) => visited.has(k))) col = '#22d3ee';
      else if (cellsArr.length < 3) col = '#1c4169';
      post.capMat.color.set(col);
    }
  }

  triggerExplosion(cellKey) {
    const cell = this.board.cells.get(cellKey);
    if (!cell) return;
    const { x, z } = hexToWorld(cell.q, cell.r);

    this.fxLight.position.set(x, 3.2, z);
    this.fxLight.color.set('#ff3b30');
    this.fxLight.intensity = 18;
    this.shakeTime = 0.85;
    this.shakeIntensity = 0.75;

    const geo = new THREE.OctahedronGeometry(0.28, 0);
    for (let i = 0; i < 42; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: i % 2 === 0 ? '#ef4444' : '#fbbf24',
        transparent: true,
        opacity: 1,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(x, 1.4, z);
      const a = Math.random() * Math.PI * 2;
      const spd = 3 + Math.random() * 8;
      const vy = 4 + Math.random() * 8;
      this.boardGroup.add(mesh);
      this.explosionParticles.push({
        mesh,
        vx: Math.cos(a) * spd,
        vy,
        vz: Math.sin(a) * spd,
        life: 1.0,
      });
    }
  }

  update(dt, elapsed, isWalking = false) {
    // Animate vertically retracting blast doors (zero horizontal protrusion!)
    const retractSpeed = 4.2;
    for (const door of this.doors.values()) {
      const target = door.isOpen ? 1 : 0;
      if (door.openProgress !== target) {
        if (door.openProgress < target) {
          door.openProgress = Math.min(1, door.openProgress + dt * retractSpeed);
        } else {
          door.openProgress = Math.max(0, door.openProgress - dt * retractSpeed);
        }
        const eased = 1 - Math.pow(1 - door.openProgress, 3);
        const remain = Math.max(0.001, 1 - eased);
        door.doorPivot.scale.y = remain;
        door.doorPivot.visible = door.openProgress < 0.98;
      }
    }

    // Animate character idle / walk bounce & overhead beacon
    if (this.character && this.character.userData) {
      const { bodyGroup, halo, beaconMesh } = this.character.userData;
      bodyGroup.position.y = isWalking
        ? Math.abs(Math.sin(elapsed * 14)) * 0.24
        : Math.sin(elapsed * 3.2) * 0.08;
      beaconMesh.rotation.y += dt * 2.4;
      beaconMesh.position.y = 2.85 + Math.sin(elapsed * 4.5) * 0.12;
      const haloScale = 1 + Math.sin(elapsed * 4) * 0.08;
      halo.scale.set(haloScale, haloScale, 1);
    }

    // Subtle pulse on hover ring
    if (this.hoverRing && this.hoverRing.visible) {
      this.hoverRingMat.opacity = 0.72 + 0.24 * Math.sin(elapsed * 6);
    }

    // Animate bombs, flags & goal beacon
    for (const room of this.rooms.values()) {
      if (room.bombGroup.visible) {
        room.bombGroup.rotation.y += dt * 1.8;
        room.bombGroup.position.y = 1.2 + Math.sin(elapsed * 4.5) * 0.14;
      }
      if (room.flagGroup.visible) {
        room.flagGroup.rotation.y = Math.sin(elapsed * 2.2) * 0.18;
      }
      if (room.goalBeacon) {
        room.goalBeacon.rotation.y += dt * 0.5;
      }
    }

    // Explosion particles
    if (this.fxLight.intensity > 0) {
      this.fxLight.intensity = Math.max(0, this.fxLight.intensity - dt * 14);
    }
    for (let i = this.explosionParticles.length - 1; i >= 0; i--) {
      const p = this.explosionParticles[i];
      p.vy -= 14 * dt;
      p.mesh.position.x += p.vx * dt;
      p.mesh.position.y = Math.max(0.12, p.mesh.position.y + p.vy * dt);
      p.mesh.position.z += p.vz * dt;
      p.life -= dt * 0.95;
      p.mesh.material.opacity = Math.max(0, p.life);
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
