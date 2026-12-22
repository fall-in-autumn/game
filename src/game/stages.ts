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
  slopeX?: number; // height delta from -w/2 to +w/2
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

export interface QuizWaitingPad {
  id: number;
  x: number;
  y: number;
  z: number;
  radius: number;
  occupantId: string | null;
  ringMesh: THREE.Mesh;
  ringMat: THREE.MeshStandardMaterial;
  coreMat: THREE.MeshStandardMaterial;
}

export interface QuizWaypoint {
  x: number;
  y: number;
  z: number;
  jump?: boolean;
}

export interface QuizGateSection {
  index: number; // 0..9
  themeName: string;
  waitCenterX: number;
  waitY: number;
  waitCenterZ: number;
  plazaHalfW: number;
  plazaHalfD: number;
  startLineZ: number;
  startGateZ: number;
  gateCenterX: number;
  gateY: number;
  quizGateZ: number;
  nextWaitCenterX: number;
  nextWaitY: number;
  nextWaitCenterZ: number;
  nextWaitingPads: QuizWaitingPad[];
  waypoints: QuizWaypoint[];
  startBarrierMesh: THREE.Mesh;
  quizBarrierMesh: THREE.Mesh;
}

export interface BreakableDoor {
  id: string;
  row: number;
  x: number;
  y: number; // bottom y
  z: number;
  w: number;
  h: number;
  d: number;
  breakable: boolean;
  broken: boolean;
  breakTimer: number;
  velX: number;
  velY: number;
  velZ: number;
  rotSpeedX: number;
  rotSpeedZ: number;
  mesh: THREE.Group;
}

export interface TipToeTile {
  id: string;
  row: number;
  col: number;
  x: number;
  y: number; // top surface y
  z: number;
  w: number;
  d: number;
  h: number;
  safe: boolean;
  discovered: boolean;
  state: 'solid' | 'shaking' | 'gone';
  timer: number;
  mesh: THREE.Mesh;
  material: THREE.MeshStandardMaterial;
}

export interface RollingHazard {
  id: string;
  x: number;
  y: number;
  z: number;
  radius: number;
  startZ: number;
  endZ: number;
  startY: number;
  endY: number;
  speed: number;
  phase: number;
  impulse: number;
  mesh: THREE.Object3D;
}

export interface SlimeHazard {
  y: number;
  startY: number;
  maxY: number;
  riseSpeed: number;
  mesh: THREE.Mesh;
}

export interface StageBuildOptions {
  quizItemsEnabled?: boolean;
  seed?: number;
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
  doors: BreakableDoor[];
  tipToeTiles: TipToeTile[];
  rollingHazards: RollingHazard[];
  slimeHazard: SlimeHazard | null;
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
  const decorGroup = new THREE.Group();
  decorGroup.userData.isDecor = true;
  group.add(decorGroup);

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
    decorGroup.add(cloud);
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
    decorGroup.add(ring);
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
  maxAnisotropy = 4,
  options?: StageBuildOptions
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
  const doors: BreakableDoor[] = [];
  const tipToeTiles: TipToeTile[] = [];
  const rollingHazards: RollingHazard[] = [];
  let slimeHazard: SlimeHazard | null = null;
  const rings: CollectibleRing[] = [];
  const powerUps: PowerUpItem[] = [];
  const quizGates: QuizGateSection[] = [];
  let crownGoal: CrownGoal | null = null;
  let finishZ: number | null = null;
  const checkpoints: { z: number; x: number; y: number }[] = [];
  const spawnPoints: THREE.Vector3[] = [];

  const createStageRng = (seedInput: number) => {
    let state = (Math.trunc(seedInput) >>> 0) || 133791;
    return () => {
      state = (state + 0x6d2b79f5) | 0;
      let t = Math.imul(state ^ (state >>> 15), 1 | state);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  };
  const stageRng = createStageRng((options?.seed ?? 4219) ^ (stageId.length * 9973));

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
      slopeX?: number;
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
    if (opts.slopeX) {
      // Visual sideways slope tilt around Z axis (+slopeX rises toward +X)
      const slopeAngleX = Math.atan2(opts.slopeX, w);
      container.rotation.z = slopeAngleX;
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
      slopeX: opts.slopeX,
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
  } else if (stageId === 'door_dash') {
    // Season 1: Door Dash — Smash through breakable doors and plunge down the final slide!
    finishZ = -146;
    killY = -14;
    arenaCenter.set(0, 0, -70);
    arenaRadius = 86;
    skyTopHex = 0x38bdf8;
    skyFogHex = 0xe0f2fe;
    introCamStart.set(16, 26, -138);
    introCamEnd.set(0, 13, 18);
    introCamLookAt.set(0, 2, -35);

    addArenaBackdrop(group, -70, 1);

    for (let r = 0; r < 4; r++) {
      for (let c = 0; c < 5; c++) {
        spawnPoints.push(new THREE.Vector3((c - 2) * 2.7, 0.1, 6.5 - r * 2.3));
      }
    }
    checkpoints.push(
      { z: 0, x: 0, y: 0.2 },
      { z: -46, x: 0, y: 0.2 },
      { z: -86, x: 0, y: 0.2 },
      { z: -124, x: 0, y: 0.2 }
    );

    // Wide colorful stadium deck from start through all 6 door rows
    addBoxPlatform('dd_start', 0, 0, 2, 24, 2, 16, 0xf8fafc, { tex: gridTex, repeat: [6, 4], railSides: true });
    const startArch = createArchway(22, 8.8, 0xf43f5e, false, maxAnisotropy);
    startArch.position.set(0, 0, -6);
    group.add(startArch);

    addBoxPlatform('dd_main_1', 0, 0, -34, 24, 2, 56, 0xfef2f2, { tex: gridTex, repeat: [6, 12], railSides: true });
    addBoxPlatform('dd_main_2', 0, 0, -92, 20, 2, 60, 0xf0f9ff, { tex: gridTex, repeat: [5, 13], railSides: true });

    // Continuous tall stadium side barrier walls along the Door Dash track so players cannot step around walls
    const sideWallMat = new THREE.MeshStandardMaterial({
      color: 0x334155,
      roughness: 0.42,
      metalness: 0.25,
    });
    const sideWallTopMat = new THREE.MeshStandardMaterial({
      color: 0xf43f5e,
      roughness: 0.35,
      metalness: 0.15,
    });
    for (const [segZ, segD, halfW] of [
      [-34, 56, 12.15],
      [-92, 60, 10.15],
    ] as const) {
      for (const side of [-1, 1]) {
        const wall = new THREE.Mesh(new THREE.BoxGeometry(0.6, 4.8, segD), sideWallMat);
        wall.position.set(side * halfW, 2.4, segZ);
        wall.receiveShadow = true;
        group.add(wall);
        const cap = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.45, segD), sideWallTopMat);
        cap.position.set(side * halfW, 4.95, segZ);
        group.add(cap);
      }
    }

    // 6 Door Rows: sealed edge-to-edge across the entire track width (zero side bypass gaps!)
    const rowSpecs: { z: number; count: number; deckW: number; trackW: number; realCount: number; color: number }[] = [
      { z: -18, count: 6, deckW: 23.4, trackW: 24.4, realCount: 3, color: 0xf43f5e },
      { z: -38, count: 5, deckW: 22.4, trackW: 24.4, realCount: 2, color: 0xf97316 },
      { z: -58, count: 5, deckW: 22.4, trackW: 24.4, realCount: 2, color: 0xec4899 },
      { z: -78, count: 4, deckW: 19.2, trackW: 20.4, realCount: 2, color: 0x8b5cf6 },
      { z: -98, count: 4, deckW: 19.2, trackW: 20.4, realCount: 2, color: 0x0ea5e9 },
      { z: -116, count: 3, deckW: 17.4, trackW: 20.4, realCount: 1, color: 0x10b981 },
    ];

    const pillarMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.4, metalness: 0.25 });
    const topBeamMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.35, metalness: 0.2 });

    rowSpecs.forEach((row, rowIdx) => {
      const slotW = row.deckW / row.count;
      const doorW = slotW - 0.55;
      const doorH = 4.6;
      const startX = -row.deckW / 2;

      // Pick deterministic breakable indices for this row
      const indices = Array.from({ length: row.count }, (_, i) => i);
      for (let i = indices.length - 1; i > 0; i--) {
        const j = Math.floor(stageRng() * (i + 1));
        [indices[i], indices[j]] = [indices[j], indices[i]];
      }
      const breakableSet = new Set(indices.slice(0, row.realCount));

      // Header lintel spanning the entire track width above the door wall
      const lintel = new THREE.Mesh(new THREE.BoxGeometry(row.trackW + 0.8, 1.1, 1.35), topBeamMat);
      lintel.position.set(0, doorH + 0.55, row.z);
      lintel.castShadow = true;
      group.add(lintel);

      // Solid Wing Walls sealing the left and right edges from the outermost doors to the stadium walls
      const wingW = Math.max(0.6, (row.trackW - row.deckW) * 0.5 + 0.4);
      for (const side of [-1, 1]) {
        const wingX = side * (row.deckW * 0.5 + wingW * 0.5 - 0.15);
        const wing = new THREE.Mesh(new THREE.BoxGeometry(wingW, doorH + 0.8, 1.25), pillarMat);
        wing.position.set(wingX, (doorH + 0.8) / 2, row.z);
        wing.castShadow = true;
        group.add(wing);
      }

      // Dividers between doors
      for (let p = 0; p <= row.count; p++) {
        const px = startX + p * slotW;
        const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.58, doorH + 0.8, 1.2), pillarMat);
        pillar.position.set(px, (doorH + 0.8) / 2, row.z);
        pillar.castShadow = true;
        group.add(pillar);
      }

      // Individual Door Panels
      for (let c = 0; c < row.count; c++) {
        const cx = startX + (c + 0.5) * slotW;
        const isBreakable = breakableSet.has(c);
        const doorGroup = new THREE.Group();
        doorGroup.position.set(cx, doorH / 2, row.z);

        const panelMat = new THREE.MeshStandardMaterial({
          color: row.color,
          roughness: 0.36,
          metalness: 0.08,
        });
        const panel = new THREE.Mesh(new THREE.BoxGeometry(doorW, doorH, 0.72), panelMat);
        panel.castShadow = true;
        panel.receiveShadow = true;
        doorGroup.add(panel);

        // Decorative triangle emblem (subtly slightly lower on breakable doors just like Fall Guys!)
        const emblemY = isBreakable ? -0.18 : 0.14;
        const emblemMat = new THREE.MeshStandardMaterial({
          color: 0xfef08a,
          roughness: 0.3,
          metalness: 0.15,
        });
        const emblem = new THREE.Mesh(new THREE.ConeGeometry(0.68, 1.05, 3), emblemMat);
        emblem.position.set(0, emblemY, 0.42);
        emblem.rotation.x = Math.PI / 2;
        doorGroup.add(emblem);

        const frameBar = new THREE.Mesh(
          new THREE.BoxGeometry(doorW - 0.3, 0.22, 0.82),
          new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.4 })
        );
        frameBar.position.set(0, -doorH / 2 + 0.42, 0);
        doorGroup.add(frameBar);

        group.add(doorGroup);
        doors.push({
          id: `door_${rowIdx}_${c}`,
          row: rowIdx,
          x: cx,
          y: 0,
          z: row.z,
          w: doorW,
          h: doorH,
          d: 0.9,
          breakable: isBreakable,
          broken: false,
          breakTimer: 0,
          velX: 0,
          velY: 0,
          velZ: 0,
          rotSpeedX: 0,
          rotSpeedZ: 0,
          mesh: doorGroup,
        });
      }
    });

    // Final Plunge Slide & Finish Deck
    addBoxPlatform('dd_plunge_ramp', 0, -2.0, -130, 16, 1.8, 16, 0x38bdf8, {
      tex: boostTex,
      repeat: [3, 3],
      conveyorZ: -7.5,
      slopeZ: -4.0,
      railSides: true,
    });
    addBoxPlatform('dd_finish', 0, -4.0, -148, 22, 2, 18, 0xf8fafc, {
      tex: finishTex,
      repeat: [6, 4],
      railSides: true,
    });
    const ddFinishArch = createArchway(20, 9.5, 0xf59e0b, true, maxAnisotropy);
    ddFinishArch.position.set(0, -4.0, -144.5);
    group.add(ddFinishArch);

    addPowerUp('speed', 0, 1.35, -28);
    addPowerUp('shockwave', -5.5, 1.35, -48);
    addPowerUp('shield', 5.5, 1.35, -68);
    addPowerUp('speed', 0, 1.35, -88);
    addPowerUp('star', 0, 1.35, -108);
  } else if (stageId === 'tip_toe') {
    // Season 1 & S3: Tip Toe — Reveal the hidden golden path across suspended puzzle tiles!
    finishZ = -104;
    killY = -12;
    arenaCenter.set(0, 0, -50);
    arenaRadius = 68;
    skyTopHex = 0xfb923c;
    skyFogHex = 0xfef3c7;
    introCamStart.set(20, 26, -102);
    introCamEnd.set(0, 14, 18);
    introCamLookAt.set(0, 1, -46);

    addArenaBackdrop(group, -50, 1);

    for (let r = 0; r < 4; r++) {
      for (let c = 0; c < 5; c++) {
        spawnPoints.push(new THREE.Vector3((c - 2) * 2.8, 0.1, 6.5 - r * 2.2));
      }
    }
    checkpoints.push(
      { z: 0, x: 0, y: 0.2 },
      { z: -48, x: 0, y: 0.2 }
    );

    // Starting terrace
    addBoxPlatform('tt_start', 0, 0, 2, 24, 2, 16, 0xf8fafc, {
      tex: gridTex,
      repeat: [6, 4],
      railSides: true,
    });
    const ttStartArch = createArchway(22, 8.8, 0xeab308, false, maxAnisotropy);
    ttStartArch.position.set(0, 0, -5.5);
    group.add(ttStartArch);

    // Generate deterministic connected safe path across 7 cols x 11 rows
    const COLS = 7;
    const ROWS = 11;
    const TILE_W = 3.2;
    const TILE_D = 6.2;
    const GAP_X = 0.28;
    const GAP_Z = 0.28;
    const STEP_X = TILE_W + GAP_X;
    const STEP_Z = TILE_D + GAP_Z;
    const gridStartZ = -10.5;

    const safeMap: boolean[][] = Array.from({ length: ROWS }, () =>
      Array.from({ length: COLS }, () => false)
    );

    let curCol = 1 + Math.floor(stageRng() * (COLS - 2));
    safeMap[0][curCol] = true;
    // Also mark adjacent neighbor on row 0 safe so opening traffic fans out cleanly
    const openAdj = curCol + (stageRng() < 0.5 ? -1 : 1);
    if (openAdj >= 0 && openAdj < COLS) safeMap[0][openAdj] = true;

    for (let r = 1; r < ROWS; r++) {
      safeMap[r][curCol] = true;
      // Optionally meander 1-2 columns horizontally while staying connected
      const meanderRoll = stageRng();
      if (meanderRoll < 0.72) {
        const dir =
          curCol <= 1 ? 1 : curCol >= COLS - 2 ? -1 : stageRng() < 0.5 ? -1 : 1;
        const steps = stageRng() < 0.42 ? 2 : 1;
        for (let s = 0; s < steps; s++) {
          const nextCol = Math.max(0, Math.min(COLS - 1, curCol + dir));
          curCol = nextCol;
          safeMap[r][curCol] = true;
        }
      }
    }

    // Build all 77 puzzle tiles
    const tileGeo = new THREE.BoxGeometry(TILE_W, 0.85, TILE_D);
    for (let r = 0; r < ROWS; r++) {
      const tz = gridStartZ - r * STEP_Z;
      for (let c = 0; c < COLS; c++) {
        const tx = (c - (COLS - 1) / 2) * STEP_X;
        const isSafe = safeMap[r][c];
        const baseColor = (r + c) % 2 === 0 ? 0xfbbf24 : 0xf59e0b;
        const tileMat = new THREE.MeshStandardMaterial({
          color: baseColor,
          emissive: 0x000000,
          emissiveIntensity: 0,
          roughness: 0.35,
          metalness: 0.1,
        });
        const tileMesh = new THREE.Mesh(tileGeo, tileMat);
        tileMesh.position.set(tx, -0.425, tz);
        tileMesh.castShadow = true;
        tileMesh.receiveShadow = true;
        group.add(tileMesh);

        tipToeTiles.push({
          id: `tt_${r}_${c}`,
          row: r,
          col: c,
          x: tx,
          y: 0,
          z: tz,
          w: TILE_W,
          d: TILE_D,
          h: 0.85,
          safe: isSafe,
          discovered: false,
          state: 'solid',
          timer: 0,
          mesh: tileMesh,
          material: tileMat,
        });
      }
    }

    // Mid-side glowing guide lanterns (decor)
    const gridEndZ = gridStartZ - (ROWS - 1) * STEP_Z - TILE_D / 2; // approx -78.4
    // Final dramatic leap deck + finish plaza
    addBoxPlatform('tt_leap_pad', 0, 0, gridEndZ - 5.2, 16, 1.5, 6.2, 0x10b981, {
      bouncy: true,
      bounceVelocity: 15.5,
    });
    addBoxPlatform('tt_finish', 0, 0.6, gridEndZ - 24, 24, 2, 18, 0xf8fafc, {
      tex: finishTex,
      repeat: [6, 4],
      railSides: true,
    });
    finishZ = gridEndZ - 21;
    const ttFinishArch = createArchway(22, 9.5, 0xf59e0b, true, maxAnisotropy);
    ttFinishArch.position.set(0, 0.6, finishZ);
    group.add(ttFinishArch);
    checkpoints[1] = { z: gridEndZ - 5.2, x: 0, y: 0.4 };

    addPowerUp('shield', -4.5, 1.4, -3.5);
    addPowerUp('jump', 4.5, 1.4, -3.5);
  } else if (stageId === 'slime_climb') {
    // Season 1 & 4: Slime Climb — Outclimb the rising neon pink slime up a 3-tier obstacle mountain!
    finishZ = -146;
    killY = -12;
    arenaCenter.set(0, 7, -70);
    arenaRadius = 86;
    skyTopHex = 0xa855f7;
    skyFogHex = 0xfbcfe8;
    introCamStart.set(18, 30, -142);
    introCamEnd.set(0, 12, 18);
    introCamLookAt.set(0, 6, -45);

    addArenaBackdrop(group, -70, 1.05);

    for (let r = 0; r < 4; r++) {
      for (let c = 0; c < 5; c++) {
        spawnPoints.push(new THREE.Vector3((c - 2) * 2.5, 0.1, 6.0 - r * 2.2));
      }
    }
    checkpoints.push(
      { z: 0, x: 0, y: 0.2 },
      { z: -42, x: 0, y: 4.3 },
      { z: -88, x: 0, y: 8.8 },
      { z: -124, x: 0, y: 12.8 }
    );

    // Tier 1: Start + Bumper Climb Ramp (Y=0 -> Y=4)
    addBoxPlatform('sc_start', 0, 0, 1, 20, 2, 16, 0xf8fafc, {
      tex: gridTex,
      repeat: [5, 4],
      railSides: true,
    });
    const scStartArch = createArchway(18, 8.5, 0xec4899, false, maxAnisotropy);
    scStartArch.position.set(0, 0, -6.5);
    group.add(scStartArch);

    addBoxPlatform('sc_ramp1', 0, 2.0, -22, 16, 1.8, 30, 0xfbbf24, {
      tex: boostTex,
      repeat: [3, 6],
      slopeZ: 4.0,
      conveyorZ: -3.2,
      railSides: true,
    });
    const scBumpers1: [number, number, number, number][] = [
      [-4.2, 1.2, -14, 0xf43f5e],
      [4.2, 1.6, -18, 0x38bdf8],
      [0, 2.2, -23, 0x10b981],
      [-3.8, 2.9, -29, 0x8b5cf6],
      [3.8, 3.2, -32, 0xf97316],
    ];
    for (const [bx, by, bz, col] of scBumpers1) {
      const bm = createBumperMesh(1.3, 2.2, col);
      bm.position.set(bx, by, bz);
      group.add(bm);
      bumpers.push({ x: bx, y: by, z: bz, radius: 1.35, height: 2.2, impulse: 13.5, pulseTimer: 0, mesh: bm });
    }

    // Tier 1 Terrace (Y=4, Z=-42)
    addBoxPlatform('sc_terrace1', 0, 4.0, -43, 20, 2, 14, 0xf8fafc, {
      tex: gridTex,
      repeat: [5, 3],
      railSides: true,
    });

    // Tier 2: Shifting Pusher Bridges + Climbing Ramp (Y=4 -> Y=8.5)
    addBoxPlatform('sc_shift1', -3, 4.5, -55, 8.8, 1.5, 8.5, 0x38bdf8, {
      movingX: { amp: 4.6, speed: 1.65, phase: 0 },
    });
    addBoxPlatform('sc_shift2', 3, 5.2, -65, 8.8, 1.5, 8.5, 0xf43f5e, {
      movingX: { amp: 4.6, speed: 1.85, phase: Math.PI },
    });
    addBoxPlatform('sc_ramp2', 0, 6.85, -77, 15, 1.8, 15, 0xfef08a, {
      slopeZ: 3.3,
      railSides: true,
    });

    // Tier 2 Terrace + Dual Spinners (Y=8.5, Z=-92)
    addBoxPlatform('sc_terrace2', 0, 8.5, -93, 20, 2, 18, 0xf1f5f9, {
      tex: gridTex,
      repeat: [5, 4],
      railSides: true,
    });
    const scSpinners: [number, number, number][] = [
      [-4.6, -89, 2.15],
      [4.6, -97, -2.25],
    ];
    for (const [sx, sz, omega] of scSpinners) {
      const sm = createSweeperMesh(5.2, true, 0.4, 0xec4899);
      sm.position.set(sx, 9.28, sz);
      group.add(sm);
      sweepers.push({
        x: sx,
        y: 9.28,
        z: sz,
        length: 5.2,
        doubleSided: true,
        beamRadius: 0.42,
        angle: sx * 0.3,
        omega,
        accel: 0,
        maxOmega: Math.abs(omega),
        knockback: 13.5,
        mesh: sm,
      });
    }

    // Tier 3: Twin Yellow Balance Beams & Pendulum Gauntlet climbing to Summit (Y=8.5 -> Y=12.5)
    addBoxPlatform('sc_beam_l', -4.4, 10.5, -112, 3.8, 1.5, 20, 0xfbbf24, { slopeZ: 4.0 });
    addBoxPlatform('sc_beam_r', 4.4, 10.5, -112, 3.8, 1.5, 20, 0xfbbf24, { slopeZ: 4.0 });

    // Pendulum over the twin beams
    const scPendZ = [-108, -116];
    scPendZ.forEach((pz, i) => {
      const py = 10.0 + i * 1.4;
      const gantry = createArchway(15.5, 9.8, 0x64748b, false, maxAnisotropy);
      gantry.position.set(0, py, pz);
      group.add(gantry);

      const pivotGroup = new THREE.Group();
      pivotGroup.position.set(0, py + 9.8, pz);
      const rope = new THREE.Mesh(
        new THREE.CylinderGeometry(0.14, 0.14, 7.6, 8),
        new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.6, roughness: 0.35 })
      );
      rope.position.y = -3.8;
      const ball = new THREE.Mesh(
        new THREE.SphereGeometry(1.65, 16, 12),
        new THREE.MeshStandardMaterial({ color: i === 0 ? 0xf43f5e : 0x38bdf8, roughness: 0.28 })
      );
      ball.position.y = -7.6;
      ball.castShadow = true;
      pivotGroup.add(rope, ball);
      group.add(pivotGroup);

      pendulums.push({
        pivotX: 0,
        pivotY: py + 9.8,
        pivotZ: pz,
        ropeLen: 7.6,
        ballRadius: 1.7,
        maxAngle: 0.72,
        speed: 1.9 + i * 0.25,
        phase: i * Math.PI,
        curX: 0,
        curY: py + 2.2,
        curZ: pz,
        pivotGroup,
      });
    });

    // Summit Checkpoint + Final Sprint + Crowned Finish Deck (Y=12.5)
    addBoxPlatform('sc_summit_run', 0, 12.5, -130, 16, 2, 16, 0x0284c7, {
      tex: boostTex,
      repeat: [3, 3],
      conveyorZ: -6.5,
      railSides: true,
    });
    addBoxPlatform('sc_finish', 0, 12.5, -148, 22, 2, 18, 0xf8fafc, {
      tex: finishTex,
      repeat: [6, 4],
      railSides: true,
    });
    const scFinishArch = createArchway(20, 9.5, 0xf59e0b, true, maxAnisotropy);
    scFinishArch.position.set(0, 12.5, -145);
    group.add(scFinishArch);

    // Rising Neon Pink Slime Sea underneath the entire mountain!
    const slimeMat = new THREE.MeshStandardMaterial({
      color: 0xf472b6,
      emissive: 0xdb2777,
      emissiveIntensity: 0.45,
      transparent: true,
      opacity: 0.82,
      roughness: 0.22,
      metalness: 0.08,
    });
    const slimeMesh = new THREE.Mesh(new THREE.BoxGeometry(110, 1.4, 210), slimeMat);
    slimeMesh.position.set(0, -5.5, -70);
    group.add(slimeMesh);
    slimeHazard = {
      y: -5.5,
      startY: -5.5,
      maxY: 11.4,
      riseSpeed: 0.28,
      mesh: slimeMesh,
    };

    addPowerUp('speed', 0, 5.4, -43);
    addPowerUp('jump', 0, 9.85, -93);
    addPowerUp('shield', -4.4, 11.8, -112);
    addPowerUp('star', 4.4, 11.8, -112);
  } else if (stageId === 'big_fans') {
    // Season 2: Big Fans — Leap across giant rotating sky-fan blades suspended above the clouds!
    finishZ = -148;
    killY = -12;
    arenaCenter.set(0, 4, -72);
    arenaRadius = 86;
    skyTopHex = 0x06b6d4;
    skyFogHex = 0xccfbf1;
    introCamStart.set(-18, 28, -142);
    introCamEnd.set(0, 14, 18);
    introCamLookAt.set(0, 4, -45);

    addArenaBackdrop(group, -72, 1.05);

    for (let r = 0; r < 4; r++) {
      for (let c = 0; c < 5; c++) {
        spawnPoints.push(new THREE.Vector3((c - 2) * 2.5, 0.1, 6.0 - r * 2.2));
      }
    }
    checkpoints.push(
      { z: 0, x: 0, y: 0.2 },
      { z: -50, x: 0, y: 2.8 },
      { z: -98, x: 0, y: 5.6 }
    );

    addBoxPlatform('bf_start', 0, 0, 1, 20, 2, 16, 0xf8fafc, {
      tex: gridTex,
      repeat: [5, 4],
      railSides: true,
    });
    const bfStartArch = createArchway(18, 8.5, 0x14b8a6, false, maxAnisotropy);
    bfStartArch.position.set(0, 0, -6.5);
    group.add(bfStartArch);

    // Helper to build a giant stylized 4-blade sky fan turntable
    const addGiantFan = (
      fx: number,
      fy: number,
      fz: number,
      radius: number,
      omega: number,
      bladeColor: number,
      withOverheadBar = false
    ) => {
      const fanGroup = new THREE.Group();
      fanGroup.position.set(fx, fy - 0.5, fz);

      // Subtle outer safety ring so players can read exact jump perimeter
      const ringMesh = new THREE.Mesh(
        new THREE.TorusGeometry(radius - 0.25, 0.28, 8, 32),
        new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.35 })
      );
      ringMesh.rotation.x = Math.PI / 2;
      ringMesh.position.y = 0.42;
      fanGroup.add(ringMesh);

      // Central industrial fan hub
      const hub = new THREE.Mesh(
        new THREE.CylinderGeometry(2.0, 2.3, 1.45, 18),
        new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.35, metalness: 0.35 })
      );
      hub.castShadow = true;
      hub.receiveShadow = true;
      fanGroup.add(hub);

      const hubCap = new THREE.Mesh(
        new THREE.CylinderGeometry(1.2, 1.4, 0.4, 16),
        new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.3, metalness: 0.25 })
      );
      hubCap.position.y = 0.85;
      fanGroup.add(hubCap);

      // 4 Wide Fan Blades (walkable!)
      const bladeMat = new THREE.MeshStandardMaterial({
        color: bladeColor,
        roughness: 0.4,
        metalness: 0.12,
      });
      const stripeMat = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        roughness: 0.3,
      });
      for (let b = 0; b < 4; b++) {
        const arm = new THREE.Group();
        arm.rotation.y = (b * Math.PI) / 2;
        const blade = new THREE.Mesh(new THREE.BoxGeometry(radius - 0.35, 0.95, 3.6), bladeMat);
        blade.position.set(radius / 2, 0, 0);
        blade.castShadow = true;
        blade.receiveShadow = true;
        arm.add(blade);

        const tip = new THREE.Mesh(new THREE.BoxGeometry(0.65, 1.0, 3.66), stripeMat);
        tip.position.set(radius - 0.55, 0, 0);
        arm.add(tip);
        fanGroup.add(arm);
      }

      // Thin translucent disc base for smooth footing readability
      const baseDisc = new THREE.Mesh(
        new THREE.CylinderGeometry(radius, radius * 0.98, 0.4, 24),
        new THREE.MeshStandardMaterial({
          color: bladeColor,
          transparent: true,
          opacity: 0.35,
          roughness: 0.5,
        })
      );
      baseDisc.position.y = -0.15;
      fanGroup.add(baseDisc);

      group.add(fanGroup);
      turntables.push({
        x: fx,
        y: fy,
        z: fz,
        radius,
        h: 1.0,
        omega,
        angle: 0,
        mesh: fanGroup,
      });

      if (withOverheadBar) {
        const sm = createSweeperMesh(radius - 0.8, true, 0.38, 0xf43f5e);
        sm.position.set(fx, fy + 0.85, fz);
        group.add(sm);
        sweepers.push({
          x: fx,
          y: fy + 0.85,
          z: fz,
          length: radius - 0.8,
          doubleSided: true,
          beamRadius: 0.4,
          angle: 0,
          omega: -omega * 1.45,
          accel: 0,
          maxOmega: Math.abs(omega * 1.45),
          knockback: 13.5,
          mesh: sm,
        });
      }
    };

    // Section 1: 3 Ascending Giant Fans (Z = -18, -32, -42)
    addGiantFan(-4.5, 0.4, -18, 7.2, 0.95, 0x14b8a6);
    addGiantFan(4.8, 1.1, -30, 7.2, -1.05, 0x38bdf8);
    addGiantFan(-3.5, 1.8, -41, 7.0, 1.1, 0x0ea5e9);

    // Mid Checkpoint Bridge 1 (Y = 2.5, Z = -52)
    addBoxPlatform('bf_mid1', 0, 2.5, -52, 20, 2, 10, 0xf8fafc, {
      tex: gridTex,
      repeat: [5, 2],
      railSides: true,
    });

    // Section 2: Twin Parallel Giant Fans + Sweeper Fan (Z = -65, -78, -89)
    addGiantFan(-6.2, 3.2, -65, 6.8, -1.15, 0xf59e0b);
    addGiantFan(6.2, 3.2, -65, 6.8, 1.15, 0xf59e0b);
    addGiantFan(0, 4.1, -78, 7.6, 1.2, 0xec4899, true);
    addGiantFan(-4.5, 4.8, -89, 6.8, -1.15, 0x14b8a6);
    addGiantFan(4.5, 4.8, -89, 6.8, 1.15, 0x14b8a6);

    // Mid Checkpoint Bridge 2 (Y = 5.4, Z = -100)
    addBoxPlatform('bf_mid2', 0, 5.4, -100, 20, 2, 9, 0xf8fafc, {
      tex: gridTex,
      repeat: [5, 2],
      railSides: true,
    });

    // Section 3: Final High-Altitude Fan Ascent (Z = -113, -126, -137)
    addGiantFan(-4.2, 6.1, -113, 7.2, 1.25, 0x8b5cf6);
    addGiantFan(4.2, 6.9, -125, 7.2, -1.3, 0x38bdf8, true);
    addGiantFan(0, 7.6, -136, 7.4, 1.1, 0x10b981);

    // Sky Finish Deck (Y = 8.0, Z = -150)
    addBoxPlatform('bf_finish', 0, 8.0, -150, 24, 2, 16, 0xf8fafc, {
      tex: finishTex,
      repeat: [6, 4],
      railSides: true,
    });
    const bfFinishArch = createArchway(21, 9.5, 0xf59e0b, true, maxAnisotropy);
    bfFinishArch.position.set(0, 8.0, -147);
    group.add(bfFinishArch);

    addPowerUp('jump', 0, 3.9, -52);
    addPowerUp('shield', 0, 5.6, -78);
    addPowerUp('speed', 0, 6.8, -100);
    addPowerUp('star', 0, 9.1, -136);
  } else if (stageId === 'tundra_run') {
    // Season 3: Tundra Run — Frosty jump pads, icy turntables, and tumbling giant snowballs!
    finishZ = -146;
    killY = -12;
    arenaCenter.set(0, 3, -70);
    arenaRadius = 86;
    skyTopHex = 0x60a5fa;
    skyFogHex = 0xeff6ff;
    introCamStart.set(18, 28, -140);
    introCamEnd.set(0, 14, 18);
    introCamLookAt.set(0, 3, -48);

    addArenaBackdrop(group, -70, 1);

    for (let r = 0; r < 4; r++) {
      for (let c = 0; c < 5; c++) {
        spawnPoints.push(new THREE.Vector3((c - 2) * 2.5, 0.1, 6.0 - r * 2.2));
      }
    }
    checkpoints.push(
      { z: 0, x: 0, y: 0.2 },
      { z: -42, x: 0, y: 0.3 },
      { z: -80, x: 0, y: 0.3 }
    );

    const iceTex = createTrackSurfaceTexture('#e0f2fe', '#7dd3fc', 'grid', maxAnisotropy);

    // Start Frost Plaza
    addBoxPlatform('tr_start', 0, 0, 1, 20, 2, 16, 0xe0f2fe, {
      tex: iceTex,
      repeat: [5, 4],
      railSides: true,
    });
    const trStartArch = createArchway(18, 8.5, 0x3b82f6, false, maxAnisotropy);
    trStartArch.position.set(0, 0, -6.5);
    group.add(trStartArch);

    // Section 1: Springy Snow-Flinger Jump Pads & Icy Bumpers (Z = -10 to -40)
    addBoxPlatform('tr_ice1', 0, 0, -24, 20, 2, 28, 0xbae6fd, {
      tex: iceTex,
      repeat: [5, 6],
      railSides: true,
    });
    addBoxPlatform('tr_pad_l', -5.5, 0.35, -16, 5.2, 0.7, 5.2, 0xf43f5e, {
      bouncy: true,
      bounceVelocity: 16.5,
    });
    addBoxPlatform('tr_pad_r', 5.5, 0.35, -16, 5.2, 0.7, 5.2, 0xf43f5e, {
      bouncy: true,
      bounceVelocity: 16.5,
    });
    const trBumpers: [number, number, number][] = [
      [0, -19, 0x38bdf8],
      [-5.2, -28, 0xf59e0b],
      [5.2, -28, 0xf59e0b],
      [0, -34, 0x818cf8],
    ];
    for (const [bx, bz, col] of trBumpers) {
      const bm = createBumperMesh(1.35, 2.3, col);
      bm.position.set(bx, 0, bz);
      group.add(bm);
      bumpers.push({ x: bx, y: 0, z: bz, radius: 1.4, height: 2.3, impulse: 14, pulseTimer: 0, mesh: bm });
    }

    // Checkpoint 1 Deck (Z = -42)
    addBoxPlatform('tr_mid1', 0, 0, -43, 20, 2, 10, 0xf8fafc, {
      tex: iceTex,
      repeat: [5, 2],
      railSides: true,
    });

    // Section 2: Spinning Ice Discs (Z = -55, -67)
    const iceDiscs: [number, number, number, number][] = [
      [-4.6, -55, 7.0, 1.35],
      [4.6, -67, 7.0, -1.45],
    ];
    iceDiscs.forEach(([tx, tz, rad, omega]) => {
      const discGroup = new THREE.Group();
      discGroup.position.set(tx, -0.5, tz);
      const cyl = new THREE.Mesh(
        new THREE.CylinderGeometry(rad, rad * 1.03, 1.0, 26),
        new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.2, metalness: 0.12 })
      );
      cyl.receiveShadow = true;
      cyl.castShadow = true;
      discGroup.add(cyl);
      const snowMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.45 });
      for (let s = 0; s < 3; s++) {
        const spoke = new THREE.Mesh(new THREE.BoxGeometry(rad * 1.85, 0.1, 0.75), snowMat);
        spoke.position.y = 0.52;
        spoke.rotation.y = (s * Math.PI) / 3;
        discGroup.add(spoke);
      }
      group.add(discGroup);
      turntables.push({ x: tx, y: 0, z: tz, radius: rad, h: 1.0, omega, angle: 0, mesh: discGroup });
    });

    // Checkpoint 2 Deck (Z = -80)
    addBoxPlatform('tr_mid2', 0, 0, -80, 20, 2, 10, 0xf8fafc, {
      tex: iceTex,
      repeat: [5, 2],
      railSides: true,
    });

    // Section 3: Giant Rolling Snowball Mountain Slope (Z = -85 to -138, Y = 0 -> Y = 7.2)
    addBoxPlatform('tr_snow_slope', 0, 3.6, -112, 20, 2, 54, 0xe0f2fe, {
      tex: iceTex,
      repeat: [5, 12],
      slopeZ: 7.2,
      railSides: true,
    });

    // 5 Giant Rolling Snowballs cascading down the icy slope!
    const snowballGeo = new THREE.IcosahedronGeometry(2.1, 1);
    const snowballMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.55,
      metalness: 0.04,
    });
    const snowballLanes: { x: number; speed: number; phase: number }[] = [
      { x: -6.8, speed: 15.5, phase: 0.0 },
      { x: -3.2, speed: 17.5, phase: 0.35 },
      { x: 0.4, speed: 16.0, phase: 0.7 },
      { x: 4.0, speed: 18.0, phase: 0.18 },
      { x: 7.0, speed: 15.0, phase: 0.55 },
    ];
    snowballLanes.forEach((lane, idx) => {
      const sb = new THREE.Group();
      const sphere = new THREE.Mesh(snowballGeo, snowballMat);
      sphere.castShadow = true;
      sb.add(sphere);
      const band = new THREE.Mesh(
        new THREE.TorusGeometry(2.08, 0.14, 6, 16),
        new THREE.MeshStandardMaterial({ color: 0x93c5fd, roughness: 0.3 })
      );
      sb.add(band);
      sb.position.set(lane.x, 8.8, -137);
      group.add(sb);

      rollingHazards.push({
        id: `snowball_${idx}`,
        x: lane.x,
        y: 8.8,
        z: -137,
        radius: 2.15,
        startZ: -137,
        endZ: -86,
        startY: 7.2,
        endY: 0.0,
        speed: lane.speed,
        phase: lane.phase,
        impulse: 15.5,
        mesh: sb,
      });
    });

    // Summit Finish Ice Deck (Y = 7.2, Z = -148)
    addBoxPlatform('tr_finish', 0, 7.2, -148, 24, 2, 18, 0xf8fafc, {
      tex: finishTex,
      repeat: [6, 4],
      railSides: true,
    });
    const trFinishArch = createArchway(21, 9.5, 0x3b82f6, true, maxAnisotropy);
    trFinishArch.position.set(0, 7.2, -144.5);
    group.add(trFinishArch);

    addPowerUp('speed', 0, 1.35, -43);
    addPowerUp('shield', 0, 1.35, -80);
    addPowerUp('jump', -6.0, 4.9, -110);
    addPowerUp('star', 6.0, 5.2, -116);
  } else if (stageId === 'lily_leapers') {
    // Season 5: Lily Leapers — Chain bouncy giant lily-pad drums up a tropical jungle temple!
    finishZ = -146;
    killY = -12;
    arenaCenter.set(0, 5, -70);
    arenaRadius = 86;
    skyTopHex = 0x34d399;
    skyFogHex = 0xd1fae5;
    introCamStart.set(-18, 28, -140);
    introCamEnd.set(0, 14, 18);
    introCamLookAt.set(0, 5, -45);

    addArenaBackdrop(group, -70, 1);

    for (let r = 0; r < 4; r++) {
      for (let c = 0; c < 5; c++) {
        spawnPoints.push(new THREE.Vector3((c - 2) * 2.5, 0.1, 6.0 - r * 2.2));
      }
    }
    checkpoints.push(
      { z: 0, x: 0, y: 0.2 },
      { z: -50, x: 0, y: 3.3 },
      { z: -98, x: 0, y: 6.8 }
    );

    // Helper to build a giant stylized bouncy lily-pad drum platform
    const addLilyDrum = (
      id: string,
      lx: number,
      lyTop: number,
      lz: number,
      size: number,
      bounceVel = 17.5,
      colorHex = 0x22c55e
    ) => {
      const container = new THREE.Group();
      container.position.set(lx, lyTop - 0.65, lz);

      const pad = new THREE.Mesh(
        new THREE.CylinderGeometry(size * 0.52, size * 0.48, 1.3, 20),
        new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.35, metalness: 0.06 })
      );
      pad.castShadow = true;
      pad.receiveShadow = true;
      container.add(pad);

      // Vibrant pink bouncy drum center cushion
      const drum = new THREE.Mesh(
        new THREE.CylinderGeometry(size * 0.34, size * 0.36, 0.3, 18),
        new THREE.MeshStandardMaterial({
          color: 0xf472b6,
          emissive: 0xdb2777,
          emissiveIntensity: 0.22,
          roughness: 0.28,
        })
      );
      drum.position.y = 0.62;
      container.add(drum);

      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(size * 0.36, 0.14, 8, 22),
        new THREE.MeshStandardMaterial({ color: 0xfef08a, roughness: 0.3 })
      );
      ring.rotation.x = Math.PI / 2;
      ring.position.y = 0.72;
      container.add(ring);

      group.add(container);
      platforms.push({
        id,
        x: lx,
        y: lyTop - 0.65,
        z: lz,
        w: size,
        h: 1.3,
        d: size,
        baseX: lx,
        baseY: lyTop - 0.65,
        baseZ: lz,
        bouncy: true,
        bounceVelocity: bounceVel,
        mesh: container,
      });
    };

    // Jungle Start Deck
    addBoxPlatform('ll_start', 0, 0, 1, 20, 2, 16, 0xfef3c7, {
      tex: gridTex,
      repeat: [5, 4],
      railSides: true,
    });
    const llStartArch = createArchway(18, 8.5, 0x22c55e, false, maxAnisotropy);
    llStartArch.position.set(0, 0, -6.5);
    group.add(llStartArch);

    // Section 1: Wide Triple-Lane Lily Pad Bounce Meadow (Z = -14 to -44)
    addLilyDrum('ll_1a', -6.2, 0.2, -15, 6.2, 17.5);
    addLilyDrum('ll_1b', 0, 0.2, -15, 6.2, 17.5, 0x10b981);
    addLilyDrum('ll_1c', 6.2, 0.2, -15, 6.2, 17.5);

    addLilyDrum('ll_2a', -4.2, 1.2, -26, 6.4, 18.0, 0x16a34a);
    addLilyDrum('ll_2b', 4.2, 1.2, -26, 6.4, 18.0, 0x16a34a);

    addLilyDrum('ll_3a', -6.5, 2.2, -37, 6.2, 18.2);
    addLilyDrum('ll_3b', 0, 2.2, -37, 6.5, 18.5, 0x10b981);
    addLilyDrum('ll_3c', 6.5, 2.2, -37, 6.2, 18.2);

    // Mid Checkpoint Temple 1 (Y = 3.0, Z = -50)
    addBoxPlatform('ll_mid1', 0, 3.0, -50, 20, 2, 11, 0xfef3c7, {
      tex: gridTex,
      repeat: [5, 3],
      railSides: true,
    });

    // Section 2: Twin Bouncing Lily Archways + Jungle Pendulum (Z = -61 to -91)
    addLilyDrum('ll_4a', -5.6, 3.4, -62, 6.4, 18.5);
    addLilyDrum('ll_4b', 5.6, 3.4, -62, 6.4, 18.5);
    addLilyDrum('ll_5a', 0, 4.4, -74, 7.2, 19.0, 0x10b981);
    addLilyDrum('ll_6a', -5.4, 5.4, -85, 6.5, 18.8);
    addLilyDrum('ll_6b', 5.4, 5.4, -85, 6.5, 18.8);

    // Jungle Totem Pendulum above Z = -74
    const llGantry = createArchway(17.5, 11.5, 0x92400e, false, maxAnisotropy);
    llGantry.position.set(0, 4.4, -74);
    group.add(llGantry);
    const llPivot = new THREE.Group();
    llPivot.position.set(0, 15.8, -74);
    const llRope = new THREE.Mesh(
      new THREE.CylinderGeometry(0.15, 0.15, 8.6, 8),
      new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.7 })
    );
    llRope.position.y = -4.3;
    const llBall = new THREE.Mesh(
      new THREE.SphereGeometry(1.7, 16, 12),
      new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.35 })
    );
    llBall.position.y = -8.6;
    llBall.castShadow = true;
    llPivot.add(llRope, llBall);
    group.add(llPivot);
    pendulums.push({
      pivotX: 0,
      pivotY: 15.8,
      pivotZ: -74,
      ropeLen: 8.6,
      ballRadius: 1.75,
      maxAngle: 0.72,
      speed: 1.85,
      phase: 0,
      curX: 0,
      curY: 7.2,
      curZ: -74,
      pivotGroup: llPivot,
    });

    // Mid Checkpoint Temple 2 (Y = 6.5, Z = -98)
    addBoxPlatform('ll_mid2', 0, 6.5, -98, 20, 2, 10, 0xfef3c7, {
      tex: gridTex,
      repeat: [5, 2],
      railSides: true,
    });

    // Section 3: 3-Step Golden Waterfall Lily Ascent (Z = -110, -122, -133)
    addLilyDrum('ll_7a', -5.2, 7.2, -110, 6.5, 19.2);
    addLilyDrum('ll_7b', 5.2, 7.2, -110, 6.5, 19.2);
    addLilyDrum('ll_8a', 0, 8.6, -122, 7.0, 19.6, 0x10b981);
    addLilyDrum('ll_9a', -4.2, 9.8, -133, 6.4, 19.0);
    addLilyDrum('ll_9b', 4.2, 9.8, -133, 6.4, 19.0);

    // Golden Temple Summit Finish (Y = 10.6, Z = -148)
    addBoxPlatform('ll_finish', 0, 10.6, -148, 24, 2, 18, 0xf8fafc, {
      tex: finishTex,
      repeat: [6, 4],
      railSides: true,
    });
    const llFinishArch = createArchway(21, 9.5, 0xf59e0b, true, maxAnisotropy);
    llFinishArch.position.set(0, 10.6, -144.5);
    group.add(llFinishArch);

    addPowerUp('speed', 0, 4.4, -50);
    addPowerUp('shield', 0, 7.9, -98);
    addPowerUp('star', 0, 11.2, -122);
  } else if (stageId === 'starchart_highway') {
    // Season S2: Space Highway — Neon turbo lanes, gliding hover-shuttles, and cosmic laser sweepers!
    finishZ = -152;
    killY = -12;
    arenaCenter.set(0, 2, -74);
    arenaRadius = 90;
    skyTopHex = 0x312e81;
    skyFogHex = 0x4338ca;
    introCamStart.set(18, 28, -146);
    introCamEnd.set(0, 14, 18);
    introCamLookAt.set(0, 2, -52);

    addArenaBackdrop(group, -74, 1.05);

    for (let r = 0; r < 4; r++) {
      for (let c = 0; c < 5; c++) {
        spawnPoints.push(new THREE.Vector3((c - 2) * 2.5, 0.1, 6.0 - r * 2.2));
      }
    }
    checkpoints.push(
      { z: 0, x: 0, y: 0.2 },
      { z: -48, x: 0, y: 0.3 },
      { z: -98, x: 0, y: 2.3 }
    );

    const spaceTex = createTrackSurfaceTexture('#1e1b4b', '#818cf8', 'grid', maxAnisotropy);
    const neonBoostTex = createTrackSurfaceTexture('#06b6d4', '#cffafe', 'chevron', maxAnisotropy);

    // Spaceport Start Pad
    addBoxPlatform('sh_start', 0, 0, 1, 20, 2, 16, 0x1e1b4b, {
      tex: spaceTex,
      repeat: [5, 4],
      railSides: true,
    });
    const shStartArch = createArchway(18, 8.5, 0x22d3ee, false, maxAnisotropy);
    shStartArch.position.set(0, 0, -6.5);
    group.add(shStartArch);

    // Section 1: Twin Hyperspace Turbo Boost Lanes with Neon Bumpers (Z = -10 to -42)
    addBoxPlatform('sh_turbo_l', -5.6, 0, -26, 6.8, 1.8, 32, 0x06b6d4, {
      tex: neonBoostTex,
      repeat: [1, 6],
      conveyorZ: -9.0,
    });
    addBoxPlatform('sh_turbo_r', 5.6, 0, -26, 6.8, 1.8, 32, 0x06b6d4, {
      tex: neonBoostTex,
      repeat: [1, 6],
      conveyorZ: -9.0,
    });
    const shBumpers: [number, number, number][] = [
      [-5.6, -18, 0xf472b6],
      [5.6, -24, 0xf472b6],
      [-5.6, -32, 0xfbbf24],
      [5.6, -36, 0xfbbf24],
    ];
    for (const [bx, bz, col] of shBumpers) {
      const bm = createBumperMesh(1.3, 2.2, col);
      bm.position.set(bx, 0, bz);
      group.add(bm);
      bumpers.push({ x: bx, y: 0, z: bz, radius: 1.35, height: 2.2, impulse: 14, pulseTimer: 0, mesh: bm });
    }

    // Mid Station 1 (Z = -48)
    addBoxPlatform('sh_mid1', 0, 0, -49, 20, 2, 11, 0x1e1b4b, {
      tex: spaceTex,
      repeat: [5, 3],
      railSides: true,
    });

    // Section 2: Gliding Hover-Shuttles across Cosmic Void (Z = -60 to -90)
    addBoxPlatform('sh_hover1', 0, 0.4, -61, 10.5, 1.4, 9, 0x818cf8, {
      movingX: { amp: 5.5, speed: 1.55, phase: 0 },
    });
    addBoxPlatform('sh_hover2', 0, 1.0, -73, 10.5, 1.4, 9, 0xec4899, {
      movingX: { amp: 5.5, speed: 1.75, phase: Math.PI },
    });
    addBoxPlatform('sh_hover3', 0, 1.6, -85, 10.5, 1.4, 9, 0x22d3ee, {
      movingX: { amp: 5.2, speed: 1.65, phase: Math.PI * 0.5 },
    });

    // Mid Station 2 + Jump Launchers (Y = 2.0, Z = -98)
    addBoxPlatform('sh_mid2', 0, 2.0, -98, 20, 2, 10, 0x1e1b4b, {
      tex: spaceTex,
      repeat: [5, 2],
      railSides: true,
    });

    // Section 3: Twin Cosmic Laser Sweeper Deck + Turbo Final Sprint (Z = -105 to -146)
    addBoxPlatform('sh_laser_deck', 0, 2.0, -124, 20, 2, 38, 0x312e81, {
      tex: spaceTex,
      repeat: [5, 8],
      railSides: true,
    });
    const shLasers: [number, number, number][] = [
      [-4.6, -112, 2.2],
      [4.6, -122, -2.35],
      [0, -133, 2.45],
    ];
    for (const [sx, sz, omega] of shLasers) {
      const sm = createSweeperMesh(5.8, true, 0.36, 0x22d3ee);
      sm.position.set(sx, 2.78, sz);
      group.add(sm);
      sweepers.push({
        x: sx,
        y: 2.78,
        z: sz,
        length: 5.8,
        doubleSided: true,
        beamRadius: 0.4,
        angle: sx * 0.5,
        omega,
        accel: 0,
        maxOmega: Math.abs(omega),
        knockback: 14.5,
        mesh: sm,
      });
    }

    // Cosmic Starlight Finish Deck (Y = 2.0, Z = -154)
    addBoxPlatform('sh_finish', 0, 2.0, -154, 24, 2, 18, 0xf8fafc, {
      tex: finishTex,
      repeat: [6, 4],
      railSides: true,
    });
    const shFinishArch = createArchway(21, 9.5, 0x22d3ee, true, maxAnisotropy);
    shFinishArch.position.set(0, 2.0, -150.5);
    group.add(shFinishArch);

    addPowerUp('speed', 0, 1.35, -49);
    addPowerUp('jump', 0, 3.35, -98);
    addPowerUp('shield', 0, 3.35, -117);
    addPowerUp('star', 0, 3.35, -138);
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
    // In Solo / Finals modes: grabbing it wins the round immediately!
    // In Team mode: acts as a massive +50 pt respawning Mega Crown Ring!
    if (mode !== 'team_cumulative' && mode !== 'solo_cumulative') {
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
    // Fall Guys-Inspired 10-Stage Sideways & Vertical Jump-Climb Quiz Relay Sky Course
    // Features huge 36x22 waiting plazas with 20 individual glowing waiting pads per post-gate plaza!
    const SECTION_COUNT = 10;
    const SECTION_LEN = 54;
    const PLAZA_W = 36;
    const PLAZA_D = 22;
    const PLAZA_HALF_W = PLAZA_W / 2;
    const PLAZA_HALF_D = PLAZA_D / 2;

    const quizItemsEnabled = options?.quizItemsEnabled !== false;
    const addQuizItem = (type: PowerUpType, x: number, y: number, z: number) => {
      if (!quizItemsEnabled) return;
      addPowerUp(type, x, y, z);
    };

    // Crisp orthogonal 90°-corner & staircase plaza coordinates (safely within [-600, 600])
    const plazaNodes: { x: number; y: number }[] = [
      { x: 0, y: 0 },      // Stage 1 Start
      { x: 24, y: 3.0 },   // Stage 2 Wait (+24X right corner, +3.0Y stairs)
      { x: -6, y: 5.5 },   // Stage 3 Wait (-30X left corner, +2.5Y switchback stairs)
      { x: 22, y: 8.5 },   // Stage 4 Wait (+28X right corner, +3.0Y stair tower)
      { x: -12, y: 6.5 },  // Stage 5 Wait (-34X left corner, -2.0Y turntable corner)
      { x: 18, y: 9.0 },   // Stage 6 Wait (+30X right corner, +2.5Y seesaw & stair canyon)
      { x: -12, y: 7.5 },  // Stage 7 Wait (-30X left corner, -1.5Y pendulum fortress)
      { x: 20, y: 10.5 },  // Stage 8 Wait (+32X right corner, +3.0Y bounce & stair fork)
      { x: -10, y: 9.0 },  // Stage 9 Wait (-30X left corner, -1.5Y neon turbo corner)
      { x: 16, y: 12.0 },  // Stage 10 Wait (+26X Z-corner 2-tier stair fortress, +3.0Y)
      { x: 0, y: 16.0 },   // Grand Golden Finish Plaza (-16X left corner + 8-step +4.0Y staircase)
    ];

    const themeNames = [
      '직각 계단 스카이라인',
      '스위치백 코너 회랑',
      '꺾임 계단 타워',
      '회전 원반 코너 브리지',
      '시소 & 계단 캐니언',
      '스윙 펜듈럼 직각 회랑',
      '정글 바운스 & 계단 분기',
      '우주 터보 직각 스카이웨이',
      'Z-코너 2층 계단 요새',
      '그랜드 마운틴 계단 파이널',
    ];

    const finalNode = plazaNodes[SECTION_COUNT];
    finishZ = -SECTION_COUNT * SECTION_LEN + 2.5;
    killY = -12;
    arenaCenter.set(4, 6, -270);
    arenaRadius = 300;
    skyTopHex = 0x38bdf8;
    skyFogHex = 0xe0f2fe;
    introCamStart.set(34, 30, -56);
    introCamEnd.set(0, 12, 18);
    introCamLookAt.set(12, 3, -30);

    addArenaBackdrop(group, -80, 1.15);
    addArenaBackdrop(group, -260, 1.2);
    addArenaBackdrop(group, -440, 1.2);

    // 20 wide side-by-side starting line spawn positions on Plaza 0 (36 x 22)
    for (let i = 0; i < 20; i++) {
      const col = i % 10;
      const row = Math.floor(i / 10);
      spawnPoints.push(
        new THREE.Vector3(
          plazaNodes[0].x + (col - 4.5) * 3.0,
          plazaNodes[0].y + 0.15,
          -5.2 + row * 2.2
        )
      );
    }

    const sectionAccentHexes = [
      0xec4899, 0x10b981, 0xf59e0b, 0x8b5cf6, 0x0ea5e9,
      0xf43f5e, 0x06b6d4, 0x22c55e, 0xa855f7, 0xeab308,
    ];
    const sectionBannerColors = [
      '#be185d', '#047857', '#b45309', '#6d28d9', '#0369a1',
      '#be123c', '#0e7490', '#15803d', '#7e22ce', '#a16207',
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
      emissiveIntensity: 0.22,
      roughness: 0.35,
      metalness: 0.25,
    });

    // Helper: 3D glowing directional arrow guiding sideways turns & upward climbs
    const addDirectionArrow = (
      ax: number,
      ay: number,
      az: number,
      yawRad: number,
      colorHex: number
    ) => {
      const arrowGroup = new THREE.Group();
      arrowGroup.position.set(ax, ay + 1.9, az);
      arrowGroup.rotation.y = yawRad;

      const mat = new THREE.MeshStandardMaterial({
        color: colorHex,
        emissive: colorHex,
        emissiveIntensity: 0.45,
        roughness: 0.2,
      });
      const shaft = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.32, 1.5), mat);
      shaft.position.z = 0.55;
      const head = new THREE.Mesh(new THREE.ConeGeometry(0.68, 1.15, 4), mat);
      head.rotation.x = -Math.PI / 2;
      head.position.z = -0.6;
      arrowGroup.add(shaft, head);
      group.add(arrowGroup);
    };

    // Helper: decorative sky ring arch
    const addSkyRingDecor = (rx: number, ry: number, rz: number, colorHex: number, radius = 10.5) => {
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(radius, 0.44, 10, 28, Math.PI),
        new THREE.MeshStandardMaterial({
          color: colorHex,
          emissive: colorHex,
          emissiveIntensity: 0.18,
          roughness: 0.3,
          metalness: 0.15,
        })
      );
      ring.position.set(rx, ry, rz);
      ring.userData.isDecor = true;
      group.add(ring);
    };

    // Helper: crisp walkable 3D staircase (step rise <= 0.56m smoothly climbs via 0.75m auto step-up)
    const addStaircase = (
      idPrefix: string,
      startX: number,
      startY: number,
      startZ: number,
      dir: 'z-' | 'x+' | 'x-',
      stepCount: number,
      stepWidth: number,
      stepTread: number,
      totalRise: number,
      colorA: number,
      colorB: number
    ) => {
      const stepRise = totalRise / stepCount;
      const trimMat = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        emissive: colorA,
        emissiveIntensity: 0.18,
        roughness: 0.3,
      });

      for (let i = 0; i < stepCount; i++) {
        const topY = startY + stepRise * (i + 1);
        const col = i % 2 === 0 ? colorA : colorB;
        if (dir === 'z-') {
          const cz = startZ - stepTread * (i + 0.5);
          addBoxPlatform(`${idPrefix}_${i}`, startX, topY, cz, stepWidth, 1.8, stepTread + 0.18, col);
          for (const sx of [-stepWidth * 0.5 + 0.25, stepWidth * 0.5 - 0.25]) {
            const curb = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.34, stepTread + 0.08), trimMat);
            curb.position.set(startX + sx, topY + 0.17, cz);
            curb.userData.isDecor = true;
            group.add(curb);
          }
        } else {
          const sign = dir === 'x+' ? 1 : -1;
          const cx = startX + sign * stepTread * (i + 0.5);
          addBoxPlatform(`${idPrefix}_${i}`, cx, topY, startZ, stepTread + 0.18, 1.8, stepWidth, col);
          for (const sz of [-stepWidth * 0.5 + 0.25, stepWidth * 0.5 - 0.25]) {
            const curb = new THREE.Mesh(new THREE.BoxGeometry(stepTread + 0.08, 0.34, 0.42), trimMat);
            curb.position.set(cx, topY + 0.17, startZ + sz);
            curb.userData.isDecor = true;
            group.add(curb);
          }
        }
      }
    };

    // Helper: crisp 90-degree corner landing deck with glowing turn arrow & corner beacons
    const addCornerDeck = (
      id: string,
      cx: number,
      topY: number,
      cz: number,
      w: number,
      d: number,
      arrowYaw: number,
      deckColor: number,
      accentColor: number
    ) => {
      addBoxPlatform(id, cx, topY, cz, w, 2, d, deckColor, {
        tex: gridTex,
        repeat: [Math.max(2, Math.round(w / 3.5)), Math.max(2, Math.round(d / 3.5))],
      });
      addDirectionArrow(cx, topY, cz, arrowYaw, accentColor);

      const postMat = new THREE.MeshStandardMaterial({
        color: accentColor,
        emissive: accentColor,
        emissiveIntensity: 0.35,
        roughness: 0.25,
      });
      const halfW = w * 0.5 - 0.45;
      const halfD = d * 0.5 - 0.45;
      for (const [px, pz] of [
        [-halfW, -halfD],
        [halfW, -halfD],
        [-halfW, halfD],
        [halfW, halfD],
      ]) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 1.3, 8), postMat);
        post.position.set(cx + px, topY + 0.65, cz + pz);
        post.userData.isDecor = true;
        group.add(post);
      }
    };

    // Helper: giant circular Fall Guys Lily Leapers bouncy drum pad (adds bouncy box collider + round drum visual)
    const addLilyDrum = (
      id: string,
      dx: number,
      dyTop: number,
      dz: number,
      rad: number,
      bounceVel: number,
      colorHex: number
    ) => {
      const drumGroup = new THREE.Group();
      drumGroup.position.set(dx, dyTop - 0.55, dz);

      const outer = new THREE.Mesh(
        new THREE.CylinderGeometry(rad, rad * 1.06, 1.1, 24),
        new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.25, metalness: 0.1 })
      );
      outer.castShadow = true;
      outer.receiveShadow = true;

      const topRing = new THREE.Mesh(
        new THREE.TorusGeometry(rad * 0.78, 0.22, 8, 24),
        new THREE.MeshStandardMaterial({
          color: 0xfef08a,
          emissive: 0xfacc15,
          emissiveIntensity: 0.35,
          roughness: 0.2,
        })
      );
      topRing.rotation.x = Math.PI / 2;
      topRing.position.y = 0.56;

      drumGroup.add(outer, topRing);
      group.add(drumGroup);

      platforms.push({
        id,
        x: dx,
        y: dyTop - 0.55,
        z: dz,
        w: rad * 1.85,
        h: 1.1,
        d: rad * 1.85,
        baseX: dx,
        baseY: dyTop - 0.55,
        baseZ: dz,
        bouncy: true,
        bounceVelocity: bounceVel,
        mesh: drumGroup,
      });
    };

    // Helper: create a rotating turntable disc at any (tx, tyTop, tz)
    const addQuizTurntable = (
      tx: number,
      tyTop: number,
      tz: number,
      rad: number,
      omega: number,
      colorHex: number
    ) => {
      const discGroup = new THREE.Group();
      discGroup.position.set(tx, tyTop - 0.5, tz);
      const cyl = new THREE.Mesh(
        new THREE.CylinderGeometry(rad, rad * 1.04, 1.0, 28),
        new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.42, metalness: 0.1 })
      );
      cyl.receiveShadow = true;
      cyl.castShadow = true;
      discGroup.add(cyl);

      const spokeMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.35 });
      for (let k = 0; k < 4; k++) {
        const spoke = new THREE.Mesh(new THREE.BoxGeometry(rad * 1.88, 0.08, 0.55), spokeMat);
        spoke.position.y = 0.52;
        spoke.rotation.y = (k * Math.PI) / 4;
        discGroup.add(spoke);
      }
      group.add(discGroup);
      turntables.push({
        x: tx,
        y: tyTop,
        z: tz,
        radius: rad,
        h: 1.0,
        omega,
        angle: 0,
        mesh: discGroup,
      });
    };

    // Helper: create a tilting seesaw plank at any (sx, syTop, sz)
    const addQuizSeesaw = (
      sx: number,
      syTop: number,
      sz: number,
      sw: number,
      sd: number,
      colorHex: number,
      initAngle: number
    ) => {
      const pivotY = syTop - 0.5;
      const pivotGroup = new THREE.Group();
      pivotGroup.position.set(sx, pivotY, sz);
      const plank = new THREE.Mesh(
        new THREE.BoxGeometry(sw, 1.0, sd),
        new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.46, metalness: 0.08 })
      );
      plank.castShadow = true;
      plank.receiveShadow = true;
      const centerLine = new THREE.Mesh(
        new THREE.BoxGeometry(0.4, 1.06, sd + 0.05),
        new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.3 })
      );
      pivotGroup.add(plank, centerLine);
      group.add(pivotGroup);

      const fulcrum = new THREE.Mesh(
        new THREE.CylinderGeometry(0.5, 0.5, sd + 1.2, 12),
        new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.6, roughness: 0.3 })
      );
      fulcrum.rotation.x = Math.PI / 2;
      fulcrum.position.set(sx, pivotY - 0.75, sz);
      group.add(fulcrum);

      seesaws.push({
        x: sx,
        y: pivotY,
        z: sz,
        w: sw,
        h: 1.0,
        d: sd,
        angle: initAngle,
        angularVel: 0,
        maxAngle: 0.36,
        mesh: pivotGroup,
      });
    };

    // Helper: build 20 individual glowing circular Waiting Pads on a Waiting Plaza (Stages 2..10)
    const padBaseGeo = new THREE.CylinderGeometry(1.18, 1.32, 0.24, 20);
    const padRingGeo = new THREE.TorusGeometry(1.22, 0.11, 8, 24);
    const buildWaitingPadsForPlaza = (
      centerX: number,
      topY: number,
      centerZ: number,
      stageIdx: number
    ): QuizWaitingPad[] => {
      const pads: QuizWaitingPad[] = [];
      for (let i = 0; i < 20; i++) {
        const col = i % 10;
        const row = Math.floor(i / 10);
        const px = centerX + (col - 4.5) * 3.1;
        const pz = centerZ + (row === 0 ? -2.2 : 3.6);

        const coreMat = new THREE.MeshStandardMaterial({
          color: 0x0f172a,
          emissive: 0x0284c7,
          emissiveIntensity: 0.25,
          roughness: 0.35,
          metalness: 0.2,
        });
        const baseMesh = new THREE.Mesh(padBaseGeo, coreMat);
        baseMesh.position.set(px, topY + 0.12, pz);
        baseMesh.receiveShadow = true;
        group.add(baseMesh);

        const ringMat = new THREE.MeshStandardMaterial({
          color: 0x38bdf8,
          emissive: 0x0ea5e9,
          emissiveIntensity: 0.65,
          roughness: 0.18,
          metalness: 0.15,
        });
        const ringMesh = new THREE.Mesh(padRingGeo, ringMat);
        ringMesh.rotation.x = Math.PI / 2;
        ringMesh.position.set(px, topY + 0.26, pz);
        group.add(ringMesh);

        pads.push({
          id: stageIdx * 100 + i + 1,
          x: px,
          y: topY,
          z: pz,
          radius: 1.45,
          occupantId: null,
          ringMesh,
          ringMat,
          coreMat,
        });
      }
      return pads;
    };

    // Pre-create waiting pads arrays for Plazas 1..9 (indices 1..9)
    const plazaWaitingPadsByPlazaIdx: QuizWaitingPad[][] = Array.from(
      { length: SECTION_COUNT },
      () => []
    );

    for (let s = 0; s < SECTION_COUNT; s++) {
      const curNode = plazaNodes[s];
      const nextNode = plazaNodes[s + 1];
      const wx = curNode.x;
      const wy = curNode.y;
      const nx = nextNode.x;
      const ny = nextNode.y;
      const midX = (wx + nx) * 0.5;
      const midY = (wy + ny) * 0.5;

      const waitCenterZ = -s * SECTION_LEN;
      const startLineZ = waitCenterZ - 7.8;
      const startGateZ = waitCenterZ - 10.6;
      const quizGateZ = waitCenterZ - 42.4;
      const nextWaitCenterZ = -(s + 1) * SECTION_LEN;
      const accentHex = sectionAccentHexes[s % sectionAccentHexes.length];
      const bannerBg = sectionBannerColors[s % sectionBannerColors.length];
      const themeName = themeNames[s];

      // Checkpoint on this section's spacious waiting plaza
      checkpoints.push({ z: waitCenterZ - 3.5, x: wx, y: wy + 0.25 });

      // 1. HUGE Spacious Waiting & Same-Starting-Line Plaza Deck (36 x 22) at (wx, wy, waitCenterZ)
      addBoxPlatform(`quiz_wait_${s}`, wx, wy, waitCenterZ, PLAZA_W, 2, PLAZA_D, 0xf8fafc, {
        tex: gridTex,
        repeat: [9, 5],
        railSides: true,
      });

      // Build 20 individual Waiting Pads on Stages 2..10 waiting plazas!
      if (s > 0) {
        plazaWaitingPadsByPlazaIdx[s] = buildWaitingPadsForPlaza(wx, wy, waitCenterZ, s);
      }

      // Painted Starting Line Strip
      const startStrip = new THREE.Mesh(
        new THREE.BoxGeometry(PLAZA_W - 1.8, 0.08, 0.85),
        startLineMat
      );
      startStrip.position.set(wx, wy + 0.04, startLineZ);
      group.add(startStrip);

      // Waiting Plaza Corner Glow Bollards
      for (const sx of [-(PLAZA_HALF_W - 0.8), PLAZA_HALF_W - 0.8]) {
        const bollard = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.42, 2.5, 10), waitFenceMat);
        bollard.position.set(wx + sx, wy + 1.25, startGateZ);
        bollard.castShadow = true;
        group.add(bollard);
      }

      // Starting Gate Energy Barrier across the entire 36m plaza front!
      const startBarrierMat = new THREE.MeshStandardMaterial({
        color: 0x22d3ee,
        emissive: 0x06b6d4,
        emissiveIntensity: 0.55,
        transparent: true,
        opacity: 0.42,
        roughness: 0.15,
        side: THREE.DoubleSide,
      });
      const startBarrierMesh = new THREE.Mesh(
        new THREE.BoxGeometry(PLAZA_W - 1.6, 3.8, 0.35),
        startBarrierMat
      );
      startBarrierMesh.position.set(wx, wy + 1.9, startGateZ);
      group.add(startBarrierMesh);

      // Overhead Waiting Space Sign for Stages 2..10
      if (s > 0) {
        const waitSignTex = createQuizBannerTexture(
          `STAGE ${s + 1} 대기 광장 · 발판 탑승 필수!`,
          `${themeName} · 빈 발판 위에서 동시 출발 대기 (미탑승 시 -30점)`,
          '#0f172a',
          '#38bdf8'
        );
        const waitSign = new THREE.Mesh(
          new THREE.BoxGeometry(16.5, 2.6, 0.5),
          new THREE.MeshStandardMaterial({ map: waitSignTex, roughness: 0.35 })
        );
        waitSign.position.set(wx, wy + 6.4, waitCenterZ - 9.8);
        group.add(waitSign);
      }

      // Wide Quiz Gate Approach Apron bridging smoothly into the next Waiting Plaza!
      // Spans Z from quizGateZ - 2.0 to quizGateZ + 5.6 (connects directly to nextWaitCenterZ + 11.0!)
      addBoxPlatform(`quiz_gate_apron_${s}`, nx, ny, quizGateZ + 1.8, 20, 2, 7.6, 0xf8fafc, {
        tex: gridTex,
        repeat: [5, 2],
        railSides: true,
      });

      const waypoints: QuizWaypoint[] = [];

      // 2. 10 Orthogonal 90°-Corner & Staircase Courses (No Awkward Diagonals!)
      if (s === 0) {
        // STAGE 1: 직각 계단 스카이라인 (wx=0, wy=0 -> nx=24, ny=3.0)
        // Straight -Z 3-step stairs -> 90° RIGHT boost bridge + bumpers -> 90° LEFT 3-step stairs to Gate 1
        addStaircase('q0_st1', 0, wy, waitCenterZ - 11.0, 'z-', 3, 10.2, 2.5, 1.5, 0xf472b6, 0xf9a8d4);
        addCornerDeck('q0_c1', 0, wy + 1.5, waitCenterZ - 23.0, 10.4, 9.4, -Math.PI / 2, 0xf8fafc, 0xec4899);

        // Horizontal +X turbo bridge with staggered bumpers (x: 5..19)
        addBoxPlatform('q0_bridge', 12.0, wy + 1.5, waitCenterZ - 23.0, 14.8, 2, 8.6, 0x38bdf8, {
          tex: boostTex,
          repeat: [3, 2],
          conveyorX: 3.4,
        });
        for (const [bx, bz] of [
          [9.5, waitCenterZ - 21.3],
          [14.5, waitCenterZ - 24.7],
        ]) {
          const bm = createBumperMesh(1.2, 2.1, 0xec4899);
          bm.position.set(bx, wy + 1.5, bz);
          group.add(bm);
          bumpers.push({ x: bx, y: wy + 1.5, z: bz, radius: 1.25, height: 2.1, impulse: 12.5, pulseTimer: 0, mesh: bm });
        }

        addCornerDeck('q0_c2', 24, wy + 1.5, waitCenterZ - 23.0, 10.4, 9.4, 0, 0xf8fafc, 0x22c55e);
        addStaircase('q0_st2', 24, wy + 1.5, waitCenterZ - 27.6, 'z-', 3, 10.2, 2.75, 1.5, 0x38bdf8, 0x7dd3fc);
        addBoxPlatform('q0_join', 24, ny, waitCenterZ - 36.6, 11.2, 2, 3.0, 0xf8fafc, { tex: gridTex, repeat: [3, 1] });

        addSkyRingDecor(12.0, wy + 1.5, waitCenterZ - 23.0, accentHex, 9.8);
        addQuizItem('speed', 0, wy + 2.85, waitCenterZ - 23.0);
        addQuizItem('star', 12.0, wy + 2.85, waitCenterZ - 23.0);
        addQuizItem('jump', 24, wy + 2.85, waitCenterZ - 23.0);
        waypoints.push(
          { x: 0, y: wy + 0.8, z: waitCenterZ - 14.8 },
          { x: 0, y: wy + 1.5, z: waitCenterZ - 23.0 },
          { x: 12.0, y: wy + 1.5, z: waitCenterZ - 23.0 },
          { x: 24, y: wy + 1.5, z: waitCenterZ - 23.0 },
          { x: 24, y: ny, z: waitCenterZ - 35.8 },
          { x: nx, y: ny, z: quizGateZ }
        );
      } else if (s === 1) {
        // STAGE 2: 스위치백 코너 회랑 (wx=24, wy=3.0 -> nx=-6, ny=5.5)
        // Straight -Z -> 90° LEFT sweeper gallery + 2-step stair -> 90° RIGHT 3-step grand staircase!
        addBoxPlatform('q1_entry', 24, wy, waitCenterZ - 14.4, 10.6, 2, 7.2, 0xf8fafc, {
          tex: gridTex,
          repeat: [3, 2],
        });
        addCornerDeck('q1_c1', 24, wy, waitCenterZ - 22.0, 10.6, 8.8, Math.PI / 2, 0xfef3c7, 0x10b981);

        // Long -X horizontal corridor with spinning sweeper & 2-step sideways stair
        addBoxPlatform('q1_gal1', 14.0, wy, waitCenterZ - 22.0, 10.6, 2, 8.6, 0x10b981);
        const swS2 = createSweeperMesh(5.6, true, 0.36, 0xf43f5e);
        swS2.position.set(14.0, wy + 0.75, waitCenterZ - 22.0);
        group.add(swS2);
        sweepers.push({
          x: 14.0,
          y: wy + 0.75,
          z: waitCenterZ - 22.0,
          length: 5.6,
          doubleSided: true,
          beamRadius: 0.38,
          angle: 0,
          omega: 1.65,
          accel: 0,
          maxOmega: 1.8,
          knockback: 12.5,
          mesh: swS2,
        });
        addStaircase('q1_st_side', 8.9, wy, waitCenterZ - 22.0, 'x-', 2, 8.6, 2.5, 1.0, 0x34d399, 0x6ee7b7);
        addBoxPlatform('q1_gal2', 1.4, wy + 1.0, waitCenterZ - 22.0, 5.8, 2, 8.6, 0x0ea5e9);

        addCornerDeck('q1_c2', -6, wy + 1.0, waitCenterZ - 22.0, 10.6, 8.8, 0, 0xf8fafc, 0x10b981);
        addStaircase('q1_st_up', -6, wy + 1.0, waitCenterZ - 26.3, 'z-', 3, 10.4, 3.0, 1.5, 0x10b981, 0x34d399);
        addBoxPlatform('q1_join', -6, ny, waitCenterZ - 36.4, 11.2, 2, 3.4, 0xf8fafc, { tex: gridTex, repeat: [3, 1] });

        addSkyRingDecor(8.0, wy + 1.0, waitCenterZ - 22.0, accentHex, 10.2);
        addQuizItem('shield', 14.0, wy + 1.35, waitCenterZ - 22.0);
        addQuizItem('speed', -6, wy + 2.35, waitCenterZ - 22.0);
        waypoints.push(
          { x: 24, y: wy, z: waitCenterZ - 22.0 },
          { x: 14.0, y: wy, z: waitCenterZ - 22.0 },
          { x: 1.4, y: wy + 1.0, z: waitCenterZ - 22.0 },
          { x: -6, y: wy + 1.0, z: waitCenterZ - 22.0 },
          { x: -6, y: ny, z: waitCenterZ - 35.6 },
          { x: nx, y: ny, z: quizGateZ }
        );
      } else if (s === 2) {
        // STAGE 3: 꺾임 계단 타워 (wx=-6, wy=5.5 -> nx=22, ny=8.5)
        // Straight -Z -> 90° RIGHT grand 6-step stair tower (+3.0m!) with overhead pendulum -> 90° LEFT sprint!
        addBoxPlatform('q2_entry', -6, wy, waitCenterZ - 14.4, 10.6, 2, 7.2, 0xf8fafc, {
          tex: gridTex,
          repeat: [3, 2],
        });
        addCornerDeck('q2_c1', -6, wy, waitCenterZ - 22.0, 10.6, 9.0, -Math.PI / 2, 0xfef3c7, 0xf59e0b);

        // 6-step grand +X ascending staircase (x = -0.8 .. 16.6, y = 5.5 -> 8.5)
        addStaircase('q2_tower', -0.8, wy, waitCenterZ - 22.0, 'x+', 6, 9.0, 2.9, 3.0, 0xf59e0b, 0xfbbf24);

        // Swinging pendulum guarding mid-staircase
        const pX2 = 8.0;
        const pY2 = wy + 1.5;
        const pZ2 = waitCenterZ - 22.0;
        const gantry2 = createArchway(10.5, 9.6, 0x64748b, false, maxAnisotropy);
        gantry2.position.set(pX2, pY2, pZ2);
        gantry2.rotation.y = Math.PI / 2;
        group.add(gantry2);
        const pG2 = new THREE.Group();
        pG2.position.set(pX2, pY2 + 9.6, pZ2);
        const rope2 = new THREE.Mesh(
          new THREE.CylinderGeometry(0.14, 0.14, 7.6, 8),
          new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.6, roughness: 0.35 })
        );
        rope2.position.y = -3.8;
        const ball2 = new THREE.Mesh(
          new THREE.SphereGeometry(1.35, 16, 12),
          new THREE.MeshStandardMaterial({ color: 0xf43f5e, roughness: 0.28, metalness: 0.2 })
        );
        ball2.position.y = -7.6;
        ball2.castShadow = true;
        pG2.add(rope2, ball2);
        group.add(pG2);
        pendulums.push({
          pivotX: pX2,
          pivotY: pY2 + 9.6,
          pivotZ: pZ2,
          ropeLen: 7.6,
          ballRadius: 1.35,
          maxAngle: 0.68,
          speed: 1.9,
          phase: 0,
          curX: pX2,
          curY: pY2 + 2.0,
          curZ: pZ2,
          pivotGroup: pG2,
        });

        addCornerDeck('q2_c2', 22, ny, waitCenterZ - 22.0, 11.2, 9.0, 0, 0xf8fafc, 0x8b5cf6);
        addBoxPlatform('q2_sprint', 22, ny, waitCenterZ - 31.8, 10.2, 2, 11.2, 0xf8fafc, {
          tex: gridTex,
          repeat: [3, 3],
        });
        for (const [bx, bz] of [
          [20.2, waitCenterZ - 29.8],
          [23.8, waitCenterZ - 33.4],
        ]) {
          const bm = createBumperMesh(1.15, 2.1, 0x8b5cf6);
          bm.position.set(bx, ny, bz);
          group.add(bm);
          bumpers.push({ x: bx, y: ny, z: bz, radius: 1.2, height: 2.1, impulse: 12.5, pulseTimer: 0, mesh: bm });
        }

        addSkyRingDecor(8.0, wy + 1.5, waitCenterZ - 22.0, accentHex, 10.6);
        addQuizItem('jump', -6, wy + 1.35, waitCenterZ - 22.0);
        addQuizItem('star', 8.0, wy + 2.85, waitCenterZ - 22.0);
        addQuizItem('speed', 22, ny + 1.35, waitCenterZ - 22.0);
        waypoints.push(
          { x: -6, y: wy, z: waitCenterZ - 22.0 },
          { x: 8.0, y: wy + 1.5, z: waitCenterZ - 22.0 },
          { x: 22, y: ny, z: waitCenterZ - 22.0 },
          { x: 22, y: ny, z: waitCenterZ - 32.0 },
          { x: nx, y: ny, z: quizGateZ }
        );
      } else if (s === 3) {
        // STAGE 4: 회전 원반 코너 브리지 (wx=22, wy=8.5 -> nx=-12, ny=6.5)
        // Straight -Z -> 90° LEFT down 2 steps + 3 giant aligned turntables -> 90° RIGHT straight to Gate 4
        addBoxPlatform('q3_entry', 22, wy, waitCenterZ - 14.2, 10.6, 2, 7.0, 0xf8fafc, {
          tex: gridTex,
          repeat: [3, 2],
        });
        addCornerDeck('q3_c1', 22, wy, waitCenterZ - 21.8, 10.6, 8.8, Math.PI / 2, 0xf8fafc, 0x8b5cf6);

        // 2-step descent left + 3 aligned giant turntables along z = waitCenterZ - 21.8
        addStaircase('q3_down', 16.8, wy, waitCenterZ - 21.8, 'x-', 2, 8.4, 2.4, -1.0, 0xa78bfa, 0xc4b5fd);
        addQuizTurntable(7.2, wy - 1.0, waitCenterZ - 21.8, 5.8, 1.15, 0x10b981);
        addQuizTurntable(-1.0, wy - 1.5, waitCenterZ - 21.8, 5.8, -1.25, 0x0ea5e9);
        const swS4 = createSweeperMesh(5.2, true, 0.36, 0xf43f5e);
        swS4.position.set(-1.0, wy - 0.75, waitCenterZ - 21.8);
        group.add(swS4);
        sweepers.push({
          x: -1.0,
          y: wy - 0.75,
          z: waitCenterZ - 21.8,
          length: 5.2,
          doubleSided: true,
          beamRadius: 0.38,
          angle: 0.4,
          omega: 1.75,
          accel: 0,
          maxOmega: 1.9,
          knockback: 12.5,
          mesh: swS4,
        });
        addQuizTurntable(-9.2, ny, waitCenterZ - 21.8, 5.8, 1.15, 0x8b5cf6);

        addCornerDeck('q3_c2', -12, ny, waitCenterZ - 27.6, 10.6, 7.6, 0, 0xf8fafc, 0xf59e0b);
        addBoxPlatform('q3_out', -12, ny, waitCenterZ - 34.0, 10.2, 2, 6.8, 0xf8fafc, {
          tex: gridTex,
          repeat: [3, 2],
        });

        addSkyRingDecor(-1.0, wy - 1.4, waitCenterZ - 21.8, accentHex, 10.4);
        addQuizItem('shield', 7.2, wy + 0.35, waitCenterZ - 21.8);
        addQuizItem('shockwave', -9.2, ny + 1.35, waitCenterZ - 21.8);
        waypoints.push(
          { x: 22, y: wy, z: waitCenterZ - 21.8 },
          { x: 7.2, y: wy - 1.0, z: waitCenterZ - 21.8 },
          { x: -1.0, y: wy - 1.5, z: waitCenterZ - 21.8 },
          { x: -9.2, y: ny, z: waitCenterZ - 21.8 },
          { x: -12, y: ny, z: waitCenterZ - 27.6 },
          { x: nx, y: ny, z: quizGateZ }
        );
      } else if (s === 4) {
        // STAGE 5: 시소 & 계단 캐니언 (wx=-12, wy=6.5 -> nx=18, ny=9.0)
        // Straight -Z seesaw -> 90° RIGHT horizontal 5-step staircase balcony -> 90° LEFT bridge to Gate 5
        addBoxPlatform('q4_entry', -12, wy, waitCenterZ - 13.0, 10.6, 2, 4.8, 0xf8fafc, {
          tex: gridTex,
          repeat: [3, 1],
        });
        addQuizSeesaw(-12, wy, waitCenterZ - 18.8, 11.2, 7.4, 0xfb923c, 0.08);
        addCornerDeck('q4_c1', -12, wy, waitCenterZ - 25.4, 11.0, 8.2, -Math.PI / 2, 0xf8fafc, 0x0ea5e9);

        // Horizontal +X bridge + 5-step staircase climbing +2.5m
        addBoxPlatform('q4_mid', -4.0, wy, waitCenterZ - 25.4, 5.6, 2, 8.2, 0x38bdf8);
        addStaircase('q4_stairs', -1.4, wy, waitCenterZ - 25.4, 'x+', 5, 8.2, 2.8, 2.5, 0x0ea5e9, 0x38bdf8);

        addCornerDeck('q4_c2', 18, ny, waitCenterZ - 25.4, 11.2, 8.6, 0, 0xf8fafc, 0xf59e0b);
        addQuizSeesaw(18, ny, waitCenterZ - 33.4, 11.2, 7.6, 0x38bdf8, -0.07);

        addSkyRingDecor(5.5, wy + 1.2, waitCenterZ - 25.4, accentHex, 10.4);
        addQuizItem('jump', -12, wy + 1.35, waitCenterZ - 18.8);
        addQuizItem('star', 5.5, wy + 2.6, waitCenterZ - 25.4);
        addQuizItem('shield', 18, ny + 1.35, waitCenterZ - 25.4);
        waypoints.push(
          { x: -12, y: wy, z: waitCenterZ - 18.8 },
          { x: -12, y: wy, z: waitCenterZ - 25.4 },
          { x: 5.5, y: wy + 1.25, z: waitCenterZ - 25.4 },
          { x: 18, y: ny, z: waitCenterZ - 25.4 },
          { x: 18, y: ny, z: waitCenterZ - 33.4 },
          { x: nx, y: ny, z: quizGateZ }
        );
      } else if (s === 5) {
        // STAGE 6: 스윙 펜듈럼 직각 회랑 (wx=18, wy=9.0 -> nx=-12, ny=7.5)
        // Straight -Z 3-step descent -> 90° LEFT twin-pendulum fortress corridor -> 90° RIGHT sweeper sprint!
        addStaircase('q5_down', 18, wy, waitCenterZ - 11.0, 'z-', 3, 10.4, 2.5, -1.5, 0xfb7185, 0xfda4af);
        addCornerDeck('q5_c1', 18, ny, waitCenterZ - 22.8, 10.6, 8.8, Math.PI / 2, 0xf8fafc, 0xf43f5e);

        // Long -X orthogonal fortress bridge with 2 giant pendulums
        addBoxPlatform('q5_corridor', 3.0, ny, waitCenterZ - 22.8, 20.6, 2, 8.8, 0xf8fafc, {
          tex: gridTex,
          repeat: [5, 2],
        });
        const pSpecs6: [number, number][] = [
          [8.0, 0],
          [-2.0, Math.PI * 0.85],
        ];
        pSpecs6.forEach(([px, phase]) => {
          const gantry = createArchway(10.8, 9.8, 0x64748b, false, maxAnisotropy);
          gantry.position.set(px, ny, waitCenterZ - 22.8);
          gantry.rotation.y = Math.PI / 2;
          group.add(gantry);

          const pG = new THREE.Group();
          pG.position.set(px, ny + 9.8, waitCenterZ - 22.8);
          const rope = new THREE.Mesh(
            new THREE.CylinderGeometry(0.14, 0.14, 7.8, 8),
            new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.6, roughness: 0.35 })
          );
          rope.position.y = -3.9;
          const ball = new THREE.Mesh(
            new THREE.SphereGeometry(1.4, 16, 12),
            new THREE.MeshStandardMaterial({ color: 0xf43f5e, roughness: 0.28, metalness: 0.22 })
          );
          ball.position.y = -7.8;
          ball.castShadow = true;
          pG.add(rope, ball);
          group.add(pG);

          pendulums.push({
            pivotX: px,
            pivotY: ny + 9.8,
            pivotZ: waitCenterZ - 22.8,
            ropeLen: 7.8,
            ballRadius: 1.4,
            maxAngle: 0.7,
            speed: 2.0,
            phase,
            curX: px,
            curY: ny + 2.0,
            curZ: waitCenterZ - 22.8,
            pivotGroup: pG,
          });
        });

        addCornerDeck('q5_c2', -12, ny, waitCenterZ - 22.8, 10.6, 8.8, 0, 0xf8fafc, 0xf43f5e);
        addBoxPlatform('q5_leg2', -12, ny, waitCenterZ - 32.0, 10.6, 2, 10.6, 0xf8fafc, {
          tex: gridTex,
          repeat: [3, 3],
        });
        const swKnight = createSweeperMesh(5.6, true, 0.38, 0xfacc15);
        swKnight.position.set(-12, ny + 0.75, waitCenterZ - 32.0);
        group.add(swKnight);
        sweepers.push({
          x: -12,
          y: ny + 0.75,
          z: waitCenterZ - 32.0,
          length: 5.6,
          doubleSided: true,
          beamRadius: 0.4,
          angle: 0,
          omega: -1.8,
          accel: 0,
          maxOmega: 2.0,
          knockback: 13.0,
          mesh: swKnight,
        });

        addQuizItem('shield', 8.0, ny + 1.35, waitCenterZ - 22.8);
        addQuizItem('shockwave', -12, ny + 1.35, waitCenterZ - 22.8);
        waypoints.push(
          { x: 18, y: ny, z: waitCenterZ - 22.8 },
          { x: 3.0, y: ny, z: waitCenterZ - 22.8 },
          { x: -12, y: ny, z: waitCenterZ - 22.8 },
          { x: -12, y: ny, z: waitCenterZ - 32.0 },
          { x: nx, y: ny, z: quizGateZ }
        );
      } else if (s === 6) {
        // STAGE 7: 정글 바운스 & 계단 분기 (wx=-12, wy=7.5 -> nx=20, ny=10.5)
        // Straight -Z -> 90° RIGHT dual choice (6-step safe staircase OR bouncy Lily Drums shortcut!) -> 90° LEFT!
        addBoxPlatform('q6_entry', -12, wy, waitCenterZ - 14.2, 11.0, 2, 7.0, 0xf8fafc, {
          tex: gridTex,
          repeat: [3, 2],
        });
        addCornerDeck('q6_c1', -12, wy, waitCenterZ - 21.8, 11.0, 9.4, -Math.PI / 2, 0xf8fafc, 0x06b6d4);

        // Route A (Safe 6-Step Jungle Staircase along z = waitCenterZ - 20.4)
        addStaircase('q6_stair', -6.6, wy, waitCenterZ - 20.4, 'x+', 6, 6.4, 3.55, 3.0, 0x06b6d4, 0x22d3ee);

        // Route B (Fast Lily-Leapers Bounce Drum Shortcut along z = waitCenterZ - 28.2)
        addLilyDrum('q6_lily1', -1.5, wy + 0.55, waitCenterZ - 28.2, 3.5, 16.4, 0xec4899);
        addLilyDrum('q6_lily2', 8.0, wy + 1.85, waitCenterZ - 28.2, 3.5, 16.4, 0x22c55e);

        addCornerDeck('q6_c2', 20, ny, waitCenterZ - 23.6, 11.6, 12.6, 0, 0xf8fafc, 0x06b6d4);
        addBoxPlatform('q6_out', 20, ny, waitCenterZ - 33.4, 10.6, 2, 8.2, 0xf8fafc, {
          tex: gridTex,
          repeat: [3, 2],
        });

        addSkyRingDecor(4.0, wy + 1.8, waitCenterZ - 23.6, accentHex, 10.5);
        addQuizItem('jump', -12, wy + 1.35, waitCenterZ - 21.8);
        addQuizItem('star', 8.0, wy + 3.25, waitCenterZ - 28.2);
        addQuizItem('speed', 20, ny + 1.35, waitCenterZ - 23.6);
        waypoints.push(
          { x: -12, y: wy, z: waitCenterZ - 20.4 },
          { x: 4.0, y: wy + 1.5, z: waitCenterZ - 20.4 },
          { x: 20, y: ny, z: waitCenterZ - 23.6 },
          { x: 20, y: ny, z: waitCenterZ - 33.4 },
          { x: nx, y: ny, z: quizGateZ }
        );
      } else if (s === 7) {
        // STAGE 8: 우주 터보 직각 스카이웨이 (wx=20, wy=10.5 -> nx=-10, ny=9.0)
        // Straight -Z moving bridge -> 90° LEFT neon turbo sideways conveyor + twin sweepers -> 90° RIGHT 3-step stairs!
        addBoxPlatform('q7_entry', 20, wy, waitCenterZ - 13.0, 10.6, 2, 4.8, 0xf8fafc, {
          tex: gridTex,
          repeat: [3, 1],
        });
        addBoxPlatform('q7_mov', 20, wy, waitCenterZ - 17.6, 10.6, 1.8, 5.4, 0x6366f1, {
          movingX: { amp: 2.4, speed: 1.5, phase: 0 },
        });
        addCornerDeck('q7_c1', 20, wy, waitCenterZ - 23.8, 10.6, 8.4, Math.PI / 2, 0x0f172a, 0x22c55e);

        // Long -X neon sideways conveyor belt (x: 14.8 .. -4.8)
        addBoxPlatform('q7_belt', 5.0, wy, waitCenterZ - 23.8, 20.4, 2, 8.6, 0x0ea5e9, {
          tex: boostTex,
          repeat: [5, 2],
          conveyorX: -6.0,
        });
        for (const [sx, om] of [
          [9.5, 1.7],
          [0.5, -1.85],
        ]) {
          const sw = createSweeperMesh(5.2, true, 0.36, 0x22c55e);
          sw.position.set(sx, wy + 0.75, waitCenterZ - 23.8);
          group.add(sw);
          sweepers.push({
            x: sx,
            y: wy + 0.75,
            z: waitCenterZ - 23.8,
            length: 5.2,
            doubleSided: true,
            beamRadius: 0.38,
            angle: 0,
            omega: om,
            accel: 0,
            maxOmega: 2.0,
            knockback: 12.5,
            mesh: sw,
          });
        }

        addCornerDeck('q7_c2', -10, wy, waitCenterZ - 23.8, 10.6, 8.6, 0, 0x0f172a, 0x38bdf8);
        addStaircase('q7_down', -10, wy, waitCenterZ - 28.0, 'z-', 3, 10.4, 2.6, -1.5, 0x22c55e, 0x4ade80);
        addBoxPlatform('q7_join', -10, ny, waitCenterZ - 36.4, 11.0, 2, 2.8, 0xf8fafc, { tex: gridTex, repeat: [3, 1] });

        addSkyRingDecor(5.0, wy, waitCenterZ - 23.8, accentHex, 10.4);
        addQuizItem('speed', 20, wy + 1.35, waitCenterZ - 23.8);
        addQuizItem('shield', 5.0, wy + 1.35, waitCenterZ - 23.8);
        addQuizItem('star', -10, wy + 1.35, waitCenterZ - 23.8);
        waypoints.push(
          { x: 20, y: wy, z: waitCenterZ - 17.6 },
          { x: 20, y: wy, z: waitCenterZ - 23.8 },
          { x: 5.0, y: wy, z: waitCenterZ - 23.8 },
          { x: -10, y: wy, z: waitCenterZ - 23.8 },
          { x: -10, y: ny, z: waitCenterZ - 35.8 },
          { x: nx, y: ny, z: quizGateZ }
        );
      } else if (s === 8) {
        // STAGE 9: Z-코너 2층 계단 요새 (wx=-10, wy=9.0 -> nx=16, ny=12.0)
        // Double 90° Z-fortress! (-Z -> RIGHT 3-step stairs -> LEFT mid terrace -> RIGHT 3-step stairs -> LEFT to Gate 9!)
        addBoxPlatform('q8_entry', -10, wy, waitCenterZ - 13.5, 10.5, 2, 5.6, 0xf8fafc, {
          tex: gridTex,
          repeat: [3, 2],
        });
        addCornerDeck('q8_c1', -10, wy, waitCenterZ - 19.2, 10.5, 7.2, -Math.PI / 2, 0xf8fafc, 0xa855f7);

        // Lower +X 3-step staircase (x: -4.8 .. 3.6, y: 9.0 -> 10.5)
        addStaircase('q8_st1', -4.8, wy, waitCenterZ - 19.2, 'x+', 3, 7.2, 2.8, 1.5, 0xa855f7, 0xc084fc);

        // Mid Corner A -> -Z Mid Terrace -> Mid Corner B (4 crisp 90° turns!)
        addCornerDeck('q8_c2', 6.5, wy + 1.5, waitCenterZ - 19.2, 7.2, 7.2, 0, 0xfef3c7, 0xf59e0b);
        addBoxPlatform('q8_mid', 6.5, wy + 1.5, waitCenterZ - 24.4, 7.4, 2, 4.8, 0x38bdf8);
        const bm8 = createBumperMesh(1.15, 2.1, 0xf43f5e);
        bm8.position.set(6.5, wy + 1.5, waitCenterZ - 24.4);
        group.add(bm8);
        bumpers.push({ x: 6.5, y: wy + 1.5, z: waitCenterZ - 24.4, radius: 1.2, height: 2.1, impulse: 12.5, pulseTimer: 0, mesh: bm8 });

        addCornerDeck('q8_c3', 6.5, wy + 1.5, waitCenterZ - 29.6, 7.4, 7.2, -Math.PI / 2, 0xfef3c7, 0xa855f7);

        // Upper +X 3-step staircase (x: 10.0 .. 16.0, y: 10.5 -> 12.0)
        addStaircase('q8_st2', 10.0, wy + 1.5, waitCenterZ - 29.6, 'x+', 3, 7.2, 2.0, 1.5, 0x8b5cf6, 0xa78bfa);

        addCornerDeck('q8_c4', 16, ny, waitCenterZ - 33.4, 10.6, 8.2, 0, 0xf8fafc, 0x22d3ee);

        addSkyRingDecor(6.5, wy + 1.5, waitCenterZ - 24.4, accentHex, 10.2);
        addQuizItem('shield', -10, wy + 1.35, waitCenterZ - 19.2);
        addQuizItem('jump', 6.5, wy + 2.85, waitCenterZ - 19.2);
        addQuizItem('shockwave', 16, ny + 1.35, waitCenterZ - 33.4);
        waypoints.push(
          { x: -10, y: wy, z: waitCenterZ - 19.2 },
          { x: 6.5, y: wy + 1.5, z: waitCenterZ - 19.2 },
          { x: 6.5, y: wy + 1.5, z: waitCenterZ - 29.6 },
          { x: 16, y: ny, z: waitCenterZ - 29.6 },
          { x: nx, y: ny, z: quizGateZ }
        );
      } else {
        // STAGE 10: 그랜드 마운틴 계단 파이널 (wx=16, wy=12.0 -> nx=0, ny=16.0)
        // Straight -Z -> 90° LEFT golden turbo ridge -> 90° RIGHT straight up an 8-STEP GRAND VICTORY STAIRCASE (+4.0m)!
        addBoxPlatform('q9_entry', 16, wy, waitCenterZ - 13.8, 10.6, 2, 6.4, 0xf8fafc, {
          tex: gridTex,
          repeat: [3, 2],
        });
        addCornerDeck('q9_c1', 16, wy, waitCenterZ - 19.8, 10.6, 7.4, Math.PI / 2, 0xfef3c7, 0xeab308);

        // Golden -X sky ridge with boost + sweeper (x: 11..5)
        addBoxPlatform('q9_ridge', 8.0, wy, waitCenterZ - 19.8, 7.2, 2, 7.4, 0xf59e0b, {
          tex: boostTex,
          repeat: [2, 2],
          conveyorX: -4.2,
        });
        const swFinal = createSweeperMesh(5.6, true, 0.38, 0xf43f5e);
        swFinal.position.set(8.0, wy + 0.75, waitCenterZ - 19.8);
        group.add(swFinal);
        sweepers.push({
          x: 8.0,
          y: wy + 0.75,
          z: waitCenterZ - 19.8,
          length: 5.6,
          doubleSided: true,
          beamRadius: 0.4,
          angle: 0,
          omega: 1.9,
          accel: 0,
          maxOmega: 2.1,
          knockback: 13.5,
          mesh: swFinal,
        });

        addCornerDeck('q9_c2', 0, wy, waitCenterZ - 19.8, 11.2, 7.6, 0, 0xfef3c7, 0xeab308);

        // 8-STEP GRAND VICTORY STAIRCASE climbing +4.0m straight to Gate 10! (z: -23.4 .. -37.4)
        addStaircase('q9_grand', 0, wy, waitCenterZ - 23.4, 'z-', 8, 12.0, 1.75, 4.0, 0xfbbf24, 0xfde047);

        // Optional side bounce shortcut for daredevils!
        addLilyDrum('q9_bounce', -8.0, wy + 0.6, waitCenterZ - 25.5, 3.0, 17.5, 0xec4899);

        addSkyRingDecor(0, wy + 2.0, waitCenterZ - 28.0, 0xfacc15, 10.6);
        addSkyRingDecor(0, ny, waitCenterZ - 35.0, 0xf59e0b, 11.2);
        addQuizItem('speed', 16, wy + 1.35, waitCenterZ - 19.8);
        addQuizItem('shield', 0, wy + 1.35, waitCenterZ - 19.8);
        addQuizItem('star', 0, wy + 3.4, waitCenterZ - 31.0);
        waypoints.push(
          { x: 16, y: wy, z: waitCenterZ - 19.8 },
          { x: 8.0, y: wy, z: waitCenterZ - 19.8 },
          { x: 0, y: wy, z: waitCenterZ - 19.8 },
          { x: 0, y: wy + 2.0, z: waitCenterZ - 30.0 },
          { x: nx, y: ny, z: quizGateZ }
        );
      }

      // 3. Quiz Gate Archway + Locked Barrier at (nx, ny, quizGateZ)
      const archGroup = new THREE.Group();
      archGroup.position.set(nx, ny, quizGateZ);

      const leftPillar = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.85, 8.0, 14), gatePillarMat);
      leftPillar.position.set(-9.4, 4.0, 0);
      leftPillar.castShadow = true;
      const rightPillar = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.85, 8.0, 14), gatePillarMat);
      rightPillar.position.set(9.4, 4.0, 0);
      rightPillar.castShadow = true;

      const signTex = createQuizBannerTexture(
        `QUIZ ${s + 1} / ${SECTION_COUNT}`,
        `${themeName} · 정답 후 대기 발판 탑승!`,
        bannerBg,
        '#fde047'
      );
      const topSign = new THREE.Mesh(
        new THREE.BoxGeometry(20.2, 2.6, 1.1),
        new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.32, metalness: 0.1 })
      );
      topSign.position.set(0, 8.1, 0);
      topSign.castShadow = true;
      archGroup.add(leftPillar, rightPillar, topSign);
      group.add(archGroup);

      // Glowing Rose-Amber Quiz Barrier Wall
      const quizBarrierMat = new THREE.MeshStandardMaterial({
        color: 0xf43f5e,
        emissive: 0xe11d48,
        emissiveIntensity: 0.65,
        transparent: true,
        opacity: 0.56,
        roughness: 0.12,
        side: THREE.DoubleSide,
      });
      const quizBarrierMesh = new THREE.Mesh(new THREE.BoxGeometry(18.0, 6.8, 0.45), quizBarrierMat);
      quizBarrierMesh.position.set(nx, ny + 3.4, quizGateZ);
      group.add(quizBarrierMesh);

      // Decorative floating islands flanking the sideways curves
      const decoIsland = new THREE.Mesh(
        new THREE.CylinderGeometry(3.6, 2.0, 2.8, 7),
        new THREE.MeshStandardMaterial({ color: accentHex, roughness: 0.65 })
      );
      const sideDir = s % 2 === 0 ? -1 : 1;
      decoIsland.position.set(midX + sideDir * 24, midY - 1.5, waitCenterZ - 26);
      group.add(decoIsland);

      quizGates.push({
        index: s,
        themeName,
        waitCenterX: wx,
        waitY: wy,
        waitCenterZ,
        plazaHalfW: PLAZA_HALF_W,
        plazaHalfD: PLAZA_HALF_D,
        startLineZ,
        startGateZ,
        gateCenterX: nx,
        gateY: ny,
        quizGateZ,
        nextWaitCenterX: nx,
        nextWaitY: ny,
        nextWaitCenterZ,
        nextWaitingPads: [],
        waypoints,
        startBarrierMesh,
        quizBarrierMesh,
      });
    }

    // Wire each gate[s].nextWaitingPads to Plaza (s+1)'s 20 glowing Waiting Pads!
    for (let s = 0; s < SECTION_COUNT - 1; s++) {
      quizGates[s].nextWaitingPads = plazaWaitingPadsByPlazaIdx[s + 1];
    }

    // 4. Grand Golden Finish Plaza right past Quiz Gate 10 at (finalNode.x, finalNode.y, finalPlazaZ)
    const finalPlazaZ = -SECTION_COUNT * SECTION_LEN;
    addBoxPlatform('quiz_finish_plaza', finalNode.x, finalNode.y, finalPlazaZ, 30, 2, 22, 0xf8fafc, {
      tex: finishTex,
      repeat: [7, 5],
      railSides: true,
    });
    const finishArch = createArchway(24, 10.0, 0xf59e0b, true, maxAnisotropy);
    finishArch.position.set(finalNode.x, finalNode.y, finishZ);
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
    doors,
    tipToeTiles,
    rollingHazards,
    slimeHazard,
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
    bGroup.userData.isDecor = true;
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

