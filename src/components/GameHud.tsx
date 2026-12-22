import React, { useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Coins,
  Eye,
  Flame,
  LogOut,
  Trophy,
  UserMinus,
  Video,
  WifiOff,
} from 'lucide-react';
import { RoomMember } from '../game/roomTypes';
import { GraphicsQuality, HudSnapshot, STAGE_MAP, TEAMS } from '../game/types';
import { BgmVolumeControl } from './BgmVolumeControl';
import { GraphicsQualityControl } from './GraphicsQualityControl';
import { Minimap } from './Minimap';

interface GameHudProps {
  hud: HudSnapshot;
  roomCode?: string | null;
  isRoomHost?: boolean;
  disconnectedMembers?: RoomMember[];
  onKickMember?: (clientId: string) => void;
  bgmEnabled?: boolean;
  bgmVolume?: number;
  muted?: boolean;
  onToggleBgm?: () => void;
  onChangeBgmVolume?: (volume: number) => void;
  onToggleMute?: () => void;
  graphicsQuality?: GraphicsQuality;
  onChangeGraphicsQuality?: (quality: GraphicsQuality) => void;
  onExitMatch: () => void;
  onTouchMove: (x: number, z: number) => void;
  onJump: () => void;
  onDive: () => void;
  onSelectSpectateTarget?: (targetId: string) => void;
  onCycleSpectateTarget?: (delta: number) => void;
  onAdvanceQuizSection?: () => void;
}

export const GameHud: React.FC<GameHudProps> = ({
  hud,
  roomCode,
  isRoomHost = false,
  disconnectedMembers = [],
  onKickMember,
  bgmEnabled = true,
  bgmVolume = 0.65,
  muted = false,
  onToggleBgm,
  onChangeBgmVolume,
  onToggleMute,
  graphicsQuality,
  onChangeGraphicsQuality,
  onExitMatch,
  onTouchMove,
  onJump,
  onDive,
  onSelectSpectateTarget,
  onCycleSpectateTarget,
}) => {
  const stageMeta = STAGE_MAP[hud.stageId];
  const joyBaseRef = useRef<HTMLDivElement | null>(null);
  const joyActiveRef = useRef(false);
  const [rankingCollapsed, setRankingCollapsed] = useState(false);

  const handleJoyStart = (e: React.PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    joyActiveRef.current = true;
    updateJoy(e.clientX, e.clientY);
  };

  const handleJoyMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!joyActiveRef.current) return;
    updateJoy(e.clientX, e.clientY);
  };

  const handleJoyEnd = () => {
    joyActiveRef.current = false;
    onTouchMove(0, 0);
  };

  const updateJoy = (clientX: number, clientY: number) => {
    const el = joyBaseRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const maxR = rect.width * 0.42;
    const dx = Math.max(-maxR, Math.min(maxR, clientX - cx)) / maxR;
    const dy = Math.max(-maxR, Math.min(maxR, clientY - cy)) / maxR;
    onTouchMove(dx, dy);
  };

  const isTeamMode = hud.teamStandings.length > 0;
  const playerTeam = hud.playerTeamId !== null ? TEAMS[hud.playerTeamId] : null;
  const quiz = hud.quizState;
  const canSpectate =
    hud.isSpectator ||
    (hud.phase === 'playing' && (hud.playerFinished || hud.playerEliminated));

  const cycleSpectateTarget = (delta: number) => {
    if (onCycleSpectateTarget) {
      onCycleSpectateTarget(delta);
      return;
    }
    if (!onSelectSpectateTarget) return;
    const aliveIds = hud.spectatorTargets.filter((t) => !t.eliminated).map((t) => t.id);
    const ids = ['overview', ...aliveIds];
    if (ids.length <= 1) return;
    const curIdx = ids.indexOf(hud.spectateTargetId);
    const nextIdx = (curIdx < 0 ? 0 : curIdx + delta + ids.length) % ids.length;
    onSelectSpectateTarget(ids[nextIdx]);
  };

  const spectatedTarget =
    hud.spectateTargetId === 'overview'
      ? null
      : hud.spectatorTargets.find((t) => t.id === hud.spectateTargetId) || null;
  const spectatedRankEntry = spectatedTarget
    ? hud.liveRankings.find((r) => r.id === spectatedTarget.id) || null
    : null;

  const showLiveRanking =
    hud.liveRankings.length > 0 && (hud.phase === 'countdown' || hud.phase === 'playing');
  const maxVisibleRanks = canSpectate ? 10 : 8;
  const topRankings = hud.liveRankings.slice(0, maxVisibleRanks);
  const localPlayerRankEntry = !hud.isSpectator
    ? hud.liveRankings.find((r) => r.isPlayer) || null
    : null;
  const showPinnedSelf =
    Boolean(localPlayerRankEntry) &&
    !topRankings.some((r) => r.id === localPlayerRankEntry!.id);

  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-4">
      {/* Top Minimal HUD Row */}
      <div className="flex items-start justify-between gap-3">
        {/* Top-Left: Round & Stage Metadata */}
        <div className="hud-panel pointer-events-auto rounded-xl px-4 py-2.5">
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-300">
            {quiz ? (
              <>
                <span className="font-mono-num font-bold text-amber-400">
                  QUIZ {quiz.sectionIndex + 1}/{quiz.totalSections}
                </span>
                <span aria-hidden="true">·</span>
                <span className={quiz.itemsEnabled ? 'font-bold text-cyan-300' : 'text-slate-400'}>
                  {quiz.itemsEnabled ? '아이템전' : '노아이템'}
                </span>
              </>
            ) : (
              <span className="font-mono-num font-bold text-amber-400">
                라운드 {hud.currentRound}/{hud.totalRounds}
              </span>
            )}
            <span aria-hidden="true">·</span>
            <span>{stageMeta.categoryLabel}</span>
            {roomCode && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-mono-num font-bold text-sky-300">방 {roomCode}</span>
              </>
            )}
            {hud.isSpectator && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-bold text-sky-400">교사 관전 모드</span>
              </>
            )}
            {!hud.isSpectator && playerTeam && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-bold" style={{ color: playerTeam.hex }}>
                  {playerTeam.name}
                </span>
              </>
            )}
          </div>
          <div className="mt-0.5 flex items-baseline gap-2">
            <span className="font-display text-base font-extrabold text-white">
              {quiz ? quiz.sectionThemeName : stageMeta.name}
            </span>
            <span className="text-[10px] font-bold text-amber-300/80">by 의리T</span>
          </div>
        </div>

        {/* Top-Center: Timer */}
        <div className="hud-panel rounded-xl px-5 py-2 text-center">
          <span className="block text-[11px] font-semibold text-slate-400">
            {quiz
              ? quiz.subPhase === 'align_countdown'
                ? `${quiz.sectionIndex + 1}구간 출발 대기`
                : `${quiz.sectionIndex + 1}번 구간 제한`
              : '남은 시간'}
          </span>
          <span
            className={`font-mono-num text-2xl font-extrabold ${
              quiz
                ? quiz.subPhase === 'running' && quiz.sectionTimeLeftSec <= 8 && hud.phase === 'playing'
                  ? 'text-rose-400'
                  : 'text-white'
                : hud.timeLeftSec <= 10 && hud.phase === 'playing'
                  ? 'text-rose-400'
                  : 'text-white'
            }`}
          >
            {quiz
              ? quiz.subPhase === 'align_countdown'
                ? `${quiz.alignCountdown}초`
                : `${String(Math.floor(quiz.sectionTimeLeftSec / 60)).padStart(2, '0')}:${String(
                    quiz.sectionTimeLeftSec % 60
                  ).padStart(2, '0')}`
              : `${String(Math.floor(hud.timeLeftSec / 60)).padStart(2, '0')}:${String(
                  hud.timeLeftSec % 60
                ).padStart(2, '0')}`}
          </span>
        </div>

        {/* Top-Right: Progress / Team Cumulative Scoreboard + Exit */}
        <div className="flex items-start gap-2">
          <div className="hud-panel rounded-xl px-4 py-2.5 text-right">
            {quiz ? (
              <div>
                <span className="block text-[11px] font-semibold text-slate-400">
                  {hud.isSpectator
                    ? '대기 발판 탑승'
                    : `발판 탑승 ${quiz.padReadyCount}/${quiz.totalRunners}명 · 내 점수`}
                </span>
                <div className="flex items-center justify-end gap-2">
                  <span className="font-mono-num text-lg font-extrabold text-white">
                    {hud.isSpectator
                      ? `${quiz.padReadyCount} / ${quiz.totalRunners}명`
                      : `${hud.playerRoundScore}점 · ${quiz.solvedCount}/${quiz.totalSections}`}
                  </span>
                  {!hud.isSpectator && (
                    <span className="font-mono-num inline-flex items-center gap-1 rounded-md border border-amber-400/40 bg-amber-500/15 px-1.5 py-0.5 text-xs font-black text-amber-300">
                      <Coins className="h-3 w-3" />
                      +{quiz.sessionCoinsEarned}C
                    </span>
                  )}
                  {!hud.isSpectator && quiz.oneShotStreak >= 2 && (
                    <span className="font-mono-num inline-flex items-center gap-0.5 rounded-md border border-orange-400/40 bg-orange-500/20 px-1.5 py-0.5 text-[11px] font-black text-orange-200">
                      <Flame className="h-3 w-3 text-orange-400" />
                      {quiz.oneShotStreak}연속
                    </span>
                  )}
                </div>
              </div>
            ) : isTeamMode ? (
              <div className="flex max-w-[300px] flex-wrap items-center justify-end gap-x-3 gap-y-1">
                {hud.teamStandings.map((t) => (
                  <div
                    key={t.teamId}
                    className={`flex flex-col items-end ${t.eliminated ? 'opacity-40' : ''}`}
                  >
                    <span className="text-[11px] font-bold" style={{ color: t.hex }}>
                      {TEAMS[t.teamId]?.shortName}
                    </span>
                    <span className="font-mono-num text-sm font-extrabold text-white">
                      {t.cumulativeScore + t.roundScore}
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <div>
                <span className="block text-[11px] font-semibold text-slate-400">
                  {stageMeta.category === 'race'
                    ? '결승 통과'
                    : stageMeta.category === 'survival'
                    ? '생존자'
                    : hud.isSpectator
                    ? '참가자'
                    : '내 점수 · 순위'}
                </span>
                <span className="font-mono-num text-lg font-extrabold text-white">
                  {stageMeta.category === 'race'
                    ? `${hud.qualifiedCount} / ${hud.qualifyQuota}`
                    : stageMeta.category === 'survival'
                    ? `${hud.aliveCount} / ${hud.totalActiveCount}`
                    : hud.isSpectator
                    ? `${hud.totalActiveCount}명`
                    : `${hud.playerRoundScore}점 · ${hud.playerRank}위`}
                </span>
              </div>
            )}
          </div>

          {graphicsQuality && onChangeGraphicsQuality && (
            <GraphicsQualityControl
              compact
              quality={graphicsQuality}
              onChange={onChangeGraphicsQuality}
            />
          )}

          {onToggleBgm && onToggleMute && onChangeBgmVolume && (
            <BgmVolumeControl
              compact
              bgmEnabled={bgmEnabled}
              bgmVolume={bgmVolume}
              muted={muted}
              onToggleBgm={onToggleBgm}
              onChangeBgmVolume={onChangeBgmVolume}
              onToggleMute={onToggleMute}
            />
          )}

          <button
            type="button"
            onClick={onExitMatch}
            title={roomCode ? '대기실/로비로 돌아가기' : '로비로 나가기'}
            aria-label="나가기"
            className="hud-panel pointer-events-auto flex h-11 w-11 items-center justify-center rounded-xl text-slate-300 transition-colors hover:text-rose-400"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Left-Side Real-Time Leaderboard */}
      {showLiveRanking && (
        <div className="pointer-events-auto fixed left-4 top-24 z-20 w-48 sm:w-52">
          <div className="hud-panel overflow-hidden rounded-2xl border border-white/10 shadow-xl">
            <button
              type="button"
              onClick={() => setRankingCollapsed((v) => !v)}
              className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left transition-colors hover:bg-white/5"
              title={rankingCollapsed ? '실시간 순위 펼치기' : '실시간 순위 접기'}
            >
              <div className="flex items-center gap-1.5">
                <Trophy className="h-3.5 w-3.5 text-amber-400" />
                <span className="font-display text-xs font-extrabold text-white">실시간 순위</span>
                <span className="font-mono-num text-[10px] font-semibold text-slate-400">
                  {hud.liveRankings.length}명
                </span>
              </div>
              {rankingCollapsed ? (
                <ChevronDown className="h-3.5 w-3.5 text-slate-400" />
              ) : (
                <ChevronUp className="h-3.5 w-3.5 text-slate-400" />
              )}
            </button>

            {!rankingCollapsed && (
              <div className="border-t border-white/10 px-2 py-1.5">
                <div className="custom-scroll max-h-[44vh] space-y-0.5 overflow-y-auto pr-0.5">
                  {topRankings.map((entry) => {
                    const isSpectated = canSpectate && hud.spectateTargetId === entry.id;
                    const rankColor =
                      entry.rank === 1
                        ? 'text-amber-300'
                        : entry.rank === 2
                          ? 'text-slate-200'
                          : entry.rank === 3
                            ? 'text-amber-600'
                            : 'text-slate-400';
                    const dotColor =
                      entry.teamId !== null && TEAMS[entry.teamId]
                        ? TEAMS[entry.teamId].hex
                        : entry.bodyColor;
                    const clickable = canSpectate && !entry.eliminated && Boolean(onSelectSpectateTarget);
                    return (
                      <div
                        key={entry.id}
                        role={clickable ? 'button' : undefined}
                        tabIndex={clickable ? -1 : undefined}
                        onClick={clickable ? () => onSelectSpectateTarget?.(entry.id) : undefined}
                        className={`flex items-center justify-between gap-1.5 rounded-lg px-2 py-1 text-[11px] transition-colors ${
                          isSpectated
                            ? 'bg-sky-500/25 ring-1 ring-sky-400/70'
                            : entry.isPlayer
                              ? 'bg-amber-500/20 ring-1 ring-amber-400/50'
                              : clickable
                                ? 'cursor-pointer hover:bg-white/10'
                                : ''
                        } ${entry.eliminated ? 'opacity-45' : ''}`}
                      >
                        <div className="flex min-w-0 items-center gap-1.5">
                          <span className={`font-mono-num w-4 shrink-0 text-right font-extrabold ${rankColor}`}>
                            {entry.rank}
                          </span>
                          <span
                            className="h-2.5 w-2.5 shrink-0 rounded-sm border border-white/25"
                            style={{ backgroundColor: dotColor }}
                          />
                          <span
                            className={`truncate font-bold ${
                              entry.isPlayer
                                ? 'text-amber-200'
                                : isSpectated
                                  ? 'text-sky-200'
                                  : 'text-slate-100'
                            }`}
                          >
                            {entry.name}
                          </span>
                          {entry.isPlayer && (
                            <span className="shrink-0 text-[9px] font-extrabold text-amber-300">나</span>
                          )}
                          {isSpectated && (
                            <Eye className="h-3 w-3 shrink-0 text-sky-300" />
                          )}
                        </div>
                        <span
                          className={`font-mono-num shrink-0 text-[10px] font-bold ${
                            entry.finished
                              ? 'text-emerald-400'
                              : entry.eliminated
                                ? 'text-rose-400'
                                : 'text-slate-300'
                          }`}
                        >
                          {entry.metricText}
                        </span>
                      </div>
                    );
                  })}

                  {showPinnedSelf && localPlayerRankEntry && (
                    <>
                      <div className="my-1 border-t border-dashed border-white/15" />
                      <div className="flex items-center justify-between gap-1.5 rounded-lg bg-amber-500/20 px-2 py-1 text-[11px] ring-1 ring-amber-400/50">
                        <div className="flex min-w-0 items-center gap-1.5">
                          <span className="font-mono-num w-4 shrink-0 text-right font-extrabold text-amber-300">
                            {localPlayerRankEntry.rank}
                          </span>
                          <span
                            className="h-2.5 w-2.5 shrink-0 rounded-sm border border-white/25"
                            style={{
                              backgroundColor:
                                localPlayerRankEntry.teamId !== null &&
                                TEAMS[localPlayerRankEntry.teamId]
                                  ? TEAMS[localPlayerRankEntry.teamId].hex
                                  : localPlayerRankEntry.bodyColor,
                            }}
                          />
                          <span className="truncate font-bold text-amber-200">
                            {localPlayerRankEntry.name}
                          </span>
                          <span className="shrink-0 text-[9px] font-extrabold text-amber-300">나</span>
                        </div>
                        <span className="font-mono-num shrink-0 text-[10px] font-bold text-amber-200">
                          {localPlayerRankEntry.metricText}
                        </span>
                      </div>
                    </>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Center Countdown / Status Banner */}
      <div className="flex flex-col items-center justify-center">
        {hud.phase === 'countdown' && hud.countdownValue > 0 && (
          <div className="font-display text-8xl font-black text-amber-400 drop-shadow-[0_6px_24px_rgba(15,23,42,0.85)]">
            {hud.countdownValue}
          </div>
        )}
        {hud.phase === 'intro' && (
          <div className="hud-panel-strong fixed left-1/2 top-24 z-30 w-[min(420px,90vw)] -translate-x-1/2 rounded-2xl border border-sky-400/40 px-5 py-3 text-center shadow-xl">
            <div className="flex items-center justify-center gap-2 text-[11px] font-extrabold text-sky-300">
              <span>코스 미리보기</span>
              <span aria-hidden="true">·</span>
              <span>{stageMeta.categoryLabel}</span>
            </div>
            <p className="font-display mt-0.5 text-xl font-black text-white">{stageMeta.name}</p>
            <p className="mt-1 text-xs text-slate-300">{stageMeta.description}</p>
            <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
              <div
                className="h-full bg-sky-400 transition-all duration-100"
                style={{ width: `${Math.round(hud.introProgress * 100)}%` }}
              />
            </div>
          </div>
        )}
        {hud.phase === 'playing' && quiz && quiz.subPhase === 'align_countdown' && (
          <div className="flex flex-col items-center">
            <div className="hud-panel-strong rounded-2xl border border-sky-400/50 px-5 py-2 text-center">
              <p className="font-display text-sm font-black text-sky-300">
                STAGE {quiz.sectionIndex + 1} / {quiz.totalSections} · {quiz.sectionThemeName} · 자리 고정 후 동시 출발!
              </p>
            </div>
            {quiz.alignCountdown > 0 && (
              <div className="font-display mt-1 text-7xl font-black text-amber-400 drop-shadow-[0_6px_24px_rgba(15,23,42,0.85)]">
                {quiz.alignCountdown}
              </div>
            )}
          </div>
        )}
        {hud.phase === 'playing' &&
          quiz &&
          quiz.subPhase === 'running' &&
          !hud.isSpectator &&
          quiz.passedCurrentGate &&
          !hud.playerFinished &&
          quiz.sectionIndex < quiz.totalSections - 1 && (
            <div
              className={`hud-panel-strong flex flex-wrap items-center justify-center gap-2.5 rounded-2xl border px-4 py-2.5 shadow-lg ${
                quiz.onWaitingPad
                  ? 'border-emerald-400/60 bg-emerald-950/80'
                  : 'border-amber-400/80 bg-rose-950/85'
              }`}
            >
              {quiz.onWaitingPad ? (
                <div className="flex items-center gap-2 text-xs font-extrabold text-emerald-200">
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
                  <span>
                    대기 발판 선점 보호 중! ({quiz.padReadyCount}/{quiz.totalRunners}명 탑승 · 전원 탑승 시 즉시 출발 / 최대 {quiz.sectionTimeLeftSec}초)
                  </span>
                </div>
              ) : (
                <div className="flex items-center gap-2 text-xs font-extrabold text-amber-200">
                  <AlertTriangle className="h-4 w-4 shrink-0 text-amber-400" />
                  <span>
                    빈 대기 발판 위에 올라가 유리한 자리를 선점하세요! 미탑승 시 -30점 ({quiz.sectionTimeLeftSec}초 남음)
                  </span>
                </div>
              )}
            </div>
          )}
        {hud.phase === 'playing' &&
          hud.isSpectator &&
          quiz &&
          quiz.subPhase === 'running' &&
          quiz.sectionIndex < quiz.totalSections - 1 && (
            <div className="hud-panel-strong mt-2 flex items-center gap-2 rounded-xl border border-sky-400/40 px-3.5 py-2 text-xs">
              <span className="font-bold text-sky-200">
                대기 발판 탑승 {quiz.padReadyCount}/{quiz.totalRunners}명 · 전원 탑승 시 즉시 출발 (남은 시간 {quiz.sectionTimeLeftSec}초)
              </span>
            </div>
          )}
        {hud.phase === 'playing' && hud.statusBanner && (
          <div className="hud-panel-strong mt-2 rounded-xl px-5 py-2 font-display text-base font-extrabold text-amber-300 shadow-lg">
            {hud.statusBanner}
          </div>
        )}
        {hud.phase === 'playing' && !hud.isSpectator && hud.activeBuff && (
          <div className="hud-panel-strong mt-2 flex items-center gap-3 rounded-xl border border-white/15 px-4 py-2 shadow-lg">
            <span
              className="h-2.5 w-2.5 shrink-0 rounded-full"
              style={{ backgroundColor: hud.activeBuff.colorHex }}
            />
            <span className="text-xs font-extrabold text-white whitespace-nowrap">
              {hud.activeBuff.label}
            </span>
            <div className="h-1.5 w-24 overflow-hidden rounded-full bg-slate-800">
              <div
                className="h-full transition-all duration-100"
                style={{
                  width: `${Math.min(
                    100,
                    Math.round((hud.activeBuff.remainingSec / hud.activeBuff.durationSec) * 100)
                  )}%`,
                  backgroundColor: hud.activeBuff.colorHex,
                }}
              />
            </div>
            <span className="font-mono-num w-9 text-right text-xs font-bold text-slate-200">
              {hud.activeBuff.remainingSec.toFixed(1)}s
            </span>
          </div>
        )}
        {isRoomHost && disconnectedMembers.length > 0 && onKickMember && (
          <div className="hud-panel-strong pointer-events-auto mt-2 flex flex-wrap items-center justify-center gap-2 rounded-xl border border-rose-500/40 bg-rose-950/75 px-3.5 py-2 text-xs">
            <span className="flex items-center gap-1 font-bold text-rose-200">
              <WifiOff className="h-3.5 w-3.5 text-rose-400" />
              연결 끊긴 학생:
            </span>
            {disconnectedMembers.map((m) => (
              <button
                key={m.clientId}
                type="button"
                onClick={() => onKickMember(m.clientId)}
                className="flex items-center gap-1 rounded-lg bg-rose-500 px-2.5 py-1 text-[11px] font-extrabold text-white transition-colors hover:bg-rose-400"
              >
                <span>{m.nickname}</span>
                <UserMinus className="h-3 w-3" />
                <span>내보내기</span>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Bottom Area: Spectator Camera Bar (Teacher OR Finished/Eliminated Player) OR Player Controls */}
      {canSpectate ? (
        <div className="pointer-events-auto mx-auto flex w-full max-w-3xl flex-col items-center gap-2">
          {/* Prominent Current Spectated Character Nameplate + Tab Switch Control */}
          <div className="hud-panel-strong flex w-full max-w-xl items-center justify-between gap-3 rounded-2xl border border-sky-400/35 px-4 py-2.5 shadow-2xl">
            <button
              type="button"
              onClick={() => cycleSpectateTarget(-1)}
              aria-label="이전 참가자 관전"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-white/15 bg-slate-900/90 text-slate-200 transition-colors hover:border-amber-400 hover:text-amber-300"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>

            <div className="flex min-w-0 flex-1 flex-col items-center text-center">
              <div className="flex items-center gap-1.5 text-[11px] font-bold text-sky-300">
                <Eye className="h-3.5 w-3.5" />
                <span>
                  {hud.isSpectator
                    ? '관전 중'
                    : hud.playerFinished
                      ? '결승 통과 · 관전 중'
                      : '탈락 · 관전 중'}
                </span>
                {spectatedRankEntry && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono-num text-amber-300">
                      현재 {spectatedRankEntry.rank}위
                    </span>
                  </>
                )}
              </div>

              <div className="mt-0.5 flex max-w-full items-center justify-center gap-2">
                {spectatedTarget ? (
                  <>
                    <span
                      className="h-3.5 w-3.5 shrink-0 rounded-sm border border-white/30 shadow-sm"
                      style={{
                        backgroundColor:
                          spectatedTarget.teamId !== null && TEAMS[spectatedTarget.teamId]
                            ? TEAMS[spectatedTarget.teamId].hex
                            : spectatedTarget.bodyColor,
                      }}
                    />
                    <span className="font-display truncate text-lg font-black text-white">
                      {spectatedTarget.name}
                    </span>
                    {spectatedTarget.teamId !== null && TEAMS[spectatedTarget.teamId] && (
                      <span
                        className="shrink-0 text-[11px] font-extrabold"
                        style={{ color: TEAMS[spectatedTarget.teamId].hex }}
                      >
                        {TEAMS[spectatedTarget.teamId].shortName}
                      </span>
                    )}
                    <span
                      className={`shrink-0 text-[11px] font-bold ${
                        spectatedTarget.finished
                          ? 'text-emerald-400'
                          : spectatedTarget.eliminated
                            ? 'text-rose-400'
                            : 'text-sky-300'
                      }`}
                    >
                      {spectatedTarget.finished
                        ? '완주'
                        : spectatedTarget.eliminated
                          ? '탈락'
                          : spectatedRankEntry?.metricText || '레이스 중'}
                    </span>
                  </>
                ) : (
                  <>
                    <Video className="h-4 w-4 shrink-0 text-sky-400" />
                    <span className="font-display text-lg font-black text-white">
                      전체 뷰
                    </span>
                  </>
                )}
              </div>

              <div className="mt-1 flex items-center gap-2 text-[11px] text-slate-300">
                <button
                  type="button"
                  onClick={() => cycleSpectateTarget(1)}
                  className="flex items-center gap-1.5 rounded-lg border border-amber-400/40 bg-amber-500/15 px-2.5 py-0.5 font-bold text-amber-200 transition-colors hover:bg-amber-500/25"
                >
                  <kbd className="rounded bg-slate-950/90 px-1.5 py-0.5 font-mono-num text-[10px] font-extrabold text-amber-300 ring-1 ring-amber-400/40">
                    Tab
                  </kbd>
                  <span>관전 전환</span>
                </button>
                <span className="hidden text-slate-400 sm:inline">
                  드래그 / Q·E 시점 회전
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={() => cycleSpectateTarget(1)}
              aria-label="다음 참가자 관전"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-white/15 bg-slate-900/90 text-slate-200 transition-colors hover:border-amber-400 hover:text-amber-300"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>

          {/* Quick-Pick Target Strip */}
          <div className="hud-panel w-full rounded-2xl px-3 py-2">
            <div className="custom-scroll flex items-center gap-1.5 overflow-x-auto pb-0.5">
              <button
                type="button"
                onClick={() => onSelectSpectateTarget?.('overview')}
                className={`flex shrink-0 items-center gap-1.5 rounded-xl border px-3 py-1 text-xs font-bold transition-colors whitespace-nowrap ${
                  hud.spectateTargetId === 'overview'
                    ? 'border-sky-400 bg-sky-500 text-slate-950'
                    : 'border-white/10 bg-slate-900 text-slate-200 hover:border-white/30'
                }`}
              >
                <Video className="h-3.5 w-3.5" />
                전체 뷰
              </button>
              {hud.spectatorTargets.map((t) => {
                const isSelected = hud.spectateTargetId === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    disabled={t.eliminated}
                    onClick={() => onSelectSpectateTarget?.(t.id)}
                    className={`flex shrink-0 items-center gap-1.5 rounded-xl border px-2.5 py-1 text-xs font-bold transition-colors whitespace-nowrap ${
                      isSelected
                        ? 'border-amber-400 bg-amber-500/20 text-amber-200'
                        : 'border-white/10 bg-slate-900/90 text-slate-200 hover:border-white/30'
                    } ${t.eliminated ? 'cursor-not-allowed opacity-45' : ''}`}
                  >
                    <span
                      className="h-2.5 w-2.5 rounded-sm border border-white/25"
                      style={{ backgroundColor: t.bodyColor }}
                    />
                    <span>{t.name}</span>
                    {t.finished ? (
                      <span className="text-[10px] text-emerald-400">통과</span>
                    ) : t.eliminated ? (
                      <span className="text-[10px] text-rose-400">탈락</span>
                    ) : (
                      <span className="font-mono-num text-[10px] text-sky-300">레이스 중</span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      ) : (
        <div className="flex items-end justify-between gap-4">
          {/* Mobile Virtual Joystick */}
          <div
            ref={joyBaseRef}
            onPointerDown={handleJoyStart}
            onPointerMove={handleJoyMove}
            onPointerUp={handleJoyEnd}
            onPointerCancel={handleJoyEnd}
            className="hud-panel pointer-events-auto flex h-24 w-24 items-center justify-center rounded-full lg:hidden"
          >
            <div className="h-10 w-10 rounded-full bg-amber-400/75" />
          </div>

          {/* Desktop Subtle Control Bar */}
          <div className="hud-panel mx-auto hidden items-center gap-4 rounded-xl px-4 py-2 text-xs text-slate-300 lg:flex">
            <span>WASD / 방향키 이동</span>
            <span aria-hidden="true">·</span>
            <span>Space 점프</span>
            <span aria-hidden="true">·</span>
            <span>Shift 다이브</span>
            <span aria-hidden="true">·</span>
            <span>드래그 / Q·E 시점 회전</span>
            <span aria-hidden="true">·</span>
            <div className="flex items-center gap-2">
              <span className="text-slate-400">다이브</span>
              <div className="h-1.5 w-16 overflow-hidden rounded-full bg-slate-800">
                <div
                  className="h-full bg-amber-400 transition-all duration-100"
                  style={{ width: `${Math.round((1 - hud.diveCooldownRatio) * 100)}%` }}
                />
              </div>
            </div>
          </div>

          {/* Mobile Jump & Dive Buttons */}
          <div className="pointer-events-auto flex items-center gap-2 lg:hidden">
            <button
              type="button"
              onPointerDown={(e) => {
                e.preventDefault();
                onDive();
              }}
              className="hud-panel-strong flex h-14 w-14 items-center justify-center rounded-full text-xs font-extrabold text-sky-300 active:scale-95"
            >
              다이브
            </button>
            <button
              type="button"
              onPointerDown={(e) => {
                e.preventDefault();
                onJump();
              }}
              className="flex h-16 w-16 items-center justify-center rounded-full bg-amber-500 text-xs font-black text-slate-950 shadow-lg active:scale-95"
            >
              점프
            </button>
          </div>
        </div>
      )}

      {/* Bottom-Right Live 2D Minimap */}
      {hud.minimapCourse && (
        <div
          className={`fixed right-4 z-30 ${
            canSpectate ? 'bottom-44 xl:bottom-4' : 'bottom-24 lg:bottom-4'
          }`}
        >
          <Minimap
            course={hud.minimapCourse}
            runners={hud.minimapRunners}
            targetPoint={hud.minimapTargetPoint}
          />
        </div>
      )}
    </div>
  );
};
