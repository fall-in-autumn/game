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
  } else if (pattern === 'checker') {
    const cell = 32;
    ctx.fillStyle = patternColor;
    for (let y = 0; y < h; y += cell) {
      for (let x = 0; x < w; x += cell) {
        if ((Math.floor(x / cell) + Math.floor(y / cell)) % 2 === 0) {
          ctx.fillRect(x, y, cell, cell);
        }
      }
    }
  } else if (pattern === 'heart') {
    ctx.fillStyle = patternColor;
    const drawHeart = (cx: number, cy: number, size: number) => {
      ctx.beginPath();
      ctx.moveTo(cx, cy + size * 0.45);
      ctx.bezierCurveTo(
        cx - size * 0.9,
        cy - size * 0.15,
        cx - size * 0.55,
        cy - size * 0.85,
        cx,
        cy - size * 0.3
      );
      ctx.bezierCurveTo(
        cx + size * 0.55,
        cy - size * 0.85,
        cx + size * 0.9,
        cy - size * 0.15,
        cx,
        cy + size * 0.45
      );
      ctx.closePath();
      ctx.fill();
    };
    const spots = [
      [44, 78],
      [128, 128],
      [212, 78],
      [68, 194],
      [188, 194],
    ];
    for (const [cx, cy] of spots) {
      drawHeart(cx, cy, 24);
    }
  } else if (pattern === 'lightning') {
    ctx.fillStyle = patternColor;
    const drawBolt = (cx: number, cy: number, s: number) => {
      ctx.beginPath();
      ctx.moveTo(cx + s * 0.12, cy - s * 0.65);
      ctx.lineTo(cx - s * 0.32, cy + s * 0.05);
      ctx.lineTo(cx + s * 0.02, cy + s * 0.05);
      ctx.lineTo(cx - s * 0.16, cy + s * 0.68);
      ctx.lineTo(cx + s * 0.34, cy - s * 0.08);
      ctx.lineTo(cx + s * 0.0, cy - s * 0.08);
      ctx.closePath();
      ctx.fill();
    };
    const spots = [
      [42, 82],
      [128, 134],
      [214, 82],
      [74, 198],
      [182, 198],
    ];
    for (const [cx, cy] of spots) {
      drawBolt(cx, cy, 32);
    }
  } else if (pattern === 'galaxy') {
    const grad = ctx.createLinearGradient(0, 0, w, h);
    grad.addColorStop(0, '#0f172a');
    grad.addColorStop(0.35, bodyColor);
    grad.addColorStop(0.7, '#4c1d95');
    grad.addColorStop(1, '#0f172a');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Nebula glow bands
    const neb = ctx.createRadialGradient(w * 0.45, h * 0.52, 8, w * 0.45, h * 0.52, 110);
    neb.addColorStop(0, patternColor);
    neb.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.globalAlpha = 0.55;
    ctx.fillStyle = neb;
    ctx.fillRect(0, 0, w, h);
    ctx.globalAlpha = 1;

    // Twinkling stars
    const starPts = [
      [26, 44, 3.2],
      [82, 32, 2.2],
      [148, 56, 4.0],
      [210, 40, 2.6],
      [54, 114, 3.8],
      [118, 96, 2.4],
      [186, 122, 3.5],
      [234, 102, 2.0],
      [34, 178, 2.8],
      [96, 168, 4.2],
      [164, 186, 2.5],
      [218, 174, 3.4],
      [70, 228, 2.6],
      [144, 232, 3.0],
      [204, 224, 2.2],
    ];
    for (const [sx, sy, sr] of starPts) {
      ctx.fillStyle = sr > 3.5 ? patternColor : '#ffffff';
      ctx.beginPath();
      ctx.arc(sx, sy, sr, 0, Math.PI * 2);
      ctx.fill();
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
  hatSpinner?: THREE.Object3D;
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
  } else if (appearance.visorStyle === 'cyber') {
    const frameMat = new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      roughness: 0.18,
      metalness: 0.85,
    });
    const frame = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.18, 0.14), frameMat);
    frame.position.set(0, 1.27, 0.48);
    const glowMat = new THREE.MeshStandardMaterial({
      color: 0x22d3ee,
      emissive: 0x06b6d4,
      emissiveIntensity: 0.95,
      roughness: 0.1,
      metalness: 0.25,
    });
    const glowStrip = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.08, 0.04), glowMat);
    glowStrip.position.set(0, 1.27, 0.545);
    bodyTilt.add(frame, glowStrip);
  } else if (appearance.visorStyle === 'laser') {
    const backingMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.2,
      metalness: 0.7,
    });
    const backing = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.14, 0.09), backingMat);
    backing.position.set(0, 1.27, 0.485);
    const laserMat = new THREE.MeshStandardMaterial({
      color: 0xf43f5e,
      emissive: 0xe11d48,
      emissiveIntensity: 1.15,
      roughness: 0.1,
    });
    const leftLaser = new THREE.Mesh(new THREE.SphereGeometry(0.056, 10, 8), laserMat);
    leftLaser.position.set(-0.115, 1.27, 0.525);
    const rightLaser = new THREE.Mesh(new THREE.SphereGeometry(0.056, 10, 8), laserMat);
    rightLaser.position.set(0.115, 1.27, 0.525);
    bodyTilt.add(backing, leftLaser, rightLaser);
  } else if (appearance.visorStyle === 'star_eyes') {
    const starEyeMat = new THREE.MeshStandardMaterial({
      color: 0xfef08a,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.85,
      roughness: 0.15,
      metalness: 0.55,
    });
    for (const sx of [-0.115, 0.115]) {
      const starGem = new THREE.Mesh(new THREE.OctahedronGeometry(0.068, 0), starEyeMat);
      starGem.scale.set(1.1, 1.1, 0.55);
      starGem.position.set(sx, 1.27, 0.51);
      bodyTilt.add(starGem);
    }
  } else if (appearance.visorStyle === 'heart_eyes') {
    const heartMat = new THREE.MeshStandardMaterial({
      color: 0xf472b6,
      emissive: 0xec4899,
      emissiveIntensity: 0.55,
      roughness: 0.2,
    });
    for (const sx of [-0.115, 0.115]) {
      const hg = new THREE.Group();
      hg.position.set(sx, 1.27, 0.51);
      const lobeL = new THREE.Mesh(new THREE.SphereGeometry(0.036, 8, 8), heartMat);
      lobeL.position.set(-0.024, 0.018, 0);
      const lobeR = new THREE.Mesh(new THREE.SphereGeometry(0.036, 8, 8), heartMat);
      lobeR.position.set(0.024, 0.018, 0);
      const tip = new THREE.Mesh(new THREE.ConeGeometry(0.048, 0.075, 8), heartMat);
      tip.rotation.x = Math.PI;
      tip.position.set(0, -0.022, 0);
      hg.add(lobeL, lobeR, tip);
      bodyTilt.add(hg);
    }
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
  let hatSpinner: THREE.Object3D | undefined;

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
  } else if (appearance.hatType === 'cat_ears') {
    const outerMat = new THREE.MeshStandardMaterial({
      color: primaryColor,
      roughness: 0.42,
      metalness: 0.06,
    });
    const innerMat = new THREE.MeshStandardMaterial({
      color: 0xf9a8d4,
      roughness: 0.5,
    });
    for (const side of [-1, 1]) {
      const earGroup = new THREE.Group();
      earGroup.position.set(side * 0.21, 0.08, 0.02);
      earGroup.rotation.z = -side * 0.28;
      const outer = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.28, 4), outerMat);
      outer.rotation.y = Math.PI / 4;
      const inner = new THREE.Mesh(new THREE.ConeGeometry(0.075, 0.19, 4), innerMat);
      inner.rotation.y = Math.PI / 4;
      inner.position.set(0, -0.01, 0.055);
      earGroup.add(outer, inner);
      hatAnchor.add(earGroup);
    }
  } else if (appearance.hatType === 'propeller') {
    const domeMat = new THREE.MeshStandardMaterial({
      color: 0x0ea5e9,
      roughness: 0.45,
      metalness: 0.08,
    });
    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(0.34, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.55),
      domeMat
    );
    dome.position.y = -0.07;
    const bandMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.4 });
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.33, 0.035, 8, 20), bandMat);
    band.rotation.x = Math.PI / 2;
    band.position.y = -0.02;
    const pinMat = new THREE.MeshStandardMaterial({ color: 0xf43f5e, roughness: 0.25, metalness: 0.5 });
    const pin = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.14, 10), pinMat);
    pin.position.y = 0.28;

    const spinner = new THREE.Group();
    spinner.position.y = 0.34;
    const blade1Mat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.3 });
    const blade2Mat = new THREE.MeshStandardMaterial({ color: 0x22d3ee, roughness: 0.3 });
    const blade1 = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.028, 0.09), blade1Mat);
    const blade2 = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.028, 0.52), blade2Mat);
    const hub = new THREE.Mesh(new THREE.SphereGeometry(0.06, 10, 8), pinMat);
    spinner.add(blade1, blade2, hub);
    hatSpinner = spinner;
    hatAnchor.add(dome, band, pin, spinner);
  } else if (appearance.hatType === 'party_hat') {
    const coneMat = new THREE.MeshStandardMaterial({
      color: 0xec4899,
      roughness: 0.4,
      metalness: 0.12,
    });
    const cone = new THREE.Mesh(new THREE.ConeGeometry(0.25, 0.52, 16), coneMat);
    cone.position.y = 0.22;
    const trimMat = new THREE.MeshStandardMaterial({
      color: 0xfde047,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.25,
      roughness: 0.3,
    });
    const trim = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.042, 8, 20), trimMat);
    trim.rotation.x = Math.PI / 2;
    trim.position.y = -0.01;
    const stripeRing = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.026, 8, 16), trimMat);
    stripeRing.rotation.x = Math.PI / 2;
    stripeRing.position.y = 0.2;
    const pom = new THREE.Mesh(new THREE.SphereGeometry(0.095, 12, 10), trimMat);
    pom.position.y = 0.5;
    hatAnchor.add(cone, trim, stripeRing, pom);
  } else if (appearance.hatType === 'wizard') {
    const wizMat = new THREE.MeshStandardMaterial({
      color: 0x4c1d95,
      roughness: 0.45,
      metalness: 0.15,
    });
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.48, 0.5, 0.05, 20), wizMat);
    brim.position.y = 0.02;
    const spire = new THREE.Mesh(new THREE.ConeGeometry(0.27, 0.62, 16), wizMat);
    spire.position.set(0, 0.32, -0.04);
    spire.rotation.x = -0.18;
    const bandMat = new THREE.MeshStandardMaterial({
      color: 0xfbbf24,
      emissive: 0xd97706,
      emissiveIntensity: 0.4,
      roughness: 0.25,
      metalness: 0.65,
    });
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.28, 0.08, 16), bandMat);
    band.position.y = 0.08;
    const starTip = new THREE.Mesh(new THREE.OctahedronGeometry(0.075, 0), bandMat);
    starTip.position.set(0, 0.64, -0.1);
    hatSpinner = starTip;
    hatAnchor.add(brim, spire, band, starTip);
  } else if (appearance.hatType === 'astronaut') {
    const shellMat = new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      transparent: true,
      opacity: 0.36,
      roughness: 0.08,
      metalness: 0.25,
      depthWrite: false,
    });
    const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.56, 20, 16), shellMat);
    helmet.position.set(0, -0.34, 0.02);
    const collarMat = new THREE.MeshStandardMaterial({
      color: 0xf8fafc,
      roughness: 0.28,
      metalness: 0.45,
    });
    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.47, 0.06, 10, 24), collarMat);
    collar.rotation.x = Math.PI / 2;
    collar.position.set(0, -0.72, 0.02);
    const visorGoldMat = new THREE.MeshStandardMaterial({
      color: 0xfbbf24,
      emissive: 0xd97706,
      emissiveIntensity: 0.22,
      roughness: 0.1,
      metalness: 0.92,
    });
    const sunShield = new THREE.Mesh(
      new THREE.SphereGeometry(0.57, 16, 12, -Math.PI * 0.28, Math.PI * 0.56, Math.PI * 0.28, Math.PI * 0.28),
      visorGoldMat
    );
    sunShield.rotation.y = Math.PI / 2;
    sunShield.position.set(0, -0.33, 0.04);
    hatAnchor.add(helmet, collar, sunShield);
  } else if (appearance.hatType === 'diamond_crown') {
    const platMat = new THREE.MeshStandardMaterial({
      color: 0xe0f2fe,
      roughness: 0.12,
      metalness: 0.92,
    });
    const baseRing = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.24, 0.18, 16), platMat);
    baseRing.position.y = 0.09;
    hatAnchor.add(baseRing);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const spike = new THREE.Mesh(new THREE.ConeGeometry(0.065, 0.24, 6), platMat);
      spike.position.set(Math.cos(a) * 0.23, 0.26, Math.sin(a) * 0.23);
      hatAnchor.add(spike);
    }
    const diamondMat = new THREE.MeshStandardMaterial({
      color: 0x67e8f9,
      emissive: 0x06b6d4,
      emissiveIntensity: 0.9,
      roughness: 0.06,
      metalness: 0.35,
    });
    const floatingDiamond = new THREE.Mesh(new THREE.OctahedronGeometry(0.14, 0), diamondMat);
    floatingDiamond.scale.set(0.85, 1.35, 0.85);
    floatingDiamond.position.y = 0.44;
    hatSpinner = floatingDiamond;
    hatAnchor.add(floatingDiamond);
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
    hatSpinner,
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
  if (rig.hatSpinner) {
    rig.hatSpinner.rotation.y += dt * 7.5;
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
