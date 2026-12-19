import * as THREE from 'three';
import {
  HEX_RADIUS_WORLD,
  HEX_APOTHEM_WORLD,
  hexToWorld,
  hexCorners,
  dirNormal,
  edgeKey,
} from './hex.js';

export const WALL_HEIGHT = 2.45;
export const LID_HEIGHT = 2.15;
export const DOOR_WIDTH = 2.25;
export const DOOR_HEIGHT = 1.98;
export const WALL_THICKNESS = 0.28;

const CLUE_COLORS = {
  0: '#22d3ee',
  1: '#38bdf8',
  2: '#34d399',
  3: '#f87171',
  4: '#a78bfa',
  5: '#fb923c',
  6: '#f43f5e',
};

function makeHexFloorTexture(text, subtext, accentColor, bgStyle = '#0c1526') {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  ctx.clearRect(0, 0, size, size);

  const cx = size / 2;
  const cy = size / 2;
  const rad = 236;

  // Hex background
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
  ctx.shadowBlur = 22;
  ctx.stroke();
  ctx.restore();

  // Main number / icon
  ctx.save();
  ctx.fillStyle = accentColor;
  ctx.shadowColor = accentColor;
  ctx.shadowBlur = 16;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const mainSize = text.length > 2 ? 108 : 230;
  ctx.font = `900 ${mainSize}px "Segoe UI", system-ui, sans-serif`;
  ctx.fillText(text, cx, subtext ? cy - 22 : cy + 6);
  ctx.restore();

  if (subtext) {
    ctx.save();
    ctx.fillStyle = '#e2e8f0';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '800 42px "Segoe UI", system-ui, sans-serif';
    ctx.fillText(subtext, cx, cy + 122);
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
  const rad = 244;

  // Clip to hexagon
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

  const grad = ctx.createRadialGradient(cx, cy, 20, cx, cy, rad);
  if (mode === 'frontier') {
    grad.addColorStop(0, '#23344f');
    grad.addColorStop(1, '#152035');
  } else if (mode === 'flagged') {
    grad.addColorStop(0, '#471520');
    grad.addColorStop(1, '#260b12');
  } else if (mode === 'hint-safe') {
    grad.addColorStop(0, '#123e2a');
    grad.addColorStop(1, '#0b261a');
  } else if (mode === 'hint-mine') {
    grad.addColorStop(0, '#4d2310');
    grad.addColorStop(1, '#2b1208');
  } else {
    grad.addColorStop(0, '#121b2d');
    grad.addColorStop(1, '#0b111e');
  }
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.clip();

  // Hazard stripes on flagged or hint-mine lids
  if (mode === 'flagged' || mode === 'hint-mine') {
    ctx.strokeStyle = mode === 'flagged' ? 'rgba(239, 68, 68, 0.25)' : 'rgba(249, 115, 22, 0.25)';
    ctx.lineWidth = 22;
    for (let x = -size; x < size * 2; x += 64) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x - 220, size);
      ctx.stroke();
    }
  }

  // Subtle inner hex frame
  ctx.beginPath();
  for (let i = 0; i < 6; i++) {
    const a = (Math.PI / 3) * i - Math.PI / 6;
    const x = cx + (rad - 26) * Math.cos(a);
    const y = cy + (rad - 26) * Math.sin(a);
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.lineWidth = 8;
  ctx.strokeStyle =
    mode === 'frontier'
      ? 'rgba(56, 189, 248, 0.45)'
      : mode === 'flagged'
      ? 'rgba(239, 68, 68, 0.8)'
      : mode === 'hint-safe'
      ? 'rgba(34, 197, 94, 0.9)'
      : mode === 'hint-mine'
      ? 'rgba(249, 115, 22, 0.9)'
      : 'rgba(51, 65, 85, 0.35)';
  ctx.stroke();

  // Center symbol
  if (mode === 'frontier' || mode === 'hint-safe' || mode === 'hint-mine') {
    const color =
      mode === 'hint-safe' ? '#4ade80' : mode === 'hint-mine' ? '#fb923c' : '#7dd3fc';
    const sym = mode === 'hint-safe' ? '✓' : mode === 'hint-mine' ? '⚠' : '?';

    ctx.beginPath();
    ctx.arc(cx, cy, 78, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(7, 12, 24, 0.72)';
    ctx.fill();
    ctx.lineWidth = 7;
    ctx.strokeStyle = color;
    ctx.shadowColor = color;
    ctx.shadowBlur = 16;
    ctx.stroke();

    ctx.fillStyle = color;
    ctx.font = '800 94px "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(sym, cx, cy + 4);
  }

  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

export class HoneycombScene {
  constructor(container) {
    this.container = container;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#060a13');
    this.scene.fog = new THREE.FogExp2('#060a13', 0.0026);

    this.camera = new THREE.PerspectiveCamera(
      46,
      container.clientWidth / Math.max(1, container.clientHeight),
      0.5,
      260
    );

    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(container.clientWidth, container.clientHeight);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.18;
    container.appendChild(this.renderer.domElement);

    // Overhead studio lighting (Honeycomb Maze broadcast look)
    const hemi = new THREE.HemisphereLight('#d6ecff', '#131d30', 1.25);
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
    this.floorTextures.set('start', makeHexFloorTexture('START', '0', '#34d399', '#07211a'));
    this.floorTextures.set('goal', makeHexFloorTexture('★', 'EXIT', '#fbbf24', '#261a05'));
    this.floorTextures.set('bomb', makeHexFloorTexture('✹', 'BOMB', '#ef4444', '#2c090e'));

    // Cached vault lid textures
    this.lidTextures = {
      hidden: makeLidTexture('hidden'),
      frontier: makeLidTexture('frontier'),
      flagged: makeLidTexture('flagged'),
      'hint-safe': makeLidTexture('hint-safe'),
      'hint-mine': makeLidTexture('hint-mine'),
    };

    // Shared architectural materials
    this.matWall = new THREE.MeshStandardMaterial({
      color: '#1b273b',
      roughness: 0.52,
      metalness: 0.42,
    });
    this.matFrame = new THREE.MeshStandardMaterial({
      color: '#293954',
      roughness: 0.42,
      metalness: 0.52,
    });
    this.matFloor = new THREE.MeshStandardMaterial({
      color: '#0e1624',
      roughness: 0.72,
      metalness: 0.25,
    });
    this.matStudioBase = new THREE.MeshStandardMaterial({
      color: '#070c16',
      roughness: 0.9,
      metalness: 0.15,
    });

    this.boardGroup = new THREE.Group();
    this.scene.add(this.boardGroup);

    // Orbit / overhead camera parameters
    this.camTarget = new THREE.Vector3(0, 0, 0);
    this.camTargetDesired = new THREE.Vector3(0, 0, 0);
    this.camAzimuth = 0;
    this.camPolar = 0.72; // ~41 deg angled third-person overhead view
    this.camDistance = 46;
    this.camDistanceDesired = 46;
    this.defaultCamDistance = 46;

    this.rooms = new Map();
    this.doors = new Map();
    this.pickMeshes = [];
    this.explosionParticles = [];
    this.shakeTime = 0;
    this.shakeIntensity = 0;

    this.hoveredKey = null;
    this.hoverRing = null;
    this.pathLine = null;
    this.character = this._createCharacterPiece();
    this.characterPos = new THREE.Vector3(0, 0, 0);
    this.characterYaw = -Math.PI / 2;

    this.raycaster = new THREE.Raycaster();
    this._ndc = new THREE.Vector2();

    this._onResize = () => this.resize();
    window.addEventListener('resize', this._onResize);
  }

  _createCharacterPiece() {
    const group = new THREE.Group();

    // Glowing floor halo under the piece
    const haloGeo = new THREE.RingGeometry(0.68, 0.96, 24);
    haloGeo.rotateX(-Math.PI / 2);
    const haloMat = new THREE.MeshBasicMaterial({
      color: '#22d3ee',
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
    });
    const halo = new THREE.Mesh(haloGeo, haloMat);
    halo.position.y = 0.08;
    group.add(halo);

    // Sleek sculpted runner/explorer figure (highly visible from above!)
    const bodyGroup = new THREE.Group();

    // Pedestal / boots base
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

    // Armored torso (tapered cyber-cloak)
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

    // Glowing chest/shoulder collar
    const collarMesh = new THREE.Mesh(
      new THREE.TorusGeometry(0.35, 0.08, 10, 20),
      new THREE.MeshBasicMaterial({ color: '#22d3ee' })
    );
    collarMesh.rotation.x = Math.PI / 2;
    collarMesh.position.y = 1.48;
    bodyGroup.add(collarMesh);

    // Head / helmet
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

    // Forward-facing glowing visor (faces local +Z)
    const visorMesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.42, 0.16, 0.22),
      new THREE.MeshBasicMaterial({ color: '#00f5ff' })
    );
    visorMesh.position.set(0, 1.9, 0.25);
    bodyGroup.add(visorMesh);

    // Overhead diamond beacon (so you never lose track of your character on 127-room boards!)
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
    this.pickMeshes = [];
    this.explosionParticles = [];
    this.hoveredKey = null;
    this.hoverRing = null;
    this.pathLine = null;
    this.fxLight.intensity = 0;
  }

  buildBoard(board) {
    this.clearBoard();
    this.board = board;

    // Auto-fit overhead camera distance so the full honeycomb (Start -> Exit) fits cleanly at any aspect ratio
    this.defaultCamDistance = this._computeFitDistance(board.radius);
    this.resetCamera({ instant: true });

    // Subtle studio platform ring beneath the honeycomb
    const platformRad = HEX_RADIUS_WORLD * (board.radius * 1.92 + 2.1);
    const platform = new THREE.Mesh(
      new THREE.CylinderGeometry(platformRad, platformRad * 1.04, 0.4, 6),
      this.matStudioBase
    );
    platform.position.y = -0.22;
    this.boardGroup.add(platform);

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

    // Lid hex geometry with exact UVs [0..1] for canvas texture
    const lidGeo = new THREE.PlaneGeometry(HEX_RADIUS_WORLD * 1.96, HEX_RADIUS_WORLD * 1.96);
    lidGeo.rotateX(-Math.PI / 2);

    const badgeGeo = new THREE.PlaneGeometry(HEX_RADIUS_WORLD * 1.66, HEX_RADIUS_WORLD * 1.66);
    badgeGeo.rotateX(-Math.PI / 2);

    // Glowing top LED honeycomb rim around every room (the iconic Honeycomb Maze look!)
    const rimPts = localCorners.map((c) => new THREE.Vector3(c.x * 0.97, 0, c.z * 0.97));
    rimPts.push(rimPts[0].clone());
    const rimGeo = new THREE.BufferGeometry().setFromPoints(rimPts);

    const sideWidth = HEX_RADIUS_WORLD;
    const outerWallGeo = new THREE.BoxGeometry(sideWidth + 0.08, WALL_HEIGHT, WALL_THICKNESS);
    const pillarWidth = (sideWidth - DOOR_WIDTH) / 2 + 0.04;
    const pillarGeo = new THREE.BoxGeometry(pillarWidth, WALL_HEIGHT, WALL_THICKNESS);
    const lintelHeight = WALL_HEIGHT - DOOR_HEIGHT;
    const lintelGeo = new THREE.BoxGeometry(DOOR_WIDTH + 0.04, lintelHeight, WALL_THICKNESS);
    const doorLeafWidth = DOOR_WIDTH / 2 + 0.01;
    const doorLeafGeo = new THREE.BoxGeometry(doorLeafWidth, DOOR_HEIGHT - 0.04, 0.14);
    const topLedStripGeo = new THREE.BoxGeometry(sideWidth + 0.04, 0.09, WALL_THICKNESS + 0.05);

    // Flag beacon shared geometries
    const poleGeo = new THREE.CylinderGeometry(0.08, 0.1, 1.85, 8);
    const pennantGeo = new THREE.ConeGeometry(0.55, 1.05, 3);
    pennantGeo.rotateZ(-Math.PI / 2);

    // 1. Build rooms
    for (const cell of board.cells.values()) {
      const { x, z } = hexToWorld(cell.q, cell.r);
      const roomGroup = new THREE.Group();
      roomGroup.position.set(x, 0, z);

      // Floor
      const floorMesh = new THREE.Mesh(floorGeo, this.matFloor);
      roomGroup.add(floorMesh);

      // Glowing floor badge (clue number / START / EXIT / BOMB)
      const badgeMat = new THREE.MeshBasicMaterial({
        transparent: true,
        opacity: 0.97,
        depthWrite: false,
      });
      const badgeMesh = new THREE.Mesh(badgeGeo, badgeMat);
      badgeMesh.position.y = 0.04;
      badgeMesh.visible = false;
      roomGroup.add(badgeMesh);

      // Top glowing LED perimeter rim (open-top honeycomb edge)
      const rimMat = new THREE.LineBasicMaterial({ color: '#22d3ee' });
      const topRim = new THREE.Line(rimGeo, rimMat);
      topRim.position.y = WALL_HEIGHT + 0.055;
      roomGroup.add(topRim);

      // Unvisited vault lid (sits just below wall top so unvisited rooms are visually sealed from above)
      const lidMat = new THREE.MeshBasicMaterial({
        map: this.lidTextures.hidden,
        transparent: true,
      });
      const lidMesh = new THREE.Mesh(lidGeo, lidMat);
      lidMesh.position.y = LID_HEIGHT;
      roomGroup.add(lidMesh);

      // 3D Red Flag Beacon (rises above flagged hexes!)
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

      // 3D Bomb Orb (shown on detonation / reveal)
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

      // Golden Exit beacon column (always visible so player knows their goal across the honeycomb!)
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
          new THREE.CylinderGeometry(1.15, 1.45, 5.4, 6, 1, true),
          beaconMat
        );
        goalBeacon.position.y = 2.7;
        roomGroup.add(goalBeacon);
      }

      // Dedicated invisible hex pick plane (dynamically placed at LID_HEIGHT when sealed or floor when open)
      const pickMesh = new THREE.Mesh(
        floorGeo,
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
        rimMat,
        lidMesh,
        lidMat,
        flagGroup,
        bombGroup,
        goalBeacon,
        pickMesh,
      });
    }

    // 2. Build walls & shared sliding doorway assemblies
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

          const ledTop = new THREE.Mesh(
            topLedStripGeo,
            new THREE.MeshBasicMaterial({ color: '#0ea5e9' })
          );
          ledTop.position.y = WALL_HEIGHT + 0.04;
          wallGroup.add(ledTop);

          this.boardGroup.add(wallGroup);
          continue;
        }

        const eKey = edgeKey(cell.key, nKey);
        if (builtEdges.has(eKey)) continue;
        builtEdges.add(eKey);

        const doorGroup = new THREE.Group();
        doorGroup.position.set(mx, 0, mz);
        doorGroup.rotation.y = wallRotY;

        const leftPillar = new THREE.Mesh(pillarGeo, this.matFrame);
        leftPillar.position.set(-(DOOR_WIDTH / 2 + pillarWidth / 2 - 0.02), WALL_HEIGHT / 2, 0);
        doorGroup.add(leftPillar);

        const rightPillar = new THREE.Mesh(pillarGeo, this.matFrame);
        rightPillar.position.set(DOOR_WIDTH / 2 + pillarWidth / 2 - 0.02, WALL_HEIGHT / 2, 0);
        doorGroup.add(rightPillar);

        const lintel = new THREE.Mesh(lintelGeo, this.matFrame);
        lintel.position.set(0, DOOR_HEIGHT + lintelHeight / 2, 0);
        doorGroup.add(lintel);

        // Glowing top LED edge along the shared wall
        const ledMat = new THREE.MeshBasicMaterial({ color: '#1e3a5f' });
        const topStrip = new THREE.Mesh(topLedStripGeo, ledMat);
        topStrip.position.y = WALL_HEIGHT + 0.04;
        doorGroup.add(topStrip);

        // Sliding double doors
        const leafMat = new THREE.MeshStandardMaterial({
          color: '#223149',
          roughness: 0.42,
          metalness: 0.62,
        });
        const leftLeaf = new THREE.Mesh(doorLeafGeo, leafMat);
        leftLeaf.position.set(-doorLeafWidth / 2, DOOR_HEIGHT / 2, 0);
        doorGroup.add(leftLeaf);

        const rightLeaf = new THREE.Mesh(doorLeafGeo, leafMat);
        rightLeaf.position.set(doorLeafWidth / 2, DOOR_HEIGHT / 2, 0);
        doorGroup.add(rightLeaf);

        this.boardGroup.add(doorGroup);

        this.doors.set(eKey, {
          edgeKey: eKey,
          sideA: cell.key,
          sideB: nKey,
          leftLeaf,
          rightLeaf,
          doorLeafWidth,
          ledMat,
          isOpen: false,
          openProgress: 0,
        });
      }
    }

    // 3. Hover selection hex ring
    const hoverRingGeo = new THREE.BufferGeometry().setFromPoints(
      localCorners.map((c) => new THREE.Vector3(c.x * 0.92, 0, c.z * 0.92)).concat([
        new THREE.Vector3(localCorners[0].x * 0.92, 0, localCorners[0].z * 0.92),
      ])
    );
    this.hoverRingMat = new THREE.LineBasicMaterial({ color: '#ffffff' });
    this.hoverRing = new THREE.Line(hoverRingGeo, this.hoverRingMat);
    this.hoverRing.visible = false;
    this.boardGroup.add(this.hoverRing);

    // 4. Route preview line
    this.pathLineMat = new THREE.LineBasicMaterial({
      color: '#38bdf8',
      transparent: true,
      opacity: 0.85,
    });
    this.pathLine = new THREE.Line(new THREE.BufferGeometry(), this.pathLineMat);
    this.pathLine.visible = false;
    this.boardGroup.add(this.pathLine);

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
    const distW = (boardHalfW * 1.18) / (tanHalfFov * aspect);
    const distH = (boardHalfH * 1.38) / tanHalfFov;
    return Math.max(38, Math.min(132, Math.max(distW, distH)));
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

    // Clamp pan within board bounds
    const maxPan = this.board ? HEX_RADIUS_WORLD * (this.board.radius * 1.8) : 40;
    this.camTargetDesired.x = Math.max(-maxPan, Math.min(maxPan, this.camTargetDesired.x));
    this.camTargetDesired.z = Math.max(-maxPan, Math.min(maxPan, this.camTargetDesired.z));
  }

  zoomCamera(delta) {
    this.camDistanceDesired = Math.max(16, Math.min(145, this.camDistanceDesired + delta));
  }

  /**
   * Raycast mouse screen coordinates (clientX, clientY) against hex pick meshes.
   */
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

  setHoverAndPreview(hoveredKey, previewPath, status) {
    this.hoveredKey = hoveredKey;

    if (!hoveredKey || !this.rooms.has(hoveredKey)) {
      this.hoverRing.visible = false;
      this.pathLine.visible = false;
      return;
    }

    const room = this.rooms.get(hoveredKey);
    const pos = hexToWorld(room.cell.q, room.cell.r);
    const y = room.lidMesh.visible ? LID_HEIGHT + 0.14 : 0.14;
    this.hoverRing.position.set(pos.x, y, pos.z);
    this.hoverRing.visible = true;

    if (status === 'flagged') this.hoverRingMat.color.set('#ef4444');
    else if (status === 'goal') this.hoverRingMat.color.set('#fbbf24');
    else if (status === 'frontier') this.hoverRingMat.color.set('#22d3ee');
    else if (status === 'visited') this.hoverRingMat.color.set('#34d399');
    else this.hoverRingMat.color.set('#475569');

    if (previewPath && previewPath.length >= 2) {
      const pts = previewPath.map((k, idx) => {
        const c = this.board.cells.get(k);
        const w = hexToWorld(c.q, c.r);
        const isLastSealed = idx === previewPath.length - 1 && this.rooms.get(k)?.lidMesh.visible;
        return new THREE.Vector3(w.x, isLastSealed ? 0.55 : 0.45, w.z);
      });
      this.pathLine.geometry.dispose();
      this.pathLine.geometry = new THREE.BufferGeometry().setFromPoints(pts);
      this.pathLineMat.color.set(
        status === 'goal' ? '#fbbf24' : status === 'frontier' ? '#22d3ee' : '#34d399'
      );
      this.pathLine.visible = true;
    } else {
      this.pathLine.visible = false;
    }
  }

  syncState({ visited, flags, activeHint, gameOver, won, detonatedKey, previewOpenEdge = null }) {
    const board = this.board;
    if (!board) return;

    // Determine frontier set (unvisited rooms adjacent to at least one visited room)
    const frontier = new Set();
    for (const vKey of visited) {
      for (const nKey of board.cells.get(vKey).neighbors) {
        if (!visited.has(nKey)) frontier.add(nKey);
      }
    }

    // Update rooms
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
        room.rimMat.color.set('#ef4444');
        room.pickMesh.position.y = 0.05;
      } else if (isGoal) {
        // Golden Exit chamber is always open-topped and visibly glowing as the player's target
        room.lidMesh.visible = false;
        room.flagGroup.visible = false;
        room.bombGroup.visible = false;
        room.badgeMesh.visible = true;
        room.badgeMat.map = this.floorTextures.get('goal');
        room.badgeMat.needsUpdate = true;
        room.rimMat.color.set('#fbbf24');
        room.pickMesh.position.y = 0.05;
      } else if (isVisited) {
        room.lidMesh.visible = false;
        room.flagGroup.visible = false;
        room.bombGroup.visible = false;
        room.badgeMesh.visible = true;
        if (isStart) {
          room.badgeMat.map = this.floorTextures.get('start');
          room.rimMat.color.set('#34d399');
        } else {
          const clue = board.clues.get(key);
          room.badgeMat.map = this.floorTextures.get(`clue-${clue}`);
          room.rimMat.color.set(CLUE_COLORS[clue] || '#22d3ee');
        }
        room.badgeMat.needsUpdate = true;
        room.pickMesh.position.y = 0.05;
      } else {
        // Unvisited sealed room
        room.lidMesh.visible = true;
        room.badgeMesh.visible = false;
        room.bombGroup.visible = false;
        room.flagGroup.visible = isFlagged;
        room.pickMesh.position.y = LID_HEIGHT;

        let lidTex = this.lidTextures.hidden;
        let rimColor = '#1e3a5f';

        if (isFlagged) {
          lidTex = this.lidTextures.flagged;
          rimColor = '#ef4444';
        } else if (activeHint && activeHint.cell === key) {
          lidTex =
            activeHint.type === 'safe'
              ? this.lidTextures['hint-safe']
              : this.lidTextures['hint-mine'];
          rimColor = activeHint.type === 'safe' ? '#22c55e' : '#f97316';
        } else if (isFrontier) {
          lidTex = this.lidTextures.frontier;
          rimColor = '#38bdf8';
        }

        if (room.lidMat.map !== lidTex) {
          room.lidMat.map = lidTex;
          room.lidMat.needsUpdate = true;
        }
        room.rimMat.color.set(rimColor);
      }
    }

    // Update doors & glowing honeycomb wall tops
    for (const door of this.doors.values()) {
      const aVis = visited.has(door.sideA);
      const bVis = visited.has(door.sideB);
      const aDet = door.sideA === detonatedKey;
      const bDet = door.sideB === detonatedKey;

      door.isOpen =
        (aVis && bVis) || aDet || bDet || (previewOpenEdge && door.edgeKey === previewOpenEdge);

      if (aDet || bDet) {
        door.ledMat.color.set('#ef4444');
      } else if (door.sideA === board.goalKey || door.sideB === board.goalKey) {
        door.ledMat.color.set('#fbbf24');
      } else if (flags.has(door.sideA) || flags.has(door.sideB)) {
        door.ledMat.color.set('#ef4444');
      } else if (door.isOpen) {
        door.ledMat.color.set('#22d3ee');
      } else if (aVis || bVis) {
        door.ledMat.color.set('#38bdf8');
      } else {
        door.ledMat.color.set('#162844');
      }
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
    // Animate sliding doors
    const slideSpeed = 3.8;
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

    // Animate visible bombs, flags & goal beacon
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
