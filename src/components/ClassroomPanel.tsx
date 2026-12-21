import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  Copy,
  Crown,
  DoorOpen,
  Eye,
  EyeOff,
  Gamepad2,
  Link2,
  LogIn,
  LogOut,
  Play,
  Shirt,
  Shuffle,
  Trophy,
  UserMinus,
  Users,
  WifiOff,
} from 'lucide-react';
import { soundEngine } from '../game/audio';
import {
  RoomMatchSettings,
  RoomSnapshot,
  TeacherPlayMode,
} from '../game/roomTypes';
import {
  CharacterAppearance,
  getGameModeLabel,
  MatchConfig,
  STAGE_MAP,
  TEAMS,
  UserProfileDoc,
} from '../game/types';
import { MatchSettingsControls } from './MatchSettingsControls';

interface ClassroomPanelProps {
  portal: 'teacher' | 'student';
  initialRoomCode?: string;
  room: RoomSnapshot | null;
  myClientId: string | null;
  connected: boolean;
  roomBusy?: boolean;
  roomError: string | null;
  authError?: string | null;
  collapsed?: boolean;
  onToggleCollapsed?: () => void;
  defaultNickname: string;
  currentAppearance: CharacterAppearance;
  user: { displayName?: string | null; email?: string | null } | null;
  profile: UserProfileDoc | null;
  authReady: boolean;
  authLoading: boolean;
  onSignIn: () => void;
  onSignOut: () => void;
  teacherDraftSettings: RoomMatchSettings;
  onChangeTeacherDraft: (next: RoomMatchSettings) => void;
  soloConfig: MatchConfig;
  onChangeSoloConfig: (next: MatchConfig) => void;
  onStartSoloMatch: (nickname: string, config: MatchConfig) => void;
  onCreateRoom: (nickname: string, settings: RoomMatchSettings) => void;
  onJoinRoom: (roomCode: string, nickname: string) => void;
  onLeaveRoom: () => void;
  onUpdateSettings: (settings: RoomMatchSettings) => void;
  onUpdateNickname: (nickname: string) => void;
  onShuffleTeams: () => void;
  onKickMember: (clientId: string) => void;
  onKickDisconnected: () => void;
  onStartGame: () => void;
  onOpenWardrobe: () => void;
  onOpenHistory: () => void;
  onNavigatePortal: (next: 'teacher' | 'student') => void;
  onClearError: () => void;
  onClearAuthError?: () => void;
}

export const ClassroomPanel: React.FC<ClassroomPanelProps> = ({
  portal,
  initialRoomCode = '',
  room,
  myClientId,
  connected,
  roomBusy = false,
  roomError,
  authError,
  collapsed: controlledCollapsed,
  onToggleCollapsed,
  defaultNickname,
  currentAppearance,
  user,
  profile,
  authReady,
  authLoading,
  onSignIn,
  onSignOut,
  teacherDraftSettings,
  onChangeTeacherDraft,
  soloConfig,
  onChangeSoloConfig,
  onStartSoloMatch,
  onCreateRoom,
  onJoinRoom,
  onLeaveRoom,
  onUpdateSettings,
  onUpdateNickname,
  onShuffleTeams,
  onKickMember,
  onKickDisconnected,
  onStartGame,
  onOpenWardrobe,
  onOpenHistory,
  onNavigatePortal,
  onClearError,
  onClearAuthError,
}) => {
  const [internalCollapsed, setInternalCollapsed] = useState(false);
  const collapsed = controlledCollapsed ?? internalCollapsed;
  const toggleCollapsed = () => {
    if (onToggleCollapsed) {
      onToggleCollapsed();
    } else {
      setInternalCollapsed((c) => !c);
    }
  };

  const normalizeDigits = (val: string) =>
    val
      .replace(/[０-９]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) - 0xfee0))
      .replace(/[^0-9]/g, '');

  const [inSoloLobby, setInSoloLobby] = useState(false);
  const [nicknameInput, setNicknameInput] = useState(defaultNickname);
  const userEditedNicknameRef = useRef(false);
  const [roomCodeInput, setRoomCodeInput] = useState(
    normalizeDigits(initialRoomCode).slice(0, 6)
  );
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [nicknameSaved, setNicknameSaved] = useState(false);
  const [teamsShuffledToast, setTeamsShuffledToast] = useState(false);

  useEffect(() => {
    if (!userEditedNicknameRef.current && !room) {
      setNicknameInput(defaultNickname);
    }
  }, [defaultNickname, room]);

  useEffect(() => {
    userEditedNicknameRef.current = false;
  }, [portal]);

  useEffect(() => {
    if (initialRoomCode && !room) {
      setRoomCodeInput(normalizeDigits(initialRoomCode).slice(0, 6));
    }
  }, [initialRoomCode, room]);

  useEffect(() => {
    if (room) {
      setInSoloLobby(false);
    }
  }, [room]);

  const detectedBaseUrl = (() => {
    const cleanBasePath = window.location.pathname
      .replace(/\/index\.html$/i, '/')
      .replace(/\/(student|teacher|join(\/[^/]*)?)\/?$/i, '/');
    const normalizedBasePath = cleanBasePath.endsWith('/')
      ? cleanBasePath
      : `${cleanBasePath}/`;
    return `${window.location.origin}${normalizedBasePath}`;
  })();

  const studentJoinUrl = room
    ? `${detectedBaseUrl}?role=student&code=${room.roomCode}`
    : `${detectedBaseUrl}?role=student`;

  const copyTextSafely = async (text: string): Promise<boolean> => {
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(text);
        return true;
      }
    } catch {
      // Fallback below
    }
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.focus();
      ta.select();
      const ok = document.execCommand('copy');
      document.body.removeChild(ta);
      return ok;
    } catch {
      return false;
    }
  };

  const handleCopyCode = async () => {
    if (!room) return;
    soundEngine.playClick();
    const ok = await copyTextSafely(room.roomCode);
    if (ok) {
      setCopiedCode(true);
      window.setTimeout(() => setCopiedCode(false), 1800);
    }
  };

  const handleCopyStudentLink = async () => {
    soundEngine.playClick();
    const ok = await copyTextSafely(studentJoinUrl);
    if (ok) {
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 1800);
    }
  };

  const handleApplyNickname = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = nicknameInput.trim();
    if (!trimmed) return;
    soundEngine.playClick();
    onUpdateNickname(trimmed);
    setNicknameSaved(true);
    window.setTimeout(() => setNicknameSaved(false), 1600);
  };

  const handleRoomMatchConfigChange = (nextMatch: MatchConfig) => {
    if (room) {
      onUpdateSettings({
        ...room.settings,
        ...nextMatch,
      });
    } else {
      onChangeTeacherDraft({
        ...teacherDraftSettings,
        ...nextMatch,
      });
    }
  };

  const handleTeacherModeChange = (teacherMode: TeacherPlayMode) => {
    if (!room) return;
    soundEngine.playClick();
    onUpdateSettings({ ...room.settings, teacherMode });
  };

  const handleFillBotsToggle = () => {
    if (!room) return;
    soundEngine.playClick();
    onUpdateSettings({
      ...room.settings,
      fillWithBots: !room.settings.fillWithBots,
    });
  };

  const handleShuffleTeamsClick = () => {
    soundEngine.playClick();
    onShuffleTeams();
    setTeamsShuffledToast(true);
    window.setTimeout(() => setTeamsShuffledToast(false), 1400);
  };

  const isTeacher = portal === 'teacher';
  const isInLobbyView = Boolean(room) || inSoloLobby;
  const studentCount = room ? room.members.filter((m) => m.role === 'student').length : 0;
  const disconnectedStudents = room
    ? room.members.filter((m) => m.role === 'student' && !m.connected)
    : [];

  // Shared Lobby Profile + Customize + Logged-In Career Stats Card
  const renderMyLobbyProfileCard = () => (
    <div className="hud-panel-strong flex flex-col gap-2.5 rounded-2xl p-3.5 shadow-xl">
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2.5">
          <span
            className="h-8 w-8 shrink-0 rounded-xl border-2 border-white/25 shadow-inner"
            style={{ backgroundColor: currentAppearance.bodyColor }}
          />
          <div className="min-w-0">
            <div className="truncate font-display text-sm font-black text-white">
              {nicknameInput || defaultNickname}
            </div>
            <div className="text-[11px] font-semibold text-slate-400">
              {user ? 'Google 연동됨' : '게스트 플레이어'}
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={() => {
            soundEngine.playClick();
            onOpenWardrobe();
          }}
          className="flex shrink-0 items-center gap-1.5 rounded-xl bg-amber-400 px-3 py-2 text-xs font-black text-slate-950 shadow-sm transition-colors hover:bg-amber-300 whitespace-nowrap"
        >
          <Shirt className="h-3.5 w-3.5" />
          커스텀
        </button>
      </div>

      {/* Logged-In Personal Record Strip inside Lobby */}
      {user ? (
        <div className="rounded-xl border border-white/10 bg-slate-950/85 p-2.5">
          <div className="mb-1.5 flex items-center justify-between">
            <span className="text-[11px] font-bold text-slate-400">내 전적</span>
            <button
              type="button"
              onClick={() => {
                soundEngine.playClick();
                onOpenHistory();
              }}
              className="flex items-center gap-1 text-[11px] font-extrabold text-amber-400 hover:text-amber-300 whitespace-nowrap"
            >
              <Trophy className="h-3 w-3" />
              상세 전적
            </button>
          </div>
          <div className="grid grid-cols-3 gap-2 text-center">
            <div>
              <div className="font-mono-num text-sm font-black text-amber-400">
                {profile?.crowns ?? 0}
              </div>
              <div className="text-[10px] font-semibold text-slate-400">크라운</div>
            </div>
            <div>
              <div className="font-mono-num text-sm font-black text-white">
                {(profile?.totalScore ?? 0).toLocaleString()}
              </div>
              <div className="text-[10px] font-semibold text-slate-400">누적점수</div>
            </div>
            <div>
              <div className="font-mono-num text-sm font-black text-sky-300">
                {profile?.matchesPlayed ?? 0}
              </div>
              <div className="text-[10px] font-semibold text-slate-400">플레이</div>
            </div>
          </div>
        </div>
      ) : (
        <button
          type="button"
          disabled={!authReady || authLoading}
          onClick={() => {
            soundEngine.playClick();
            onSignIn();
          }}
          className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-white px-3 py-2 text-xs font-extrabold text-slate-900 transition-colors hover:bg-slate-100 disabled:opacity-50"
        >
          <LogIn className="h-3.5 w-3.5" />
          {authLoading ? '로그인 중...' : 'Google 로그인 · 전적 저장'}
        </button>
      )}
    </div>
  );

  // ============================================================================
  // VIEW A: CLEAN GAME TITLE ENTRY SCREEN (Before Creating/Joining a Room)
  // ============================================================================
  if (!isInLobbyView) {
    return (
      <div className="pointer-events-none fixed inset-x-0 bottom-5 z-20 flex flex-col items-center px-4">
        {/* Error Toasts */}
        {(roomError || authError) && (
          <div className="pointer-events-auto mb-3 flex w-full max-w-[680px] flex-col gap-2">
            {roomError && (
              <div className="flex items-center justify-between rounded-xl border border-rose-500/40 bg-slate-950/95 px-4 py-2.5 text-xs font-semibold text-rose-200 shadow-lg">
                <span>{roomError}</span>
                <button type="button" onClick={onClearError} className="ml-3 font-bold text-white">
                  닫기
                </button>
              </div>
            )}
            {authError && (
              <div className="flex items-center justify-between rounded-xl border border-amber-400/40 bg-slate-950/95 px-4 py-2.5 text-xs font-semibold text-amber-100 shadow-lg">
                <span>{authError}</span>
                {onClearAuthError && (
                  <button
                    type="button"
                    onClick={onClearAuthError}
                    className="ml-3 font-bold text-white"
                  >
                    닫기
                  </button>
                )}
              </div>
            )}
          </div>
        )}

        {/* Free-Roam Toggle */}
        <button
          type="button"
          onClick={() => {
            soundEngine.playClick();
            toggleCollapsed();
          }}
          className="hud-panel pointer-events-auto mb-2 flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-bold text-slate-100 transition-colors hover:text-amber-300"
        >
          {collapsed ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
          {collapsed ? '메뉴 열기' : '광장 자유 이동'}
        </button>

        {!collapsed && (
          <div className="hud-panel-strong pointer-events-auto w-full max-w-[720px] rounded-3xl border border-white/15 p-4 shadow-2xl sm:p-5">
            {isTeacher ? (
              <div className="flex flex-col gap-3.5">
                <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
                  <input
                    type="text"
                    maxLength={18}
                    value={nicknameInput}
                    onChange={(e) => {
                      userEditedNicknameRef.current = true;
                      setNicknameInput(e.target.value);
                    }}
                    placeholder="닉네임 (예: 의리T)"
                    className="h-12 flex-1 rounded-2xl border border-white/15 bg-slate-950/90 px-4 text-sm font-extrabold text-white placeholder-slate-500 outline-none focus:border-amber-400"
                  />

                  <button
                    type="button"
                    disabled={!connected || roomBusy}
                    onClick={() => {
                      soundEngine.playClick();
                      onCreateRoom(nicknameInput.trim() || '선생님', teacherDraftSettings);
                    }}
                    className="flex h-12 items-center justify-center gap-2 rounded-2xl bg-amber-400 px-7 font-display text-base font-black text-slate-950 shadow-[0_6px_24px_rgba(245,158,11,0.35)] transition-transform hover:bg-amber-300 active:scale-[0.98] disabled:opacity-50 whitespace-nowrap"
                  >
                    <DoorOpen className="h-5 w-5" />
                    {!connected ? '연결 중...' : roomBusy ? '방 생성 중...' : '방 만들기'}
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.playClick();
                      setInSoloLobby(true);
                    }}
                    className="flex h-12 items-center justify-center gap-2 rounded-2xl bg-emerald-400 px-5 font-display text-sm font-black text-slate-950 shadow-md transition-transform hover:bg-emerald-300 active:scale-[0.98] whitespace-nowrap"
                  >
                    <Gamepad2 className="h-4 w-4" />
                    싱글플레이
                  </button>
                </div>

                {/* Clean Quick Action Row */}
                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        soundEngine.playClick();
                        onOpenWardrobe();
                      }}
                      className="flex items-center gap-1.5 rounded-xl border border-white/15 bg-slate-900/90 px-3.5 py-2 text-xs font-extrabold text-slate-100 transition-colors hover:border-amber-400/60 hover:text-amber-300 whitespace-nowrap"
                    >
                      <Shirt className="h-3.5 w-3.5" />
                      캐릭터 커스텀
                    </button>

                    {user && (
                      <button
                        type="button"
                        onClick={() => {
                          soundEngine.playClick();
                          onOpenHistory();
                        }}
                        className="flex items-center gap-1.5 rounded-xl border border-amber-400/35 bg-amber-500/10 px-3.5 py-2 text-xs font-extrabold text-amber-300 transition-colors hover:bg-amber-500/20 whitespace-nowrap"
                      >
                        <Trophy className="h-3.5 w-3.5" />
                        내 전적 ({profile?.crowns ?? 0} 크라운)
                      </button>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.playClick();
                      onNavigatePortal('student');
                    }}
                    className="flex items-center gap-1.5 rounded-xl border border-sky-400/40 bg-sky-500/15 px-3.5 py-2 text-xs font-extrabold text-sky-200 transition-colors hover:bg-sky-500/25 hover:text-white whitespace-nowrap"
                  >
                    <Users className="h-3.5 w-3.5" />
                    학생으로 입장
                  </button>
                </div>
              </div>
            ) : (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const cleanCode = normalizeDigits(roomCodeInput);
                  if (cleanCode.length !== 6) return;
                  soundEngine.playClick();
                  onJoinRoom(cleanCode, nicknameInput.trim() || '학생');
                }}
                className="flex flex-col gap-3.5"
              >
                <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
                  <input
                    type="text"
                    required
                    maxLength={18}
                    value={nicknameInput}
                    onChange={(e) => {
                      userEditedNicknameRef.current = true;
                      setNicknameInput(e.target.value);
                    }}
                    placeholder="내 닉네임 (예: 김철수)"
                    className="h-12 flex-1 rounded-2xl border border-white/15 bg-slate-950/90 px-4 text-sm font-extrabold text-white placeholder-slate-500 outline-none focus:border-sky-400"
                  />

                  <input
                    type="text"
                    inputMode="numeric"
                    pattern="[0-9]*"
                    required
                    maxLength={6}
                    value={roomCodeInput}
                    onChange={(e) =>
                      setRoomCodeInput(normalizeDigits(e.target.value).slice(0, 6))
                    }
                    placeholder="숫자 6자리"
                    className="font-mono-num h-12 w-full rounded-2xl border border-white/15 bg-slate-950/90 px-4 text-center text-base font-black tracking-[0.22em] text-amber-400 placeholder-slate-500 outline-none focus:border-amber-400 sm:w-44"
                  />

                  <button
                    type="submit"
                    disabled={!connected || roomBusy || normalizeDigits(roomCodeInput).length !== 6}
                    className="flex h-12 items-center justify-center gap-2 rounded-2xl bg-sky-400 px-6 font-display text-base font-black text-slate-950 shadow-[0_6px_24px_rgba(56,189,248,0.35)] transition-transform hover:bg-sky-300 active:scale-[0.98] disabled:opacity-50 whitespace-nowrap"
                  >
                    <DoorOpen className="h-5 w-5" />
                    {roomBusy ? '입장 중...' : '방 입장'}
                  </button>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        soundEngine.playClick();
                        onOpenWardrobe();
                      }}
                      className="flex items-center gap-1.5 rounded-xl border border-white/15 bg-slate-900/90 px-3.5 py-2 text-xs font-extrabold text-slate-100 transition-colors hover:border-amber-400/60 hover:text-amber-300 whitespace-nowrap"
                    >
                      <Shirt className="h-3.5 w-3.5" />
                      캐릭터 커스텀
                    </button>

                    {user ? (
                      <button
                        type="button"
                        onClick={() => {
                          soundEngine.playClick();
                          onOpenHistory();
                        }}
                        className="flex items-center gap-1.5 rounded-xl border border-amber-400/35 bg-amber-500/10 px-3.5 py-2 text-xs font-extrabold text-amber-300 transition-colors hover:bg-amber-500/20 whitespace-nowrap"
                      >
                        <Trophy className="h-3.5 w-3.5" />
                        내 전적 ({profile?.crowns ?? 0} 크라운)
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={!authReady || authLoading}
                        onClick={() => {
                          soundEngine.playClick();
                          onSignIn();
                        }}
                        className="flex items-center gap-1.5 rounded-xl bg-white px-3.5 py-2 text-xs font-extrabold text-slate-900 transition-colors hover:bg-slate-100 disabled:opacity-50 whitespace-nowrap"
                      >
                        <LogIn className="h-3.5 w-3.5" />
                        {authLoading ? '로그인 중...' : 'Google 로그인'}
                      </button>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.playClick();
                      setInSoloLobby(true);
                    }}
                    className="flex items-center gap-1.5 rounded-xl border border-emerald-400/40 bg-emerald-500/15 px-3.5 py-2 text-xs font-extrabold text-emerald-200 transition-colors hover:bg-emerald-500/25 hover:text-white whitespace-nowrap"
                  >
                    <Gamepad2 className="h-3.5 w-3.5" />
                    싱글플레이
                  </button>
                </div>
              </form>
            )}
          </div>
        )}
      </div>
    );
  }

  // ============================================================================
  // VIEW B: 3D GAME LOBBY (Open Center 3D Plaza + Left Roster/Profile + Right Match Config)
  // ============================================================================
  return (
    <>
      {/* Top-Center Floating Compact Room Code Strip (ONLY Code + Copy Code + Copy Student Link) */}
      {isTeacher && room && (
        <div className="pointer-events-none fixed inset-x-0 top-[74px] z-20 flex justify-center px-4">
          <div className="hud-panel-strong pointer-events-auto flex flex-wrap items-center justify-center gap-2.5 rounded-2xl border border-amber-400/45 px-4 py-2 shadow-xl">
            <span className="font-mono-num text-2xl font-black tracking-[0.22em] text-amber-400">
              {room.roomCode}
            </span>
            <button
              type="button"
              onClick={handleCopyCode}
              className="flex items-center gap-1.5 rounded-xl bg-slate-800 px-3 py-1.5 text-xs font-extrabold text-slate-100 transition-colors hover:bg-slate-700 whitespace-nowrap"
            >
              {copiedCode ? (
                <>
                  <Check className="h-3.5 w-3.5 text-emerald-400" />
                  복사됨
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" />
                  코드 복사
                </>
              )}
            </button>
            <button
              type="button"
              onClick={handleCopyStudentLink}
              className="flex items-center gap-1.5 rounded-xl border border-sky-400/45 bg-sky-500/20 px-3 py-1.5 text-xs font-extrabold text-sky-200 transition-colors hover:bg-sky-500/30 hover:text-white whitespace-nowrap"
            >
              {copiedLink ? (
                <>
                  <Check className="h-3.5 w-3.5 text-emerald-400" />
                  복사됨
                </>
              ) : (
                <>
                  <Link2 className="h-3.5 w-3.5" />
                  학생 링크 복사
                </>
              )}
            </button>
          </div>
        </div>
      )}

      {/* Room Error Toast in Lobby */}
      {roomError && (
        <div className="pointer-events-auto fixed left-1/2 top-36 z-30 flex -translate-x-1/2 items-center gap-3 rounded-xl border border-rose-500/40 bg-slate-950/95 px-4 py-2 text-xs font-semibold text-rose-200 shadow-lg">
          <span>{roomError}</span>
          <button type="button" onClick={onClearError} className="font-bold text-white">
            닫기
          </button>
        </div>
      )}

      {/* Center-Bottom Free-Roam Toggle */}
      <div className="pointer-events-none fixed inset-x-0 bottom-4 z-20 flex justify-center">
        <button
          type="button"
          onClick={() => {
            soundEngine.playClick();
            toggleCollapsed();
          }}
          className="hud-panel pointer-events-auto flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-extrabold text-slate-100 shadow-lg transition-colors hover:text-amber-300"
        >
          {collapsed ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
          {collapsed ? '로비 창 열기' : 'UI 숨기고 광장 뛰어놀기'}
        </button>
      </div>

      {/* Main Lobby Sidebars (Open 3D Viewport in the Center!) */}
      {!collapsed && (
        <div className="pointer-events-none fixed inset-x-0 bottom-14 top-[134px] z-20 flex flex-col justify-between gap-3 px-4 lg:flex-row lg:items-stretch lg:px-5">
          {/* LEFT COLUMN: Profile/Customize/Stats + Waiting Roster */}
          <div className="custom-scroll pointer-events-auto flex max-h-[34vh] w-full flex-col gap-3 overflow-y-auto lg:max-h-full lg:w-[300px]">
            {renderMyLobbyProfileCard()}

            {/* Waiting Roster (Room Mode) OR Nickname/Bot Info (Solo Lobby) */}
            {room ? (
              <div className="hud-panel-strong flex flex-1 flex-col rounded-2xl p-3.5 shadow-xl">
                <div className="mb-2 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-xs font-extrabold text-white">
                    <Users className="h-4 w-4 text-sky-400" />
                    대기자 목록
                  </div>
                  <span className="font-mono-num text-xs font-black text-amber-400">
                    {room.members.length}명
                  </span>
                </div>

                {/* Quick Team Shuffle for Teacher in Team Mode */}
                {isTeacher && room.settings.mode === 'team_cumulative' && (
                  <div className="mb-2 flex items-center justify-between gap-2 rounded-xl border border-sky-400/25 bg-sky-950/40 px-2.5 py-1.5">
                    <span className="text-[11px] font-bold text-sky-200">
                      {teamsShuffledToast ? '팀 섞기 완료!' : `${room.settings.teamCount}팀 랜덤`}
                    </span>
                    <button
                      type="button"
                      onClick={handleShuffleTeamsClick}
                      className="flex items-center gap-1 rounded-lg bg-sky-500/25 px-2 py-1 text-[11px] font-extrabold text-sky-100 hover:bg-sky-500/40 whitespace-nowrap"
                    >
                      <Shuffle className="h-3 w-3" />
                      팀 섞기
                    </button>
                  </div>
                )}

                {/* Disconnected Students Kick Bar for Teacher */}
                {isTeacher && disconnectedStudents.length > 0 && (
                  <div className="mb-2 flex items-center justify-between gap-2 rounded-xl border border-rose-500/40 bg-rose-950/50 px-2.5 py-1.5">
                    <span className="flex items-center gap-1 text-[11px] font-bold text-rose-200">
                      <WifiOff className="h-3 w-3 text-rose-400" />
                      끊김 {disconnectedStudents.length}명
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        soundEngine.playClick();
                        onKickDisconnected();
                      }}
                      className="rounded-lg bg-rose-500 px-2 py-1 text-[11px] font-extrabold text-white hover:bg-rose-400 whitespace-nowrap"
                    >
                      모두 내보내기
                    </button>
                  </div>
                )}

                {/* Student Nickname Editor */}
                {!isTeacher && (
                  <form onSubmit={handleApplyNickname} className="mb-2 flex items-center gap-1.5">
                    <input
                      type="text"
                      maxLength={18}
                      value={nicknameInput}
                      onChange={(e) => setNicknameInput(e.target.value)}
                      placeholder="닉네임 변경"
                      className="min-w-0 flex-1 rounded-xl border border-white/15 bg-slate-950 px-2.5 py-1.5 text-xs font-bold text-white outline-none focus:border-sky-400"
                    />
                    <button
                      type="submit"
                      className="rounded-xl bg-sky-500 px-2.5 py-1.5 text-xs font-black text-slate-950 hover:bg-sky-400 whitespace-nowrap"
                    >
                      {nicknameSaved ? '저장됨' : '변경'}
                    </button>
                  </form>
                )}

                <div className="custom-scroll flex flex-1 flex-col gap-1.5 overflow-y-auto pr-0.5">
                  {room.members.map((m) => {
                    const isSelf = m.clientId === myClientId;
                    const isDisconnected = m.role === 'student' && !m.connected;
                    const memberTeam =
                      room.settings.mode === 'team_cumulative' &&
                      m.teamId !== null &&
                      TEAMS[m.teamId]
                        ? TEAMS[m.teamId]
                        : null;
                    return (
                      <div
                        key={m.clientId}
                        className={`flex items-center justify-between rounded-xl border px-2.5 py-1.5 text-xs ${
                          isDisconnected
                            ? 'border-rose-500/40 bg-rose-950/35'
                            : isSelf
                              ? 'border-amber-400/40 bg-amber-500/10'
                              : 'border-white/8 bg-slate-950/80'
                        }`}
                      >
                        <div className="flex min-w-0 items-center gap-2">
                          <span
                            className="h-3 w-3 shrink-0 rounded-sm border border-white/25"
                            style={{ backgroundColor: m.appearance.bodyColor }}
                          />
                          <span
                            className={`truncate font-bold ${
                              isDisconnected ? 'text-rose-200' : 'text-white'
                            }`}
                          >
                            {m.nickname}
                            {isSelf ? ' (나)' : ''}
                          </span>
                          {memberTeam && (
                            <span
                              className="shrink-0 rounded px-1.5 py-0.5 text-[10px] font-black text-slate-950"
                              style={{ backgroundColor: memberTeam.hex }}
                            >
                              {memberTeam.name.replace(' 팀', '')}
                            </span>
                          )}
                          {isDisconnected ? (
                            <WifiOff className="h-3 w-3 shrink-0 text-rose-400" />
                          ) : (
                            <span className="shrink-0 text-[10px] font-bold text-slate-400">
                              {m.role === 'teacher' ? '방장' : ''}
                            </span>
                          )}
                        </div>
                        {isTeacher && !isSelf && m.role === 'student' && (
                          <button
                            type="button"
                            title="내보내기"
                            onClick={() => {
                              soundEngine.playClick();
                              onKickMember(m.clientId);
                            }}
                            className="ml-1 flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-slate-400 transition-colors hover:bg-rose-500/25 hover:text-rose-300"
                          >
                            <UserMinus className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    );
                  })}
                  {isTeacher && studentCount === 0 && (
                    <p className="py-3 text-center text-[11px] font-medium text-slate-400">
                      입장 대기 중...
                    </p>
                  )}
                </div>
              </div>
            ) : (
              /* Solo Lobby Left Info Card */
              <div className="hud-panel-strong flex flex-col gap-2.5 rounded-2xl p-3.5 shadow-xl">
                <div className="flex items-center justify-between">
                  <span className="font-display text-xs font-black text-emerald-400">
                    싱글플레이 로비
                  </span>
                  <span className="font-mono-num text-[11px] font-bold text-slate-300">
                    AI 15명 매칭
                  </span>
                </div>
                <label className="flex flex-col gap-1">
                  <span className="text-[11px] font-bold text-slate-400">플레이어 닉네임</span>
                  <input
                    type="text"
                    maxLength={18}
                    value={nicknameInput}
                    onChange={(e) => setNicknameInput(e.target.value)}
                    placeholder="닉네임"
                    className="rounded-xl border border-white/15 bg-slate-950 px-3 py-2 text-xs font-bold text-white outline-none focus:border-emerald-400"
                  />
                </label>
              </div>
            )}
          </div>

          {/* RIGHT COLUMN: Game Mode / Rounds / Stage Controls + Giant PLAY Button */}
          <div className="custom-scroll pointer-events-auto flex max-h-[38vh] w-full flex-col gap-3 overflow-y-auto lg:max-h-full lg:w-[356px]">
            {room && !isTeacher ? (
              /* Student Waiting Lobby Right Card */
              <div className="hud-panel-strong flex flex-col gap-3 rounded-2xl p-4 shadow-xl">
                <div className="flex items-center justify-between border-b border-white/10 pb-2.5">
                  <span className="font-display text-sm font-black text-white">매치 정보</span>
                  <span className="font-mono-num text-xs font-black text-sky-300">
                    방 {room.roomCode}
                  </span>
                </div>

                <div className="flex flex-col gap-2 rounded-xl border border-white/10 bg-slate-950/85 p-3 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="text-slate-400">게임모드</span>
                    <span className="font-display font-black text-amber-300">
                      {getGameModeLabel(room.settings.mode)}
                      {room.settings.mode === 'team_cumulative'
                        ? ` (${room.settings.teamCount}팀)`
                        : room.settings.mode === 'quiz_relay'
                          ? ' (10문제)'
                          : ''}
                    </span>
                  </div>
                  {room.settings.mode === 'quiz_relay' ? (
                    <>
                      <div className="flex items-center justify-between">
                        <span className="text-slate-400">아이템전</span>
                        <span
                          className={`font-bold ${
                            room.settings.quizItemsEnabled !== false
                              ? 'text-amber-300'
                              : 'text-slate-300'
                          }`}
                        >
                          {room.settings.quizItemsEnabled !== false ? 'ON (아이템 등장)' : 'OFF (순수 대결)'}
                        </span>
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="text-slate-400">문제당 제한시간</span>
                        <span className="font-mono-num font-bold text-cyan-300">
                          {room.settings.quizTimeLimitSec || 45}초
                        </span>
                      </div>
                    </>
                  ) : (
                    <>
                      <div className="flex items-center justify-between">
                        <span className="text-slate-400">라운드 수</span>
                        <span className="font-mono-num font-bold text-white">
                          {room.settings.roundCount === 1
                            ? '단판'
                            : `${room.settings.roundCount}라운드`}
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="shrink-0 text-slate-400">스테이지</span>
                        <span className="truncate font-bold text-slate-200">
                          {room.settings.stagePickMode === 'manual'
                            ? room.settings.selectedStages
                                .slice(0, room.settings.roundCount)
                                .map((id) => STAGE_MAP[id]?.name)
                                .join(', ')
                            : '랜덤'}
                        </span>
                      </div>
                    </>
                  )}
                </div>

                <div className="rounded-xl border border-sky-400/25 bg-sky-500/10 px-3 py-2.5 text-center text-xs font-bold text-sky-200">
                  방장이 게임 시작을 누르면 곧바로 출발합니다
                </div>

                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playClick();
                    onLeaveRoom();
                  }}
                  className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-slate-900 py-2.5 text-xs font-bold text-slate-300 transition-colors hover:border-rose-400/50 hover:text-rose-300"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  방 나가기
                </button>
              </div>
            ) : (
              /* Teacher Room Lobby OR Solo Lobby Settings + Giant Start Button */
              <div className="hud-panel-strong flex flex-col gap-3 rounded-2xl p-4 shadow-xl">
                <div className="flex items-center justify-between border-b border-white/10 pb-2">
                  <div className="flex items-center gap-1.5">
                    <Crown className="h-4 w-4 text-amber-400" />
                    <span className="font-display text-sm font-black text-white">게임 설정</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.playClick();
                      if (room) onLeaveRoom();
                      else setInSoloLobby(false);
                    }}
                    className="text-xs font-bold text-slate-400 transition-colors hover:text-rose-300"
                  >
                    {room ? '방 닫기' : '돌아가기'}
                  </button>
                </div>

                <MatchSettingsControls
                  config={room ? room.settings : soloConfig}
                  onChangeConfig={room ? handleRoomMatchConfigChange : onChangeSoloConfig}
                  onShuffleTeams={room ? handleShuffleTeamsClick : undefined}
                />

                {/* Teacher Host Quick Toggles */}
                {room && isTeacher && (
                  <div className="flex items-center justify-between gap-2 border-t border-white/10 pt-2.5">
                    <div className="flex items-center gap-1 rounded-xl border border-white/10 bg-slate-950 p-1">
                      <button
                        type="button"
                        onClick={() => handleTeacherModeChange('spectator')}
                        className={`rounded-lg px-2.5 py-1 text-[11px] font-extrabold transition-colors whitespace-nowrap ${
                          room.settings.teacherMode === 'spectator'
                            ? 'bg-sky-500 text-slate-950'
                            : 'text-slate-400 hover:text-white'
                        }`}
                      >
                        교사 관전
                      </button>
                      <button
                        type="button"
                        onClick={() => handleTeacherModeChange('player')}
                        className={`rounded-lg px-2.5 py-1 text-[11px] font-extrabold transition-colors whitespace-nowrap ${
                          room.settings.teacherMode === 'player'
                            ? 'bg-emerald-500 text-slate-950'
                            : 'text-slate-400 hover:text-white'
                        }`}
                      >
                        교사 참여
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={handleFillBotsToggle}
                      className={`rounded-xl border px-2.5 py-1.5 text-[11px] font-bold transition-colors whitespace-nowrap ${
                        room.settings.fillWithBots
                          ? 'border-emerald-400/50 bg-emerald-500/15 text-emerald-300'
                          : 'border-white/15 bg-slate-950 text-slate-400 hover:text-white'
                      }`}
                    >
                      AI 봇 {room.settings.fillWithBots ? 'ON' : 'OFF'}
                    </button>
                  </div>
                )}

                {/* Giant Arcade PLAY Button */}
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playClick();
                    if (room) {
                      onStartGame();
                    } else {
                      onStartSoloMatch(
                        nicknameInput.trim() || defaultNickname || '플레이어',
                        soloConfig
                      );
                    }
                  }}
                  className={`flex h-13 w-full items-center justify-center gap-2 rounded-2xl font-display text-base font-black text-slate-950 shadow-xl transition-transform active:scale-[0.98] ${
                    room
                      ? 'bg-amber-400 shadow-[0_8px_24px_rgba(245,158,11,0.35)] hover:bg-amber-300'
                      : 'bg-emerald-400 shadow-[0_8px_24px_rgba(52,211,153,0.35)] hover:bg-emerald-300'
                  }`}
                >
                  <Play className="h-5 w-5 fill-slate-950" />
                  게임 시작
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
};
