import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { soundEngine } from './audio';
import {
  animateCharacterRig,
  buildCharacterRig,
  CharacterRig,
  disposeCharacterRig,
} from './characters';
import {
  AuthoritativeRoundResult,
  RemoteRunnerMotion,
  RoomMember,
  RoomSnapshot,
  RoomSyncSignal,
} from './roomTypes';
import {
  buildLobbyPlazaStage,
  buildShowcaseStage,
  buildStage,
  LobbyPlazaBuildResult,
  PlatformCollider,
  StageBuildResult,
} from './stages';
import {
  checkQuizAnswer,
  cloneDefaultQuizQuestions,
  QuizQuestion,
  sanitizeQuizQuestions,
} from './quizData';
import { calculateQuizAnswerCoins } from './shopCatalog';
import {
  ActiveBuffHud,
  BOT_NAMES,
  buildPlaylist,
  CharacterAppearance,
  COLOR_SWATCHES,
  GamePhase,
  GraphicsQuality,
  isKnockoutMode,
  HatType,
  HudSnapshot,
  LiveRankEntry,
  MatchConfig,
  MinimapCircle,
  MinimapCourseData,
  MinimapRect,
  MinimapRunnerDot,
  ParticipantState,
  PatternType,
  QuizHudState,
  RoundSummary,
  STAGE_MAP,
  StageCategory,
  StageId,
  TEAMS,
  TeamStanding,
  VisorStyle,
} from './types';

interface RunnerEntity {
  state: ParticipantState;
  rig: CharacterRig;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  yaw: number;
  grounded: boolean;
  coyoteTimer: number;
  jumpBufferTimer: number;
  diveTimer: number;
  diveCooldown: number;
  tumbleTimer: number;
  checkpointIdx: number;
  // Power-up buff timers & bonus score
  speedTimer: number;
  jumpTimer: number;
  shieldTimer: number;
  itemBonusScore: number;
  shieldMesh?: THREE.Mesh;
  buffRingMesh?: THREE.Mesh;
  // Remote multiplayer interpolation target
  remoteTargetPos?: THREE.Vector3;
  remoteTargetYaw?: number;
  // AI personality
  aiSkill: number;
  aiLaneOffset: number;
  aiDecisionTimer: number;
  aiTargetX: number;
  aiTargetZ: number;
  aiJumpCooldown: number;
  // Quiz Relay progress
  quizSolvedCount: number;
  quizAiThinkTimer: number;
  quizAiThinking: boolean;
  onWaitingPadId: number | null;
  quizWaypointIdx: number;
  quizLockX?: number;
  quizLockZ?: number;
  spawnX?: number;
  spawnY?: number;
  spawnZ?: number;
}

interface ConfettiPiece {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  rotSpeed: THREE.Vector3;
}

interface ShockwaveFx {
  mesh: THREE.Mesh;
  age: number;
  maxAge: number;
}

export interface EngineCallbacks {
  onHudUpdate: (snapshot: HudSnapshot) => void;
  onRoundComplete: (summary: RoundSummary) => void;
  onMatchComplete: (summary: RoundSummary) => void;
  onPhaseChange: (phase: GamePhase) => void;
  onLocalMotion?: (motion: Omit<RemoteRunnerMotion, 'clientId'>) => void;
  onSyncSignal?: (signal: RoomSyncSignal) => void;
  onQuizCoinsEarned?: (coins: number, streak: number) => void;
  onWebglContextLost?: () => void;
}

// Reusable scratch vectors to avoid per-frame GC allocations
const _camTargetPos = new THREE.Vector3();
const _camLookTarget = new THREE.Vector3();
const _moveDir = new THREE.Vector3();
const _dummy = new THREE.Object3D();
const _whiteColor = new THREE.Color(0xffffff);
const _warnColor = new THREE.Color(0xfef08a);

function detectSoftwareGl(): boolean {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

function createSeededRng(seed: number): () => number {
  let a = (seed >>> 0) || 1;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function randomBotAppearance(seed: number): CharacterAppearance {
  const patterns: PatternType[] = ['solid', 'twotone', 'stripe', 'star'];
  const visors: VisorStyle[] = ['classic', 'happy', 'cool', 'wink'];
  const hats: HatType[] = ['none', 'none', 'cap', 'antenna', 'halo', 'horns', 'crown'];
  return {
    bodyColor: COLOR_SWATCHES[seed % COLOR_SWATCHES.length].hex,
    pattern: patterns[seed % patterns.length],
    patternColor: COLOR_SWATCHES[(seed + 3) % COLOR_SWATCHES.length].hex,
    visorStyle: visors[seed % visors.length],
    hatType: hats[seed % hats.length],
  };
}

export class TumbleGameEngine {
  private container: HTMLElement;
  private callbacks: EngineCallbacks;
  private isSoftwareGl: boolean;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private ambientLight: THREE.AmbientLight;
  private hemiLight: THREE.HemisphereLight;
  private keyLight: THREE.DirectionalLight;
  private rimLight: THREE.DirectionalLight;
  private envTexture: THREE.Texture | null = null;
  private graphicsQuality: GraphicsQuality = 'high';
  private gpuMaxAnisotropy: number;
  private maxAnisotropy: number;
  private hudSyncIntervalSec = 0.1;
  private confettiCount = 65;
  private targetFrameIntervalMs = 0;
  private baseFog = { color: 0xbae6fd, near: 58, far: 210 };
  private introDurationSec = 4.6;
  private introTourCamCurve: THREE.CatmullRomCurve3 | null = null;
  private introTourLookCurve: THREE.CatmullRomCurve3 | null = null;
  private minimapCourse: MinimapCourseData | null = null;

  private frameId = 0;
  private disposed = false;
  private lastTimeMs = 0;
  private elapsed = 0;
  private hudSyncTimer = 0;

  // Stage & showcase containers
  private activeStage: StageBuildResult | null = null;
  private lobbyPlaza: LobbyPlazaBuildResult | null = null;
  private showcaseStage: { group: THREE.Group; dispose: () => void } | null = null;
  private runnersGroup = new THREE.Group();
  private fxGroup = new THREE.Group();
  private confetti: ConfettiPiece[] = [];
  private shockwaves: ShockwaveFx[] = [];
  private wardrobePreviewActive = false;
  private wardrobePreviewProfile: { appearance: CharacterAppearance; name: string } | null = null;

  // Podium showcase rigs
  private lobbyBuddyRigs: { rig: CharacterRig; baseX: number; baseZ: number; phase: number }[] = [];
  private plazaRunnerMeta = new Map<string, string>();

  // Tournament & round state
  private phase: GamePhase = 'lobby';
  private config: MatchConfig | null = null;
  private playlist: StageId[] = [];
  private currentRoundIdx = 0;
  private participants: ParticipantState[] = [];
  private runners: RunnerEntity[] = [];
  private eliminatedTeams = new Set<number>();

  // Classroom multiplayer & spectator state
  private isClassroomRoom = false;
  private isRoomHost = false;
  private myClientId = '';
  private matchSeed = 1;
  private isSpectator = false;
  private spectateTargetId = 'overview';
  private motionEmitTimer = 0;
  private waitingForHostResult = false;
  private hostResultWaitElapsed = 0;
  private hostFinishGraceTimer = 0;
  private lobbyMembersCache: RoomMember[] = [];
  private lobbyMyClientId: string | null = null;
  private rng: () => number = Math.random;

  private playerAppearance: CharacterAppearance;
  private playerDisplayName = '플레이어';

  // Round timers & counters
  private phaseTimer = 0;
  private roundTimeLeft = 60;
  private roundElapsed = 0;
  private lastCountdownBeep = 4;
  private qualifyQuota = 10;
  private qualifiedCount = 0;
  private statusBanner: string | null = null;
  private statusBannerTimer = 0;
  private roundBestRaceMs: number | null = null;

  // Quiz Relay 10-stage state
  private quizQuestions: QuizQuestion[] = cloneDefaultQuizQuestions();
  private quizSectionIdx = 0;
  private quizSubPhase: 'align_countdown' | 'running' = 'running';
  private quizAlignTimer = 0;
  private quizLastAlignBeep = 4;
  private quizSectionTimeLimitSec = 45;
  private quizSectionTimeLeft = 45;
  private quizSectionPassCount = 0;
  private quizWrongAttempts = 0;
  private quizOneShotStreak = 0;
  private quizSessionCoins = 0;
  private quizPromptActive = false;
  private quizAllReadyTimer = 0;

  // Host-authoritative synchronized start barriers (eliminates classroom false starts)
  private waitingForHostGo = false;
  private hostGoWaitElapsed = 0;
  private waitingForHostQuizAdvance = false;
  private hostQuizAdvanceWaitElapsed = 0;
  private waitingForHostQuizGo = false;
  private hostQuizGoWaitElapsed = 0;

  // Camera state
  private camYaw = 0;
  private camPitch = 0.34;
  private isDraggingCamera = false;
  private lastPointerX = 0;

  // Input state
  private keys = new Set<string>();
  private touchMoveX = 0;
  private touchMoveZ = 0;

  constructor(
    container: HTMLElement,
    initialAppearance: CharacterAppearance,
    displayName: string,
    callbacks: EngineCallbacks,
    initialQuality: GraphicsQuality = 'high'
  ) {
    this.container = container;
    this.playerAppearance = { ...initialAppearance };
    this.playerDisplayName = displayName;
    this.callbacks = callbacks;
    this.isSoftwareGl = detectSoftwareGl();
    this.graphicsQuality = initialQuality;

    // Renderer
    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl && initialQuality !== 'low',
      powerPreference: initialQuality === 'low' ? 'low-power' : 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.setSize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight);
    this.gpuMaxAnisotropy = Math.max(1, this.renderer.capabilities.getMaxAnisotropy());
    this.maxAnisotropy = Math.min(8, this.gpuMaxAnisotropy);
    container.appendChild(this.renderer.domElement);

    // Scene + PBR Studio Environment
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x7dd3fc);
    this.scene.fog = new THREE.Fog(0xbae6fd, 55, 190);

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.envTexture = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    // Camera
    const aspect = (container.clientWidth || window.innerWidth) / Math.max(1, container.clientHeight || window.innerHeight);
    this.camera = new THREE.PerspectiveCamera(56, aspect, 0.1, 320);
    this.camera.position.set(0, 4.5, 10);

    // Balanced Warm Key + Cool Hemisphere Fill + Rim Light + Low-Spec Ambient Fill
    this.ambientLight = new THREE.AmbientLight(0xffffff, 0);
    this.scene.add(this.ambientLight);

    this.hemiLight = new THREE.HemisphereLight(0xe0f2fe, 0x94a3b8, 0.85);
    this.hemiLight.position.set(0, 60, 0);
    this.scene.add(this.hemiLight);

    this.keyLight = new THREE.DirectionalLight(0xfffbeb, 1.45);
    this.keyLight.position.set(28, 52, 26);
    this.keyLight.castShadow = !this.isSoftwareGl;
    this.keyLight.shadow.mapSize.set(1024, 1024);
    const d = 42;
    this.keyLight.shadow.camera.left = -d;
    this.keyLight.shadow.camera.right = d;
    this.keyLight.shadow.camera.top = d;
    this.keyLight.shadow.camera.bottom = -d;
    this.keyLight.shadow.camera.near = 5;
    this.keyLight.shadow.camera.far = 140;
    this.keyLight.shadow.bias = -0.0005;
    this.keyLight.shadow.normalBias = 0.025;
    this.scene.add(this.keyLight);
    this.scene.add(this.keyLight.target);

    this.rimLight = new THREE.DirectionalLight(0x93c5fd, 0.55);
    this.rimLight.position.set(-24, 18, -32);
    this.scene.add(this.rimLight);

    this.scene.add(this.runnersGroup);
    this.scene.add(this.fxGroup);

    this.applyGraphicsQuality(initialQuality, false);
    this.setupListeners();
    this.enterLobby();

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.lastTimeMs = performance.now();
    this.scheduleNextTick();
  }

  private shadowsEnabled(): boolean {
    return !this.isSoftwareGl && this.graphicsQuality !== 'low';
  }

  private getOrCreateLowMaterial(mat: THREE.Material): THREE.Material {
    if (mat.userData?.__keepMat) return mat;
    if (
      !(mat instanceof THREE.MeshStandardMaterial) &&
      !(mat instanceof THREE.MeshPhysicalMaterial)
    ) {
      return mat;
    }
    if (mat.userData.__lowMat instanceof THREE.MeshLambertMaterial) {
      return mat.userData.__lowMat;
    }
    const lowMat = new THREE.MeshLambertMaterial({
      color: mat.color.clone(),
      map: mat.map,
      emissive: mat.emissive.clone(),
      emissiveIntensity: mat.emissiveIntensity,
      transparent: mat.transparent,
      opacity: mat.opacity,
      side: mat.side,
      alphaTest: mat.alphaTest,
      vertexColors: mat.vertexColors,
      depthWrite: mat.depthWrite,
      polygonOffset: mat.polygonOffset,
      polygonOffsetFactor: mat.polygonOffsetFactor,
      polygonOffsetUnits: mat.polygonOffsetUnits,
    });
    lowMat.userData.__isGeneratedLowMat = true;
    mat.userData.__lowMat = lowMat;
    return lowMat;
  }

  private disposeLowMaterialsInTree(root: THREE.Object3D): void {
    const disposed = new Set<THREE.Material>();
    root.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (!mesh.isMesh) return;
      const hiMat = mesh.userData.__hiMat as THREE.Material | THREE.Material[] | undefined;
      if (hiMat) {
        mesh.material = hiMat;
        delete mesh.userData.__hiMat;
      }
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (const m of mats) {
        const cached = m?.userData?.__lowMat as THREE.Material | undefined;
        if (cached && !disposed.has(cached)) {
          cached.dispose();
          disposed.add(cached);
          delete m.userData.__lowMat;
        }
      }
    });
  }

  private applyQualityToObjectTree(root: THREE.Object3D): void {
    const isLow = this.graphicsQuality === 'low';
    const shadows = this.shadowsEnabled();
    root.traverse((obj) => {
      if (obj.userData?.isDecor) {
        obj.visible = !isLow;
      }
      const mesh = obj as THREE.Mesh;
      if (!mesh.isMesh || !mesh.material) return;
      if (mesh.parent === this.runnersGroup || this.isDescendantOf(mesh, this.runnersGroup)) {
        mesh.castShadow = shadows;
      }
      if (isLow) {
        if (!mesh.userData.__hiMat) {
          mesh.userData.__hiMat = mesh.material;
        }
        const src = mesh.userData.__hiMat as THREE.Material | THREE.Material[];
        mesh.material = Array.isArray(src)
          ? src.map((m) => this.getOrCreateLowMaterial(m))
          : this.getOrCreateLowMaterial(src);
      } else if (mesh.userData.__hiMat) {
        mesh.material = mesh.userData.__hiMat as THREE.Material | THREE.Material[];
      }
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (const mat of mats) {
        mat.needsUpdate = true;
      }
    });
  }

  private isDescendantOf(node: THREE.Object3D, ancestor: THREE.Object3D): boolean {
    let cur = node.parent;
    while (cur) {
      if (cur === ancestor) return true;
      cur = cur.parent;
    }
    return false;
  }

  private applySceneFog(color: number, near: number, far: number): void {
    this.baseFog = { color, near, far };
    const scale =
      this.graphicsQuality === 'low' ? 0.78 : this.graphicsQuality === 'medium' ? 0.92 : 1.0;
    this.scene.fog = new THREE.Fog(color, near * scale, far * scale);
  }

  public setGraphicsQuality(quality: GraphicsQuality): void {
    if (this.disposed) return;
    this.applyGraphicsQuality(quality, true);
  }

  private applyGraphicsQuality(quality: GraphicsQuality, refreshScene: boolean): void {
    this.graphicsQuality = quality;
    const dpr = window.devicePixelRatio || 1;
    const shadows = !this.isSoftwareGl && quality !== 'low';

    if (quality === 'low') {
      // True Chromebook low-spec mode: 58% resolution, Lambert shaders, no shadows/IBL/decor, 30 FPS pacing, bright vivid colors
      this.renderer.setPixelRatio(Math.min(dpr, 0.58));
      this.renderer.shadowMap.enabled = false;
      this.keyLight.castShadow = false;
      if (this.keyLight.shadow.map) {
        this.keyLight.shadow.map.dispose();
        this.keyLight.shadow.map = null;
      }
      this.scene.environment = null;
      this.ambientLight.intensity = 0.62;
      this.hemiLight.intensity = 0.96;
      this.keyLight.intensity = 1.12;
      this.rimLight.visible = false;
      this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
      this.renderer.toneMappingExposure = 1.08;
      this.camera.far = this.phase === 'intro' ? 250 : 165;
      this.maxAnisotropy = 1;
      this.hudSyncIntervalSec = 0.2;
      this.confettiCount = 16;
      this.targetFrameIntervalMs = 32;
    } else if (quality === 'medium') {
      this.renderer.setPixelRatio(Math.min(dpr, 1.0));
      this.renderer.shadowMap.enabled = shadows;
      this.renderer.shadowMap.type = THREE.BasicShadowMap;
      this.keyLight.castShadow = shadows;
      if (this.keyLight.shadow.mapSize.x !== 512) {
        this.keyLight.shadow.map?.dispose();
        this.keyLight.shadow.map = null;
        this.keyLight.shadow.mapSize.set(512, 512);
      }
      this.scene.environment = this.envTexture;
      this.ambientLight.intensity = 0;
      this.hemiLight.intensity = 0.85;
      this.keyLight.intensity = 1.45;
      this.rimLight.visible = true;
      this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
      this.renderer.toneMappingExposure = 1.08;
      this.camera.far = 250;
      this.maxAnisotropy = Math.min(4, this.gpuMaxAnisotropy);
      this.hudSyncIntervalSec = 0.14;
      this.confettiCount = 36;
      this.targetFrameIntervalMs = 0;
    } else {
      this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(dpr, 2));
      this.renderer.shadowMap.enabled = shadows;
      this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      this.keyLight.castShadow = shadows;
      if (this.keyLight.shadow.mapSize.x !== 1024) {
        this.keyLight.shadow.map?.dispose();
        this.keyLight.shadow.map = null;
        this.keyLight.shadow.mapSize.set(1024, 1024);
      }
      this.scene.environment = this.envTexture;
      this.ambientLight.intensity = 0;
      this.hemiLight.intensity = 0.85;
      this.keyLight.intensity = 1.45;
      this.rimLight.visible = true;
      this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
      this.renderer.toneMappingExposure = 1.08;
      this.camera.far = 320;
      this.maxAnisotropy = Math.min(8, this.gpuMaxAnisotropy);
      this.hudSyncIntervalSec = 0.1;
      this.confettiCount = 65;
      this.targetFrameIntervalMs = 0;
    }

    this.camera.updateProjectionMatrix();
    this.applySceneFog(this.baseFog.color, this.baseFog.near, this.baseFog.far);

    const w = this.container.clientWidth || window.innerWidth;
    const h = Math.max(1, this.container.clientHeight || window.innerHeight);
    this.renderer.setSize(w, h);
    this.renderer.shadowMap.needsUpdate = true;

    if (refreshScene) {
      this.applyQualityToObjectTree(this.scene);
    }
  }

  private setupListeners(): void {
    window.addEventListener('resize', this.handleResize);
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);

    const dom = this.renderer.domElement;
    dom.addEventListener('pointerdown', this.handlePointerDown);
    window.addEventListener('pointermove', this.handlePointerMove);
    window.addEventListener('pointerup', this.handlePointerUp);
    dom.addEventListener('webglcontextlost', this.handleContextLost);
    dom.addEventListener('webglcontextrestored', this.handleContextRestored);
  }

  private handleContextLost = (e: Event): void => {
    e.preventDefault();
    this.callbacks.onWebglContextLost?.();
  };

  private handleContextRestored = (): void => {
    this.renderer.setSize(
      this.container.clientWidth || window.innerWidth,
      this.container.clientHeight || window.innerHeight
    );
  };

  private handleResize = (): void => {
    if (this.disposed) return;
    const w = this.container.clientWidth || window.innerWidth;
    const h = Math.max(1, this.container.clientHeight || window.innerHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  };

  private handleKeyDown = (e: KeyboardEvent): void => {
    const tag = (e.target as HTMLElement)?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
    soundEngine.unlock();
    const code = e.code;
    if (code === 'Tab' && this.canSpectateNow()) {
      e.preventDefault();
      this.cycleSpectateTarget(e.shiftKey ? -1 : 1);
      return;
    }
    this.keys.add(code);
    const canControl =
      this.phase === 'playing' || (this.phase === 'lobby' && !this.wardrobePreviewActive);
    if (canControl) {
      if (code === 'Space') {
        e.preventDefault();
        this.triggerPlayerJump();
      } else if (code === 'ShiftLeft' || code === 'ShiftRight' || code === 'KeyF') {
        this.triggerPlayerDive();
      }
    }
  };

  private handleKeyUp = (e: KeyboardEvent): void => {
    this.keys.delete(e.code);
  };

  private handlePointerDown = (e: PointerEvent): void => {
    soundEngine.unlock();
    this.isDraggingCamera = true;
    this.lastPointerX = e.clientX;
  };

  private handlePointerMove = (e: PointerEvent): void => {
    if (!this.isDraggingCamera) return;
    const dx = e.clientX - this.lastPointerX;
    this.lastPointerX = e.clientX;
    this.camYaw -= dx * 0.0055;
  };

  private handlePointerUp = (): void => {
    this.isDraggingCamera = false;
  };

  public setTouchInput(x: number, z: number): void {
    this.touchMoveX = x;
    this.touchMoveZ = z;
  }

  public setWardrobePreview(active: boolean): void {
    this.wardrobePreviewActive = active;
    if (!active && this.wardrobePreviewProfile) {
      this.wardrobePreviewProfile = null;
      if (this.phase === 'lobby') {
        this.syncPlazaRunners();
      }
    }
  }

  public setWardrobePreviewProfile(
    appearance: CharacterAppearance | null,
    displayName?: string
  ): void {
    if (!appearance) {
      if (!this.wardrobePreviewProfile) return;
      this.wardrobePreviewProfile = null;
    } else {
      this.wardrobePreviewProfile = {
        appearance: { ...appearance },
        name: (displayName ?? '').trim() || this.playerDisplayName,
      };
    }
    if (this.phase === 'lobby') {
      this.syncPlazaRunners();
    }
  }

  public triggerPlayerJump(): void {
    const player = this.runners.find((r) => r.state.isPlayer);
    const quizAlignLocked =
      this.activeStage?.stageId === 'quiz_relay' && this.quizSubPhase === 'align_countdown';
    const canJump =
      (this.phase === 'playing' && !quizAlignLocked) ||
      (this.phase === 'lobby' && !this.wardrobePreviewActive);
    if (player && canJump && !player.state.eliminated && !player.state.finished) {
      player.jumpBufferTimer = 0.14;
    }
  }

  public triggerPlayerDive(): void {
    const player = this.runners.find((r) => r.state.isPlayer);
    const quizAlignLocked =
      this.activeStage?.stageId === 'quiz_relay' && this.quizSubPhase === 'align_countdown';
    const canDive =
      (this.phase === 'playing' && !quizAlignLocked) ||
      (this.phase === 'lobby' && !this.wardrobePreviewActive);
    if (
      player &&
      canDive &&
      !player.state.eliminated &&
      !player.state.finished &&
      player.diveCooldown <= 0 &&
      player.tumbleTimer <= 0
    ) {
      this.performDive(player);
    }
  }

  public updatePlayerProfile(appearance: CharacterAppearance, displayName: string): void {
    this.playerAppearance = { ...appearance };
    this.playerDisplayName = displayName || '플레이어';
    if (this.lobbyMyClientId) {
      const selfMember = this.lobbyMembersCache.find((m) => m.clientId === this.lobbyMyClientId);
      if (selfMember) {
        selfMember.appearance = { ...appearance };
        selfMember.nickname = this.playerDisplayName;
      }
    }
    if (this.phase === 'lobby') {
      this.syncPlazaRunners();
    }
  }

  public syncLobbyMembers(members: RoomMember[], myClientId: string | null): void {
    this.lobbyMembersCache = members.map((m) => ({
      ...m,
      appearance: { ...m.appearance },
    }));
    this.lobbyMyClientId = myClientId;
    if (this.phase === 'lobby') {
      this.syncPlazaRunners();
    }
  }

  private clearLobbyRigs(): void {
    for (const b of this.lobbyBuddyRigs) {
      this.runnersGroup.remove(b.rig.root);
      disposeCharacterRig(b.rig);
    }
    this.lobbyBuddyRigs = [];
  }

  private clearActiveWorld(): void {
    if (this.activeStage) {
      this.disposeLowMaterialsInTree(this.activeStage.group);
      this.scene.remove(this.activeStage.group);
      this.activeStage.dispose();
      this.activeStage = null;
    }
    if (this.lobbyPlaza) {
      this.disposeLowMaterialsInTree(this.lobbyPlaza.group);
      this.scene.remove(this.lobbyPlaza.group);
      this.lobbyPlaza.dispose();
      this.lobbyPlaza = null;
    }
    if (this.showcaseStage) {
      this.disposeLowMaterialsInTree(this.showcaseStage.group);
      this.scene.remove(this.showcaseStage.group);
      this.showcaseStage.dispose();
      this.showcaseStage = null;
    }
    this.disposeLowMaterialsInTree(this.runnersGroup);
    for (const r of this.runners) {
      disposeCharacterRig(r.rig);
    }
    this.clearLobbyRigs();
    this.plazaRunnerMeta.clear();
    while (this.runnersGroup.children.length > 0) {
      this.runnersGroup.remove(this.runnersGroup.children[0]);
    }
    while (this.fxGroup.children.length > 0) {
      const child = this.fxGroup.children[0];
      this.fxGroup.remove(child);
      if (child instanceof THREE.Mesh) {
        child.geometry.dispose();
        if (Array.isArray(child.material)) child.material.forEach((m) => m.dispose());
        else child.material.dispose();
      }
    }
    this.confetti = [];
    this.shockwaves = [];
    this.runners = [];
    this.introTourCamCurve = null;
    this.introTourLookCurve = null;
    this.minimapCourse = null;
  }

  public enterLobby(): void {
    this.clearActiveWorld();
    this.isClassroomRoom = false;
    this.isRoomHost = false;
    this.isSpectator = false;
    this.waitingForHostResult = false;
    this.hostResultWaitElapsed = 0;
    this.hostFinishGraceTimer = 0;
    this.spectateTargetId = 'overview';
    this.camYaw = 0;
    this.phase = 'lobby';
    this.callbacks.onPhaseChange('lobby');
    soundEngine.setBgmTrack('lobby');

    this.scene.background = new THREE.Color(0x60a5fa);
    this.applySceneFog(0xbae6fd, 58, 210);

    this.lobbyPlaza = buildLobbyPlazaStage(this.maxAnisotropy);
    this.scene.add(this.lobbyPlaza.group);

    this.syncPlazaRunners();
    this.applyQualityToObjectTree(this.scene);

    this.camera.position.set(0, 6.2, 14.5);
    this.camera.lookAt(0, 1.5, 0);
    this.emitHud();
  }

  private syncPlazaRunners(): void {
    if (!this.lobbyPlaza || this.phase !== 'lobby') return;

    interface PlazaSpec {
      id: string;
      name: string;
      roleLabel?: string;
      isPlayer: boolean;
      isRemote: boolean;
      appearance: CharacterAppearance;
    }

    const desired: PlazaSpec[] = [];
    const preview = this.wardrobePreviewProfile;
    if (this.lobbyMembersCache.length > 0) {
      const selfMember = this.lobbyMembersCache.find((m) => m.clientId === this.lobbyMyClientId);
      if (selfMember) {
        desired.push({
          id: selfMember.clientId,
          name: preview ? preview.name : selfMember.nickname,
          roleLabel: selfMember.role === 'teacher' ? '교사' : undefined,
          isPlayer: true,
          isRemote: false,
          appearance: preview ? { ...preview.appearance } : { ...selfMember.appearance },
        });
      } else {
        desired.push({
          id: 'local_plaza_player',
          name: preview ? preview.name : this.playerDisplayName,
          isPlayer: true,
          isRemote: false,
          appearance: preview ? { ...preview.appearance } : { ...this.playerAppearance },
        });
      }
      const others = this.lobbyMembersCache
        .filter((m) => m.clientId !== this.lobbyMyClientId)
        .slice(0, 19);
      others.forEach((m) => {
        desired.push({
          id: m.clientId,
          name: m.nickname,
          roleLabel: m.role === 'teacher' ? '교사' : undefined,
          isPlayer: false,
          isRemote: true,
          appearance: { ...m.appearance },
        });
      });
    } else {
      desired.push({
        id: 'local_plaza_player',
        name: preview ? preview.name : this.playerDisplayName,
        isPlayer: true,
        isRemote: false,
        appearance: preview ? { ...preview.appearance } : { ...this.playerAppearance },
      });
      for (let i = 0; i < 5; i++) {
        desired.push({
          id: `plaza_bot_${i}`,
          name: BOT_NAMES[i] || `러너 ${i + 1}`,
          isPlayer: false,
          isRemote: false,
          appearance: randomBotAppearance(i + 2),
        });
      }
    }

    const existingMap = new Map(this.runners.map((r) => [r.state.id, r]));
    const nextRunners: RunnerEntity[] = [];
    const desiredIds = new Set(desired.map((d) => d.id));

    // Remove runners no longer in the plaza
    for (const r of this.runners) {
      if (!desiredIds.has(r.state.id)) {
        this.runnersGroup.remove(r.rig.root);
        disposeCharacterRig(r.rig);
        this.plazaRunnerMeta.delete(r.state.id);
      }
    }

    desired.forEach((spec, idx) => {
      const appearanceSig = JSON.stringify({
        n: spec.name,
        r: spec.roleLabel || '',
        a: spec.appearance,
        p: spec.isPlayer,
      });
      const existing = existingMap.get(spec.id);
      if (existing) {
        const prevSig = this.plazaRunnerMeta.get(spec.id);
        if (prevSig !== appearanceSig) {
          this.disposeLowMaterialsInTree(existing.rig.root);
          this.runnersGroup.remove(existing.rig.root);
          disposeCharacterRig(existing.rig);
          const newRig = buildCharacterRig(spec.appearance, {
            isPlayer: spec.isPlayer,
            maxAnisotropy: this.maxAnisotropy,
            castShadow: this.shadowsEnabled(),
            displayName: spec.name,
            roleLabel: spec.roleLabel,
          });
          newRig.root.position.copy(existing.pos);
          newRig.root.rotation.y = existing.yaw;
          this.runnersGroup.add(newRig.root);
          existing.rig = newRig;
          existing.state.name = spec.name;
          existing.state.appearance = { ...spec.appearance };
          existing.state.isPlayer = spec.isPlayer;
          existing.state.isRemote = spec.isRemote;
          this.plazaRunnerMeta.set(spec.id, appearanceSig);
        }
        nextRunners.push(existing);
      } else {
        const spawn =
          this.lobbyPlaza!.spawnPoints[idx % this.lobbyPlaza!.spawnPoints.length];
        const rig = buildCharacterRig(spec.appearance, {
          isPlayer: spec.isPlayer,
          maxAnisotropy: this.maxAnisotropy,
          castShadow: this.shadowsEnabled(),
          displayName: spec.name,
          roleLabel: spec.roleLabel,
        });
        const initYaw = spec.isPlayer ? Math.PI : Math.atan2(-spawn.x, -spawn.z);
        rig.root.position.copy(spawn);
        rig.root.rotation.y = initYaw;
        this.runnersGroup.add(rig.root);
        this.plazaRunnerMeta.set(spec.id, appearanceSig);

        nextRunners.push({
          state: {
            id: spec.id,
            name: spec.name,
            isPlayer: spec.isPlayer,
            isRemote: spec.isRemote,
            teamId: null,
            appearance: { ...spec.appearance },
            eliminated: false,
            cumulativeScore: 0,
            roundScore: 0,
            finished: false,
            finishTimeMs: null,
            survivedSec: 0,
            ringsCollected: 0,
            grabbedCrown: false,
            roundRank: idx + 1,
          },
          rig,
          pos: spawn.clone(),
          vel: new THREE.Vector3(),
          yaw: initYaw,
          grounded: true,
          coyoteTimer: 0,
          jumpBufferTimer: 0,
          diveTimer: 0,
          diveCooldown: 0,
          tumbleTimer: 0,
          checkpointIdx: 0,
          speedTimer: 0,
          jumpTimer: 0,
          shieldTimer: 0,
          itemBonusScore: 0,
          aiSkill: 0.8,
          aiLaneOffset: 0,
          aiDecisionTimer: 0.6 + idx * 0.35,
          aiTargetX: (idx % 2 === 0 ? -1 : 1) * 8,
          aiTargetZ: -4 + (idx % 3) * 4,
          aiJumpCooldown: 0.8,
          quizSolvedCount: 0,
          quizAiThinkTimer: 0,
          quizAiThinking: false,
          onWaitingPadId: null,
          quizWaypointIdx: 0,
        });
      }
    });

    this.runners = nextRunners;
    this.applyQualityToObjectTree(this.runnersGroup);
  }

  public startTournament(config: MatchConfig): void {
    soundEngine.unlock();
    this.isClassroomRoom = false;
    this.isRoomHost = false;
    this.isSpectator = false;
    this.spectateTargetId = 'overview';
    this.matchSeed = Math.floor(Math.random() * 1_000_000) + 1;
    const safeTeamCount = Math.max(2, Math.min(TEAMS.length, Math.trunc(config.teamCount || 2)));
    this.config = {
      ...config,
      teamCount: safeTeamCount,
      selectedStages: [...config.selectedStages],
      quizQuestions: sanitizeQuizQuestions(config.quizQuestions),
      quizItemsEnabled: config.quizItemsEnabled !== false,
      quizTimeLimitSec: Math.max(10, Math.min(60, Math.trunc(config.quizTimeLimitSec || 45))),
    };
    this.playlist = buildPlaylist(this.config);
    this.currentRoundIdx = 0;
    this.eliminatedTeams.clear();

    // Create 16 participants (Player + 15 Bots)
    const totalCount = 16;
    const shuffledNames = [...BOT_NAMES].sort(() => Math.random() - 0.5);
    const shuffledTeamSlots = Array.from({ length: totalCount }, (_, i) => i % safeTeamCount).sort(
      () => Math.random() - 0.5
    );
    this.participants = [];

    for (let i = 0; i < totalCount; i++) {
      const isPlayer = i === 0;
      const teamId =
        this.config.mode === 'team_cumulative' ? shuffledTeamSlots[i] : null;
      this.participants.push({
        id: isPlayer ? 'player' : `bot_${i}`,
        name: isPlayer ? this.playerDisplayName : shuffledNames[i - 1] || `봇 ${i}`,
        isPlayer,
        isRemote: false,
        teamId,
        appearance: isPlayer ? { ...this.playerAppearance } : randomBotAppearance(i + Math.floor(Math.random() * 5)),
        eliminated: false,
        cumulativeScore: 0,
        roundScore: 0,
        finished: false,
        finishTimeMs: null,
        survivedSec: 0,
        ringsCollected: 0,
        grabbedCrown: false,
        roundRank: i + 1,
      });
    }

    this.startRound(0);
  }

  public startRoomTournament(room: RoomSnapshot, myClientId: string): void {
    soundEngine.unlock();
    // Release focus from any lobby nickname/code inputs so WASD/Arrows/Space work immediately
    if (typeof document !== 'undefined' && document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    this.keys.clear();
    this.isClassroomRoom = true;
    this.isRoomHost = Boolean(myClientId && room.hostClientId === myClientId);
    this.myClientId = myClientId;
    this.matchSeed = room.matchSeed || 1;
    const myMember = room.members.find((m) => m.clientId === myClientId);
    this.isSpectator = Boolean(
      (this.isRoomHost || myMember?.role === 'teacher') &&
        room.settings.teacherMode === 'spectator'
    );
    this.spectateTargetId = 'overview';
    const safeTeamCount = Math.max(
      2,
      Math.min(TEAMS.length, Math.trunc(room.settings.teamCount || 2))
    );
    this.config = {
      mode: room.settings.mode,
      roundCount: room.settings.roundCount,
      stagePickMode: room.settings.stagePickMode,
      selectedStages: [...room.settings.selectedStages],
      teamCount: safeTeamCount,
      teamElimination: room.settings.teamElimination,
      quizQuestions: sanitizeQuizQuestions(room.settings.quizQuestions),
      quizItemsEnabled: room.settings.quizItemsEnabled !== false,
      quizTimeLimitSec: Math.max(10, Math.min(60, Math.trunc(room.settings.quizTimeLimitSec || 45))),
    };
    this.playlist = room.playlist.length > 0 ? [...room.playlist] : buildPlaylist(this.config);
    this.currentRoundIdx = room.currentRoundIdx;
    this.eliminatedTeams.clear();
    this.participants = [];

    const activeHumans = room.members.filter(
      (m) => m.role === 'student' || room.settings.teacherMode === 'player'
    );

    activeHumans.forEach((m, idx) => {
      const isLocal = !this.isSpectator && Boolean(myClientId && m.clientId === myClientId);
      const teamId =
        this.config!.mode === 'team_cumulative'
          ? m.teamId !== null
            ? m.teamId % this.config!.teamCount
            : idx % this.config!.teamCount
          : null;
      this.participants.push({
        id: m.clientId,
        name: m.nickname,
        isPlayer: isLocal,
        isRemote: !isLocal,
        teamId,
        appearance: { ...m.appearance },
        eliminated: false,
        cumulativeScore: 0,
        roundScore: 0,
        finished: false,
        finishTimeMs: null,
        survivedSec: 0,
        ringsCollected: 0,
        grabbedCrown: false,
        roundRank: idx + 1,
      });
    });

    // Guarantee non-spectator local player ALWAYS spawns with their own controllable character
    // even if a transient Firestore snapshot missed their member document
    if (!this.isSpectator && !this.participants.some((p) => p.isPlayer)) {
      const fallbackIdx = this.participants.length;
      const fallbackTeamId =
        this.config.mode === 'team_cumulative' ? fallbackIdx % this.config.teamCount : null;
      this.participants.unshift({
        id: myClientId || 'local_player',
        name: myMember?.nickname || this.playerDisplayName || '학생',
        isPlayer: true,
        isRemote: false,
        teamId: fallbackTeamId,
        appearance: myMember ? { ...myMember.appearance } : { ...this.playerAppearance },
        eliminated: false,
        cumulativeScore: 0,
        roundScore: 0,
        finished: false,
        finishTimeMs: null,
        survivedSec: 0,
        ringsCollected: 0,
        grabbedCrown: false,
        roundRank: 1,
      });
    }

    // Add AI bots if enabled, or add demo bots if Teacher started solo in spectator mode with 0 students
    const desiredTotal = room.settings.fillWithBots
      ? Math.max(activeHumans.length, 16)
      : activeHumans.length === 0
      ? 6
      : activeHumans.length;

    const botCount = Math.max(0, desiredTotal - this.participants.length);
    for (let b = 0; b < botCount; b++) {
      const idx = this.participants.length;
      const seed = (room.matchSeed + b * 7) % BOT_NAMES.length;
      const teamId =
        this.config.mode === 'team_cumulative' ? idx % this.config.teamCount : null;
      this.participants.push({
        id: `bot_${b + 1}`,
        name: BOT_NAMES[seed] || `봇 ${b + 1}`,
        isPlayer: false,
        isRemote: false,
        teamId,
        appearance: randomBotAppearance(room.matchSeed + b + 3),
        eliminated: false,
        cumulativeScore: 0,
        roundScore: 0,
        finished: false,
        finishTimeMs: null,
        survivedSec: 0,
        ringsCollected: 0,
        grabbedCrown: false,
        roundRank: idx + 1,
      });
    }

    this.startRound(room.currentRoundIdx);
  }

  public syncRoundFromRoom(roundIdx: number): void {
    if (!this.config) return;
    if (roundIdx >= this.playlist.length) {
      this.enterPodium();
      return;
    }
    this.startRound(roundIdx);
  }

  private canSpectateNow(): boolean {
    if (this.phase !== 'intro' && this.phase !== 'countdown' && this.phase !== 'playing') {
      return false;
    }
    if (this.isSpectator) return true;
    if (this.phase !== 'playing') return false;
    const player = this.runners.find((r) => r.state.isPlayer);
    return Boolean(player && (player.state.finished || player.state.eliminated));
  }

  public setSpectateTarget(targetId: string): void {
    this.spectateTargetId = targetId;
    this.emitHud();
  }

  public cycleSpectateTarget(delta = 1): void {
    const aliveRunners = this.runners.filter((r) => !r.state.eliminated);
    // Stable order: still-racing humans -> still-racing bots -> finished humans -> finished bots
    const ordered = [...aliveRunners].sort((a, b) => {
      const aFin = a.state.finished ? 1 : 0;
      const bFin = b.state.finished ? 1 : 0;
      if (aFin !== bFin) return aFin - bFin;
      const aHuman = a.state.isRemote || a.state.isPlayer ? 0 : 1;
      const bHuman = b.state.isRemote || b.state.isPlayer ? 0 : 1;
      return aHuman - bHuman;
    });
    const ids = ['overview', ...ordered.map((r) => r.state.id)];
    if (ids.length <= 1) return;
    const curIdx = ids.indexOf(this.spectateTargetId);
    const step = delta >= 0 ? 1 : -1;
    const nextIdx =
      curIdx < 0
        ? step > 0
          ? 1 % ids.length
          : ids.length - 1
        : (curIdx + step + ids.length) % ids.length;
    this.spectateTargetId = ids[nextIdx];
    this.emitHud();
  }

  private pickDefaultSpectateTarget(excludeId?: string): string {
    const activePeers = this.runners.filter(
      (r) => !r.state.eliminated && !r.state.finished && r.state.id !== excludeId
    );
    const activeHuman = activePeers.find((r) => r.state.isRemote);
    if (activeHuman) return activeHuman.state.id;
    if (activePeers.length > 0) return activePeers[0].state.id;
    return 'overview';
  }

  private computeQuizSpeedBonus(remainingSec: number, limitSec: number): number {
    const ratio = Math.max(0, Math.min(1, remainingSec / Math.max(1, limitSec)));
    return Math.round(ratio * 100);
  }

  public removeDisconnectedParticipant(clientId: string): void {
    const runner = this.runners.find((r) => r.state.id === clientId && r.state.isRemote);
    if (runner) {
      runner.state.eliminated = true;
      runner.rig.root.visible = false;
    }
    const part = this.participants.find((p) => p.id === clientId);
    if (part) {
      part.eliminated = true;
    }
    this.emitHud();
  }

  public applyHostSyncSignal(signal: RoomSyncSignal): void {
    if (!this.isClassroomRoom || this.isRoomHost) return;
    if (signal.roundIdx !== this.currentRoundIdx) return;

    if (signal.kind === 'round_go') {
      if (this.phase === 'intro' || this.phase === 'countdown') {
        this.waitingForHostGo = false;
        this.hostGoWaitElapsed = 0;
        this.enterPlayingPhase();
      }
      return;
    }

    if (this.activeStage?.stageId !== 'quiz_relay') return;

    if (signal.kind === 'quiz_section_advance') {
      if (this.phase === 'playing' && signal.sectionIdx > this.quizSectionIdx) {
        this.waitingForHostQuizAdvance = false;
        this.hostQuizAdvanceWaitElapsed = 0;
        this.quizAllReadyTimer = 0;
        this.quizPromptActive = false;
        this.beginQuizSection(signal.sectionIdx, false);
      }
      return;
    }

    if (signal.kind === 'quiz_section_go') {
      if (
        this.phase === 'playing' &&
        signal.sectionIdx === this.quizSectionIdx &&
        this.quizSubPhase === 'align_countdown'
      ) {
        this.waitingForHostQuizGo = false;
        this.hostQuizGoWaitElapsed = 0;
        this.releaseQuizSectionStart();
      }
    }
  }

  public applyRemoteMotions(motions: RemoteRunnerMotion[]): void {
    if (this.phase !== 'playing' && this.phase !== 'lobby') return;
    const isLobbyPhase = this.phase === 'lobby';
    const isQuizCountdown =
      !isLobbyPhase &&
      this.activeStage?.stageId === 'quiz_relay' &&
      this.quizSubPhase === 'align_countdown';
    for (const m of motions) {
      const runner = this.runners.find((r) => r.state.isRemote && r.state.id === m.clientId);
      if (!runner) continue;
      // Ignore uninitialized (0,0,0) resting coords in lobby so newly joined peers stay spread at spawn points until they move
      if (
        isLobbyPhase &&
        !runner.remoteTargetPos &&
        m.x === 0 &&
        m.y === 0 &&
        m.z === 0 &&
        m.vx === 0 &&
        m.vz === 0 &&
        m.yaw === 0
      ) {
        continue;
      }
      if (!isQuizCountdown) {
        if (!runner.remoteTargetPos) {
          runner.remoteTargetPos = new THREE.Vector3(m.x, m.y, m.z);
        } else {
          runner.remoteTargetPos.set(m.x, m.y, m.z);
        }
        runner.remoteTargetYaw = m.yaw;
        runner.vel.set(m.vx, 0, m.vz);
        runner.grounded = m.grounded;
        runner.diveTimer = m.diving ? 0.25 : 0;
        runner.tumbleTimer = m.tumbling ? 0.25 : 0;
      }

      if (isLobbyPhase) continue;

      if (m.finished && !runner.state.finished) {
        runner.state.finished = true;
        runner.state.finishTimeMs = m.finishTimeMs ?? Math.round(this.roundElapsed * 1000);
        this.qualifiedCount += 1;
        runner.state.roundRank = this.qualifiedCount;
        // If remote player grabbed the golden crown in Solo Final, host ends round immediately
        if (this.activeStage?.crownGoal && this.isRoomHost && this.phase === 'playing') {
          runner.state.grabbedCrown = true;
          runner.state.roundScore = Math.max(runner.state.roundScore, m.roundScore);
          this.statusBanner = `${runner.state.name}님이 크라운을 차지했습니다!`;
          this.statusBannerTimer = 3.0;
          this.finishRound();
          return;
        }
      }
      if (m.eliminated && !runner.state.eliminated) {
        runner.state.eliminated = true;
        runner.rig.root.visible = false;
      }
      if (m.roundScore > runner.state.roundScore) {
        runner.state.roundScore = m.roundScore;
      }
    }
  }

  private flushLocalMotion(): void {
    if (!this.isClassroomRoom || this.isSpectator) return;
    const player = this.runners.find((r) => r.state.isPlayer);
    if (!player) return;
    this.motionEmitTimer = 0;
    this.callbacks.onLocalMotion?.({
      x: player.pos.x,
      y: player.pos.y,
      z: player.pos.z,
      yaw: player.yaw,
      vx: player.vel.x,
      vz: player.vel.z,
      grounded: player.grounded,
      diving: player.diveTimer > 0,
      tumbling: player.tumbleTimer > 0,
      finished: player.state.finished,
      eliminated: player.state.eliminated,
      roundScore: player.state.roundScore,
      finishTimeMs: player.state.finishTimeMs,
    });
  }

  public applyAuthoritativeRoundResult(
    result: AuthoritativeRoundResult,
    myClientId: string
  ): RoundSummary | null {
    if (!this.config) return null;
    this.waitingForHostResult = false;
    this.hostResultWaitElapsed = 0;
    this.hostFinishGraceTimer = 0;
    this.currentRoundIdx = result.roundIndex;

    // Overwrite local participant rankings, eliminations, and scores identically from host result
    const byId = new Map(this.participants.map((p) => [p.id, p]));
    const syncedParticipants: ParticipantState[] = [];

    for (const authP of result.participants) {
      const existing = byId.get(authP.id);
      if (existing) {
        existing.name = authP.name;
        existing.teamId = authP.teamId;
        if (authP.eliminated && !existing.eliminated && existing.eliminatedRound === undefined) {
          existing.eliminatedRound = result.roundIndex + 1;
        }
        existing.eliminated = authP.eliminated;
        existing.roundRank = authP.roundRank;
        existing.roundScore = authP.roundScore;
        existing.cumulativeScore = authP.cumulativeScore;
        existing.finished = authP.finished;
        existing.finishTimeMs = authP.finishTimeMs;
        existing.grabbedCrown = authP.grabbedCrown;
        syncedParticipants.push(existing);
      } else {
        const isLocal = !this.isSpectator && authP.id === (myClientId || this.myClientId);
        syncedParticipants.push({
          id: authP.id,
          name: authP.name,
          isPlayer: isLocal,
          isRemote: !isLocal && !authP.id.startsWith('bot_'),
          teamId: authP.teamId,
          appearance: randomBotAppearance(syncedParticipants.length + 1),
          eliminated: authP.eliminated,
          eliminatedRound: authP.eliminated ? result.roundIndex + 1 : undefined,
          cumulativeScore: authP.cumulativeScore,
          roundScore: authP.roundScore,
          finished: authP.finished,
          finishTimeMs: authP.finishTimeMs,
          survivedSec: 0,
          ringsCollected: 0,
          grabbedCrown: authP.grabbedCrown,
          roundRank: authP.roundRank,
        });
      }
    }

    if (syncedParticipants.length > 0) {
      this.participants = syncedParticipants;
    }

    // Sync eliminated teams identically
    this.eliminatedTeams.clear();
    for (const ts of result.teamStandings) {
      if (ts.eliminated) {
        this.eliminatedTeams.add(ts.teamId);
      }
    }

    this.phase = 'round_result';
    this.callbacks.onPhaseChange('round_result');

    const localId = myClientId || this.myClientId;
    const playerState = this.isSpectator
      ? undefined
      : this.participants.find((p) => p.isPlayer || (localId && p.id === localId));

    let playerWonCrown = false;
    if (result.mode === 'team_cumulative') {
      playerWonCrown = Boolean(
        playerState &&
          result.isFinalRound &&
          result.winnerTeamId !== null &&
          playerState.teamId === result.winnerTeamId
      );
    } else {
      playerWonCrown = Boolean(
        playerState &&
          result.isFinalRound &&
          !playerState.eliminated &&
          playerState.roundRank === 1
      );
    }

    if (playerWonCrown) {
      soundEngine.playVictory();
    } else if (playerState?.eliminated) {
      soundEngine.playEliminate();
    } else {
      soundEngine.playQualify();
    }

    const summary: RoundSummary = {
      roundIndex: result.roundIndex,
      totalRounds: result.totalRounds,
      stageId: result.stageId,
      mode: result.mode,
      playerQualified: playerState ? !playerState.eliminated : true,
      playerEliminated: playerState ? playerState.eliminated : false,
      playerRank: playerState ? playerState.roundRank : 0,
      playerRoundScore: playerState ? playerState.roundScore : 0,
      playerCumulativeScore: playerState ? playerState.cumulativeScore : 0,
      bestRaceMsInRound: playerState?.finishTimeMs ?? this.roundBestRaceMs,
      isFinalRound: result.isFinalRound,
      matchEndedEarly: false,
      participants: this.participants.map((p) => ({ ...p })),
      teamStandings: result.teamStandings.map((t) => ({ ...t })),
      winnerName: result.winnerName,
      winnerTeamId: result.winnerTeamId,
      playerWonCrown,
    };

    this.emitHud();
    if (!this.isSpectator && result.isFinalRound) {
      this.callbacks.onMatchComplete(summary);
    }
    return summary;
  }

  public startNextRound(): void {
    if (!this.config) return;
    if (this.currentRoundIdx + 1 >= this.playlist.length) {
      this.enterPodium();
      return;
    }
    this.startRound(this.currentRoundIdx + 1);
  }

  private startRound(roundIdx: number): void {
    if (!this.config) return;
    this.clearActiveWorld();
    this.currentRoundIdx = roundIdx;
    const stageId = this.playlist[roundIdx];
    const stageMeta = STAGE_MAP[stageId];

    this.activeStage = buildStage(stageId, this.config.mode, this.maxAnisotropy, {
      quizItemsEnabled: this.config.quizItemsEnabled !== false,
      seed: this.matchSeed + roundIdx * 31337,
    });
    this.scene.add(this.activeStage.group);
    this.scene.background = new THREE.Color(this.activeStage.skyTopHex);
    this.applySceneFog(this.activeStage.skyFogHex, 60, 210);
    soundEngine.setBgmTrack('match');

    // Filter active non-eliminated participants
    const activeParticipants = this.participants.filter((p) => !p.eliminated);
    const activeCount = activeParticipants.length;
    const isFinalRound = roundIdx === this.playlist.length - 1;

    // Reset per-round metrics for ALL participants so previously eliminated players never leak stale round scores/ranks
    this.participants.forEach((p) => {
      p.roundScore = 0;
      p.finished = false;
      p.finishTimeMs = null;
      p.survivedSec = 0;
      p.ringsCollected = 0;
      p.grabbedCrown = false;
      if (!p.eliminated) {
        p.roundRank = activeCount;
      }
    });

    // Determine qualification quota for Knockout / Fall Guys solo modes (race, survival, final, solo_knockout)
    if (isKnockoutMode(this.config.mode)) {
      if (isFinalRound) {
        this.qualifyQuota = 1;
      } else {
        const remainingRounds = this.playlist.length - roundIdx;
        const dropFactor = Math.pow(2 / Math.max(2, activeCount), 1 / remainingRounds);
        const target = Math.round(activeCount * Math.max(0.55, Math.min(0.8, dropFactor + 0.15)));
        this.qualifyQuota = Math.max(2, Math.min(activeCount - 1, target));
      }
    } else {
      // Team / Cumulative / Quiz Relay mode: everyone plays until round timer or everyone finishes
      this.qualifyQuota = activeCount;
    }

    this.qualifiedCount = 0;
    this.roundTimeLeft = stageMeta.durationSec;
    this.roundElapsed = 0;
    this.waitingForHostResult = false;
    this.hostResultWaitElapsed = 0;
    this.hostFinishGraceTimer = 0;
    this.waitingForHostGo = false;
    this.hostGoWaitElapsed = 0;
    this.waitingForHostQuizAdvance = false;
    this.hostQuizAdvanceWaitElapsed = 0;
    this.waitingForHostQuizGo = false;
    this.hostQuizGoWaitElapsed = 0;
    this.rng = createSeededRng(this.matchSeed * 31 + roundIdx * 97 + 13);
    this.roundBestRaceMs = null;
    this.statusBanner = `라운드 ${roundIdx + 1}/${this.playlist.length} · ${stageMeta.name}`;
    this.statusBannerTimer = 2.6;
    this.camYaw = 0;
    if (!this.isSpectator) {
      this.spectateTargetId = 'overview';
    }

    // Reset Quiz Relay 10-stage state
    this.quizQuestions = sanitizeQuizQuestions(this.config.quizQuestions);
    this.quizSectionIdx = 0;
    this.quizSubPhase = 'running';
    this.quizAlignTimer = 0;
    this.quizLastAlignBeep = 4;
    this.quizSectionTimeLimitSec = Math.max(
      10,
      Math.min(60, Math.trunc(this.config.quizTimeLimitSec || 45))
    );
    this.quizSectionTimeLeft = this.quizSectionTimeLimitSec;
    if (stageId === 'quiz_relay') {
      this.roundTimeLeft = (this.quizSectionTimeLimitSec + 8) * 10 + 30;
    }
    this.quizSectionPassCount = 0;
    this.quizWrongAttempts = 0;
    this.quizOneShotStreak = 0;
    this.quizSessionCoins = 0;
    this.quizPromptActive = false;
    if (this.activeStage.quizGates.length > 0) {
      this.activeStage.quizGates.forEach((g) => {
        g.startBarrierMesh.visible = true;
        g.quizBarrierMesh.visible = true;
        g.nextWaitingPads.forEach((pad) => {
          pad.occupantId = null;
          pad.ringMat.userData.__keepMat = true;
          pad.coreMat.userData.__keepMat = true;
          pad.ringMat.color.setHex(0x38bdf8);
          pad.ringMat.emissive.setHex(0x0ea5e9);
          pad.coreMat.emissive.setHex(0x0284c7);
        });
      });
    }

    // Spawn 3D runners with floating nicknames
    activeParticipants.forEach((p, idx) => {
      const spawn = this.activeStage!.spawnPoints[idx % this.activeStage!.spawnPoints.length];
      const rig = buildCharacterRig(p.appearance, {
        isPlayer: p.isPlayer,
        teamId: p.teamId,
        maxAnisotropy: this.maxAnisotropy,
        castShadow: this.shadowsEnabled(),
        displayName: p.name,
      });
      rig.root.position.copy(spawn);
      // Face -Z on race & quiz relay courses, face center on circular arenas
      const initYaw =
        stageMeta.category === 'race' || stageMeta.category === 'quiz_relay'
          ? Math.PI
          : Math.atan2(-spawn.x, -spawn.z);
      rig.root.rotation.y = initYaw;
      this.runnersGroup.add(rig.root);

      this.runners.push({
        state: p,
        rig,
        pos: spawn.clone(),
        vel: new THREE.Vector3(),
        yaw: initYaw,
        grounded: true,
        coyoteTimer: 0,
        jumpBufferTimer: 0,
        diveTimer: 0,
        diveCooldown: 0,
        tumbleTimer: 0,
        checkpointIdx: 0,
        speedTimer: 0,
        jumpTimer: 0,
        shieldTimer: 0,
        itemBonusScore: 0,
        aiSkill: 0.72 + this.rng() * 0.38,
        aiLaneOffset: (this.rng() - 0.5) * 11,
        aiDecisionTimer: this.rng() * 0.5,
        aiTargetX: spawn.x,
        aiTargetZ: spawn.z - 20,
        aiJumpCooldown: 0,
        quizSolvedCount: 0,
        quizAiThinkTimer: 0,
        quizAiThinking: false,
        onWaitingPadId: null,
        quizWaypointIdx: 0,
        spawnX: spawn.x,
        spawnY: spawn.y,
        spawnZ: spawn.z,
      });
    });

    // Apply current low/medium/high graphics quality (materials, decor visibility, shadows)
    this.applyQualityToObjectTree(this.scene);

    // Precompute static minimap course layout & full-course aerial intro flyover curves
    this.minimapCourse = this.buildMinimapCourseData(this.activeStage);
    this.buildIntroTourCurves(this.activeStage);

    // Start with full-course aerial flyover preview so players see the route clearly
    this.phase = 'intro';
    this.phaseTimer = this.introDurationSec;
    this.lastCountdownBeep = 4;
    if (this.graphicsQuality === 'low' && this.camera.far < 250) {
      this.camera.far = 250;
      this.camera.updateProjectionMatrix();
    }
    if (this.introTourCamCurve && this.introTourLookCurve) {
      this.introTourCamCurve.getPoint(0, _camTargetPos);
      this.introTourLookCurve.getPoint(0, _camLookTarget);
      this.camera.position.copy(_camTargetPos);
      this.camera.lookAt(_camLookTarget);
    } else {
      this.camera.position.copy(this.activeStage.introCamStart);
      this.camera.lookAt(this.activeStage.introCamLookAt);
    }
    this.callbacks.onPhaseChange('intro');
    this.emitHud();
  }

  private buildIntroTourCurves(stage: StageBuildResult): void {
    const startRef = stage.spawnPoints[0] || new THREE.Vector3(0, 0.5, 4);
    const camPts: THREE.Vector3[] = [];
    const lookPts: THREE.Vector3[] = [];

    if (stage.stageId === 'quiz_relay' && stage.quizGates.length > 0) {
      // Sweep smoothly backward from the Finish Arch through every winding section to Stage 1 start, always looking forward (-Z)
      this.introDurationSec = 5.4;
      const gates = stage.quizGates;
      const last = gates[gates.length - 1];
      const finishZ = stage.finishZ ?? last.quizGateZ - 14;
      camPts.push(new THREE.Vector3(last.gateCenterX + 10, last.gateY + 24, finishZ + 18));
      lookPts.push(new THREE.Vector3(last.gateCenterX, last.gateY + 2, finishZ - 4));

      const sampleIndices = [8, 6, 4, 2, 0].filter((i) => i < gates.length);
      for (const idx of sampleIndices) {
        const g = gates[idx];
        const sideOffset = idx % 2 === 0 ? 11 : -11;
        camPts.push(new THREE.Vector3(g.waitCenterX + sideOffset, g.waitY + 22, g.waitCenterZ + 14));
        lookPts.push(new THREE.Vector3(g.gateCenterX, g.gateY + 2, g.quizGateZ));
      }

      camPts.push(new THREE.Vector3(startRef.x, startRef.y + 7.5, startRef.z + 14.5));
      lookPts.push(new THREE.Vector3(startRef.x, startRef.y + 1.8, startRef.z - 14));
    } else if (stage.finishZ !== null) {
      // Linear / obstacle race courses: fly smoothly from Finish Arch along the full track back to Start Line
      this.introDurationSec = 4.6;
      const fz = stage.finishZ;
      const sz = startRef.z;
      const slices = 6;
      for (let i = 0; i <= slices; i++) {
        const frac = i / slices; // 0 = finish, 1 = start
        const z = THREE.MathUtils.lerp(fz, sz, frac);
        // Find nearby platforms around this z slice to trace elevation & lateral shifts accurately
        let sumX = 0;
        let sumY = 0;
        let cnt = 0;
        for (const p of stage.platforms) {
          if (Math.abs(p.baseZ - z) <= Math.max(14, p.d * 0.65)) {
            sumX += p.baseX;
            sumY += p.baseY + p.h * 0.5;
            cnt += 1;
          }
        }
        const cx = cnt > 0 ? sumX / cnt : 0;
        const cy = cnt > 0 ? sumY / cnt : 0;

        if (i === slices) {
          camPts.push(new THREE.Vector3(startRef.x, startRef.y + 7.2, startRef.z + 13.5));
          lookPts.push(new THREE.Vector3(startRef.x, startRef.y + 1.6, startRef.z - 14));
        } else {
          const swingX = Math.sin(frac * Math.PI * 1.5) * 9.5;
          const height = THREE.MathUtils.lerp(19, 10.5, frac);
          camPts.push(new THREE.Vector3(cx + swingX, cy + height, z + 10));
          lookPts.push(new THREE.Vector3(cx, cy + 1.5, z - 12));
        }
      }
    } else {
      // Arena / Survival / Crown Blitz: sweeping 270-degree aerial orbit revealing layers, sweepers & crown
      this.introDurationSec = 4.4;
      const center = stage.arenaCenter;
      const r = Math.max(16, stage.arenaRadius * 1.45);
      const startAngle = Math.atan2(startRef.x - center.x, startRef.z - center.z);
      const steps = 6;
      for (let i = 0; i <= steps; i++) {
        const frac = i / steps;
        const angle = startAngle - Math.PI * 1.45 * (1 - frac);
        const rad = THREE.MathUtils.lerp(r * 1.18, r * 0.85, frac);
        const height = THREE.MathUtils.lerp(24, 9.5, frac);
        if (i === steps) {
          const dirX = Math.sin(startAngle);
          const dirZ = Math.cos(startAngle);
          camPts.push(
            new THREE.Vector3(
              startRef.x + dirX * 11.5,
              startRef.y + 6.8,
              startRef.z + dirZ * 11.5
            )
          );
          lookPts.push(new THREE.Vector3(center.x, center.y + 1.5, center.z));
        } else {
          camPts.push(
            new THREE.Vector3(
              center.x + Math.sin(angle) * rad,
              center.y + height,
              center.z + Math.cos(angle) * rad
            )
          );
          const lookY = stage.crownGoal
            ? THREE.MathUtils.lerp(stage.crownGoal.y, center.y + 1.5, frac)
            : center.y + 1.5;
          lookPts.push(new THREE.Vector3(center.x, lookY, center.z));
        }
      }
    }

    this.introTourCamCurve = new THREE.CatmullRomCurve3(camPts);
    this.introTourLookCurve = new THREE.CatmullRomCurve3(lookPts);
  }

  private buildMinimapCourseData(stage: StageBuildResult): MinimapCourseData {
    const rects: MinimapRect[] = [];
    const circles: MinimapCircle[] = [];
    const routePoints: { x: number; z: number }[] = [];

    let minX = Infinity;
    let maxX = -Infinity;
    let minZ = Infinity;
    let maxZ = -Infinity;

    const expand = (x: number, z: number, rx = 2, rz = 2) => {
      if (x - rx < minX) minX = x - rx;
      if (x + rx > maxX) maxX = x + rx;
      if (z - rz < minZ) minZ = z - rz;
      if (z + rz > maxZ) maxZ = z + rz;
    };

    for (const p of stage.platforms) {
      let kind: MinimapRect['kind'] = 'normal';
      if (stage.finishZ !== null && p.baseZ <= stage.finishZ + 4) {
        kind = 'finish';
      } else if (p.conveyorZ && p.conveyorZ < 0) {
        kind = 'boost';
      } else if ((p.conveyorZ && p.conveyorZ > 0) || p.falling) {
        kind = 'hazard';
      } else if (p.movingX) {
        kind = 'moving';
      } else if (
        stage.stageId === 'quiz_relay' &&
        stage.quizGates.some(
          (g) =>
            Math.abs(p.baseZ - g.waitCenterZ) < g.plazaHalfD + 1.5 &&
            Math.abs(p.baseX - g.waitCenterX) < g.plazaHalfW + 1.5
        )
      ) {
        kind = 'wait';
      }
      rects.push({ x: p.baseX, z: p.baseZ, w: p.w, d: p.d, kind });
      expand(p.baseX, p.baseZ, p.w * 0.5, p.d * 0.5);
    }

    for (const s of stage.seesaws) {
      rects.push({ x: s.x, z: s.z, w: s.w, d: s.d, kind: 'moving' });
      expand(s.x, s.z, s.w * 0.5, s.d * 0.5);
    }

    for (const tt of stage.turntables) {
      circles.push({ x: tt.x, z: tt.z, r: tt.radius, kind: 'turntable' });
      expand(tt.x, tt.z, tt.radius, tt.radius);
    }

    // For hex_drop, draw top-layer tiles so minimap is clean and super fast
    for (const h of stage.hexTiles) {
      if (h.layer !== 0) continue;
      circles.push({ x: h.x, z: h.z, r: h.radius, kind: 'hex' });
      expand(h.x, h.z, h.radius, h.radius);
    }

    // For tip_toe, draw puzzle tiles uniformly (without spoiling safe path!)
    for (const tile of stage.tipToeTiles) {
      rects.push({ x: tile.x, z: tile.z, w: tile.w, d: tile.d, kind: 'moving' });
      expand(tile.x, tile.z, tile.w * 0.5, tile.d * 0.5);
    }

    // For door_dash, draw thin wall lines for each door row
    if (stage.doors.length > 0) {
      const seenRows = new Set<number>();
      for (const door of stage.doors) {
        if (seenRows.has(door.row)) continue;
        seenRows.add(door.row);
        rects.push({ x: 0, z: door.z, w: 20, d: 1.4, kind: 'hazard' });
      }
    }

    if (stage.stageId === 'quiz_relay' && stage.quizGates.length > 0) {
      const start = stage.spawnPoints[0] || new THREE.Vector3(0, 0, 2);
      routePoints.push({ x: start.x, z: start.z });
      for (const g of stage.quizGates) {
        for (const wp of g.waypoints) {
          routePoints.push({ x: wp.x, z: wp.z });
          expand(wp.x, wp.z, 4, 4);
        }
        routePoints.push({ x: g.gateCenterX, z: g.quizGateZ });
        routePoints.push({ x: g.nextWaitCenterX, z: g.nextWaitCenterZ });
        expand(g.nextWaitCenterX, g.nextWaitCenterZ, g.plazaHalfW, g.plazaHalfD);
        // Show waiting plaza pads on minimap (sample if dense)
        for (let i = 0; i < g.nextWaitingPads.length; i += 2) {
          const pad = g.nextWaitingPads[i];
          circles.push({ x: pad.x, z: pad.z, r: pad.radius, kind: 'pad' });
        }
      }
    } else if (stage.finishZ !== null) {
      const start = stage.spawnPoints[0] || new THREE.Vector3(0, 0, 4);
      routePoints.push({ x: start.x, z: start.z });
      const navNodes: { x: number; z: number }[] = [
        ...stage.platforms.map((p) => ({ x: p.baseX, z: p.baseZ })),
        ...stage.turntables.map((t) => ({ x: t.x, z: t.z })),
      ].sort((a, b) => b.z - a.z);
      let lastZ = start.z;
      for (const n of navNodes) {
        if (lastZ - n.z >= 14) {
          routePoints.push({ x: n.x, z: n.z });
          lastZ = n.z;
        }
      }
      routePoints.push({ x: 0, z: stage.finishZ });
    }

    let finishLine: { x: number; z: number; w: number } | null = null;
    if (stage.finishZ !== null) {
      const lastGate = stage.quizGates[stage.quizGates.length - 1];
      const fx = lastGate ? lastGate.gateCenterX : 0;
      finishLine = { x: fx, z: stage.finishZ, w: 20 };
      expand(fx, stage.finishZ, 12, 4);
    }

    const crownPoint = stage.crownGoal
      ? { x: stage.crownGoal.x, z: stage.crownGoal.z }
      : null;
    if (crownPoint) {
      expand(crownPoint.x, crownPoint.z, 6, 6);
    }

    if (!Number.isFinite(minX)) {
      minX = -25;
      maxX = 25;
      minZ = -25;
      maxZ = 25;
    }

    return {
      stageId: stage.stageId,
      minX: minX - 6,
      maxX: maxX + 6,
      minZ: minZ - 6,
      maxZ: maxZ + 6,
      rects,
      circles,
      routePoints,
      finishLine,
      crownPoint,
    };
  }

  public submitQuizAnswer(payload: {
    optionIndex?: number;
    textAnswer?: string;
    text?: string;
  }): { correct: boolean; message: string; pointsAwarded?: number } {
    if (
      this.phase !== 'playing' ||
      !this.activeStage ||
      this.activeStage.stageId !== 'quiz_relay' ||
      this.quizSubPhase !== 'running'
    ) {
      return { correct: false, message: '현재 퀴즈를 풀 수 없는 상태입니다.' };
    }
    const player = this.runners.find((r) => r.state.isPlayer);
    if (!player || player.state.eliminated || player.state.finished) {
      return { correct: false, message: '플레이어 상태를 확인할 수 없습니다.' };
    }
    const secIdx = this.quizSectionIdx;
    if (player.quizSolvedCount > secIdx) {
      return { correct: true, message: '이미 통과한 관문입니다!' };
    }
    const question = this.quizQuestions[secIdx];
    const gate = this.activeStage.quizGates[secIdx];
    if (!question || !gate) {
      return { correct: false, message: '퀴즈 정보를 찾을 수 없습니다.' };
    }

    const isCorrect = checkQuizAnswer(question, payload);
    if (!isCorrect) {
      this.quizWrongAttempts += 1;
      this.quizOneShotStreak = 0;
      soundEngine.playQuizWrong();
      // Gently bounce back from locked barrier so player feels it is firmly locked
      player.vel.z = 5.5;
      player.vel.y = Math.max(player.vel.y, 2.8);
      this.emitHud();
      return {
        correct: false,
        message: '오답입니다! 정답을 맞혀야 관문을 통과할 수 있어요.',
      };
    }

    // Correct answer! Open this gate for the player and award fast-solve speed bonus + Jelly Coins!
    player.quizSolvedCount = secIdx + 1;
    this.quizSectionPassCount += 1;
    const speedBonus = this.computeQuizSpeedBonus(
      this.quizSectionTimeLeft,
      this.quizSectionTimeLimitSec
    );
    const orderBonus = Math.max(10, 50 - (this.quizSectionPassCount - 1) * 5);
    const wrongPenalty = Math.min(40, this.quizWrongAttempts * 8);
    const points = Math.max(50, 100 + speedBonus + orderBonus - wrongPenalty);
    player.state.roundScore += points;

    const nextStreak = this.quizWrongAttempts === 0 ? this.quizOneShotStreak + 1 : 0;
    this.quizOneShotStreak = nextStreak;
    const coinReward = calculateQuizAnswerCoins({
      remainingSec: this.quizSectionTimeLeft,
      limitSec: this.quizSectionTimeLimitSec,
      wrongAttempts: this.quizWrongAttempts,
      nextOneShotStreak: nextStreak,
    });
    this.quizSessionCoins += coinReward.totalCoins;
    this.callbacks.onQuizCoinsEarned?.(coinReward.totalCoins, nextStreak);

    gate.quizBarrierMesh.visible = false;
    this.quizPromptActive = false;
    soundEngine.playQuizCorrect();
    soundEngine.playGateOpen();

    const streakTag = nextStreak >= 2 ? ` · 🔥 ${nextStreak}연속 원샷!` : '';
    this.statusBanner =
      secIdx < this.activeStage.quizGates.length - 1
        ? `🎉 ${secIdx + 1}번 정답! +${points}점 · +${coinReward.totalCoins}C 획득${streakTag}`
        : `🎉 마지막 10번 정답! +${points}점 · +${coinReward.totalCoins}C 획득${streakTag} 결승선으로 질주!`;
    this.statusBannerTimer = 3.5;
    this.flushLocalMotion();
    this.emitHud();

    return {
      correct: true,
      message: `정답입니다! +${points}점 · +${coinReward.totalCoins}C`,
      pointsAwarded: points,
    };
  }

  public advanceQuizSectionEarly(): void {
    // Shared equal timer rule: all participants wait together until the shared timer expires
    // before advancing simultaneously to the next stage.
  }

  private beginQuizSection(nextIdx: number, preserveBanner = false): void {
    const stage = this.activeStage;
    if (!stage || stage.stageId !== 'quiz_relay') return;
    const gate = stage.quizGates[nextIdx];
    if (!gate) return;

    const localPlayer = this.runners.find((r) => r.state.isPlayer);
    if (localPlayer && localPlayer.quizSolvedCount < nextIdx) {
      this.quizOneShotStreak = 0;
    }

    this.quizSectionIdx = nextIdx;
    this.quizSubPhase = 'align_countdown';
    this.quizAlignTimer = 3.0;
    this.quizLastAlignBeep = 4;
    this.quizSectionTimeLeft = this.quizSectionTimeLimitSec;
    this.quizSectionPassCount = 0;
    this.quizWrongAttempts = 0;
    this.quizPromptActive = false;
    this.quizAllReadyTimer = 0;
    this.waitingForHostQuizAdvance = false;
    this.hostQuizAdvanceWaitElapsed = 0;
    this.waitingForHostQuizGo = false;
    this.hostQuizGoWaitElapsed = 0;
    this.keys.clear();

    // Capture each runner's claimed waiting pad BEFORE resetting pads so fast solvers KEEP their advantageous spot!
    const claimedPadPosByRunner = new Map<string, { x: number; y: number; z: number }>();
    if (nextIdx > 0) {
      const prevGate = stage.quizGates[nextIdx - 1];
      if (prevGate) {
        const padById = new Map(prevGate.nextWaitingPads.map((p) => [p.id, p]));
        for (const r of this.runners) {
          if (r.onWaitingPadId !== null) {
            const pad = padById.get(r.onWaitingPadId);
            if (pad) {
              claimedPadPosByRunner.set(r.state.id, { x: pad.x, y: pad.y, z: pad.z });
            }
          }
        }
      }
    }

    // Update barrier visibility & reset waiting pad occupancy across all 10 gates
    stage.quizGates.forEach((g, idx) => {
      if (idx < nextIdx) {
        g.startBarrierMesh.visible = false;
        g.quizBarrierMesh.visible = false;
      } else {
        g.startBarrierMesh.visible = true;
        g.quizBarrierMesh.visible = true;
      }
      g.nextWaitingPads.forEach((pad) => {
        pad.occupantId = null;
        pad.ringMat.color.setHex(0x38bdf8);
        pad.ringMat.emissive.setHex(0x0ea5e9);
        pad.coreMat.emissive.setHex(0x0284c7);
        const lowRing = pad.ringMesh.userData.__lowMat as THREE.MeshLambertMaterial | undefined;
        if (lowRing) {
          lowRing.color.setHex(0x38bdf8);
          lowRing.emissive.setHex(0x0ea5e9);
        }
      });
    });

    // Place runners: fast solvers KEEP their exact claimed waiting pad spot; late/missed runners align behind them!
    const activeRunners = this.runners.filter((r) => !r.state.eliminated);
    let fallbackIdx = 0;
    activeRunners.forEach((r, idx) => {
      const preserved = claimedPadPosByRunner.get(r.state.id);
      let lineX: number;
      let lineY: number;
      let lineZ: number;
      if (preserved) {
        lineX = preserved.x;
        lineY = preserved.y + 0.15;
        lineZ = preserved.z;
      } else if (nextIdx === 0) {
        const col = idx % 10;
        const row = Math.floor(idx / 10);
        lineX = gate.waitCenterX + (col - 4.5) * 3.0;
        lineY = gate.waitY + 0.15;
        lineZ = gate.waitCenterZ - 5.2 + row * 2.2;
      } else {
        const col = fallbackIdx % 10;
        const row = Math.floor(fallbackIdx / 10);
        fallbackIdx += 1;
        lineX = gate.waitCenterX + (col - 4.5) * 3.0;
        lineY = gate.waitY + 0.15;
        lineZ = gate.waitCenterZ + 6.4 + row * 2.0;
      }
      r.pos.set(lineX, lineY, lineZ);
      r.quizLockX = lineX;
      r.quizLockZ = lineZ;
      r.vel.set(0, 0, 0);
      r.yaw = Math.PI;
      r.grounded = true;
      r.tumbleTimer = 0;
      r.diveTimer = 0;
      r.jumpBufferTimer = 0;
      r.checkpointIdx = nextIdx;
      r.quizSolvedCount = Math.max(r.quizSolvedCount, nextIdx);
      r.quizAiThinkTimer = 0;
      r.quizAiThinking = false;
      r.onWaitingPadId = null;
      r.quizWaypointIdx = 0;
      r.rig.root.position.copy(r.pos);
      r.rig.root.rotation.y = r.yaw;
      if (r.state.isRemote && r.remoteTargetPos) {
        r.remoteTargetPos.set(lineX, lineY, lineZ);
      }
    });

    this.camYaw = 0;
    if (!preserveBanner) {
      this.statusBanner = `STAGE ${nextIdx + 1} / 10 · ${gate.themeName} 출발 준비!`;
      this.statusBannerTimer = 2.6;
    }
    this.flushLocalMotion();
    this.emitHud();
  }

  private releaseQuizSectionStart(): void {
    const stage = this.activeStage;
    if (!stage || stage.stageId !== 'quiz_relay') return;
    const secIdx = this.quizSectionIdx;
    const gate = stage.quizGates[secIdx];
    if (!gate) return;

    this.quizSubPhase = 'running';
    this.quizAlignTimer = 0;
    this.waitingForHostQuizGo = false;
    this.hostQuizGoWaitElapsed = 0;
    gate.startBarrierMesh.visible = false;
    for (const r of this.runners) {
      r.vel.set(0, 0, 0);
      r.jumpBufferTimer = 0;
      r.diveTimer = 0;
    }
    soundEngine.playCountdown(true);
    soundEngine.playGateOpen();
    this.statusBanner = `STAGE ${secIdx + 1} · ${gate.themeName} 출발!`;
    this.statusBannerTimer = 2.2;
    this.emitHud();
  }

  private updateQuizRelayState(wallDt: number): void {
    const stage = this.activeStage;
    if (!stage || stage.stageId !== 'quiz_relay') return;
    const secIdx = this.quizSectionIdx;
    const gate = stage.quizGates[secIdx];
    if (!gate) return;

    // Subtle glowing pulse on visible barriers
    const pulse = 0.45 + Math.sin(this.elapsed * 5.2) * 0.14;
    (gate.startBarrierMesh.material as THREE.MeshStandardMaterial).opacity = pulse;
    (gate.quizBarrierMesh.material as THREE.MeshStandardMaterial).opacity = pulse + 0.1;

    if (this.quizSubPhase === 'align_countdown') {
      if (this.waitingForHostQuizGo) {
        this.hostQuizGoWaitElapsed += wallDt;
        if (this.hostQuizGoWaitElapsed >= 2.5) {
          this.releaseQuizSectionStart();
        }
        return;
      }
      this.quizAlignTimer -= wallDt;
      const sec = Math.ceil(this.quizAlignTimer);
      if (sec < this.quizLastAlignBeep && sec >= 1) {
        this.quizLastAlignBeep = sec;
        soundEngine.playCountdown(false);
      }
      if (this.quizAlignTimer <= 0) {
        if (this.isClassroomRoom && !this.isRoomHost) {
          // Hold at 0 until Host's synchronized GO broadcast arrives (zero false starts!)
          this.quizAlignTimer = 0;
          this.waitingForHostQuizGo = true;
          this.hostQuizGoWaitElapsed = 0;
          this.emitHud();
        } else {
          if (this.isClassroomRoom && this.isRoomHost) {
            this.callbacks.onSyncSignal?.({
              kind: 'quiz_section_go',
              roundIdx: this.currentRoundIdx,
              sectionIdx: secIdx,
            });
          }
          this.releaseQuizSectionStart();
        }
      }
      return;
    }

    // Running sub-phase: shared real-time wall-clock timer counts down identically on every device!
    const isLastSection = secIdx >= stage.quizGates.length - 1;
    this.quizSectionTimeLeft = Math.max(0, this.quizSectionTimeLeft - wallDt);

    const activeRunners = this.runners.filter((r) => !r.state.eliminated);
    for (const r of activeRunners) {
      if (r.state.isRemote && r.pos.z < gate.quizGateZ - 0.6) {
        r.quizSolvedCount = Math.max(r.quizSolvedCount, secIdx + 1);
      }
    }

    // Individual Waiting Pad occupancy tracking on the spacious Next Waiting Plaza (Stages 1..9)
    const waitingPads = gate.nextWaitingPads;
    if (!isLastSection && waitingPads.length > 0) {
      const runnerById = new Map<string, RunnerEntity>();
      for (const r of activeRunners) runnerById.set(r.state.id, r);

      // 1. Validate current pad occupants; release if stepped off
      for (const pad of waitingPads) {
        if (pad.occupantId) {
          const occ = runnerById.get(pad.occupantId);
          if (
            !occ ||
            occ.quizSolvedCount <= secIdx ||
            Math.hypot(occ.pos.x - pad.x, occ.pos.z - pad.z) > pad.radius + 0.35 ||
            Math.abs(occ.pos.y - pad.y) > 2.2
          ) {
            if (occ && occ.onWaitingPadId === pad.id) {
              occ.onWaitingPadId = null;
            }
            pad.occupantId = null;
          }
        }
      }

      // 2. Allow runners who passed the quiz gate to claim an empty pad (1 person per pad!)
      for (const r of activeRunners) {
        if (r.quizSolvedCount <= secIdx) {
          r.onWaitingPadId = null;
          continue;
        }
        if (r.onWaitingPadId !== null) continue;
        for (const pad of waitingPads) {
          if (pad.occupantId !== null) continue;
          const dist = Math.hypot(r.pos.x - pad.x, r.pos.z - pad.z);
          if (dist <= pad.radius && Math.abs(r.pos.y - pad.y) <= 2.0) {
            pad.occupantId = r.state.id;
            r.onWaitingPadId = pad.id;
            if (r.state.isPlayer) {
              soundEngine.playRingCollect();
              this.statusBanner = `✅ 대기 발판 확보 완료! 이 자리에서 다음 관문을 출발합니다`;
              this.statusBannerTimer = 2.4;
              this.emitHud();
            }
            break;
          }
        }
      }

      // 3. Animate waiting pad glow (Emerald = Occupied/Protected, Pulsing Cyan = Open)
      const openPulse = 0.5 + Math.sin(this.elapsed * 4.5) * 0.25;
      for (const pad of waitingPads) {
        const lowRing = pad.ringMesh.userData.__lowMat as THREE.MeshLambertMaterial | undefined;
        if (pad.occupantId !== null) {
          pad.ringMat.color.setHex(0x34d399);
          pad.ringMat.emissive.setHex(0x10b981);
          pad.ringMat.emissiveIntensity = 0.9;
          pad.coreMat.emissive.setHex(0x059669);
          pad.coreMat.emissiveIntensity = 0.55;
          if (lowRing) {
            lowRing.color.setHex(0x34d399);
            lowRing.emissive.setHex(0x10b981);
          }
        } else {
          pad.ringMat.color.setHex(0x38bdf8);
          pad.ringMat.emissive.setHex(0x0ea5e9);
          pad.ringMat.emissiveIntensity = openPulse;
          pad.coreMat.emissive.setHex(0x0284c7);
          pad.coreMat.emissiveIntensity = 0.22;
          if (lowRing) {
            lowRing.color.setHex(0x38bdf8);
            lowRing.emissive.setHex(0x0ea5e9);
          }
        }
      }

      // 4. Instant Advance: if ALL active participants are standing on waiting pads, advance right away!
      const allOnPads =
        activeRunners.length > 0 &&
        activeRunners.every((r) => r.quizSolvedCount > secIdx && r.onWaitingPadId !== null);
      if (allOnPads) {
        if (this.quizAllReadyTimer === 0) {
          soundEngine.playQualify();
          this.statusBanner = '🎉 전원 대기 발판 탑승 완료! 바로 다음 관문으로 출발합니다!';
          this.statusBannerTimer = 2.6;
          this.emitHud();
        }
        this.quizAllReadyTimer += wallDt;
        if (this.quizAllReadyTimer >= 0.55) {
          if (!this.isClassroomRoom || this.isRoomHost) {
            this.quizAllReadyTimer = 0;
            this.quizPromptActive = false;
            if (this.isClassroomRoom && this.isRoomHost) {
              this.callbacks.onSyncSignal?.({
                kind: 'quiz_section_advance',
                roundIdx: this.currentRoundIdx,
                sectionIdx: secIdx + 1,
              });
            }
            this.beginQuizSection(secIdx + 1, true);
            return;
          } else {
            // Non-host waits briefly for Host's synchronized advance broadcast (fallback after 2.0s)
            this.waitingForHostQuizAdvance = true;
            this.hostQuizAdvanceWaitElapsed += wallDt;
            if (this.hostQuizAdvanceWaitElapsed >= 2.0) {
              this.quizAllReadyTimer = 0;
              this.quizPromptActive = false;
              this.beginQuizSection(secIdx + 1, true);
              return;
            }
          }
        }
      } else {
        this.quizAllReadyTimer = 0;
      }
    }

    // Check if local player is standing near the locked Quiz Gate to open Quiz Modal
    const player = this.runners.find((r) => r.state.isPlayer);
    if (player && !player.state.eliminated && !player.state.finished) {
      const atLockedGate =
        player.quizSolvedCount <= secIdx &&
        player.pos.z <= gate.quizGateZ + 4.8 &&
        Math.abs(player.pos.x - gate.gateCenterX) <= 10.8 &&
        Math.abs(player.pos.y - gate.gateY) <= 4.5;
      if (atLockedGate && !this.quizPromptActive) {
        this.quizPromptActive = true;
        this.keys.clear();
        this.emitHud();
      } else if (!atLockedGate && this.quizPromptActive) {
        this.quizPromptActive = false;
        this.emitHud();
      }
    } else {
      this.quizPromptActive = false;
    }

    // Shared Equal Timer Expired -> Evaluate unsolved (-40) & missing waiting pad (-30), then launch next stage SIMULTANEOUSLY!
    if (this.quizSectionTimeLeft <= 0) {
      const TIMEOUT_PENALTY = 40;
      const PAD_MISS_PENALTY = 30;
      let localTimedOut = false;
      let localMissedPad = false;

      for (const r of activeRunners) {
        if (r.quizSolvedCount <= secIdx) {
          r.state.roundScore = Math.max(0, r.state.roundScore - TIMEOUT_PENALTY);
          r.quizAiThinking = false;
          if (r.state.isPlayer) {
            localTimedOut = true;
          }
        } else if (!isLastSection && r.onWaitingPadId === null) {
          r.state.roundScore = Math.max(0, r.state.roundScore - PAD_MISS_PENALTY);
          if (r.state.isPlayer) {
            localMissedPad = true;
          }
        }
      }
      this.quizPromptActive = false;

      if (localTimedOut) {
        soundEngine.playQuizWrong();
        this.statusBanner = isLastSection
          ? `⏰ 10번 문제 시간 초과! -${TIMEOUT_PENALTY}점 (경기 종료)`
          : `⏰ ${secIdx + 1}번 시간 초과! -${TIMEOUT_PENALTY}점 · 다음 구간 동시 출발!`;
        this.statusBannerTimer = 3.2;
        this.flushLocalMotion();
      } else if (localMissedPad) {
        soundEngine.playQuizWrong();
        this.statusBanner = `⚠️ 대기 발판 미탑승! -${PAD_MISS_PENALTY}점 감점 · 다음 구간 동시 출발!`;
        this.statusBannerTimer = 3.2;
        this.flushLocalMotion();
      }

      if (!isLastSection) {
        if (!this.isClassroomRoom || this.isRoomHost) {
          if (this.isClassroomRoom && this.isRoomHost) {
            this.callbacks.onSyncSignal?.({
              kind: 'quiz_section_advance',
              roundIdx: this.currentRoundIdx,
              sectionIdx: secIdx + 1,
            });
          }
          this.beginQuizSection(secIdx + 1, localTimedOut || localMissedPad);
        } else {
          this.waitingForHostQuizAdvance = true;
          this.hostQuizAdvanceWaitElapsed += wallDt;
          if (this.hostQuizAdvanceWaitElapsed >= 2.0) {
            this.beginQuizSection(secIdx + 1, localTimedOut || localMissedPad);
          }
        }
      } else {
        // Section 10 timer ended: conclude round cleanly
        this.roundTimeLeft = 0;
        this.emitHud();
      }
      return;
    }
  }

  public enterPodium(): void {
    this.clearActiveWorld();
    this.phase = 'podium';
    this.callbacks.onPhaseChange('podium');
    soundEngine.setBgmTrack('podium');
    this.scene.background = new THREE.Color(0x60a5fa);
    this.applySceneFog(0xbfdbfe, 45, 160);

    this.showcaseStage = buildShowcaseStage(this.maxAnisotropy);
    this.scene.add(this.showcaseStage.group);

    // Top 3 participants sorted identically from authoritative final standings
    const sorted = [...this.participants].sort((a, b) => {
      if (this.config && isKnockoutMode(this.config.mode)) {
        if (a.roundRank !== b.roundRank) return a.roundRank - b.roundRank;
        if (a.eliminated !== b.eliminated) return a.eliminated ? 1 : -1;
        return b.cumulativeScore - a.cumulativeScore;
      }
      if (a.eliminated !== b.eliminated) return a.eliminated ? 1 : -1;
      if (b.cumulativeScore !== a.cumulativeScore) return b.cumulativeScore - a.cumulativeScore;
      return a.roundRank - b.roundRank;
    });

    const spots: [number, number, number][] = [
      [0, 1.5, -3.5],
      [-2.9, 0.95, -3.5],
      [2.9, 0.6, -3.5],
    ];
    sorted.slice(0, 3).forEach((p, idx) => {
      const rig = buildCharacterRig(
        { ...p.appearance, hatType: idx === 0 ? 'crown' : p.appearance.hatType },
        {
          isPlayer: false,
          teamId: p.teamId,
          maxAnisotropy: this.maxAnisotropy,
          castShadow: this.shadowsEnabled(),
          displayName: p.name,
          roleLabel: `${idx + 1}위`,
        }
      );
      const [px, py, pz] = spots[idx];
      rig.root.position.set(px, py, pz);
      rig.root.scale.setScalar(idx === 0 ? 1.25 : 1.05);
      this.runnersGroup.add(rig.root);
      this.lobbyBuddyRigs.push({ rig, baseX: px, baseZ: pz, phase: idx * 0.9 });
    });

    // Celebratory 3D Confetti
    const confettiColors = [0xf59e0b, 0x38bdf8, 0xf43f5e, 0x10b981, 0xa855f7, 0xfef08a];
    const confGeo = new THREE.BoxGeometry(0.18, 0.04, 0.28);
    for (let i = 0; i < this.confettiCount; i++) {
      const mat = new THREE.MeshStandardMaterial({
        color: confettiColors[i % confettiColors.length],
        roughness: 0.35,
        metalness: 0.2,
      });
      const mesh = new THREE.Mesh(confGeo, mat);
      mesh.position.set((Math.random() - 0.5) * 14, 4 + Math.random() * 9, -3.5 + (Math.random() - 0.5) * 8);
      this.fxGroup.add(mesh);
      this.confetti.push({
        mesh,
        vel: new THREE.Vector3((Math.random() - 0.5) * 1.4, -1.5 - Math.random() * 1.8, (Math.random() - 0.5) * 1.4),
        rotSpeed: new THREE.Vector3(Math.random() * 6, Math.random() * 6, Math.random() * 6),
      });
    }

    this.applyQualityToObjectTree(this.scene);
    this.camera.position.set(0, 4.4, 7.6);
    this.camera.lookAt(0, 2.0, -3.5);
    this.emitHud();
  }

  private performDive(runner: RunnerEntity): void {
    runner.diveTimer = 0.42;
    runner.diveCooldown = 1.15;
    const fx = Math.sin(runner.yaw);
    const fz = Math.cos(runner.yaw);
    runner.vel.x = fx * 15.2;
    runner.vel.z = fz * 15.2;
    runner.vel.y = Math.max(runner.vel.y, 4.8);
    runner.grounded = false;
    if (runner.state.isPlayer) {
      soundEngine.playDive();
    }
  }

  private scheduleNextTick(): void {
    if (this.disposed) return;
    if (this.isSoftwareGl) {
      this.afterDraw(() => this.tick());
    } else {
      this.frameId = requestAnimationFrame(() => this.tick());
    }
  }

  private afterDraw(cb: () => void): void {
    if (this.disposed) return;
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync ? gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0) : null;
    gl.flush();
    if (!sync) {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    const poll = () => {
      if (this.disposed) {
        gl.deleteSync(sync);
        return;
      }
      const state = gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private tick(): void {
    if (this.disposed) return;
    const now = performance.now();
    const elapsedMs = now - this.lastTimeMs;
    if (!this.isSoftwareGl && this.targetFrameIntervalMs > 0 && elapsedMs < this.targetFrameIntervalMs - 1) {
      this.scheduleNextTick();
      return;
    }
    const rawDt = elapsedMs / 1000;
    this.lastTimeMs = now;
    const dt = Math.min(0.05, Math.max(0.001, rawDt));
    const wallDt = Math.min(0.5, Math.max(0.001, rawDt));
    this.elapsed += dt;

    if (this.statusBannerTimer > 0) {
      this.statusBannerTimer -= wallDt;
      if (this.statusBannerTimer <= 0) {
        this.statusBanner = null;
      }
    }

    if (this.phase === 'lobby') {
      this.updateLobby(dt);
    } else if (this.phase === 'podium') {
      this.updatePodium(dt);
    } else if (this.phase === 'intro') {
      this.updateIntro(dt, wallDt);
    } else if (this.phase === 'countdown') {
      this.updateCountdown(dt, wallDt);
    } else if (this.phase === 'playing') {
      this.updatePlaying(dt, wallDt);
    } else if (this.phase === 'round_result') {
      this.updateRoundResultCamera(dt);
    }

    this.renderer.render(this.scene, this.camera);

    this.hudSyncTimer += dt;
    if (this.hudSyncTimer >= this.hudSyncIntervalSec) {
      this.hudSyncTimer = 0;
      this.emitHud();
    }

    this.scheduleNextTick();
  }

  private updateLobby(dt: number): void {
    const plaza = this.lobbyPlaza;
    if (!plaza) return;

    if (!this.wardrobePreviewActive) {
      if (this.keys.has('KeyQ')) this.camYaw += 2.2 * dt;
      if (this.keys.has('KeyE')) this.camYaw -= 2.2 * dt;
    }

    // Animate Sky Festival Plaza scenery & interactive props
    for (const b of plaza.balloons) {
      b.group.position.y = b.baseY + Math.sin(this.elapsed * 0.75 + b.phase) * 1.4;
      b.group.rotation.y = Math.sin(this.elapsed * 0.3 + b.phase) * 0.25;
    }
    plaza.peakStar.rotation.y = this.elapsed * 2.2;
    plaza.peakStar.position.y = 7.2 + Math.sin(this.elapsed * 3.0) * 0.28;

    for (const tt of plaza.turntables) {
      tt.angle += tt.omega * dt;
      tt.mesh.rotation.y = tt.angle;
    }
    for (const b of plaza.bumpers) {
      if (b.pulseTimer > 0) {
        b.pulseTimer = Math.max(0, b.pulseTimer - dt);
        const s = 1 + Math.sin((b.pulseTimer / 0.22) * Math.PI) * 0.24;
        b.mesh.scale.set(s, 1 / Math.sqrt(s), s);
      } else {
        b.mesh.scale.set(1, 1, 1);
      }
    }

    const ball = plaza.beachBall;
    const plazaPointsOfInterest: [number, number][] = [
      [ball.pos.x, ball.pos.z],
      [11.5, -7.5],
      [-11.5, 10.0],
      [-12.5, -3.5],
      [9.5, 10.0],
      [0, -2.0],
    ];

    for (const runner of this.runners) {
      if (runner.state.isRemote) {
        if (runner.remoteTargetPos) {
          runner.pos.x += runner.vel.x * dt * 0.35;
          runner.pos.z += runner.vel.z * dt * 0.35;
          runner.pos.x = THREE.MathUtils.damp(runner.pos.x, runner.remoteTargetPos.x, 6.5, dt);
          runner.pos.y = THREE.MathUtils.damp(runner.pos.y, runner.remoteTargetPos.y, 8.5, dt);
          runner.pos.z = THREE.MathUtils.damp(runner.pos.z, runner.remoteTargetPos.z, 6.5, dt);
        }
        if (runner.remoteTargetYaw !== undefined) {
          let diff = runner.remoteTargetYaw - runner.yaw;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          runner.yaw += diff * Math.min(1, 12 * dt);
        }
        runner.rig.root.position.copy(runner.pos);
        runner.rig.root.rotation.y = runner.yaw;
        animateCharacterRig(
          runner.rig,
          Math.hypot(runner.vel.x, runner.vel.z),
          runner.grounded,
          runner.diveTimer,
          runner.tumbleTimer,
          false,
          this.elapsed,
          dt
        );
        continue;
      }

      if (runner.diveTimer > 0) runner.diveTimer = Math.max(0, runner.diveTimer - dt);
      if (runner.diveCooldown > 0) runner.diveCooldown = Math.max(0, runner.diveCooldown - dt);
      if (runner.tumbleTimer > 0) runner.tumbleTimer = Math.max(0, runner.tumbleTimer - dt);
      if (runner.jumpBufferTimer > 0) runner.jumpBufferTimer = Math.max(0, runner.jumpBufferTimer - dt);
      if (runner.aiJumpCooldown > 0) runner.aiJumpCooldown = Math.max(0, runner.aiJumpCooldown - dt);

      _moveDir.set(0, 0, 0);
      if (runner.state.isPlayer) {
        if (!this.wardrobePreviewActive) {
          let ix = this.touchMoveX;
          let iz = this.touchMoveZ;
          if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) iz -= 1;
          if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) iz += 1;
          if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) ix -= 1;
          if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) ix += 1;

          if (ix !== 0 || iz !== 0) {
            const len = Math.hypot(ix, iz);
            ix /= len;
            iz /= len;
            const cos = Math.cos(this.camYaw);
            const sin = Math.sin(this.camYaw);
            _moveDir.set(ix * cos + iz * sin, 0, -ix * sin + iz * cos);
          }
        }
      } else {
        // Cheerful AI plaza buddies wandering & playing before entering a room
        runner.aiDecisionTimer -= dt;
        if (runner.aiDecisionTimer <= 0) {
          runner.aiDecisionTimer = 2.4 + Math.random() * 2.8;
          const pick = plazaPointsOfInterest[Math.floor(Math.random() * plazaPointsOfInterest.length)];
          runner.aiTargetX = THREE.MathUtils.clamp(pick[0] + (Math.random() - 0.5) * 6, -17, 17);
          runner.aiTargetZ = THREE.MathUtils.clamp(pick[1] + (Math.random() - 0.5) * 6, -17, 17);
        }
        const dx = runner.aiTargetX - runner.pos.x;
        const dz = runner.aiTargetZ - runner.pos.z;
        if (dx * dx + dz * dz > 1.8) {
          _moveDir.set(dx, 0, dz).normalize();
        }
        if (runner.grounded && runner.aiJumpCooldown <= 0 && Math.random() < 0.015) {
          runner.jumpBufferTimer = 0.1;
          runner.aiJumpCooldown = 1.6;
        }
      }

      const maxSpeed = runner.state.isPlayer ? 10.4 : 6.6;
      const accel = runner.grounded ? 40 : 16;
      if (runner.diveTimer <= 0 && runner.tumbleTimer <= 0) {
        if (_moveDir.lengthSq() > 0.001) {
          const targetVx = _moveDir.x * maxSpeed;
          const targetVz = _moveDir.z * maxSpeed;
          runner.vel.x = THREE.MathUtils.damp(runner.vel.x, targetVx, accel * 0.25, dt);
          runner.vel.z = THREE.MathUtils.damp(runner.vel.z, targetVz, accel * 0.25, dt);
          const targetYaw = Math.atan2(_moveDir.x, _moveDir.z);
          let diff = targetYaw - runner.yaw;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          runner.yaw += diff * Math.min(1, 14 * dt);
        } else if (runner.grounded) {
          runner.vel.x = THREE.MathUtils.damp(runner.vel.x, 0, 12, dt);
          runner.vel.z = THREE.MathUtils.damp(runner.vel.z, 0, 12, dt);
        }
      } else {
        runner.vel.x *= 1 - 1.2 * dt;
        runner.vel.z *= 1 - 1.2 * dt;
      }

      if (runner.grounded) {
        runner.coyoteTimer = 0.12;
      } else {
        runner.coyoteTimer = Math.max(0, runner.coyoteTimer - dt);
      }

      if (runner.jumpBufferTimer > 0 && runner.coyoteTimer > 0 && runner.tumbleTimer <= 0) {
        runner.vel.y = 11.4;
        runner.grounded = false;
        runner.coyoteTimer = 0;
        runner.jumpBufferTimer = 0;
        if (runner.state.isPlayer) soundEngine.playJump();
      }

      runner.vel.y -= 28.5 * dt;
      const prevY = runner.pos.y;
      runner.pos.x += runner.vel.x * dt;
      runner.pos.y += runner.vel.y * dt;
      runner.pos.z += runner.vel.z * dt;

      // Ground collisions against Plaza platforms & turntable
      runner.grounded = false;
      const footPad = 0.42;
      for (const p of plaza.platforms) {
        if (
          Math.abs(runner.pos.x - p.x) <= p.w / 2 + footPad &&
          Math.abs(runner.pos.z - p.z) <= p.d / 2 + footPad
        ) {
          const surfaceY = p.y + p.h / 2;
          if (runner.vel.y <= 0.6 && prevY >= surfaceY - 0.75 && runner.pos.y <= surfaceY + 0.12) {
            runner.pos.y = surfaceY;
            if (p.bouncy) {
              runner.vel.y = p.bounceVelocity || 17.5;
              runner.grounded = false;
              if (runner.state.isPlayer) soundEngine.playBounce();
            } else {
              runner.vel.y = 0;
              runner.grounded = true;
            }
            break;
          }
        }
      }

      if (!runner.grounded) {
        for (const tt of plaza.turntables) {
          const dx = runner.pos.x - tt.x;
          const dz = runner.pos.z - tt.z;
          if (Math.hypot(dx, dz) <= tt.radius + 0.25) {
            const surfaceY = tt.y;
            if (runner.vel.y <= 0.6 && prevY >= surfaceY - 0.75 && runner.pos.y <= surfaceY + 0.12) {
              runner.pos.y = surfaceY;
              runner.vel.y = 0;
              runner.grounded = true;
              const dAngle = tt.omega * dt;
              const cos = Math.cos(dAngle);
              const sin = Math.sin(dAngle);
              runner.pos.x = tt.x + (dx * cos + dz * sin);
              runner.pos.z = tt.z + (-dx * sin + dz * cos);
              break;
            }
          }
        }
      }

      // Plaza pinball bumpers
      for (const b of plaza.bumpers) {
        if (runner.pos.y > b.y + b.height + 0.3 || runner.pos.y + 1.5 < b.y) continue;
        const dx = runner.pos.x - b.x;
        const dz = runner.pos.z - b.z;
        const minD = b.radius + 0.48;
        const dSq = dx * dx + dz * dz;
        if (dSq < minD * minD && dSq > 0.0001) {
          const d = Math.sqrt(dSq);
          const nx = dx / d;
          const nz = dz / d;
          runner.pos.x = b.x + nx * (minD + 0.05);
          runner.pos.z = b.z + nz * (minD + 0.05);
          runner.vel.x = nx * b.impulse;
          runner.vel.z = nz * b.impulse;
          runner.vel.y = Math.max(runner.vel.y, 4.5);
          runner.tumbleTimer = 0.22;
          b.pulseTimer = 0.22;
          if (runner.state.isPlayer) soundEngine.playBounce();
        }
      }

      // Kick the giant beach ball!
      const bdx = ball.pos.x - runner.pos.x;
      const bdy = ball.pos.y - (runner.pos.y + 0.85);
      const bdz = ball.pos.z - runner.pos.z;
      const hitDist = ball.radius + 0.62;
      const bdSq = bdx * bdx + bdy * bdy + bdz * bdz;
      if (bdSq < hitDist * hitDist && bdSq > 0.0001) {
        const bd = Math.sqrt(bdSq);
        const nx = bdx / bd;
        const nz = bdz / bd;
        const kickPower = runner.diveTimer > 0 ? 15.5 : 9.2;
        ball.vel.x = nx * kickPower + runner.vel.x * 0.6;
        ball.vel.z = nz * kickPower + runner.vel.z * 0.6;
        ball.vel.y = Math.max(ball.vel.y, runner.diveTimer > 0 ? 7.2 : 4.6);
        ball.pos.x = runner.pos.x + nx * (hitDist + 0.05);
        ball.pos.z = runner.pos.z + nz * (hitDist + 0.05);
        if (runner.state.isPlayer) soundEngine.playBounce();
      }

      // Safe bounce respawn if jumping off the floating island edge
      if (runner.pos.y < -10) {
        runner.pos.set((Math.random() - 0.5) * 4, 3.2, 3.2 + (Math.random() - 0.5) * 3);
        runner.vel.set(0, 0, 0);
        runner.tumbleTimer = 0;
        runner.diveTimer = 0;
        if (runner.state.isPlayer) soundEngine.playBounce();
      }

      runner.rig.root.position.copy(runner.pos);
      runner.rig.root.rotation.y = runner.yaw;
      animateCharacterRig(
        runner.rig,
        Math.hypot(runner.vel.x, runner.vel.z),
        runner.grounded,
        runner.diveTimer,
        runner.tumbleTimer,
        false,
        this.elapsed,
        dt
      );
    }

    // Soft runner-to-runner bumping in the waiting plaza
    for (let i = 0; i < this.runners.length; i++) {
      const a = this.runners[i];
      for (let j = i + 1; j < this.runners.length; j++) {
        const b = this.runners[j];
        if (Math.abs(a.pos.y - b.pos.y) > 1.3) continue;
        const dx = b.pos.x - a.pos.x;
        const dz = b.pos.z - a.pos.z;
        const dSq = dx * dx + dz * dz;
        const minDist = 0.96;
        if (dSq > 0.0001 && dSq < minDist * minDist) {
          const dist = Math.sqrt(dSq);
          const overlap = (minDist - dist) * 0.5;
          const nx = dx / dist;
          const nz = dz / dist;
          if (!a.state.isRemote) {
            a.pos.x -= nx * overlap;
            a.pos.z -= nz * overlap;
          }
          if (!b.state.isRemote) {
            b.pos.x += nx * overlap;
            b.pos.z += nz * overlap;
          }
        }
      }
    }

    // Step Giant Beach Ball physics
    ball.vel.y -= 21 * dt;
    ball.pos.addScaledVector(ball.vel, dt);
    if (ball.pos.y < ball.radius) {
      ball.pos.y = ball.radius;
      if (Math.abs(ball.vel.y) > 1.4) {
        ball.vel.y = -ball.vel.y * 0.65;
      } else {
        ball.vel.y = 0;
      }
      ball.vel.x *= Math.max(0, 1 - 1.35 * dt);
      ball.vel.z *= Math.max(0, 1 - 1.35 * dt);
    }
    const maxBallExtent = 19.2;
    if (ball.pos.x > maxBallExtent) {
      ball.pos.x = maxBallExtent;
      ball.vel.x = -Math.abs(ball.vel.x) * 0.78;
    } else if (ball.pos.x < -maxBallExtent) {
      ball.pos.x = -maxBallExtent;
      ball.vel.x = Math.abs(ball.vel.x) * 0.78;
    }
    if (ball.pos.z > maxBallExtent) {
      ball.pos.z = maxBallExtent;
      ball.vel.z = -Math.abs(ball.vel.z) * 0.78;
    } else if (ball.pos.z < -maxBallExtent) {
      ball.pos.z = -maxBallExtent;
      ball.vel.z = Math.abs(ball.vel.z) * 0.78;
    }
    ball.mesh.position.copy(ball.pos);
    ball.mesh.rotation.x += (ball.vel.z / ball.radius) * dt;
    ball.mesh.rotation.z -= (ball.vel.x / ball.radius) * dt;

    // Broadcast local player movement live in waiting room!
    const player = this.runners.find((r) => r.state.isPlayer);
    if (this.lobbyMyClientId && player) {
      this.motionEmitTimer += dt;
      if (this.motionEmitTimer >= 0.12) {
        this.motionEmitTimer = 0;
        this.callbacks.onLocalMotion?.({
          x: player.pos.x,
          y: player.pos.y,
          z: player.pos.z,
          yaw: player.yaw,
          vx: player.vel.x,
          vz: player.vel.z,
          grounded: player.grounded,
          diving: player.diveTimer > 0,
          tumbling: player.tumbleTimer > 0,
          finished: false,
          eliminated: false,
          roundScore: 0,
          finishTimeMs: null,
        });
      }
    }

    // Update shadow frustum & camera
    if (player) {
      this.keyLight.position.set(player.pos.x + 24, player.pos.y + 42, player.pos.z + 24);
      this.keyLight.target.position.copy(player.pos);

      if (this.wardrobePreviewActive) {
        // Front close-up portrait camera for wardrobe dressing room
        player.yaw = Math.sin(this.elapsed * 0.7) * 0.35;
        player.rig.root.rotation.y = player.yaw;
        _camTargetPos.set(player.pos.x, player.pos.y + 2.0, player.pos.z + 4.9);
        _camLookTarget.set(player.pos.x + 0.65, player.pos.y + 1.05, player.pos.z);
        this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, _camTargetPos.x, 7, dt);
        this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, _camTargetPos.y, 7, dt);
        this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, _camTargetPos.z, 7, dt);
        this.camera.lookAt(_camLookTarget);
      } else {
        const sinY = Math.sin(this.camYaw);
        const cosY = Math.cos(this.camYaw);
        const dist = 11.4;
        const height = 5.6;
        _camTargetPos.set(
          player.pos.x + sinY * dist,
          player.pos.y + height,
          player.pos.z + cosY * dist
        );
        _camLookTarget.set(
          player.pos.x - sinY * 2.5,
          player.pos.y + 1.5,
          player.pos.z - cosY * 2.5
        );
        this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, _camTargetPos.x, 7.5, dt);
        this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, _camTargetPos.y, 6.5, dt);
        this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, _camTargetPos.z, 7.5, dt);
        this.camera.lookAt(_camLookTarget);
      }
    }
  }

  private updatePodium(dt: number): void {
    for (const b of this.lobbyBuddyRigs) {
      animateCharacterRig(b.rig, 0, true, 0, 0, true, this.elapsed + b.phase, dt);
    }
    for (const c of this.confetti) {
      c.mesh.position.addScaledVector(c.vel, dt);
      c.mesh.rotation.x += c.rotSpeed.x * dt;
      c.mesh.rotation.y += c.rotSpeed.y * dt;
      if (c.mesh.position.y < 0.2) {
        c.mesh.position.y = 11 + Math.random() * 4;
        c.mesh.position.x = (Math.random() - 0.5) * 14;
      }
    }
    const orbit = Math.sin(this.elapsed * 0.4) * 3.2;
    this.camera.position.set(orbit, 4.3, 7.6);
    this.camera.lookAt(0, 2.2, -3.5);
  }

  private updateIntro(dt: number, wallDt: number): void {
    if (!this.activeStage) return;
    this.phaseTimer -= wallDt;
    this.updateStageObstacles(dt, false);
    const t = Math.max(0, Math.min(1, 1 - Math.max(0, this.phaseTimer) / this.introDurationSec));
    const smooth = t * t * (3 - 2 * t);
    if (this.introTourCamCurve && this.introTourLookCurve) {
      this.introTourCamCurve.getPoint(smooth, _camTargetPos);
      this.introTourLookCurve.getPoint(smooth, _camLookTarget);
      this.camera.position.copy(_camTargetPos);
      this.camera.lookAt(_camLookTarget);
    } else {
      this.camera.position.lerpVectors(
        this.activeStage.introCamStart,
        this.activeStage.introCamEnd,
        smooth
      );
      this.camera.lookAt(this.activeStage.introCamLookAt);
    }

    if (this.phaseTimer <= 0) {
      this.phase = 'countdown';
      this.phaseTimer = 3.0;
      this.lastCountdownBeep = 4;
      this.waitingForHostGo = false;
      this.hostGoWaitElapsed = 0;
      if (this.graphicsQuality === 'low') {
        this.camera.far = 165;
        this.camera.updateProjectionMatrix();
      }
      this.callbacks.onPhaseChange('countdown');
      this.emitHud();
    }
  }

  private enterPlayingPhase(): void {
    // Hard-reset every runner cleanly onto their exact spawn point so ZERO buffered momentum or false starts exist!
    for (const r of this.runners) {
      if (r.spawnX !== undefined && r.spawnY !== undefined && r.spawnZ !== undefined) {
        r.pos.set(r.spawnX, r.spawnY, r.spawnZ);
        r.rig.root.position.copy(r.pos);
        if (r.remoteTargetPos) {
          r.remoteTargetPos.set(r.spawnX, r.spawnY, r.spawnZ);
        }
      }
      r.vel.set(0, 0, 0);
      r.jumpBufferTimer = 0;
      r.diveTimer = 0;
      r.tumbleTimer = 0;
      r.grounded = true;
    }

    if (this.graphicsQuality === 'low') {
      this.camera.far = 165;
      this.camera.updateProjectionMatrix();
    }

    this.waitingForHostGo = false;
    this.hostGoWaitElapsed = 0;
    soundEngine.playCountdown(true);
    this.phase = 'playing';
    if (this.activeStage?.stageId === 'quiz_relay' && this.activeStage.quizGates[0]) {
      this.activeStage.quizGates[0].startBarrierMesh.visible = false;
      soundEngine.playGateOpen();
      this.statusBanner = 'STAGE 1 출발! 1번 퀴즈 관문을 향해 달려가세요!';
      this.statusBannerTimer = 2.2;
    } else {
      this.statusBanner = '출발!';
      this.statusBannerTimer = 1.2;
    }
    this.callbacks.onPhaseChange('playing');
    this.emitHud();
  }

  private updateCountdown(dt: number, wallDt: number): void {
    this.updateStageObstacles(dt, false);

    // Keep EVERY runner strictly locked at their spawn line during countdown (zero false starts!)
    for (const r of this.runners) {
      if (r.spawnX !== undefined && r.spawnY !== undefined && r.spawnZ !== undefined) {
        r.pos.set(r.spawnX, r.spawnY, r.spawnZ);
        r.rig.root.position.copy(r.pos);
      }
      r.vel.set(0, 0, 0);
      r.jumpBufferTimer = 0;
      r.diveTimer = 0;
      r.tumbleTimer = 0;
    }

    this.updateChaseCamera(dt);

    if (this.waitingForHostGo) {
      this.hostGoWaitElapsed += wallDt;
      if (this.hostGoWaitElapsed >= 2.8) {
        // Safety fallback if Host lost connection
        this.enterPlayingPhase();
      }
      return;
    }

    this.phaseTimer -= wallDt;
    const sec = Math.ceil(this.phaseTimer);
    if (sec < this.lastCountdownBeep && sec >= 1) {
      this.lastCountdownBeep = sec;
      soundEngine.playCountdown(false);
    }

    if (this.phaseTimer <= 0) {
      if (this.isClassroomRoom && !this.isRoomHost) {
        // Wait for Host's exact synchronized GO broadcast so fast & slow Chromebooks launch simultaneously!
        this.phaseTimer = 0;
        this.waitingForHostGo = true;
        this.hostGoWaitElapsed = 0;
        this.emitHud();
      } else {
        if (this.isClassroomRoom && this.isRoomHost) {
          this.callbacks.onSyncSignal?.({
            kind: 'round_go',
            roundIdx: this.currentRoundIdx,
          });
        }
        this.enterPlayingPhase();
      }
    }
  }

  private updateRoundResultCamera(dt: number): void {
    this.updateStageObstacles(dt, false);
    if (this.activeStage) {
      const a = this.elapsed * 0.35;
      const c = this.activeStage.arenaCenter;
      this.camera.position.set(c.x + Math.cos(a) * 26, c.y + 18, c.z + Math.sin(a) * 26);
      this.camera.lookAt(c);
    }
  }

  private updateStageObstacles(dt: number, activePlay: boolean): void {
    const stage = this.activeStage;
    if (!stage) return;

    // Moving & falling platforms
    for (const p of stage.platforms) {
      if (p.movingX) {
        p.x = p.baseX + Math.sin(this.elapsed * p.movingX.speed + p.movingX.phase) * p.movingX.amp;
        p.mesh.position.x = p.x;
      }
      if (p.falling && activePlay) {
        if (p.falling.state === 'idle' && this.roundElapsed >= p.falling.triggerTime) {
          p.falling.state = 'shaking';
          p.falling.timer = 2.4;
        } else if (p.falling.state === 'shaking') {
          p.falling.timer -= dt;
          p.mesh.position.x = p.baseX + (Math.random() - 0.5) * 0.25;
          p.mesh.position.z = p.baseZ + (Math.random() - 0.5) * 0.25;
          if (p.falling.timer <= 0) {
            p.falling.state = 'falling';
            p.falling.timer = 1.6;
          }
        } else if (p.falling.state === 'falling') {
          p.falling.timer -= dt;
          p.y -= 18 * dt;
          p.mesh.position.y = p.y;
          if (p.falling.timer <= 0) {
            p.falling.state = 'gone';
            p.mesh.visible = false;
          }
        }
      }
    }

    // Turntables
    for (const tt of stage.turntables) {
      tt.angle += tt.omega * dt;
      tt.mesh.rotation.y = tt.angle;
    }

    // Seesaws: spring restoring torque + runner weight torque
    for (const ss of stage.seesaws) {
      let torque = -ss.angle * 3.4 - ss.angularVel * 2.1; // gentle self-centering spring
      if (activePlay) {
        for (const r of this.runners) {
          if (r.state.eliminated || !r.grounded) continue;
          const dx = r.pos.x - ss.x;
          const dz = r.pos.z - ss.z;
          if (Math.abs(dx) <= ss.w / 2 + 0.3 && Math.abs(dz) <= ss.d / 2 + 0.3) {
            // Negative angle tilts right side down, positive tilts left side down
            torque -= (dx / (ss.w / 2)) * 2.2;
          }
        }
      }
      ss.angularVel += torque * dt;
      ss.angle = THREE.MathUtils.clamp(ss.angle + ss.angularVel * dt, -ss.maxAngle, ss.maxAngle);
      if (Math.abs(ss.angle) >= ss.maxAngle) {
        ss.angularVel *= 0.2;
      }
      ss.mesh.rotation.z = ss.angle;
    }

    // Sweepers
    for (const sw of stage.sweepers) {
      if (activePlay && sw.accel !== 0) {
        const sign = sw.omega >= 0 ? 1 : -1;
        const mag = Math.min(sw.maxOmega, Math.abs(sw.omega) + Math.abs(sw.accel) * dt);
        sw.omega = sign * mag;
      }
      sw.angle += sw.omega * dt;
      sw.mesh.rotation.y = sw.angle;
    }

    // Pendulums
    for (const pd of stage.pendulums) {
      const a = Math.sin(this.elapsed * pd.speed + pd.phase) * pd.maxAngle;
      pd.pivotGroup.rotation.z = a;
      pd.curX = pd.pivotX + Math.sin(a) * pd.ropeLen;
      pd.curY = pd.pivotY - Math.cos(a) * pd.ropeLen;
      pd.curZ = pd.pivotZ;
    }

    // Bumpers spring pulse
    for (const b of stage.bumpers) {
      if (b.pulseTimer > 0) {
        b.pulseTimer = Math.max(0, b.pulseTimer - dt);
        const s = 1 + Math.sin((b.pulseTimer / 0.22) * Math.PI) * 0.24;
        b.mesh.scale.set(s, 1 / Math.sqrt(s), s);
      } else {
        b.mesh.scale.set(1, 1, 1);
      }
    }

    // Hex tiles countdown & vanishing
    if (stage.hexMesh && stage.hexTiles.length > 0 && activePlay) {
      let dirtyMatrix = false;
      let dirtyColor = false;
      for (const tile of stage.hexTiles) {
        if (tile.state === 'triggered') {
          tile.timer -= dt;
          if (tile.timer <= 0) {
            tile.state = 'gone';
            _dummy.position.set(tile.x, -999, tile.z);
            _dummy.scale.set(0.001, 0.001, 0.001);
            _dummy.updateMatrix();
            stage.hexMesh.setMatrixAt(tile.index, _dummy.matrix);
            dirtyMatrix = true;
          } else {
            const flash = tile.timer < 0.25 ? _whiteColor : _warnColor;
            stage.hexMesh.setColorAt(tile.index, flash);
            dirtyColor = true;
          }
        }
      }
      if (dirtyMatrix) stage.hexMesh.instanceMatrix.needsUpdate = true;
      if (dirtyColor && stage.hexMesh.instanceColor) stage.hexMesh.instanceColor.needsUpdate = true;
    }

    // Breakable Doors flying animation (Door Dash)
    if (stage.doors.length > 0) {
      for (const door of stage.doors) {
        if (!door.broken || !door.mesh.visible) continue;
        door.breakTimer += dt;
        door.velY -= 24 * dt;
        door.mesh.position.x += door.velX * dt;
        door.mesh.position.y += door.velY * dt;
        door.mesh.position.z += door.velZ * dt;
        door.mesh.rotation.x += door.rotSpeedX * dt;
        door.mesh.rotation.z += door.rotSpeedZ * dt;
        if (door.breakTimer > 1.45) {
          door.mesh.visible = false;
        }
      }
    }

    // Tip Toe puzzle tiles shake / drop / respawn
    if (stage.tipToeTiles.length > 0 && activePlay) {
      for (const tile of stage.tipToeTiles) {
        if (tile.state === 'shaking') {
          tile.timer -= dt;
          tile.mesh.position.x = tile.x + Math.sin(this.elapsed * 55) * 0.14;
          tile.mesh.position.y = -0.425 - (0.16 - Math.max(0, tile.timer)) * 1.4;
          if (tile.timer <= 0) {
            tile.state = 'gone';
            tile.timer = 3.4;
            tile.mesh.visible = false;
            tile.mesh.position.set(tile.x, -0.425, tile.z);
          }
        } else if (tile.state === 'gone') {
          tile.timer -= dt;
          if (tile.timer <= 0) {
            tile.state = 'solid';
            tile.mesh.visible = true;
            const baseHex = (tile.row + tile.col) % 2 === 0 ? 0xfbbf24 : 0xf59e0b;
            tile.material.color.setHex(baseHex);
            tile.material.emissive.setHex(0x000000);
            tile.material.emissiveIntensity = 0;
            const lowMat = tile.mesh.userData.__lowMat as THREE.MeshLambertMaterial | undefined;
            if (lowMat) {
              lowMat.color.setHex(baseHex);
              lowMat.emissive.setHex(0x000000);
            }
          }
        }
      }
    }

    // Rolling Snowballs cascading down slopes (Tundra Run)
    if (stage.rollingHazards.length > 0) {
      for (const rh of stage.rollingHazards) {
        const spanZ = Math.abs(rh.endZ - rh.startZ);
        const cycleDist = spanZ + 12;
        const progress = ((this.elapsed * rh.speed + rh.phase * cycleDist) % cycleDist) / spanZ;
        if (progress <= 1.0) {
          rh.z = THREE.MathUtils.lerp(rh.startZ, rh.endZ, progress);
          rh.y = THREE.MathUtils.lerp(rh.startY, rh.endY, progress) + rh.radius * 0.92;
          rh.mesh.visible = true;
          rh.mesh.position.set(rh.x, rh.y, rh.z);
          rh.mesh.rotation.x += (rh.speed / rh.radius) * dt;
        } else {
          rh.z = rh.startZ - 20;
          rh.y = -100;
          rh.mesh.visible = false;
        }
      }
    }

    // Rising Neon Pink Slime (Slime Climb)
    if (stage.slimeHazard) {
      if (activePlay) {
        stage.slimeHazard.y = Math.min(
          stage.slimeHazard.maxY,
          stage.slimeHazard.y + stage.slimeHazard.riseSpeed * dt
        );
      }
      stage.slimeHazard.mesh.position.y =
        stage.slimeHazard.y - 0.7 + Math.sin(this.elapsed * 2.4) * 0.12;
    }

    // Collectible Rings & Crown rotation + respawning
    for (const ring of stage.rings) {
      if (ring.active) {
        ring.mesh.visible = true;
        ring.mesh.rotation.y = this.elapsed * (ring.isCrownBonus ? 2.6 : 1.9) + ring.id;
        ring.mesh.position.y = ring.y + Math.sin(this.elapsed * 3.2 + ring.id) * 0.24;
      } else {
        ring.mesh.visible = false;
        ring.respawnTimer -= dt;
        if (ring.respawnTimer <= 0) {
          ring.active = true;
          ring.mesh.visible = true;
        }
      }
    }

    if (stage.crownGoal) {
      stage.crownGoal.mesh.rotation.y = this.elapsed * 2.2;
      stage.crownGoal.mesh.position.y = stage.crownGoal.y + Math.sin(this.elapsed * 3.4) * 0.32;
    }

    // Power-Up Items bobbing, rotation & respawning
    for (const item of stage.powerUps) {
      if (item.active) {
        item.mesh.visible = true;
        item.mesh.rotation.y = this.elapsed * 2.1 + item.id * 0.9;
        item.mesh.position.y = item.y + Math.sin(this.elapsed * 3.1 + item.id) * 0.24;
      } else {
        item.mesh.visible = false;
        if (activePlay) {
          item.respawnTimer -= dt;
          if (item.respawnTimer <= 0) {
            item.active = true;
            item.mesh.visible = true;
          }
        }
      }
    }
  }

  private updatePlaying(dt: number, wallDt: number): void {
    const stage = this.activeStage;
    const config = this.config;
    if (!stage || !config) return;

    this.roundElapsed += wallDt;
    this.roundTimeLeft = Math.max(0, this.roundTimeLeft - wallDt);

    // Keyboard camera yaw adjust (Q/E)
    if (this.keys.has('KeyQ')) this.camYaw += 2.2 * dt;
    if (this.keys.has('KeyE')) this.camYaw -= 2.2 * dt;

    this.updateStageObstacles(dt, true);
    if (stage.stageId === 'quiz_relay') {
      this.updateQuizRelayState(wallDt);
    }

    // Animate expanding 3D shockwave rings
    for (let i = this.shockwaves.length - 1; i >= 0; i--) {
      const fx = this.shockwaves[i];
      fx.age += dt;
      const t = Math.min(1, fx.age / fx.maxAge);
      const radiusScale = 1 + t * 9.5;
      fx.mesh.scale.set(radiusScale, radiusScale, 1);
      const mat = fx.mesh.material as THREE.MeshBasicMaterial;
      mat.opacity = (1 - t) * 0.82;
      if (fx.age >= fx.maxAge) {
        this.fxGroup.remove(fx.mesh);
        fx.mesh.geometry.dispose();
        mat.dispose();
        this.shockwaves.splice(i, 1);
      }
    }

    const stageMeta = STAGE_MAP[stage.stageId];

    // Step physics for each active runner
    for (const runner of this.runners) {
      if (runner.state.isRemote) {
        if (runner.state.eliminated) {
          runner.rig.root.visible = false;
          continue;
        }
        if (stageMeta.category === 'survival') {
          runner.state.survivedSec += dt;
        }
        if (runner.remoteTargetPos) {
          runner.pos.x += runner.vel.x * dt * 0.38;
          runner.pos.z += runner.vel.z * dt * 0.38;
          runner.pos.x = THREE.MathUtils.damp(runner.pos.x, runner.remoteTargetPos.x, 6.5, dt);
          runner.pos.y = THREE.MathUtils.damp(runner.pos.y, runner.remoteTargetPos.y, 8.5, dt);
          runner.pos.z = THREE.MathUtils.damp(runner.pos.z, runner.remoteTargetPos.z, 6.5, dt);
        }
        if (runner.remoteTargetYaw !== undefined) {
          let diff = runner.remoteTargetYaw - runner.yaw;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          runner.yaw += diff * Math.min(1, 14 * dt);
        }
        runner.rig.root.position.copy(runner.pos);
        runner.rig.root.rotation.y = runner.yaw;
        const remoteSpeed = Math.hypot(runner.vel.x, runner.vel.z);
        animateCharacterRig(
          runner.rig,
          remoteSpeed,
          runner.grounded,
          runner.diveTimer,
          runner.tumbleTimer,
          runner.state.finished,
          this.elapsed,
          dt
        );
        continue;
      }

      if (runner.state.eliminated || runner.state.finished) {
        if (runner.shieldMesh) runner.shieldMesh.visible = false;
        if (runner.buffRingMesh) runner.buffRingMesh.visible = false;
        if (runner.state.finished) {
          animateCharacterRig(runner.rig, 0, true, 0, 0, true, this.elapsed, dt);
        }
        continue;
      }

      // Survival time tracking (authoritative score computed cleanly at round finish)
      if (stageMeta.category === 'survival') {
        runner.state.survivedSec += dt;
      }

      // Update timers & power-up buffs
      if (runner.diveTimer > 0) runner.diveTimer = Math.max(0, runner.diveTimer - dt);
      if (runner.diveCooldown > 0) runner.diveCooldown = Math.max(0, runner.diveCooldown - dt);
      if (runner.tumbleTimer > 0) runner.tumbleTimer = Math.max(0, runner.tumbleTimer - dt);
      if (runner.jumpBufferTimer > 0) runner.jumpBufferTimer = Math.max(0, runner.jumpBufferTimer - dt);
      if (runner.aiJumpCooldown > 0) runner.aiJumpCooldown = Math.max(0, runner.aiJumpCooldown - dt);
      if (runner.speedTimer > 0) runner.speedTimer = Math.max(0, runner.speedTimer - dt);
      if (runner.jumpTimer > 0) runner.jumpTimer = Math.max(0, runner.jumpTimer - dt);
      if (runner.shieldTimer > 0) runner.shieldTimer = Math.max(0, runner.shieldTimer - dt);
      this.updateRunnerBuffVisuals(runner);

      // Desired movement input (completely locked horizontally during Quiz Relay countdown!)
      const isQuizAlignLocked =
        stage.stageId === 'quiz_relay' && this.quizSubPhase === 'align_countdown';
      _moveDir.set(0, 0, 0);
      if (isQuizAlignLocked) {
        runner.vel.x = 0;
        runner.vel.z = 0;
        runner.diveTimer = 0;
        runner.jumpBufferTimer = 0;
      } else if (runner.state.isPlayer) {
        let ix = this.touchMoveX;
        let iz = this.touchMoveZ;
        if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) iz -= 1;
        if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) iz += 1;
        if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) ix -= 1;
        if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) ix += 1;

        if (ix !== 0 || iz !== 0) {
          const len = Math.hypot(ix, iz);
          ix /= len;
          iz /= len;
          // Rotate input relative to camera yaw
          const cos = Math.cos(this.camYaw);
          const sin = Math.sin(this.camYaw);
          _moveDir.set(ix * cos + iz * sin, 0, -ix * sin + iz * cos);
        }
      } else {
        this.computeBotSteering(runner, stage, stageMeta.category, dt, _moveDir);
      }

      // Apply movement acceleration (Turbo Boost multiplies maxSpeed by 1.42x)
      const baseMaxSpeed = runner.state.isPlayer ? 10.6 : 8.4 + runner.aiSkill * 2.5;
      const maxSpeed = baseMaxSpeed * (runner.speedTimer > 0 ? 1.42 : 1.0);
      const accel = runner.grounded ? (runner.speedTimer > 0 ? 52 : 42) : 18;
      if (runner.diveTimer <= 0 && runner.tumbleTimer <= 0) {
        if (_moveDir.lengthSq() > 0.001) {
          const targetVx = _moveDir.x * maxSpeed;
          const targetVz = _moveDir.z * maxSpeed;
          runner.vel.x = THREE.MathUtils.damp(runner.vel.x, targetVx, accel * 0.25, dt);
          runner.vel.z = THREE.MathUtils.damp(runner.vel.z, targetVz, accel * 0.25, dt);
          const targetYaw = Math.atan2(_moveDir.x, _moveDir.z);
          let diff = targetYaw - runner.yaw;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          runner.yaw += diff * Math.min(1, 14 * dt);
        } else if (runner.grounded) {
          runner.vel.x = THREE.MathUtils.damp(runner.vel.x, 0, 12, dt);
          runner.vel.z = THREE.MathUtils.damp(runner.vel.z, 0, 12, dt);
        }
      } else {
        // Gentle drag during dive/tumble
        runner.vel.x *= 1 - 1.2 * dt;
        runner.vel.z *= 1 - 1.2 * dt;
      }

      // Coyote time & buffered jump (Super Jump boosts jump impulse from 11.4 to 15.4)
      if (runner.grounded) {
        runner.coyoteTimer = 0.12;
      } else {
        runner.coyoteTimer = Math.max(0, runner.coyoteTimer - dt);
      }

      if (runner.jumpBufferTimer > 0 && runner.coyoteTimer > 0 && runner.tumbleTimer <= 0) {
        runner.vel.y = runner.jumpTimer > 0 ? 15.4 : 11.4;
        runner.grounded = false;
        runner.coyoteTimer = 0;
        runner.jumpBufferTimer = 0;
        if (runner.state.isPlayer) soundEngine.playJump();
      }

      // Gravity
      runner.vel.y -= 28.5 * dt;

      // Integrate position
      const prevY = runner.pos.y;
      const prevZ = runner.pos.z;
      runner.pos.x += runner.vel.x * dt;
      runner.pos.y += runner.vel.y * dt;
      runner.pos.z += runner.vel.z * dt;

      // Resolve ground collisions (platforms, turntables, seesaws, hex tiles)
      runner.grounded = false;
      this.resolveGroundCollisions(runner, stage, prevY, dt);

      // Resolve obstacle collisions (bumpers, sweepers, pendulums, sealed Door Dash barriers)
      this.resolveObstacleCollisions(runner, stage, prevZ);

      // Resolve collectible rings & crown goal
      this.resolveGoalsAndPickups(runner, stage, stageMeta.category);

      // Quiz Relay physical barrier enforcement (Start Gate, Locked Countdown Position, Exclusive Waiting Pads)
      if (stage.stageId === 'quiz_relay') {
        const curGate = stage.quizGates[this.quizSectionIdx];
        const nextGate = stage.quizGates[this.quizSectionIdx + 1];
        if (curGate) {
          if (this.quizSubPhase === 'align_countdown') {
            // Completely freeze runner at their claimed starting/waiting pad position until countdown reaches 0!
            if (runner.quizLockX !== undefined && runner.quizLockZ !== undefined) {
              runner.pos.x = runner.quizLockX;
              runner.pos.z = runner.quizLockZ;
            }
            runner.vel.x = 0;
            runner.vel.z = 0;
            runner.yaw = Math.PI;
          } else {
            if (runner.quizSolvedCount <= this.quizSectionIdx) {
              // CANNOT PASS Quiz Gate until answering correctly!
              const lockZ = curGate.quizGateZ + 0.85;
              if (
                runner.pos.z < lockZ &&
                Math.abs(runner.pos.x - curGate.gateCenterX) <= 11.2 &&
                Math.abs(runner.pos.y - curGate.gateY) <= 5.5
              ) {
                runner.pos.z = lockZ;
                runner.vel.z = Math.max(0, runner.vel.z);
              }
            } else if (nextGate) {
              // Solved this question! Hold runner inside the Spacious Next Waiting Plaza behind nextGate.startGateZ
              const nextHoldZ = nextGate.startGateZ + 0.7;
              if (runner.pos.z < nextHoldZ) {
                runner.pos.z = nextHoldZ;
                runner.vel.z = Math.max(0, runner.vel.z);
              }
            }

            // Exclusive Waiting Pad Force-Field: once occupied, NO OTHER runner can step onto that pad until the owner leaves!
            for (const pad of curGate.nextWaitingPads) {
              if (pad.occupantId === null || pad.occupantId === runner.state.id) continue;
              if (Math.abs(runner.pos.y - pad.y) > 2.6) continue;
              const dx = runner.pos.x - pad.x;
              const dz = runner.pos.z - pad.z;
              const shieldR = pad.radius + 0.62;
              const distSq = dx * dx + dz * dz;
              if (distSq < shieldR * shieldR) {
                const dist = Math.sqrt(distSq);
                const nx = dist > 0.001 ? dx / dist : 0;
                const nz = dist > 0.001 ? dz / dist : 1;
                runner.pos.x = pad.x + nx * (shieldR + 0.05);
                runner.pos.z = pad.z + nz * (shieldR + 0.05);
                const vn = runner.vel.x * nx + runner.vel.z * nz;
                if (vn < 0) {
                  runner.vel.x -= vn * nx;
                  runner.vel.z -= vn * nz;
                }
              }
            }
          }
          // Keep runner from wandering back past current spacious waiting plaza
          const backLimitZ = curGate.waitCenterZ + curGate.plazaHalfD - 0.6;
          if (runner.pos.z > backLimitZ) {
            runner.pos.z = backLimitZ;
            runner.vel.z = Math.min(0, runner.vel.z);
          }
        }
      }

      // Race checkpoint updates
      if (stage.checkpoints.length > 0 && stage.stageId !== 'quiz_relay') {
        for (let ci = runner.checkpointIdx + 1; ci < stage.checkpoints.length; ci++) {
          if (runner.pos.z <= stage.checkpoints[ci].z + 2) {
            runner.checkpointIdx = ci;
          }
        }
      }

      // Fall-out & Rising Slime handling
      const hitSlime = stage.slimeHazard !== null && runner.pos.y < stage.slimeHazard.y + 0.45;
      if (runner.pos.y < stage.killY || hitSlime) {
        const cp = stage.checkpoints[runner.checkpointIdx] || { x: 0, y: 1, z: 2 };
        const cpSubmerged = stage.slimeHazard !== null && cp.y <= stage.slimeHazard.y + 0.5;
        if (stageMeta.category === 'survival' || (hitSlime && cpSubmerged)) {
          // Eliminated in Survival or swallowed by rising Slime!
          runner.state.eliminated = true;
          runner.rig.root.visible = false;
          if (runner.state.isPlayer) {
            soundEngine.playEliminate();
            this.spectateTargetId = this.pickDefaultSpectateTarget(runner.state.id);
            this.statusBanner = hitSlime
              ? '슬라임에 빠져 탈락! 다른 참가자를 관전할 수 있습니다'
              : '탈락! 다른 참가자를 관전할 수 있습니다';
            this.statusBannerTimer = 2.8;
            this.flushLocalMotion();
            this.emitHud();
          }
        } else {
          // Respawn at last safe checkpoint in Race, Crown Blitz, or Quiz Relay
          runner.pos.set(cp.x + (Math.random() - 0.5) * 4.5, cp.y + 2.5, cp.z);
          runner.vel.set(0, 0, 0);
          runner.tumbleTimer = 0;
          runner.diveTimer = 0;
          runner.quizWaypointIdx = 0;
          if (runner.state.isPlayer) soundEngine.playBounce();
        }
      }

      // Update mesh transform & animation
      runner.rig.root.position.copy(runner.pos);
      runner.rig.root.rotation.y = runner.yaw;
      const horizSpeed = Math.hypot(runner.vel.x, runner.vel.z);
      animateCharacterRig(
        runner.rig,
        horizSpeed,
        runner.grounded,
        runner.diveTimer,
        runner.tumbleTimer,
        false,
        this.elapsed,
        dt
      );
    }

    // Soft runner-to-runner body bumping (never displace runners locked in countdown or safely claiming a waiting pad!)
    const skipQuizCountdownBump =
      stage.stageId === 'quiz_relay' && this.quizSubPhase === 'align_countdown';
    if (!skipQuizCountdownBump) {
      for (let i = 0; i < this.runners.length; i++) {
        const a = this.runners[i];
        if (a.state.eliminated || a.state.finished) continue;
        for (let j = i + 1; j < this.runners.length; j++) {
          const b = this.runners[j];
          if (b.state.eliminated || b.state.finished) continue;
          if (Math.abs(a.pos.y - b.pos.y) > 1.3) continue;
          const aOnPad = a.onWaitingPadId !== null;
          const bOnPad = b.onWaitingPadId !== null;
          if (aOnPad && bOnPad) continue;
          const dx = b.pos.x - a.pos.x;
          const dz = b.pos.z - a.pos.z;
          const distSq = dx * dx + dz * dz;
          const minDist = 0.96;
          if (distSq > 0.0001 && distSq < minDist * minDist) {
            const dist = Math.sqrt(distSq);
            const overlap = minDist - dist;
            const nx = dx / dist;
            const nz = dz / dist;
            if (aOnPad) {
              b.pos.x += nx * overlap;
              b.pos.z += nz * overlap;
              b.vel.x += nx * 3.0 * dt * 10;
              b.vel.z += nz * 3.0 * dt * 10;
            } else if (bOnPad) {
              a.pos.x -= nx * overlap;
              a.pos.z -= nz * overlap;
              a.vel.x -= nx * 3.0 * dt * 10;
              a.vel.z -= nz * 3.0 * dt * 10;
            } else {
              a.pos.x -= nx * overlap * 0.5;
              a.pos.z -= nz * overlap * 0.5;
              b.pos.x += nx * overlap * 0.5;
              b.pos.z += nz * overlap * 0.5;
              const aShield = a.shieldTimer > 0;
              const bShield = b.shieldTimer > 0;
              const pushA = bShield && !aShield ? 7.2 : aShield && !bShield ? 0.6 : 2.4;
              const pushB = aShield && !bShield ? 7.2 : bShield && !aShield ? 0.6 : 2.4;
              a.vel.x -= nx * pushA * dt * 10;
              a.vel.z -= nz * pushA * dt * 10;
              b.vel.x += nx * pushB * dt * 10;
              b.vel.z += nz * pushB * dt * 10;
            }
          }
        }
      }
    }

    // Broadcast local runner motion to classroom peers at ~15Hz
    const player = this.runners.find((r) => r.state.isPlayer);
    if (this.isClassroomRoom && !this.isSpectator && player) {
      this.motionEmitTimer += dt;
      if (this.motionEmitTimer >= 0.066) {
        this.motionEmitTimer = 0;
        this.callbacks.onLocalMotion?.({
          x: player.pos.x,
          y: player.pos.y,
          z: player.pos.z,
          yaw: player.yaw,
          vx: player.vel.x,
          vz: player.vel.z,
          grounded: player.grounded,
          diving: player.diveTimer > 0,
          tumbling: player.tumbleTimer > 0,
          finished: player.state.finished,
          eliminated: player.state.eliminated,
          roundScore: player.state.roundScore,
          finishTimeMs: player.state.finishTimeMs,
        });
      }
    }

    // Keep keyLight shadow frustum centered near player or spectated target
    const isPlayerSpectating =
      this.isSpectator || Boolean(player && (player.state.finished || player.state.eliminated));
    const lightFocus = !isPlayerSpectating && player
      ? player
      : this.runners.find((r) => r.state.id === this.spectateTargetId && !r.state.eliminated) ||
        this.runners.find((r) => !r.state.eliminated && !r.state.finished) ||
        this.runners.find((r) => !r.state.eliminated) ||
        player;
    if (lightFocus) {
      this.keyLight.position.set(lightFocus.pos.x + 24, lightFocus.pos.y + 42, lightFocus.pos.z + 24);
      this.keyLight.target.position.copy(lightFocus.pos);
    }

    this.updateChaseCamera(dt);
    this.checkRoundEndConditions(dt);
  }

  private resolveGroundCollisions(
    runner: RunnerEntity,
    stage: StageBuildResult,
    prevY: number,
    dt: number
  ): void {
    const footPad = 0.42;

    // 1. Box Platforms
    for (const p of stage.platforms) {
      if (p.falling && p.falling.state === 'gone') continue;
      if (
        Math.abs(runner.pos.x - p.x) <= p.w / 2 + footPad &&
        Math.abs(runner.pos.z - p.z) <= p.d / 2 + footPad
      ) {
        let surfaceY = p.y + p.h / 2;
        if (p.slopeZ) {
          const localZ = (p.z - runner.pos.z) / p.d; // -0.5 at back to +0.5 at front (-Z)
          surfaceY += localZ * p.slopeZ;
        }
        if (p.slopeX) {
          const localX = (runner.pos.x - p.x) / p.w; // -0.5 at -X to +0.5 at +X
          surfaceY += localX * p.slopeX;
        }
        if (runner.vel.y <= 0.6 && prevY >= surfaceY - 0.75 && runner.pos.y <= surfaceY + 0.12) {
          runner.pos.y = surfaceY;
          if (p.bouncy) {
            runner.vel.y = p.bounceVelocity || 17;
            runner.grounded = false;
            if (runner.state.isPlayer) soundEngine.playBounce();
          } else {
            runner.vel.y = 0;
            runner.grounded = true;
            if (p.conveyorZ) runner.pos.z += p.conveyorZ * dt;
            if (p.conveyorX) runner.pos.x += p.conveyorX * dt;
            if (p.movingX) {
              const vx =
                Math.cos(this.elapsed * p.movingX.speed + p.movingX.phase) *
                p.movingX.amp *
                p.movingX.speed;
              runner.pos.x += vx * dt;
            }
          }
          return;
        }
      }
    }

    // 2. Turntables
    for (const tt of stage.turntables) {
      const dx = runner.pos.x - tt.x;
      const dz = runner.pos.z - tt.z;
      const dist = Math.hypot(dx, dz);
      if (dist <= tt.radius + 0.25) {
        const surfaceY = tt.y;
        if (runner.vel.y <= 0.6 && prevY >= surfaceY - 0.75 && runner.pos.y <= surfaceY + 0.12) {
          runner.pos.y = surfaceY;
          runner.vel.y = 0;
          runner.grounded = true;
          // Tangential carry velocity from rotating turntable
          if (tt.omega !== 0) {
            const dAngle = tt.omega * dt;
            const cos = Math.cos(dAngle);
            const sin = Math.sin(dAngle);
            const nx = dx * cos + dz * sin;
            const nz = -dx * sin + dz * cos;
            runner.pos.x = tt.x + nx;
            runner.pos.z = tt.z + nz;
          }
          return;
        }
      }
    }

    // 3. Seesaws
    for (const ss of stage.seesaws) {
      const dx = runner.pos.x - ss.x;
      const dz = runner.pos.z - ss.z;
      if (Math.abs(dx) <= ss.w / 2 + 0.35 && Math.abs(dz) <= ss.d / 2 + 0.35) {
        const surfaceY = ss.y + ss.h / 2 + Math.sin(ss.angle) * dx;
        if (runner.vel.y <= 0.8 && prevY >= surfaceY - 0.9 && runner.pos.y <= surfaceY + 0.18) {
          runner.pos.y = surfaceY;
          runner.vel.y = 0;
          runner.grounded = true;
          // Gravity slide along tilted seesaw
          runner.vel.x -= Math.sin(ss.angle) * 14.5 * dt;
          return;
        }
      }
    }

    // 4. Hex Tiles (Hex-A-Drop)
    if (stage.hexTiles.length > 0) {
      for (const tile of stage.hexTiles) {
        if (tile.state === 'gone') continue;
        if (Math.abs(runner.pos.y - tile.y) > 1.2) continue;
        const dx = runner.pos.x - tile.x;
        const dz = runner.pos.z - tile.z;
        if (dx * dx + dz * dz <= tile.radius * tile.radius) {
          if (runner.vel.y <= 0.6 && prevY >= tile.y - 0.75 && runner.pos.y <= tile.y + 0.14) {
            runner.pos.y = tile.y;
            runner.vel.y = 0;
            runner.grounded = true;
            if (tile.state === 'solid') {
              tile.state = 'triggered';
              tile.timer = 0.68;
              if (runner.state.isPlayer) soundEngine.playTileCrack();
            }
            return;
          }
        }
      }
    }

    // 5. Tip Toe Puzzle Tiles
    if (stage.tipToeTiles.length > 0) {
      for (const tile of stage.tipToeTiles) {
        if (tile.state === 'gone') continue;
        if (Math.abs(runner.pos.y - tile.y) > 1.35) continue;
        const halfW = tile.w * 0.5 + 0.34;
        const halfD = tile.d * 0.5 + 0.34;
        if (
          Math.abs(runner.pos.x - tile.x) <= halfW &&
          Math.abs(runner.pos.z - tile.z) <= halfD
        ) {
          if (runner.vel.y <= 0.8 && prevY >= tile.y - 0.78 && runner.pos.y <= tile.y + 0.16) {
            runner.pos.y = tile.y;
            runner.vel.y = 0;
            runner.grounded = true;
            if (tile.safe) {
              if (!tile.discovered) {
                tile.discovered = true;
                tile.material.color.setHex(0x34d399);
                tile.material.emissive.setHex(0x059669);
                tile.material.emissiveIntensity = 0.45;
                const lowMat = tile.mesh.userData.__lowMat as THREE.MeshLambertMaterial | undefined;
                if (lowMat) {
                  lowMat.color.setHex(0x34d399);
                  lowMat.emissive.setHex(0x047857);
                }
              }
            } else if (tile.state === 'solid') {
              tile.state = 'shaking';
              tile.timer = 0.16;
              tile.material.color.setHex(0xf43f5e);
              tile.material.emissive.setHex(0xe11d48);
              tile.material.emissiveIntensity = 0.55;
              const lowMat = tile.mesh.userData.__lowMat as THREE.MeshLambertMaterial | undefined;
              if (lowMat) {
                lowMat.color.setHex(0xf43f5e);
                lowMat.emissive.setHex(0xbe123c);
              }
              if (runner.state.isPlayer) soundEngine.playTileCrack();
            }
            return;
          }
        }
      }
    }
  }

  private updateRunnerBuffVisuals(runner: RunnerEntity): void {
    const hasShield = runner.shieldTimer > 0;
    const hasSpeed = runner.speedTimer > 0;
    const hasJump = runner.jumpTimer > 0;

    if (hasShield) {
      if (!runner.shieldMesh) {
        const mat = new THREE.MeshStandardMaterial({
          color: 0x38bdf8,
          emissive: 0x0284c7,
          emissiveIntensity: 0.45,
          transparent: true,
          opacity: 0.32,
          roughness: 0.1,
          metalness: 0.15,
        });
        const sphere = new THREE.Mesh(new THREE.SphereGeometry(1.08, 16, 12), mat);
        sphere.position.y = 0.92;
        runner.rig.root.add(sphere);
        runner.shieldMesh = sphere;
      }
      runner.shieldMesh.visible = true;
      const pulse = 1 + Math.sin(this.elapsed * 8) * 0.04;
      runner.shieldMesh.scale.setScalar(pulse);
    } else if (runner.shieldMesh) {
      runner.shieldMesh.visible = false;
    }

    if (hasSpeed || hasJump) {
      if (!runner.buffRingMesh) {
        const ringMat = new THREE.MeshBasicMaterial({
          color: 0x22d3ee,
          transparent: true,
          opacity: 0.78,
          side: THREE.DoubleSide,
        });
        const ring = new THREE.Mesh(new THREE.RingGeometry(0.62, 0.95, 22), ringMat);
        ring.rotation.x = -Math.PI / 2;
        ring.position.y = 0.14;
        runner.rig.root.add(ring);
        runner.buffRingMesh = ring;
      }
      runner.buffRingMesh.visible = true;
      const ringMat = runner.buffRingMesh.material as THREE.MeshBasicMaterial;
      ringMat.color.setHex(hasSpeed ? 0x22d3ee : 0x34d399);
      const pulse = 1 + Math.sin(this.elapsed * 10) * 0.12;
      runner.buffRingMesh.scale.set(pulse, pulse, 1);
    } else if (runner.buffRingMesh) {
      runner.buffRingMesh.visible = false;
    }
  }

  private triggerShockwave(caster: RunnerEntity): void {
    // Visual expanding 3D orange-gold shockwave ring
    const ringGeo = new THREE.RingGeometry(0.55, 0.92, 32);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xf97316,
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
    });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(caster.pos.x, caster.pos.y + 0.35, caster.pos.z);
    this.fxGroup.add(ring);
    this.shockwaves.push({ mesh: ring, age: 0, maxAge: 0.52 });

    const blastRadius = 8.2;
    let hitCount = 0;
    let nearPlayer = caster.state.isPlayer;

    for (const target of this.runners) {
      if (
        target === caster ||
        target.state.eliminated ||
        target.state.finished ||
        target.onWaitingPadId !== null
      ) {
        continue;
      }
      const dx = target.pos.x - caster.pos.x;
      const dy = target.pos.y - caster.pos.y;
      const dz = target.pos.z - caster.pos.z;
      const dist = Math.hypot(dx, dy, dz);
      if (dist <= blastRadius && dist > 0.01) {
        if (target.state.isPlayer) nearPlayer = true;
        if (target.shieldTimer > 0) {
          if (target.state.isPlayer) {
            this.statusBanner = '🛡️ 무적 방패로 충격파를 막아냈습니다!';
            this.statusBannerTimer = 1.6;
          }
          continue;
        }
        const horiz = Math.hypot(dx, dz) || 1;
        const nx = dx / horiz;
        const nz = dz / horiz;
        const falloff = 1 - (dist / blastRadius) * 0.35;
        target.vel.x = nx * 16.2 * falloff;
        target.vel.z = nz * 16.2 * falloff;
        target.vel.y = Math.max(target.vel.y, 7.6 * falloff);
        target.grounded = false;
        target.tumbleTimer = 0.45;
        hitCount += 1;
      }
    }

    if (nearPlayer) {
      soundEngine.playShockwave();
    }
    if (caster.state.isPlayer) {
      this.statusBanner =
        hitCount > 0
          ? `💣 충격파 폭발! 라이벌 ${hitCount}명을 날려버렸습니다!`
          : '💣 충격파 폭발! 주변에 강력한 파동을 방출했습니다!';
      this.statusBannerTimer = 2.0;
    }
  }

  private resolveObstacleCollisions(
    runner: RunnerEntity,
    stage: StageBuildResult,
    prevZ: number
  ): void {
    const shielded = runner.shieldTimer > 0;

    // 1. Bumpers
    for (const b of stage.bumpers) {
      if (runner.pos.y > b.y + b.height + 0.3 || runner.pos.y + 1.5 < b.y) continue;
      const dx = runner.pos.x - b.x;
      const dz = runner.pos.z - b.z;
      const minD = b.radius + 0.48;
      const dSq = dx * dx + dz * dz;
      if (dSq < minD * minD && dSq > 0.0001) {
        const d = Math.sqrt(dSq);
        const nx = dx / d;
        const nz = dz / d;
        runner.pos.x = b.x + nx * (minD + 0.05);
        runner.pos.z = b.z + nz * (minD + 0.05);
        const imp = shielded ? b.impulse * 0.32 : b.impulse;
        runner.vel.x = nx * imp;
        runner.vel.z = nz * imp;
        if (!shielded) {
          runner.vel.y = Math.max(runner.vel.y, 4.5);
          runner.tumbleTimer = 0.25;
        }
        b.pulseTimer = 0.22;
        if (runner.state.isPlayer) soundEngine.playBounce();
      }
    }

    // 2. Rotating Sweepers (line segment distance check)
    for (const sw of stage.sweepers) {
      // Check vertical overlap with runner body (pos.y to pos.y + 1.55)
      if (runner.pos.y > sw.y + sw.beamRadius + 0.18 || runner.pos.y + 1.5 < sw.y - sw.beamRadius) {
        continue;
      }
      const cos = Math.cos(-sw.angle);
      const sin = Math.sin(-sw.angle);
      const rx = runner.pos.x - sw.x;
      const rz = runner.pos.z - sw.z;
      // Rotate runner into sweeper local frame where beam lies on X axis
      const lx = rx * cos - rz * sin;
      const lz = rx * sin + rz * cos;

      const minX = sw.doubleSided ? -sw.length : 0;
      const clampedX = THREE.MathUtils.clamp(lx, minX, sw.length);
      const distX = lx - clampedX;
      const distZ = lz;
      const hitDist = sw.beamRadius + 0.44;
      if (distX * distX + distZ * distZ < hitDist * hitDist) {
        // Compute tangential sweep direction in world space
        const tangentSign = sw.omega >= 0 ? 1 : -1;
        const localPushZ = (lx >= 0 ? -1 : 1) * tangentSign;
        const worldPushX = -sin * localPushZ;
        const worldPushZ = cos * localPushZ;

        if (shielded) {
          runner.vel.x = worldPushX * 3.5;
          runner.vel.z = worldPushZ * 3.5;
        } else {
          runner.vel.x = worldPushX * sw.knockback + (rx / (Math.hypot(rx, rz) + 0.1)) * 4;
          runner.vel.z = worldPushZ * sw.knockback + (rz / (Math.hypot(rx, rz) + 0.1)) * 4;
          runner.vel.y = 5.8;
          runner.grounded = false;
          runner.tumbleTimer = 0.36;
        }
        if (runner.state.isPlayer) soundEngine.playBounce();
      }
    }

    // 3. Swinging Pendulums
    for (const pd of stage.pendulums) {
      const dx = runner.pos.x - pd.curX;
      const dy = runner.pos.y + 0.85 - pd.curY;
      const dz = runner.pos.z - pd.curZ;
      const hitR = pd.ballRadius + 0.46;
      const dSq = dx * dx + dy * dy + dz * dz;
      if (dSq < hitR * hitR && dSq > 0.001) {
        const d = Math.sqrt(dSq);
        if (shielded) {
          runner.vel.x = (dx / d) * 3.5;
          runner.vel.z = (dz / d) * 3.5;
        } else {
          runner.vel.x = (dx / d) * 15.5;
          runner.vel.z = (dz / d) * 12;
          runner.vel.y = 6.2;
          runner.grounded = false;
          runner.tumbleTimer = 0.4;
        }
        if (runner.state.isPlayer) soundEngine.playBounce();
      }
    }

    // 4. Breakable & Solid Doors (Door Dash — 100% sealed side walls + swept row barrier!)
    if (stage.doors.length > 0) {
      // 4A. Hard stadium side-wall boundary clamp along the entire Door Dash corridor so nobody can step/jump outside the edges
      if (stage.stageId === 'door_dash' && runner.pos.z <= 9 && runner.pos.z >= -123) {
        const corridorHalfW = runner.pos.z > -62 ? 11.45 : 9.45;
        if (runner.pos.x > corridorHalfW) {
          runner.pos.x = corridorHalfW;
          runner.vel.x = Math.min(0, runner.vel.x);
        } else if (runner.pos.x < -corridorHalfW) {
          runner.pos.x = -corridorHalfW;
          runner.vel.x = Math.max(0, runner.vel.x);
        }
      }

      // 4B. First check if the runner smashes through any unbroken breakable door (overlap or swept crossing)
      for (const door of stage.doors) {
        if (door.broken || !door.breakable) continue;
        if (runner.pos.y > door.y + door.h + 0.5 || runner.pos.y + 1.5 < door.y) continue;
        const halfW = door.w * 0.5 + 0.22;
        const halfD = door.d * 0.5 + 0.5;
        const hitZ =
          Math.abs(runner.pos.z - door.z) < halfD ||
          (prevZ >= door.z && runner.pos.z <= door.z) ||
          (prevZ <= door.z && runner.pos.z >= door.z);
        if (hitZ && Math.abs(runner.pos.x - door.x) < halfW) {
          door.broken = true;
          door.breakTimer = 0;
          door.velX = (runner.pos.x - door.x) * 2.5 + (Math.random() - 0.5) * 3.0;
          door.velY = 6.2;
          door.velZ = -17.5;
          door.rotSpeedX = -6.5;
          door.rotSpeedZ = (Math.random() - 0.5) * 5.0;
          if (runner.state.isPlayer) soundEngine.playQualify();
        }
      }

      // 4C. Enforce EVERY door row as an airtight edge-to-edge solid wall EXCEPT strictly inside an already-broken door opening!
      const seenRows = new Set<number>();
      for (const sample of stage.doors) {
        if (seenRows.has(sample.row)) continue;
        seenRows.add(sample.row);

        const rowZ = sample.z;
        const wallHalfD = sample.d * 0.5 + 0.48;
        const crossedRow =
          Math.abs(runner.pos.z - rowZ) < wallHalfD ||
          (prevZ >= rowZ && runner.pos.z <= rowZ) ||
          (prevZ <= rowZ && runner.pos.z >= rowZ);

        if (!crossedRow) continue;
        if (runner.pos.y > sample.y + 12.0 || runner.pos.y + 1.5 < sample.y) continue;

        let insideBrokenOpening = false;
        for (const d of stage.doors) {
          if (d.row !== sample.row || !d.broken) continue;
          // Runner must fit strictly inside the broken panel width (cannot squeeze through dividers or side wing walls!)
          if (
            Math.abs(runner.pos.x - d.x) <= Math.max(0.45, d.w * 0.5 - 0.22) &&
            runner.pos.y <= d.y + d.h - 0.1
          ) {
            insideBrokenOpening = true;
            break;
          }
        }

        if (!insideBrokenOpening) {
          const pushSide = prevZ >= rowZ ? 1 : -1;
          runner.pos.z = rowZ + pushSide * (wallHalfD + 0.08);
          runner.vel.z = pushSide * (shielded ? 3.5 : 8.5);
          if (!shielded) {
            runner.vel.y = Math.max(runner.vel.y, 3.2);
            runner.tumbleTimer = 0.22;
          }
          if (runner.state.isPlayer) soundEngine.playBounce();
        }
      }
    }

    // 5. Rolling Giant Snowballs (Tundra Run)
    if (stage.rollingHazards.length > 0) {
      for (const rh of stage.rollingHazards) {
        if (!rh.mesh.visible) continue;
        const dx = runner.pos.x - rh.x;
        const dy = runner.pos.y + 0.85 - rh.y;
        const dz = runner.pos.z - rh.z;
        const hitR = rh.radius + 0.48;
        const dSq = dx * dx + dy * dy + dz * dz;
        if (dSq < hitR * hitR && dSq > 0.001) {
          const d = Math.sqrt(dSq);
          if (shielded) {
            runner.vel.x = (dx / d) * 3.5;
            runner.vel.z = Math.max(2.5, (dz / d) * 3.5);
          } else {
            runner.vel.x = (dx / d) * rh.impulse * 0.75;
            runner.vel.z = Math.max(9.5, (dz / d) * rh.impulse);
            runner.vel.y = 6.6;
            runner.grounded = false;
            runner.tumbleTimer = 0.38;
          }
          if (runner.state.isPlayer) soundEngine.playBounce();
        }
      }
    }
  }

  private resolveGoalsAndPickups(
    runner: RunnerEntity,
    stage: StageBuildResult,
    category: StageCategory
  ): void {
    // Race & Quiz Relay Finish Line
    if (
      (category === 'race' || category === 'quiz_relay') &&
      stage.finishZ !== null &&
      runner.pos.z <= stage.finishZ
    ) {
      if (category === 'quiz_relay' && runner.quizSolvedCount < stage.quizGates.length) {
        // Safety guard: cannot finish without solving Question 10
        return;
      }
      runner.state.finished = true;
      runner.state.finishTimeMs = Math.round(this.roundElapsed * 1000);
      this.qualifiedCount += 1;
      runner.state.roundRank = this.qualifiedCount;

      if (category === 'quiz_relay') {
        const finishBonus = Math.max(20, 120 - (this.qualifiedCount - 1) * 10);
        runner.state.roundScore += finishBonus;
      }

      if (runner.state.isPlayer) {
        this.roundBestRaceMs = runner.state.finishTimeMs;
        soundEngine.playQualify();
        this.spectateTargetId = this.pickDefaultSpectateTarget(runner.state.id);
        this.statusBanner =
          category === 'quiz_relay'
            ? `🏆 10문제 완주! ${this.qualifiedCount}위 도착 · 다른 참가자 관전 중`
            : `통과! ${this.qualifiedCount}위 결승 도착 · 다른 참가자 관전 중`;
        this.statusBannerTimer = 3.2;
        this.flushLocalMotion();
        this.emitHud();
      }
    }

    // Map Power-Up Items (available across all 5 stages!)
    for (const item of stage.powerUps) {
      if (!item.active) continue;
      const dx = runner.pos.x - item.x;
      const dy = runner.pos.y + 0.9 - item.y;
      const dz = runner.pos.z - item.z;
      if (dx * dx + dy * dy + dz * dz <= item.radius * item.radius) {
        item.active = false;
        item.respawnTimer = item.type === 'shockwave' ? 13 : 11;
        item.mesh.visible = false;

        if (item.type === 'speed') {
          runner.speedTimer = 4.5;
          if (runner.state.isPlayer) {
            soundEngine.playPowerUp('speed');
            this.statusBanner = '⚡ 터보 부스트 발동! (4.5초 이동 속도 UP)';
            this.statusBannerTimer = 1.9;
          }
        } else if (item.type === 'jump') {
          runner.jumpTimer = 5.5;
          if (runner.state.isPlayer) {
            soundEngine.playPowerUp('jump');
            this.statusBanner = '🪶 슈퍼 점프 발동! (5.5초 점프력 UP)';
            this.statusBannerTimer = 1.9;
          }
        } else if (item.type === 'shield') {
          runner.shieldTimer = 6.0;
          if (runner.state.isPlayer) {
            soundEngine.playPowerUp('shield');
            this.statusBanner = '🛡️ 무적 방패 활성화! (6초 장애물·충격 방어)';
            this.statusBannerTimer = 1.9;
          }
        } else if (item.type === 'star') {
          runner.itemBonusScore += 20;
          runner.state.roundScore += 20;
          if (runner.state.isPlayer) {
            soundEngine.playPowerUp('star');
            this.statusBanner = '⭐ 보너스 스타 획득! (+20점)';
            this.statusBannerTimer = 1.6;
            this.flushLocalMotion();
          }
        } else if (item.type === 'shockwave') {
          this.triggerShockwave(runner);
        }
      }
    }

    // Collectible Rings (Crown Blitz)
    for (const ring of stage.rings) {
      if (!ring.active) continue;
      const dx = runner.pos.x - ring.x;
      const dy = runner.pos.y + 0.9 - ring.y;
      const dz = runner.pos.z - ring.z;
      if (dx * dx + dy * dy + dz * dz <= ring.radius * ring.radius) {
        ring.active = false;
        ring.respawnTimer = ring.id === 999 ? 8.5 : 5.5;
        runner.state.ringsCollected += 1;
        runner.state.roundScore += ring.value;
        if (runner.state.isPlayer) {
          soundEngine.playRingCollect();
          this.statusBanner = ring.id === 999 ? '메가 크라운 링 획득! (+50점)' : `링 획득! (+${ring.value}점)`;
          this.statusBannerTimer = 1.2;
          this.flushLocalMotion();
        }
      }
    }

    // Solo Final Golden Crown Grab
    if (stage.crownGoal) {
      const dx = runner.pos.x - stage.crownGoal.x;
      const dy = runner.pos.y + 0.9 - stage.crownGoal.y;
      const dz = runner.pos.z - stage.crownGoal.z;
      if (dx * dx + dy * dy + dz * dz <= stage.crownGoal.radius * stage.crownGoal.radius) {
        runner.state.grabbedCrown = true;
        runner.state.finished = true;
        runner.state.finishTimeMs = Math.round(this.roundElapsed * 1000);
        runner.state.roundRank = 1;
        this.qualifiedCount += 1;
        if (runner.state.isPlayer) {
          soundEngine.playVictory();
          this.statusBanner = this.isClassroomRoom && !this.isRoomHost
            ? '황금 크라운 획득! 결과 집계 중...'
            : '황금 크라운 획득!';
          this.statusBannerTimer = 3.0;
          this.flushLocalMotion();
        } else {
          soundEngine.playEliminate();
          this.statusBanner = `${runner.state.name}님이 크라운을 차지했습니다!`;
          this.statusBannerTimer = 3.0;
        }
        if (!this.isClassroomRoom || this.isRoomHost) {
          this.finishRound();
        } else {
          this.waitingForHostResult = true;
        }
      }
    }
  }

  private computeBotSteering(
    bot: RunnerEntity,
    stage: StageBuildResult,
    category: StageCategory,
    dt: number,
    outDir: THREE.Vector3
  ): void {
    bot.aiDecisionTimer -= dt;

    if (category === 'quiz_relay') {
      const secIdx = this.quizSectionIdx;
      const gate = stage.quizGates[secIdx];
      const nextGate = stage.quizGates[secIdx + 1];
      if (!gate) return;

      // Stand still on the starting line during countdown
      if (this.quizSubPhase === 'align_countdown') {
        outDir.set(0, 0, 0);
        return;
      }

      // If bot already solved current quiz gate, run into the Spacious Next Waiting Plaza and claim an EMPTY waiting pad!
      if (bot.quizSolvedCount > secIdx) {
        if (nextGate) {
          if (bot.onWaitingPadId !== null) {
            // Already standing safely on a claimed waiting pad! Wait calmly for simultaneous start
            outDir.set(0, 0, 0);
            if (bot.grounded && bot.aiJumpCooldown <= 0 && this.rng() < 0.015) {
              bot.jumpBufferTimer = 0.08;
              bot.aiJumpCooldown = 1.8;
            }
            return;
          }
          // Find nearest unoccupied waiting pad in gate.nextWaitingPads
          let targetPadX = nextGate.waitCenterX + bot.aiLaneOffset * 0.7;
          let targetPadZ = nextGate.waitCenterZ;
          let bestDist = Infinity;
          for (const pad of gate.nextWaitingPads) {
            if (pad.occupantId !== null && pad.occupantId !== bot.state.id) continue;
            const d = Math.hypot(pad.x - bot.pos.x, pad.z - bot.pos.z);
            if (d < bestDist) {
              bestDist = d;
              targetPadX = pad.x;
              targetPadZ = pad.z;
            }
          }
          const dx = targetPadX - bot.pos.x;
          const dz = targetPadZ - bot.pos.z;
          if (Math.hypot(dx, dz) > 0.65) {
            outDir.set(dx, 0, dz).normalize();
          } else {
            outDir.set(0, 0, 0);
          }
        } else {
          // Final sprint across Grand Finish Line after Q10!
          const finishX = gate.nextWaitCenterX + bot.aiLaneOffset * 0.4;
          outDir.set(finishX - bot.pos.x, 0, -12).normalize();
        }
        return;
      }

      // Bot has NOT solved Question (secIdx+1) yet: sprint to Quiz Gate, pause to think & solve!
      const distToGateZ = bot.pos.z - gate.quizGateZ;
      const distToGateX = Math.abs(bot.pos.x - gate.gateCenterX);
      if (distToGateZ <= 2.8 && distToGateX <= 9.5 && Math.abs(bot.pos.y - gate.gateY) <= 4.0) {
        outDir.set(0, 0, 0);
        if (!bot.quizAiThinking) {
          bot.quizAiThinking = true;
          bot.quizAiThinkTimer = 2.2 + (1.25 - bot.aiSkill) * 5.2 + this.rng() * 3.0;
        } else {
          bot.quizAiThinkTimer -= dt;
          if (bot.quizAiThinkTimer <= 0) {
            bot.quizAiThinking = false;
            bot.quizSolvedCount = secIdx + 1;
            this.quizSectionPassCount += 1;
            const speedBonus = this.computeQuizSpeedBonus(
              this.quizSectionTimeLeft,
              this.quizSectionTimeLimitSec
            );
            const orderBonus = Math.max(10, 50 - (this.quizSectionPassCount - 1) * 5);
            bot.state.roundScore += 100 + speedBonus + orderBonus;
          }
        }
        return;
      }

      // Follow 2D/3D sideways & vertical jump-climb waypoints sequentially!
      if (bot.aiDecisionTimer <= 0) {
        bot.aiDecisionTimer = 0.4 + this.rng() * 0.4;
        bot.aiLaneOffset = THREE.MathUtils.clamp(
          bot.aiLaneOffset + (this.rng() - 0.5) * 2.8,
          -2.6,
          2.6
        );
      }

      const wps = gate.waypoints;
      if (wps.length > 0) {
        while (
          bot.quizWaypointIdx < wps.length - 1 &&
          Math.hypot(
            wps[bot.quizWaypointIdx].x - bot.pos.x,
            wps[bot.quizWaypointIdx].z - bot.pos.z
          ) < 4.2 &&
          bot.pos.y >= wps[bot.quizWaypointIdx].y - 1.2
        ) {
          bot.quizWaypointIdx += 1;
        }
      }

      const curWp = wps[Math.min(bot.quizWaypointIdx, Math.max(0, wps.length - 1))];
      let navX = curWp ? curWp.x : gate.gateCenterX;
      let navZ = curWp ? curWp.z : gate.quizGateZ;
      const navY = curWp ? curWp.y : gate.gateY;
      let targetX = navX + bot.aiLaneOffset * 0.45;
      let targetZ = navZ;

      // Track any moving platform directly ahead
      let nearbyMoving: PlatformCollider | undefined;
      for (const p of stage.platforms) {
        if (p.movingX && Math.hypot(bot.pos.x - p.x, bot.pos.z - p.z) < 10.5) {
          nearbyMoving = p;
          targetX = p.x;
          targetZ = p.z;
          break;
        }
      }

      for (const b of stage.bumpers) {
        const dz = bot.pos.z - b.z;
        const dx = bot.pos.x - b.x;
        if (Math.hypot(dx, dz) < b.radius + 2.2) {
          targetX += dx >= 0 ? 2.6 : -2.6;
        }
      }

      const steerDx = targetX - bot.pos.x;
      const steerDz = targetZ - bot.pos.z;
      if (Math.hypot(steerDx, steerDz) > 0.05) {
        outDir.set(steerDx, 0, steerDz).normalize();
      } else {
        outDir.set(0, 0, -1);
      }

      if (bot.grounded && bot.aiJumpCooldown <= 0) {
        let shouldJump = false;
        if (curWp?.jump && navY > bot.pos.y + 0.35 && Math.hypot(navX - bot.pos.x, navZ - bot.pos.z) < 7.8) {
          shouldJump = true;
        }
        for (const sw of stage.sweepers) {
          if (Math.hypot(bot.pos.x - sw.x, bot.pos.z - sw.z) < sw.length + 0.8) {
            if (this.rng() < 0.09 * bot.aiSkill) shouldJump = true;
          }
        }
        if (nearbyMoving && Math.hypot(bot.pos.x - nearbyMoving.x, bot.pos.z - nearbyMoving.z) > 4.2) {
          shouldJump = true;
        }
        if (shouldJump) {
          bot.jumpBufferTimer = 0.1;
          bot.aiJumpCooldown = 0.55;
        }
      }
      return;
    }

    if (category === 'race' && stage.finishZ !== null) {
      if (bot.aiDecisionTimer <= 0) {
        bot.aiDecisionTimer = 0.45 + this.rng() * 0.45;
        bot.aiLaneOffset = THREE.MathUtils.clamp(
          bot.aiLaneOffset + (this.rng() - 0.5) * 4.5,
          -7.2,
          7.2
        );
      }

      // Steer toward finish with slight lane weaving and stage-specific tracking
      let targetX = bot.aiLaneOffset;
      if (stage.stageId === 'obstacle_sprint' && bot.pos.z < -68 && bot.pos.z > -84) {
        const bridge = stage.platforms.find((p) => p.id === 'moving_bridge');
        if (bridge) targetX = bridge.x;
      } else if (stage.stageId === 'whirly_seesaw' && bot.pos.z < -10 && bot.pos.z > -48) {
        const nextSS = stage.seesaws.find((s) => s.z < bot.pos.z + 2);
        if (nextSS) targetX = nextSS.x + (this.rng() - 0.5) * 2;
      } else if (stage.stageId === 'door_dash' && stage.doors.length > 0) {
        // Aim at an already-broken door in the nearest row ahead, otherwise pick a door slot
        const aheadDoors = stage.doors.filter((d) => d.z < bot.pos.z - 0.5 && d.z > bot.pos.z - 22);
        if (aheadDoors.length > 0) {
          const nearestRowZ = Math.max(...aheadDoors.map((d) => d.z));
          const rowDoors = aheadDoors.filter((d) => Math.abs(d.z - nearestRowZ) < 1);
          const openDoor = rowDoors.find((d) => d.broken);
          if (openDoor) {
            targetX = openDoor.x;
          } else {
            const pick =
              rowDoors.find((d) => d.breakable && this.rng() < 0.35 * bot.aiSkill) ||
              rowDoors[Math.abs(Math.floor(bot.aiLaneOffset * 3)) % rowDoors.length];
            if (pick) targetX = pick.x;
          }
        }
      } else if (stage.stageId === 'tip_toe' && stage.tipToeTiles.length > 0 && bot.pos.z > -82) {
        // Steer toward discovered safe tiles ahead, or cautiously scout next row
        const nextTiles = stage.tipToeTiles.filter(
          (t) => t.state !== 'gone' && t.z < bot.pos.z - 1.2 && t.z > bot.pos.z - 9.5
        );
        const discoveredAhead = nextTiles.filter((t) => t.discovered);
        if (discoveredAhead.length > 0) {
          let best = discoveredAhead[0];
          let bestD = Infinity;
          for (const t of discoveredAhead) {
            const d = Math.abs(t.x - bot.pos.x);
            if (d < bestD) {
              bestD = d;
              best = t;
            }
          }
          targetX = best.x;
        } else if (nextTiles.length > 0) {
          const safeCandidates = nextTiles.filter((t) => t.safe);
          const pick =
            safeCandidates.length > 0 && this.rng() < 0.45 + bot.aiSkill * 0.35
              ? safeCandidates[0]
              : nextTiles[Math.abs(Math.floor(bot.aiLaneOffset * 2)) % nextTiles.length];
          if (pick) targetX = pick.x;
        }
      } else if (stage.stageId === 'big_fans') {
        const nextFan = stage.turntables.find((t) => t.z < bot.pos.z + 1.5 && t.z > bot.pos.z - 18);
        if (nextFan) targetX = nextFan.x;
      } else if (stage.stageId === 'lily_leapers') {
        const nextPad = stage.platforms.find(
          (p) => p.bouncy && p.baseZ < bot.pos.z - 1.0 && p.baseZ > bot.pos.z - 16
        );
        if (nextPad) targetX = nextPad.baseX;
      } else if (stage.stageId === 'slime_climb') {
        if (bot.pos.z < -48 && bot.pos.z > -72) {
          const nextShift = stage.platforms.find(
            (p) => p.movingX && p.baseZ < bot.pos.z + 2 && p.baseZ > bot.pos.z - 16
          );
          if (nextShift) targetX = nextShift.x;
        } else if (bot.pos.z < -99 && bot.pos.z > -124) {
          targetX = bot.aiLaneOffset >= 0 ? 4.4 : -4.4;
        }
      } else if (stage.stageId === 'starchart_highway' && bot.pos.z < -53 && bot.pos.z > -92) {
        const nextHover = stage.platforms.find(
          (p) => p.movingX && p.baseZ < bot.pos.z + 2 && p.baseZ > bot.pos.z - 16
        );
        if (nextHover) targetX = nextHover.x;
      }

      // Avoid bumpers & rolling snowballs directly ahead
      for (const b of stage.bumpers) {
        const dz = bot.pos.z - b.z;
        const dx = bot.pos.x - b.x;
        if (dz > 0 && dz < 4.5 && Math.abs(dx) < b.radius + 1.2) {
          targetX += dx >= 0 ? 3.5 : -3.5;
        }
      }
      for (const rh of stage.rollingHazards) {
        if (!rh.mesh.visible) continue;
        const dz = bot.pos.z - rh.z;
        const dx = bot.pos.x - rh.x;
        if (dz > -1 && dz < 11 && Math.abs(dx) < rh.radius + 1.6) {
          targetX += dx >= 0 ? 4.2 : -4.2;
        }
      }

      outDir.set(targetX - bot.pos.x, 0, -10).normalize();

      // Jump across gaps or near sweepers
      if (bot.grounded && bot.aiJumpCooldown <= 0) {
        let nearGap =
          (stage.stageId === 'obstacle_sprint' && (Math.abs(bot.pos.z + 73.5) < 1.6 || Math.abs(bot.pos.z + 83.5) < 1.6)) ||
          (stage.stageId === 'whirly_seesaw' && Math.abs(bot.pos.z + 102) < 2.2) ||
          (stage.stageId === 'slime_climb' && (Math.abs(bot.pos.z + 49.5) < 1.6 || Math.abs(bot.pos.z + 60) < 1.6)) ||
          (stage.stageId === 'starchart_highway' &&
            (Math.abs(bot.pos.z + 55) < 1.8 || Math.abs(bot.pos.z + 67) < 1.8 || Math.abs(bot.pos.z + 79) < 1.8 || Math.abs(bot.pos.z + 91) < 1.8)) ||
          (stage.stageId === 'lily_leapers' && (Math.abs(bot.pos.z + 6.5) < 1.8 || Math.abs(bot.pos.z + 55) < 1.8 || Math.abs(bot.pos.z + 103) < 1.8));
        if (stage.stageId === 'big_fans') {
          const curFan = stage.turntables.find(
            (t) => Math.hypot(bot.pos.x - t.x, bot.pos.z - t.z) <= t.radius + 0.8
          );
          if (curFan && bot.pos.z < curFan.z - curFan.radius + 2.2) {
            nearGap = true;
          } else if (Math.abs(bot.pos.z + 7.5) < 1.8 || Math.abs(bot.pos.z + 56.5) < 1.8 || Math.abs(bot.pos.z + 104) < 1.8) {
            nearGap = true;
          }
        }
        let nearSweeper = false;
        for (const sw of stage.sweepers) {
          if (Math.hypot(bot.pos.x - sw.x, bot.pos.z - sw.z) < sw.length + 0.8) {
            nearSweeper = this.rng() < 0.08 * bot.aiSkill;
          }
        }
        if (nearGap || nearSweeper) {
          bot.jumpBufferTimer = 0.1;
          bot.aiJumpCooldown = 0.6;
        }
      }
    } else if (stage.stageId === 'hex_drop') {
      // Find nearest solid hex tile on same layer
      if (bot.aiDecisionTimer <= 0) {
        bot.aiDecisionTimer = 0.22 + this.rng() * 0.25;
        let bestDist = Infinity;
        let bestTile = null;
        for (const tile of stage.hexTiles) {
          if (tile.state !== 'solid') continue;
          if (Math.abs(tile.y - bot.pos.y) > 2.2) continue;
          const d = Math.hypot(tile.x - bot.pos.x, tile.z - bot.pos.z);
          if (d > 1.2 && d < bestDist) {
            bestDist = d;
            bestTile = tile;
          }
        }
        if (bestTile) {
          bot.aiTargetX = bestTile.x;
          bot.aiTargetZ = bestTile.z;
        } else {
          bot.aiTargetX = 0;
          bot.aiTargetZ = 0;
        }
      }
      outDir.set(bot.aiTargetX - bot.pos.x, 0, bot.aiTargetZ - bot.pos.z);
      if (outDir.lengthSq() > 0.1) outDir.normalize();
      if (bot.grounded && bot.aiJumpCooldown <= 0 && this.rng() < 0.045) {
        bot.jumpBufferTimer = 0.1;
        bot.aiJumpCooldown = 0.55;
      }
    } else if (stage.stageId === 'jump_sweeper') {
      // Stay on a safe non-falling ring tile at radius ~6.2 - 9.5
      const curDist = Math.hypot(bot.pos.x, bot.pos.z);
      const curAngle = Math.atan2(bot.pos.z, bot.pos.x);
      const targetRad = 6.2;
      const desiredAngle = curAngle + 0.35;
      outDir.set(
        Math.cos(desiredAngle) * targetRad - bot.pos.x,
        0,
        Math.sin(desiredAngle) * targetRad - bot.pos.z
      );
      if (curDist < 4.5) {
        outDir.set(bot.pos.x, 0, bot.pos.z);
      }
      if (outDir.lengthSq() > 0.01) outDir.normalize();

      // Jump when low sweeper approaches bot's angle
      const lowBar = stage.sweepers[0];
      if (lowBar && bot.grounded && bot.aiJumpCooldown <= 0) {
        const botA = Math.atan2(bot.pos.z, bot.pos.x);
        const diff1 = Math.abs(Math.atan2(Math.sin(botA + lowBar.angle), Math.cos(botA + lowBar.angle)));
        const diff2 = Math.abs(Math.atan2(Math.sin(botA + lowBar.angle + Math.PI), Math.cos(botA + lowBar.angle + Math.PI)));
        if (Math.min(diff1, diff2) < 0.38) {
          if (this.rng() < 0.72 + bot.aiSkill * 0.24) {
            bot.jumpBufferTimer = 0.1;
            bot.aiJumpCooldown = 0.52;
          }
        }
      }
    } else {
      // Crown Blitz: chase nearest active ring or climb toward crown!
      if (bot.aiDecisionTimer <= 0) {
        bot.aiDecisionTimer = 0.35 + this.rng() * 0.35;
        if (stage.crownGoal && bot.pos.y > 1.8 && this.rng() < 0.75) {
          bot.aiTargetX = stage.crownGoal.x;
          bot.aiTargetZ = stage.crownGoal.z;
        } else {
          let bestScore = -Infinity;
          for (const ring of stage.rings) {
            if (!ring.active) continue;
            const d = Math.hypot(ring.x - bot.pos.x, ring.z - bot.pos.z);
            const score = ring.value * 1.4 - d;
            if (score > bestScore) {
              bestScore = score;
              bot.aiTargetX = ring.x;
              bot.aiTargetZ = ring.z;
            }
          }
        }
      }
      outDir.set(bot.aiTargetX - bot.pos.x, 0, bot.aiTargetZ - bot.pos.z);
      if (outDir.lengthSq() > 0.1) outDir.normalize();
      if (bot.grounded && bot.aiJumpCooldown <= 0 && this.rng() < 0.04) {
        bot.jumpBufferTimer = 0.1;
        bot.aiJumpCooldown = 0.75;
      }
    }
  }

  private updateChaseCamera(dt: number): void {
    const sinY = Math.sin(this.camYaw);
    const cosY = Math.cos(this.camYaw);
    const player = this.runners.find((r) => r.state.isPlayer);
    const canSpectateNow =
      this.isSpectator || Boolean(player && (player.state.finished || player.state.eliminated));

    if (canSpectateNow) {
      if (this.spectateTargetId === 'overview') {
        // Elevated broadcast overview following the lead active runner or arena center
        const active = this.runners.filter((r) => !r.state.eliminated && !r.state.finished);
        const pool = active.length > 0 ? active : this.runners.filter((r) => !r.state.eliminated);
        let focusX = this.activeStage?.arenaCenter.x ?? 0;
        let focusY = this.activeStage?.arenaCenter.y ?? 2;
        let focusZ = this.activeStage?.arenaCenter.z ?? 0;
        if (pool.length > 0) {
          const lead =
            this.activeStage &&
            (STAGE_MAP[this.activeStage.stageId].category === 'race' ||
              STAGE_MAP[this.activeStage.stageId].category === 'quiz_relay')
              ? pool.reduce((best, cur) => (cur.pos.z < best.pos.z ? cur : best), pool[0])
              : pool[0];
          focusX = lead.pos.x;
          focusY = lead.pos.y;
          focusZ = lead.pos.z;
        }
        const dist = 24;
        const height = 16;
        _camTargetPos.set(focusX + sinY * dist, focusY + height, focusZ + cosY * dist);
        _camLookTarget.set(focusX, focusY + 1.5, focusZ);
        this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, _camTargetPos.x, 5.5, dt);
        this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, _camTargetPos.y, 5.5, dt);
        this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, _camTargetPos.z, 5.5, dt);
        this.camera.lookAt(_camLookTarget);
        return;
      }

      let spectateRunner = this.runners.find(
        (r) => r.state.id === this.spectateTargetId && !r.state.eliminated
      );
      if (!spectateRunner) {
        spectateRunner =
          this.runners.find((r) => !r.state.eliminated && !r.state.finished) ||
          this.runners.find((r) => !r.state.eliminated) ||
          player ||
          this.runners[0];
        if (spectateRunner) {
          this.spectateTargetId = spectateRunner.state.id;
        }
      }
      if (!spectateRunner) return;

      const dist = 11.4;
      const height = 5.8;
      _camTargetPos.set(
        spectateRunner.pos.x + sinY * dist,
        spectateRunner.pos.y + height,
        spectateRunner.pos.z + cosY * dist
      );
      _camLookTarget.set(
        spectateRunner.pos.x - sinY * 3.0,
        spectateRunner.pos.y + 1.5,
        spectateRunner.pos.z - cosY * 3.0
      );
      this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, _camTargetPos.x, 7.5, dt);
      this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, _camTargetPos.y, 6.5, dt);
      this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, _camTargetPos.z, 7.5, dt);
      this.camera.lookAt(_camLookTarget);
      return;
    }

    const targetRunner = player || this.runners.find((r) => !r.state.eliminated);
    if (!targetRunner) return;

    const dist = 10.6;
    const height = 5.2;

    _camTargetPos.set(
      targetRunner.pos.x + sinY * dist,
      targetRunner.pos.y + height,
      targetRunner.pos.z + cosY * dist
    );
    _camLookTarget.set(
      targetRunner.pos.x - sinY * 3.2,
      targetRunner.pos.y + 1.5,
      targetRunner.pos.z - cosY * 3.2
    );

    this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, _camTargetPos.x, 7.5, dt);
    this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, _camTargetPos.y, 6.5, dt);
    this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, _camTargetPos.z, 7.5, dt);
    this.camera.lookAt(_camLookTarget);

    // Subtle FOV widen during dive, Turbo Boost, or high speed
    const speed = Math.hypot(targetRunner.vel.x, targetRunner.vel.z);
    const targetFov =
      targetRunner.speedTimer > 0
        ? 64
        : targetRunner.diveTimer > 0
        ? 63
        : 56 + Math.min(5, Math.max(0, speed - 9) * 0.9);
    if (Math.abs(this.camera.fov - targetFov) > 0.05) {
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 7, dt);
      this.camera.updateProjectionMatrix();
    }
  }

  private checkRoundEndConditions(dt: number): void {
    const stage = this.activeStage;
    const config = this.config;
    if (!stage || !config) return;
    const stageMeta = STAGE_MAP[stage.stageId];

    const aliveRunners = this.runners.filter((r) => !r.state.eliminated);
    const finishedRunners = this.runners.filter((r) => r.state.finished);

    let shouldEnd = this.roundTimeLeft <= 0;

    if (stageMeta.category === 'quiz_relay') {
      if (finishedRunners.length >= this.runners.length) {
        shouldEnd = true;
      } else if (
        !this.isClassroomRoom &&
        finishedRunners.some((r) => r.state.isPlayer) &&
        this.roundTimeLeft > 10.5
      ) {
        // Give solo player 10s to enjoy spectating remaining racers cross the finish line
        this.roundTimeLeft = Math.min(this.roundTimeLeft, 10.0);
      }
    } else if (stageMeta.category === 'race') {
      if (isKnockoutMode(config.mode) && this.qualifiedCount >= this.qualifyQuota) {
        shouldEnd = true;
      } else if (finishedRunners.length >= this.runners.length) {
        shouldEnd = true;
      } else if (
        !this.isClassroomRoom &&
        finishedRunners.some((r) => r.state.isPlayer) &&
        this.roundElapsed > 8 &&
        this.roundTimeLeft > 10.5 &&
        (!isKnockoutMode(config.mode) ||
          this.qualifiedCount >= Math.max(1, this.qualifyQuota - 2))
      ) {
        // Give solo player a fun spectating window before tallying
        this.roundTimeLeft = Math.min(this.roundTimeLeft, 10.0);
      }
    } else if (stageMeta.category === 'survival') {
      if (isKnockoutMode(config.mode)) {
        if (aliveRunners.length <= this.qualifyQuota || aliveRunners.length <= 1) {
          shouldEnd = true;
        }
      } else if (config.mode === 'solo_cumulative') {
        if (aliveRunners.length <= 1) {
          shouldEnd = true;
        }
      } else {
        // Team survival: end if <= 1 team has survivors left
        const aliveTeams = new Set(aliveRunners.map((r) => r.state.teamId));
        if (aliveTeams.size <= 1) {
          shouldEnd = true;
        }
      }
    }

    // In classroom rooms, ONLY the host (teacher) computes and publishes authoritative round results.
    // Non-host students wait for the host's identical result (with an 8s safety fallback if host disconnects).
    if (this.isClassroomRoom && !this.isRoomHost) {
      if (shouldEnd || this.waitingForHostResult) {
        if (!this.waitingForHostResult) {
          this.waitingForHostResult = true;
          this.flushLocalMotion();
        }
        this.hostResultWaitElapsed += dt;
        this.statusBanner = '최종 순위 집계 중...';
        this.statusBannerTimer = 1.0;
        if (this.hostResultWaitElapsed >= 8.0) {
          this.finishRound();
        }
      }
      return;
    }

    if (shouldEnd) {
      if (this.isClassroomRoom && this.isRoomHost) {
        // Brief 0.35s grace window so students' final finish/score packets arrive before tallying
        this.hostFinishGraceTimer += dt;
        if (this.hostFinishGraceTimer < 0.35) {
          return;
        }
      }
      this.finishRound();
    }
  }

  private computeTeamStandings(): TeamStanding[] {
    if (!this.config || this.config.mode !== 'team_cumulative') return [];
    const standings: TeamStanding[] = [];
    const count = Math.max(2, Math.min(TEAMS.length, this.config.teamCount));
    for (let tid = 0; tid < count; tid++) {
      const teamMeta = TEAMS[tid];
      const members = this.participants.filter((p) => p.teamId === tid);
      const roundScore = members.reduce((s, m) => s + m.roundScore, 0);
      const cumulativeScore = members.reduce((s, m) => s + m.cumulativeScore, 0);
      const aliveCount = members.filter((m) => !m.eliminated).length;
      standings.push({
        teamId: tid,
        name: teamMeta.name,
        hex: teamMeta.hex,
        roundScore,
        cumulativeScore,
        aliveCount,
        eliminated: this.eliminatedTeams.has(tid),
      });
    }
    return standings.sort((a, b) => {
      if (a.eliminated !== b.eliminated) return a.eliminated ? 1 : -1;
      const totalB = b.cumulativeScore + (this.phase === 'playing' ? b.roundScore : 0);
      const totalA = a.cumulativeScore + (this.phase === 'playing' ? a.roundScore : 0);
      return totalB - totalA;
    });
  }

  private finishRound(): void {
    if (this.phase !== 'playing' || !this.config || !this.activeStage) return;
    this.phase = 'round_result';
    this.callbacks.onPhaseChange('round_result');

    const stageMeta = STAGE_MAP[this.activeStage.stageId];
    const isFinalRound = this.currentRoundIdx === this.playlist.length - 1;
    const activeRunners = this.runners;
    const activeCount = activeRunners.length;
    const activeOrderMap = new Map<string, number>();

    // 1. Strict deterministic per-round ranking among participants who played THIS round
    const rankedRunners = [...activeRunners].sort((a, b) => {
      if (a.state.grabbedCrown !== b.state.grabbedCrown) return a.state.grabbedCrown ? -1 : 1;
      if (stageMeta.category === 'quiz_relay') {
        if (b.state.roundScore !== a.state.roundScore) return b.state.roundScore - a.state.roundScore;
        if (b.quizSolvedCount !== a.quizSolvedCount) return b.quizSolvedCount - a.quizSolvedCount;
        if (a.state.finished !== b.state.finished) return a.state.finished ? -1 : 1;
        if (a.state.finished && b.state.finished) {
          return (a.state.finishTimeMs ?? 999999) - (b.state.finishTimeMs ?? 999999);
        }
        return a.pos.z - b.pos.z;
      }
      if (stageMeta.category === 'race') {
        if (a.state.finished !== b.state.finished) return a.state.finished ? -1 : 1;
        if (a.state.finished && b.state.finished) {
          const tDiff = (a.state.finishTimeMs ?? 999999) - (b.state.finishTimeMs ?? 999999);
          if (tDiff !== 0) return tDiff;
        }
        if (Math.abs(a.pos.z - b.pos.z) > 0.05) return a.pos.z - b.pos.z;
        return b.state.roundScore - a.state.roundScore;
      }
      if (stageMeta.category === 'survival') {
        if (a.state.eliminated !== b.state.eliminated) return a.state.eliminated ? 1 : -1;
        if (!a.state.eliminated) {
          // Survivors: higher floor (Hex-A-Drop) or higher item bonus ranks ahead
          if (Math.abs(b.pos.y - a.pos.y) > 1.5) return b.pos.y - a.pos.y;
          return b.state.roundScore - a.state.roundScore;
        }
        // Eliminated during survival: longer survival time ranks ahead
        if (Math.abs(b.state.survivedSec - a.state.survivedSec) > 0.01) {
          return b.state.survivedSec - a.state.survivedSec;
        }
        return b.state.roundScore - a.state.roundScore;
      }
      // Crown Blitz / Points Final: collected rings + item points, tie-break by height
      if (b.state.roundScore !== a.state.roundScore) return b.state.roundScore - a.state.roundScore;
      return b.pos.y - a.pos.y;
    });

    rankedRunners.forEach((r, idx) => {
      activeOrderMap.set(r.state.id, idx);
    });

    // 2. Unified monotonic, round-scaled scoring formula (identical for host, remote students, and bots)
    // Round weight increases +25% each round so surviving deeper into the tournament is clearly rewarded.
    const roundWeight = 1 + this.currentRoundIdx * 0.25;
    const finishDist = Math.abs(this.activeStage.finishZ || 140);

    rankedRunners.forEach((r, idx) => {
      const placementRatio = activeCount <= 1 ? 1 : (activeCount - 1 - idx) / (activeCount - 1);
      // 1st gets 100 * roundWeight, last active gets 30 * roundWeight
      const placementPts = Math.round((30 + placementRatio * 70) * roundWeight);
      const collectedBonus = Math.max(0, r.state.roundScore);

      if (stageMeta.category === 'quiz_relay') {
        // Quiz Relay: preserve exact quiz + speed + finish bonus points earned across all 10 gates
        r.state.roundScore = collectedBonus;
      } else if (stageMeta.category === 'race') {
        const progress = THREE.MathUtils.clamp(-r.pos.z / finishDist, 0, 0.95);
        const completionBonus = r.state.finished ? 25 : Math.round(progress * 15);
        const starBonus = Math.min(100, collectedBonus);
        r.state.roundScore = placementPts + completionBonus + starBonus;
      } else if (stageMeta.category === 'survival') {
        const survivalBonus = r.state.eliminated
          ? Math.min(20, Math.round(r.state.survivedSec * 0.4))
          : 30;
        const starBonus = Math.min(100, collectedBonus);
        r.state.roundScore = placementPts + survivalBonus + starBonus;
      } else {
        // Crown Blitz: collected rings/stars + 50% placement score + 120 crown victory bonus
        const crownBonus = r.state.grabbedCrown ? 120 : 0;
        r.state.roundScore = collectedBonus + Math.round(placementPts * 0.5) + crownBonus;
      }

      r.state.cumulativeScore += r.state.roundScore;
    });

    // 3. Apply qualification / elimination rules & record exact eliminatedRound
    if (isKnockoutMode(this.config.mode)) {
      const aliveCountInRound = rankedRunners.filter((r) => !r.state.eliminated).length;
      rankedRunners.forEach((r, idx) => {
        let shouldEliminate = false;
        if (stageMeta.category === 'survival') {
          if (aliveCountInRound > 0) {
            shouldEliminate = idx >= this.qualifyQuota || r.state.eliminated;
          } else {
            // Edge case: everyone fell simultaneously — top qualifyQuota by survival time advance
            shouldEliminate = idx >= this.qualifyQuota;
          }
        } else {
          shouldEliminate = idx >= this.qualifyQuota;
        }
        r.state.eliminated = shouldEliminate;
        if (shouldEliminate && r.state.eliminatedRound === undefined) {
          r.state.eliminatedRound = this.currentRoundIdx + 1;
        }
      });
    } else if (this.config.mode === 'solo_cumulative' || this.config.mode === 'quiz_relay') {
      // Solo Cumulative & Quiz Relay: NO elimination between rounds
      rankedRunners.forEach((r) => {
        r.state.eliminated = false;
      });
    } else {
      // Team Cumulative Mode: revive runners who fell in survival unless their team gets eliminated
      rankedRunners.forEach((r) => {
        r.state.eliminated = false;
      });
      if (this.config.teamElimination && !isFinalRound) {
        const activeTeams = this.computeTeamStandings().filter((t) => !t.eliminated);
        if (activeTeams.length > 2) {
          const worstTeam = activeTeams[activeTeams.length - 1];
          this.eliminatedTeams.add(worstTeam.teamId);
          this.participants
            .filter((p) => p.teamId === worstTeam.teamId)
            .forEach((p) => {
              p.eliminated = true;
              if (p.eliminatedRound === undefined) {
                p.eliminatedRound = this.currentRoundIdx + 1;
              }
            });
        }
      }
    }

    // 4. Compute strict global total-order ranking (1..N without collisions across ALL participants)
    const currentRoundNumber = this.currentRoundIdx + 1;
    const globallyOrdered = [...this.participants].sort((a, b) => {
      if (isKnockoutMode(this.config!.mode)) {
        // Tier 1: Survivors/qualified players first
        if (a.eliminated !== b.eliminated) return a.eliminated ? 1 : -1;
        if (!a.eliminated) {
          const ordA = activeOrderMap.get(a.id) ?? 9999;
          const ordB = activeOrderMap.get(b.id) ?? 9999;
          if (ordA !== ordB) return ordA - ordB;
          return b.cumulativeScore - a.cumulativeScore;
        }
        // Tier 2: Players eliminated in LATER rounds always rank above those eliminated in EARLIER rounds
        const elimRoundA = a.eliminatedRound ?? 0;
        const elimRoundB = b.eliminatedRound ?? 0;
        if (elimRoundA !== elimRoundB) return elimRoundB - elimRoundA;
        // Tier 3: Within the same elimination round, use this round's order if eliminated now, else cumulativeScore
        if (elimRoundA === currentRoundNumber) {
          const ordA = activeOrderMap.get(a.id) ?? 9999;
          const ordB = activeOrderMap.get(b.id) ?? 9999;
          if (ordA !== ordB) return ordA - ordB;
        }
        if (b.cumulativeScore !== a.cumulativeScore) return b.cumulativeScore - a.cumulativeScore;
        return a.roundRank - b.roundRank;
      }

      if (this.config!.mode === 'solo_cumulative' || this.config!.mode === 'quiz_relay') {
        // Solo Cumulative & Quiz Relay: strict cumulativeScore descending, tie-break by current round placement
        if (b.cumulativeScore !== a.cumulativeScore) return b.cumulativeScore - a.cumulativeScore;
        const ordA = activeOrderMap.get(a.id) ?? 9999;
        const ordB = activeOrderMap.get(b.id) ?? 9999;
        if (ordA !== ordB) return ordA - ordB;
        return b.roundScore - a.roundScore;
      }

      // Team cumulative mode: active round order first, then cumulative score
      const ordA = activeOrderMap.get(a.id);
      const ordB = activeOrderMap.get(b.id);
      if (ordA !== undefined && ordB !== undefined && ordA !== ordB) return ordA - ordB;
      if (ordA !== undefined && ordB === undefined) return -1;
      if (ordA === undefined && ordB !== undefined) return 1;
      return b.cumulativeScore - a.cumulativeScore;
    });

    globallyOrdered.forEach((p, idx) => {
      p.roundRank = idx + 1;
    });
    this.participants = globallyOrdered;

    const playerState = this.participants.find((p) => p.isPlayer);
    const teamStandings = this.computeTeamStandings();

    let winnerName = globallyOrdered[0]?.name || '우승자';
    let winnerTeamId: number | null = null;
    let playerWonCrown = false;

    if (this.config.mode === 'team_cumulative') {
      const topTeam = teamStandings[0];
      winnerTeamId = topTeam?.teamId ?? 0;
      winnerName = topTeam?.name || '우승 팀';
      playerWonCrown = Boolean(playerState && isFinalRound && playerState.teamId === winnerTeamId);
    } else {
      playerWonCrown = Boolean(
        playerState && isFinalRound && !playerState.eliminated && playerState.roundRank === 1
      );
    }

    const matchEndedEarly = Boolean(
      !this.isClassroomRoom && playerState && !isFinalRound && playerState.eliminated
    );

    if (playerWonCrown) {
      soundEngine.playVictory();
    } else if (playerState?.eliminated) {
      soundEngine.playEliminate();
    } else {
      soundEngine.playQualify();
    }

    const summary: RoundSummary = {
      roundIndex: this.currentRoundIdx,
      totalRounds: this.playlist.length,
      stageId: this.activeStage.stageId,
      mode: this.config.mode,
      playerQualified: playerState ? !playerState.eliminated : true,
      playerEliminated: playerState ? playerState.eliminated : false,
      playerRank: playerState ? playerState.roundRank : 0,
      playerRoundScore: playerState ? playerState.roundScore : 0,
      playerCumulativeScore: playerState ? playerState.cumulativeScore : 0,
      bestRaceMsInRound: this.roundBestRaceMs,
      isFinalRound,
      matchEndedEarly,
      participants: this.participants.map((p) => ({ ...p })),
      teamStandings,
      winnerName,
      winnerTeamId,
      playerWonCrown,
    };

    this.emitHud();
    if (!this.isSpectator && (isFinalRound || matchEndedEarly)) {
      this.callbacks.onMatchComplete(summary);
    }
    this.callbacks.onRoundComplete(summary);
  }

  private emitHud(): void {
    const playerRunner = this.runners.find((r) => r.state.isPlayer);
    const playerState = this.participants.find((p) => p.isPlayer);
    const stageId = this.activeStage?.stageId || 'obstacle_sprint';
    const stageCategory = STAGE_MAP[stageId].category;

    // Build deterministic real-time leaderboard matching round finish criteria
    const rankedRunners =
      this.activeStage &&
      (this.phase === 'intro' || this.phase === 'countdown' || this.phase === 'playing')
        ? [...this.runners].sort((a, b) => {
            if (a.state.grabbedCrown !== b.state.grabbedCrown) {
              return a.state.grabbedCrown ? -1 : 1;
            }
            if (stageCategory === 'quiz_relay') {
              if (b.state.roundScore !== a.state.roundScore) {
                return b.state.roundScore - a.state.roundScore;
              }
              if (b.quizSolvedCount !== a.quizSolvedCount) {
                return b.quizSolvedCount - a.quizSolvedCount;
              }
              if (a.state.finished !== b.state.finished) {
                return a.state.finished ? -1 : 1;
              }
              if (a.state.finished && b.state.finished) {
                return (a.state.finishTimeMs ?? 999999) - (b.state.finishTimeMs ?? 999999);
              }
              return a.pos.z - b.pos.z;
            }
            if (stageCategory === 'race') {
              if (a.state.finished !== b.state.finished) return a.state.finished ? -1 : 1;
              if (a.state.finished && b.state.finished) {
                const tDiff = (a.state.finishTimeMs ?? 999999) - (b.state.finishTimeMs ?? 999999);
                if (tDiff !== 0) return tDiff;
              }
              if (a.state.eliminated !== b.state.eliminated) return a.state.eliminated ? 1 : -1;
              if (Math.abs(a.pos.z - b.pos.z) > 0.05) return a.pos.z - b.pos.z;
              return b.state.roundScore - a.state.roundScore;
            }
            if (stageCategory === 'survival') {
              if (a.state.eliminated !== b.state.eliminated) return a.state.eliminated ? 1 : -1;
              if (!a.state.eliminated) {
                if (Math.abs(b.pos.y - a.pos.y) > 1.5) return b.pos.y - a.pos.y;
                return b.state.roundScore - a.state.roundScore;
              }
              if (Math.abs(b.state.survivedSec - a.state.survivedSec) > 0.01) {
                return b.state.survivedSec - a.state.survivedSec;
              }
              return b.state.roundScore - a.state.roundScore;
            }
            if (b.state.roundScore !== a.state.roundScore) {
              return b.state.roundScore - a.state.roundScore;
            }
            return b.pos.y - a.pos.y;
          })
        : [];

    const finishDist = Math.max(10, Math.abs(this.activeStage?.finishZ || 140));
    const liveRankings: LiveRankEntry[] = rankedRunners.map((r, idx) => {
      let metricText = '';
      if (stageCategory === 'race') {
        if (r.state.finished) {
          metricText = '완주';
        } else if (r.state.eliminated) {
          metricText = '탈락';
        } else {
          const pct = Math.max(0, Math.min(99, Math.round((-r.pos.z / finishDist) * 100)));
          metricText = `${pct}%`;
        }
      } else if (stageCategory === 'quiz_relay') {
        metricText = r.state.finished ? `완주 · ${r.state.roundScore}점` : `${r.state.roundScore}점`;
      } else if (stageCategory === 'survival') {
        if (r.state.eliminated) {
          metricText = `탈락 ${Math.floor(r.state.survivedSec)}s`;
        } else {
          metricText = r.state.roundScore > 0 ? `${r.state.roundScore}점` : '생존';
        }
      } else {
        metricText = r.state.grabbedCrown ? '왕관!' : `${r.state.roundScore}점`;
      }

      return {
        id: r.state.id,
        rank: idx + 1,
        name: r.state.name,
        isPlayer: r.state.isPlayer,
        isHuman: Boolean(r.state.isRemote || r.state.isPlayer),
        bodyColor: r.state.appearance.bodyColor,
        teamId: r.state.teamId,
        finished: r.state.finished,
        eliminated: r.state.eliminated,
        metricText,
        score: r.state.cumulativeScore + r.state.roundScore,
      };
    });

    // Compute live player rank directly from liveRankings during play
    let liveRank = playerState?.roundRank || 1;
    if (this.phase === 'playing' && playerRunner) {
      const idx = rankedRunners.indexOf(playerRunner);
      if (idx >= 0) liveRank = idx + 1;
    }

    // Active power-up buff HUD indicator
    let activeBuff: ActiveBuffHud | null = null;
    if (this.phase === 'playing' && playerRunner) {
      if (playerRunner.shieldTimer > 0) {
        activeBuff = {
          type: 'shield',
          label: '무적 방패',
          colorHex: '#38bdf8',
          remainingSec: playerRunner.shieldTimer,
          durationSec: 6.0,
        };
      } else if (playerRunner.speedTimer > 0) {
        activeBuff = {
          type: 'speed',
          label: '터보 부스트',
          colorHex: '#22d3ee',
          remainingSec: playerRunner.speedTimer,
          durationSec: 4.5,
        };
      } else if (playerRunner.jumpTimer > 0) {
        activeBuff = {
          type: 'jump',
          label: '슈퍼 점프',
          colorHex: '#34d399',
          remainingSec: playerRunner.jumpTimer,
          durationSec: 5.5,
        };
      }
    }

    const aliveCount = this.runners.filter((r) => !r.state.eliminated).length;

    const canSpectateNow =
      this.isSpectator ||
      Boolean(playerRunner && (playerRunner.state.finished || playerRunner.state.eliminated));

    const spectatorTargets = canSpectateNow
      ? [...this.runners]
          .sort((a, b) => {
            // Prioritize still-racing active runners first, then humans, then score
            const aRacing = !a.state.eliminated && !a.state.finished ? 0 : a.state.finished ? 1 : 2;
            const bRacing = !b.state.eliminated && !b.state.finished ? 0 : b.state.finished ? 1 : 2;
            if (aRacing !== bRacing) return aRacing - bRacing;
            const aHuman = a.state.isRemote || a.state.isPlayer ? 0 : 1;
            const bHuman = b.state.isRemote || b.state.isPlayer ? 0 : 1;
            if (aHuman !== bHuman) return aHuman - bHuman;
            return b.state.roundScore - a.state.roundScore;
          })
          .map((r) => ({
            id: r.state.id,
            name: r.state.name,
            isHuman: Boolean(r.state.isRemote || r.state.isPlayer),
            teamId: r.state.teamId,
            bodyColor: r.state.appearance.bodyColor,
            eliminated: r.state.eliminated,
            finished: r.state.finished,
            roundScore: r.state.roundScore,
            score: r.state.cumulativeScore + r.state.roundScore,
          }))
      : [];

    let quizState: QuizHudState | null = null;
    if (this.activeStage?.stageId === 'quiz_relay' && this.phase === 'playing') {
      const activeRunners = this.runners.filter((r) => !r.state.eliminated);
      const waitingCount = activeRunners.filter(
        (r) => r.quizSolvedCount > this.quizSectionIdx
      ).length;
      const padReadyCount = activeRunners.filter(
        (r) => r.quizSolvedCount > this.quizSectionIdx && r.onWaitingPadId !== null
      ).length;
      const passedCurrentGate = Boolean(
        playerRunner && playerRunner.quizSolvedCount > this.quizSectionIdx
      );
      const curGate = this.activeStage.quizGates[this.quizSectionIdx];
      const nextGate = this.activeStage.quizGates[this.quizSectionIdx + 1];
      const inWaitingPlaza = Boolean(
        passedCurrentGate &&
          nextGate &&
          playerRunner &&
          playerRunner.pos.z <= nextGate.waitCenterZ + nextGate.plazaHalfD
      );
      const onWaitingPad = Boolean(passedCurrentGate && playerRunner && playerRunner.onWaitingPadId !== null);
      quizState = {
        sectionIndex: this.quizSectionIdx,
        totalSections: this.activeStage.quizGates.length || 10,
        sectionThemeName: curGate?.themeName || '퀴즈 릴레이',
        subPhase: this.quizSubPhase,
        alignCountdown:
          this.quizSubPhase === 'align_countdown'
            ? Math.max(0, Math.ceil(this.quizAlignTimer))
            : 0,
        sectionTimeLeftSec: Math.ceil(this.quizSectionTimeLeft),
        sectionTimeLimitSec: this.quizSectionTimeLimitSec,
        speedBonusPreview: this.computeQuizSpeedBonus(
          this.quizSectionTimeLeft,
          this.quizSectionTimeLimitSec
        ),
        itemsEnabled: this.config?.quizItemsEnabled !== false,
        promptQuestion:
          !this.isSpectator &&
          this.quizSubPhase === 'running' &&
          this.quizPromptActive &&
          !passedCurrentGate
            ? this.quizQuestions[this.quizSectionIdx] || null
            : null,
        passedCurrentGate,
        inWaitingPlaza,
        onWaitingPad,
        padReadyCount,
        waitingCount,
        totalRunners: activeRunners.length,
        solvedCount: playerRunner?.quizSolvedCount || 0,
        wrongAttempts: this.quizWrongAttempts,
        oneShotStreak: this.quizOneShotStreak,
        coinRewardPreview: calculateQuizAnswerCoins({
          remainingSec: this.quizSectionTimeLeft,
          limitSec: this.quizSectionTimeLimitSec,
          wrongAttempts: this.quizWrongAttempts,
          nextOneShotStreak: this.quizWrongAttempts === 0 ? this.quizOneShotStreak + 1 : 0,
        }).totalCoins,
        sessionCoinsEarned: this.quizSessionCoins,
      };
    }

    const minimapRunners: MinimapRunnerDot[] =
      this.minimapCourse &&
      (this.phase === 'intro' || this.phase === 'countdown' || this.phase === 'playing')
        ? this.runners.map((r) => {
            const isFocus = canSpectateNow
              ? r.state.id === this.spectateTargetId
              : r.state.isPlayer;
            const teamHex =
              r.state.teamId !== null && TEAMS[r.state.teamId]
                ? TEAMS[r.state.teamId].hex
                : r.state.appearance.bodyColor;
            return {
              id: r.state.id,
              x: Math.round(r.pos.x * 10) / 10,
              z: Math.round(r.pos.z * 10) / 10,
              yaw: r.yaw,
              isFocus,
              color: teamHex,
              eliminated: r.state.eliminated,
              finished: r.state.finished,
            };
          })
        : [];

    const introProgress =
      this.phase === 'intro' && this.introDurationSec > 0
        ? Math.max(0, Math.min(1, 1 - Math.max(0, this.phaseTimer) / this.introDurationSec))
        : 0;

    let minimapTargetPoint: { x: number; z: number; label: string } | null = null;
    if (
      this.activeStage?.stageId === 'quiz_relay' &&
      this.activeStage.quizGates[this.quizSectionIdx]
    ) {
      const curGate = this.activeStage.quizGates[this.quizSectionIdx];
      const solvedCur = (playerRunner?.quizSolvedCount || 0) > this.quizSectionIdx;
      if (solvedCur && this.quizSectionIdx < this.activeStage.quizGates.length - 1) {
        minimapTargetPoint = {
          x: curGate.nextWaitCenterX,
          z: curGate.nextWaitCenterZ,
          label: '발판',
        };
      } else {
        minimapTargetPoint = {
          x: curGate.gateCenterX,
          z: curGate.quizGateZ,
          label: `Q${this.quizSectionIdx + 1}`,
        };
      }
    }

    const snapshot: HudSnapshot = {
      phase: this.phase,
      introProgress,
      currentRound: this.currentRoundIdx + 1,
      totalRounds: this.playlist.length || 1,
      stageId,
      timeLeftSec: Math.ceil(this.roundTimeLeft),
      countdownValue: Math.max(0, Math.ceil(this.phaseTimer)),
      qualifiedCount: this.qualifiedCount,
      qualifyQuota: this.qualifyQuota,
      aliveCount,
      totalActiveCount: this.runners.length,
      playerRank: this.isSpectator ? 0 : liveRank,
      playerFinished: playerState?.finished || false,
      playerEliminated: playerState?.eliminated || false,
      playerRoundScore: playerState?.roundScore || 0,
      playerCumulativeScore: (playerState?.cumulativeScore || 0) + (this.phase === 'playing' ? playerState?.roundScore || 0 : 0),
      playerTeamId: playerState?.teamId ?? null,
      diveCooldownRatio: playerRunner ? Math.min(1, playerRunner.diveCooldown / 1.15) : 0,
      activeBuff,
      teamStandings: this.computeTeamStandings(),
      statusBanner: this.statusBanner,
      isSpectator: this.isSpectator,
      spectateTargetId: this.spectateTargetId,
      spectatorTargets,
      liveRankings,
      quizState,
      minimapCourse: this.minimapCourse,
      minimapRunners,
      minimapTargetPoint,
    };
    this.callbacks.onHudUpdate(snapshot);
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('pointermove', this.handlePointerMove);
    window.removeEventListener('pointerup', this.handlePointerUp);
    const dom = this.renderer.domElement;
    dom.removeEventListener('pointerdown', this.handlePointerDown);
    dom.removeEventListener('webglcontextlost', this.handleContextLost);
    dom.removeEventListener('webglcontextrestored', this.handleContextRestored);

    soundEngine.setBgmTrack('none');
    this.clearActiveWorld();
    this.envTexture?.dispose();
    this.envTexture = null;
    this.renderer.dispose();
    if (dom.parentElement) {
      dom.parentElement.removeChild(dom);
    }
  }
}
