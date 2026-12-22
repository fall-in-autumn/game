import type { QuizQuestion } from './quizData';
import { cloneDefaultQuizQuestions } from './quizData';

export type StageId =
  | 'obstacle_sprint'
  | 'whirly_seesaw'
  | 'door_dash'
  | 'tip_toe'
  | 'slime_climb'
  | 'big_fans'
  | 'tundra_run'
  | 'lily_leapers'
  | 'starchart_highway'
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
    id: 'door_dash',
    name: '문으로 돌진',
    subtitle: '시즌 1 · Door Dash',
    category: 'race',
    categoryLabel: '레이스 · S1',
    description: '수많은 컬러 문 중 부서지는 진짜 문을 찾아 돌파하고 마지막 슬라이드로 결승선에 골인하세요.',
    durationSec: 65,
    accentHex: '#f43f5e',
  },
  {
    id: 'tip_toe',
    name: '살금살금 퍼즐',
    subtitle: '시즌 1·S3 · Tip Toe',
    category: 'race',
    categoryLabel: '레이스 · S1',
    description: '공중 발판 속에 숨겨진 진짜 길을 찾아내세요! 가짜 타일은 밟으면 사라지고 진짜 타일은 황금빛으로 빛납니다.',
    durationSec: 70,
    accentHex: '#eab308',
  },
  {
    id: 'slime_climb',
    name: '슬라임 오르기',
    subtitle: '시즌 1·4 · Slime Climb',
    category: 'race',
    categoryLabel: '레이스 · S1',
    description: '아래에서 차오르는 네온 핑크 슬라임을 피해 다층 장애물 산맥을 정복하고 정상 결승선에 오르세요.',
    durationSec: 75,
    accentHex: '#ec4899',
  },
  {
    id: 'big_fans',
    name: '대형 선풍기',
    subtitle: '시즌 2 · Big Fans',
    category: 'race',
    categoryLabel: '레이스 · S2',
    description: '하늘 위 거대한 회전 선풍기 날개 사이를 점프로 건너뛰며 상공 결승선까지 돌파하세요.',
    durationSec: 70,
    accentHex: '#14b8a6',
  },
  {
    id: 'tundra_run',
    name: '툰드라 런',
    subtitle: '시즌 3 · Tundra Run',
    category: 'race',
    categoryLabel: '레이스 · S3',
    description: '빙판 점프 패드와 회전 얼음 원반을 지나, 굴러오는 거대 눈덩이를 피해 설산 정상에 도달하세요.',
    durationSec: 70,
    accentHex: '#60a5fa',
  },
  {
    id: 'lily_leapers',
    name: '정글 바운스',
    subtitle: '시즌 5 · Lily Leapers',
    category: 'race',
    categoryLabel: '레이스 · S5',
    description: '통통 튀는 거대 연잎 드럼을 연속으로 밟고 정글 신전 정상까지 경쾌하게 도약하세요.',
    durationSec: 70,
    accentHex: '#22c55e',
  },
  {
    id: 'starchart_highway',
    name: '우주 고속도로',
    subtitle: '시즌 S2 · Space Highway',
    category: 'race',
    categoryLabel: '레이스 · S2',
    description: '네온 터보 벨트와 공중 호버 발판, 레이저 스위퍼가 펼쳐진 은하수 고속도로를 질주하세요.',
    durationSec: 70,
    accentHex: '#818cf8',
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
export type GraphicsQuality = 'low' | 'medium' | 'high';

export const GRAPHICS_QUALITY_OPTIONS: {
  id: GraphicsQuality;
  label: string;
  shortLabel: string;
  description: string;
}[] = [
  {
    id: 'low',
    label: '저사양',
    shortLabel: '저',
    description: '크롬북·구형 기기 추천 (그림자·반사 끄기, 해상도 경량화)',
  },
  {
    id: 'medium',
    label: '중사양',
    shortLabel: '중',
    description: '일반 노트북·태블릿 균형 모드 (표준 해상도·경량 그림자)',
  },
  {
    id: 'high',
    label: '고사양',
    shortLabel: '고',
    description: '고화질 모드 (고해상도·부드러운 그림자·전체 효과)',
  },
];

export function detectRecommendedGraphicsQuality(): GraphicsQuality {
  if (typeof navigator === 'undefined') return 'medium';
  const ua = navigator.userAgent || '';
  const isChromebook = /\bCrOS\b/i.test(ua);
  const cores = typeof navigator.hardwareConcurrency === 'number' ? navigator.hardwareConcurrency : 4;
  const mem =
    'deviceMemory' in navigator && typeof (navigator as { deviceMemory?: number }).deviceMemory === 'number'
      ? (navigator as { deviceMemory?: number }).deviceMemory!
      : 8;

  if (isChromebook || (cores <= 4 && mem <= 4)) {
    return 'low';
  }
  if (cores <= 4 || mem <= 4) {
    return 'medium';
  }
  return 'high';
}

export type PatternType =
  | 'solid'
  | 'twotone'
  | 'stripe'
  | 'star'
  | 'checker'
  | 'heart'
  | 'lightning'
  | 'galaxy';
export type VisorStyle =
  | 'classic'
  | 'happy'
  | 'cool'
  | 'wink'
  | 'star_eyes'
  | 'heart_eyes'
  | 'cyber'
  | 'laser';
export type HatType =
  | 'none'
  | 'crown'
  | 'cap'
  | 'antenna'
  | 'halo'
  | 'horns'
  | 'cat_ears'
  | 'propeller'
  | 'party_hat'
  | 'wizard'
  | 'astronaut'
  | 'diamond_crown';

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

export interface LiveRankEntry {
  id: string;
  rank: number;
  name: string;
  isPlayer: boolean;
  isHuman: boolean;
  bodyColor: string;
  teamId: number | null;
  finished: boolean;
  eliminated: boolean;
  metricText: string;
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
  oneShotStreak: number;
  coinRewardPreview: number;
  sessionCoinsEarned: number;
}

export interface MinimapRect {
  x: number;
  z: number;
  w: number;
  d: number;
  kind: 'normal' | 'boost' | 'hazard' | 'moving' | 'wait' | 'finish';
}

export interface MinimapCircle {
  x: number;
  z: number;
  r: number;
  kind: 'turntable' | 'hex' | 'pad' | 'crown';
}

export interface MinimapCourseData {
  stageId: StageId;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  rects: MinimapRect[];
  circles: MinimapCircle[];
  routePoints: { x: number; z: number }[];
  finishLine: { x: number; z: number; w: number } | null;
  crownPoint: { x: number; z: number } | null;
}

export interface MinimapRunnerDot {
  id: string;
  x: number;
  z: number;
  yaw: number;
  isFocus: boolean;
  color: string;
  eliminated: boolean;
  finished: boolean;
}

export interface HudSnapshot {
  phase: GamePhase;
  introProgress: number;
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
  liveRankings: LiveRankEntry[];
  quizState: QuizHudState | null;
  minimapCourse: MinimapCourseData | null;
  minimapRunners: MinimapRunnerDot[];
  minimapTargetPoint: { x: number; z: number; label: string } | null;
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
  coins: number;
  unlockedItems: string[];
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
  const racePool: StageId[] = [
    'obstacle_sprint',
    'whirly_seesaw',
    'door_dash',
    'tip_toe',
    'slime_climb',
    'big_fans',
    'tundra_run',
    'lily_leapers',
    'starchart_highway',
  ];
  const survivalPool: StageId[] = ['hex_drop', 'jump_sweeper'];
  const allPool: StageId[] = [
    ...racePool,
    ...survivalPool,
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

  // Fall Guys Mode-Specific Random Playlists (shuffled without immediate repeats)
  if (config.mode === 'race') {
    const shuffled = [...racePool].sort(() => Math.random() - 0.5);
    return Array.from({ length: count }, (_, i) => shuffled[i % shuffled.length]);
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
