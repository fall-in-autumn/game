import { createClient, RealtimeChannel, SupabaseClient } from '@supabase/supabase-js';
import { sanitizeAppearance, sanitizeDisplayName } from '../firebase';
import { sanitizeQuizQuestions } from './quizData';
import {
  AuthoritativeParticipantResult,
  AuthoritativeRoundResult,
  AuthoritativeTeamStanding,
  RemoteRunnerMotion,
  RoomMatchSettings,
  RoomMember,
  RoomSnapshot,
  RoomStatus,
  RoomSyncSignal,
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

export interface RoomClientCallbacks {
  onJoined: (clientId: string, room: RoomSnapshot) => void;
  onState: (room: RoomSnapshot) => void;
  onGameStart: (room: RoomSnapshot) => void;
  onRoundAdvance: (room: RoomSnapshot) => void;
  onAuthoritativeRoundResult: (result: AuthoritativeRoundResult) => void;
  onPodiumOpen: (room: RoomSnapshot) => void;
  onMotions: (motions: RemoteRunnerMotion[]) => void;
  onSyncSignal?: (signal: RoomSyncSignal) => void;
  onClosed: (reason: string) => void;
  onError: (message: string) => void;
  onConnectionChange: (connected: boolean) => void;
}

const VALID_STAGE_IDS: StageId[] = STAGES.map((s) => s.id);
const VALID_REGULAR_STAGE_IDS: StageId[] = REGULAR_STAGES.map((s) => s.id);

let cachedSupabaseClient: SupabaseClient | null = null;

function normalizeSupabaseUrl(raw: string): string {
  const cleaned = raw.trim().replace(/^["']|["']$/g, '').trim();
  if (!cleaned) return '';
  try {
    const parsed = new URL(cleaned);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.origin;
    }
  } catch {
    if (/^[a-z0-9-]+\.supabase\.co(\/.*)?$/i.test(cleaned)) {
      return `https://${cleaned.split('/')[0]}`;
    }
  }
  return '';
}

function readSupabaseConfig(): { url: string; anonKey: string } {
  const url = normalizeSupabaseUrl(String(import.meta.env.VITE_SUPABASE_URL || ''));
  const anonKey = String(import.meta.env.VITE_SUPABASE_ANON_KEY || '')
    .trim()
    .replace(/^["']|["']$/g, '')
    .trim();
  return { url, anonKey };
}

export function isSupabaseRealtimeConfigured(): boolean {
  const { url, anonKey } = readSupabaseConfig();
  if (!url || !anonKey) return false;
  if (url.includes('YOUR_SUPABASE') || anonKey.includes('YOUR_SUPABASE')) return false;
  return /^https?:\/\/.+/i.test(url) && anonKey.length >= 20;
}

function getSupabaseClient(): SupabaseClient {
  if (!cachedSupabaseClient) {
    const { url, anonKey } = readSupabaseConfig();
    cachedSupabaseClient = createClient(url, anonKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
      },
      realtime: {
        params: {
          eventsPerSecond: 20,
        },
      },
    });
  }
  return cachedSupabaseClient;
}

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
  return String(100000 + Math.floor(Math.random() * 900000));
}

function randomClientId(): string {
  const rand = Math.random().toString(36).slice(2, 10);
  const ts = Date.now().toString(36).slice(-5);
  return `sb_${ts}${rand}`.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 32);
}

function clamp(val: number, min: number, max: number): number {
  if (!Number.isFinite(val)) return 0;
  return Math.max(min, Math.min(max, val));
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
  status: RoomStatus;
  settings: RoomMatchSettings;
  playlist: StageId[];
  currentRoundIdx: number;
  matchSeed: number;
  roundSeq: number;
  latestResultId: string;
}

export class SupabaseRealtimeRoomClient {
  private callbacks: RoomClientCallbacks;
  private supabase: SupabaseClient;
  private channel: RealtimeChannel | null = null;
  private clientId: string = randomClientId();
  private activeRoomCode: string | null = null;
  private isHost = false;
  private roomMeta: InternalRoomMeta | null = null;
  private membersMap = new Map<string, RoomMember>();
  private selfMemberBackup: RoomMember | null = null;
  private joinedConfirmed = false;
  private opSeq = 0;

  private joinRetryTimer: number | null = null;
  private joinTimeoutTimer: number | null = null;
  private presenceGraceTimers = new Map<string, number>();

  private lastRoundSeq = -1;
  private lastAppliedResultId = '';
  private lastMotionSentAt = 0;
  private lastSentMotion: Omit<RemoteRunnerMotion, 'clientId'> | null = null;

  constructor(callbacks: RoomClientCallbacks) {
    this.callbacks = callbacks;
    this.supabase = getSupabaseClient();
  }

  public connect(): void {
    this.callbacks.onConnectionChange(true);
  }

  private clearJoinTimers(): void {
    if (this.joinRetryTimer !== null) {
      window.clearInterval(this.joinRetryTimer);
      this.joinRetryTimer = null;
    }
    if (this.joinTimeoutTimer !== null) {
      window.clearTimeout(this.joinTimeoutTimer);
      this.joinTimeoutTimer = null;
    }
  }

  private clearPresenceGraceTimers(): void {
    for (const timerId of this.presenceGraceTimers.values()) {
      window.clearTimeout(timerId);
    }
    this.presenceGraceTimers.clear();
  }

  private cleanupChannel(): void {
    this.clearJoinTimers();
    this.clearPresenceGraceTimers();
    if (this.channel) {
      const ch = this.channel;
      this.channel = null;
      void this.supabase.removeChannel(ch).catch(() => {});
    }
    this.activeRoomCode = null;
    this.isHost = false;
    this.roomMeta = null;
    this.membersMap.clear();
    this.selfMemberBackup = null;
    this.joinedConfirmed = false;
    this.lastRoundSeq = -1;
    this.lastAppliedResultId = '';
    this.lastMotionSentAt = 0;
    this.lastSentMotion = null;
  }

  private buildSnapshot(): RoomSnapshot | null {
    if (!this.roomMeta) return null;
    const members = Array.from(this.membersMap.values()).map((m) => ({
      ...m,
      appearance: { ...m.appearance },
    }));
    members.sort((a, b) => {
      if (a.role !== b.role) return a.role === 'teacher' ? -1 : 1;
      return a.nickname.localeCompare(b.nickname, 'ko');
    });
    return {
      roomCode: this.roomMeta.roomCode,
      hostClientId: this.roomMeta.hostClientId,
      status: this.roomMeta.status,
      settings: this.roomMeta.settings,
      playlist: [...this.roomMeta.playlist],
      currentRoundIdx: this.roomMeta.currentRoundIdx,
      matchSeed: this.roomMeta.matchSeed,
      latestResultId: this.roomMeta.latestResultId,
      members,
    };
  }

  private broadcast(event: string, payload: Record<string, unknown>): void {
    if (!this.channel) return;
    void this.channel
      .send({
        type: 'broadcast',
        event,
        payload,
      })
      .catch(() => {});
  }

  private broadcastHostSnapshot(ackClientId?: string): void {
    if (!this.isHost) return;
    const snapshot = this.buildSnapshot();
    if (!snapshot) return;
    this.broadcast('room_snapshot', {
      snapshot,
      roundSeq: this.roomMeta?.roundSeq ?? 0,
      ackClientId: ackClientId || null,
    });
  }

  private pickBalancedTeamForHost(): number {
    if (!this.roomMeta) return 0;
    const teamCount = this.roomMeta.settings.teamCount;
    const counts = new Array<number>(teamCount).fill(0);
    for (const m of this.membersMap.values()) {
      const active =
        m.role === 'student' || this.roomMeta.settings.teacherMode === 'player';
      if (active && m.teamId !== null && m.teamId >= 0 && m.teamId < teamCount) {
        counts[m.teamId] += 1;
      }
    }
    let minVal = Infinity;
    for (const c of counts) {
      if (c < minVal) minVal = c;
    }
    const candidates: number[] = [];
    for (let t = 0; t < teamCount; t++) {
      if (counts[t] === minVal) candidates.push(t);
    }
    return candidates[Math.floor(Math.random() * candidates.length)] ?? 0;
  }

  private assignHostTeams(shuffleAll: boolean): void {
    if (!this.isHost || !this.roomMeta) return;
    const { mode, teamCount, teacherMode } = this.roomMeta.settings;
    if (mode !== 'team_cumulative') {
      for (const m of this.membersMap.values()) {
        m.teamId = null;
      }
      return;
    }

    const all = Array.from(this.membersMap.values());
    const active = all.filter((m) => m.role === 'student' || teacherMode === 'player');
    const spectators = all.filter((m) => m.role === 'teacher' && teacherMode === 'spectator');
    spectators.forEach((m) => {
      m.teamId = null;
    });

    if (shuffleAll) {
      const shuffled = shuffleArray(active);
      const startOffset = Math.floor(Math.random() * teamCount);
      shuffled.forEach((m, idx) => {
        m.teamId = (startOffset + idx) % teamCount;
      });
    } else {
      for (const m of active) {
        if (m.teamId === null || m.teamId < 0 || m.teamId >= teamCount) {
          m.teamId = this.pickBalancedTeamForHost();
        }
      }
    }
  }

  private applyIncomingSnapshotAsClient(snapshot: RoomSnapshot, roundSeq?: number): RoomSnapshot {
    const cleanSettings = sanitizeRoomSettings(snapshot.settings);
    const playlist = Array.isArray(snapshot.playlist)
      ? (snapshot.playlist.filter((id) => VALID_STAGE_IDS.includes(id)) as StageId[])
      : buildPlaylist(cleanSettings);
    this.roomMeta = {
      roomCode: snapshot.roomCode,
      hostClientId: snapshot.hostClientId,
      status: snapshot.status,
      settings: cleanSettings,
      playlist: playlist.length > 0 ? playlist : buildPlaylist(cleanSettings),
      currentRoundIdx: Number(snapshot.currentRoundIdx) || 0,
      matchSeed: Number(snapshot.matchSeed) || 1,
      roundSeq: typeof roundSeq === 'number' ? roundSeq : this.roomMeta?.roundSeq ?? 0,
      latestResultId: snapshot.latestResultId || '',
    };

    const nextMap = new Map<string, RoomMember>();
    for (const rawM of snapshot.members || []) {
      const member: RoomMember = {
        ...rawM,
        nickname: sanitizeDisplayName(rawM.nickname || '러너').slice(0, 24),
        appearance: sanitizeAppearance(rawM.appearance || {}),
      };
      nextMap.set(member.clientId, member);
    }

    const selfInSnap = nextMap.get(this.clientId);
    if (selfInSnap) {
      this.selfMemberBackup = selfInSnap;
    } else if (this.selfMemberBackup) {
      nextMap.set(this.clientId, { ...this.selfMemberBackup, connected: true });
    }
    this.membersMap = nextMap;
    return this.buildSnapshot() || snapshot;
  }

  public createRoom(
    nickname: string,
    appearance: CharacterAppearance,
    rawSettings: RoomMatchSettings
  ): void {
    const myOp = ++this.opSeq;
    if (this.activeRoomCode && this.isHost) {
      this.broadcast('room_closed', { reason: '교사가 새 방을 만들었습니다.' });
    }
    this.cleanupChannel();

    const nextClientId = randomClientId();
    const roomCode = randomRoomCode();
    const settings = sanitizeRoomSettings(rawSettings);
    const cleanApp = sanitizeAppearance(appearance);
    const cleanName = sanitizeDisplayName(nickname || '선생님').slice(0, 24);
    const playlist = buildPlaylist(settings);
    const matchSeed = Math.max(1, Math.floor(Math.random() * 999999));

    this.clientId = nextClientId;
    this.activeRoomCode = roomCode;
    this.isHost = true;
    this.joinedConfirmed = true;
    this.lastRoundSeq = 0;
    this.lastAppliedResultId = '';

    this.roomMeta = {
      roomCode,
      hostClientId: nextClientId,
      status: 'waiting',
      settings,
      playlist,
      currentRoundIdx: 0,
      matchSeed,
      roundSeq: 0,
      latestResultId: '',
    };

    const hostTeamId =
      settings.mode === 'team_cumulative' && settings.teacherMode === 'player' ? 0 : null;
    const nowMs = Date.now();
    const selfMember: RoomMember = {
      clientId: nextClientId,
      nickname: cleanName,
      role: 'teacher',
      appearance: cleanApp,
      teamId: hostTeamId,
      connected: true,
      lastSeenMs: nowMs,
      eliminated: false,
      cumulativeScore: 0,
      roundScore: 0,
      finished: false,
      finishTimeMs: null,
    };
    this.selfMemberBackup = selfMember;
    this.membersMap.set(nextClientId, selfMember);

    const channel = this.supabase.channel(`tumble-room-${roomCode}`, {
      config: {
        broadcast: { self: false, ack: false },
        presence: { key: nextClientId },
      },
    });
    this.channel = channel;

    channel
      .on('broadcast', { event: 'join_request' }, ({ payload }) => {
        if (!this.isHost || !this.roomMeta || !payload) return;
        const cid = String(payload.clientId || '').trim();
        if (!cid || cid === this.clientId) return;

        if (this.roomMeta.status !== 'waiting') {
          this.broadcast('join_rejected', {
            targetClientId: cid,
            reason: '이미 게임이 진행 중인 방입니다. 다음 판 대기 시간에 입장해 주세요.',
          });
          return;
        }

        const existing = this.membersMap.get(cid);
        const memberName = sanitizeDisplayName(String(payload.nickname || '학생')).slice(0, 24);
        const memberApp = sanitizeAppearance(
          (payload.appearance as Partial<CharacterAppearance>) || {}
        );
        const teamId =
          this.roomMeta.settings.mode === 'team_cumulative'
            ? existing?.teamId !== null &&
              existing?.teamId !== undefined &&
              existing.teamId < this.roomMeta.settings.teamCount
              ? existing.teamId
              : this.pickBalancedTeamForHost()
            : null;

        const now = Date.now();
        this.membersMap.set(cid, {
          clientId: cid,
          nickname: memberName,
          role: 'student',
          appearance: memberApp,
          teamId,
          connected: true,
          lastSeenMs: now,
          eliminated: false,
          cumulativeScore: existing?.cumulativeScore ?? 0,
          roundScore: existing?.roundScore ?? 0,
          finished: false,
          finishTimeMs: null,
        });

        const graceTimer = this.presenceGraceTimers.get(cid);
        if (graceTimer !== undefined) {
          window.clearTimeout(graceTimer);
          this.presenceGraceTimers.delete(cid);
        }

        const snap = this.buildSnapshot();
        if (snap) {
          this.callbacks.onState(snap);
        }
        this.broadcastHostSnapshot(cid);
      })
      .on('broadcast', { event: 'profile_update' }, ({ payload }) => {
        if (!this.isHost || !payload) return;
        const cid = String(payload.clientId || '');
        const member = this.membersMap.get(cid);
        if (!member) return;
        member.nickname = sanitizeDisplayName(String(payload.nickname || member.nickname)).slice(
          0,
          24
        );
        member.appearance = sanitizeAppearance(
          (payload.appearance as Partial<CharacterAppearance>) || member.appearance
        );
        member.connected = true;
        member.lastSeenMs = Date.now();
        const snap = this.buildSnapshot();
        if (snap) this.callbacks.onState(snap);
        this.broadcastHostSnapshot();
      })
      .on('broadcast', { event: 'leave_notice' }, ({ payload }) => {
        if (!this.isHost || !payload) return;
        const cid = String(payload.clientId || '');
        if (!cid || cid === this.clientId) return;
        if (this.membersMap.delete(cid)) {
          const snap = this.buildSnapshot();
          if (snap) this.callbacks.onState(snap);
          this.broadcastHostSnapshot();
        }
      })
      .on('broadcast', { event: 'motion' }, ({ payload }) => {
        if (!payload) return;
        const motion = payload as unknown as RemoteRunnerMotion;
        if (!motion.clientId || motion.clientId === this.clientId) return;
        const member = this.membersMap.get(motion.clientId);
        if (member) {
          member.connected = true;
          member.lastSeenMs = Date.now();
          member.finished = Boolean(motion.finished);
          member.eliminated = Boolean(motion.eliminated);
          member.roundScore = Math.max(0, Number(motion.roundScore) || 0);
          member.finishTimeMs =
            motion.finishTimeMs !== null && Number.isFinite(motion.finishTimeMs)
              ? motion.finishTimeMs
              : member.finishTimeMs;
        }
        this.callbacks.onMotions([motion]);
      })
      .on('presence', { event: 'join' }, ({ key }) => {
        if (!this.isHost || !key || key === this.clientId) return;
        const timer = this.presenceGraceTimers.get(key);
        if (timer !== undefined) {
          window.clearTimeout(timer);
          this.presenceGraceTimers.delete(key);
        }
        const member = this.membersMap.get(key);
        if (member && !member.connected) {
          member.connected = true;
          member.lastSeenMs = Date.now();
          const snap = this.buildSnapshot();
          if (snap) this.callbacks.onState(snap);
          this.broadcastHostSnapshot();
        }
      })
      .on('presence', { event: 'leave' }, ({ key }) => {
        if (!this.isHost || !key || key === this.clientId) return;
        const member = this.membersMap.get(key);
        if (!member) return;
        // Brief grace window so transient mobile Wi-Fi handoffs don't flicker disconnect state
        const existingTimer = this.presenceGraceTimers.get(key);
        if (existingTimer !== undefined) {
          window.clearTimeout(existingTimer);
        }
        const timerId = window.setTimeout(() => {
          this.presenceGraceTimers.delete(key);
          const current = this.membersMap.get(key);
          if (!current) return;
          const presenceState = this.channel?.presenceState() || {};
          if (key in presenceState) return;
          current.connected = false;
          const snap = this.buildSnapshot();
          if (snap) this.callbacks.onState(snap);
          this.broadcastHostSnapshot();
        }, 5500);
        this.presenceGraceTimers.set(key, timerId);
      });

    let initialSubscribed = false;
    channel.subscribe((status, err) => {
      if (myOp !== this.opSeq) return;
      if (status === 'SUBSCRIBED') {
        void channel
          .track({
            clientId: nextClientId,
            role: 'teacher',
            joinedAt: Date.now(),
          })
          .catch(() => {});
        const snap = this.buildSnapshot();
        if (!initialSubscribed) {
          initialSubscribed = true;
          if (snap) {
            this.callbacks.onJoined(nextClientId, snap);
          }
        } else if (snap) {
          this.broadcastHostSnapshot();
        }
      } else if (!initialSubscribed && (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT')) {
        console.error('Supabase Realtime host subscribe error:', status, err);
        this.cleanupChannel();
        this.callbacks.onError(
          'Supabase 실시간 서버 연결에 실패했습니다. 잠시 후 다시 시도해 주세요.'
        );
      }
    });
  }

  public joinRoom(rawCode: string, nickname: string, appearance: CharacterAppearance): void {
    const normalizedDigits = rawCode.replace(/[０-９]/g, (ch) =>
      String.fromCharCode(ch.charCodeAt(0) - 0xfee0)
    );
    const code = normalizedDigits.trim().replace(/[^0-9]/g, '');
    if (code.length !== 6) {
      this.callbacks.onError('6자리 숫자 입장 코드를 정확히 입력해 주세요.');
      return;
    }

    const myOp = ++this.opSeq;
    if (this.activeRoomCode && !this.isHost) {
      this.broadcast('leave_notice', { clientId: this.clientId });
    }
    this.cleanupChannel();

    const nextClientId = randomClientId();
    const cleanApp = sanitizeAppearance(appearance);
    const cleanName = sanitizeDisplayName(nickname || '학생').slice(0, 24);
    this.clientId = nextClientId;
    this.activeRoomCode = code;
    this.isHost = false;
    this.joinedConfirmed = false;
    this.selfMemberBackup = {
      clientId: nextClientId,
      nickname: cleanName,
      role: 'student',
      appearance: cleanApp,
      teamId: null,
      connected: true,
      lastSeenMs: Date.now(),
      eliminated: false,
      cumulativeScore: 0,
      roundScore: 0,
      finished: false,
      finishTimeMs: null,
    };

    const channel = this.supabase.channel(`tumble-room-${code}`, {
      config: {
        broadcast: { self: false, ack: false },
        presence: { key: nextClientId },
      },
    });
    this.channel = channel;

    const sendJoinRequest = () => {
      this.broadcast('join_request', {
        clientId: nextClientId,
        nickname: cleanName,
        appearance: cleanApp,
      });
    };

    channel
      .on('broadcast', { event: 'room_snapshot' }, ({ payload }) => {
        if (myOp !== this.opSeq || !payload || !payload.snapshot) return;
        const incomingSnap = payload.snapshot as RoomSnapshot;
        const roundSeq = typeof payload.roundSeq === 'number' ? payload.roundSeq : undefined;
        const ackClientId = typeof payload.ackClientId === 'string' ? payload.ackClientId : '';
        const includesSelf =
          ackClientId === nextClientId ||
          incomingSnap.members.some((m) => m.clientId === nextClientId);

        if (!this.joinedConfirmed) {
          if (!includesSelf) return;
          this.joinedConfirmed = true;
          this.clearJoinTimers();
          const synced = this.applyIncomingSnapshotAsClient(incomingSnap, roundSeq);
          this.lastRoundSeq = this.roomMeta?.roundSeq ?? 0;
          this.callbacks.onJoined(nextClientId, synced);
          return;
        }

        const synced = this.applyIncomingSnapshotAsClient(incomingSnap, roundSeq);
        this.callbacks.onState(synced);
      })
      .on('broadcast', { event: 'join_rejected' }, ({ payload }) => {
        if (myOp !== this.opSeq || !payload) return;
        if (String(payload.targetClientId || '') !== nextClientId) return;
        this.cleanupChannel();
        this.callbacks.onError(
          String(payload.reason || '방에 입장할 수 없습니다. 방 코드를 확인해 주세요.')
        );
      })
      .on('broadcast', { event: 'game_start' }, ({ payload }) => {
        if (myOp !== this.opSeq || !this.joinedConfirmed || !payload?.snapshot) return;
        const seq = Number(payload.roundSeq) || 0;
        if (seq === this.lastRoundSeq) return;
        this.lastRoundSeq = seq;
        this.lastMotionSentAt = 0;
        this.lastSentMotion = null;
        this.lastAppliedResultId = '';
        const synced = this.applyIncomingSnapshotAsClient(payload.snapshot as RoomSnapshot, seq);
        this.callbacks.onGameStart(synced);
      })
      .on('broadcast', { event: 'round_advance' }, ({ payload }) => {
        if (myOp !== this.opSeq || !this.joinedConfirmed || !payload?.snapshot) return;
        const seq = Number(payload.roundSeq) || 0;
        if (seq === this.lastRoundSeq) return;
        this.lastRoundSeq = seq;
        this.lastMotionSentAt = 0;
        this.lastSentMotion = null;
        this.lastAppliedResultId = '';
        const synced = this.applyIncomingSnapshotAsClient(payload.snapshot as RoomSnapshot, seq);
        this.callbacks.onRoundAdvance(synced);
      })
      .on('broadcast', { event: 'round_result' }, ({ payload }) => {
        if (myOp !== this.opSeq || !this.joinedConfirmed || !payload?.result) return;
        const resultId = String(payload.resultId || '');
        if (resultId && resultId === this.lastAppliedResultId) return;
        this.lastAppliedResultId = resultId;
        if (payload.snapshot) {
          const synced = this.applyIncomingSnapshotAsClient(payload.snapshot as RoomSnapshot);
          this.callbacks.onState(synced);
        }
        this.callbacks.onAuthoritativeRoundResult(payload.result as AuthoritativeRoundResult);
      })
      .on('broadcast', { event: 'podium_open' }, ({ payload }) => {
        if (myOp !== this.opSeq || !this.joinedConfirmed || !payload?.snapshot) return;
        const synced = this.applyIncomingSnapshotAsClient(payload.snapshot as RoomSnapshot);
        this.callbacks.onPodiumOpen(synced);
      })
      .on('broadcast', { event: 'member_kicked' }, ({ payload }) => {
        if (myOp !== this.opSeq || !payload) return;
        const target = String(payload.targetClientId || '');
        const list = Array.isArray(payload.targetClientIds)
          ? (payload.targetClientIds as string[])
          : [];
        if (target === nextClientId || list.includes(nextClientId)) {
          this.cleanupChannel();
          this.callbacks.onClosed('교사에 의해 대기실에서 퇴장되었습니다.');
        }
      })
      .on('broadcast', { event: 'room_closed' }, ({ payload }) => {
        if (myOp !== this.opSeq) return;
        this.cleanupChannel();
        this.callbacks.onClosed(String(payload?.reason || '교사가 방을 종료했습니다.'));
      })
      .on('broadcast', { event: 'motion' }, ({ payload }) => {
        if (!this.joinedConfirmed || !payload) return;
        const motion = payload as unknown as RemoteRunnerMotion;
        if (!motion.clientId || motion.clientId === nextClientId) return;
        this.callbacks.onMotions([motion]);
      })
      .on('broadcast', { event: 'sync_signal' }, ({ payload }) => {
        if (myOp !== this.opSeq || !this.joinedConfirmed || !payload) return;
        const signal = payload.signal as RoomSyncSignal | undefined;
        if (!signal || typeof signal.kind !== 'string') return;
        this.callbacks.onSyncSignal?.(signal);
      });

    let initialSubscribed = false;
    channel.subscribe((status, err) => {
      if (myOp !== this.opSeq) return;
      if (status === 'SUBSCRIBED') {
        void channel
          .track({
            clientId: nextClientId,
            role: 'student',
            joinedAt: Date.now(),
          })
          .catch(() => {});
        if (!initialSubscribed) {
          initialSubscribed = true;
          sendJoinRequest();
          let retries = 0;
          this.joinRetryTimer = window.setInterval(() => {
            if (this.joinedConfirmed || myOp !== this.opSeq) {
              this.clearJoinTimers();
              return;
            }
            retries += 1;
            if (retries <= 5) {
              sendJoinRequest();
            }
          }, 800);
          this.joinTimeoutTimer = window.setTimeout(() => {
            if (!this.joinedConfirmed && myOp === this.opSeq) {
              this.cleanupChannel();
              this.callbacks.onError(
                '방 코드를 찾을 수 없습니다. 교사가 방을 만든 뒤 안내한 6자리 코드를 입력해 주세요.'
              );
            }
          }, 4800);
        } else if (!this.joinedConfirmed) {
          sendJoinRequest();
        }
      } else if (!initialSubscribed && (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT')) {
        console.error('Supabase Realtime student subscribe error:', status, err);
        this.cleanupChannel();
        this.callbacks.onError(
          '네트워크 연결이 불안정합니다. 인터넷 연결을 확인한 뒤 다시 시도해 주세요.'
        );
      }
    });
  }

  public leaveRoom(): void {
    this.opSeq += 1;
    if (this.activeRoomCode && this.channel) {
      if (this.isHost) {
        this.broadcast('room_closed', { reason: '교사가 방을 종료했습니다.' });
      } else {
        this.broadcast('leave_notice', { clientId: this.clientId });
      }
    }
    this.cleanupChannel();
  }

  public updateProfile(nickname: string, appearance: CharacterAppearance): void {
    if (!this.activeRoomCode) return;
    const cleanName = sanitizeDisplayName(nickname).slice(0, 24);
    const cleanApp = sanitizeAppearance(appearance);
    if (this.selfMemberBackup) {
      this.selfMemberBackup = {
        ...this.selfMemberBackup,
        nickname: cleanName,
        appearance: cleanApp,
      };
    }
    const self = this.membersMap.get(this.clientId);
    if (self) {
      self.nickname = cleanName;
      self.appearance = cleanApp;
    }
    if (this.isHost) {
      const snap = this.buildSnapshot();
      if (snap) this.callbacks.onState(snap);
      this.broadcastHostSnapshot();
    } else {
      this.broadcast('profile_update', {
        clientId: this.clientId,
        nickname: cleanName,
        appearance: cleanApp,
      });
    }
  }

  public updateSettings(rawSettings: RoomMatchSettings): void {
    if (!this.activeRoomCode || !this.isHost || !this.roomMeta) return;
    const prev = this.roomMeta.settings;
    const settings = sanitizeRoomSettings(rawSettings);
    const playlist = buildPlaylist(settings);
    this.roomMeta.settings = settings;
    this.roomMeta.playlist = playlist;

    const teamConfigChanged =
      prev.mode !== settings.mode ||
      prev.teamCount !== settings.teamCount ||
      prev.teacherMode !== settings.teacherMode;
    if (teamConfigChanged) {
      this.assignHostTeams(settings.mode === 'team_cumulative');
    }

    const snap = this.buildSnapshot();
    if (snap) this.callbacks.onState(snap);
    this.broadcastHostSnapshot();
  }

  public shuffleTeams(): void {
    if (!this.activeRoomCode || !this.isHost || !this.roomMeta) return;
    if (this.roomMeta.settings.mode !== 'team_cumulative') return;
    this.assignHostTeams(true);
    const snap = this.buildSnapshot();
    if (snap) this.callbacks.onState(snap);
    this.broadcastHostSnapshot();
  }

  public kickMember(targetClientId: string): void {
    if (!this.activeRoomCode || !this.isHost || targetClientId === this.clientId) return;
    this.membersMap.delete(targetClientId);
    this.broadcast('member_kicked', { targetClientId });
    const snap = this.buildSnapshot();
    if (snap) this.callbacks.onState(snap);
    this.broadcastHostSnapshot();
  }

  public kickDisconnectedMembers(): string[] {
    if (!this.activeRoomCode || !this.isHost) return [];
    const disconnectedIds: string[] = [];
    for (const m of this.membersMap.values()) {
      if (m.clientId !== this.clientId && m.role === 'student' && !m.connected) {
        disconnectedIds.push(m.clientId);
      }
    }
    if (disconnectedIds.length === 0) return [];
    disconnectedIds.forEach((cid) => this.membersMap.delete(cid));
    this.broadcast('member_kicked', { targetClientIds: disconnectedIds });
    const snap = this.buildSnapshot();
    if (snap) this.callbacks.onState(snap);
    this.broadcastHostSnapshot();
    return disconnectedIds;
  }

  public startGame(): void {
    if (!this.activeRoomCode || !this.isHost || !this.roomMeta) return;
    const settings = this.roomMeta.settings;
    const activeMembers = Array.from(this.membersMap.values()).filter(
      (m) => m.role === 'student' || settings.teacherMode === 'player'
    );
    if (activeMembers.length === 0 && !settings.fillWithBots) {
      this.callbacks.onError(
        '참여할 플레이어가 없습니다. 학생이 입장하거나 교사 참여 모드 또는 AI 봇 채우기를 켜 주세요.'
      );
      return;
    }

    this.assignHostTeams(false);
    for (const m of this.membersMap.values()) {
      m.finished = false;
      m.eliminated = false;
      m.roundScore = 0;
      m.cumulativeScore = 0;
      m.finishTimeMs = null;
    }

    const nextSeq = Math.min(9999, (this.roomMeta.roundSeq || 0) + 1);
    this.roomMeta.status = 'playing';
    this.roomMeta.playlist = buildPlaylist(settings);
    this.roomMeta.currentRoundIdx = 0;
    this.roomMeta.matchSeed = Math.max(1, Math.floor(Math.random() * 999999));
    this.roomMeta.roundSeq = nextSeq;
    this.roomMeta.latestResultId = '';

    this.lastRoundSeq = nextSeq;
    this.lastAppliedResultId = '';
    this.lastMotionSentAt = 0;
    this.lastSentMotion = null;

    const snap = this.buildSnapshot();
    if (!snap) return;
    this.broadcast('game_start', { snapshot: snap, roundSeq: nextSeq });
    this.callbacks.onGameStart(snap);
  }

  public nextRound(): void {
    if (!this.activeRoomCode || !this.isHost || !this.roomMeta) return;
    const nextIdx = this.roomMeta.currentRoundIdx + 1;
    if (nextIdx >= this.roomMeta.playlist.length) {
      this.showPodium();
      return;
    }

    for (const m of this.membersMap.values()) {
      m.finished = false;
      m.roundScore = 0;
      m.finishTimeMs = null;
    }

    const nextSeq = Math.min(9999, (this.roomMeta.roundSeq || 0) + 1);
    this.roomMeta.status = 'playing';
    this.roomMeta.currentRoundIdx = nextIdx;
    this.roomMeta.roundSeq = nextSeq;
    this.roomMeta.latestResultId = '';

    this.lastRoundSeq = nextSeq;
    this.lastAppliedResultId = '';
    this.lastMotionSentAt = 0;
    this.lastSentMotion = null;

    const snap = this.buildSnapshot();
    if (!snap) return;
    this.broadcast('round_advance', { snapshot: snap, roundSeq: nextSeq });
    this.callbacks.onRoundAdvance(snap);
  }

  public showPodium(): void {
    if (!this.activeRoomCode || !this.isHost || !this.roomMeta) return;
    this.roomMeta.status = 'podium';
    const snap = this.buildSnapshot();
    if (!snap) return;
    this.broadcast('podium_open', { snapshot: snap });
    this.callbacks.onPodiumOpen(snap);
  }

  public returnWaiting(): void {
    if (!this.activeRoomCode || !this.isHost || !this.roomMeta) return;
    this.roomMeta.status = 'waiting';
    this.roomMeta.currentRoundIdx = 0;
    this.roomMeta.latestResultId = '';
    this.lastAppliedResultId = '';
    const snap = this.buildSnapshot();
    if (snap) this.callbacks.onState(snap);
    this.broadcastHostSnapshot();
  }

  private getBroadcastThrottleMs(status: RoomStatus): number {
    const count = this.membersMap.size;
    if (status === 'waiting') {
      return count <= 15 ? 450 : 900;
    }
    if (count <= 12) return 180;
    if (count <= 24) return 280;
    return 420;
  }

  public sendMotion(motion: Omit<RemoteRunnerMotion, 'clientId'>): void {
    if (!this.activeRoomCode || !this.roomMeta || !this.channel) return;
    const status = this.roomMeta.status;
    if (status !== 'playing' && status !== 'waiting') return;
    if (this.isHost && this.roomMeta.settings.teacherMode === 'spectator' && status === 'playing') {
      return;
    }

    const now = performance.now();
    const prev = this.lastSentMotion;

    if (
      prev &&
      ((prev.finished && motion.finished) || (prev.eliminated && motion.eliminated)) &&
      prev.roundScore === motion.roundScore &&
      prev.finishTimeMs === motion.finishTimeMs
    ) {
      return;
    }

    const criticalChanged =
      !prev ||
      prev.finished !== motion.finished ||
      prev.eliminated !== motion.eliminated ||
      prev.roundScore !== motion.roundScore;

    if (!criticalChanged) {
      const throttleMs = this.getBroadcastThrottleMs(status);
      if (now - this.lastMotionSentAt < throttleMs) return;
      if (
        prev &&
        Math.hypot(motion.x - prev.x, motion.y - prev.y, motion.z - prev.z) < 0.35 &&
        prev.diving === motion.diving &&
        prev.grounded === motion.grounded
      ) {
        return;
      }
    }

    this.lastMotionSentAt = now;
    this.lastSentMotion = { ...motion };

    this.broadcast('motion', {
      clientId: this.clientId,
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
      finishTimeMs:
        motion.finishTimeMs !== null && Number.isFinite(motion.finishTimeMs)
          ? Math.max(0, Math.min(600000, Math.round(motion.finishTimeMs)))
          : null,
    });
  }

  public publishRoundResult(summary: RoundSummary): void {
    if (!this.activeRoomCode || !this.isHost || !this.roomMeta) return;
    const code = this.activeRoomCode;
    const roundSeq = Math.max(0, Math.min(10000, Math.trunc(this.roomMeta.roundSeq || 0)));
    const resultId = `r_${roundSeq}_${Math.trunc(summary.roundIndex)}`;
    this.lastAppliedResultId = resultId;
    this.roomMeta.status = 'round_result';
    this.roomMeta.latestResultId = resultId;

    const participants: AuthoritativeParticipantResult[] = summary.participants
      .slice(0, 50)
      .map((p) => ({
        id: p.id,
        name: sanitizeDisplayName(p.name).slice(0, 32),
        teamId: p.teamId !== null && p.teamId >= 0 ? Math.trunc(p.teamId) : null,
        eliminated: Boolean(p.eliminated),
        roundRank: Math.max(1, Math.trunc(p.roundRank || 1)),
        roundScore: Math.max(0, Math.trunc(p.roundScore || 0)),
        cumulativeScore: Math.max(0, Math.trunc(p.cumulativeScore || 0)),
        finished: Boolean(p.finished),
        finishTimeMs:
          p.finishTimeMs !== null && p.finishTimeMs >= 0 ? Math.trunc(p.finishTimeMs) : null,
        grabbedCrown: Boolean(p.grabbedCrown),
      }));

    const teamStandings: AuthoritativeTeamStanding[] = summary.teamStandings
      .slice(0, MAX_TEAMS)
      .map((t) => ({
        teamId: Math.max(0, Math.trunc(t.teamId)),
        name: sanitizeDisplayName(t.name).slice(0, 32),
        hex: t.hex,
        roundScore: Math.max(0, Math.trunc(t.roundScore || 0)),
        cumulativeScore: Math.max(0, Math.trunc(t.cumulativeScore || 0)),
        aliveCount: Math.max(0, Math.trunc(t.aliveCount || 0)),
        eliminated: Boolean(t.eliminated),
      }));

    const result: AuthoritativeRoundResult = {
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
          : null,
      participants,
      teamStandings,
    };

    const snap = this.buildSnapshot();
    if (snap) this.callbacks.onState(snap);
    this.broadcast('round_result', {
      resultId,
      result,
      snapshot: snap,
    });
  }

  public sendSyncSignal(signal: RoomSyncSignal): void {
    if (!this.activeRoomCode || !this.isHost || !this.channel) return;
    this.broadcast('sync_signal', { signal });
  }

  public notifyRoundFinished(_roundIdx: number): void {
    if (!this.activeRoomCode || !this.isHost || !this.roomMeta) return;
    this.roomMeta.status = 'round_result';
    this.broadcastHostSnapshot();
  }

  public dispose(): void {
    this.leaveRoom();
  }
}
