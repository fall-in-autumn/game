import React, { useEffect, useState } from 'react';
import { Check, ChevronDown, Shuffle } from 'lucide-react';
import { soundEngine } from '../game/audio';
import {
  MatchConfig,
  RoundCount,
  STAGE_MAP,
  StageId,
  STAGES,
} from '../game/types';

interface MatchSettingsControlsProps {
  config: MatchConfig;
  onChangeConfig: (next: MatchConfig) => void;
  disabled?: boolean;
  compact?: boolean;
}

type ModeDropdownValue =
  | 'solo_knockout'
  | 'team_2'
  | 'team_4'
  | 'team_4_elim';

function getModeDropdownValue(config: MatchConfig): ModeDropdownValue {
  if (config.mode === 'solo_knockout') return 'solo_knockout';
  if (config.teamCount === 2) return 'team_2';
  return config.teamElimination ? 'team_4_elim' : 'team_4';
}

export const MatchSettingsControls: React.FC<MatchSettingsControlsProps> = ({
  config,
  onChangeConfig,
  disabled = false,
  compact = false,
}) => {
  const [activeSlotIdx, setActiveSlotIdx] = useState(0);

  useEffect(() => {
    if (activeSlotIdx >= config.roundCount) {
      setActiveSlotIdx(Math.max(0, config.roundCount - 1));
    }
  }, [config.roundCount, activeSlotIdx]);

  const handleModeChange = (value: ModeDropdownValue) => {
    soundEngine.playClick();
    if (value === 'solo_knockout') {
      onChangeConfig({ ...config, mode: 'solo_knockout', teamElimination: false });
    } else if (value === 'team_2') {
      onChangeConfig({
        ...config,
        mode: 'team_cumulative',
        teamCount: 2,
        teamElimination: false,
      });
    } else if (value === 'team_4') {
      onChangeConfig({
        ...config,
        mode: 'team_cumulative',
        teamCount: 4,
        teamElimination: false,
      });
    } else {
      onChangeConfig({
        ...config,
        mode: 'team_cumulative',
        teamCount: 4,
        teamElimination: true,
      });
    }
  };

  const handleRoundCountChange = (roundCount: RoundCount) => {
    soundEngine.playClick();
    const nextStages: StageId[] = [];
    for (let i = 0; i < roundCount; i++) {
      nextStages.push(config.selectedStages[i] || STAGES[i % STAGES.length].id);
    }
    onChangeConfig({
      ...config,
      roundCount,
      selectedStages: nextStages,
      teamElimination: roundCount > 1 ? config.teamElimination : false,
    });
  };

  const handleStagePickModeChange = (stagePickMode: 'random' | 'manual') => {
    soundEngine.playClick();
    const nextStages: StageId[] = [];
    for (let i = 0; i < config.roundCount; i++) {
      nextStages.push(config.selectedStages[i] || STAGES[i % STAGES.length].id);
    }
    onChangeConfig({ ...config, stagePickMode, selectedStages: nextStages });
  };

  const assignStageToActiveSlot = (stageId: StageId) => {
    if (disabled) return;
    soundEngine.playClick();
    const updated = [...config.selectedStages];
    while (updated.length < config.roundCount) {
      updated.push(STAGES[updated.length % STAGES.length].id);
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
      nextStages.push(STAGES[Math.floor(Math.random() * STAGES.length)].id);
    }
    onChangeConfig({ ...config, selectedStages: nextStages });
  };

  const selectedStageInActiveSlot =
    config.selectedStages[activeSlotIdx] || STAGES[activeSlotIdx % STAGES.length].id;

  return (
    <div className="flex flex-col gap-3">
      {/* Row 1: 3 Dropdown Selectors */}
      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
        {/* Dropdown 1: Game Mode */}
        <label className="flex flex-col gap-1">
          <span className="text-[11px] font-bold text-slate-400">게임모드</span>
          <div className="relative">
            <select
              disabled={disabled}
              value={getModeDropdownValue(config)}
              onChange={(e) => handleModeChange(e.target.value as ModeDropdownValue)}
              className="w-full appearance-none rounded-xl border border-white/15 bg-slate-950 py-2.5 pl-3 pr-9 text-xs font-bold text-white outline-none transition-colors hover:border-amber-400/60 focus:border-amber-400 disabled:opacity-60"
            >
              <option value="solo_knockout">개인 탈락전</option>
              <option value="team_2">팀 누적 점수전 (2팀)</option>
              <option value="team_4">팀 누적 점수전 (4팀)</option>
              {config.roundCount > 1 && (
                <option value="team_4_elim">팀 누적 점수전 (4팀 · 팀 탈락전)</option>
              )}
            </select>
            <ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          </div>
        </label>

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
      </div>

      {/* Row 2: Visible Stage List Picker when Manual Mode is active */}
      {config.stagePickMode === 'manual' && (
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
              const stageId = config.selectedStages[idx] || STAGES[idx % STAGES.length].id;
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
            {STAGES.map((stage) => {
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
    </div>
  );
};
