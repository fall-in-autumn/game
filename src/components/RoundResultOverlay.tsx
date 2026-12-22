import React from 'react';
import { ArrowRight, Coins, Crown, Home, RotateCcw } from 'lucide-react';
import { GamePhase, getGameModeLabel, isKnockoutMode, RoundSummary, STAGE_MAP, TEAMS } from '../game/types';

interface RoundResultOverlayProps {
  phase: GamePhase;
  summary: RoundSummary;
  syncingResult: boolean;
  isRoomMode?: boolean;
  isRoomHost?: boolean;
  isSpectator?: boolean;
  earnedCoins?: number;
  totalCoins?: number;
  onNextRound: () => void;
  onShowPodium: () => void;
  onRematch: () => void;
  onBackToLobby: () => void;
}

export const RoundResultOverlay: React.FC<RoundResultOverlayProps> = ({
  phase,
  summary,
  syncingResult,
  isRoomMode = false,
  isRoomHost = false,
  isSpectator = false,
  earnedCoins = 0,
  totalCoins = 0,
  onNextRound,
  onShowPodium,
  onRematch,
  onBackToLobby,
}) => {
  const stageMeta = STAGE_MAP[summary.stageId];
  const isPodium = phase === 'podium';

  const isQuizRelay = summary.mode === 'quiz_relay';
  const isKnockout = isKnockoutMode(summary.mode);
  const isSurvivalStage = stageMeta.category === 'survival' || summary.mode === 'survival';

  const topRunners = [...summary.participants]
    .sort((a, b) => {
      if (isKnockout) {
        if (a.roundRank !== b.roundRank) return a.roundRank - b.roundRank;
        if (a.eliminated !== b.eliminated) return a.eliminated ? 1 : -1;
        return b.cumulativeScore - a.cumulativeScore;
      }
      if (summary.mode === 'solo_cumulative' || isQuizRelay || isPodium) {
        if (b.cumulativeScore !== a.cumulativeScore) return b.cumulativeScore - a.cumulativeScore;
        return a.roundRank - b.roundRank;
      }
      return a.roundRank - b.roundRank;
    })
    .slice(0, 20);

  const passedCount = summary.participants.filter((p) => !p.eliminated).length;
  const eliminatedCount = summary.participants.filter((p) => p.eliminated).length;

  const isSoloCumulative = summary.mode === 'solo_cumulative';

  const headline = isSpectator
    ? isPodium
      ? `최종 우승: ${summary.winnerName}`
      : isQuizRelay
      ? `10문제 퀴즈 릴레이 종료 · 1위 ${summary.winnerName}`
      : `라운드 종료 · 1위 ${summary.winnerName}`
    : isPodium
    ? summary.playerWonCrown
      ? '최종 우승! 크라운 획득'
      : `매치 종료 · 우승: ${summary.winnerName}`
    : summary.playerWonCrown
    ? isQuizRelay
      ? '10문제 퀴즈 릴레이 1위 우승!'
      : '최종 라운드 우승!'
    : isQuizRelay
    ? `퀴즈 릴레이 완료! 최종 ${summary.playerRank}위`
    : isSoloCumulative
    ? `라운드 완료! 현재 누적 ${summary.playerRank}위`
    : summary.playerEliminated
    ? '탈락했습니다'
    : '라운드 통과!';

  const subline = isPodium
    ? isQuizRelay
      ? '총 10문제 퀴즈 릴레이 최종 결과'
      : `총 ${summary.totalRounds}라운드 ${getGameModeLabel(summary.mode)} 결과`
    : isQuizRelay
    ? isSpectator
      ? `10문제 퀴즈 릴레이 · ${stageMeta.name} · 교사 관전 중계`
      : `10문제 퀴즈 릴레이 · ${stageMeta.name} · 내 순위 ${summary.playerRank}위`
    : isSpectator
    ? `라운드 ${summary.roundIndex + 1} / ${summary.totalRounds} · ${stageMeta.name} · 교사 관전 중계`
    : `라운드 ${summary.roundIndex + 1} / ${summary.totalRounds} · ${stageMeta.name} · 내 순위 ${summary.playerRank}위`;

  const canControlProgression = !isRoomMode || isRoomHost;

  const renderStatusTag = (p: (typeof topRunners)[number], idx: number) => {
    const isChampionRow = (isPodium || summary.isFinalRound) && idx === 0 && !p.eliminated;
    if (isChampionRow) {
      return (
        <span className="inline-flex min-w-[54px] items-center justify-center rounded-md border border-amber-400/60 bg-amber-500/20 px-2 py-0.5 text-[11px] font-black text-amber-300">
          우승
        </span>
      );
    }
    if (isQuizRelay) {
      return (
        <span
          className={`inline-flex min-w-[54px] items-center justify-center rounded-md border px-2 py-0.5 text-[11px] font-black ${
            p.finished
              ? 'border-emerald-400/50 bg-emerald-500/20 text-emerald-300'
              : 'border-sky-400/40 bg-sky-500/15 text-sky-300'
          }`}
        >
          {p.finished ? '완주' : '완료'}
        </span>
      );
    }
    if (isSoloCumulative) {
      return (
        <span
          className={`inline-flex min-w-[54px] items-center justify-center rounded-md border px-2 py-0.5 text-[11px] font-black ${
            idx === 0
              ? 'border-amber-400/50 bg-amber-500/20 text-amber-300'
              : 'border-emerald-400/40 bg-emerald-500/15 text-emerald-300'
          }`}
        >
          {idx === 0 ? '선두' : '통과'}
        </span>
      );
    }
    if (p.eliminated) {
      const elimRound = p.eliminatedRound;
      const earlierElim =
        typeof elimRound === 'number' && elimRound > 0 && elimRound < summary.roundIndex + 1;
      return (
        <span
          className={`inline-flex min-w-[54px] items-center justify-center rounded-md border px-2 py-0.5 text-[11px] font-black ${
            earlierElim
              ? 'border-rose-400/30 bg-rose-950/50 text-rose-300/80'
              : 'border-rose-400/70 bg-rose-500/25 text-rose-200'
          }`}
        >
          {earlierElim ? `R${elimRound} 탈락` : '탈락'}
        </span>
      );
    }
    return (
      <span className="inline-flex min-w-[54px] items-center justify-center rounded-md border border-emerald-400/60 bg-emerald-500/20 px-2 py-0.5 text-[11px] font-black text-emerald-300">
        {isSurvivalStage ? '생존 · 통과' : '통과'}
      </span>
    );
  };

  return (
    <div
      className={`fixed inset-0 z-30 flex justify-center p-4 ${
        isPodium
          ? 'pointer-events-none items-end pb-7 bg-transparent'
          : 'pointer-events-auto items-center bg-slate-950/65'
      }`}
    >
      <div
        className={`hud-panel-strong pointer-events-auto w-full rounded-2xl shadow-2xl ${
          isPodium ? 'max-w-3xl' : 'max-w-2xl'
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 px-6 py-4">
          <div>
            <div className="flex items-center gap-2">
              {(summary.playerWonCrown || (isSpectator && isPodium)) && (
                <Crown className="h-5 w-5 text-amber-400" />
              )}
              <h2
                className={`font-display text-2xl font-black text-balance ${
                  isSpectator
                    ? 'text-sky-300'
                    : summary.playerWonCrown
                    ? 'text-amber-400'
                    : summary.playerEliminated
                    ? 'text-rose-400'
                    : 'text-emerald-400'
                }`}
              >
                {headline}
              </h2>
            </div>
            <p className="mt-1 text-xs text-slate-300">{subline}</p>
          </div>

          {!isSpectator && (
            <div className="flex items-center gap-5 text-right">
              {earnedCoins > 0 && (
                <div className="rounded-xl border border-amber-400/40 bg-amber-500/15 px-3 py-1.5">
                  <span className="flex items-center justify-end gap-1 text-[11px] font-bold text-amber-200">
                    <Coins className="h-3.5 w-3.5 text-amber-400" />
                    획득 젤리 코인
                  </span>
                  <span className="font-mono-num text-lg font-black text-amber-300">
                    +{earnedCoins.toLocaleString()} C
                  </span>
                  <span className="block font-mono-num text-[10px] font-semibold text-amber-200/80">
                    보유 {totalCoins.toLocaleString()} C
                  </span>
                </div>
              )}
              <div>
                <span className="block text-xs text-slate-400">라운드 점수</span>
                <span className="font-mono-num text-lg font-bold text-white">
                  +{summary.playerRoundScore}
                </span>
              </div>
              <div>
                <span className="block text-xs text-slate-400">내 누적 점수</span>
                <span className="font-mono-num text-lg font-bold text-amber-400">
                  {summary.playerCumulativeScore}
                </span>
              </div>
            </div>
          )}
        </div>

        <div className="custom-scroll max-h-[42vh] overflow-y-auto px-6 py-4">
          {summary.mode === 'team_cumulative' && summary.teamStandings.length > 0 ? (
            <div className="space-y-4">
              <div className="space-y-2.5">
                <div className="flex items-center justify-between text-xs text-slate-400">
                  <span>팀 누적 점수 순위</span>
                  <span>이번 라운드 / 총 누적 점수</span>
                </div>
                {summary.teamStandings.map((team, idx) => {
                  const maxTotal = Math.max(1, summary.teamStandings[0].cumulativeScore);
                  const pct = Math.min(100, Math.round((team.cumulativeScore / maxTotal) * 100));
                  return (
                    <div
                      key={team.teamId}
                      className={`rounded-xl border p-3 ${
                        team.eliminated
                          ? 'border-rose-500/25 bg-slate-900/45 opacity-70'
                          : idx === 0
                          ? 'border-amber-400/40 bg-slate-900/90'
                          : 'border-white/10 bg-slate-900/75'
                      }`}
                    >
                      <div className="flex items-center justify-between text-sm">
                        <div className="flex items-center gap-2.5">
                          <span className="font-mono-num font-bold text-slate-400">{idx + 1}위</span>
                          <span
                            className="h-3.5 w-3.5 rounded-sm"
                            style={{ backgroundColor: team.hex }}
                          />
                          <span className="font-bold text-white">{team.name}</span>
                          {team.eliminated ? (
                            <span className="rounded-md border border-rose-400/60 bg-rose-500/20 px-1.5 py-0.5 text-[10px] font-black text-rose-200">
                              탈락
                            </span>
                          ) : (
                            <span className="rounded-md border border-emerald-400/50 bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-black text-emerald-300">
                              통과
                            </span>
                          )}
                        </div>
                        <div className="font-mono-num text-sm">
                          <span className="text-slate-400">+{team.roundScore}</span>
                          <span className="mx-2 text-slate-600">/</span>
                          <span className="font-bold text-amber-400">
                            {team.cumulativeScore.toLocaleString()}점
                          </span>
                        </div>
                      </div>
                      <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-800">
                        <div
                          className="h-full transition-all duration-300"
                          style={{ width: `${pct}%`, backgroundColor: team.hex }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Individual status breakdown in Team Mode */}
              <div className="border-t border-white/10 pt-3">
                <div className="mb-1.5 flex items-center justify-between text-[11px] font-semibold text-slate-400">
                  <span>개인별 기여 · 상태</span>
                  <div className="flex items-center gap-4">
                    <span className="w-16 text-center">상태</span>
                    <span className="w-12 text-right">라운드</span>
                  </div>
                </div>
                <div className="divide-y divide-white/5 text-xs">
                  {topRunners.map((p) => {
                    const team = p.teamId !== null ? TEAMS[p.teamId] : null;
                    return (
                      <div
                        key={p.id}
                        className={`flex items-center justify-between py-1.5 ${
                          p.isPlayer ? 'font-bold text-amber-300' : 'text-slate-200'
                        }`}
                      >
                        <div className="flex items-center gap-2">
                          {team && (
                            <span
                              className="h-2.5 w-2.5 rounded-sm"
                              style={{ backgroundColor: team.hex }}
                            />
                          )}
                          <span>
                            {p.name}
                            {p.isPlayer ? ' (나)' : ''}
                          </span>
                          {team && (
                            <span className="text-[10px] text-slate-400">{team.shortName}</span>
                          )}
                        </div>
                        <div className="flex items-center gap-4 font-mono-num">
                          <span
                            className={`inline-flex w-16 items-center justify-center rounded-md border px-2 py-0.5 text-[10px] font-black ${
                              p.eliminated
                                ? 'border-rose-400/60 bg-rose-500/20 text-rose-200'
                                : 'border-emerald-400/50 bg-emerald-500/15 text-emerald-300'
                            }`}
                          >
                            {p.eliminated ? '탈락' : '통과'}
                          </span>
                          <span className="w-12 text-right text-sky-300">+{p.roundScore}</span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          ) : (
            <div>
              {/* Pass / Elimination Summary Strip for Knockout & Survival */}
              {isKnockout && (
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/10 bg-slate-900/80 px-3.5 py-2 text-xs">
                  <span className="font-bold text-slate-300">
                    {isSurvivalStage ? '생존 현황' : '라운드 통과 현황'}
                  </span>
                  <div className="flex items-center gap-2 font-mono-num">
                    <span className="rounded-md border border-emerald-400/50 bg-emerald-500/15 px-2 py-0.5 font-black text-emerald-300">
                      통과 {passedCount}명
                    </span>
                    <span className="rounded-md border border-rose-400/50 bg-rose-500/20 px-2 py-0.5 font-black text-rose-200">
                      탈락 {eliminatedCount}명
                    </span>
                  </div>
                </div>
              )}

              <div className="mb-1.5 flex items-center justify-between text-[11px] font-semibold text-slate-400">
                <span>순위 · 참가자</span>
                <div className="flex items-center gap-3 sm:gap-4">
                  <span className="min-w-[54px] text-center">상태</span>
                  <span className="w-12 text-right">라운드</span>
                  <span className="w-16 text-right">누적 점수</span>
                </div>
              </div>
              <div className="divide-y divide-white/5 text-sm">
                {topRunners.map((p, idx) => {
                  const wasEliminatedEarlier =
                    p.eliminated &&
                    typeof p.eliminatedRound === 'number' &&
                    p.eliminatedRound < summary.roundIndex + 1 &&
                    !isPodium;
                  return (
                    <div
                      key={p.id}
                      className={`flex items-center justify-between py-2 ${
                        p.isPlayer
                          ? 'font-bold text-amber-300'
                          : wasEliminatedEarlier
                          ? 'text-slate-400 opacity-70'
                          : p.eliminated
                          ? 'text-slate-300'
                          : 'text-slate-100'
                      }`}
                    >
                      <div className="flex items-center gap-3">
                        <span className="w-6 font-mono-num text-xs font-bold text-slate-400">
                          {p.roundRank || idx + 1}위
                        </span>
                        <span
                          className="h-3 w-3 rounded-sm border border-white/25"
                          style={{ backgroundColor: p.appearance.bodyColor }}
                        />
                        <span>
                          {p.name}
                          {p.isPlayer ? ' (나)' : ''}
                        </span>
                      </div>
                      <div className="flex items-center gap-3 font-mono-num text-xs sm:gap-4">
                        {p.finishTimeMs && (
                          <span className="hidden text-slate-400 sm:inline">
                            {(p.finishTimeMs / 1000).toFixed(2)}초
                          </span>
                        )}
                        {renderStatusTag(p, idx)}
                        <span
                          className={`w-12 text-right ${
                            p.roundScore > 0 ? 'text-sky-300' : 'text-slate-500'
                          }`}
                        >
                          +{p.roundScore}
                        </span>
                        <span className="w-16 text-right font-bold text-white">
                          {p.cumulativeScore.toLocaleString()}점
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/10 px-6 py-4">
          <div className="text-xs text-slate-400">
            {isRoomMode && !isRoomHost
              ? earnedCoins > 0
                ? '로비 옷장 상점에서 획득한 코인으로 캐릭터를 꾸며보세요! (교사의 다음 진행 대기 중)'
                : '교사가 다음 라운드 또는 대기실 이동을 누를 때까지 기다려 주세요.'
              : syncingResult
              ? '온라인 리더보드에 기록을 저장하는 중...'
              : summary.isFinalRound || summary.matchEndedEarly
              ? earnedCoins > 0
                ? '매치 완료! 로비 옷장에서 획득한 젤리 코인으로 새 코스튬을 해금해 보세요.'
                : '매치가 완료되었습니다'
              : `다음 라운드(${summary.roundIndex + 2}/${summary.totalRounds})로 진출할 준비가 되었습니다`}
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onBackToLobby}
              className="flex items-center gap-1.5 rounded-xl border border-white/15 px-4 py-2.5 text-xs font-semibold text-slate-200 transition-colors hover:bg-white/10 whitespace-nowrap"
            >
              <Home className="h-4 w-4" />
              {isRoomMode ? (isRoomHost ? '대기실로' : '방 나가기') : '로비로'}
            </button>

            {canControlProgression && !isPodium && !summary.isFinalRound && !summary.matchEndedEarly && (
              <button
                type="button"
                onClick={onNextRound}
                className="flex items-center gap-1.5 rounded-xl bg-amber-500 px-5 py-2.5 text-xs font-extrabold text-slate-950 transition-colors hover:bg-amber-400 whitespace-nowrap"
              >
                다음 라운드
                <ArrowRight className="h-4 w-4" />
              </button>
            )}

            {canControlProgression && !isPodium && summary.isFinalRound && (
              <button
                type="button"
                onClick={onShowPodium}
                className="flex items-center gap-1.5 rounded-xl bg-amber-500 px-5 py-2.5 text-xs font-extrabold text-slate-950 transition-colors hover:bg-amber-400 whitespace-nowrap"
              >
                <Crown className="h-4 w-4" />
                우승 시상대 보기
              </button>
            )}

            {canControlProgression && (isPodium || summary.matchEndedEarly) && (
              <button
                type="button"
                onClick={onRematch}
                className="flex items-center gap-1.5 rounded-xl bg-amber-500 px-5 py-2.5 text-xs font-extrabold text-slate-950 transition-colors hover:bg-amber-400 whitespace-nowrap"
              >
                <RotateCcw className="h-4 w-4" />
                {isRoomMode ? '바로 다시 시작' : '같은 설정으로 재도전'}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
