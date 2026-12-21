import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Unsubscribe,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { auth, db, OperationType, sanitizeAppearance, sanitizeDisplayName } from '../firebase';
import {
  AuthoritativeParticipantResult,
  AuthoritativeRoundResult,
  AuthoritativeTeamStanding,
  RemoteRunnerMotion,
  RoomMatchSettings,
  RoomMember,
  RoomSnapshot,
  RoomStatus,
} from './roomTypes';
import {
  buildPlaylist,
  CharacterAppearance,
  DEFAULT_MATCH_CONFIG,
  GameMode,
  MAX_TEAMS,
  MIN_TEAMS,
  REGULAR_STAGES,
  RoundSummary,
  StageId,
  STAGES,
} from './types';
import { sanitizeQuizQuestions } from './quizData';

export interface RoomClientCallbacks {
  onJoined: (clientId: string, room: RoomSnapshot) => void;
  onState: (room: RoomSnapshot) => void;
  onGameStart: (room: RoomSnapshot) => void;
  onRoundAdvance: (room: RoomSnapshot) => void;
  onAuthoritativeRoundResult: (result: AuthoritativeRoundResult) => void;
  onPodiumOpen: (room: RoomSnapshot) => void;
  onMotions: (motions: RemoteRunnerMotion[]) => void;
  onClosed: (reason: string) => void;
  onError: (message: string) => void;
  onConnectionChange: (connected: boolean) => void;
}

const VALID_STAGE_IDS: StageId[] = STAGES.map((s) => s.id);
const VALID_REGULAR_STAGE_IDS: StageId[] = REGULAR_STAGES.map((s) => s.id);
const MOTION_THROTTLE_PLAYING_MS = 650;
const MOTION_THROTTLE_WAITING_MS = 900;
const HEARTBEAT_INTERVAL_MS = 11_000;
const PRESENCE_CHECK_INTERVAL_MS = 5_000;
const DISCONNECT_TIMEOUT_MS = 28_000;

function shuffleArray<T>(items: T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function parseGameMode(raw: unknown): GameMode {
  if (raw === 'race') return 'race';
  if (raw === 'survival') return 'survival';
  if (raw === 'team_cumulative') return 'team_cumulative';
  if (raw === 'final') return 'final';
  if (raw === 'quiz_relay') return 'quiz_relay';
  if (raw === 'solo_cumulative') return 'solo_cumulative';
  if (raw === 'solo_knockout') return 'solo_knockout';
  return 'race';
}

function randomRoomCode(): string {
  const codeNum = 100000 + Math.floor(Math.random() * 900000);
  return String(codeNum);
}

function randomClientId(): string {
  const rand = Math.random().toString(36).slice(2, 10);
  const ts = Date.now().toString(36).slice(-5);
  return `c_${ts}${rand}`.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 32);
}

function clamp(val: number, min: number, max: number): number {
  if (!Number.isFinite(val)) return 0;
  return Math.max(min, Math.min(max, val));
}

function logRoomFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string
): void {
  const errInfo = {
    error: error instanceof Error ? error.message : String(error),
    operationType,
    path,
    authInfo: {
      userId: auth.currentUser?.uid ?? null,
      email: auth.currentUser?.email ?? null,
      emailVerified: auth.currentUser?.emailVerified ?? null,
    },
  };
  console.error('Firestore Room Error:', JSON.stringify(errInfo));
}

function sanitizeRoomSettings(settings: RoomMatchSettings): RoomMatchSettings {
  const mode = parseGameMode(settings.mode);
  const validRounds = [1, 3, 5, 7];
  const roundCount =
    mode === 'quiz_relay'
      ? 1
      : validRounds.includes(settings.roundCount)
        ? settings.roundCount
        : DEFAULT_MATCH_CONFIG.roundCount;
  const rawTeamCount = Math.trunc(Number(settings.teamCount) || 2);
  const teamCount = Math.max(MIN_TEAMS, Math.min(MAX_TEAMS, rawTeamCount));
  const stagePickMode = settings.stagePickMode === 'manual' ? 'manual' : 'random';
  const selectedStages: StageId[] = [];
  if (mode === 'quiz_relay') {
    selectedStages.push('quiz_relay');
  } else {
    for (let i = 0; i < roundCount; i++) {
      const candidate = settings.selectedStages[i];
      selectedStages.push(
        VALID_REGULAR_STAGE_IDS.includes(candidate)
          ? candidate
          : VALID_REGULAR_STAGE_IDS[i % VALID_REGULAR_STAGE_IDS.length]
      );
    }
  }
  const rawQuizLimit = Math.trunc(Number(settings.quizTimeLimitSec) || 45);
  const quizTimeLimitSec = Math.max(10, Math.min(60, rawQuizLimit));
  return {
    roundCount,
    mode,
    teamCount,
    teamElimination:
      mode === 'team_cumulative' && roundCount > 1 && teamCount >= 3
        ? Boolean(settings.teamElimination)
        : false,
    stagePickMode,
    selectedStages,
    quizQuestions: sanitizeQuizQuestions(settings.quizQuestions),
    quizItemsEnabled: settings.quizItemsEnabled !== false,
    quizTimeLimitSec,
    teacherMode: settings.teacherMode === 'player' ? 'player' : 'spectator',
    fillWithBots: settings.fillWithBots !== false,
  };
}

interface InternalRoomMeta {
  roomCode: string;
  hostClientId: string;
  status: RoomStatus | 'closed';
  settings: RoomMatchSettings;
  playlist: StageId[];
  currentRoundIdx: number;
  matchSeed: number;
  roundSeq: number;
  latestResultId: string;
}

type InternalMemberRecord = RoomMember & {
  motion?: RemoteRunnerMotion;
  kicked?: boolean;
  serverUpdatedMs: number;
  localSeenAtMs: number;
};

export class ClassroomRoomClient {
  private callbacks: RoomClientCallbacks;
  private clientId: string = randomClientId();
  private activeRoomCode: string | null = null;
  private isHost = false;
  private roomMeta: InternalRoomMeta | null = null;
  private membersMap = new Map<string, InternalMemberRecord>();

  private unsubRoom: Unsubscribe | null = null;
  private unsubMembers: Unsubscribe | null = null;
  private heartbeatTimer: number | null = null;
  private presenceCheckTimer: number | null = null;
  private lastMemberWriteAtMs = 0;

  private lastStatus: RoomStatus | 'closed' | null = null;
  private lastRoundSeq = -1;
  private lastAppliedResultId = '';

  // Quota-safe motion throttling + guaranteed critical state flush
  private lastMotionSentAt = 0;
  private lastSentMotion: Omit<RemoteRunnerMotion, 'clientId'> | null = null;
  private motionWriteInFlight = false;
  private pendingCriticalMotion: Omit<RemoteRunnerMotion, 'clientId'> | null = null;

  constructor(callbacks: RoomClientCallbacks) {
    this.callbacks = callbacks;
  }

  public connect(): void {
    // Firestore SDK manages its own real-time transport across Netlify, GitHub Pages, and local dev
    this.callbacks.onConnectionChange(true);
  }

  private startPresenceTimers(): void {
    this.stopPresenceTimers();
    this.lastMemberWriteAtMs = Date.now();

    this.heartbeatTimer = window.setInterval(() => {
      if (!this.activeRoomCode || this.motionWriteInFlight) return;
      const now = Date.now();
      if (now - this.lastMemberWriteAtMs < HEARTBEAT_INTERVAL_MS - 1500) return;
      this.lastMemberWriteAtMs = now;
      const code = this.activeRoomCode;
      const cid = this.clientId;
      void updateDoc(doc(db, 'rooms', code, 'members', cid), {
        updatedAt: serverTimestamp(),
      }).catch(() => {
        // Ignore transient heartbeat errors on leave/close
      });
    }, HEARTBEAT_INTERVAL_MS);

    this.presenceCheckTimer = window.setInterval(() => {
      if (!this.activeRoomCode || !this.roomMeta) return;
      const now = Date.now();
      let changed = false;
      for (const m of this.membersMap.values()) {
        if (m.kicked) continue;
        const nextConnected =
          m.clientId === this.clientId || now - m.localSeenAtMs < DISCONNECT_TIMEOUT_MS;
        if (m.connected !== nextConnected) {
          m.connected = nextConnected;
          changed = true;
        }
      }
      if (changed) {
        const snap = this.buildSnapshot();
        if (snap) {
          this.callbacks.onState(snap);
        }
      }
    }, PRESENCE_CHECK_INTERVAL_MS);
  }

  private stopPresenceTimers(): void {
    if (this.heartbeatTimer !== null) {
      window.clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
    if (this.presenceCheckTimer !== null) {
      window.clearInterval(this.presenceCheckTimer);
      this.presenceCheckTimer = null;
    }
  }

  private clearSubscriptions(): void {
    this.stopPresenceTimers();
    if (this.unsubRoom) {
      this.unsubRoom();
      this.unsubRoom = null;
    }
    if (this.unsubMembers) {
      this.unsubMembers();
      this.unsubMembers = null;
    }
    this.activeRoomCode = null;
    this.isHost = false;
    this.roomMeta = null;
    this.membersMap.clear();
    this.lastStatus = null;
    this.lastRoundSeq = -1;
    this.lastAppliedResultId = '';
    this.lastMotionSentAt = 0;
    this.lastSentMotion = null;
    this.pendingCriticalMotion = null;
  }

  private buildSnapshot(): RoomSnapshot | null {
    if (!this.roomMeta || this.roomMeta.status === 'closed') return null;
    const now = Date.now();
    const members: RoomMember[] = [];
    for (const m of this.membersMap.values()) {
      if (m.kicked) continue;
      const isConnected =
        m.clientId === this.clientId || now - m.localSeenAtMs < DISCONNECT_TIMEOUT_MS;
      m.connected = isConnected;
      members.push({
        clientId: m.clientId,
        nickname: m.nickname,
        role: m.role,
        appearance: m.appearance,
        teamId: m.teamId,
        connected: isConnected,
        lastSeenMs: m.localSeenAtMs,
        eliminated: m.eliminated,
        cumulativeScore: m.cumulativeScore,
        roundScore: m.roundScore,
        finished: m.finished,
        finishTimeMs: m.finishTimeMs,
      });
    }
    // Keep teacher first in waiting roster
    members.sort((a, b) => {
      if (a.role !== b.role) return a.role === 'teacher' ? -1 : 1;
      return a.nickname.localeCompare(b.nickname, 'ko');
    });
    return {
      roomCode: this.roomMeta.roomCode,
      hostClientId: this.roomMeta.hostClientId,
      status: this.roomMeta.status,
      settings: this.roomMeta.settings,
      playlist: this.roomMeta.playlist,
      currentRoundIdx: this.roomMeta.currentRoundIdx,
      matchSeed: this.roomMeta.matchSeed,
      latestResultId: this.roomMeta.latestResultId,
      members,
    };
  }

  private async fetchAndEmitRoundResult(
    roomCode: string,
    resultId: string,
    openPodiumAfter: RoomSnapshot | null
  ): Promise<void> {
    try {
      const snap = await getDoc(doc(db, 'rooms', roomCode, 'results', resultId));
      if (snap.exists() && this.activeRoomCode === roomCode) {
        const d = snap.data();
        const rawParticipants = Array.isArray(d.participants) ? d.participants : [];
        const participants: AuthoritativeParticipantResult[] = rawParticipants.map((p: Record<string, unknown>) => {
          const rawTeam = Number(p.teamId);
          const rawFinish = Number(p.finishTimeMs);
          return {
            id: String(p.id || ''),
            name: String(p.name || '러너'),
            teamId: Number.isInteger(rawTeam) && rawTeam >= 0 ? rawTeam : null,
            eliminated: Boolean(p.eliminated),
            roundRank: Math.max(1, Number(p.roundRank) || 1),
            roundScore: Math.max(0, Number(p.roundScore) || 0),
            cumulativeScore: Math.max(0, Number(p.cumulativeScore) || 0),
            finished: Boolean(p.finished),
            finishTimeMs: Number.isFinite(rawFinish) && rawFinish >= 0 ? rawFinish : null,
            grabbedCrown: Boolean(p.grabbedCrown),
          };
        });
        const rawTeams = Array.isArray(d.teamStandings) ? d.teamStandings : [];
        const teamStandings: AuthoritativeTeamStanding[] = rawTeams.map((t: Record<string, unknown>) => ({
          teamId: Math.max(0, Number(t.teamId) || 0),
          name: String(t.name || '팀'),
          hex: String(t.hex || '#f43f5e'),
          roundScore: Math.max(0, Number(t.roundScore) || 0),
          cumulativeScore: Math.max(0, Number(t.cumulativeScore) || 0),
          aliveCount: Math.max(0, Number(t.aliveCount) || 0),
          eliminated: Boolean(t.eliminated),
        }));
        const rawWinnerTeam = Number(d.winnerTeamId);
        const parsed: AuthoritativeRoundResult = {
          roomCode: String(d.roomCode || roomCode),
          roundSeq: Number(d.roundSeq) || 0,
          roundIndex: Number(d.roundIndex) || 0,
          totalRounds: Number(d.totalRounds) || 1,
          stageId: VALID_STAGE_IDS.includes(d.stageId as StageId)
            ? (d.stageId as StageId)
            : 'obstacle_sprint',
          mode: parseGameMode(d.mode),
          isFinalRound: Boolean(d.isFinalRound),
          winnerName: String(d.winnerName || '우승자'),
          winnerTeamId: Number.isInteger(rawWinnerTeam) && rawWinnerTeam >= 0 ? rawWinnerTeam : null,
          participants,
          teamStandings,
        };
        this.callbacks.onAuthoritativeRoundResult(parsed);
      }
    } catch (err) {
      logRoomFirestoreError(err, OperationType.GET, `rooms/${roomCode}/results/${resultId}`);
    } finally {
      if (openPodiumAfter && this.activeRoomCode === roomCode) {
        this.callbacks.onPodiumOpen(openPodiumAfter);
      }
    }
  }

  private attachRoomListeners(roomCode: string): void {
    const roomRef = doc(db, 'rooms', roomCode);
    const membersQuery = query(
      collection(db, 'rooms', roomCode, 'members'),
      where('roomCode', '==', roomCode),
      limit(32)
    );

    this.unsubRoom = onSnapshot(
      roomRef,
      (snap) => {
        if (!snap.exists()) {
          this.clearSubscriptions();
          this.callbacks.onClosed('방이 종료되었습니다.');
          return;
        }
        const d = snap.data();
        const status = (d.status as RoomStatus | 'closed') || 'waiting';
        if (status === 'closed') {
          this.clearSubscriptions();
          this.callbacks.onClosed('교사가 방을 종료했습니다.');
          return;
        }

        const settings = sanitizeRoomSettings({
          mode: parseGameMode(d.mode),
          roundCount: Number(d.roundCount) as 1 | 3 | 5 | 7,
          teamCount: Number(d.teamCount) || 2,
          teamElimination: Boolean(d.teamElimination),
          stagePickMode: d.stagePickMode,
          selectedStages: Array.isArray(d.selectedStages) ? d.selectedStages : [],
          quizQuestions: d.quizQuestions,
          quizItemsEnabled: d.quizItemsEnabled !== false,
          quizTimeLimitSec: Number(d.quizTimeLimitSec) || 25,
          teacherMode: d.teacherMode,
          fillWithBots: Boolean(d.fillWithBots),
        });
        const playlist = Array.isArray(d.playlist)
          ? (d.playlist.filter((id: unknown) => VALID_STAGE_IDS.includes(id as StageId)) as StageId[])
          : buildPlaylist(settings);

        const roundSeq = Number(d.roundSeq) || 0;
        const currentRoundIdx = Number(d.currentRoundIdx) || 0;
        const latestResultId = typeof d.latestResultId === 'string' ? d.latestResultId : '';

        this.roomMeta = {
          roomCode,
          hostClientId: String(d.hostClientId || ''),
          status,
          settings,
          playlist: playlist.length > 0 ? playlist : buildPlaylist(settings),
          currentRoundIdx,
          matchSeed: Number(d.matchSeed) || 1,
          roundSeq,
          latestResultId,
        };

        const snapshot = this.buildSnapshot();
        if (!snapshot) return;

        const prevStatus = this.lastStatus;
        const prevSeq = this.lastRoundSeq;
        this.lastStatus = status;
        this.lastRoundSeq = roundSeq;

        if (status === 'playing' && roundSeq !== prevSeq) {
          this.lastMotionSentAt = 0;
          this.lastSentMotion = null;
          this.pendingCriticalMotion = null;
          this.lastAppliedResultId = '';
          if (currentRoundIdx === 0 || prevStatus === 'waiting' || prevStatus === 'podium' || prevStatus === null) {
            this.callbacks.onGameStart(snapshot);
          } else {
            this.callbacks.onRoundAdvance(snapshot);
          }
          return;
        }

        if (
          (status === 'round_result' || status === 'podium') &&
          latestResultId &&
          latestResultId !== this.lastAppliedResultId
        ) {
          this.lastAppliedResultId = latestResultId;
          this.callbacks.onState(snapshot);
          const shouldOpenPodium = status === 'podium' && prevStatus !== 'podium';
          void this.fetchAndEmitRoundResult(
            roomCode,
            latestResultId,
            shouldOpenPodium ? snapshot : null
          );
          return;
        }

        if (status === 'podium' && prevStatus !== 'podium') {
          this.callbacks.onPodiumOpen(snapshot);
          return;
        }

        this.callbacks.onState(snapshot);
      },
      (err) => {
        console.error('Room listener error:', err);
        this.callbacks.onError('방 연결 중 오류가 발생했습니다. 잠시 후 다시 시도해 주세요.');
      }
    );

    this.unsubMembers = onSnapshot(
      membersQuery,
      (snap) => {
        const now = Date.now();
        const nextMap = new Map<string, InternalMemberRecord>();
        const remoteMotions: RemoteRunnerMotion[] = [];

        // Find our own server timestamp (if committed) to anchor clock-skew-free staleness checks
        let selfServerMs = 0;
        for (const docSnap of snap.docs) {
          const d = docSnap.data();
          if (String(d.clientId || docSnap.id) === this.clientId) {
            selfServerMs =
              d.updatedAt?.toMillis?.() ?? d.joinedAt?.toMillis?.() ?? 0;
            break;
          }
        }

        for (const docSnap of snap.docs) {
          const d = docSnap.data();
          const cid = String(d.clientId || docSnap.id);
          const kicked = Boolean(d.kicked);
          if (cid === this.clientId && kicked) {
            this.clearSubscriptions();
            this.callbacks.onClosed('교사에 의해 대기실에서 퇴장되었습니다.');
            return;
          }
          const rawTeam = Number(d.teamId);
          const teamId = Number.isInteger(rawTeam) && rawTeam >= 0 ? rawTeam : null;
          const appearance = sanitizeAppearance({
            bodyColor: d.bodyColor,
            pattern: d.pattern,
            patternColor: d.patternColor,
            visorStyle: d.visorStyle,
            hatType: d.hatType,
          });
          const rawFinish = Number(d.finishTimeMs) || 0;
          const serverUpdatedMs =
            d.updatedAt?.toMillis?.() ?? d.joinedAt?.toMillis?.() ?? 0;
          const prevMember = this.membersMap.get(cid);

          let localSeenAtMs = now;
          if (cid === this.clientId) {
            localSeenAtMs = now;
          } else if (prevMember) {
            if (serverUpdatedMs > 0 && serverUpdatedMs !== prevMember.serverUpdatedMs) {
              localSeenAtMs = now;
            } else {
              localSeenAtMs = prevMember.localSeenAtMs;
            }
          } else if (selfServerMs > 0 && serverUpdatedMs > 0) {
            const ageMs = Math.max(0, selfServerMs - serverUpdatedMs);
            localSeenAtMs = now - ageMs;
          }

          const isConnected =
            !kicked && (cid === this.clientId || now - localSeenAtMs < DISCONNECT_TIMEOUT_MS);

          const member: InternalMemberRecord = {
            clientId: cid,
            nickname: sanitizeDisplayName(String(d.nickname || '러너')).slice(0, 24),
            role: d.role === 'teacher' ? 'teacher' : 'student',
            appearance,
            teamId,
            connected: isConnected,
            lastSeenMs: localSeenAtMs,
            eliminated: Boolean(d.eliminated),
            cumulativeScore: Number(d.cumulativeScore) || 0,
            roundScore: Number(d.roundScore) || 0,
            finished: Boolean(d.finished),
            finishTimeMs: rawFinish > 0 ? rawFinish : null,
            kicked,
            serverUpdatedMs,
            localSeenAtMs,
          };
          nextMap.set(cid, member);

          if (!kicked && cid !== this.clientId) {
            remoteMotions.push({
              clientId: cid,
              x: Number(d.x) || 0,
              y: Number(d.y) || 0,
              z: Number(d.z) || 0,
              yaw: Number(d.yaw) || 0,
              vx: Number(d.vx) || 0,
              vz: Number(d.vz) || 0,
              grounded: Boolean(d.grounded),
              diving: Boolean(d.diving),
              tumbling: Boolean(d.tumbling),
              finished: Boolean(d.finished),
              eliminated: Boolean(d.eliminated),
              roundScore: Number(d.roundScore) || 0,
              finishTimeMs: rawFinish > 0 ? rawFinish : null,
            });
          }
        }

        this.membersMap = nextMap;
        const snapshot = this.buildSnapshot();
        if (snapshot) {
          this.callbacks.onState(snapshot);
          if (
            (snapshot.status === 'playing' || snapshot.status === 'waiting') &&
            remoteMotions.length > 0
          ) {
            this.callbacks.onMotions(remoteMotions);
          }
        }
      },
      (err) => {
        console.error('Members listener error:', err);
      }
    );
  }

  public createRoom(
    nickname: string,
    appearance: CharacterAppearance,
    settings: RoomMatchSettings
  ): void {
    void this.createRoomAsync(nickname, appearance, settings);
  }

  private async createRoomAsync(
    nickname: string,
    appearance: CharacterAppearance,
    rawSettings: RoomMatchSettings
  ): Promise<void> {
    try {
      this.clearSubscriptions();
      this.clientId = randomClientId();
      const settings = sanitizeRoomSettings(rawSettings);
      const cleanApp = sanitizeAppearance(appearance);
      const cleanName = sanitizeDisplayName(nickname || '선생님').slice(0, 24);
      const playlist = buildPlaylist(settings);
      const matchSeed = Math.max(1, Math.floor(Math.random() * 999999));

      // Find an unused 6-char room code
      let roomCode = randomRoomCode();
      for (let i = 0; i < 8; i++) {
        const existing = await getDoc(doc(db, 'rooms', roomCode));
        if (!existing.exists()) break;
        roomCode = randomRoomCode();
      }

      const roomRef = doc(db, 'rooms', roomCode);
      const memberRef = doc(db, 'rooms', roomCode, 'members', this.clientId);

      // Atomic commit: room + host member together (matches existsAfter / getAfter rules)
      const batch = writeBatch(db);
      batch.set(roomRef, {
        roomCode,
        hostClientId: this.clientId,
        status: 'waiting',
        mode: settings.mode,
        roundCount: Math.trunc(settings.roundCount),
        teamCount: Math.trunc(settings.teamCount),
        teamElimination: Boolean(settings.teamElimination),
        stagePickMode: settings.stagePickMode,
        selectedStages: settings.selectedStages,
        playlist,
        quizQuestions: sanitizeQuizQuestions(settings.quizQuestions),
        quizItemsEnabled: settings.quizItemsEnabled !== false,
        quizTimeLimitSec: Math.trunc(settings.quizTimeLimitSec || 25),
        teacherMode: settings.teacherMode,
        fillWithBots: Boolean(settings.fillWithBots),
        currentRoundIdx: 0,
        matchSeed: Math.trunc(matchSeed),
        roundSeq: 0,
        latestResultId: '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      const hostInitTeamId =
        settings.mode === 'team_cumulative' && settings.teacherMode === 'player' ? 0 : -1;
      batch.set(memberRef, {
        clientId: this.clientId,
        roomCode,
        nickname: cleanName,
        role: 'teacher',
        bodyColor: cleanApp.bodyColor,
        pattern: cleanApp.pattern,
        patternColor: cleanApp.patternColor,
        visorStyle: cleanApp.visorStyle,
        hatType: cleanApp.hatType,
        teamId: hostInitTeamId,
        kicked: false,
        x: 0,
        y: 0,
        z: 0,
        yaw: 0,
        vx: 0,
        vz: 0,
        grounded: true,
        diving: false,
        tumbling: false,
        finished: false,
        eliminated: false,
        roundScore: 0,
        cumulativeScore: 0,
        finishTimeMs: 0,
        joinedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      await batch.commit();

      this.activeRoomCode = roomCode;
      this.isHost = true;
      this.roomMeta = {
        roomCode,
        hostClientId: this.clientId,
        status: 'waiting',
        settings,
        playlist,
        currentRoundIdx: 0,
        matchSeed,
        roundSeq: 0,
        latestResultId: '',
      };
      this.lastStatus = 'waiting';
      this.lastRoundSeq = 0;
      this.lastAppliedResultId = '';
      const nowMs = Date.now();
      this.membersMap.set(this.clientId, {
        clientId: this.clientId,
        nickname: cleanName,
        role: 'teacher',
        appearance: cleanApp,
        teamId: hostInitTeamId >= 0 ? hostInitTeamId : null,
        connected: true,
        lastSeenMs: nowMs,
        eliminated: false,
        cumulativeScore: 0,
        roundScore: 0,
        finished: false,
        finishTimeMs: null,
        kicked: false,
        serverUpdatedMs: 0,
        localSeenAtMs: nowMs,
      });

      const initialSnap = this.buildSnapshot();
      if (initialSnap) {
        this.callbacks.onJoined(this.clientId, initialSnap);
      }
      this.attachRoomListeners(roomCode);
      this.startPresenceTimers();
    } catch (err) {
      logRoomFirestoreError(err, OperationType.CREATE, 'rooms');
      this.callbacks.onError('방 생성에 실패했습니다. 잠시 후 다시 시도해 주세요.');
    }
  }

  public joinRoom(roomCode: string, nickname: string, appearance: CharacterAppearance): void {
    void this.joinRoomAsync(roomCode, nickname, appearance);
  }

  private async joinRoomAsync(
    rawCode: string,
    nickname: string,
    appearance: CharacterAppearance
  ): Promise<void> {
    const normalizedDigits = rawCode.replace(/[０-９]/g, (ch) =>
      String.fromCharCode(ch.charCodeAt(0) - 0xfee0)
    );
    const code = normalizedDigits.trim().replace(/[^0-9]/g, '');
    if (code.length !== 6) {
      this.callbacks.onError('6자리 숫자 입장 코드를 정확히 입력해 주세요.');
      return;
    }

    try {
      const roomRef = doc(db, 'rooms', code);
      const snap = await getDoc(roomRef);
      if (!snap.exists() || snap.data().status === 'closed') {
        this.callbacks.onError('방 코드를 찾을 수 없습니다. 교사가 방을 만든 뒤 안내한 코드를 입력해 주세요.');
        return;
      }
      const d = snap.data();
      if (d.status !== 'waiting') {
        this.callbacks.onError('이미 게임이 진행 중인 방입니다. 다음 판 대기 시간에 입장해 주세요.');
        return;
      }

      this.clearSubscriptions();
      this.clientId = randomClientId();
      const cleanApp = sanitizeAppearance(appearance);
      const cleanName = sanitizeDisplayName(nickname || '학생').slice(0, 24);

      const settings = sanitizeRoomSettings({
        mode: parseGameMode(d.mode),
        roundCount: Number(d.roundCount) as 1 | 3 | 5 | 7,
        teamCount: Number(d.teamCount) || 2,
        teamElimination: Boolean(d.teamElimination),
        stagePickMode: d.stagePickMode,
        selectedStages: Array.isArray(d.selectedStages) ? d.selectedStages : [],
        quizQuestions: d.quizQuestions,
        quizItemsEnabled: d.quizItemsEnabled !== false,
        quizTimeLimitSec: Number(d.quizTimeLimitSec) || 25,
        teacherMode: d.teacherMode,
        fillWithBots: Boolean(d.fillWithBots),
      });
      const initialTeamId =
        settings.mode === 'team_cumulative'
          ? Math.floor(Math.random() * settings.teamCount)
          : -1;

      const memberRef = doc(db, 'rooms', code, 'members', this.clientId);
      await setDoc(memberRef, {
        clientId: this.clientId,
        roomCode: code,
        nickname: cleanName,
        role: 'student',
        bodyColor: cleanApp.bodyColor,
        pattern: cleanApp.pattern,
        patternColor: cleanApp.patternColor,
        visorStyle: cleanApp.visorStyle,
        hatType: cleanApp.hatType,
        teamId: initialTeamId,
        kicked: false,
        x: 0,
        y: 0,
        z: 0,
        yaw: 0,
        vx: 0,
        vz: 0,
        grounded: true,
        diving: false,
        tumbling: false,
        finished: false,
        eliminated: false,
        roundScore: 0,
        cumulativeScore: 0,
        finishTimeMs: 0,
        joinedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      const playlist = Array.isArray(d.playlist)
        ? (d.playlist.filter((id: unknown) => VALID_STAGE_IDS.includes(id as StageId)) as StageId[])
        : buildPlaylist(settings);

      this.activeRoomCode = code;
      this.isHost = false;
      this.roomMeta = {
        roomCode: code,
        hostClientId: String(d.hostClientId || ''),
        status: 'waiting',
        settings,
        playlist: playlist.length > 0 ? playlist : buildPlaylist(settings),
        currentRoundIdx: Number(d.currentRoundIdx) || 0,
        matchSeed: Number(d.matchSeed) || 1,
        roundSeq: Number(d.roundSeq) || 0,
        latestResultId: typeof d.latestResultId === 'string' ? d.latestResultId : '',
      };
      this.lastStatus = 'waiting';
      this.lastRoundSeq = this.roomMeta.roundSeq;
      this.lastAppliedResultId = this.roomMeta.latestResultId;
      const nowMs = Date.now();
      this.membersMap.set(this.clientId, {
        clientId: this.clientId,
        nickname: cleanName,
        role: 'student',
        appearance: cleanApp,
        teamId: initialTeamId >= 0 ? initialTeamId : null,
        connected: true,
        lastSeenMs: nowMs,
        eliminated: false,
        cumulativeScore: 0,
        roundScore: 0,
        finished: false,
        finishTimeMs: null,
        kicked: false,
        serverUpdatedMs: 0,
        localSeenAtMs: nowMs,
      });

      const initialSnap = this.buildSnapshot();
      if (initialSnap) {
        this.callbacks.onJoined(this.clientId, initialSnap);
      }
      this.attachRoomListeners(code);
      this.startPresenceTimers();
    } catch (err) {
      logRoomFirestoreError(err, OperationType.CREATE, `rooms/${code}/members/${this.clientId}`);
      const errMsg = err instanceof Error ? err.message : String(err || '');
      if (errMsg.includes('permission-denied') || errMsg.includes('Missing or insufficient permissions')) {
        this.callbacks.onError('방 입장 권한이 거부되었습니다. 방이 이미 시작되었거나 닫혔는지 확인해 주세요.');
      } else if (errMsg.includes('offline') || errMsg.includes('unavailable')) {
        this.callbacks.onError('네트워크 연결이 원활하지 않습니다. 인터넷 연결을 확인한 뒤 다시 시도해 주세요.');
      } else {
        this.callbacks.onError('방 입장에 실패했습니다. 방 코드를 다시 확인해 주세요.');
      }
    }
  }

  public leaveRoom(): void {
    const code = this.activeRoomCode;
    const wasHost = this.isHost;
    const cid = this.clientId;
    this.clearSubscriptions();
    if (!code) return;

    if (wasHost) {
      void updateDoc(doc(db, 'rooms', code), {
        status: 'closed',
        updatedAt: serverTimestamp(),
      }).catch(() => {});
    } else {
      void deleteDoc(doc(db, 'rooms', code, 'members', cid)).catch(() => {});
    }
  }

  public updateProfile(nickname: string, appearance: CharacterAppearance): void {
    if (!this.activeRoomCode) return;
    const cleanName = sanitizeDisplayName(nickname).slice(0, 24);
    const cleanApp = sanitizeAppearance(appearance);
    this.lastMemberWriteAtMs = Date.now();
    void updateDoc(doc(db, 'rooms', this.activeRoomCode, 'members', this.clientId), {
      nickname: cleanName,
      bodyColor: cleanApp.bodyColor,
      pattern: cleanApp.pattern,
      patternColor: cleanApp.patternColor,
      visorStyle: cleanApp.visorStyle,
      hatType: cleanApp.hatType,
      updatedAt: serverTimestamp(),
    }).catch((err) => {
      console.error('Update profile failed:', err);
    });
  }

  public updateSettings(rawSettings: RoomMatchSettings): void {
    if (!this.activeRoomCode || !this.isHost) return;
    const prevSettings = this.roomMeta?.settings;
    const settings = sanitizeRoomSettings(rawSettings);
    const playlist = buildPlaylist(settings);
    const code = this.activeRoomCode;
    void updateDoc(doc(db, 'rooms', code), {
      mode: settings.mode,
      roundCount: settings.roundCount,
      teamCount: settings.teamCount,
      teamElimination: settings.teamElimination,
      stagePickMode: settings.stagePickMode,
      selectedStages: settings.selectedStages,
      playlist,
      quizQuestions: sanitizeQuizQuestions(settings.quizQuestions),
      quizItemsEnabled: settings.quizItemsEnabled !== false,
      quizTimeLimitSec: Math.trunc(settings.quizTimeLimitSec || 25),
      teacherMode: settings.teacherMode,
      fillWithBots: settings.fillWithBots,
      updatedAt: serverTimestamp(),
    })
      .then(() => {
        if (!prevSettings) return;
        const teamConfigChanged =
          prevSettings.mode !== settings.mode ||
          prevSettings.teamCount !== settings.teamCount ||
          prevSettings.teacherMode !== settings.teacherMode;
        if (teamConfigChanged) {
          if (settings.mode === 'team_cumulative') {
            void this.assignRandomTeamsAsync(settings.teamCount, settings.teacherMode);
          } else {
            void this.clearMemberTeamsAsync();
          }
        }
      })
      .catch((err) => {
        console.error('Update settings failed:', err);
      });
  }

  public shuffleTeams(): void {
    if (!this.activeRoomCode || !this.isHost || !this.roomMeta) return;
    if (this.roomMeta.settings.mode !== 'team_cumulative') return;
    void this.assignRandomTeamsAsync(
      this.roomMeta.settings.teamCount,
      this.roomMeta.settings.teacherMode
    );
  }

  private async clearMemberTeamsAsync(): Promise<void> {
    if (!this.activeRoomCode || !this.isHost) return;
    const code = this.activeRoomCode;
    const toClear = Array.from(this.membersMap.values()).filter(
      (m) => !m.kicked && m.teamId !== null
    );
    if (toClear.length === 0) return;
    try {
      for (let i = 0; i < toClear.length; i += 15) {
        const chunk = toClear.slice(i, i + 15);
        const batch = writeBatch(db);
        for (const m of chunk) {
          batch.update(doc(db, 'rooms', code, 'members', m.clientId), {
            teamId: -1,
            updatedAt: serverTimestamp(),
          });
        }
        await batch.commit();
      }
    } catch (err) {
      logRoomFirestoreError(err, OperationType.UPDATE, `rooms/${code}/members`);
    }
  }

  private async assignRandomTeamsAsync(
    teamCount: number,
    teacherMode: RoomMatchSettings['teacherMode']
  ): Promise<void> {
    if (!this.activeRoomCode || !this.isHost) return;
    const code = this.activeRoomCode;
    const safeCount = Math.max(MIN_TEAMS, Math.min(MAX_TEAMS, Math.trunc(teamCount)));
    const allMembers = Array.from(this.membersMap.values()).filter((m) => !m.kicked);
    const activeMembers = shuffleArray(
      allMembers.filter((m) => m.role === 'student' || teacherMode === 'player')
    );
    const spectators = allMembers.filter(
      (m) => m.role === 'teacher' && teacherMode === 'spectator'
    );

    const assignments: { clientId: string; teamId: number }[] = [];
    // Randomize starting team offset so small groups don't always cluster on team 0
    const startOffset = Math.floor(Math.random() * safeCount);
    activeMembers.forEach((m, idx) => {
      assignments.push({
        clientId: m.clientId,
        teamId: (startOffset + idx) % safeCount,
      });
    });
    spectators.forEach((m) => {
      assignments.push({ clientId: m.clientId, teamId: -1 });
    });

    try {
      for (let i = 0; i < assignments.length; i += 15) {
        const chunk = assignments.slice(i, i + 15);
        const batch = writeBatch(db);
        for (const item of chunk) {
          batch.update(doc(db, 'rooms', code, 'members', item.clientId), {
            teamId: item.teamId,
            updatedAt: serverTimestamp(),
          });
        }
        await batch.commit();
      }
    } catch (err) {
      logRoomFirestoreError(err, OperationType.UPDATE, `rooms/${code}/members`);
    }
  }

  public kickMember(targetClientId: string): void {
    if (!this.activeRoomCode || !this.isHost || targetClientId === this.clientId) return;
    void updateDoc(doc(db, 'rooms', this.activeRoomCode, 'members', targetClientId), {
      kicked: true,
      updatedAt: serverTimestamp(),
    }).catch((err) => {
      console.error('Kick member failed:', err);
    });
  }

  public kickDisconnectedMembers(): string[] {
    if (!this.activeRoomCode || !this.isHost) return [];
    const code = this.activeRoomCode;
    const disconnected = Array.from(this.membersMap.values()).filter(
      (m) => !m.kicked && m.clientId !== this.clientId && m.role === 'student' && !m.connected
    );
    if (disconnected.length === 0) return [];
    const kickedIds = disconnected.map((m) => m.clientId);
    void (async () => {
      try {
        for (let i = 0; i < disconnected.length; i += 15) {
          const chunk = disconnected.slice(i, i + 15);
          const batch = writeBatch(db);
          for (const m of chunk) {
            batch.update(doc(db, 'rooms', code, 'members', m.clientId), {
              kicked: true,
              updatedAt: serverTimestamp(),
            });
          }
          await batch.commit();
        }
      } catch (err) {
        logRoomFirestoreError(err, OperationType.UPDATE, `rooms/${code}/members`);
      }
    })();
    return kickedIds;
  }

  public startGame(): void {
    void this.startGameAsync();
  }

  private async startGameAsync(): Promise<void> {
    if (!this.activeRoomCode || !this.isHost || !this.roomMeta) return;
    const code = this.activeRoomCode;
    const settings = this.roomMeta.settings;
    const activeMembers = Array.from(this.membersMap.values()).filter(
      (m) => !m.kicked && (m.role === 'student' || settings.teacherMode === 'player')
    );

    if (activeMembers.length === 0 && !settings.fillWithBots) {
      this.callbacks.onError(
        '참여할 플레이어가 없습니다. 학생이 입장하거나 교사 참여 모드 또는 AI 봇 채우기를 켜 주세요.'
      );
      return;
    }

    try {
      const playlist = buildPlaylist(settings);
      const matchSeed = Math.max(1, Math.floor(Math.random() * 999999));
      const nextSeq = Math.min(9999, (this.roomMeta.roundSeq || 0) + 1);

      const allMembers = Array.from(this.membersMap.values()).filter((m) => !m.kicked);
      // Preserve valid pre-shuffled teams in team_cumulative; assign balanced random teams only to unassigned runners
      const teamCounts = new Array<number>(settings.teamCount).fill(0);
      if (settings.mode === 'team_cumulative') {
        for (const m of allMembers) {
          const isActiveRunner = m.role === 'student' || settings.teacherMode === 'player';
          if (
            isActiveRunner &&
            m.teamId !== null &&
            m.teamId >= 0 &&
            m.teamId < settings.teamCount
          ) {
            teamCounts[m.teamId] += 1;
          }
        }
      }

      const pickLeastPopulatedRandomTeam = (): number => {
        let minVal = Infinity;
        for (let t = 0; t < settings.teamCount; t++) {
          if (teamCounts[t] < minVal) minVal = teamCounts[t];
        }
        const candidates: number[] = [];
        for (let t = 0; t < settings.teamCount; t++) {
          if (teamCounts[t] === minVal) candidates.push(t);
        }
        const chosen = candidates[Math.floor(Math.random() * candidates.length)] ?? 0;
        teamCounts[chosen] += 1;
        return chosen;
      };

      const memberUpdates = allMembers.map((m) => {
        const isActiveRunner = m.role === 'student' || settings.teacherMode === 'player';
        let teamId = -1;
        if (isActiveRunner && settings.mode === 'team_cumulative') {
          if (m.teamId !== null && m.teamId >= 0 && m.teamId < settings.teamCount) {
            teamId = m.teamId;
          } else {
            teamId = pickLeastPopulatedRandomTeam();
          }
        }
        return { clientId: m.clientId, teamId };
      });

      // Chunk member updates (<= 15 per batch) to stay under Firestore 20-lookup rule limit
      for (let i = 0; i < memberUpdates.length; i += 15) {
        const chunk = memberUpdates.slice(i, i + 15);
        const batch = writeBatch(db);
        for (const item of chunk) {
          batch.update(doc(db, 'rooms', code, 'members', item.clientId), {
            teamId: item.teamId,
            finished: false,
            eliminated: false,
            roundScore: 0,
            cumulativeScore: 0,
            finishTimeMs: 0,
            updatedAt: serverTimestamp(),
          });
        }
        await batch.commit();
      }

      this.lastAppliedResultId = '';
      await updateDoc(doc(db, 'rooms', code), {
        status: 'playing',
        playlist,
        currentRoundIdx: 0,
        matchSeed,
        roundSeq: nextSeq,
        latestResultId: '',
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      logRoomFirestoreError(err, OperationType.UPDATE, `rooms/${code}`);
      this.callbacks.onError('게임을 시작하지 못했습니다. 다시 시도해 주세요.');
    }
  }

  public nextRound(): void {
    void this.nextRoundAsync();
  }

  private async nextRoundAsync(): Promise<void> {
    if (!this.activeRoomCode || !this.isHost || !this.roomMeta) return;
    const code = this.activeRoomCode;
    const nextIdx = this.roomMeta.currentRoundIdx + 1;
    if (nextIdx >= this.roomMeta.playlist.length) {
      this.showPodium();
      return;
    }

    try {
      const nextSeq = Math.min(9999, (this.roomMeta.roundSeq || 0) + 1);
      const allMembers = Array.from(this.membersMap.values()).filter((m) => !m.kicked);
      for (let i = 0; i < allMembers.length; i += 15) {
        const chunk = allMembers.slice(i, i + 15);
        const batch = writeBatch(db);
        for (const m of chunk) {
          batch.update(doc(db, 'rooms', code, 'members', m.clientId), {
            finished: false,
            roundScore: 0,
            finishTimeMs: 0,
            updatedAt: serverTimestamp(),
          });
        }
        await batch.commit();
      }
      this.lastAppliedResultId = '';
      await updateDoc(doc(db, 'rooms', code), {
        status: 'playing',
        currentRoundIdx: nextIdx,
        roundSeq: nextSeq,
        latestResultId: '',
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      logRoomFirestoreError(err, OperationType.UPDATE, `rooms/${code}`);
    }
  }

  public showPodium(): void {
    if (!this.activeRoomCode || !this.isHost || !this.roomMeta) return;
    void updateDoc(doc(db, 'rooms', this.activeRoomCode), {
      status: 'podium',
      updatedAt: serverTimestamp(),
    }).catch((err) => {
      console.error('Show podium failed:', err);
    });
  }

  public returnWaiting(): void {
    if (!this.activeRoomCode || !this.isHost || !this.roomMeta) return;
    this.lastAppliedResultId = '';
    void updateDoc(doc(db, 'rooms', this.activeRoomCode), {
      status: 'waiting',
      currentRoundIdx: 0,
      latestResultId: '',
      updatedAt: serverTimestamp(),
    }).catch((err) => {
      console.error('Return waiting failed:', err);
    });
  }

  public sendMotion(motion: Omit<RemoteRunnerMotion, 'clientId'>): void {
    if (!this.activeRoomCode) return;
    const now = performance.now();
    const prev = this.lastSentMotion;
    const stateChanged =
      !prev ||
      prev.finished !== motion.finished ||
      prev.eliminated !== motion.eliminated ||
      prev.roundScore !== motion.roundScore;

    if (this.motionWriteInFlight) {
      if (stateChanged) {
        this.pendingCriticalMotion = { ...motion };
      }
      return;
    }

    const throttleMs =
      this.roomMeta?.status === 'waiting'
        ? MOTION_THROTTLE_WAITING_MS
        : MOTION_THROTTLE_PLAYING_MS;

    if (!stateChanged && now - this.lastMotionSentAt < throttleMs) {
      return;
    }
    if (
      !stateChanged &&
      prev &&
      Math.hypot(motion.x - prev.x, motion.y - prev.y, motion.z - prev.z) < 0.35 &&
      prev.diving === motion.diving &&
      prev.grounded === motion.grounded
    ) {
      return;
    }

    this.lastMotionSentAt = now;
    this.lastMemberWriteAtMs = Date.now();
    this.lastSentMotion = { ...motion };
    this.motionWriteInFlight = true;

    const code = this.activeRoomCode;
    const cid = this.clientId;
    void updateDoc(doc(db, 'rooms', code, 'members', cid), {
      x: Math.round(clamp(motion.x, -590, 590) * 100) / 100,
      y: Math.round(clamp(motion.y, -590, 590) * 100) / 100,
      z: Math.round(clamp(motion.z, -590, 590) * 100) / 100,
      yaw: Math.round(clamp(motion.yaw, -95, 95) * 100) / 100,
      vx: Math.round(clamp(motion.vx, -95, 95) * 100) / 100,
      vz: Math.round(clamp(motion.vz, -95, 95) * 100) / 100,
      grounded: Boolean(motion.grounded),
      diving: Boolean(motion.diving),
      tumbling: Boolean(motion.tumbling),
      finished: Boolean(motion.finished),
      eliminated: Boolean(motion.eliminated),
      roundScore: Math.max(0, Math.min(100000, Math.round(motion.roundScore || 0))),
      finishTimeMs: Math.max(0, Math.min(600000, Math.round(motion.finishTimeMs || 0))),
      updatedAt: serverTimestamp(),
    })
      .catch(() => {
        // Ignore transient write conflicts on leave/round end
      })
      .finally(() => {
        this.motionWriteInFlight = false;
        const queued = this.pendingCriticalMotion;
        if (queued) {
          this.pendingCriticalMotion = null;
          this.sendMotion(queued);
        }
      });
  }

  public publishRoundResult(summary: RoundSummary): void {
    void this.publishRoundResultAsync(summary);
  }

  private async publishRoundResultAsync(summary: RoundSummary): Promise<void> {
    if (!this.activeRoomCode || !this.isHost || !this.roomMeta) return;
    const code = this.activeRoomCode;
    const roundSeq = Math.max(0, Math.min(10000, Math.trunc(this.roomMeta.roundSeq || 0)));
    const resultId = `r_${roundSeq}_${Math.trunc(summary.roundIndex)}`;
    this.lastAppliedResultId = resultId;

    const participantsPayload = summary.participants.slice(0, 32).map((p) => ({
      id: p.id,
      name: sanitizeDisplayName(p.name).slice(0, 32),
      teamId: p.teamId !== null && p.teamId >= 0 ? Math.trunc(p.teamId) : -1,
      eliminated: Boolean(p.eliminated),
      roundRank: Math.max(1, Math.trunc(p.roundRank || 1)),
      roundScore: Math.max(0, Math.trunc(p.roundScore || 0)),
      cumulativeScore: Math.max(0, Math.trunc(p.cumulativeScore || 0)),
      finished: Boolean(p.finished),
      finishTimeMs:
        p.finishTimeMs !== null && p.finishTimeMs >= 0 ? Math.trunc(p.finishTimeMs) : -1,
      grabbedCrown: Boolean(p.grabbedCrown),
    }));

    const teamStandingsPayload = summary.teamStandings.slice(0, MAX_TEAMS).map((t) => ({
      teamId: Math.max(0, Math.trunc(t.teamId)),
      name: sanitizeDisplayName(t.name).slice(0, 32),
      hex: t.hex,
      roundScore: Math.max(0, Math.trunc(t.roundScore || 0)),
      cumulativeScore: Math.max(0, Math.trunc(t.cumulativeScore || 0)),
      aliveCount: Math.max(0, Math.trunc(t.aliveCount || 0)),
      eliminated: Boolean(t.eliminated),
    }));

    try {
      const batch = writeBatch(db);
      const resultRef = doc(db, 'rooms', code, 'results', resultId);
      const roomRef = doc(db, 'rooms', code);

      batch.set(resultRef, {
        roomCode: code,
        roundSeq,
        roundIndex: Math.max(0, Math.min(6, Math.trunc(summary.roundIndex))),
        totalRounds: Math.trunc(summary.totalRounds),
        stageId: summary.stageId,
        mode: summary.mode,
        isFinalRound: Boolean(summary.isFinalRound),
        winnerName: sanitizeDisplayName(summary.winnerName || '우승자').slice(0, 32),
        winnerTeamId:
          summary.winnerTeamId !== null && summary.winnerTeamId >= 0
            ? Math.trunc(summary.winnerTeamId)
            : -1,
        participants: participantsPayload,
        teamStandings: teamStandingsPayload,
        createdAt: serverTimestamp(),
      });

      batch.update(roomRef, {
        status: 'round_result',
        latestResultId: resultId,
        updatedAt: serverTimestamp(),
      });

      await batch.commit();
    } catch (err) {
      logRoomFirestoreError(err, OperationType.CREATE, `rooms/${code}/results/${resultId}`);
    }
  }

  public notifyRoundFinished(_roundIdx: number): void {
    if (!this.activeRoomCode || !this.isHost) return;
    void updateDoc(doc(db, 'rooms', this.activeRoomCode), {
      status: 'round_result',
      updatedAt: serverTimestamp(),
    }).catch(() => {});
  }

  public dispose(): void {
    this.clearSubscriptions();
  }
}
