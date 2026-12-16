import * as THREE from 'three';
import { CharacterAppearance, PatternType, TEAMS } from './types';

// Shared geometries to keep draw overhead and allocations minimal
let sharedTorsoGeo: THREE.LatheGeometry | null = null;
let sharedArmGeo: THREE.CapsuleGeometry | null = null;
let sharedFootGeo: THREE.SphereGeometry | null = null;
let sharedShadowTex: THREE.CanvasTexture | null = null;

const patternTextureCache = new Map<string, THREE.CanvasTexture>();

function getTorsoGeometry(): THREE.LatheGeometry {
  if (sharedTorsoGeo) return sharedTorsoGeo;
  // Plump Fall-Guys inspired bean profile (height ~1.42, radius ~0.52)
  const pts: THREE.Vector2[] = [];
  const steps = 18;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps; // 0 = bottom, 1 = top
    const angle = t * Math.PI;
    // Slightly wider lower belly, rounded dome head
    const baseR = Math.sin(angle);
    const bellyBoost = 1 + 0.14 * Math.sin(t * Math.PI * 1.15) * (1 - t * 0.45);
    const r = Math.max(0.001, baseR * 0.49 * bellyBoost);
    const y = 0.24 + t * 1.44; // bottom of torso sits above feet
    pts.push(new THREE.Vector2(r, y));
  }
  sharedTorsoGeo = new THREE.LatheGeometry(pts, 24);
  sharedTorsoGeo.computeVertexNormals();
  return sharedTorsoGeo;
}

function getArmGeometry(): THREE.CapsuleGeometry {
  if (!sharedArmGeo) {
    sharedArmGeo = new THREE.CapsuleGeometry(0.115, 0.34, 6, 10);
  }
  return sharedArmGeo;
}

function getFootGeometry(): THREE.SphereGeometry {
  if (!sharedFootGeo) {
    sharedFootGeo = new THREE.SphereGeometry(0.19, 12, 10);
    sharedFootGeo.scale(0.95, 0.65, 1.3);
  }
  return sharedFootGeo;
}

export function getContactShadowTexture(): THREE.CanvasTexture {
  if (sharedShadowTex) return sharedShadowTex;
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(size / 2, size / 2, 4, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(15, 23, 42, 0.45)');
  grad.addColorStop(0.6, 'rgba(15, 23, 42, 0.18)');
  grad.addColorStop(1, 'rgba(15, 23, 42, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  sharedShadowTex = new THREE.CanvasTexture(canvas);
  sharedShadowTex.colorSpace = THREE.SRGBColorSpace;
  return sharedShadowTex;
}

export function createBodyPatternTexture(
  bodyColor: string,
  pattern: PatternType,
  patternColor: string,
  maxAnisotropy = 4
): THREE.CanvasTexture {
  const key = `${bodyColor}_${pattern}_${patternColor}`;
  const cached = patternTextureCache.get(key);
  if (cached) return cached;

  const w = 256;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = bodyColor;
  ctx.fillRect(0, 0, w, h);

  if (pattern === 'twotone') {
    ctx.fillStyle = patternColor;
    ctx.fillRect(0, h * 0.56, w, h * 0.44);
    // Crisp waist seam line
    ctx.fillStyle = 'rgba(255,255,255,0.28)';
    ctx.fillRect(0, h * 0.55, w, 5);
  } else if (pattern === 'stripe') {
    ctx.fillStyle = patternColor;
    for (let y = 28; y < h; y += 44) {
      ctx.fillRect(0, y, w, 16);
    }
  } else if (pattern === 'star') {
    ctx.fillStyle = patternColor;
    const drawStar = (cx: number, cy: number, rOuter: number, rInner: number) => {
      ctx.beginPath();
      for (let i = 0; i < 10; i++) {
        const a = (i * Math.PI) / 5 - Math.PI / 2;
        const r = i % 2 === 0 ? rOuter : rInner;
        const x = cx + Math.cos(a) * r;
        const y = cy + Math.sin(a) * r;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.closePath();
      ctx.fill();
    };
    const spots = [
      [42, 72],
      [128, 130],
      [214, 72],
      [70, 198],
      [186, 198],
    ];
    for (const [cx, cy] of spots) {
      drawStar(cx, cy, 18, 8);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  patternTextureCache.set(key, tex);
  return tex;
}

export function createTrackSurfaceTexture(
  baseHex: string,
  stripeHex: string,
  variant: 'grid' | 'checker' | 'chevron',
  maxAnisotropy = 4
): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, size, size);

  if (variant === 'grid') {
    ctx.strokeStyle = stripeHex;
    ctx.lineWidth = 4;
    ctx.strokeRect(2, 2, size - 4, size - 4);
    ctx.fillStyle = 'rgba(255,255,255,0.08)';
    ctx.fillRect(14, 14, size - 28, size - 28);
  } else if (variant === 'checker') {
    const cell = 32;
    ctx.fillStyle = stripeHex;
    for (let y = 0; y < size; y += cell) {
      for (let x = 0; x < size; x += cell) {
        if (((x / cell) + (y / cell)) % 2 === 0) {
          ctx.fillRect(x, y, cell, cell);
        }
      }
    }
  } else if (variant === 'chevron') {
    ctx.strokeStyle = stripeHex;
    ctx.lineWidth = 24;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (let offset = -size; offset <= size * 2; offset += 128) {
      ctx.beginPath();
      ctx.moveTo(28, offset + 84);
      ctx.lineTo(size / 2, offset + 22);
      ctx.lineTo(size - 28, offset + 84);
      ctx.stroke();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

export interface CharacterRig {
  root: THREE.Group;
  bodyTilt: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftFoot: THREE.Mesh;
  rightFoot: THREE.Mesh;
  hatAnchor: THREE.Group;
  shadowDisc: THREE.Mesh;
  playerBeacon?: THREE.Mesh;
  nameplate?: THREE.Sprite;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

export function createNameplateSprite(
  rawName: string,
  options: {
    isPlayer?: boolean;
    teamId?: number | null;
    roleLabel?: string;
  } = {}
): THREE.Sprite {
  const { isPlayer = false, teamId = null, roleLabel } = options;
  const trimmed = (rawName || '러너').trim();
  const cleanName = trimmed.length > 14 ? `${trimmed.slice(0, 13)}…` : trimmed;
  const labelText = roleLabel ? `${roleLabel} · ${cleanName}` : cleanName;

  const w = 512;
  const h = 128;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, w, h);

  const fontSize = labelText.length > 12 ? 36 : labelText.length > 8 ? 40 : 44;
  ctx.font = `800 ${fontSize}px "Pretendard", "Noto Sans KR", "Apple SD Gothic Neo", "Malgun Gothic", sans-serif`;

  const hasDot = teamId !== null && Boolean(TEAMS[teamId]);
  const measured = ctx.measureText(labelText).width;
  const padX = hasDot ? 44 : 34;
  const boxW = Math.min(w - 16, Math.max(170, measured + padX * 2 + (hasDot ? 20 : 0)));
  const boxH = 82;
  const boxX = (w - boxW) / 2;
  const boxY = (h - boxH) / 2;

  // Crisp pill/card backdrop
  ctx.fillStyle = isPlayer
    ? 'rgba(15, 23, 42, 0.92)'
    : 'rgba(15, 23, 42, 0.84)';
  drawRoundedRect(ctx, boxX, boxY, boxW, boxH, 24);
  ctx.fill();

  // Accent border by role/player/team
  let borderColor = 'rgba(226, 232, 240, 0.55)';
  if (isPlayer) {
    borderColor = '#fbbf24';
  } else if (teamId !== null && TEAMS[teamId]) {
    borderColor = TEAMS[teamId].hex;
  } else if (roleLabel === '교사') {
    borderColor = '#38bdf8';
  } else if (roleLabel === '1위') {
    borderColor = '#fbbf24';
  }

  ctx.lineWidth = isPlayer || roleLabel === '1위' ? 6 : 4.5;
  ctx.strokeStyle = borderColor;
  drawRoundedRect(ctx, boxX, boxY, boxW, boxH, 24);
  ctx.stroke();

  // Optional team color dot
  let textCenterX = w / 2;
  if (hasDot && teamId !== null && TEAMS[teamId]) {
    const dotX = boxX + 30;
    const dotY = h / 2;
    ctx.beginPath();
    ctx.arc(dotX, dotY, 11, 0, Math.PI * 2);
    ctx.fillStyle = TEAMS[teamId].hex;
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = '#ffffff';
    ctx.stroke();
    textCenterX = w / 2 + 12;
  }

  // High-contrast label text
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.shadowColor = 'rgba(0, 0, 0, 0.75)';
  ctx.shadowBlur = 6;
  ctx.shadowOffsetY = 2;
  ctx.fillStyle = isPlayer || roleLabel === '1위' ? '#fef08a' : '#ffffff';
  ctx.fillText(labelText, textCenterX, h / 2 + 2, boxW - (hasDot ? 62 : 36));

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = false;

  const mat = new THREE.SpriteMaterial({
    map: tex,
    transparent: true,
    depthTest: true,
    depthWrite: false,
  });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(2.55, 0.64, 1);
  sprite.renderOrder = 10;
  return sprite;
}

export function disposeCharacterRig(rig: CharacterRig): void {
  if (rig.nameplate) {
    const mat = rig.nameplate.material as THREE.SpriteMaterial;
    if (mat.map) {
      mat.map.dispose();
    }
    mat.dispose();
  }
}

/**
 * Builds a composite 8-10 part procedural bean character pivoted at bottom-center (y = 0).
 */
export function buildCharacterRig(
  appearance: CharacterAppearance,
  options: {
    isPlayer?: boolean;
    teamId?: number | null;
    maxAnisotropy?: number;
    castShadow?: boolean;
    displayName?: string;
    roleLabel?: string;
  } = {}
): CharacterRig {
  const {
    isPlayer = false,
    teamId = null,
    maxAnisotropy = 4,
    castShadow = true,
    displayName,
    roleLabel,
  } = options;
  const root = new THREE.Group();
  const bodyTilt = new THREE.Group();
  root.add(bodyTilt);

  const primaryColor = teamId !== null && TEAMS[teamId] ? TEAMS[teamId].hex : appearance.bodyColor;
  const bodyTex = createBodyPatternTexture(
    primaryColor,
    appearance.pattern,
    teamId !== null ? '#ffffff' : appearance.patternColor,
    maxAnisotropy
  );

  // 1. Primary Silhouette: Rounded Lathe Torso (soft matte vinyl roughness 0.42)
  const torsoMat = new THREE.MeshStandardMaterial({
    map: bodyTex,
    roughness: 0.42,
    metalness: 0.06,
  });
  const torso = new THREE.Mesh(getTorsoGeometry(), torsoMat);
  torso.castShadow = castShadow;
  torso.receiveShadow = true;
  bodyTilt.add(torso);

  // 2. Faceplate / Visor (glossy dark ceramic, roughness delta > 0.25)
  const visorMat = new THREE.MeshStandardMaterial({
    color: 0xfff7ed,
    roughness: 0.16,
    metalness: 0.08,
  });
  const facePlate = new THREE.Mesh(new THREE.SphereGeometry(0.32, 16, 14), visorMat);
  facePlate.scale.set(1.06, 0.82, 0.48);
  facePlate.position.set(0, 1.24, 0.36);
  bodyTilt.add(facePlate);

  // 3. Expressive Eyes (dark obsidian, roughness 0.1)
  const eyeMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    roughness: 0.12,
    metalness: 0.2,
  });
  if (appearance.visorStyle === 'cool') {
    // Sleek sunglasses visor bar
    const shadesMat = new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      roughness: 0.08,
      metalness: 0.75,
    });
    const shades = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.15, 0.12), shadesMat);
    shades.position.set(0, 1.27, 0.49);
    bodyTilt.add(shades);
  } else {
    const leftEye = new THREE.Mesh(new THREE.CapsuleGeometry(0.042, 0.09, 4, 8), eyeMat);
    leftEye.position.set(-0.11, 1.27, 0.495);
    const rightEye = new THREE.Mesh(new THREE.CapsuleGeometry(0.042, 0.09, 4, 8), eyeMat);
    rightEye.position.set(0.11, 1.27, 0.495);
    if (appearance.visorStyle === 'happy') {
      leftEye.scale.set(1.15, 0.65, 1);
      rightEye.scale.set(1.15, 0.65, 1);
    } else if (appearance.visorStyle === 'wink') {
      rightEye.scale.set(1.2, 0.35, 1);
    }
    bodyTilt.add(leftEye, rightEye);
  }

  // 4. Arms (pivoted at shoulders)
  const limbMat = new THREE.MeshStandardMaterial({
    color: primaryColor,
    roughness: 0.52,
    metalness: 0.05,
  });
  const leftArm = new THREE.Group();
  leftArm.position.set(-0.52, 1.02, 0);
  const leftArmMesh = new THREE.Mesh(getArmGeometry(), limbMat);
  leftArmMesh.position.set(-0.04, -0.18, 0);
  leftArmMesh.rotation.z = 0.28;
  leftArmMesh.castShadow = castShadow;
  leftArm.add(leftArmMesh);

  const rightArm = new THREE.Group();
  rightArm.position.set(0.52, 1.02, 0);
  const rightArmMesh = new THREE.Mesh(getArmGeometry(), limbMat);
  rightArmMesh.position.set(0.04, -0.18, 0);
  rightArmMesh.rotation.z = -0.28;
  rightArmMesh.castShadow = castShadow;
  rightArm.add(rightArmMesh);
  bodyTilt.add(leftArm, rightArm);

  // 5. Feet / Sneakers (matte rubber roughness 0.78)
  const footMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.78,
    metalness: 0.02,
  });
  const leftFoot = new THREE.Mesh(getFootGeometry(), footMat);
  leftFoot.position.set(-0.2, 0.13, 0.04);
  leftFoot.castShadow = castShadow;
  const rightFoot = new THREE.Mesh(getFootGeometry(), footMat);
  rightFoot.position.set(0.2, 0.13, 0.04);
  rightFoot.castShadow = castShadow;
  bodyTilt.add(leftFoot, rightFoot);

  // 6. Team Jersey Collar / Belt Band (if in Team Mode)
  if (teamId !== null && TEAMS[teamId]) {
    const teamBandMat = new THREE.MeshStandardMaterial({
      color: TEAMS[teamId].hex,
      emissive: TEAMS[teamId].hex,
      emissiveIntensity: 0.2,
      roughness: 0.25,
      metalness: 0.35,
    });
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.49, 0.065, 10, 24), teamBandMat);
    band.rotation.x = Math.PI / 2;
    band.position.y = 0.72;
    bodyTilt.add(band);
  }

  // 7. Accent Detail: Headwear
  const hatAnchor = new THREE.Group();
  hatAnchor.position.set(0, 1.66, 0);
  bodyTilt.add(hatAnchor);

  if (appearance.hatType === 'crown') {
    const goldMat = new THREE.MeshStandardMaterial({
      color: 0xfbbf24,
      roughness: 0.18,
      metalness: 0.88,
    });
    const baseRing = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.21, 0.16, 12), goldMat);
    baseRing.position.y = 0.08;
    hatAnchor.add(baseRing);
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      const spike = new THREE.Mesh(new THREE.ConeGeometry(0.065, 0.18, 6), goldMat);
      spike.position.set(Math.cos(a) * 0.2, 0.22, Math.sin(a) * 0.2);
      hatAnchor.add(spike);
    }
  } else if (appearance.hatType === 'cap') {
    const capMat = new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      roughness: 0.65,
      metalness: 0.08,
    });
    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(0.35, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.55),
      capMat
    );
    dome.position.y = -0.06;
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.34, 0.04, 16), capMat);
    brim.scale.set(0.95, 1, 1.25);
    brim.position.set(0, 0.0, 0.18);
    hatAnchor.add(dome, brim);
  } else if (appearance.hatType === 'antenna') {
    const stemMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.3, metalness: 0.7 });
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.035, 0.34, 8), stemMat);
    stem.position.y = 0.15;
    const tipMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0ea5e9,
      emissiveIntensity: 0.65,
      roughness: 0.2,
    });
    const tip = new THREE.Mesh(new THREE.SphereGeometry(0.09, 12, 10), tipMat);
    tip.position.y = 0.34;
    hatAnchor.add(stem, tip);
  } else if (appearance.hatType === 'halo') {
    const haloMat = new THREE.MeshStandardMaterial({
      color: 0xfde047,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.55,
      roughness: 0.2,
      metalness: 0.75,
    });
    const halo = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.045, 10, 24), haloMat);
    halo.rotation.x = Math.PI / 2;
    halo.position.y = 0.24;
    hatAnchor.add(halo);
  } else if (appearance.hatType === 'horns') {
    const hornMat = new THREE.MeshStandardMaterial({
      color: 0xfef3c7,
      roughness: 0.35,
      metalness: 0.12,
    });
    const leftHorn = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.3, 10), hornMat);
    leftHorn.position.set(-0.22, 0.1, 0);
    leftHorn.rotation.z = 0.42;
    const rightHorn = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.3, 10), hornMat);
    rightHorn.position.set(0.22, 0.1, 0);
    rightHorn.rotation.z = -0.42;
    hatAnchor.add(leftHorn, rightHorn);
  }

  // 8. Soft Radial Contact Shadow Disc (grounded at y = 0.025)
  const shadowMat = new THREE.MeshBasicMaterial({
    map: getContactShadowTexture(),
    transparent: true,
    depthWrite: false,
    opacity: 0.55,
  });
  const shadowDisc = new THREE.Mesh(new THREE.PlaneGeometry(1.35, 1.35), shadowMat);
  shadowDisc.rotation.x = -Math.PI / 2;
  shadowDisc.position.y = 0.025;
  root.add(shadowDisc);

  // 9. Subtle Player Beacon Marker above player so player is always clearly readable
  let playerBeacon: THREE.Mesh | undefined;
  if (isPlayer) {
    const beaconMat = new THREE.MeshStandardMaterial({
      color: 0xfbbf24,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.5,
      roughness: 0.2,
      metalness: 0.6,
    });
    playerBeacon = new THREE.Mesh(new THREE.OctahedronGeometry(0.18, 0), beaconMat);
    playerBeacon.scale.set(0.85, 1.35, 0.85);
    playerBeacon.position.y = 2.45;
    root.add(playerBeacon);
  }

  // 10. Floating 3D Nickname Plate (always upright above character, independent of bodyTilt)
  let nameplate: THREE.Sprite | undefined;
  if (displayName && displayName.trim().length > 0) {
    nameplate = createNameplateSprite(displayName, {
      isPlayer,
      teamId,
      roleLabel,
    });
    nameplate.position.set(0, isPlayer ? 2.98 : 2.38, 0);
    root.add(nameplate);
  }

  return {
    root,
    bodyTilt,
    leftArm,
    rightArm,
    leftFoot,
    rightFoot,
    hatAnchor,
    shadowDisc,
    playerBeacon,
    nameplate,
  };
}

export function animateCharacterRig(
  rig: CharacterRig,
  speed: number,
  grounded: boolean,
  diveTimer: number,
  tumbleTimer: number,
  celebrating: boolean,
  elapsed: number,
  dt: number
): void {
  if (rig.playerBeacon) {
    rig.playerBeacon.rotation.y = elapsed * 2.4;
    rig.playerBeacon.position.y = 2.45 + Math.sin(elapsed * 4.5) * 0.1;
  }

  // Hide contact shadow when high in the air
  rig.shadowDisc.visible = grounded;

  if (tumbleTimer > 0) {
    rig.bodyTilt.rotation.x = THREE.MathUtils.damp(rig.bodyTilt.rotation.x, -1.35, 12, dt);
    rig.bodyTilt.rotation.z = Math.sin(elapsed * 22) * 0.45;
    rig.leftArm.rotation.x = -2.2;
    rig.rightArm.rotation.x = -2.2;
    return;
  }

  if (diveTimer > 0) {
    rig.bodyTilt.rotation.x = THREE.MathUtils.damp(rig.bodyTilt.rotation.x, 1.25, 16, dt);
    rig.bodyTilt.rotation.z = THREE.MathUtils.damp(rig.bodyTilt.rotation.z, 0, 12, dt);
    rig.leftArm.rotation.x = -2.4;
    rig.rightArm.rotation.x = -2.4;
    rig.leftFoot.position.z = -0.15;
    rig.rightFoot.position.z = -0.15;
    return;
  }

  if (celebrating) {
    const hop = Math.abs(Math.sin(elapsed * 6.5)) * 0.42;
    rig.bodyTilt.position.y = hop;
    rig.bodyTilt.rotation.x = THREE.MathUtils.damp(rig.bodyTilt.rotation.x, 0, 10, dt);
    rig.bodyTilt.rotation.z = Math.sin(elapsed * 6.5) * 0.14;
    rig.leftArm.rotation.x = -2.6 + Math.sin(elapsed * 12) * 0.25;
    rig.rightArm.rotation.x = -2.6 - Math.sin(elapsed * 12) * 0.25;
    return;
  }

  const runRatio = Math.min(1, speed / 8.5);
  const stride = elapsed * (8 + runRatio * 7.5);

  // Forward lean + bouncy waddle
  const targetLean = runRatio * 0.22;
  const targetWaddle = grounded ? Math.sin(stride) * 0.11 * runRatio : 0;
  rig.bodyTilt.rotation.x = THREE.MathUtils.damp(rig.bodyTilt.rotation.x, targetLean, 12, dt);
  rig.bodyTilt.rotation.z = THREE.MathUtils.damp(rig.bodyTilt.rotation.z, targetWaddle, 12, dt);
  rig.bodyTilt.position.y = grounded ? Math.abs(Math.sin(stride)) * 0.08 * runRatio : 0.05;

  // Arms & feet cycle
  if (!grounded) {
    rig.leftArm.rotation.x = THREE.MathUtils.damp(rig.leftArm.rotation.x, -1.9, 10, dt);
    rig.rightArm.rotation.x = THREE.MathUtils.damp(rig.rightArm.rotation.x, -1.9, 10, dt);
    rig.leftFoot.position.z = 0.12;
    rig.rightFoot.position.z = -0.08;
  } else {
    rig.leftArm.rotation.x = Math.sin(stride) * 0.95 * runRatio;
    rig.rightArm.rotation.x = -Math.sin(stride) * 0.95 * runRatio;
    rig.leftFoot.position.z = 0.04 + Math.cos(stride) * 0.18 * runRatio;
    rig.rightFoot.position.z = 0.04 - Math.cos(stride) * 0.18 * runRatio;
    rig.leftFoot.position.y = 0.13 + Math.max(0, Math.sin(stride)) * 0.1 * runRatio;
    rig.rightFoot.position.y = 0.13 + Math.max(0, -Math.sin(stride)) * 0.1 * runRatio;
  }
}
