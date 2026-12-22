import React, { useEffect, useMemo, useState } from 'react';
import {
  BookOpenCheck,
  Check,
  Clock,
  Crown,
  Flag,
  Flame,
  Minus,
  Pencil,
  Plus,
  Shuffle,
  Sparkles,
  Users,
} from 'lucide-react';
import { soundEngine } from '../game/audio';
import { sanitizeQuizQuestions } from '../game/quizData';
import {
  GameMode,
  MAX_TEAMS,
  MatchConfig,
  MIN_TEAMS,
  REGULAR_STAGES,
  RoundCount,
  STAGE_MAP,
  StageId,
  TEAMS,
} from '../game/types';
import { QuizEditorModal } from './QuizEditorModal';

interface MatchSettingsControlsProps {
  config: MatchConfig;
  onChangeConfig: (next: MatchConfig) => void;
  onShuffleTeams?: () => void;
  disabled?: boolean;
}

const FALL_GUYS_MODES: {
  id: GameMode;
  label: string;
  desc: string;
  activeClass: string;
  icon: React.ReactNode;
}[] = [
  {
    id: 'race',
    label: '레이스',
    desc: '장애물 스피드런',
    activeClass: 'border-sky-400 bg-sky-500/20 text-white shadow-[0_0_16px_rgba(56,189,248,0.22)]',
    icon: <Flag className="h-4 w-4 text-sky-400" />,
  },
  {
    id: 'survival',
    label: '생존',
    desc: '끝까지 살아남기',
    activeClass: 'border-rose-400 bg-rose-500/20 text-white shadow-[0_0_16px_rgba(244,63,94,0.22)]',
    icon: <Flame className="h-4 w-4 text-rose-400" />,
  },
  {
    id: 'team_cumulative',
    label: '팀',
    desc: '팀 협동 점수전',
    activeClass: 'border-emerald-400 bg-emerald-500/20 text-white shadow-[0_0_16px_rgba(16,185,129,0.22)]',
    icon: <Users className="h-4 w-4 text-emerald-400" />,
  },
  {
    id: 'final',
    label: '결승전',
    desc: '크라운 최종 승부',
    activeClass: 'border-amber-400 bg-amber-500/20 text-white shadow-[0_0_16px_rgba(245,158,11,0.25)]',
    icon: <Crown className="h-4 w-4 text-amber-400" />,
  },
];

const ROUND_OPTIONS: RoundCount[] = [1, 3, 5, 7];

function defaultStagesForMode(mode: GameMode, count: RoundCount): StageId[] {
  if (mode === 'quiz_relay') return ['quiz_relay'];
  const pool: StageId[] =
    mode === 'race'
      ? REGULAR_STAGES.filter((s) => s.category === 'race').map((s) => s.id)
      : mode === 'survival'
        ? REGULAR_STAGES.filter((s) => s.category === 'survival').map((s) => s.id)
        : mode === 'final'
          ? ['crown_blitz']
          : REGULAR_STAGES.map((s) => s.id);
  return Array.from({ length: count }, (_, i) => pool[i % pool.length]);
}

export const MatchSettingsControls: React.FC<MatchSettingsControlsProps> = ({
  config,
  onChangeConfig,
  onShuffleTeams,
  disabled = false,
}) => {
  const [activeSlotIdx, setActiveSlotIdx] = useState(0);
  const [quizEditorOpen, setQuizEditorOpen] = useState(false);

  useEffect(() => {
    if (activeSlotIdx >= config.roundCount) {
      setActiveSlotIdx(Math.max(0, config.roundCount - 1));
    }
  }, [config.roundCount, activeSlotIdx]);

  const safeTeamCount = Math.max(MIN_TEAMS, Math.min(MAX_TEAMS, Math.trunc(config.teamCount || 2)));
  const isQuizRelay = config.mode === 'quiz_relay';
  const quizList = useMemo(() => sanitizeQuizQuestions(config.quizQuestions), [config.quizQuestions]);
  const quizItemsEnabled = config.quizItemsEnabled !== false;
  const quizTimeLimitSec = Math.max(10, Math.min(60, Math.trunc(config.quizTimeLimitSec || 45)));
  const mcCount = quizList.filter((q) => q.type === 'multiple_choice').length;
  const saCount = quizList.length - mcCount;

  const handleModeChange = (mode: GameMode) => {
    if (disabled) return;
    soundEngine.playClick();

    if (mode === 'quiz_relay') {
      onChangeConfig({
        ...config,
        mode: 'quiz_relay',
        roundCount: 1,
        stagePickMode: 'random',
        selectedStages: ['quiz_relay'],
        teamElimination: false,
        quizQuestions: quizList,
        quizItemsEnabled,
        quizTimeLimitSec,
      });
      return;
    }

    const nextRoundCount: RoundCount =
      mode === 'final'
        ? 1
        : config.mode === 'quiz_relay' || config.mode === 'final'
          ? 3
          : config.roundCount;

    onChangeConfig({
      ...config,
      mode,
      roundCount: nextRoundCount,
      selectedStages: defaultStagesForMode(mode, nextRoundCount),
      teamCount: safeTeamCount,
      teamElimination:
        mode === 'team_cumulative' && nextRoundCount > 1 && safeTeamCount >= 3
          ? config.teamElimination
          : false,
    });
  };

  const handleTeamCountChange = (delta: number) => {
    if (disabled) return;
    const nextCount = Math.max(MIN_TEAMS, Math.min(MAX_TEAMS, safeTeamCount + delta));
    if (nextCount === safeTeamCount) return;
    soundEngine.playClick();
    onChangeConfig({
      ...config,
      teamCount: nextCount,
      teamElimination: config.roundCount > 1 && nextCount >= 3 ? config.teamElimination : false,
    });
  };

  const handleTeamEliminationToggle = () => {
    if (disabled || config.roundCount <= 1 || safeTeamCount < 3) return;
    soundEngine.playClick();
    onChangeConfig({
      ...config,
      teamElimination: !config.teamElimination,
    });
  };

  const handleRoundCountChange = (roundCount: RoundCount) => {
    if (disabled) return;
    soundEngine.playClick();
    const fallback = defaultStagesForMode(config.mode, roundCount);
    const nextStages = Array.from({ length: roundCount }, (_, i) => {
      const candidate = config.selectedStages[i];
      return candidate && candidate !== 'quiz_relay' ? candidate : fallback[i];
    });
    onChangeConfig({
      ...config,
      roundCount,
      selectedStages: nextStages,
      teamElimination:
        config.mode === 'team_cumulative' && roundCount > 1 && safeTeamCount >= 3
          ? config.teamElimination
          : false,
    });
  };

  const handleStagePickModeChange = (stagePickMode: 'random' | 'manual') => {
    if (disabled) return;
    soundEngine.playClick();
    const fallback = defaultStagesForMode(config.mode, config.roundCount);
    const nextStages = Array.from({ length: config.roundCount }, (_, i) => {
      const candidate = config.selectedStages[i];
      return candidate && candidate !== 'quiz_relay' ? candidate : fallback[i];
    });
    onChangeConfig({ ...config, stagePickMode, selectedStages: nextStages });
  };

  const assignStageToActiveSlot = (stageId: StageId) => {
    if (disabled) return;
    soundEngine.playClick();
    const updated = [...config.selectedStages];
    while (updated.length < config.roundCount) {
      updated.push(REGULAR_STAGES[updated.length % REGULAR_STAGES.length].id);
    }
    updated[activeSlotIdx] = stageId;
    onChangeConfig({ ...config, selectedStages: updated });
    if (activeSlotIdx + 1 < config.roundCount) {
      setActiveSlotIdx(activeSlotIdx + 1);
    }
  };

  const shuffleManualStages = () => {
    if (disabled) return;
    soundEngine.playClick();
    const nextStages: StageId[] = [];
    for (let i = 0; i < config.roundCount; i++) {
      nextStages.push(REGULAR_STAGES[Math.floor(Math.random() * REGULAR_STAGES.length)].id);
    }
    onChangeConfig({ ...config, selectedStages: nextStages });
  };

  const selectedStageInActiveSlot =
    config.selectedStages[activeSlotIdx] && config.selectedStages[activeSlotIdx] !== 'quiz_relay'
      ? config.selectedStages[activeSlotIdx]
      : REGULAR_STAGES[activeSlotIdx % REGULAR_STAGES.length].id;

  return (
    <div className="flex flex-col gap-3">
      {/* 1. Fall Guys Style Game Mode Grid */}
      <div>
        <span className="mb-1.5 block text-[11px] font-bold text-slate-400">게임모드</span>
        <div className="grid grid-cols-2 gap-2">
          {FALL_GUYS_MODES.map((m) => {
            const isActive =
              config.mode === m.id ||
              (m.id === 'race' && config.mode === 'solo_knockout') ||
              (m.id === 'final' && config.mode === 'solo_cumulative');
            return (
              <button
                key={m.id}
                type="button"
                disabled={disabled}
                onClick={() => handleModeChange(m.id)}
                className={`flex items-center gap-2.5 rounded-xl border px-3 py-2.5 text-left transition-all active:scale-[0.98] disabled:opacity-60 ${
                  isActive
                    ? m.activeClass
                    : 'border-white/10 bg-slate-950/85 text-slate-300 hover:border-white/25 hover:text-white'
                }`}
              >
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-900">
                  {m.icon}
                </div>
                <div className="min-w-0">
                  <div className="font-display text-xs font-black text-white">{m.label}</div>
                  <div className="truncate text-[10px] font-medium text-slate-400">{m.desc}</div>
                </div>
              </button>
            );
          })}
        </div>

        {/* Bonus Special Mode: 10-Stage Quiz Relay */}
        <button
          type="button"
          disabled={disabled}
          onClick={() => handleModeChange('quiz_relay')}
          className={`mt-2 flex w-full items-center justify-between gap-2 rounded-xl border px-3 py-2 text-left transition-all active:scale-[0.99] disabled:opacity-60 ${
            isQuizRelay
              ? 'border-cyan-400 bg-cyan-500/20 text-white shadow-[0_0_16px_rgba(34,211,238,0.2)]'
              : 'border-white/10 bg-slate-950/85 text-slate-300 hover:border-white/25 hover:text-white'
          }`}
        >
          <div className="flex items-center gap-2.5">
            <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-slate-900">
              <BookOpenCheck className="h-4 w-4 text-cyan-400" />
            </div>
            <div>
              <span className="font-display text-xs font-black text-white">퀴즈 릴레이</span>
              <span className="ml-2 text-[10px] font-semibold text-slate-400">
                10구간 멀티코스 · 객관식 {mcCount} / 단답형 {saCount}
              </span>
            </div>
          </div>
          {isQuizRelay && (
            <span className="font-mono-num rounded-md bg-cyan-400/20 px-2 py-0.5 text-[10px] font-black text-cyan-200">
              선택됨
            </span>
          )}
        </button>

        {/* Dedicated Quiz Relay Controls (Un-nested buttons!) */}
        {isQuizRelay && (
          <div className="mt-2 flex flex-col gap-2.5 rounded-xl border border-cyan-400/30 bg-slate-950/90 p-3">
            {/* Problem Editor Button */}
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="text-[11px] font-extrabold text-cyan-200">출제 문제 (총 10문제)</div>
                <div className="truncate text-[10px] text-slate-400">
                  객관식 {mcCount} · 단답형 {saCount}
                </div>
              </div>
              <button
                type="button"
                disabled={disabled}
                onClick={() => {
                  soundEngine.playClick();
                  setQuizEditorOpen(true);
                }}
                className="flex shrink-0 items-center gap-1.5 rounded-lg bg-amber-400 px-3 py-1.5 text-[11px] font-black text-slate-950 shadow-sm transition-colors hover:bg-amber-300 active:scale-[0.98] disabled:opacity-50"
              >
                <Pencil className="h-3.5 w-3.5" />
                문제 편집
              </button>
            </div>

            {/* Item Battle Mode Toggle */}
            <div className="flex items-center justify-between gap-2 border-t border-white/10 pt-2">
              <div className="flex items-center gap-1.5">
                <Sparkles className="h-3.5 w-3.5 text-amber-400" />
                <div>
                  <div className="text-[11px] font-extrabold text-slate-200">아이템전</div>
                  <div className="text-[10px] text-slate-400">
                    {quizItemsEnabled ? '터보·점프·방패·충격파 등장' : '아이템 없이 순수 대결'}
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-1 rounded-lg border border-white/10 bg-slate-900 p-0.5">
                <button
                  type="button"
                  disabled={disabled}
                  onClick={() => {
                    if (quizItemsEnabled) return;
                    soundEngine.playClick();
                    onChangeConfig({ ...config, quizItemsEnabled: true });
                  }}
                  className={`rounded-md px-2.5 py-1 text-[11px] font-black transition-colors ${
                    quizItemsEnabled
                      ? 'bg-amber-400 text-slate-950'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  ON
                </button>
                <button
                  type="button"
                  disabled={disabled}
                  onClick={() => {
                    if (!quizItemsEnabled) return;
                    soundEngine.playClick();
                    onChangeConfig({ ...config, quizItemsEnabled: false });
                  }}
                  className={`rounded-md px-2.5 py-1 text-[11px] font-black transition-colors ${
                    !quizItemsEnabled
                      ? 'bg-sky-500 text-slate-950'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  OFF
                </button>
              </div>
            </div>

            {/* Per-Question Time Limit */}
            <div className="flex items-center justify-between gap-2 border-t border-white/10 pt-2">
              <div className="flex items-center gap-1.5">
                <Clock className="h-3.5 w-3.5 text-sky-400" />
                <div>
                  <div className="text-[11px] font-extrabold text-slate-200">문제당 공통 제한시간</div>
                  <div className="text-[10px] text-slate-400">전원 동일 시간 · 종료 후 동시 출발</div>
                </div>
              </div>
              <div className="flex items-center gap-1 rounded-lg border border-white/10 bg-slate-900 p-0.5">
                {[35, 45, 60].map((sec) => {
                  const active = quizTimeLimitSec === sec;
                  return (
                    <button
                      key={sec}
                      type="button"
                      disabled={disabled}
                      onClick={() => {
                        soundEngine.playClick();
                        onChangeConfig({ ...config, quizTimeLimitSec: sec });
                      }}
                      className={`font-mono-num rounded-md px-2 py-1 text-[11px] font-black transition-colors ${
                        active
                          ? 'bg-cyan-400 text-slate-950'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      {sec}초
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* 2. Round Count + Stage Pick Mode (Hidden for Quiz Relay) */}
      {!isQuizRelay && (
        <div className="grid grid-cols-1 gap-2.5">
          <div>
            <span className="mb-1.5 block text-[11px] font-bold text-slate-400">라운드 수</span>
            <div className="grid grid-cols-4 gap-1.5 rounded-xl border border-white/10 bg-slate-950 p-1">
              {ROUND_OPTIONS.map((rc) => {
                const active = config.roundCount === rc;
                return (
                  <button
                    key={rc}
                    type="button"
                    disabled={disabled}
                    onClick={() => handleRoundCountChange(rc)}
                    className={`font-mono-num rounded-lg py-1.5 text-xs font-black transition-colors whitespace-nowrap ${
                      active
                        ? 'bg-amber-400 text-slate-950 shadow-sm'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {rc === 1 ? '단판' : `${rc}R`}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <span className="mb-1.5 block text-[11px] font-bold text-slate-400">스테이지</span>
            <div className="grid grid-cols-2 gap-1.5 rounded-xl border border-white/10 bg-slate-950 p-1">
              <button
                type="button"
                disabled={disabled}
                onClick={() => handleStagePickModeChange('random')}
                className={`rounded-lg py-1.5 text-xs font-extrabold transition-colors whitespace-nowrap ${
                  config.stagePickMode === 'random'
                    ? 'bg-sky-500 text-slate-950 shadow-sm'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                랜덤 스테이지
              </button>
              <button
                type="button"
                disabled={disabled}
                onClick={() => handleStagePickModeChange('manual')}
                className={`rounded-lg py-1.5 text-xs font-extrabold transition-colors whitespace-nowrap ${
                  config.stagePickMode === 'manual'
                    ? 'bg-emerald-500 text-slate-950 shadow-sm'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                직접 선택
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 3. Team Count + Shuffle Controls (Only in Team Mode) */}
      {config.mode === 'team_cumulative' && (
        <div className="flex flex-col gap-2 rounded-xl border border-emerald-400/25 bg-slate-950/90 p-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold text-slate-300">팀 개수</span>
            <div className="flex items-center gap-1 rounded-lg border border-white/10 bg-slate-900 p-0.5">
              <button
                type="button"
                disabled={disabled || safeTeamCount <= MIN_TEAMS}
                onClick={() => handleTeamCountChange(-1)}
                aria-label="팀 줄이기"
                className="flex h-7 w-7 items-center justify-center rounded-md text-slate-300 transition-colors hover:bg-slate-800 hover:text-white disabled:opacity-35"
              >
                <Minus className="h-3.5 w-3.5" />
              </button>
              <span className="font-mono-num min-w-[38px] text-center text-xs font-black text-amber-400">
                {safeTeamCount}팀
              </span>
              <button
                type="button"
                disabled={disabled || safeTeamCount >= MAX_TEAMS}
                onClick={() => handleTeamCountChange(1)}
                aria-label="팀 추가"
                className="flex h-7 items-center gap-0.5 rounded-md bg-amber-500/20 px-2 text-[11px] font-extrabold text-amber-300 transition-colors hover:bg-amber-500/30 disabled:opacity-35"
              >
                <Plus className="h-3.5 w-3.5" />
                추가
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {TEAMS.slice(0, safeTeamCount).map((t) => (
              <span
                key={t.id}
                className="flex items-center gap-1 text-[10px] font-bold text-slate-300"
              >
                <span className="h-2 w-2 rounded-full" style={{ backgroundColor: t.hex }} />
                {t.name.replace(' 팀', '')}
              </span>
            ))}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-1.5 pt-1">
            {config.roundCount > 1 && safeTeamCount >= 3 && (
              <button
                type="button"
                disabled={disabled}
                onClick={handleTeamEliminationToggle}
                className={`rounded-lg border px-2.5 py-1 text-[11px] font-bold transition-colors whitespace-nowrap ${
                  config.teamElimination
                    ? 'border-rose-400/60 bg-rose-500/20 text-rose-200'
                    : 'border-white/15 bg-slate-900 text-slate-400 hover:text-white'
                }`}
              >
                하위 팀 탈락 {config.teamElimination ? 'ON' : 'OFF'}
              </button>
            )}
            {onShuffleTeams && !disabled && (
              <button
                type="button"
                onClick={() => {
                  soundEngine.playClick();
                  onShuffleTeams();
                }}
                className="flex items-center gap-1 rounded-lg border border-sky-400/50 bg-sky-500/20 px-2.5 py-1 text-[11px] font-extrabold text-sky-200 transition-colors hover:bg-sky-500/30 hover:text-white whitespace-nowrap"
              >
                <Shuffle className="h-3 w-3" />
                팀 배치 섞기
              </button>
            )}
          </div>
        </div>
      )}

      {/* 4. Manual Stage Picker */}
      {!isQuizRelay && config.stagePickMode === 'manual' && (
        <div className="rounded-xl border border-white/10 bg-slate-950/90 p-2.5">
          <div className="mb-2 flex items-center justify-between gap-2 text-[11px]">
            <span className="font-bold text-slate-300">R{activeSlotIdx + 1} 스테이지 선택</span>
            {!disabled && (
              <button
                type="button"
                onClick={shuffleManualStages}
                className="flex items-center gap-1 font-bold text-slate-400 hover:text-amber-400"
              >
                <Shuffle className="h-3 w-3" />
                랜덤 배치
              </button>
            )}
          </div>

          <div className="mb-2 flex flex-wrap gap-1">
            {Array.from({ length: config.roundCount }).map((_, idx) => {
              const rawStageId = config.selectedStages[idx];
              const stageId =
                rawStageId && rawStageId !== 'quiz_relay'
                  ? rawStageId
                  : REGULAR_STAGES[idx % REGULAR_STAGES.length].id;
              const meta = STAGE_MAP[stageId];
              const isActive = idx === activeSlotIdx;
              return (
                <button
                  key={`slot_${idx}`}
                  type="button"
                  disabled={disabled}
                  onClick={() => {
                    soundEngine.playClick();
                    setActiveSlotIdx(idx);
                  }}
                  className={`flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] transition-colors ${
                    isActive
                      ? 'border-amber-400 bg-amber-500/15 text-white'
                      : 'border-white/10 bg-slate-900 text-slate-300 hover:border-white/30'
                  }`}
                >
                  <span className="font-mono-num font-black text-amber-400">R{idx + 1}</span>
                  <span className="max-w-[72px] truncate font-semibold">{meta.name}</span>
                </button>
              );
            })}
          </div>

          <div className="custom-scroll grid max-h-56 grid-cols-1 gap-1.5 overflow-y-auto pr-1">
            {REGULAR_STAGES.map((stage) => {
              const isPicked = selectedStageInActiveSlot === stage.id;
              return (
                <button
                  key={stage.id}
                  type="button"
                  disabled={disabled}
                  onClick={() => assignStageToActiveSlot(stage.id)}
                  className={`flex items-center justify-between gap-2 rounded-lg border px-2.5 py-2 text-left transition-colors ${
                    isPicked
                      ? 'border-emerald-400 bg-emerald-500/15 text-white'
                      : 'border-white/8 bg-slate-900/90 text-slate-200 hover:border-amber-400/50'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span
                        className="h-2 w-2 shrink-0 rounded-full"
                        style={{ backgroundColor: stage.accentHex }}
                      />
                      <span className="truncate text-xs font-extrabold text-white">
                        {stage.name}
                      </span>
                    </div>
                    <div className="truncate pl-3.5 text-[10px] text-slate-400">
                      {stage.subtitle}
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5 text-[10px] font-bold text-slate-400">
                    <span>{stage.categoryLabel}</span>
                    {isPicked && <Check className="h-3.5 w-3.5 text-emerald-400" />}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      <QuizEditorModal
        open={quizEditorOpen}
        questions={quizList}
        onSave={(nextQuestions) =>
          onChangeConfig({
            ...config,
            quizQuestions: nextQuestions,
          })
        }
        onClose={() => setQuizEditorOpen(false)}
      />
    </div>
  );
};
