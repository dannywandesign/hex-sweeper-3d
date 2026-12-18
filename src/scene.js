import * as THREE from 'three';
import {
  HEX_RADIUS_WORLD,
  HEX_APOTHEM_WORLD,
  HEX_DIRS,
  hexToWorld,
  worldToHex,
  hexCorners,
  dirNormal,
  edgeKey,
} from './hex.js';

export const ROOM_HEIGHT = 4.2;
export const DOOR_WIDTH = 2.15;
export const DOOR_HEIGHT = 2.9;
export const WALL_THICKNESS = 0.28;
export const PLAYER_EYE_HEIGHT = 1.68;
export const PLAYER_RADIUS = 0.56;

const CLUE_COLORS = {
  0: '#22d3ee',
  1: '#38bdf8',
  2: '#34d399',
  3: '#f87171',
  4: '#a78bfa',
  5: '#fb923c',
  6: '#f43f5e',
};

function makeFloorBadgeTexture(text, subtext, accentColor, bgStyle = '#0f172a') {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  ctx.clearRect(0, 0, size, size);

  // Outer hexagonal glowing badge
  const cx = size / 2;
  const cy = size / 2;
  const rad = 228;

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
  ctx.shadowColor = accentColor;
  ctx.shadowBlur = 24;
  ctx.stroke();
  ctx.restore();

  // Inner thin ring
  ctx.save();
  ctx.beginPath();
  for (let i = 0; i < 6; i++) {
    const a = (Math.PI / 3) * i - Math.PI / 6;
    const x = cx + (rad - 24) * Math.cos(a);
    const y = cy + (rad - 24) * Math.sin(a);
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.lineWidth = 3;
  ctx.strokeStyle = 'rgba(255,255,255,0.22)';
  ctx.stroke();
  ctx.restore();

  // Main number or symbol
  ctx.save();
  ctx.fillStyle = accentColor;
  ctx.shadowColor = accentColor;
  ctx.shadowBlur = 18;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const mainFontSize = text.length > 2 ? 104 : 210;
  ctx.font = `800 ${mainFontSize}px "Segoe UI", system-ui, sans-serif`;
  ctx.fillText(text, cx, subtext ? cy - 22 : cy + 6);
  ctx.restore();

  if (subtext) {
    ctx.save();
    ctx.fillStyle = '#e2e8f0';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '700 38px "Segoe UI", system-ui, sans-serif';
    ctx.fillText(subtext, cx, cy + 115);
    ctx.restore();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function makeDoorPanelTexture(mode, label = '') {
  const w = 376;
  const h = 512;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');

  // Metallic dark door surface
  const grad = ctx.createLinearGradient(0, 0, w, h);
  grad.addColorStop(0, '#1e293b');
  grad.addColorStop(0.5, '#172030');
  grad.addColorStop(1, '#0f172a');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Recessed panel border
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.22)';
  ctx.lineWidth = 6;
  ctx.strokeRect(18, 18, w - 36, h - 36);

  // Horizontal brushed seams
  ctx.strokeStyle = 'rgba(15, 23, 42, 0.7)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(22, 140);
  ctx.lineTo(w - 22, 140);
  ctx.moveTo(22, 372);
  ctx.lineTo(w - 22, 372);
  ctx.stroke();

  let accent = '#38bdf8';
  let symbol = '?';
  let sub = 'SEALED';

  if (mode === 'flagged') {
    accent = '#ef4444';
    symbol = '!';
    sub = 'BOMB LOCK';
  } else if (mode === 'goal') {
    accent = '#fbbf24';
    symbol = '★';
    sub = 'EXIT';
  } else if (mode === 'hint-safe') {
    accent = '#22c55e';
    symbol = '✓';
    sub = 'SAFE';
  } else if (mode === 'hint-mine') {
    accent = '#f97316';
    symbol = '⚠';
    sub = 'BOMB';
  } else if (mode === 'bomb') {
    accent = '#ef4444';
    symbol = '✹';
    sub = 'DETONATED';
  }

  // Hazard stripes on flagged doors
  if (mode === 'flagged' || mode === 'bomb') {
    ctx.save();
    ctx.fillStyle = 'rgba(239, 68, 68, 0.16)';
    ctx.fillRect(20, 144, w - 40, 224);
    ctx.strokeStyle = 'rgba(239, 68, 68, 0.55)';
    ctx.lineWidth = 10;
    for (let y = 144; y < 440; y += 34) {
      ctx.beginPath();
      ctx.moveTo(20, y);
      ctx.lineTo(w - 20, y - 50);
      ctx.stroke();
    }
    ctx.restore();
  }

    // Center emblem circle
  ctx.save();
  ctx.beginPath();
  ctx.arc(w / 2, 236, 72, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
  ctx.fill();
  ctx.lineWidth = 7;
  ctx.strokeStyle = accent;
  ctx.shadowColor = accent;
  ctx.shadowBlur = 18;
  ctx.stroke();

  ctx.fillStyle = accent;
  ctx.font = '800 76px "Segoe UI", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(symbol, w / 2, 239);

  ctx.font = '700 30px "Segoe UI", system-ui, sans-serif';
  ctx.fillText(label || sub, w / 2, 344);
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeTransomTexture(text, color) {
  const w = 256;
  const h = 96;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#090e1a';
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = color;
  ctx.lineWidth = 6;
  ctx.strokeRect(5, 5, w - 10, h - 10);

  ctx.fillStyle = color;
  ctx.shadowColor = color;
  ctx.shadowBlur = 10;
  ctx.font = '800 50px "Segoe UI", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, w / 2, h / 2 + 2);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class HoneycombScene {
  constructor(container) {
    this.container = container;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#070b14');
    this.scene.fog = new THREE.FogExp2('#070b14', 0.036);

    this.camera = new THREE.PerspectiveCamera(
      74,
      container.clientWidth / Math.max(1, container.clientHeight),
      0.1,
      90
    );
    this.camera.rotation.order = 'YXZ';

    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(container.clientWidth, container.clientHeight);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.15;
    container.appendChild(this.renderer.domElement);

    // Base lights
    const hemi = new THREE.HemisphereLight('#c8e4ff', '#1e2c44', 1.25);
    this.scene.add(hemi);

    const ambient = new THREE.AmbientLight('#a0c4e8', 0.6);
    this.scene.add(ambient);

    this.playerLight = new THREE.PointLight('#dcf4ff', 3.4, 18, 1.35);
    this.scene.add(this.playerLight);

    this.fxLight = new THREE.PointLight('#ef4444', 0, 22, 1.3);
    this.scene.add(this.fxLight);

    // Cached door face textures
    this.doorTextures = {
      unknown: makeDoorPanelTexture('unknown'),
      flagged: makeDoorPanelTexture('flagged'),
      goal: makeDoorPanelTexture('goal'),
      'hint-safe': makeDoorPanelTexture('hint-safe'),
      'hint-mine': makeDoorPanelTexture('hint-mine'),
      bomb: makeDoorPanelTexture('bomb'),
    };

    // Cached floor badge textures
    this.floorBadgeTextures = new Map();
    for (let n = 0; n <= 6; n++) {
      this.floorBadgeTextures.set(
        `clue-${n}`,
        makeFloorBadgeTexture(String(n), n === 0 ? 'CLEAR' : n === 1 ? '1 BOMB' : `${n} BOMBS`, CLUE_COLORS[n])
      );
    }
    this.floorBadgeTextures.set(
      'start',
      makeFloorBadgeTexture('0', 'START', '#34d399', '#071d18')
    );
    this.floorBadgeTextures.set(
      'goal',
      makeFloorBadgeTexture('EXIT', 'SAFE GOAL', '#fbbf24', '#1f1606')
    );
    this.floorBadgeTextures.set(
      'bomb',
      makeFloorBadgeTexture('✹', 'BOMB!', '#ef4444', '#26080b')
    );

    // Cached transom textures
    this.transomTextures = new Map();
    for (let n = 0; n <= 6; n++) {
      this.transomTextures.set(`clue-${n}`, makeTransomTexture(String(n), CLUE_COLORS[n]));
    }
    this.transomTextures.set('start', makeTransomTexture('START', '#34d399'));
    this.transomTextures.set('goal', makeTransomTexture('EXIT ★', '#fbbf24'));
    this.transomTextures.set('unknown', makeTransomTexture('SEALED', '#64748b'));
    this.transomTextures.set('flagged', makeTransomTexture('FLAGGED', '#ef4444'));
    this.transomTextures.set('bomb', makeTransomTexture('BOMB', '#ef4444'));

    // Shared materials
    this.matWall = new THREE.MeshStandardMaterial({
      color: '#233046',
      roughness: 0.58,
      metalness: 0.35,
    });
    this.matFrame = new THREE.MeshStandardMaterial({
      color: '#32425e',
      roughness: 0.42,
      metalness: 0.52,
    });
    this.matFloor = new THREE.MeshStandardMaterial({
      color: '#101622',
      roughness: 0.72,
      metalness: 0.25,
    });
    this.matCeiling = new THREE.MeshStandardMaterial({
      color: '#0c111c',
      roughness: 0.85,
      metalness: 0.2,
    });

    this.boardGroup = new THREE.Group();
    this.scene.add(this.boardGroup);

    this.rooms = new Map(); // cellKey -> room visuals
    this.doors = new Map(); // edgeKey -> door assembly
    this.doorHitMeshes = []; // meshes raycastable for door interaction
    this.explosionParticles = [];
    this.shakeTime = 0;
    this.shakeIntensity = 0;
    this.highlightedDoorKey = null;

    this.raycaster = new THREE.Raycaster();
    this.raycaster.far = 7.8;

    this._onResize = () => this.resize();
    window.addEventListener('resize', this._onResize);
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
      const child = this.boardGroup.children.pop();
      this.boardGroup.remove(child);
    }
    this.rooms.clear();
    this.doors.clear();
    this.doorHitMeshes = [];
    this.explosionParticles = [];
    this.highlightedDoorKey = null;
    this.fxLight.intensity = 0;
  }

  buildBoard(board) {
    this.clearBoard();
    this.board = board;

    // Shared hex geometries
    const hexShape = new THREE.Shape();
    const localCorners = hexCorners(0, 0, HEX_RADIUS_WORLD);
    localCorners.forEach((c, idx) => {
      if (idx === 0) hexShape.moveTo(c.x, -c.z);
      else hexShape.lineTo(c.x, -c.z);
    });
    hexShape.closePath();

    const floorGeo = new THREE.ShapeGeometry(hexShape);
    floorGeo.rotateX(-Math.PI / 2);

    const ceilingGeo = new THREE.ShapeGeometry(hexShape);
    ceilingGeo.rotateX(Math.PI / 2);

    const badgeGeo = new THREE.PlaneGeometry(2.55, 2.55);
    badgeGeo.rotateX(-Math.PI / 2);

    // Glowing LED hex ring outline points
    const ringPts = localCorners.map((c) => new THREE.Vector3(c.x * 0.94, 0, c.z * 0.94));
    ringPts.push(ringPts[0].clone());
    const ringGeo = new THREE.BufferGeometry().setFromPoints(ringPts);

    const sideWidth = HEX_RADIUS_WORLD;
    const outerWallGeo = new THREE.BoxGeometry(sideWidth + 0.08, ROOM_HEIGHT, WALL_THICKNESS);
    const pillarWidth = (sideWidth - DOOR_WIDTH) / 2 + 0.04;
    const pillarGeo = new THREE.BoxGeometry(pillarWidth, ROOM_HEIGHT, WALL_THICKNESS);
    const lintelHeight = ROOM_HEIGHT - DOOR_HEIGHT;
    const lintelGeo = new THREE.BoxGeometry(DOOR_WIDTH + 0.04, lintelHeight, WALL_THICKNESS);
    const doorLeafWidth = DOOR_WIDTH / 2 + 0.01;
    const doorLeafGeo = new THREE.BoxGeometry(doorLeafWidth, DOOR_HEIGHT - 0.04, 0.12);
    const ledBarGeo = new THREE.BoxGeometry(DOOR_WIDTH + 0.16, 0.1, WALL_THICKNESS + 0.08);
    const transomGeo = new THREE.PlaneGeometry(1.1, 0.42);
    const doorFaceGeo = new THREE.PlaneGeometry(DOOR_WIDTH - 0.18, DOOR_HEIGHT - 0.22);

    // 1. Build rooms (floors, ceilings, LED trim, badges)
    for (const cell of board.cells.values()) {
      const { x, z } = hexToWorld(cell.q, cell.r);
      const roomGroup = new THREE.Group();
      roomGroup.position.set(x, 0, z);

      const floorMesh = new THREE.Mesh(floorGeo, this.matFloor);
      roomGroup.add(floorMesh);

      const ceilMesh = new THREE.Mesh(ceilingGeo, this.matCeiling);
      ceilMesh.position.y = ROOM_HEIGHT;
      roomGroup.add(ceilMesh);

      // Ceiling & floor LED trim rings
      const trimMat = new THREE.LineBasicMaterial({ color: '#1e3a5f' });
      const topTrim = new THREE.Line(ringGeo, trimMat);
      topTrim.position.y = ROOM_HEIGHT - 0.08;
      roomGroup.add(topTrim);

      const botTrim = new THREE.Line(ringGeo, trimMat);
      botTrim.position.y = 0.03;
      roomGroup.add(botTrim);

      // Floor badge (hidden until visited/revealed)
      const badgeMat = new THREE.MeshBasicMaterial({
        transparent: true,
        opacity: 0.96,
        depthWrite: false,
      });
      const badgeMesh = new THREE.Mesh(badgeGeo, badgeMat);
      badgeMesh.position.y = 0.025;
      badgeMesh.visible = false;
      roomGroup.add(badgeMesh);

      // Optional 3D bomb orb (hidden unless revealed at game over)
      const bombGroup = new THREE.Group();
      bombGroup.position.y = 1.45;
      bombGroup.visible = false;
      const bombCore = new THREE.Mesh(
        new THREE.IcosahedronGeometry(0.62, 1),
        new THREE.MeshStandardMaterial({
          color: '#dc2626',
          emissive: '#ef4444',
          emissiveIntensity: 1.4,
          roughness: 0.3,
          metalness: 0.6,
        })
      );
      bombGroup.add(bombCore);
      roomGroup.add(bombGroup);

      // Goal beacon pillar (subtle golden glow column inside goal room)
      let goalBeacon = null;
      if (cell.key === board.goalKey) {
        const beaconMat = new THREE.MeshBasicMaterial({
          color: '#fbbf24',
          transparent: true,
          opacity: 0.16,
          side: THREE.DoubleSide,
          depthWrite: false,
        });
        goalBeacon = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.35, ROOM_HEIGHT, 6, 1, true), beaconMat);
        goalBeacon.position.y = ROOM_HEIGHT / 2;
        roomGroup.add(goalBeacon);
      }

      this.boardGroup.add(roomGroup);
      this.rooms.set(cell.key, {
        cell,
        group: roomGroup,
        trimMat,
        badgeMesh,
        badgeMat,
        bombGroup,
        goalBeacon,
      });
    }

    // 2. Build walls & shared doorway assemblies (once per edge)
    const builtEdges = new Set();

    for (const cell of board.cells.values()) {
      const cPos = hexToWorld(cell.q, cell.r);

      for (let dir = 0; dir < 6; dir++) {
        const nKey = cell.neighborByDir[dir];
        const normal = dirNormal(dir);
        const mx = cPos.x + normal.x * HEX_APOTHEM_WORLD;
        const mz = cPos.z + normal.z * HEX_APOTHEM_WORLD;
        const wallRotY = Math.atan2(normal.x, normal.z); // local +Z points along normal (toward neighbor)

        if (!nKey) {
          // Outer boundary wall
          const wall = new THREE.Mesh(outerWallGeo, this.matWall);
          wall.position.set(mx, ROOM_HEIGHT / 2, mz);
          wall.rotation.y = wallRotY;
          this.boardGroup.add(wall);
          continue;
        }

        const eKey = edgeKey(cell.key, nKey);
        if (builtEdges.has(eKey)) continue;
        builtEdges.add(eKey);

        // Shared doorway assembly:
        // local -Z faces `sideA` (cell.key), local +Z faces `sideB` (nKey)
        const doorGroup = new THREE.Group();
        doorGroup.position.set(mx, 0, mz);
        doorGroup.rotation.y = wallRotY;

        // Frame pillars + lintel
        const leftPillar = new THREE.Mesh(pillarGeo, this.matFrame);
        leftPillar.position.set(-(DOOR_WIDTH / 2 + pillarWidth / 2 - 0.02), ROOM_HEIGHT / 2, 0);
        doorGroup.add(leftPillar);

        const rightPillar = new THREE.Mesh(pillarGeo, this.matFrame);
        rightPillar.position.set(DOOR_WIDTH / 2 + pillarWidth / 2 - 0.02, ROOM_HEIGHT / 2, 0);
        doorGroup.add(rightPillar);

        const lintel = new THREE.Mesh(lintelGeo, this.matFrame);
        lintel.position.set(0, DOOR_HEIGHT + lintelHeight / 2, 0);
        doorGroup.add(lintel);

        // LED status bar above doorway
        const ledMat = new THREE.MeshBasicMaterial({ color: '#38bdf8' });
        const ledBar = new THREE.Mesh(ledBarGeo, ledMat);
        ledBar.position.set(0, DOOR_HEIGHT + 0.06, 0);
        doorGroup.add(ledBar);

        // Transom signs (one facing sideA at -Z, one facing sideB at +Z)
        const transomMatA = new THREE.MeshBasicMaterial({ map: this.transomTextures.get('unknown') });
        const transomA = new THREE.Mesh(transomGeo, transomMatA);
        transomA.position.set(0, DOOR_HEIGHT + 0.58, -(WALL_THICKNESS / 2 + 0.015));
        transomA.rotation.y = Math.PI;
        doorGroup.add(transomA);

        const transomMatB = new THREE.MeshBasicMaterial({ map: this.transomTextures.get('unknown') });
        const transomB = new THREE.Mesh(transomGeo, transomMatB);
        transomB.position.set(0, DOOR_HEIGHT + 0.58, WALL_THICKNESS / 2 + 0.015);
        doorGroup.add(transomB);

        // Sliding double door leaves
        const leafMat = new THREE.MeshStandardMaterial({
          color: '#1e293b',
          roughness: 0.45,
          metalness: 0.6,
        });
        const leftLeaf = new THREE.Mesh(doorLeafGeo, leafMat);
        leftLeaf.position.set(-doorLeafWidth / 2, DOOR_HEIGHT / 2, 0);
        doorGroup.add(leftLeaf);

        const rightLeaf = new THREE.Mesh(doorLeafGeo, leafMat);
        rightLeaf.position.set(doorLeafWidth / 2, DOOR_HEIGHT / 2, 0);
        doorGroup.add(rightLeaf);

        // Door face display overlays (invisible once open; raycast target when closed)
        const faceMatA = new THREE.MeshBasicMaterial({ map: this.doorTextures.unknown });
        const faceA = new THREE.Mesh(doorFaceGeo, faceMatA);
        faceA.position.set(0, DOOR_HEIGHT / 2, -0.075);
        faceA.rotation.y = Math.PI;
        faceA.userData = { edgeKey: eKey, fromKey: cell.key, targetKey: nKey };
        doorGroup.add(faceA);

        const faceMatB = new THREE.MeshBasicMaterial({ map: this.doorTextures.unknown });
        const faceB = new THREE.Mesh(doorFaceGeo, faceMatB);
        faceB.position.set(0, DOOR_HEIGHT / 2, 0.075);
        faceB.userData = { edgeKey: eKey, fromKey: nKey, targetKey: cell.key };
        doorGroup.add(faceB);

        this.doorHitMeshes.push(faceA, faceB);
        this.boardGroup.add(doorGroup);

        this.doors.set(eKey, {
          edgeKey: eKey,
          sideA: cell.key, // at local -Z, looks toward sideB
          sideB: nKey,     // at local +Z, looks toward sideA
          group: doorGroup,
          leftLeaf,
          rightLeaf,
          doorLeafWidth,
          faceA,
          faceB,
          faceMatA,
          faceMatB,
          ledMat,
          transomMatA,
          transomMatB,
          isOpen: false,
          openProgress: 0,
        });
      }
    }
  }

  /**
   * Synchronizes all room & door visuals with current game state.
   */
  syncState({ visited, flags, activeHint, gameOver, detonatedKey }) {
    const board = this.board;
    if (!board) return;

    // Update rooms
    for (const [key, room] of this.rooms.entries()) {
      const isVisited = visited.has(key);
      const isMine = board.mines.has(key);
      const isGoal = key === board.goalKey;
      const isStart = key === board.startKey;

      if (key === detonatedKey || (gameOver && isMine)) {
        room.badgeMat.map = this.floorBadgeTextures.get('bomb');
        room.badgeMat.needsUpdate = true;
        room.badgeMesh.visible = true;
        room.bombGroup.visible = true;
        room.trimMat.color.set('#ef4444');
      } else if (isVisited) {
        room.bombGroup.visible = false;
        room.badgeMesh.visible = true;
        if (isGoal) {
          room.badgeMat.map = this.floorBadgeTextures.get('goal');
          room.trimMat.color.set('#fbbf24');
        } else if (isStart) {
          room.badgeMat.map = this.floorBadgeTextures.get('start');
          room.trimMat.color.set('#34d399');
        } else {
          const clue = board.clues.get(key);
          room.badgeMat.map = this.floorBadgeTextures.get(`clue-${clue}`);
          room.trimMat.color.set(CLUE_COLORS[clue] || '#22d3ee');
        }
        room.badgeMat.needsUpdate = true;
      } else {
        room.badgeMesh.visible = false;
        room.bombGroup.visible = false;
        room.trimMat.color.set(isGoal ? '#785a1a' : '#1e3a5f');
      }
    }

    // Update doors
    for (const door of this.doors.values()) {
      const aVis = visited.has(door.sideA);
      const bVis = visited.has(door.sideB);
      const aDet = door.sideA === detonatedKey;
      const bDet = door.sideB === detonatedKey;

      // Open door if both sides are visited/revealed (or one side just detonated so player sees inside)
      door.isOpen = (aVis && bVis) || aDet || bDet;

      // Side A faces sideB (looking from sideA -> target sideB)
      this._updateDoorFace(door.faceMatA, door.transomMatA, door.sideB, {
        visited,
        flags,
        activeHint,
        gameOver,
        detonatedKey,
      });

      // Side B faces sideA (looking from sideB -> target sideA)
      this._updateDoorFace(door.faceMatB, door.transomMatB, door.sideA, {
        visited,
        flags,
        activeHint,
        gameOver,
        detonatedKey,
      });

      // LED header color
      const isHighlighted = door.edgeKey === this.highlightedDoorKey && !door.isOpen;
      if (aDet || bDet) {
        door.ledMat.color.set('#ef4444');
      } else if (door.isOpen) {
        door.ledMat.color.set(
          door.sideA === board.goalKey || door.sideB === board.goalKey ? '#fbbf24' : '#22d3ee'
        );
      } else if (flags.has(door.sideA) || flags.has(door.sideB)) {
        door.ledMat.color.set('#ef4444');
      } else if (
        (aVis && door.sideB === board.goalKey) ||
        (bVis && door.sideA === board.goalKey)
      ) {
        door.ledMat.color.set('#fbbf24');
      } else if (
        activeHint &&
        (activeHint.cell === door.sideA || activeHint.cell === door.sideB)
      ) {
        door.ledMat.color.set(activeHint.type === 'safe' ? '#22c55e' : '#f97316');
      } else if (isHighlighted) {
        door.ledMat.color.set('#e0f2fe');
      } else {
        door.ledMat.color.set('#38bdf8');
      }
    }
  }

  _updateDoorFace(faceMat, transomMat, targetKey, { visited, flags, activeHint, gameOver, detonatedKey }) {
    const board = this.board;
    let faceTex = this.doorTextures.unknown;
    let transomTex = this.transomTextures.get('unknown');

    if (targetKey === detonatedKey || (gameOver && board.mines.has(targetKey))) {
      faceTex = this.doorTextures.bomb;
      transomTex = this.transomTextures.get('bomb');
    } else if (visited.has(targetKey)) {
      if (targetKey === board.goalKey) transomTex = this.transomTextures.get('goal');
      else if (targetKey === board.startKey) transomTex = this.transomTextures.get('start');
      else transomTex = this.transomTextures.get(`clue-${board.clues.get(targetKey)}`);
    } else if (flags.has(targetKey)) {
      faceTex = this.doorTextures.flagged;
      transomTex = this.transomTextures.get('flagged');
    } else if (targetKey === board.goalKey) {
      faceTex = this.doorTextures.goal;
      transomTex = this.transomTextures.get('goal');
    } else if (activeHint && activeHint.cell === targetKey) {
      faceTex = activeHint.type === 'safe' ? this.doorTextures['hint-safe'] : this.doorTextures['hint-mine'];
    }

    if (faceMat.map !== faceTex) {
      faceMat.map = faceTex;
      faceMat.needsUpdate = true;
    }
    if (transomMat.map !== transomTex) {
      transomMat.map = transomTex;
      transomMat.needsUpdate = true;
    }
  }

  triggerExplosion(cellKey) {
    const cell = this.board.cells.get(cellKey);
    if (!cell) return;
    const { x, z } = hexToWorld(cell.q, cell.r);

    this.fxLight.position.set(x, 1.8, z);
    this.fxLight.color.set('#ff3b30');
    this.fxLight.intensity = 12;
    this.shakeTime = 0.85;
    this.shakeIntensity = 0.24;

    // Spawn bright fiery sparks
    const geo = new THREE.OctahedronGeometry(0.16, 0);
    for (let i = 0; i < 36; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: i % 2 === 0 ? '#ef4444' : '#f59e0b',
        transparent: true,
        opacity: 1,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(x, 1.5, z);
      const a = Math.random() * Math.PI * 2;
      const spd = 2.5 + Math.random() * 6.5;
      const vy = 1.5 + Math.random() * 5.0;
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

  /**
   * Raycast from screen center to find the closed door the player is aiming at.
   */
  pickTargetedDoor(currentCellKey) {
    this.raycaster.setFromCamera({ x: 0, y: 0 }, this.camera);
    const hits = this.raycaster.intersectObjects(this.doorHitMeshes, false);

    for (const hit of hits) {
      const { edgeKey: eKey, fromKey, targetKey } = hit.object.userData;
      const door = this.doors.get(eKey);
      if (!door || door.isOpen) continue;
      // Only allow interacting with doors facing the player's current room
      if (fromKey !== currentCellKey) continue;
      return { edgeKey: eKey, fromKey, targetKey, distance: hit.distance };
    }
    return null;
  }

  /**
   * Smooth circle-vs-hex-wall collision resolution allowing passage ONLY through open doorways.
   */
  resolveCollision(x, z) {
    if (!this.board) return { x, z };
    let px = x;
    let pz = z;

    for (let iter = 0; iter < 2; iter++) {
      const cur = worldToHex(px, pz);
      const cell = this.board.cells.get(cur.key);
      if (!cell) break;
      const center = hexToWorld(cell.q, cell.r);

      const maxSolidDist = HEX_APOTHEM_WORLD - WALL_THICKNESS / 2 - PLAYER_RADIUS;
      const doorHalfOpen = DOOR_WIDTH / 2 - PLAYER_RADIUS * 0.62;

      for (let dir = 0; dir < 6; dir++) {
        const n = dirNormal(dir);
        const tx = -n.z;
        const tz = n.x;

        const rx = px - center.x;
        const rz = pz - center.z;
        const proj = rx * n.x + rz * n.z;
        const lat = rx * tx + rz * tz;

        const nKey = cell.neighborByDir[dir];
        let isOpen = false;
        if (nKey) {
          const door = this.doors.get(edgeKey(cell.key, nKey));
          isOpen = Boolean(door && door.isOpen);
        }

        if (!isOpen) {
          if (proj > maxSolidDist) {
            const push = proj - maxSolidDist;
            px -= n.x * push;
            pz -= n.z * push;
          }
        } else if (proj > maxSolidDist) {
          // Inside the open doorway corridor: prevent clipping into left/right jambs
          if (Math.abs(lat) > doorHalfOpen) {
            const clampedLat = Math.sign(lat) * doorHalfOpen;
            const latDiff = lat - clampedLat;
            px -= tx * latDiff;
            pz -= tz * latDiff;
          }
        }
      }
    }

    return { x: px, z: pz };
  }

  update(dt, playerPos, yaw, pitch, elapsed) {
    // Animate sliding doors
    const slideSpeed = 3.2;
    for (const door of this.doors.values()) {
      const target = door.isOpen ? 1 : 0;
      if (door.openProgress !== target) {
        if (door.openProgress < target) {
          door.openProgress = Math.min(1, door.openProgress + dt * slideSpeed);
        } else {
          door.openProgress = Math.max(0, door.openProgress - dt * slideSpeed);
        }
        const eased = 1 - Math.pow(1 - door.openProgress, 3);
        const offset = door.doorLeafWidth / 2 + eased * (door.doorLeafWidth + 0.14);
        door.leftLeaf.position.x = -offset;
        door.rightLeaf.position.x = offset;

        const hideFace = door.openProgress > 0.04;
        door.faceA.visible = !hideFace;
        door.faceB.visible = !hideFace;
      }
    }

    // Animate visible bombs & goal beacon
    for (const room of this.rooms.values()) {
      if (room.bombGroup.visible) {
        room.bombGroup.rotation.y += dt * 1.6;
        room.bombGroup.position.y = 1.45 + Math.sin(elapsed * 4) * 0.12;
      }
      if (room.goalBeacon) {
        room.goalBeacon.rotation.y += dt * 0.4;
      }
    }

    // Explosion particles & light fade
    if (this.fxLight.intensity > 0) {
      this.fxLight.intensity = Math.max(0, this.fxLight.intensity - dt * 10);
    }
    for (let i = this.explosionParticles.length - 1; i >= 0; i--) {
      const p = this.explosionParticles[i];
      p.vy -= 9.8 * dt;
      p.mesh.position.x += p.vx * dt;
      p.mesh.position.y = Math.max(0.08, p.mesh.position.y + p.vy * dt);
      p.mesh.position.z += p.vz * dt;
      p.life -= dt * 1.1;
      p.mesh.material.opacity = Math.max(0, p.life);
      if (p.life <= 0) {
        this.boardGroup.remove(p.mesh);
        this.explosionParticles.splice(i, 1);
      }
    }

    // Camera position + subtle explosion shake
    let sx = 0;
    let sy = 0;
    if (this.shakeTime > 0) {
      this.shakeTime = Math.max(0, this.shakeTime - dt);
      const amt = this.shakeIntensity * (this.shakeTime / 0.85);
      sx = (Math.random() - 0.5) * amt;
      sy = (Math.random() - 0.5) * amt;
    }

    this.camera.position.set(playerPos.x + sx, PLAYER_EYE_HEIGHT + sy, playerPos.z);
    this.camera.rotation.y = yaw;
    this.camera.rotation.x = pitch;

    this.playerLight.position.set(playerPos.x, PLAYER_EYE_HEIGHT + 0.6, playerPos.z);
    this.renderer.render(this.scene, this.camera);
  }
}
