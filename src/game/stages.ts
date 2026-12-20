import * as THREE from 'three';
import { createTrackSurfaceTexture } from './characters';
import { GameMode, PowerUpType, StageId } from './types';

export interface PlatformCollider {
  id: string;
  x: number;
  y: number; // center y
  z: number;
  w: number;
  h: number;
  d: number;
  baseX: number;
  baseY: number;
  baseZ: number;
  conveyorZ?: number;
  conveyorX?: number;
  bouncy?: boolean;
  bounceVelocity?: number;
  movingX?: { amp: number; speed: number; phase: number };
  falling?: {
    triggerTime: number;
    state: 'idle' | 'shaking' | 'falling' | 'gone';
    timer: number;
  };
  slopeZ?: number; // height delta from +d/2 to -d/2
  mesh: THREE.Object3D;
}

export interface TurntableCollider {
  x: number;
  y: number; // top surface y
  z: number;
  radius: number;
  h: number;
  omega: number;
  angle: number;
  mesh: THREE.Object3D;
}

export interface SeesawCollider {
  x: number;
  y: number; // pivot y
  z: number;
  w: number;
  h: number;
  d: number;
  angle: number; // rotation around Z axis
  angularVel: number;
  maxAngle: number;
  mesh: THREE.Object3D;
}

export interface SweeperObstacle {
  x: number;
  y: number; // beam center y
  z: number;
  length: number; // radius from center
  doubleSided: boolean;
  beamRadius: number;
  angle: number;
  omega: number;
  accel: number;
  maxOmega: number;
  knockback: number;
  mesh: THREE.Object3D;
}

export interface BumperObstacle {
  x: number;
  y: number;
  z: number;
  radius: number;
  height: number;
  impulse: number;
  pulseTimer: number;
  mesh: THREE.Object3D;
}

export interface PendulumObstacle {
  pivotX: number;
  pivotY: number;
  pivotZ: number;
  ropeLen: number;
  ballRadius: number;
  maxAngle: number;
  speed: number;
  phase: number;
  curX: number;
  curY: number;
  curZ: number;
  pivotGroup: THREE.Group;
}

export interface HexTileData {
  index: number;
  x: number;
  y: number; // top surface y
  z: number;
  radius: number;
  layer: number;
  state: 'solid' | 'triggered' | 'gone';
  timer: number;
  baseColor: THREE.Color;
}

export interface CollectibleRing {
  id: number;
  x: number;
  y: number;
  z: number;
  radius: number;
  value: number;
  active: boolean;
  respawnTimer: number;
  isCrownBonus: boolean;
  mesh: THREE.Object3D;
}

export interface CrownGoal {
  x: number;
  y: number;
  z: number;
  radius: number;
  mesh: THREE.Object3D;
}

export interface PowerUpItem {
  id: number;
  type: PowerUpType;
  x: number;
  y: number;
  z: number;
  radius: number;
  active: boolean;
  respawnTimer: number;
  mesh: THREE.Group;
}

export interface QuizGateSection {
  index: number; // 0..9
  waitCenterZ: number;
  startLineZ: number;
  startGateZ: number;
  quizGateZ: number;
  nextWaitCenterZ: number;
  startBarrierMesh: THREE.Mesh;
  quizBarrierMesh: THREE.Mesh;
}

export interface StageBuildResult {
  group: THREE.Group;
  stageId: StageId;
  platforms: PlatformCollider[];
  turntables: TurntableCollider[];
  seesaws: SeesawCollider[];
  sweepers: SweeperObstacle[];
  bumpers: BumperObstacle[];
  pendulums: PendulumObstacle[];
  hexTiles: HexTileData[];
  hexMesh: THREE.InstancedMesh | null;
  rings: CollectibleRing[];
  powerUps: PowerUpItem[];
  quizGates: QuizGateSection[];
  crownGoal: CrownGoal | null;
  finishZ: number | null;
  checkpoints: { z: number; x: number; y: number }[];
  killY: number;
  spawnPoints: THREE.Vector3[];
  introCamStart: THREE.Vector3;
  introCamEnd: THREE.Vector3;
  introCamLookAt: THREE.Vector3;
  arenaCenter: THREE.Vector3;
  arenaRadius: number;
  skyTopHex: number;
  skyFogHex: number;
  dispose: () => void;
}

function addArenaBackdrop(group: THREE.Group, centerZ: number, scale = 1): void {
  const cloudMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.92,
    metalness: 0.0,
  });
  const archColors = [0xf59e0b, 0x38bdf8, 0xf43f5e, 0x10b981];

  // Fluffy multi-part sky clouds floating far outside the track
  const cloudPositions = [
    [-46, 18, centerZ - 40],
    [48, 22, centerZ - 10],
    [-52, 26, centerZ + 32],
    [54, 15, centerZ - 65],
    [-40, 12, centerZ - 95],
    [44, 28, centerZ + 45],
  ];
  const puffGeo = new THREE.SphereGeometry(5.5 * scale, 12, 10);
  cloudPositions.forEach(([cx, cy, cz], idx) => {
    const cloud = new THREE.Group();
    cloud.position.set(cx, cy, cz);
    const offsets = [
      [0, 0, 0, 1.1],
      [-4.2 * scale, -0.8, 0.8, 0.85],
      [4.5 * scale, -0.6, -0.5, 0.9],
      [1.2 * scale, 2.2, 0.4, 0.75],
    ];
    for (const [ox, oy, oz, s] of offsets) {
      const puff = new THREE.Mesh(puffGeo, cloudMat);
      puff.position.set(ox, oy, oz);
      puff.scale.setScalar(s);
      cloud.add(puff);
    }
    cloud.rotation.y = idx * 0.8;
    group.add(cloud);
  });

  // Floating broadcast rings / game-show pylons along the sides
  const ringGeo = new THREE.TorusGeometry(6.5 * scale, 0.65 * scale, 10, 28);
  for (let i = 0; i < 6; i++) {
    const side = i % 2 === 0 ? -1 : 1;
    const mat = new THREE.MeshStandardMaterial({
      color: archColors[i % archColors.length],
      roughness: 0.35,
      metalness: 0.25,
    });
    const ring = new THREE.Mesh(ringGeo, mat);
    ring.position.set(side * (34 + (i % 3) * 8), 8 + (i % 3) * 6, centerZ + 35 - i * 28);
    ring.rotation.y = side * 0.45;
    ring.rotation.x = 0.15;
    group.add(ring);
  }
}

function createArchway(
  width: number,
  height: number,
  colorHex: number,
  isFinish: boolean,
  maxAnisotropy: number
): THREE.Group {
  const arch = new THREE.Group();
  const pillarMat = new THREE.MeshStandardMaterial({
    color: colorHex,
    roughness: 0.32,
    metalness: 0.22,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: 0xf8fafc,
    roughness: 0.28,
    metalness: 0.4,
  });

  const leftPillar = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.75, height, 14), pillarMat);
  leftPillar.position.set(-width / 2, height / 2, 0);
  leftPillar.castShadow = true;

  const rightPillar = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.75, height, 14), pillarMat);
  rightPillar.position.set(width / 2, height / 2, 0);
  rightPillar.castShadow = true;

  const bannerTex = isFinish
    ? createTrackSurfaceTexture('#0f172a', '#f8fafc', 'checker', maxAnisotropy)
    : createTrackSurfaceTexture('#0284c7', '#bae6fd', 'chevron', maxAnisotropy);
  bannerTex.repeat.set(4, 1);

  const bannerMat = new THREE.MeshStandardMaterial({
    map: bannerTex,
    roughness: 0.35,
    metalness: 0.1,
  });
  const topBeam = new THREE.Mesh(new THREE.BoxGeometry(width + 2.4, 2.2, 1.3), bannerMat);
  topBeam.position.set(0, height + 0.6, 0);
  topBeam.castShadow = true;

  const capL = new THREE.Mesh(new THREE.SphereGeometry(0.95, 12, 10), trimMat);
  capL.position.set(-width / 2, height + 1.8, 0);
  const capR = new THREE.Mesh(new THREE.SphereGeometry(0.95, 12, 10), trimMat);
  capR.position.set(width / 2, height + 1.8, 0);

  arch.add(leftPillar, rightPillar, topBeam, capL, capR);
  return arch;
}

function createBumperMesh(radius: number, height: number, colorHex: number): THREE.Group {
  const g = new THREE.Group();
  const baseMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.55, metalness: 0.3 });
  const padMat = new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.3, metalness: 0.1 });
  const ringMat = new THREE.MeshStandardMaterial({
    color: 0xfef08a,
    emissive: 0xf59e0b,
    emissiveIntensity: 0.25,
    roughness: 0.25,
  });

  const base = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.85, radius * 1.05, 0.4, 18), baseMat);
  base.position.y = 0.2;
  const body = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius * 0.96, height - 0.5, 18), padMat);
  body.position.y = 0.4 + (height - 0.5) / 2;
  body.castShadow = true;
  body.receiveShadow = true;

  const topCap = new THREE.Mesh(new THREE.SphereGeometry(radius, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.5), padMat);
  topCap.position.y = height - 0.1;

  const ring = new THREE.Mesh(new THREE.TorusGeometry(radius * 1.01, 0.12, 8, 22), ringMat);
  ring.rotation.x = Math.PI / 2;
  ring.position.y = height * 0.52;

  g.add(base, body, topCap, ring);
  return g;
}

function createSweeperMesh(
  length: number,
  doubleSided: boolean,
  beamRadius: number,
  colorHex: number
): THREE.Group {
  const g = new THREE.Group();
  const hubMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.3, metalness: 0.7 });
  const barMat = new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.35, metalness: 0.15 });
  const capMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.25, metalness: 0.2 });

  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.1, 1.5, 16), hubMat);
  hub.castShadow = true;
  g.add(hub);

  const fullLen = doubleSided ? length * 2 : length;
  const bar = new THREE.Mesh(new THREE.CylinderGeometry(beamRadius, beamRadius, fullLen, 14), barMat);
  bar.rotation.z = Math.PI / 2;
  bar.position.x = doubleSided ? 0 : length / 2;
  bar.castShadow = true;
  g.add(bar);

  const tip1 = new THREE.Mesh(new THREE.SphereGeometry(beamRadius * 1.15, 12, 10), capMat);
  tip1.position.x = length;
  g.add(tip1);
  if (doubleSided) {
    const tip2 = new THREE.Mesh(new THREE.SphereGeometry(beamRadius * 1.15, 12, 10), capMat);
    tip2.position.x = -length;
    g.add(tip2);
  }
  return g;
}

function createCollectibleRingMesh(radius: number, isCrownBonus: boolean): THREE.Group {
  const g = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({
    color: isCrownBonus ? 0x38bdf8 : 0xfbbf24,
    emissive: isCrownBonus ? 0x0284c7 : 0xd97706,
    emissiveIntensity: 0.42,
    roughness: 0.18,
    metalness: 0.85,
  });
  const torus = new THREE.Mesh(new THREE.TorusGeometry(radius, radius * 0.2, 10, 24), mat);
  torus.castShadow = true;
  g.add(torus);
  const innerStar = new THREE.Mesh(new THREE.OctahedronGeometry(radius * 0.34, 0), mat);
  g.add(innerStar);
  return g;
}

function createCrownMesh(): THREE.Group {
  const g = new THREE.Group();
  const goldMat = new THREE.MeshStandardMaterial({
    color: 0xfbbf24,
    emissive: 0xd97706,
    emissiveIntensity: 0.35,
    roughness: 0.14,
    metalness: 0.92,
  });
  const gemMat = new THREE.MeshStandardMaterial({
    color: 0xf43f5e,
    emissive: 0xe11d48,
    emissiveIntensity: 0.45,
    roughness: 0.15,
    metalness: 0.3,
  });

  const band = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 0.95, 0.72, 18), goldMat);
  band.castShadow = true;
  g.add(band);

  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const spike = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.82, 8), goldMat);
    spike.position.set(Math.cos(a) * 0.95, 0.68, Math.sin(a) * 0.95);
    spike.castShadow = true;
    g.add(spike);

    const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.16, 0), gemMat);
    gem.position.set(Math.cos(a) * 1.12, 0.05, Math.sin(a) * 1.12);
    g.add(gem);
  }
  return g;
}

function createPowerUpMesh(type: PowerUpType): THREE.Group {
  const g = new THREE.Group();

  const palette: Record<PowerUpType, { main: number; emissive: number; halo: number }> = {
    speed: { main: 0x22d3ee, emissive: 0x06b6d4, halo: 0xfef08a },
    jump: { main: 0x34d399, emissive: 0x059669, halo: 0xa7f3d0 },
    shield: { main: 0x38bdf8, emissive: 0x0284c7, halo: 0xbae6fd },
    shockwave: { main: 0xf97316, emissive: 0xea580c, halo: 0xfef08a },
    star: { main: 0xfbbf24, emissive: 0xd97706, halo: 0xfef9c3 },
  };
  const pal = palette[type];

  const mainMat = new THREE.MeshStandardMaterial({
    color: pal.main,
    emissive: pal.emissive,
    emissiveIntensity: 0.45,
    roughness: 0.2,
    metalness: 0.35,
  });
  const haloMat = new THREE.MeshStandardMaterial({
    color: pal.halo,
    emissive: pal.emissive,
    emissiveIntensity: 0.55,
    roughness: 0.2,
    metalness: 0.5,
  });

  // Ground/floating glowing ring halo underneath every item
  const halo = new THREE.Mesh(new THREE.TorusGeometry(0.88, 0.08, 8, 24), haloMat);
  halo.rotation.x = Math.PI / 2;
  halo.position.y = -0.58;
  g.add(halo);

  if (type === 'speed') {
    // Stylized double lightning crystal bolt
    const topBolt = new THREE.Mesh(new THREE.ConeGeometry(0.38, 0.9, 5), mainMat);
    topBolt.position.set(0.08, 0.28, 0);
    topBolt.rotation.z = -0.25;
    topBolt.castShadow = true;
    const botBolt = new THREE.Mesh(new THREE.ConeGeometry(0.38, 0.9, 5), haloMat);
    botBolt.position.set(-0.08, -0.26, 0);
    botBolt.rotation.z = Math.PI - 0.25;
    botBolt.castShadow = true;
    g.add(topBolt, botBolt);
  } else if (type === 'jump') {
    // Winged upward spring crystal
    const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.46, 0), mainMat);
    core.scale.set(0.9, 1.25, 0.9);
    core.castShadow = true;
    const wingGeo = new THREE.BoxGeometry(0.55, 0.16, 0.26);
    const wingL = new THREE.Mesh(wingGeo, haloMat);
    wingL.position.set(-0.56, 0.12, 0);
    wingL.rotation.z = 0.45;
    const wingR = new THREE.Mesh(wingGeo, haloMat);
    wingR.position.set(0.56, 0.12, 0);
    wingR.rotation.z = -0.45;
    g.add(core, wingL, wingR);
  } else if (type === 'shield') {
    // Protective glowing energy sphere + icosahedron core
    const core = new THREE.Mesh(new THREE.IcosahedronGeometry(0.42, 0), mainMat);
    core.castShadow = true;
    const bubble = new THREE.Mesh(
      new THREE.SphereGeometry(0.72, 16, 12),
      new THREE.MeshStandardMaterial({
        color: 0x7dd3fc,
        emissive: 0x0284c7,
        emissiveIntensity: 0.35,
        transparent: true,
        opacity: 0.35,
        roughness: 0.1,
        metalness: 0.2,
      })
    );
    g.add(core, bubble);
  } else if (type === 'shockwave') {
    // Spiked coral-orange pulse bomb
    const orb = new THREE.Mesh(new THREE.SphereGeometry(0.48, 14, 12), mainMat);
    orb.castShadow = true;
    g.add(orb);
    const spikeGeo = new THREE.ConeGeometry(0.16, 0.4, 6);
    const dirs: [number, number, number, number, number, number][] = [
      [0, 0.62, 0, 0, 0, 0],
      [0, -0.62, 0, Math.PI, 0, 0],
      [0.62, 0, 0, 0, 0, -Math.PI / 2],
      [-0.62, 0, 0, 0, 0, Math.PI / 2],
      [0, 0, 0.62, Math.PI / 2, 0, 0],
      [0, 0, -0.62, -Math.PI / 2, 0, 0],
    ];
    for (const [sx, sy, sz, rx, ry, rz] of dirs) {
      const sp = new THREE.Mesh(spikeGeo, haloMat);
      sp.position.set(sx, sy, sz);
      sp.rotation.set(rx, ry, rz);
      g.add(sp);
    }
  } else {
    // Golden Bonus Star (crossed octahedrons)
    const starA = new THREE.Mesh(new THREE.OctahedronGeometry(0.58, 0), mainMat);
    starA.scale.set(1, 1.15, 0.42);
    starA.castShadow = true;
    const starB = new THREE.Mesh(new THREE.OctahedronGeometry(0.58, 0), haloMat);
    starB.scale.set(1, 1.15, 0.42);
    starB.rotation.z = Math.PI / 4;
    starB.castShadow = true;
    g.add(starA, starB);
  }

  return g;
}

export function buildStage(
  stageId: StageId,
  mode: GameMode,
  maxAnisotropy = 4
): StageBuildResult {
  const group = new THREE.Group();
  const platforms: PlatformCollider[] = [];
  const turntables: TurntableCollider[] = [];
  const seesaws: SeesawCollider[] = [];
  const sweepers: SweeperObstacle[] = [];
  const bumpers: BumperObstacle[] = [];
  const pendulums: PendulumObstacle[] = [];
  const hexTiles: HexTileData[] = [];
  let hexMesh: THREE.InstancedMesh | null = null;
  const rings: CollectibleRing[] = [];
  const powerUps: PowerUpItem[] = [];
  const quizGates: QuizGateSection[] = [];
  let crownGoal: CrownGoal | null = null;
  let finishZ: number | null = null;
  const checkpoints: { z: number; x: number; y: number }[] = [];
  const spawnPoints: THREE.Vector3[] = [];

  const createQuizBannerTexture = (
    titleText: string,
    subtitleText: string,
    bgHex: string,
    accentHex: string
  ): THREE.CanvasTexture => {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 128;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = bgHex;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.fillStyle = accentHex;
    ctx.fillRect(0, 0, canvas.width, 14);
    ctx.fillRect(0, canvas.height - 14, canvas.width, 14);

    ctx.fillStyle = '#ffffff';
    ctx.font = '900 50px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(titleText, canvas.width / 2, 52);

    ctx.fillStyle = '#fef08a';
    ctx.font = '700 24px sans-serif';
    ctx.fillText(subtitleText, canvas.width / 2, 95);

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = maxAnisotropy;
    return tex;
  };

  const addPowerUp = (type: PowerUpType, x: number, y: number, z: number) => {
    const mesh = createPowerUpMesh(type);
    mesh.position.set(x, y, z);
    group.add(mesh);
    powerUps.push({
      id: powerUps.length + 1,
      type,
      x,
      y,
      z,
      radius: 1.45,
      active: true,
      respawnTimer: 0,
      mesh,
    });
  };
  let killY = -12;
  let introCamStart = new THREE.Vector3(0, 26, -120);
  let introCamEnd = new THREE.Vector3(0, 14, 22);
  let introCamLookAt = new THREE.Vector3(0, 2, -25);
  let arenaCenter = new THREE.Vector3(0, 0, -60);
  let arenaRadius = 70;
  let skyTopHex = 0x7dd3fc;
  let skyFogHex = 0xbae6fd;

  const gridTex = createTrackSurfaceTexture('#f8fafc', '#cbd5e1', 'grid', maxAnisotropy);
  const boostTex = createTrackSurfaceTexture('#0284c7', '#7dd3fc', 'chevron', maxAnisotropy);
  const reverseTex = createTrackSurfaceTexture('#e11d48', '#fda4af', 'chevron', maxAnisotropy);
  const finishTex = createTrackSurfaceTexture('#0f172a', '#f8fafc', 'checker', maxAnisotropy);

  const addBoxPlatform = (
    id: string,
    x: number,
    yTop: number,
    z: number,
    w: number,
    h: number,
    d: number,
    colorHex: number,
    opts: {
      tex?: THREE.CanvasTexture;
      repeat?: [number, number];
      conveyorZ?: number;
      conveyorX?: number;
      bouncy?: boolean;
      bounceVelocity?: number;
      movingX?: { amp: number; speed: number; phase: number };
      railSides?: boolean;
      slopeZ?: number;
    } = {}
  ) => {
    const yCenter = yTop - h / 2;
    let mapTex: THREE.Texture | undefined;
    if (opts.tex) {
      mapTex = opts.tex.clone();
      mapTex.needsUpdate = true;
      if (opts.repeat) {
        mapTex.repeat.set(opts.repeat[0], opts.repeat[1]);
      }
    }
    const mat = new THREE.MeshStandardMaterial({
      color: mapTex ? 0xffffff : colorHex,
      map: mapTex,
      roughness: opts.bouncy ? 0.25 : 0.62,
      metalness: 0.05,
    });
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    mesh.position.set(x, yCenter, z);
    mesh.receiveShadow = true;
    mesh.castShadow = true;

    const container = new THREE.Group();
    container.position.set(x, yCenter, z);
    mesh.position.set(0, 0, 0);
    container.add(mesh);

    // Side trim stripes for visual polish
    if (opts.railSides) {
      const trimMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.4, metalness: 0.2 });
      const leftTrim = new THREE.Mesh(new THREE.BoxGeometry(0.45, h + 0.35, d), trimMat);
      leftTrim.position.set(-w / 2 - 0.15, 0.1, 0);
      const rightTrim = new THREE.Mesh(new THREE.BoxGeometry(0.45, h + 0.35, d), trimMat);
      rightTrim.position.set(w / 2 + 0.15, 0.1, 0);
      container.add(leftTrim, rightTrim);
    }

    if (opts.slopeZ) {
      // Visual slope tilt around X axis
      const slopeAngle = Math.atan2(opts.slopeZ, d);
      container.rotation.x = slopeAngle;
    }

    group.add(container);
    platforms.push({
      id,
      x,
      y: yCenter,
      z,
      w,
      h,
      d,
      baseX: x,
      baseY: yCenter,
      baseZ: z,
      conveyorZ: opts.conveyorZ,
      conveyorX: opts.conveyorX,
      bouncy: opts.bouncy,
      bounceVelocity: opts.bounceVelocity,
      movingX: opts.movingX,
      slopeZ: opts.slopeZ,
      mesh: container,
    });
  };

  if (stageId === 'obstacle_sprint') {
    finishZ = -142;
    killY = -12;
    arenaCenter.set(0, 0, -68);
    arenaRadius = 85;
    introCamStart.set(16, 26, -130);
    introCamEnd.set(0, 12, 18);
    introCamLookAt.set(0, 2, -30);

    addArenaBackdrop(group, -68, 1);

    // Spawn grid (4 rows x 5 cols)
    for (let r = 0; r < 4; r++) {
      for (let c = 0; c < 5; c++) {
        spawnPoints.push(new THREE.Vector3((c - 2) * 2.6, 0.1, 5.5 - r * 2.4));
      }
    }
    checkpoints.push(
      { z: 0, x: 0, y: 0.2 },
      { z: -40, x: 0, y: 0.2 },
      { z: -76, x: 0, y: 0.2 },
      { z: -110, x: 0, y: 0.2 }
    );

    // Start deck + gantry
    addBoxPlatform('start', 0, 0, 0, 20, 2, 18, 0xf8fafc, { tex: gridTex, repeat: [5, 4], railSides: true });
    const startArch = createArchway(18, 8.5, 0x0ea5e9, false, maxAnisotropy);
    startArch.position.set(0, 0, -8);
    group.add(startArch);

    // Section 1: Conveyor rush lanes + bumpers (Z = -10 to -38)
    addBoxPlatform('conv_left', -6.8, 0, -24, 6.2, 2, 28, 0x0284c7, {
      tex: boostTex,
      repeat: [1, 5],
      conveyorZ: -6.2,
    });
    addBoxPlatform('conv_mid', 0, 0, -24, 6.6, 2, 28, 0xe11d48, {
      tex: reverseTex,
      repeat: [1, 5],
      conveyorZ: 4.5,
    });
    addBoxPlatform('conv_right', 6.8, 0, -24, 6.2, 2, 28, 0x0284c7, {
      tex: boostTex,
      repeat: [1, 5],
      conveyorZ: -6.2,
    });

    const bumperCoords: [number, number, number][] = [
      [-6.5, -18, 0xf59e0b],
      [6.5, -18, 0xf59e0b],
      [0, -24, 0x10b981],
      [-5.5, -31, 0xf43f5e],
      [5.5, -31, 0xf43f5e],
    ];
    for (const [bx, bz, col] of bumperCoords) {
      const bm = createBumperMesh(1.35, 2.3, col);
      bm.position.set(bx, 0, bz);
      group.add(bm);
      bumpers.push({ x: bx, y: 0, z: bz, radius: 1.4, height: 2.3, impulse: 13.5, pulseTimer: 0, mesh: bm });
    }

    // Mid checkpoint deck 1 + Dual Spinners (Z = -40 to -72)
    addBoxPlatform('spin_deck', 0, 0, -56, 22, 2, 34, 0xf1f5f9, { tex: gridTex, repeat: [5, 7], railSides: true });
    const spinnerPositions: [number, number, number][] = [
      [-5.2, -49, 2.1],
      [5.2, -57, -2.3],
      [-4.8, -65, 2.4],
    ];
    for (const [sx, sz, omega] of spinnerPositions) {
      const sm = createSweeperMesh(5.6, true, 0.42, 0xf43f5e);
      sm.position.set(sx, 0.78, sz);
      group.add(sm);
      sweepers.push({
        x: sx,
        y: 0.78,
        z: sz,
        length: 5.6,
        doubleSided: true,
        beamRadius: 0.45,
        angle: sx * 0.4,
        omega,
        accel: 0,
        maxOmega: Math.abs(omega),
        knockback: 14,
        mesh: sm,
      });
    }

    // Moving bridge gap (Z = -75 to -83)
    addBoxPlatform('moving_bridge', 0, 0, -79, 9.5, 1.6, 8, 0x38bdf8, {
      movingX: { amp: 5.8, speed: 1.5, phase: 0 },
    });

    // Section 3: Pendulum Gauntlet (Z = -85 to -114)
    addBoxPlatform('pendulum_deck', 0, 0, -100, 18, 2, 30, 0xf8fafc, { tex: gridTex, repeat: [4, 6], railSides: true });
    const pendZ = [-91, -99, -107];
    pendZ.forEach((pz, i) => {
      const gantry = createArchway(17.5, 10.5, 0x64748b, false, maxAnisotropy);
      gantry.position.set(0, 0, pz);
      group.add(gantry);

      const pivotGroup = new THREE.Group();
      pivotGroup.position.set(0, 10.5, pz);
      const rope = new THREE.Mesh(
        new THREE.CylinderGeometry(0.14, 0.14, 8.6, 8),
        new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.6, roughness: 0.35 })
      );
      rope.position.y = -4.3;
      const ball = new THREE.Mesh(
        new THREE.SphereGeometry(1.75, 18, 14),
        new THREE.MeshStandardMaterial({
          color: i % 2 === 0 ? 0xf59e0b : 0xec4899,
          roughness: 0.28,
          metalness: 0.15,
        })
      );
      ball.position.y = -8.6;
      ball.castShadow = true;
      pivotGroup.add(rope, ball);
      group.add(pivotGroup);

      pendulums.push({
        pivotX: 0,
        pivotY: 10.5,
        pivotZ: pz,
        ropeLen: 8.6,
        ballRadius: 1.85,
        maxAngle: 0.78,
        speed: 1.95 + i * 0.22,
        phase: i * 1.9,
        curX: 0,
        curY: 1.9,
        curZ: pz,
        pivotGroup,
      });
    });

    // Section 4: Final boost ramp & Finish Plaza (Z = -115 to -150)
    addBoxPlatform('final_boost', 0, 1.4, -126, 16, 2, 22, 0x0284c7, {
      tex: boostTex,
      repeat: [3, 4],
      conveyorZ: -5.5,
      slopeZ: 2.8,
      railSides: true,
    });
    // Final bumpers right before finish
    [-4.2, 0, 4.2].forEach((bx, idx) => {
      const bm = createBumperMesh(1.15, 2.2, idx === 1 ? 0xef4444 : 0xf59e0b);
      bm.position.set(bx, 2.6, -133);
      group.add(bm);
      bumpers.push({ x: bx, y: 2.6, z: -133, radius: 1.2, height: 2.2, impulse: 13, pulseTimer: 0, mesh: bm });
    });

    addBoxPlatform('finish_plaza', 0, 2.8, -145, 24, 2, 18, 0xf8fafc, {
      tex: finishTex,
      repeat: [6, 4],
      railSides: true,
    });
    const finishArch = createArchway(21, 9.5, 0xf59e0b, true, maxAnisotropy);
    finishArch.position.set(0, 2.8, -141.5);
    group.add(finishArch);

    // Strategic Power-Up Items along Obstacle Sprint
    addPowerUp('speed', -6.8, 1.35, -14);
    addPowerUp('star', 6.8, 1.35, -22);
    addPowerUp('shield', 0, 1.35, -29);
    addPowerUp('jump', 0, 1.35, -45);
    addPowerUp('shield', -5.2, 1.35, -58);
    addPowerUp('shockwave', 5.2, 1.35, -65);
    addPowerUp('speed', 0, 1.35, -95);
    addPowerUp('star', -4.8, 1.35, -104);
    addPowerUp('shockwave', 0, 2.9, -125);
  } else if (stageId === 'whirly_seesaw') {
    finishZ = -138;
    killY = -12;
    arenaCenter.set(0, 0, -66);
    arenaRadius = 85;
    skyTopHex = 0x93c5fd;
    skyFogHex = 0xdbeafe;
    introCamStart.set(-18, 25, -124);
    introCamEnd.set(0, 12, 18);
    introCamLookAt.set(0, 1, -30);

    addArenaBackdrop(group, -66, 1);

    for (let r = 0; r < 4; r++) {
      for (let c = 0; c < 5; c++) {
        spawnPoints.push(new THREE.Vector3((c - 2) * 2.6, 0.1, 5.5 - r * 2.4));
      }
    }
    checkpoints.push(
      { z: 0, x: 0, y: 0.2 },
      { z: -50, x: 0, y: 0.2 },
      { z: -96, x: 0, y: 0.2 }
    );

    // Start platform
    addBoxPlatform('start', 0, 0, 0, 20, 2, 16, 0xf8fafc, { tex: gridTex, repeat: [5, 4], railSides: true });
    const startArch = createArchway(18, 8.5, 0xf97316, false, maxAnisotropy);
    startArch.position.set(0, 0, -7.5);
    group.add(startArch);

    // Section 1: 4 Dynamic Tilting Seesaws (Z = -14 to -46)
    const seesawSpecs: [number, number, number, number][] = [
      [-5.2, -16, 10.5, 8.5],
      [5.2, -25, 10.5, 8.5],
      [-4.8, -34, 11.0, 8.5],
      [4.8, -42, 11.0, 8.5],
    ];
    seesawSpecs.forEach(([sx, sz, sw, sd], idx) => {
      const pivotGroup = new THREE.Group();
      pivotGroup.position.set(sx, -0.5, sz);

      const plankMat = new THREE.MeshStandardMaterial({
        color: idx % 2 === 0 ? 0xfb923c : 0x38bdf8,
        roughness: 0.48,
        metalness: 0.08,
      });
      const plank = new THREE.Mesh(new THREE.BoxGeometry(sw, 1.0, sd), plankMat);
      plank.castShadow = true;
      plank.receiveShadow = true;

      const centerLine = new THREE.Mesh(
        new THREE.BoxGeometry(0.4, 1.06, sd + 0.05),
        new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.3 })
      );
      pivotGroup.add(plank, centerLine);
      group.add(pivotGroup);

      // Static fulcrum axle underneath
      const fulcrum = new THREE.Mesh(
        new THREE.CylinderGeometry(0.55, 0.55, sd + 1.4, 12),
        new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.6, roughness: 0.3 })
      );
      fulcrum.rotation.x = Math.PI / 2;
      fulcrum.position.set(sx, -1.25, sz);
      group.add(fulcrum);

      seesaws.push({
        x: sx,
        y: -0.5,
        z: sz,
        w: sw,
        h: 1.0,
        d: sd,
        angle: idx % 2 === 0 ? 0.08 : -0.08,
        angularVel: 0,
        maxAngle: 0.42,
        mesh: pivotGroup,
      });
    });

    // Mid Checkpoint Deck (Z = -50)
    addBoxPlatform('mid1', 0, 0, -51, 20, 2, 10, 0xf8fafc, { tex: gridTex, repeat: [5, 2], railSides: true });

    // Section 2: 3 Rotating Turntable Discs + Sweepers (Z = -63, -76, -88)
    const discs: [number, number, number, number][] = [
      [-4.2, -63, 7.2, 1.15],
      [4.2, -75, 7.2, -1.25],
      [0, -87, 7.6, 1.35],
    ];
    discs.forEach(([tx, tz, rad, omega], idx) => {
      const discGroup = new THREE.Group();
      discGroup.position.set(tx, -0.5, tz);

      const discMat = new THREE.MeshStandardMaterial({
        color: idx % 2 === 0 ? 0x10b981 : 0x8b5cf6,
        roughness: 0.42,
        metalness: 0.1,
      });
      const cyl = new THREE.Mesh(new THREE.CylinderGeometry(rad, rad * 1.04, 1.0, 28), discMat);
      cyl.receiveShadow = true;
      cyl.castShadow = true;
      discGroup.add(cyl);

      // Decorative spoke stripes so rotation is unmistakably clear
      const spokeMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.35 });
      for (let s = 0; s < 4; s++) {
        const spoke = new THREE.Mesh(new THREE.BoxGeometry(rad * 1.9, 0.08, 0.55), spokeMat);
        spoke.position.y = 0.52;
        spoke.rotation.y = (s * Math.PI) / 4;
        discGroup.add(spoke);
      }

      group.add(discGroup);
      turntables.push({ x: tx, y: 0, z: tz, radius: rad, h: 1.0, omega, angle: 0, mesh: discGroup });

      if (idx === 1) {
        const sm = createSweeperMesh(6.2, true, 0.4, 0xf43f5e);
        sm.position.set(tx, 0.8, tz);
        group.add(sm);
        sweepers.push({
          x: tx,
          y: 0.8,
          z: tz,
          length: 6.2,
          doubleSided: true,
          beamRadius: 0.42,
          angle: 0,
          omega: 1.85,
          accel: 0,
          maxOmega: 1.85,
          knockback: 13.5,
          mesh: sm,
        });
      }
    });

    // Mid Checkpoint 2 (Z = -97)
    addBoxPlatform('mid2', 0, 0, -98, 20, 2, 9, 0xf8fafc, { tex: gridTex, repeat: [5, 2], railSides: true });

    // Section 3: Trampoline Jump Pads & Twin Balance Beams (Z = -104 to -130)
    addBoxPlatform('bounce_left', -5.5, 0, -108, 6.2, 1.4, 6.2, 0xf43f5e, { bouncy: true, bounceVelocity: 17.5 });
    addBoxPlatform('bounce_right', 5.5, 0, -108, 6.2, 1.4, 6.2, 0xf43f5e, { bouncy: true, bounceVelocity: 17.5 });
    addBoxPlatform('beam_left', -5.2, 1.2, -122, 3.6, 1.4, 18, 0xfbbf24);
    addBoxPlatform('beam_mid', 0, 1.2, -122, 3.4, 1.4, 18, 0x38bdf8);
    addBoxPlatform('beam_right', 5.2, 1.2, -122, 3.6, 1.4, 18, 0xfbbf24);

    // Finish Plaza
    addBoxPlatform('finish', 0, 1.2, -141, 24, 2, 18, 0xf8fafc, {
      tex: finishTex,
      repeat: [6, 4],
      railSides: true,
    });
    const finishArch = createArchway(21, 9.5, 0xf59e0b, true, maxAnisotropy);
    finishArch.position.set(0, 1.2, -137.5);
    group.add(finishArch);

    // Strategic Power-Up Items along Whirly Seesaw
    addPowerUp('jump', -5.2, 1.5, -16);
    addPowerUp('shield', 5.2, 1.5, -25);
    addPowerUp('star', -4.8, 1.5, -34);
    addPowerUp('speed', 0, 1.35, -51);
    addPowerUp('shockwave', -4.2, 1.35, -63);
    addPowerUp('shield', 4.2, 1.35, -75);
    addPowerUp('jump', 0, 1.35, -87);
    addPowerUp('speed', 0, 1.35, -98);
    addPowerUp('star', 0, 2.6, -122);
  } else if (stageId === 'hex_drop') {
    finishZ = null;
    killY = -8.5;
    arenaCenter.set(0, 7, 0);
    arenaRadius = 22;
    skyTopHex = 0x818cf8;
    skyFogHex = 0xc7d2fe;
    introCamStart.set(28, 30, 28);
    introCamEnd.set(0, 25, 22);
    introCamLookAt.set(0, 12, 0);

    addArenaBackdrop(group, 0, 0.9);

    // 3 stacked hexagonal layers built with a single InstancedMesh for high FPS
    const hexRadius = 1.55;
    const gridRingCount = 5; // 91 tiles per layer -> 273 tiles total
    const layerSpecs = [
      { y: 14, color: new THREE.Color('#38bdf8') },
      { y: 7, color: new THREE.Color('#f59e0b') },
      { y: 0, color: new THREE.Color('#f43f5e') },
    ];

    const coords: { x: number; y: number; z: number; layer: number; color: THREE.Color }[] = [];
    layerSpecs.forEach((spec, layerIdx) => {
      for (let q = -gridRingCount; q <= gridRingCount; q++) {
        const r1 = Math.max(-gridRingCount, -q - gridRingCount);
        const r2 = Math.min(gridRingCount, -q + gridRingCount);
        for (let r = r1; r <= r2; r++) {
          const wx = hexRadius * Math.sqrt(3) * (q + r / 2) * 1.04;
          const wz = hexRadius * 1.5 * r * 1.04;
          // Subtle color tint variation per tile
          const c = spec.color.clone();
          c.offsetHSL(0, 0, ((q * 7 + r * 13) % 5) * 0.012 - 0.02);
          coords.push({ x: wx, y: spec.y, z: wz, layer: layerIdx, color: c });
        }
      }
    });

    const hexGeo = new THREE.CylinderGeometry(hexRadius * 0.96, hexRadius * 0.96, 0.55, 6);
    const hexMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.38,
      metalness: 0.12,
    });
    hexMesh = new THREE.InstancedMesh(hexGeo, hexMat, coords.length);
    hexMesh.castShadow = true;
    hexMesh.receiveShadow = true;
    hexMesh.frustumCulled = false;

    const dummy = new THREE.Object3D();
    coords.forEach((tile, idx) => {
      dummy.position.set(tile.x, tile.y - 0.275, tile.z);
      dummy.rotation.set(0, Math.PI / 6, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      hexMesh!.setMatrixAt(idx, dummy.matrix);
      hexMesh!.setColorAt(idx, tile.color);

      hexTiles.push({
        index: idx,
        x: tile.x,
        y: tile.y,
        z: tile.z,
        radius: hexRadius,
        layer: tile.layer,
        state: 'solid',
        timer: 0,
        baseColor: tile.color.clone(),
      });
    });
    hexMesh.instanceMatrix.needsUpdate = true;
    if (hexMesh.instanceColor) hexMesh.instanceColor.needsUpdate = true;
    hexMesh.computeBoundingSphere();
    group.add(hexMesh);

    // Spawn 20 runners evenly in a circle on the top layer (y = 14.1)
    for (let i = 0; i < 20; i++) {
      const a = (i / 20) * Math.PI * 2;
      const rad = i % 2 === 0 ? 7.2 : 10.6;
      spawnPoints.push(new THREE.Vector3(Math.cos(a) * rad, 14.15, Math.sin(a) * rad));
    }

    // Glowing slime void ring far below as visual hazard indicator
    const slimeDisc = new THREE.Mesh(
      new THREE.CircleGeometry(36, 36),
      new THREE.MeshStandardMaterial({
        color: 0xec4899,
        emissive: 0xbe185d,
        emissiveIntensity: 0.35,
        roughness: 0.25,
      })
    );
    slimeDisc.rotation.x = -Math.PI / 2;
    slimeDisc.position.y = -10.5;
    group.add(slimeDisc);

    // Strategic Power-Up Items across all 3 Hex-A-Drop layers
    addPowerUp('speed', 5.4, 15.35, 0);
    addPowerUp('jump', -5.4, 15.35, 3.6);
    addPowerUp('shockwave', 0, 15.35, -5.8);
    addPowerUp('jump', 0, 8.35, 5.4);
    addPowerUp('shield', 5.4, 8.35, -3.6);
    addPowerUp('star', -5.4, 8.35, -3.6);
    addPowerUp('jump', 4.6, 1.35, 4.6);
    addPowerUp('shockwave', -4.6, 1.35, -4.6);
    addPowerUp('star', 0, 1.35, 0);
  } else if (stageId === 'jump_sweeper') {
    finishZ = null;
    killY = -9.5;
    arenaCenter.set(0, 0, 0);
    arenaRadius = 15.5;
    skyTopHex = 0x38bdf8;
    skyFogHex = 0xe0f2fe;
    introCamStart.set(24, 20, 24);
    introCamEnd.set(0, 14, 24);
    introCamLookAt.set(0, 1.5, 0);

    addArenaBackdrop(group, 0, 0.9);

    // Central mechanical tower
    const towerBase = new THREE.Mesh(
      new THREE.CylinderGeometry(3.2, 3.8, 5.4, 24),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.35, metalness: 0.55 })
    );
    towerBase.position.y = 1.6;
    towerBase.castShadow = true;
    towerBase.receiveShadow = true;
    group.add(towerBase);

    const towerCap = new THREE.Mesh(
      new THREE.SphereGeometry(3.1, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.5),
      new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.25, metalness: 0.5 })
    );
    towerCap.position.y = 4.2;
    group.add(towerCap);

    // 12 radial platform tiles forming the jump ring (some drop over time!)
    const segCount = 12;
    const dropSchedule = [10, 16, 22, 28, 34, 40, 45];
    const dropOrder = [1, 5, 9, 3, 7, 11, 2];
    for (let i = 0; i < segCount; i++) {
      const a = (i / segCount) * Math.PI * 2;
      const midRad = 9.2;
      const px = Math.cos(a) * midRad;
      const pz = Math.sin(a) * midRad;
      const tileW = 6.4;
      const tileD = 9.6;

      const tileGroup = new THREE.Group();
      tileGroup.position.set(px, -0.8, pz);
      tileGroup.rotation.y = -a + Math.PI / 2;

      const tileMat = new THREE.MeshStandardMaterial({
        color: i % 2 === 0 ? 0xf8fafc : 0xe2e8f0,
        roughness: 0.5,
        metalness: 0.08,
      });
      const tileBox = new THREE.Mesh(new THREE.BoxGeometry(tileW, 1.6, tileD), tileMat);
      tileBox.receiveShadow = true;
      tileBox.castShadow = true;

      const accentBand = new THREE.Mesh(
        new THREE.BoxGeometry(tileW - 0.5, 0.08, 0.8),
        new THREE.MeshStandardMaterial({ color: i % 2 === 0 ? 0x0ea5e9 : 0xf43f5e, roughness: 0.4 })
      );
      accentBand.position.set(0, 0.82, 3.8);
      tileGroup.add(tileBox, accentBand);
      group.add(tileGroup);

      const dropIdx = dropOrder.indexOf(i);
      platforms.push({
        id: `ring_seg_${i}`,
        x: px,
        y: -0.8,
        z: pz,
        w: 6.8,
        h: 1.6,
        d: 6.8,
        baseX: px,
        baseY: -0.8,
        baseZ: pz,
        falling:
          dropIdx !== -1
            ? {
                triggerTime: dropSchedule[dropIdx],
                state: 'idle',
                timer: 0,
              }
            : undefined,
        mesh: tileGroup,
      });
    }

    // Inner safe collar ring around the tower so jumps feel fair
    const collarMat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.45, metalness: 0.1 });
    const collar = new THREE.Mesh(new THREE.CylinderGeometry(7.2, 7.2, 1.6, 28), collarMat);
    collar.position.y = -0.82;
    collar.receiveShadow = true;
    group.add(collar);
    turntables.push({ x: 0, y: 0, z: 0, radius: 7.2, h: 1.6, omega: 0, angle: 0, mesh: collar });

    // Lower fast jump sweeper beam
    const lowBar = createSweeperMesh(14.5, true, 0.42, 0x10b981);
    lowBar.position.set(0, 0.62, 0);
    group.add(lowBar);
    sweepers.push({
      x: 0,
      y: 0.62,
      z: 0,
      length: 14.5,
      doubleSided: true,
      beamRadius: 0.45,
      angle: 0,
      omega: 1.35,
      accel: 0.032,
      maxOmega: 2.95,
      knockback: 16,
      mesh: lowBar,
    });

    // Upper high counter-rotating bar (forces timed jumps)
    const highBar = createSweeperMesh(14.2, false, 0.55, 0xef4444);
    highBar.position.set(0, 2.35, 0);
    group.add(highBar);
    sweepers.push({
      x: 0,
      y: 2.35,
      z: 0,
      length: 14.2,
      doubleSided: false,
      beamRadius: 0.55,
      angle: Math.PI / 2,
      omega: -0.95,
      accel: -0.015,
      maxOmega: 1.9,
      knockback: 14,
      mesh: highBar,
    });

    for (let i = 0; i < 20; i++) {
      const a = (i / 20) * Math.PI * 2;
      const rad = 8.2 + (i % 2) * 2.4;
      spawnPoints.push(new THREE.Vector3(Math.cos(a) * rad, 0.15, Math.sin(a) * rad));
    }

    const slimeDisc = new THREE.Mesh(
      new THREE.CircleGeometry(34, 32),
      new THREE.MeshStandardMaterial({
        color: 0xf43f5e,
        emissive: 0xbe123c,
        emissiveIntensity: 0.3,
        roughness: 0.25,
      })
    );
    slimeDisc.rotation.x = -Math.PI / 2;
    slimeDisc.position.y = -11;
    group.add(slimeDisc);

    // Strategic Power-Up Items around the Jump Sweeper ring
    addPowerUp('jump', 9.2, 1.4, 0);
    addPowerUp('shield', -9.2, 1.4, 0);
    addPowerUp('shockwave', 0, 1.4, 9.2);
    addPowerUp('speed', 0, 1.4, -9.2);
    addPowerUp('star', 6.4, 1.4, 6.4);
    addPowerUp('star', -6.4, 1.4, -6.4);
  } else if (stageId === 'crown_blitz') {
    // crown_blitz (Final & Team Cumulative Score Stadium!)
    finishZ = null;
    killY = -10;
    arenaCenter.set(0, 2, 0);
    arenaRadius = 25;
    skyTopHex = 0x60a5fa;
    skyFogHex = 0xfef3c7;
    introCamStart.set(0, 26, 36);
    introCamEnd.set(0, 15, 29);
    introCamLookAt.set(0, 6, 0);

    addArenaBackdrop(group, 0, 1);

    // Main lower stadium floor (38 x 38)
    addBoxPlatform('stadium_floor', 0, 0, 0, 38, 2, 38, 0xf8fafc, {
      tex: gridTex,
      repeat: [8, 8],
      railSides: true,
    });

    // 4 Corner Bounce Pads that launch players up to the central Crown Sky Platform!
    const bounceCoords: [number, number][] = [
      [-13, -13],
      [13, -13],
      [-13, 13],
      [13, 13],
    ];
    bounceCoords.forEach(([bx, bz], i) => {
      addBoxPlatform(`crown_bounce_${i}`, bx, 0.35, bz, 5.2, 0.7, 5.2, 0xf43f5e, {
        bouncy: true,
        bounceVelocity: 18.5,
      });
    });

    // 4 Stepping bridges leading from outer sides to the central upper deck
    addBoxPlatform('step_n', 0, 2.2, -11.5, 6.2, 1.2, 7.5, 0x38bdf8);
    addBoxPlatform('step_s', 0, 2.2, 11.5, 6.2, 1.2, 7.5, 0x38bdf8);
    addBoxPlatform('step_w', -11.5, 2.2, 0, 7.5, 1.2, 6.2, 0x10b981);
    addBoxPlatform('step_e', 11.5, 2.2, 0, 7.5, 1.2, 6.2, 0x10b981);

    // Upper Central Crown Sky Platform (y = 4.6)
    addBoxPlatform('crown_deck', 0, 4.6, 0, 12, 1.4, 12, 0xfef3c7, {
      tex: finishTex,
      repeat: [3, 3],
    });

    // 4 Protective Bumpers around lower stadium
    const bumpPts: [number, number][] = [
      [-8, -8],
      [8, -8],
      [-8, 8],
      [8, 8],
    ];
    bumpPts.forEach(([bx, bz], i) => {
      const bm = createBumperMesh(1.3, 2.4, i % 2 === 0 ? 0xf59e0b : 0x8b5cf6);
      bm.position.set(bx, 0, bz);
      group.add(bm);
      bumpers.push({ x: bx, y: 0, z: bz, radius: 1.35, height: 2.4, impulse: 14, pulseTimer: 0, mesh: bm });
    });

    // Central upper rotating sweeper guarding the crown!
    const crownSweeper = createSweeperMesh(5.6, true, 0.36, 0xef4444);
    crownSweeper.position.set(0, 5.3, 0);
    group.add(crownSweeper);
    sweepers.push({
      x: 0,
      y: 5.3,
      z: 0,
      length: 5.6,
      doubleSided: true,
      beamRadius: 0.38,
      angle: 0,
      omega: 1.55,
      accel: 0.01,
      maxOmega: 2.2,
      knockback: 12.5,
      mesh: crownSweeper,
    });

    // Collectible Golden Rings scattered around lower floor + bridges + high bonus rings
    const ringDefs: [number, number, number, number, boolean][] = [
      [-15, 1.4, 0, 15, false],
      [15, 1.4, 0, 15, false],
      [0, 1.4, -15, 15, false],
      [0, 1.4, 15, 15, false],
      [-14, 1.4, -7, 15, false],
      [14, 1.4, -7, 15, false],
      [-14, 1.4, 7, 15, false],
      [14, 1.4, 7, 15, false],
      [-7, 1.4, -14, 15, false],
      [7, 1.4, -14, 15, false],
      [-7, 1.4, 14, 15, false],
      [7, 1.4, 14, 15, false],
      // Elevated bridge rings (higher points)
      [0, 3.8, -11.5, 25, true],
      [0, 3.8, 11.5, 25, true],
      [-11.5, 3.8, 0, 25, true],
      [11.5, 3.8, 0, 25, true],
    ];
    ringDefs.forEach(([rx, ry, rz, val, isBonus], idx) => {
      const rm = createCollectibleRingMesh(isBonus ? 1.05 : 0.88, isBonus);
      rm.position.set(rx, ry, rz);
      group.add(rm);
      rings.push({
        id: idx,
        x: rx,
        y: ry,
        z: rz,
        radius: 1.45,
        value: val,
        active: true,
        respawnTimer: 0,
        isCrownBonus: isBonus,
        mesh: rm,
      });
    });

    // Floating Golden Crown at peak (0, 6.7, 0)
    // In Solo mode: grabbing it wins the round immediately!
    // In Team mode: acts as a massive +50 pt respawning Mega Crown Ring!
    if (mode === 'solo_knockout') {
      const crownMesh = createCrownMesh();
      crownMesh.position.set(0, 6.8, 0);
      group.add(crownMesh);
      crownGoal = { x: 0, y: 6.8, z: 0, radius: 1.85, mesh: crownMesh };
    } else {
      const crownMesh = createCrownMesh();
      crownMesh.position.set(0, 6.8, 0);
      group.add(crownMesh);
      rings.push({
        id: 999,
        x: 0,
        y: 6.8,
        z: 0,
        radius: 1.85,
        value: 50,
        active: true,
        respawnTimer: 0,
        isCrownBonus: true,
        mesh: crownMesh,
      });
    }

    for (let i = 0; i < 20; i++) {
      const a = (i / 20) * Math.PI * 2;
      const rad = 14.5 + (i % 2) * 2.2;
      spawnPoints.push(new THREE.Vector3(Math.cos(a) * rad, 0.15, Math.sin(a) * rad));
    }
    checkpoints.push({ z: 16, x: 0, y: 0.2 });

    // Strategic Power-Up Items across Crown Blitz lower stadium & upper crown deck
    addPowerUp('speed', -11, 1.4, -11);
    addPowerUp('jump', 11, 1.4, -11);
    addPowerUp('shield', -11, 1.4, 11);
    addPowerUp('shockwave', 11, 1.4, 11);
    addPowerUp('shockwave', 0, 6.0, -4.2);
    addPowerUp('shield', 0, 6.0, 4.2);
    addPowerUp('jump', -4.2, 6.0, 0);
    addPowerUp('speed', 4.2, 6.0, 0);
  } else if (stageId === 'quiz_relay') {
    // TalesRunner-style 10-Stage Quiz Relay Mega-Track
    const SECTION_COUNT = 10;
    const SECTION_LEN = 40;
    finishZ = -SECTION_COUNT * SECTION_LEN - 1.5;
    killY = -12;
    arenaCenter.set(0, 0, -200);
    arenaRadius = 220;
    skyTopHex = 0x38bdf8;
    skyFogHex = 0xe0f2fe;
    introCamStart.set(16, 22, -48);
    introCamEnd.set(0, 11, 14);
    introCamLookAt.set(0, 2, -26);

    addArenaBackdrop(group, -60, 1.0);
    addArenaBackdrop(group, -200, 1.0);
    addArenaBackdrop(group, -340, 1.0);

    // 20 side-by-side starting line spawn positions on the exact same starting Z line
    for (let i = 0; i < 20; i++) {
      const col = i % 10;
      const row = Math.floor(i / 10);
      spawnPoints.push(new THREE.Vector3((col - 4.5) * 1.85, 0.15, 0.8 + row * 1.6));
    }

    const sectionAccentHexes = [
      0x0ea5e9, 0x10b981, 0xf59e0b, 0x8b5cf6, 0xf43f5e,
      0x06b6d4, 0xf97316, 0x6366f1, 0xec4899, 0xeab308,
    ];
    const sectionBannerColors = [
      '#0369a1', '#047857', '#b45309', '#6d28d9', '#be123c',
      '#0e7490', '#c2410c', '#4338ca', '#be185d', '#a16207',
    ];

    const startLineMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0xfef08a,
      emissiveIntensity: 0.25,
      roughness: 0.3,
    });
    const gatePillarMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.35,
      metalness: 0.45,
    });
    const waitFenceMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0284c7,
      emissiveIntensity: 0.2,
      roughness: 0.35,
      metalness: 0.25,
    });

    for (let s = 0; s < SECTION_COUNT; s++) {
      const waitCenterZ = -s * SECTION_LEN;
      const startLineZ = waitCenterZ - 2.6;
      const startGateZ = waitCenterZ - 4.6;
      const quizGateZ = waitCenterZ - 33.4;
      const nextWaitCenterZ = -(s + 1) * SECTION_LEN;
      const accentHex = sectionAccentHexes[s % sectionAccentHexes.length];
      const bannerBg = sectionBannerColors[s % sectionBannerColors.length];

      // Checkpoint on every waiting plaza so falling off respawns cleanly at this section's starting line
      checkpoints.push({ z: waitCenterZ + 0.5, x: 0, y: 0.2 });

      // 1. Waiting & Same-Starting-Line Plaza Deck (22 x 10)
      addBoxPlatform(`quiz_wait_${s}`, 0, 0, waitCenterZ, 22, 2, 10, 0xf8fafc, {
        tex: gridTex,
        repeat: [5, 2],
        railSides: true,
      });

      // Painted Starting Line Strip across the waiting deck
      const startStrip = new THREE.Mesh(new THREE.BoxGeometry(20.6, 0.08, 0.75), startLineMat);
      startStrip.position.set(0, 0.04, startLineZ);
      group.add(startStrip);

      // Waiting Plaza Corner Glow Bollards
      for (const sx of [-10.4, 10.4]) {
        const bollard = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.38, 2.2, 10), waitFenceMat);
        bollard.position.set(sx, 1.1, startGateZ);
        bollard.castShadow = true;
        group.add(bollard);
      }

      // Starting Gate Energy Barrier (holds all runners behind the exact same starting line during countdown & waiting)
      const startBarrierMat = new THREE.MeshStandardMaterial({
        color: 0x22d3ee,
        emissive: 0x06b6d4,
        emissiveIntensity: 0.55,
        transparent: true,
        opacity: 0.42,
        roughness: 0.15,
        side: THREE.DoubleSide,
      });
      const startBarrierMesh = new THREE.Mesh(new THREE.BoxGeometry(20.4, 3.6, 0.35), startBarrierMat);
      startBarrierMesh.position.set(0, 1.8, startGateZ);
      group.add(startBarrierMesh);

      // Overhead Waiting Space Sign for Stages 2..10
      if (s > 0) {
        const waitSignTex = createQuizBannerTexture(
          `STAGE ${s + 1} 대기 공간`,
          '모두 같은 출발선에서 출발!',
          '#0f172a',
          '#38bdf8'
        );
        const waitSign = new THREE.Mesh(
          new THREE.BoxGeometry(10.5, 2.1, 0.45),
          new THREE.MeshStandardMaterial({ map: waitSignTex, roughness: 0.35 })
        );
        waitSign.position.set(0, 5.4, waitCenterZ - 4.4);
        group.add(waitSign);
      }

      // 2. Obstacle Sprint Corridor (from waitCenterZ - 5 to waitCenterZ - 35, length 30)
      const corridorCenterZ = waitCenterZ - 20;
      const variant = s % 5;

      if (variant === 0) {
        // Variant A: Speed Belt Sprint + Twin Pinball Bumpers
        addBoxPlatform(`quiz_cor_${s}`, 0, 0, corridorCenterZ, 16, 2, 30, 0xf8fafc, {
          tex: gridTex,
          repeat: [4, 7],
          railSides: true,
        });
        addBoxPlatform(`quiz_boost_${s}`, 0, 0.08, waitCenterZ - 14, 5.6, 0.18, 12, 0x0ea5e9, {
          tex: boostTex,
          repeat: [1, 3],
          conveyorZ: -7.5,
        });
        for (const [bx, bz] of [
          [-3.8, waitCenterZ - 22],
          [3.8, waitCenterZ - 22],
          [0, waitCenterZ - 27],
        ]) {
          const bm = createBumperMesh(1.3, 2.3, accentHex);
          bm.position.set(bx, 0, bz);
          group.add(bm);
          bumpers.push({ x: bx, y: 0, z: bz, radius: 1.35, height: 2.3, impulse: 13.5, pulseTimer: 0, mesh: bm });
        }
        addPowerUp('speed', 0, 1.35, waitCenterZ - 11);
      } else if (variant === 1) {
        // Variant B: Rotating Sweeper Bar + Side Bumpers + Bonus Star
        addBoxPlatform(`quiz_cor_${s}`, 0, 0, corridorCenterZ, 16, 2, 30, 0xf8fafc, {
          tex: gridTex,
          repeat: [4, 7],
          railSides: true,
        });
        const swMesh = createSweeperMesh(7.2, true, 0.38, 0xf43f5e);
        swMesh.position.set(0, 0.72, waitCenterZ - 19);
        group.add(swMesh);
        sweepers.push({
          x: 0,
          y: 0.72,
          z: waitCenterZ - 19,
          length: 7.2,
          doubleSided: true,
          beamRadius: 0.4,
          angle: s * 0.6,
          omega: s % 2 === 0 ? 1.85 : -1.85,
          accel: 0,
          maxOmega: 2.0,
          knockback: 13,
          mesh: swMesh,
        });
        addPowerUp('jump', -4.2, 1.35, waitCenterZ - 12);
        addPowerUp('star', 4.2, 1.35, waitCenterZ - 26);
      } else if (variant === 2) {
        // Variant C: Twin Swinging Pendulums + Shield
        addBoxPlatform(`quiz_cor_${s}`, 0, 0, corridorCenterZ, 16, 2, 30, 0xf8fafc, {
          tex: gridTex,
          repeat: [4, 7],
          railSides: true,
        });
        const pConfigs: [number, number][] = [
          [waitCenterZ - 15, 0],
          [waitCenterZ - 25, Math.PI],
        ];
        pConfigs.forEach(([pz, phase]) => {
          const gantry = createArchway(15.5, 10.2, 0x64748b, false, maxAnisotropy);
          gantry.position.set(0, 0, pz);
          group.add(gantry);

          const pG = new THREE.Group();
          pG.position.set(0, 10.2, pz);
          const rope = new THREE.Mesh(
            new THREE.CylinderGeometry(0.13, 0.13, 8.2, 8),
            new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.6, roughness: 0.35 })
          );
          rope.position.y = -4.1;
          const ball = new THREE.Mesh(
            new THREE.SphereGeometry(1.45, 18, 14),
            new THREE.MeshStandardMaterial({
              color: accentHex,
              roughness: 0.28,
              metalness: 0.18,
            })
          );
          ball.position.y = -8.2;
          ball.castShadow = true;
          pG.add(rope, ball);
          group.add(pG);

          pendulums.push({
            pivotX: 0,
            pivotY: 10.2,
            pivotZ: pz,
            ropeLen: 8.2,
            ballRadius: 1.45,
            maxAngle: 0.72,
            speed: 2.1,
            phase,
            curX: 0,
            curY: 2.0,
            curZ: pz,
            pivotGroup: pG,
          });
        });
        addPowerUp('shield', 0, 1.35, waitCenterZ - 10);
        addPowerUp('star', 0, 1.35, waitCenterZ - 20);
      } else if (variant === 3) {
        // Variant D: Trampoline Jump Pads + Moving Center Bridge
        addBoxPlatform(`quiz_cor_a_${s}`, 0, 0, waitCenterZ - 10.5, 16, 2, 11, 0xf8fafc, {
          tex: gridTex,
          repeat: [4, 3],
          railSides: true,
        });
        addBoxPlatform(`quiz_bounce_${s}`, 0, 0.25, waitCenterZ - 13.8, 5.2, 0.5, 3.6, 0xf43f5e, {
          bouncy: true,
          bounceVelocity: 14.5,
        });
        addBoxPlatform(`quiz_bridge_${s}`, 0, 0.3, waitCenterZ - 21, 9.5, 1.6, 10, accentHex, {
          movingX: { amp: 3.4, speed: 1.65, phase: s * 0.9 },
        });
        addBoxPlatform(`quiz_cor_b_${s}`, 0, 0, waitCenterZ - 30.5, 16, 2, 9, 0xf8fafc, {
          tex: gridTex,
          repeat: [4, 2],
          railSides: true,
        });
        addPowerUp('speed', 4.6, 1.35, waitCenterZ - 10);
      } else {
        // Variant E: Zig-Zag Bumper Gauntlet + Sweeper + Shockwave
        addBoxPlatform(`quiz_cor_${s}`, 0, 0, corridorCenterZ, 16, 2, 30, 0xf8fafc, {
          tex: gridTex,
          repeat: [4, 7],
          railSides: true,
        });
        const zigPts: [number, number][] = [
          [-4.2, waitCenterZ - 12],
          [4.2, waitCenterZ - 12],
          [0, waitCenterZ - 18],
          [-4.5, waitCenterZ - 25],
          [4.5, waitCenterZ - 25],
        ];
        zigPts.forEach(([bx, bz], bi) => {
          const bm = createBumperMesh(1.25, 2.2, bi % 2 === 0 ? 0xf59e0b : accentHex);
          bm.position.set(bx, 0, bz);
          group.add(bm);
          bumpers.push({ x: bx, y: 0, z: bz, radius: 1.3, height: 2.2, impulse: 13.5, pulseTimer: 0, mesh: bm });
        });
        addPowerUp('shockwave', 0, 1.35, waitCenterZ - 12);
        addPowerUp('star', 0, 1.35, waitCenterZ - 25);
      }

      // 3. Quiz Gate Archway + Locked Barrier at quizGateZ
      const archGroup = new THREE.Group();
      archGroup.position.set(0, 0, quizGateZ);

      const leftPillar = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 0.78, 7.6, 14), gatePillarMat);
      leftPillar.position.set(-8.1, 3.8, 0);
      leftPillar.castShadow = true;
      const rightPillar = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 0.78, 7.6, 14), gatePillarMat);
      rightPillar.position.set(8.1, 3.8, 0);
      rightPillar.castShadow = true;

      const signTex = createQuizBannerTexture(
        `QUIZ ${s + 1} / ${SECTION_COUNT}`,
        '정답을 맞혀야 관문을 통과할 수 있어요!',
        bannerBg,
        '#fde047'
      );
      const topSign = new THREE.Mesh(
        new THREE.BoxGeometry(17.8, 2.5, 1.1),
        new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.32, metalness: 0.1 })
      );
      topSign.position.set(0, 7.8, 0);
      topSign.castShadow = true;
      archGroup.add(leftPillar, rightPillar, topSign);
      group.add(archGroup);

      // Glowing Rose-Amber Quiz Barrier Wall (blocks passage until solved!)
      const quizBarrierMat = new THREE.MeshStandardMaterial({
        color: 0xf43f5e,
        emissive: 0xe11d48,
        emissiveIntensity: 0.65,
        transparent: true,
        opacity: 0.56,
        roughness: 0.12,
        side: THREE.DoubleSide,
      });
      const quizBarrierMesh = new THREE.Mesh(new THREE.BoxGeometry(15.6, 6.4, 0.45), quizBarrierMat);
      quizBarrierMesh.position.set(0, 3.2, quizGateZ);
      group.add(quizBarrierMesh);

      quizGates.push({
        index: s,
        waitCenterZ,
        startLineZ,
        startGateZ,
        quizGateZ,
        nextWaitCenterZ,
        startBarrierMesh,
        quizBarrierMesh,
      });
    }

    // 4. Grand Golden Finish Plaza right past Quiz Gate 10!
    const finalPlazaZ = -SECTION_COUNT * SECTION_LEN - 2;
    addBoxPlatform('quiz_finish_plaza', 0, 0, finalPlazaZ, 24, 2, 16, 0xf8fafc, {
      tex: finishTex,
      repeat: [6, 4],
      railSides: true,
    });
    const finishArch = createArchway(21, 9.5, 0xf59e0b, true, maxAnisotropy);
    finishArch.position.set(0, 0, finishZ);
    group.add(finishArch);
  }

  const dispose = () => {
    group.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.geometry.dispose();
        const disposeMat = (m: THREE.Material) => {
          if ('map' in m && (m as THREE.MeshStandardMaterial).map) {
            (m as THREE.MeshStandardMaterial).map?.dispose();
          }
          m.dispose();
        };
        if (Array.isArray(obj.material)) {
          obj.material.forEach(disposeMat);
        } else {
          disposeMat(obj.material);
        }
      }
    });
  };

  return {
    group,
    stageId,
    platforms,
    turntables,
    seesaws,
    sweepers,
    bumpers,
    pendulums,
    hexTiles,
    hexMesh,
    rings,
    powerUps,
    quizGates,
    crownGoal,
    finishZ,
    checkpoints,
    killY,
    spawnPoints,
    introCamStart,
    introCamEnd,
    introCamLookAt,
    arenaCenter,
    arenaRadius,
    skyTopHex,
    skyFogHex,
    dispose,
  };
}

/**
 * Builds the sunny Game-Show Lobby & Podium showcase pedestal stage.
 */
export function buildShowcaseStage(maxAnisotropy = 4): { group: THREE.Group; dispose: () => void } {
  const group = new THREE.Group();
  const floorTex = createTrackSurfaceTexture('#f8fafc', '#cbd5e1', 'grid', maxAnisotropy);
  floorTex.repeat.set(6, 6);

  // Main circular broadcast pedestal
  const deck = new THREE.Mesh(
    new THREE.CylinderGeometry(11, 12.2, 1.8, 36),
    new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.45, metalness: 0.08 })
  );
  deck.position.y = -0.9;
  deck.receiveShadow = true;
  group.add(deck);

  // Outer golden trim ring
  const rim = new THREE.Mesh(
    new THREE.TorusGeometry(11.1, 0.28, 12, 48),
    new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.22, metalness: 0.78 })
  );
  rim.rotation.x = Math.PI / 2;
  rim.position.y = 0.02;
  group.add(rim);

  // 3-step winner podium in the rear-center for Lobby & Podium showcase
  const stepData = [
    { x: 0, h: 1.5, color: 0xf59e0b },
    { x: -2.9, h: 0.95, color: 0x94a3b8 },
    { x: 2.9, h: 0.6, color: 0xd97706 },
  ];
  stepData.forEach((s) => {
    const step = new THREE.Mesh(
      new THREE.CylinderGeometry(1.35, 1.45, s.h, 24),
      new THREE.MeshStandardMaterial({ color: s.color, roughness: 0.28, metalness: 0.45 })
    );
    step.position.set(s.x, s.h / 2, -3.5);
    step.castShadow = true;
    step.receiveShadow = true;
    group.add(step);
  });

  // Grand backdrop arch
  const arch = createArchway(16, 8.5, 0x0ea5e9, false, maxAnisotropy);
  arch.position.set(0, 0, -7.5);
  group.add(arch);

  addArenaBackdrop(group, -12, 0.9);

  const dispose = () => {
    group.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.geometry.dispose();
        if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
        else obj.material.dispose();
      }
    });
  };

  return { group, dispose };
}

export interface LobbyPlazaBuildResult {
  group: THREE.Group;
  platforms: PlatformCollider[];
  turntables: TurntableCollider[];
  bumpers: BumperObstacle[];
  spawnPoints: THREE.Vector3[];
  beachBall: {
    mesh: THREE.Object3D;
    pos: THREE.Vector3;
    vel: THREE.Vector3;
    radius: number;
  };
  balloons: {
    group: THREE.Group;
    baseY: number;
    phase: number;
  }[];
  peakStar: THREE.Object3D;
  dispose: () => void;
}

function createBeachBallTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const stripes = ['#f43f5e', '#ffffff', '#38bdf8', '#ffffff', '#f59e0b', '#ffffff', '#10b981', '#ffffff'];
  const stripeW = canvas.width / stripes.length;
  stripes.forEach((col, idx) => {
    ctx.fillStyle = col;
    ctx.fillRect(idx * stripeW, 0, stripeW + 1, canvas.height);
  });
  // Top & bottom polar cap accent
  ctx.fillStyle = '#fde047';
  ctx.fillRect(0, 0, canvas.width, 28);
  ctx.fillRect(0, canvas.height - 28, canvas.width, 28);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function createHotAirBalloon(primaryHex: number, stripeHex: number): THREE.Group {
  const g = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({
    color: primaryHex,
    roughness: 0.45,
    metalness: 0.05,
  });
  const stripeMat = new THREE.MeshStandardMaterial({
    color: stripeHex,
    roughness: 0.4,
    metalness: 0.05,
  });
  const basketMat = new THREE.MeshStandardMaterial({
    color: 0x92400e,
    roughness: 0.85,
    metalness: 0.05,
  });

  const envelope = new THREE.Mesh(new THREE.SphereGeometry(3.2, 18, 14), bodyMat);
  envelope.scale.set(1, 1.18, 1);
  envelope.position.y = 3.8;
  g.add(envelope);

  const belt = new THREE.Mesh(new THREE.TorusGeometry(3.22, 0.32, 8, 24), stripeMat);
  belt.rotation.x = Math.PI / 2;
  belt.position.y = 3.8;
  g.add(belt);

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 0.75, 1.2, 12), stripeMat);
  neck.position.y = 0.4;
  g.add(neck);

  const basket = new THREE.Mesh(new THREE.BoxGeometry(1.3, 1.1, 1.3), basketMat);
  basket.position.y = -1.6;
  g.add(basket);

  return g;
}

/**
 * Builds the interactive Sky Festival Waiting Plaza (PUBG-style pre-match playground)
 * with parkour tower, trampoline pads, turntable carousel, pinball bumpers, and kickable beach ball.
 */
export function buildLobbyPlazaStage(maxAnisotropy = 4): LobbyPlazaBuildResult {
  const group = new THREE.Group();
  const platforms: PlatformCollider[] = [];
  const turntables: TurntableCollider[] = [];
  const bumpers: BumperObstacle[] = [];
  const spawnPoints: THREE.Vector3[] = [];
  const balloons: { group: THREE.Group; baseY: number; phase: number }[] = [];

  const plazaTex = createTrackSurfaceTexture('#f8fafc', '#cbd5e1', 'grid', maxAnisotropy);
  plazaTex.repeat.set(10, 10);

  const addPlazaBox = (
    id: string,
    x: number,
    yTop: number,
    z: number,
    w: number,
    h: number,
    d: number,
    colorHex: number,
    opts: {
      tex?: THREE.CanvasTexture;
      bouncy?: boolean;
      bounceVelocity?: number;
      rimColor?: number;
    } = {}
  ) => {
    const yCenter = yTop - h / 2;
    const mat = new THREE.MeshStandardMaterial({
      color: opts.tex ? 0xffffff : colorHex,
      map: opts.tex,
      roughness: opts.bouncy ? 0.25 : 0.55,
      metalness: 0.06,
    });
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    mesh.receiveShadow = true;
    mesh.castShadow = true;

    const container = new THREE.Group();
    container.position.set(x, yCenter, z);
    container.add(mesh);

    if (opts.rimColor !== undefined) {
      const rimMat = new THREE.MeshStandardMaterial({
        color: opts.rimColor,
        roughness: 0.35,
        metalness: 0.18,
      });
      const borderT = 0.5;
      const borderH = h + 0.22;
      const north = new THREE.Mesh(new THREE.BoxGeometry(w + borderT * 2, borderH, borderT), rimMat);
      north.position.set(0, 0.06, -d / 2 - borderT / 2);
      const south = new THREE.Mesh(new THREE.BoxGeometry(w + borderT * 2, borderH, borderT), rimMat);
      south.position.set(0, 0.06, d / 2 + borderT / 2);
      const west = new THREE.Mesh(new THREE.BoxGeometry(borderT, borderH, d), rimMat);
      west.position.set(-w / 2 - borderT / 2, 0.06, 0);
      const east = new THREE.Mesh(new THREE.BoxGeometry(borderT, borderH, d), rimMat);
      east.position.set(w / 2 + borderT / 2, 0.06, 0);
      container.add(north, south, west, east);
    }

    group.add(container);
    platforms.push({
      id,
      x,
      y: yCenter,
      z,
      w,
      h,
      d,
      baseX: x,
      baseY: yCenter,
      baseZ: z,
      bouncy: opts.bouncy,
      bounceVelocity: opts.bounceVelocity,
      mesh: container,
    });
  };

  // Main spacious Sky Festival Island (42 x 42)
  addPlazaBox('plaza_main', 0, 0, 0, 42, 2.2, 42, 0xf8fafc, {
    tex: plazaTex,
    rimColor: 0x0ea5e9,
  });

  // Under-island tapered floating base for stylized sky-island silhouette
  const islandUnderside = new THREE.Mesh(
    new THREE.CylinderGeometry(20, 9, 7.5, 8),
    new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.65, metalness: 0.08 })
  );
  islandUnderside.position.y = -5.8;
  islandUnderside.rotation.y = Math.PI / 8;
  group.add(islandUnderside);

  // Center Gathering Ring decal on the plaza floor
  const centerRing = new THREE.Mesh(
    new THREE.RingGeometry(4.6, 5.25, 42),
    new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      emissive: 0xd97706,
      emissiveIntensity: 0.22,
      roughness: 0.3,
      side: THREE.DoubleSide,
    })
  );
  centerRing.rotation.x = -Math.PI / 2;
  centerRing.position.set(0, 0.03, 0);
  group.add(centerRing);

  const centerDisc = new THREE.Mesh(
    new THREE.CircleGeometry(4.55, 36),
    new THREE.MeshStandardMaterial({
      color: 0xe0f2fe,
      roughness: 0.5,
      metalness: 0.05,
    })
  );
  centerDisc.rotation.x = -Math.PI / 2;
  centerDisc.position.set(0, 0.02, 0);
  group.add(centerDisc);

  // Grand Sky Festival Archway on the North side (-Z)
  const arch = createArchway(18, 9.2, 0xf59e0b, false, maxAnisotropy);
  arch.position.set(0, 0, -17.5);
  group.add(arch);

  // Decorative corner festival poles + glowing lantern spheres
  const cornerColors = [0xf43f5e, 0x38bdf8, 0x10b981, 0xf59e0b];
  const cornerCoords: [number, number][] = [
    [-19.5, -19.5],
    [19.5, -19.5],
    [-19.5, 19.5],
    [19.5, 19.5],
  ];
  cornerCoords.forEach(([cx, cz], idx) => {
    const pole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.28, 0.36, 5.6, 10),
      new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.4, metalness: 0.4 })
    );
    pole.position.set(cx, 2.8, cz);
    pole.castShadow = true;
    const lamp = new THREE.Mesh(
      new THREE.SphereGeometry(0.75, 14, 12),
      new THREE.MeshStandardMaterial({
        color: cornerColors[idx],
        emissive: cornerColors[idx],
        emissiveIntensity: 0.35,
        roughness: 0.22,
      })
    );
    lamp.position.set(cx, 6.0, cz);
    group.add(pole, lamp);
  });

  // ZONE 1 (NW): 4-Step Mini Parkour Tower + Spinning Golden Star
  addPlazaBox('parkour_1', -12.5, 1.35, -3.5, 4.4, 1.35, 4.4, 0x38bdf8);
  addPlazaBox('parkour_2', -14.5, 2.7, -8.2, 4.2, 2.7, 4.2, 0x10b981);
  addPlazaBox('parkour_3', -10.5, 4.05, -11.5, 4.2, 4.05, 4.2, 0xf59e0b);
  addPlazaBox('parkour_4', -14.5, 5.4, -14.8, 4.8, 5.4, 4.8, 0xf43f5e);

  const peakStar = new THREE.Mesh(
    new THREE.OctahedronGeometry(1.15, 0),
    new THREE.MeshStandardMaterial({
      color: 0xfbbf24,
      emissive: 0xd97706,
      emissiveIntensity: 0.42,
      roughness: 0.16,
      metalness: 0.85,
    })
  );
  peakStar.position.set(-14.5, 7.2, -14.8);
  peakStar.castShadow = true;
  group.add(peakStar);

  // ZONE 2 (NE): 2 Super Trampoline Bounce Pads + Sky Lookout Deck
  addPlazaBox('trampoline_1', 11.5, 0.45, -7.5, 5.2, 0.45, 5.2, 0xf43f5e, {
    bouncy: true,
    bounceVelocity: 17.5,
  });
  addPlazaBox('trampoline_2', 15.2, 0.45, -12.5, 5.2, 0.45, 5.2, 0xec4899, {
    bouncy: true,
    bounceVelocity: 18.5,
  });
  addPlazaBox('sky_lookout', 10.5, 4.2, -14.8, 5.6, 1.0, 5.2, 0xa855f7);

  // ZONE 3 (SW): Spinning Turntable Carousel
  const carouselX = -11.5;
  const carouselZ = 10.0;
  const carouselRad = 5.8;
  const carouselGroup = new THREE.Group();
  carouselGroup.position.set(carouselX, 0.08, carouselZ);
  const carouselCyl = new THREE.Mesh(
    new THREE.CylinderGeometry(carouselRad, carouselRad * 1.03, 0.36, 30),
    new THREE.MeshStandardMaterial({ color: 0x10b981, roughness: 0.4, metalness: 0.1 })
  );
  carouselCyl.receiveShadow = true;
  carouselGroup.add(carouselCyl);
  const spokeMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.32 });
  for (let s = 0; s < 4; s++) {
    const spoke = new THREE.Mesh(new THREE.BoxGeometry(carouselRad * 1.88, 0.08, 0.5), spokeMat);
    spoke.position.y = 0.2;
    spoke.rotation.y = (s * Math.PI) / 4;
    carouselGroup.add(spoke);
  }
  group.add(carouselGroup);
  turntables.push({
    x: carouselX,
    y: 0.26,
    z: carouselZ,
    radius: carouselRad,
    h: 0.36,
    omega: 1.05,
    angle: 0,
    mesh: carouselGroup,
  });

  // ZONE 4 (SE): Playful Pinball Bumper Cluster
  const bumperSpecs: [number, number, number][] = [
    [9.5, 7.5, 0xf59e0b],
    [14.2, 7.5, 0x38bdf8],
    [9.5, 12.5, 0xf43f5e],
    [14.2, 12.5, 0x8b5cf6],
  ];
  bumperSpecs.forEach(([bx, bz, col]) => {
    const bm = createBumperMesh(1.3, 2.2, col);
    bm.position.set(bx, 0, bz);
    group.add(bm);
    bumpers.push({
      x: bx,
      y: 0,
      z: bz,
      radius: 1.35,
      height: 2.2,
      impulse: 13.5,
      pulseTimer: 0,
      mesh: bm,
    });
  });

  // Giant Kickable Beach Ball in the center-front plaza
  const ballRadius = 1.35;
  const ballTex = createBeachBallTexture(maxAnisotropy);
  const ballMesh = new THREE.Mesh(
    new THREE.SphereGeometry(ballRadius, 24, 18),
    new THREE.MeshStandardMaterial({ map: ballTex, roughness: 0.28, metalness: 0.05 })
  );
  ballMesh.position.set(0, ballRadius, -4.5);
  ballMesh.castShadow = true;
  ballMesh.receiveShadow = true;
  group.add(ballMesh);

  // Floating Hot-Air Balloons surrounding the Sky Festival Island
  const balloonConfigs: [number, number, number, number, number][] = [
    [-34, 15, -26, 0xf43f5e, 0xfef08a],
    [35, 19, -20, 0x38bdf8, 0xffffff],
    [-38, 12, 18, 0xf59e0b, 0xfecdd3],
    [36, 14, 22, 0x10b981, 0xfef08a],
    [-12, 24, -44, 0x8b5cf6, 0xe0f2fe],
    [18, 22, -46, 0xf97316, 0xffffff],
  ];
  balloonConfigs.forEach(([bx, by, bz, primary, stripe], idx) => {
    const bGroup = createHotAirBalloon(primary, stripe);
    bGroup.position.set(bx, by, bz);
    group.add(bGroup);
    balloons.push({ group: bGroup, baseY: by, phase: idx * 1.15 });
  });

  addArenaBackdrop(group, -6, 0.95);

  // 20 comfortable plaza spawn points around center court
  spawnPoints.push(new THREE.Vector3(0, 0.15, 3.2));
  for (let i = 1; i < 20; i++) {
    const ring = i <= 8 ? 6.4 : 9.8;
    const angle = ((i - 1) / (i <= 8 ? 8 : 11)) * Math.PI * 2 + (i > 8 ? 0.25 : 0);
    spawnPoints.push(new THREE.Vector3(Math.cos(angle) * ring, 0.15, Math.sin(angle) * ring + 1.0));
  }

  const dispose = () => {
    group.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.geometry.dispose();
        if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
        else obj.material.dispose();
      }
    });
  };

  return {
    group,
    platforms,
    turntables,
    bumpers,
    spawnPoints,
    beachBall: {
      mesh: ballMesh,
      pos: new THREE.Vector3(0, ballRadius, -4.5),
      vel: new THREE.Vector3(0, 0, 0),
      radius: ballRadius,
    },
    balloons,
    peakStar,
    dispose,
  };
}

