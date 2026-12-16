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
  RoundSummary,
  StageId,
  STAGES,
} from './types';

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
const MOTION_THROTTLE_PLAYING_MS = 650;
const MOTION_THROTTLE_WAITING_MS = 900;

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
  const validRounds = [1, 3, 5, 7];
  const roundCount = validRounds.includes(settings.roundCount)
    ? settings.roundCount
    : DEFAULT_MATCH_CONFIG.roundCount;
  const mode = settings.mode === 'team_cumulative' ? 'team_cumulative' : 'solo_knockout';
  const teamCount = settings.teamCount === 4 ? 4 : 2;
  const stagePickMode = settings.stagePickMode === 'manual' ? 'manual' : 'random';
  const selectedStages: StageId[] = [];
  for (let i = 0; i < roundCount; i++) {
    const candidate = settings.selectedStages[i];
    selectedStages.push(
      VALID_STAGE_IDS.includes(candidate) ? candidate : VALID_STAGE_IDS[i % VALID_STAGE_IDS.length]
    );
  }
  return {
    roundCount,
    mode,
    teamCount,
    teamElimination: roundCount > 1 ? Boolean(settings.teamElimination) : false,
    stagePickMode,
    selectedStages,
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

export class ClassroomRoomClient {
  private callbacks: RoomClientCallbacks;
  private clientId: string = randomClientId();
  private activeRoomCode: string | null = null;
  private isHost = false;
  private roomMeta: InternalRoomMeta | null = null;
  private membersMap = new Map<string, RoomMember & { motion?: RemoteRunnerMotion; kicked?: boolean }>();

  private unsubRoom: Unsubscribe | null = null;
  private unsubMembers: Unsubscribe | null = null;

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

  private clearSubscriptions(): void {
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
    const members: RoomMember[] = [];
    for (const m of this.membersMap.values()) {
      if (m.kicked) continue;
      members.push({
        clientId: m.clientId,
        nickname: m.nickname,
        role: m.role,
        appearance: m.appearance,
        teamId: m.teamId,
        connected: m.connected,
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
          mode: d.mode === 'team_cumulative' ? 'team_cumulative' : 'solo_knockout',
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
          mode: d.mode,
          roundCount: Number(d.roundCount) as 1 | 3 | 5 | 7,
          teamCount: Number(d.teamCount) as 2 | 4,
          teamElimination: Boolean(d.teamElimination),
          stagePickMode: d.stagePickMode,
          selectedStages: Array.isArray(d.selectedStages) ? d.selectedStages : [],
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
        const nextMap = new Map<string, RoomMember & { motion?: RemoteRunnerMotion; kicked?: boolean }>();
        const remoteMotions: RemoteRunnerMotion[] = [];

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

          const member: RoomMember & { motion?: RemoteRunnerMotion; kicked?: boolean } = {
            clientId: cid,
            nickname: sanitizeDisplayName(String(d.nickname || '러너')).slice(0, 24),
            role: d.role === 'teacher' ? 'teacher' : 'student',
            appearance,
            teamId,
            connected: !kicked,
            eliminated: Boolean(d.eliminated),
            cumulativeScore: Number(d.cumulativeScore) || 0,
            roundScore: Number(d.roundScore) || 0,
            finished: Boolean(d.finished),
            finishTimeMs: rawFinish > 0 ? rawFinish : null,
            kicked,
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
        teacherMode: settings.teacherMode,
        fillWithBots: Boolean(settings.fillWithBots),
        currentRoundIdx: 0,
        matchSeed: Math.trunc(matchSeed),
        roundSeq: 0,
        latestResultId: '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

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
        teamId: -1,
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
      this.membersMap.set(this.clientId, {
        clientId: this.clientId,
        nickname: cleanName,
        role: 'teacher',
        appearance: cleanApp,
        teamId: null,
        connected: true,
        eliminated: false,
        cumulativeScore: 0,
        roundScore: 0,
        finished: false,
        finishTimeMs: null,
        kicked: false,
      });

      const initialSnap = this.buildSnapshot();
      if (initialSnap) {
        this.callbacks.onJoined(this.clientId, initialSnap);
      }
      this.attachRoomListeners(roomCode);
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
    const code = rawCode.trim().replace(/[^0-9]/g, '');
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
        teamId: -1,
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

      const settings = sanitizeRoomSettings({
        mode: d.mode,
        roundCount: Number(d.roundCount) as 1 | 3 | 5 | 7,
        teamCount: Number(d.teamCount) as 2 | 4,
        teamElimination: Boolean(d.teamElimination),
        stagePickMode: d.stagePickMode,
        selectedStages: Array.isArray(d.selectedStages) ? d.selectedStages : [],
        teacherMode: d.teacherMode,
        fillWithBots: Boolean(d.fillWithBots),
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
      this.membersMap.set(this.clientId, {
        clientId: this.clientId,
        nickname: cleanName,
        role: 'student',
        appearance: cleanApp,
        teamId: null,
        connected: true,
        eliminated: false,
        cumulativeScore: 0,
        roundScore: 0,
        finished: false,
        finishTimeMs: null,
        kicked: false,
      });

      const initialSnap = this.buildSnapshot();
      if (initialSnap) {
        this.callbacks.onJoined(this.clientId, initialSnap);
      }
      this.attachRoomListeners(code);
    } catch (err) {
      console.error('Join room failed:', err);
      this.callbacks.onError('방 입장에 실패했습니다. 방 코드를 다시 확인해 주세요.');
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
    const settings = sanitizeRoomSettings(rawSettings);
    const playlist = buildPlaylist(settings);
    void updateDoc(doc(db, 'rooms', this.activeRoomCode), {
      mode: settings.mode,
      roundCount: settings.roundCount,
      teamCount: settings.teamCount,
      teamElimination: settings.teamElimination,
      stagePickMode: settings.stagePickMode,
      selectedStages: settings.selectedStages,
      playlist,
      teacherMode: settings.teacherMode,
      fillWithBots: settings.fillWithBots,
      updatedAt: serverTimestamp(),
    }).catch((err) => {
      console.error('Update settings failed:', err);
    });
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
      let runnerIdx = 0;
      const memberUpdates = allMembers.map((m) => {
        const isActiveRunner = m.role === 'student' || settings.teacherMode === 'player';
        const teamId =
          isActiveRunner && settings.mode === 'team_cumulative'
            ? runnerIdx % settings.teamCount
            : -1;
        if (isActiveRunner) runnerIdx++;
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
    this.lastSentMotion = { ...motion };
    this.motionWriteInFlight = true;

    const code = this.activeRoomCode;
    const cid = this.clientId;
    void updateDoc(doc(db, 'rooms', code, 'members', cid), {
      x: Math.round(clamp(motion.x, -490, 490) * 100) / 100,
      y: Math.round(clamp(motion.y, -490, 490) * 100) / 100,
      z: Math.round(clamp(motion.z, -490, 490) * 100) / 100,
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

    const teamStandingsPayload = summary.teamStandings.slice(0, 4).map((t) => ({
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
