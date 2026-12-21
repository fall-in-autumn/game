import type { QuizQuestion } from './quizData';
import { cloneDefaultQuizQuestions } from './quizData';

export type StageId =
  | 'obstacle_sprint'
  | 'whirly_seesaw'
  | 'hex_drop'
  | 'jump_sweeper'
  | 'crown_blitz'
  | 'quiz_relay';

export type StageCategory = 'race' | 'survival' | 'points_final' | 'quiz_relay';

export interface StageMeta {
  id: StageId;
  name: string;
  subtitle: string;
  category: StageCategory;
  categoryLabel: string;
  description: string;
  durationSec: number;
  accentHex: string;
}

export const STAGES: StageMeta[] = [
  {
    id: 'obstacle_sprint',
    name: '장애물 질주',
    subtitle: 'Obstacle Sprint',
    category: 'race',
    categoryLabel: '레이스',
    description: '회전 스위퍼, 스윙 진자, 튕기는 범퍼와 가속 벨트를 돌파해 결승선에 도달하세요.',
    durationSec: 65,
    accentHex: '#38bdf8',
  },
  {
    id: 'whirly_seesaw',
    name: '회전 시소 캐니언',
    subtitle: 'Whirly Seesaw',
    category: 'race',
    categoryLabel: '레이스',
    description: '기울어지는 시소 발판과 회전 원반, 점프 패드 위에서 균형을 유지하며 완주하세요.',
    durationSec: 70,
    accentHex: '#fb923c',
  },
  {
    id: 'hex_drop',
    name: '육각 타일 서바이벌',
    subtitle: 'Hex-A-Drop',
    category: 'survival',
    categoryLabel: '탈락전',
    description: '밟으면 빛나며 사라지는 3층 육각 타일 경기장에서 최후의 생존자가 되세요.',
    durationSec: 60,
    accentHex: '#a855f7',
  },
  {
    id: 'jump_sweeper',
    name: '점프 쇼다운',
    subtitle: 'Jump Sweeper',
    category: 'survival',
    categoryLabel: '탈락전',
    description: '점점 빨라지는 상·하단 회전 막대를 점프로 피하며 끝까지 살아남으세요.',
    durationSec: 55,
    accentHex: '#ef4444',
  },
  {
    id: 'crown_blitz',
    name: '크라운 링 블리츠',
    subtitle: 'Crown & Ring Blitz',
    category: 'points_final',
    categoryLabel: '결승 · 점수전',
    description: '황금 링을 모아 점수를 쌓고 정상의 황금 크라운을 차지하세요. 팀전에서는 링 쟁탈전으로 진행됩니다.',
    durationSec: 55,
    accentHex: '#f59e0b',
  },
  {
    id: 'quiz_relay',
    name: '테일즈 퀴즈 릴레이',
    subtitle: 'Quiz Relay (10 Stages)',
    category: 'quiz_relay',
    categoryLabel: '퀴즈 릴레이',
    description: '같은 출발선에서 달려 총 10개의 퀴즈 관문을 돌파하세요! 정답 후 빈 대기 발판에 올라가면 전원 동시 출발합니다.',
    durationSec: 720,
    accentHex: '#22d3ee',
  },
];

export const REGULAR_STAGES: StageMeta[] = STAGES.filter((s) => s.id !== 'quiz_relay');

export const STAGE_MAP: Record<StageId, StageMeta> = STAGES.reduce(
  (acc, stage) => {
    acc[stage.id] = stage;
    return acc;
  },
  {} as Record<StageId, StageMeta>
);

export type RoundCount = 1 | 3 | 5 | 7;
export type GameMode =
  | 'race'
  | 'survival'
  | 'team_cumulative'
  | 'final'
  | 'quiz_relay'
  | 'solo_knockout'
  | 'solo_cumulative';

export function getGameModeLabel(mode: GameMode): string {
  switch (mode) {
    case 'race':
      return '레이스';
    case 'survival':
      return '생존';
    case 'team_cumulative':
      return '팀';
    case 'final':
      return '결승전';
    case 'quiz_relay':
      return '퀴즈 릴레이';
    case 'solo_cumulative':
      return '개인 누적 점수전';
    case 'solo_knockout':
    default:
      return '개인 탈락전';
  }
}

export function isKnockoutMode(mode: GameMode): boolean {
  return (
    mode === 'race' ||
    mode === 'survival' ||
    mode === 'final' ||
    mode === 'solo_knockout'
  );
}
export type StagePickMode = 'random' | 'manual';
export type PatternType = 'solid' | 'twotone' | 'stripe' | 'star';
export type VisorStyle = 'classic' | 'happy' | 'cool' | 'wink';
export type HatType = 'none' | 'crown' | 'cap' | 'antenna' | 'halo' | 'horns';

export interface CharacterAppearance {
  bodyColor: string;
  pattern: PatternType;
  patternColor: string;
  visorStyle: VisorStyle;
  hatType: HatType;
}

export const DEFAULT_APPEARANCE: CharacterAppearance = {
  bodyColor: '#f43f5e',
  pattern: 'twotone',
  patternColor: '#fef08a',
  visorStyle: 'classic',
  hatType: 'none',
};

export const COLOR_SWATCHES = [
  { name: '코랄 로즈', hex: '#f43f5e' },
  { name: '스카이 블루', hex: '#0ea5e9' },
  { name: '선샤인 골드', hex: '#f59e0b' },
  { name: '민트 에메랄드', hex: '#10b981' },
  { name: '로열 바이올렛', hex: '#8b5cf6' },
  { name: '탠저린 오렌지', hex: '#f97316' },
  { name: '크림 화이트', hex: '#f8fafc' },
  { name: '미드나잇 슬레이트', hex: '#334155' },
];

export interface TeamDefinition {
  id: number;
  name: string;
  shortName: string;
  hex: string;
  bgClass: string;
  textClass: string;
}

export const MIN_TEAMS = 2;
export const MAX_TEAMS = 8;

export const TEAMS: TeamDefinition[] = [
  { id: 0, name: '레드 팀', shortName: 'RED', hex: '#ef4444', bgClass: 'bg-red-500', textClass: 'text-red-400' },
  { id: 1, name: '블루 팀', shortName: 'BLUE', hex: '#3b82f6', bgClass: 'bg-blue-500', textClass: 'text-blue-400' },
  { id: 2, name: '골드 팀', shortName: 'GOLD', hex: '#eab308', bgClass: 'bg-amber-400', textClass: 'text-amber-300' },
  { id: 3, name: '민트 팀', shortName: 'MINT', hex: '#14b8a6', bgClass: 'bg-teal-500', textClass: 'text-teal-300' },
  { id: 4, name: '퍼플 팀', shortName: 'PURP', hex: '#a855f7', bgClass: 'bg-purple-500', textClass: 'text-purple-300' },
  { id: 5, name: '오렌지 팀', shortName: 'ORNG', hex: '#f97316', bgClass: 'bg-orange-500', textClass: 'text-orange-300' },
  { id: 6, name: '핑크 팀', shortName: 'PINK', hex: '#ec4899', bgClass: 'bg-pink-500', textClass: 'text-pink-300' },
  { id: 7, name: '라임 팀', shortName: 'LIME', hex: '#84cc16', bgClass: 'bg-lime-500', textClass: 'text-lime-300' },
];

export interface MatchConfig {
  roundCount: RoundCount;
  mode: GameMode;
  teamCount: number;
  teamElimination: boolean;
  stagePickMode: StagePickMode;
  selectedStages: StageId[];
  quizQuestions?: QuizQuestion[];
  quizItemsEnabled?: boolean;
  quizTimeLimitSec?: number;
}

export const DEFAULT_MATCH_CONFIG: MatchConfig = {
  roundCount: 3,
  mode: 'race',
  teamCount: 2,
  teamElimination: false,
  stagePickMode: 'random',
  selectedStages: ['obstacle_sprint', 'whirly_seesaw', 'obstacle_sprint'],
  quizQuestions: cloneDefaultQuizQuestions(),
  quizItemsEnabled: true,
  quizTimeLimitSec: 45,
};

export type PowerUpType = 'speed' | 'jump' | 'shield' | 'shockwave' | 'star';

export interface ActiveBuffHud {
  type: Exclude<PowerUpType, 'shockwave' | 'star'>;
  label: string;
  colorHex: string;
  remainingSec: number;
  durationSec: number;
}

export interface ParticipantState {
  id: string;
  name: string;
  isPlayer: boolean;
  isRemote?: boolean;
  teamId: number | null;
  appearance: CharacterAppearance;
  eliminated: boolean;
  eliminatedRound?: number;
  cumulativeScore: number;
  roundScore: number;
  finished: boolean;
  finishTimeMs: number | null;
  survivedSec: number;
  ringsCollected: number;
  grabbedCrown: boolean;
  roundRank: number;
}

export interface SpectatorTargetInfo {
  id: string;
  name: string;
  isHuman: boolean;
  teamId: number | null;
  bodyColor: string;
  eliminated: boolean;
  finished: boolean;
  roundScore: number;
  score: number;
}

export interface TeamStanding {
  teamId: number;
  name: string;
  hex: string;
  roundScore: number;
  cumulativeScore: number;
  aliveCount: number;
  eliminated: boolean;
}

export type GamePhase =
  | 'lobby'
  | 'intro'
  | 'countdown'
  | 'playing'
  | 'round_result'
  | 'podium';

export interface QuizHudState {
  sectionIndex: number;
  totalSections: number;
  sectionThemeName: string;
  subPhase: 'align_countdown' | 'running';
  alignCountdown: number;
  sectionTimeLeftSec: number;
  sectionTimeLimitSec: number;
  speedBonusPreview: number;
  itemsEnabled: boolean;
  promptQuestion: QuizQuestion | null;
  passedCurrentGate: boolean;
  inWaitingPlaza: boolean;
  onWaitingPad: boolean;
  padReadyCount: number;
  waitingCount: number;
  totalRunners: number;
  solvedCount: number;
  wrongAttempts: number;
}

export interface HudSnapshot {
  phase: GamePhase;
  currentRound: number;
  totalRounds: number;
  stageId: StageId;
  timeLeftSec: number;
  countdownValue: number;
  qualifiedCount: number;
  qualifyQuota: number;
  aliveCount: number;
  totalActiveCount: number;
  playerRank: number;
  playerFinished: boolean;
  playerEliminated: boolean;
  playerRoundScore: number;
  playerCumulativeScore: number;
  playerTeamId: number | null;
  diveCooldownRatio: number;
  activeBuff: ActiveBuffHud | null;
  teamStandings: TeamStanding[];
  statusBanner: string | null;
  isSpectator: boolean;
  spectateTargetId: string;
  spectatorTargets: SpectatorTargetInfo[];
  quizState: QuizHudState | null;
}

export interface RoundSummary {
  roundIndex: number;
  totalRounds: number;
  stageId: StageId;
  mode: GameMode;
  playerQualified: boolean;
  playerEliminated: boolean;
  playerRank: number;
  playerRoundScore: number;
  playerCumulativeScore: number;
  bestRaceMsInRound: number | null;
  isFinalRound: boolean;
  matchEndedEarly: boolean;
  participants: ParticipantState[];
  teamStandings: TeamStanding[];
  winnerName: string;
  winnerTeamId: number | null;
  playerWonCrown: boolean;
}

export interface UserProfileDoc {
  uid: string;
  displayName: string;
  bodyColor: string;
  pattern: PatternType;
  patternColor: string;
  visorStyle: VisorStyle;
  hatType: HatType;
  crowns: number;
  totalScore: number;
  soloWins: number;
  teamWins: number;
  matchesPlayed: number;
  roundsQualified: number;
  bestRaceMs: number;
}

export interface LeaderboardEntryDoc {
  uid: string;
  displayName: string;
  bodyColor: string;
  hatType: HatType;
  crowns: number;
  totalScore: number;
  teamWins: number;
  bestRaceMs: number;
  matchesPlayed: number;
  isPublic: boolean;
}

export interface MatchRecordDoc {
  id?: string;
  uid: string;
  mode: GameMode;
  roundCount: number;
  placement: number;
  earnedScore: number;
  wonCrown: boolean;
  teamName: string;
  createdAtMs?: number;
}

export function buildPlaylist(config: MatchConfig): StageId[] {
  if (config.mode === 'quiz_relay') {
    return ['quiz_relay'];
  }
  const count = config.roundCount;
  const racePool: StageId[] = ['obstacle_sprint', 'whirly_seesaw'];
  const survivalPool: StageId[] = ['hex_drop', 'jump_sweeper'];
  const allPool: StageId[] = [
    'obstacle_sprint',
    'whirly_seesaw',
    'hex_drop',
    'jump_sweeper',
    'crown_blitz',
  ];

  if (config.stagePickMode === 'manual') {
    const fallbackPool =
      config.mode === 'race'
        ? racePool
        : config.mode === 'survival'
          ? survivalPool
          : config.mode === 'final'
            ? (['crown_blitz'] as StageId[])
            : allPool;
    const out: StageId[] = [];
    for (let i = 0; i < count; i++) {
      const candidate = config.selectedStages[i];
      out.push(
        candidate && candidate !== 'quiz_relay'
          ? candidate
          : fallbackPool[i % fallbackPool.length]
      );
    }
    return out;
  }

  // Fall Guys Mode-Specific Random Playlists
  if (config.mode === 'race') {
    const startIdx = Math.floor(Math.random() * racePool.length);
    return Array.from({ length: count }, (_, i) => racePool[(startIdx + i) % racePool.length]);
  }

  if (config.mode === 'survival') {
    const startIdx = Math.floor(Math.random() * survivalPool.length);
    return Array.from(
      { length: count },
      (_, i) => survivalPool[(startIdx + i) % survivalPool.length]
    );
  }

  if (config.mode === 'final') {
    if (count === 1) return ['crown_blitz'];
    const finalsMid: StageId[] = ['crown_blitz', 'hex_drop', 'jump_sweeper'];
    const playlist: StageId[] = [];
    for (let i = 0; i < count - 1; i++) {
      playlist.push(finalsMid[i % finalsMid.length]);
    }
    playlist.push('crown_blitz');
    return playlist;
  }

  if (count === 1) {
    return [allPool[Math.floor(Math.random() * allPool.length)]];
  }

  const playlist: StageId[] = [];
  for (let i = 0; i < count - 1; i++) {
    const pool = i % 2 === 0 ? racePool : survivalPool;
    let pick = pool[Math.floor(Math.random() * pool.length)];
    if (playlist.length > 0 && playlist[playlist.length - 1] === pick) {
      pick = pool.find((s) => s !== pick) || pick;
    }
    playlist.push(pick);
  }
  const finalPool: StageId[] =
    config.mode === 'team_cumulative' || config.mode === 'solo_cumulative'
      ? ['crown_blitz']
      : ['crown_blitz', 'hex_drop', 'jump_sweeper'];
  playlist.push(finalPool[Math.floor(Math.random() * finalPool.length)]);
  return playlist;
}

export const BOT_NAMES = [
  '통통젤리',
  '번개콩',
  '구르미',
  '치즈볼',
  '로켓빈',
  '민트초코',
  '별똥별',
  '다이브킹',
  '스피드런',
  '푸딩팝',
  '코랄점퍼',
  '슈퍼시소',
  '육각마스터',
  '골든크라운',
  '구름타기',
  '럭키스타',
  '바운스봇',
  '터보러너',
  '하이점프',
];
