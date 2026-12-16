import React from 'react';
import { ArrowRight, Crown, Home, RotateCcw } from 'lucide-react';
import { GamePhase, RoundSummary, STAGE_MAP } from '../game/types';

interface RoundResultOverlayProps {
  phase: GamePhase;
  summary: RoundSummary;
  syncingResult: boolean;
  isRoomMode?: boolean;
  isRoomHost?: boolean;
  isSpectator?: boolean;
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
  onNextRound,
  onShowPodium,
  onRematch,
  onBackToLobby,
}) => {
  const stageMeta = STAGE_MAP[summary.stageId];
  const isPodium = phase === 'podium';

  const topRunners = [...summary.participants]
    .sort((a, b) => {
      if (isPodium) {
        if (a.eliminated !== b.eliminated) return a.eliminated ? 1 : -1;
        return b.cumulativeScore - a.cumulativeScore;
      }
      return a.roundRank - b.roundRank;
    })
    .slice(0, 10);

  const headline = isSpectator
    ? isPodium
      ? `최종 우승: ${summary.winnerName}`
      : `라운드 종료 · 1위 ${summary.winnerName}`
    : isPodium
    ? summary.playerWonCrown
      ? '최종 우승! 크라운 획득'
      : `매치 종료 · 우승: ${summary.winnerName}`
    : summary.playerWonCrown
    ? '최종 라운드 우승!'
    : summary.playerEliminated
    ? '탈락했습니다'
    : '라운드 통과!';

  const subline = isPodium
    ? summary.mode === 'team_cumulative'
      ? `총 ${summary.totalRounds}라운드 팀 누적 점수전 결과`
      : `총 ${summary.totalRounds}라운드 개인 토너먼트 결과`
    : isSpectator
    ? `라운드 ${summary.roundIndex + 1} / ${summary.totalRounds} · ${stageMeta.name} · 교사 관전 중계`
    : `라운드 ${summary.roundIndex + 1} / ${summary.totalRounds} · ${stageMeta.name} · 내 순위 ${summary.playerRank}위`;

  const canControlProgression = !isRoomMode || isRoomHost;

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

        <div className="custom-scroll max-h-[40vh] overflow-y-auto px-6 py-4">
          {summary.mode === 'team_cumulative' && summary.teamStandings.length > 0 ? (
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
                        ? 'border-white/5 bg-slate-900/40 opacity-55'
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
                        {team.eliminated && (
                          <span className="text-xs font-semibold text-rose-400">· 탈락</span>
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
          ) : (
            <div className="divide-y divide-white/5 text-sm">
              {topRunners.map((p, idx) => (
                <div
                  key={p.id}
                  className={`flex items-center justify-between py-2 ${
                    p.isPlayer ? 'font-bold text-amber-300' : 'text-slate-200'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <span className="w-6 font-mono-num text-xs text-slate-400">{idx + 1}</span>
                    <span
                      className="h-3 w-3 rounded-sm border border-white/25"
                      style={{ backgroundColor: p.appearance.bodyColor }}
                    />
                    <span>
                      {p.name}
                      {p.isPlayer ? ' (나)' : ''}
                    </span>
                  </div>
                  <div className="flex items-center gap-4 font-mono-num text-xs">
                    {p.finishTimeMs && (
                      <span className="text-slate-400">{(p.finishTimeMs / 1000).toFixed(2)}초</span>
                    )}
                    <span className={p.eliminated ? 'text-rose-400' : 'text-emerald-400'}>
                      {p.eliminated ? '탈락' : '통과'}
                    </span>
                    <span className="w-16 text-right font-bold text-white">
                      {p.cumulativeScore}점
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/10 px-6 py-4">
          <div className="text-xs text-slate-400">
            {isRoomMode && !isRoomHost
              ? '교사가 다음 라운드 또는 대기실 이동을 누를 때까지 기다려 주세요.'
              : syncingResult
              ? '온라인 리더보드에 기록을 저장하는 중...'
              : summary.isFinalRound || summary.matchEndedEarly
              ? '매치가 완료되었습니다'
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
