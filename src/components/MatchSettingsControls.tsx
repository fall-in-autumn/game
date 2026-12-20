import React, { useEffect, useState } from 'react';
import { BookOpenCheck, Check, ChevronDown, Minus, Plus, Shuffle } from 'lucide-react';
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
  compact?: boolean;
}

export const MatchSettingsControls: React.FC<MatchSettingsControlsProps> = ({
  config,
  onChangeConfig,
  onShuffleTeams,
  disabled = false,
  compact = false,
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
  const quizList = sanitizeQuizQuestions(config.quizQuestions);
  const mcCount = quizList.filter((q) => q.type === 'multiple_choice').length;
  const saCount = quizList.length - mcCount;

  const handleModeChange = (mode: GameMode) => {
    soundEngine.playClick();
    if (mode === 'team_cumulative') {
      const nextRoundCount = config.mode === 'quiz_relay' ? 3 : config.roundCount;
      const nextStages = Array.from({ length: nextRoundCount }, (_, i) => {
        const cur = config.selectedStages[i];
        return cur && cur !== 'quiz_relay' ? cur : REGULAR_STAGES[i % REGULAR_STAGES.length].id;
      });
      onChangeConfig({
        ...config,
        mode: 'team_cumulative',
        roundCount: nextRoundCount,
        selectedStages: nextStages,
        teamCount: safeTeamCount,
        teamElimination:
          nextRoundCount > 1 && safeTeamCount >= 3 ? config.teamElimination : false,
      });
    } else if (mode === 'quiz_relay') {
      onChangeConfig({
        ...config,
        mode: 'quiz_relay',
        roundCount: 1,
        stagePickMode: 'random',
        selectedStages: ['quiz_relay'],
        teamElimination: false,
        quizQuestions: quizList,
      });
    } else {
      const nextRoundCount = config.mode === 'quiz_relay' ? 3 : config.roundCount;
      const nextStages = Array.from({ length: nextRoundCount }, (_, i) => {
        const cur = config.selectedStages[i];
        return cur && cur !== 'quiz_relay' ? cur : REGULAR_STAGES[i % REGULAR_STAGES.length].id;
      });
      onChangeConfig({
        ...config,
        mode,
        roundCount: nextRoundCount,
        selectedStages: nextStages,
        teamElimination: false,
      });
    }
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
    soundEngine.playClick();
    const nextStages: StageId[] = [];
    for (let i = 0; i < roundCount; i++) {
      const candidate = config.selectedStages[i];
      nextStages.push(
        candidate && candidate !== 'quiz_relay'
          ? candidate
          : REGULAR_STAGES[i % REGULAR_STAGES.length].id
      );
    }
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
    soundEngine.playClick();
    const nextStages: StageId[] = [];
    for (let i = 0; i < config.roundCount; i++) {
      const candidate = config.selectedStages[i];
      nextStages.push(
        candidate && candidate !== 'quiz_relay'
          ? candidate
          : REGULAR_STAGES[i % REGULAR_STAGES.length].id
      );
    }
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
      {/* Row 1: Dropdown Selectors */}
      <div className={`grid grid-cols-1 gap-2.5 ${isQuizRelay ? 'sm:grid-cols-1' : 'sm:grid-cols-3'}`}>
        {/* Dropdown 1: Game Mode */}
        <label className="flex flex-col gap-1">
          <span className="text-[11px] font-bold text-slate-400">게임모드</span>
          <div className="relative">
            <select
              disabled={disabled}
              value={config.mode}
              onChange={(e) => handleModeChange(e.target.value as GameMode)}
              className="w-full appearance-none rounded-xl border border-white/15 bg-slate-950 py-2.5 pl-3 pr-9 text-xs font-bold text-white outline-none transition-colors hover:border-amber-400/60 focus:border-amber-400 disabled:opacity-60"
            >
              <option value="solo_knockout">개인 탈락전</option>
              <option value="solo_cumulative">개인 누적 점수전</option>
              <option value="team_cumulative">팀 누적 점수전</option>
              <option value="quiz_relay">퀴즈 릴레이 (10문제)</option>
            </select>
            <ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          </div>
        </label>

        {!isQuizRelay && (
          <>
            {/* Dropdown 2: Round Count */}
            <label className="flex flex-col gap-1">
              <span className="text-[11px] font-bold text-slate-400">라운드 수</span>
              <div className="relative">
                <select
                  disabled={disabled}
                  value={config.roundCount}
                  onChange={(e) => handleRoundCountChange(Number(e.target.value) as RoundCount)}
                  className="w-full appearance-none rounded-xl border border-white/15 bg-slate-950 py-2.5 pl-3 pr-9 text-xs font-bold text-white outline-none transition-colors hover:border-amber-400/60 focus:border-amber-400 disabled:opacity-60"
                >
                  <option value={1}>단판 (1라운드)</option>
                  <option value={3}>3라운드</option>
                  <option value={5}>5라운드</option>
                  <option value={7}>7라운드</option>
                </select>
                <ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              </div>
            </label>

            {/* Dropdown 3: Stage Selection Mode */}
            <label className="flex flex-col gap-1">
              <span className="text-[11px] font-bold text-slate-400">스테이지 선택</span>
              <div className="relative">
                <select
                  disabled={disabled}
                  value={config.stagePickMode}
                  onChange={(e) =>
                    handleStagePickModeChange(e.target.value as 'random' | 'manual')
                  }
                  className="w-full appearance-none rounded-xl border border-white/15 bg-slate-950 py-2.5 pl-3 pr-9 text-xs font-bold text-white outline-none transition-colors hover:border-emerald-400/60 focus:border-emerald-400 disabled:opacity-60"
                >
                  <option value="random">랜덤 스테이지</option>
                  <option value="manual">스테이지 직접 선택</option>
                </select>
                <ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              </div>
            </label>
          </>
        )}
      </div>

      {/* Quiz Relay Info & 10-Question Editor Bar */}
      {isQuizRelay && (
        <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-amber-400/30 bg-amber-500/10 px-3.5 py-2.5">
          <div className="flex flex-col gap-0.5">
            <span className="text-xs font-extrabold text-amber-200">
              10구간 단체 퀴즈 달리기 · 객관식 {mcCount} / 단답형 {saCount}
            </span>
            <span className="text-[11px] font-medium text-slate-300">
              정답을 맞혀야 관문을 통과하며, 구간마다 대기 공간에 모인 뒤 같은 출발선에서 동시 출발합니다.
            </span>
          </div>
          {!disabled && (
            <button
              type="button"
              onClick={() => {
                soundEngine.playClick();
                setQuizEditorOpen(true);
              }}
              className="flex shrink-0 items-center gap-1.5 rounded-lg border border-amber-400/60 bg-amber-400 px-3.5 py-2 text-xs font-black text-slate-950 shadow-sm transition-colors hover:bg-amber-300 whitespace-nowrap"
            >
              <BookOpenCheck className="h-3.5 w-3.5" />
              퀴즈 10문제 편집
            </button>
          )}
        </div>
      )}

      {/* Team Count + Random Shuffle Bar when Team Mode is active */}
      {config.mode === 'team_cumulative' && (
        <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-white/10 bg-slate-950/85 px-3.5 py-2.5">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="text-[11px] font-bold text-slate-300">팀 개수 ({MIN_TEAMS}~{MAX_TEAMS}팀)</span>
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
              <span className="font-mono-num min-w-[42px] text-center text-xs font-black text-amber-400">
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
                팀 추가
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {TEAMS.slice(0, safeTeamCount).map((t) => (
                <span
                  key={t.id}
                  className="flex items-center gap-1 rounded-md border border-white/10 bg-slate-900 px-1.5 py-0.5 text-[10px] font-bold text-slate-200"
                >
                  <span
                    className="h-2 w-2 rounded-full"
                    style={{ backgroundColor: t.hex }}
                  />
                  {t.name.replace(' 팀', '')}
                </span>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {config.roundCount > 1 && safeTeamCount >= 3 && (
              <button
                type="button"
                disabled={disabled}
                onClick={handleTeamEliminationToggle}
                className={`rounded-lg border px-2.5 py-1.5 text-[11px] font-bold transition-colors whitespace-nowrap ${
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
                className="flex items-center gap-1.5 rounded-lg border border-sky-400/50 bg-sky-500/20 px-3 py-1.5 text-[11px] font-extrabold text-sky-200 transition-colors hover:bg-sky-500/30 hover:text-white whitespace-nowrap"
              >
                <Shuffle className="h-3.5 w-3.5" />
                팀 배치 섞기
              </button>
            )}
          </div>
        </div>
      )}

      {/* Row 2: Visible Stage List Picker when Manual Mode is active */}
      {!isQuizRelay && config.stagePickMode === 'manual' && (
        <div className="rounded-xl border border-white/10 bg-slate-950/80 p-3">
          {/* Round Slots Header */}
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-semibold text-slate-300">
              라운드 선택 ({activeSlotIdx + 1}/{config.roundCount}라운드 편집 중)
            </span>
            {!disabled && (
              <button
                type="button"
                onClick={shuffleManualStages}
                className="flex items-center gap-1 font-semibold text-slate-300 transition-colors hover:text-amber-400"
              >
                <Shuffle className="h-3.5 w-3.5" />
                무작위 배치
              </button>
            )}
          </div>

          {/* Round Slots Selector */}
          <div className="mb-3 flex flex-wrap gap-1.5">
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
                  className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-left text-xs transition-colors ${
                    isActive
                      ? 'border-amber-400 bg-amber-500/15 text-white'
                      : 'border-white/10 bg-slate-900/90 text-slate-300 hover:border-white/30'
                  }`}
                >
                  <span className="font-mono-num font-extrabold text-amber-400">
                    R{idx + 1}
                  </span>
                  <span className="max-w-[100px] truncate font-semibold">{meta.name}</span>
                </button>
              );
            })}
          </div>

          {/* Visible Full Stage List to Choose From */}
          <div className="mb-1.5 text-[11px] font-bold text-slate-400">
            스테이지 목록 — 클릭하여 R{activeSlotIdx + 1}에 배치
          </div>
          <div
            className={`grid gap-2 ${
              compact ? 'grid-cols-1 sm:grid-cols-2' : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-5'
            }`}
          >
            {REGULAR_STAGES.map((stage) => {
              const isPicked = selectedStageInActiveSlot === stage.id;
              return (
                <button
                  key={stage.id}
                  type="button"
                  disabled={disabled}
                  onClick={() => assignStageToActiveSlot(stage.id)}
                  className={`flex flex-col items-start rounded-xl border p-2.5 text-left transition-colors ${
                    isPicked
                      ? 'border-emerald-400 bg-emerald-500/15 text-white'
                      : 'border-white/10 bg-slate-900/80 text-slate-200 hover:border-amber-400/60 hover:bg-slate-900'
                  }`}
                >
                  <div className="flex w-full items-center justify-between gap-1">
                    <span className="text-[10px] font-bold text-slate-400">
                      {stage.categoryLabel} · {stage.durationSec}초
                    </span>
                    {isPicked && <Check className="h-3.5 w-3.5 text-emerald-400 shrink-0" />}
                  </div>
                  <span className="mt-0.5 text-xs font-extrabold text-white">
                    {stage.name}
                  </span>
                  <span className="mt-1 line-clamp-2 text-[11px] leading-snug text-slate-400">
                    {stage.description}
                  </span>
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
