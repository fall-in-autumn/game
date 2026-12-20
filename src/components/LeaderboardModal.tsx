import React, { useEffect, useMemo, useState } from 'react';
import { RefreshCw, Trophy, X } from 'lucide-react';
import { fetchLeaderboard, fetchUserMatchHistory } from '../firebase';
import { LeaderboardEntryDoc, MatchRecordDoc, UserProfileDoc } from '../game/types';

type LeaderboardSort = 'crowns' | 'totalScore' | 'teamWins' | 'bestRaceMs';

interface LeaderboardModalProps {
  initialTab: 'leaderboard' | 'history';
  currentUserId: string | null;
  profile: UserProfileDoc | null;
  localStats: {
    crowns: number;
    totalScore: number;
    soloWins: number;
    teamWins: number;
    matchesPlayed: number;
    bestRaceMs: number;
  };
  onSignIn: () => void;
  onClose: () => void;
}

function formatMs(ms: number): string {
  if (!ms || ms <= 0) return '-';
  return `${(ms / 1000).toFixed(2)}초`;
}

export const LeaderboardModal: React.FC<LeaderboardModalProps> = ({
  initialTab,
  currentUserId,
  profile,
  localStats,
  onSignIn,
  onClose,
}) => {
  const [view, setView] = useState<'leaderboard' | 'history'>(initialTab);
  const [sortBy, setSortBy] = useState<LeaderboardSort>('crowns');
  const [entries, setEntries] = useState<LeaderboardEntryDoc[]>([]);
  const [history, setHistory] = useState<MatchRecordDoc[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadData = async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const lb = await fetchLeaderboard();
      setEntries(lb);
      if (currentUserId) {
        const hist = await fetchUserMatchHistory(currentUserId);
        setHistory(hist);
      } else {
        setHistory([]);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : '데이터를 불러오지 못했습니다.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentUserId]);

  const sortedEntries = useMemo(() => {
    const list = [...entries];
    if (sortBy === 'bestRaceMs') {
      return list
        .filter((e) => e.bestRaceMs > 0)
        .sort((a, b) => a.bestRaceMs - b.bestRaceMs);
    }
    return list.sort((a, b) => {
      if (b[sortBy] !== a[sortBy]) return b[sortBy] - a[sortBy];
      return b.totalScore - a.totalScore;
    });
  }, [entries, sortBy]);

  const activeStats = profile || localStats;

  return (
    <div className="pointer-events-auto fixed inset-0 z-40 flex items-center justify-center bg-slate-950/75 p-4">
      <div className="hud-panel-strong flex max-h-[86vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl shadow-2xl">
        <div className="flex items-center justify-between border-b border-white/10 px-6 py-4">
          <div className="flex items-center gap-4">
            <h2 className="font-display text-xl font-extrabold text-white">
              {view === 'leaderboard' ? '온라인 글로벌 리더보드' : '내 전적 및 매치 기록'}
            </h2>
            <div className="flex items-center gap-1 rounded-lg bg-slate-950 p-1">
              <button
                type="button"
                onClick={() => setView('leaderboard')}
                className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                  view === 'leaderboard' ? 'bg-slate-800 text-amber-400' : 'text-slate-400 hover:text-white'
                }`}
              >
                글로벌 랭킹
              </button>
              <button
                type="button"
                onClick={() => setView('history')}
                className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                  view === 'history' ? 'bg-slate-800 text-amber-400' : 'text-slate-400 hover:text-white'
                }`}
              >
                내 전적
              </button>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={loadData}
              aria-label="새로고침"
              className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-white/10 hover:text-white"
            >
              <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="닫기"
              className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-white/10 hover:text-white"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {view === 'leaderboard' ? (
          <div className="flex flex-1 flex-col overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 px-6 py-3">
              <div className="flex items-center gap-1 rounded-lg bg-slate-950 p-1">
                {(
                  [
                    { id: 'crowns', label: '최다 크라운' },
                    { id: 'totalScore', label: '누적 점수' },
                    { id: 'teamWins', label: '팀전 승리' },
                    { id: 'bestRaceMs', label: '최단 완주' },
                  ] as { id: LeaderboardSort; label: string }[]
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setSortBy(tab.id)}
                    className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                      sortBy === tab.id ? 'bg-amber-500 text-slate-950' : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
              <span className="text-xs text-slate-400">상위 50명 실시간 집계</span>
            </div>

            <div className="custom-scroll flex-1 overflow-y-auto px-6 py-4">
              {loading ? (
                <div className="py-12 text-center text-sm text-slate-400">리더보드를 불러오는 중...</div>
              ) : errorMsg ? (
                <div className="rounded-xl border border-rose-500/30 bg-rose-950/30 p-4 text-center text-sm text-rose-200">
                  불러오기 오류: {errorMsg}
                </div>
              ) : sortedEntries.length === 0 ? (
                <div className="py-12 text-center">
                  <Trophy className="mx-auto h-9 w-9 text-amber-400/70" />
                  <p className="mt-3 text-sm font-semibold text-slate-200">아직 등록된 기록이 없습니다</p>
                  <p className="mt-1 text-xs text-slate-400">
                    Google 계정으로 로그인하고 첫 매치를 완료해 리더보드 1위에 올라보세요.
                  </p>
                </div>
              ) : (
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-white/10 text-xs text-slate-400">
                      <th className="py-2.5 pr-3 font-medium">순위</th>
                      <th className="py-2.5 pr-3 font-medium">플레이어</th>
                      <th className="py-2.5 px-3 text-right font-medium">크라운</th>
                      <th className="py-2.5 px-3 text-right font-medium">누적 점수</th>
                      <th className="py-2.5 px-3 text-right font-medium">팀전 승</th>
                      <th className="py-2.5 pl-3 text-right font-medium">최단 완주</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/5">
                    {sortedEntries.map((entry, idx) => {
                      const isMe = currentUserId === entry.uid;
                      return (
                        <tr
                          key={entry.uid}
                          className={isMe ? 'bg-amber-500/12 text-white' : 'text-slate-200 hover:bg-white/5'}
                        >
                          <td className="py-3 pr-3 font-mono-num font-bold text-slate-300">
                            {idx + 1}
                          </td>
                          <td className="py-3 pr-3">
                            <div className="flex items-center gap-2.5">
                              <span
                                className="h-3.5 w-3.5 shrink-0 rounded-sm border border-white/25"
                                style={{ backgroundColor: entry.bodyColor }}
                              />
                              <span className="font-semibold text-white">
                                {entry.displayName}
                                {isMe ? ' (나)' : ''}
                              </span>
                            </div>
                          </td>
                          <td className="py-3 px-3 text-right font-mono-num font-bold text-amber-400">
                            {entry.crowns}
                          </td>
                          <td className="py-3 px-3 text-right font-mono-num text-slate-100">
                            {entry.totalScore.toLocaleString()}
                          </td>
                          <td className="py-3 px-3 text-right font-mono-num text-sky-300">
                            {entry.teamWins}
                          </td>
                          <td className="py-3 pl-3 text-right font-mono-num text-slate-300">
                            {formatMs(entry.bestRaceMs)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        ) : (
          <div className="custom-scroll flex-1 space-y-6 overflow-y-auto px-6 py-5">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div className="rounded-xl border border-white/10 bg-slate-900/90 p-3.5">
                <span className="text-xs text-slate-400">총 우승 크라운</span>
                <p className="mt-1 font-mono-num text-2xl font-bold text-amber-400">{activeStats.crowns}</p>
              </div>
              <div className="rounded-xl border border-white/10 bg-slate-900/90 p-3.5">
                <span className="text-xs text-slate-400">누적 점수</span>
                <p className="mt-1 font-mono-num text-2xl font-bold text-white">
                  {activeStats.totalScore.toLocaleString()}
                </p>
              </div>
              <div className="rounded-xl border border-white/10 bg-slate-900/90 p-3.5">
                <span className="text-xs text-slate-400">팀전 우승</span>
                <p className="mt-1 font-mono-num text-2xl font-bold text-sky-400">{activeStats.teamWins}</p>
              </div>
              <div className="rounded-xl border border-white/10 bg-slate-900/90 p-3.5">
                <span className="text-xs text-slate-400">최단 레이스</span>
                <p className="mt-1 font-mono-num text-2xl font-bold text-emerald-400">
                  {formatMs(activeStats.bestRaceMs)}
                </p>
              </div>
            </div>

            {!currentUserId ? (
              <div className="rounded-xl border border-white/10 bg-slate-900/80 p-5 text-center">
                <p className="text-sm font-semibold text-white">게스트 모드로 플레이 중입니다</p>
                <p className="mt-1 text-xs text-slate-400">
                  Google 계정으로 로그인하면 매치 히스토리가 영구 저장되고 글로벌 리더보드에 등재됩니다.
                </p>
                <button
                  type="button"
                  onClick={onSignIn}
                  className="mt-4 rounded-xl bg-amber-500 px-5 py-2.5 text-xs font-bold text-slate-950 transition-colors hover:bg-amber-400"
                >
                  Google 계정으로 로그인
                </button>
              </div>
            ) : (
              <div>
                <h3 className="text-xs font-semibold text-slate-400">최근 매치 기록 (최대 12건)</h3>
                {history.length === 0 ? (
                  <p className="mt-4 text-center text-sm text-slate-400">아직 완료한 매치가 없습니다.</p>
                ) : (
                  <div className="mt-3 divide-y divide-white/10 rounded-xl border border-white/10 bg-slate-900/70">
                    {history.map((m) => (
                      <div key={m.id} className="flex items-center justify-between px-4 py-3 text-sm">
                        <div className="flex items-center gap-3">
                          <span
                            className={`font-display text-xs font-bold ${
                              m.wonCrown ? 'text-amber-400' : 'text-slate-400'
                            }`}
                          >
                            {m.wonCrown ? '우승' : `${m.placement}위`}
                          </span>
                          <span className="text-slate-300">
                            {m.mode === 'team_cumulative'
                              ? `팀전 (${m.teamName})`
                              : m.mode === 'quiz_relay'
                              ? '퀴즈 릴레이'
                              : m.mode === 'solo_cumulative'
                              ? '개인 누적 점수전'
                              : '개인 탈락전'}
                          </span>
                          <span className="text-slate-500">·</span>
                          <span className="text-xs text-slate-400">
                            {m.mode === 'quiz_relay' ? '10문제' : `${m.roundCount}라운드`}
                          </span>
                        </div>
                        <span className="font-mono-num font-semibold text-white">
                          +{m.earnedScore.toLocaleString()}점
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
