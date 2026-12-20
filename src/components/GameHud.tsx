import React, { useRef } from 'react';
import {
  CheckCircle2,
  Eye,
  FastForward,
  LogOut,
  Music,
  UserMinus,
  Video,
  Volume2,
  VolumeX,
  WifiOff,
} from 'lucide-react';
import { RoomMember } from '../game/roomTypes';
import { HudSnapshot, STAGE_MAP, TEAMS } from '../game/types';

interface GameHudProps {
  hud: HudSnapshot;
  roomCode?: string | null;
  isRoomHost?: boolean;
  disconnectedMembers?: RoomMember[];
  onKickMember?: (clientId: string) => void;
  bgmEnabled?: boolean;
  muted?: boolean;
  onToggleBgm?: () => void;
  onToggleMute?: () => void;
  onExitMatch: () => void;
  onTouchMove: (x: number, z: number) => void;
  onJump: () => void;
  onDive: () => void;
  onSelectSpectateTarget?: (targetId: string) => void;
  onAdvanceQuizSection?: () => void;
}

export const GameHud: React.FC<GameHudProps> = ({
  hud,
  roomCode,
  isRoomHost = false,
  disconnectedMembers = [],
  onKickMember,
  bgmEnabled = true,
  muted = false,
  onToggleBgm,
  onToggleMute,
  onExitMatch,
  onTouchMove,
  onJump,
  onDive,
  onSelectSpectateTarget,
  onAdvanceQuizSection,
}) => {
  const stageMeta = STAGE_MAP[hud.stageId];
  const joyBaseRef = useRef<HTMLDivElement | null>(null);
  const joyActiveRef = useRef(false);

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
  const canSkipQuizWait =
    Boolean(quiz && onAdvanceQuizSection && hud.phase === 'playing') &&
    quiz!.subPhase === 'running' &&
    quiz!.sectionIndex < quiz!.totalSections - 1 &&
    ((!roomCode && quiz!.passedCurrentGate) ||
      (isRoomHost && (quiz!.passedCurrentGate || hud.isSpectator) && quiz!.waitingCount > 0));

  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-4">
      {/* Top Minimal HUD Row */}
      <div className="flex items-start justify-between gap-3">
        {/* Top-Left: Round & Stage Metadata */}
        <div className="hud-panel pointer-events-auto rounded-xl px-4 py-2.5">
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-300">
            {quiz ? (
              <span className="font-mono-num font-bold text-amber-400">
                QUIZ {quiz.sectionIndex + 1}/{quiz.totalSections}
              </span>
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
              {stageMeta.name}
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
                    ? '대기 공간 통과자'
                    : `대기 공간 ${quiz.waitingCount}/${quiz.totalRunners}명 · 내 점수`}
                </span>
                <span className="font-mono-num text-lg font-extrabold text-white">
                  {hud.isSpectator
                    ? `${quiz.waitingCount} / ${quiz.totalRunners}명`
                    : `${hud.playerRoundScore}점 · ${quiz.solvedCount}/${quiz.totalSections}문제`}
                </span>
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

          {onToggleBgm && (
            <button
              type="button"
              onClick={onToggleBgm}
              title={bgmEnabled ? '배경음악 끄기' : '배경음악 켜기'}
              aria-label={bgmEnabled ? '배경음악 끄기' : '배경음악 켜기'}
              className={`hud-panel pointer-events-auto flex h-11 w-11 items-center justify-center rounded-xl transition-colors ${
                bgmEnabled && !muted
                  ? 'text-amber-400 hover:text-amber-300'
                  : 'text-slate-500 hover:text-slate-200'
              }`}
            >
              <Music className="h-4 w-4" />
            </button>
          )}

          {onToggleMute && (
            <button
              type="button"
              onClick={onToggleMute}
              title={muted ? '소리 켜기' : '전체 음소거'}
              aria-label={muted ? '소리 켜기' : '전체 음소거'}
              className="hud-panel pointer-events-auto flex h-11 w-11 items-center justify-center rounded-xl text-slate-300 transition-colors hover:text-white"
            >
              {muted ? <VolumeX className="h-4 w-4 text-rose-400" /> : <Volume2 className="h-4 w-4" />}
            </button>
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

      {/* Center Countdown / Status Banner */}
      <div className="flex flex-col items-center justify-center">
        {hud.phase === 'countdown' && hud.countdownValue > 0 && (
          <div className="font-display text-8xl font-black text-amber-400 drop-shadow-[0_6px_24px_rgba(15,23,42,0.85)]">
            {hud.countdownValue}
          </div>
        )}
        {hud.phase === 'intro' && (
          <div className="hud-panel-strong rounded-2xl px-6 py-3 text-center">
            <p className="font-display text-2xl font-black text-white">{stageMeta.name}</p>
            <p className="mt-1 text-xs text-slate-300">{stageMeta.description}</p>
          </div>
        )}
        {hud.phase === 'playing' && quiz && quiz.subPhase === 'align_countdown' && (
          <div className="flex flex-col items-center">
            <div className="hud-panel-strong rounded-2xl border border-sky-400/50 px-5 py-2 text-center">
              <p className="font-display text-sm font-black text-sky-300">
                STAGE {quiz.sectionIndex + 1} / {quiz.totalSections} · 모두 같은 출발선 정렬!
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
          quiz.passedCurrentGate &&
          !hud.playerFinished &&
          quiz.sectionIndex < quiz.totalSections - 1 && (
            <div className="hud-panel-strong pointer-events-auto flex flex-wrap items-center justify-center gap-3 rounded-2xl border border-emerald-400/50 bg-emerald-950/75 px-4 py-2.5 shadow-lg">
              <div className="flex items-center gap-2 text-xs font-extrabold text-emerald-200">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
                <span>
                  {quiz.sectionIndex + 1}번 퀴즈 통과! 다음 구간 대기 공간 ({quiz.waitingCount}/
                  {quiz.totalRunners}명 · {quiz.sectionTimeLeftSec}초 후 동시 출발)
                </span>
              </div>
              {canSkipQuizWait && (
                <button
                  type="button"
                  onClick={onAdvanceQuizSection}
                  className="flex items-center gap-1 rounded-lg bg-emerald-400 px-3 py-1 text-[11px] font-black text-slate-950 transition-colors hover:bg-emerald-300"
                >
                  <FastForward className="h-3.5 w-3.5" />
                  다음 구간 바로 출발
                </button>
              )}
            </div>
          )}
        {hud.phase === 'playing' &&
          hud.isSpectator &&
          canSkipQuizWait &&
          quiz &&
          !quiz.passedCurrentGate && (
            <div className="hud-panel-strong pointer-events-auto mt-2 flex items-center gap-2 rounded-xl border border-sky-400/40 px-3.5 py-2 text-xs">
              <span className="font-bold text-sky-200">
                대기 공간 도착 {quiz.waitingCount}/{quiz.totalRunners}명
              </span>
              <button
                type="button"
                onClick={onAdvanceQuizSection}
                className="flex items-center gap-1 rounded-lg bg-sky-400 px-2.5 py-1 text-[11px] font-black text-slate-950 hover:bg-sky-300"
              >
                <FastForward className="h-3 w-3" />
                다음 구간 출발
              </button>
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

      {/* Bottom Area: Teacher Spectator Camera Bar OR Player Controls */}
      {hud.isSpectator ? (
        <div className="pointer-events-auto mx-auto flex w-full max-w-4xl flex-col gap-2">
          <div className="hud-panel-strong rounded-2xl px-4 py-2.5">
            <div className="mb-2 flex items-center justify-between text-xs text-slate-300">
              <div className="flex items-center gap-1.5 font-bold text-sky-300">
                <Eye className="h-3.5 w-3.5" />
                교사 관전 시점 선택
              </div>
              <span className="text-[11px] text-slate-400">드래그 또는 Q·E 키로 카메라 회전</span>
            </div>
            <div className="custom-scroll flex items-center gap-1.5 overflow-x-auto pb-0.5">
              <button
                type="button"
                onClick={() => onSelectSpectateTarget?.('overview')}
                className={`flex shrink-0 items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold transition-colors whitespace-nowrap ${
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
                    onClick={() => onSelectSpectateTarget?.(t.id)}
                    className={`flex shrink-0 items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold transition-colors whitespace-nowrap ${
                      isSelected
                        ? 'border-amber-400 bg-amber-500/20 text-amber-200'
                        : 'border-white/10 bg-slate-900/90 text-slate-200 hover:border-white/30'
                    } ${t.eliminated ? 'opacity-50' : ''}`}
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
                      <span className="font-mono-num text-[10px] text-slate-400">{t.score}점</span>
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
    </div>
  );
};
