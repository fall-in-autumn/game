import React, { useEffect, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  DoorOpen,
  Eye,
  Gamepad2,
  GraduationCap,
  Link2,
  LogIn,
  LogOut,
  Play,
  Shirt,
  Shuffle,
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
import { MatchConfig, STAGE_MAP, TEAMS } from '../game/types';
import { MatchSettingsControls } from './MatchSettingsControls';

interface ClassroomPanelProps {
  portal: 'teacher' | 'student';
  initialRoomCode?: string;
  room: RoomSnapshot | null;
  myClientId: string | null;
  connected: boolean;
  roomError: string | null;
  authError?: string | null;
  collapsed?: boolean;
  onToggleCollapsed?: () => void;
  defaultNickname: string;
  user: { displayName?: string | null; email?: string | null } | null;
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
  roomError,
  authError,
  collapsed: controlledCollapsed,
  onToggleCollapsed,
  defaultNickname,
  user,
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
  const PUBLIC_URL_STORAGE_KEY = 'tumble_royale_public_url_v1';
  const [customDeployUrl, setCustomDeployUrl] = useState<string>(() => {
    try {
      return localStorage.getItem(PUBLIC_URL_STORAGE_KEY) || '';
    } catch {
      return '';
    }
  });
  const [showUrlEditor, setShowUrlEditor] = useState(false);

  const normalizeDigits = (val: string) =>
    val
      .replace(/[０-９]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) - 0xfee0))
      .replace(/[^0-9]/g, '');

  const [landingTab, setLandingTab] = useState<'classroom' | 'solo'>('classroom');
  const [nicknameInput, setNicknameInput] = useState(defaultNickname);
  const [roomCodeInput, setRoomCodeInput] = useState(
    normalizeDigits(initialRoomCode).slice(0, 6)
  );
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [nicknameSaved, setNicknameSaved] = useState(false);
  const [teamsShuffledToast, setTeamsShuffledToast] = useState(false);

  useEffect(() => {
    setNicknameInput(defaultNickname);
  }, [defaultNickname]);

  useEffect(() => {
    if (initialRoomCode && !room) {
      setRoomCodeInput(normalizeDigits(initialRoomCode).slice(0, 6));
    }
  }, [initialRoomCode, room]);

  const currentHost = window.location.hostname.toLowerCase();
  const isPrivatePreviewHost =
    currentHost.startsWith('ais-dev-') ||
    currentHost === 'localhost' ||
    currentHost === '127.0.0.1';

  const normalizeBaseUrl = (rawUrl: string): string | null => {
    const trimmed = rawUrl.trim();
    if (!trimmed) return null;
    try {
      const withProto = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
      const u = new URL(withProto);
      const cleanedPath = u.pathname
        .replace(/\/index\.html$/i, '/')
        .replace(/\/(student|teacher|join(\/[^/]*)?)\/?$/i, '/');
      const finalPath = cleanedPath.endsWith('/') ? cleanedPath : `${cleanedPath}/`;
      return `${u.origin}${finalPath}`;
    } catch {
      return null;
    }
  };

  const detectedBaseUrl = (() => {
    const cleanBasePath = window.location.pathname
      .replace(/\/index\.html$/i, '/')
      .replace(/\/(student|teacher|join(\/[^/]*)?)\/?$/i, '/');
    const normalizedBasePath = cleanBasePath.endsWith('/')
      ? cleanBasePath
      : `${cleanBasePath}/`;
    return `${window.location.origin}${normalizedBasePath}`;
  })();

  const effectiveBaseUrl = normalizeBaseUrl(customDeployUrl) || detectedBaseUrl;
  const studentJoinUrl = room
    ? `${effectiveBaseUrl}?role=student&code=${room.roomCode}`
    : `${effectiveBaseUrl}?role=student`;
  const effectiveIsPrivatePreview = (() => {
    try {
      const h = new URL(effectiveBaseUrl).hostname.toLowerCase();
      return h.startsWith('ais-dev-') || h === 'localhost' || h === '127.0.0.1';
    } catch {
      return isPrivatePreviewHost;
    }
  })();

  const copyTextSafely = async (text: string): Promise<boolean> => {
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(text);
        return true;
      }
    } catch {
      // Fallback below for iframe / restricted browser contexts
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

  const handleCustomDeployUrlChange = (val: string) => {
    setCustomDeployUrl(val);
    try {
      if (val.trim()) localStorage.setItem(PUBLIC_URL_STORAGE_KEY, val.trim());
      else localStorage.removeItem(PUBLIC_URL_STORAGE_KEY);
    } catch {
      // Ignore storage errors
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

  const activeSettings: RoomMatchSettings = room ? room.settings : teacherDraftSettings;

  const handleMatchConfigChange = (nextMatch: MatchConfig) => {
    const merged: RoomMatchSettings = {
      ...activeSettings,
      ...nextMatch,
    };
    if (room) {
      onUpdateSettings(merged);
    } else {
      onChangeTeacherDraft(merged);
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

  const isTeacher = portal === 'teacher';
  const studentCount = room
    ? room.members.filter((m) => m.role === 'student').length
    : 0;
  const disconnectedStudents = room
    ? room.members.filter((m) => m.role === 'student' && !m.connected)
    : [];

  const handleShuffleTeamsClick = () => {
    soundEngine.playClick();
    onShuffleTeams();
    setTeamsShuffledToast(true);
    window.setTimeout(() => setTeamsShuffledToast(false), 1400);
  };

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-4 z-20 flex flex-col items-center px-3">
      {/* Collapse Toggle */}
      <button
        type="button"
        onClick={() => {
          soundEngine.playClick();
          toggleCollapsed();
        }}
        className="hud-panel pointer-events-auto mb-1.5 flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-bold text-slate-100 transition-colors hover:text-amber-300"
      >
        {collapsed ? (
          <>
            <ChevronUp className="h-3.5 w-3.5" />
            {isTeacher ? (room ? '교사 대기실 열기' : '방 만들기 열기') : room ? '학생 대기실 열기' : '학생 입장 창 열기'}
          </>
        ) : (
          <>
            <ChevronDown className="h-3.5 w-3.5" />
            {room ? '창 접고 광장에서 뛰어다니기' : '창 접고 광장 미리 놀기'}
          </>
        )}
      </button>

      <div
        className={`hud-panel-strong pointer-events-auto w-full max-w-[980px] rounded-2xl shadow-2xl transition-transform duration-200 ${
          collapsed ? 'translate-y-[120%] pointer-events-none' : 'translate-y-0'
        }`}
      >
        <div className="custom-scroll max-h-[74vh] overflow-y-auto p-4 sm:p-5">
          {/* Room Error Banner */}
          {roomError && (
            <div className="mb-3 flex items-center justify-between rounded-xl border border-rose-500/40 bg-rose-950/60 px-3.5 py-2 text-xs font-semibold text-rose-200">
              <span>{roomError}</span>
              <button
                type="button"
                onClick={onClearError}
                className="ml-3 shrink-0 text-white hover:text-amber-300"
              >
                닫기
              </button>
            </div>
          )}

          {/* Auth Error Banner */}
          {authError && (
            <div className="mb-3 flex items-center justify-between rounded-xl border border-amber-400/40 bg-amber-950/60 px-3.5 py-2 text-xs font-semibold text-amber-100">
              <span className="leading-relaxed">{authError}</span>
              {onClearAuthError && (
                <button
                  type="button"
                  onClick={onClearAuthError}
                  className="ml-3 shrink-0 text-white hover:text-amber-300"
                >
                  닫기
                </button>
              )}
            </div>
          )}

          {/* LANDING MODE SWITCHER (Classroom Room vs Single-Player AI Match) */}
          {!room && (
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3">
              <div className="flex items-center gap-1 rounded-xl border border-white/10 bg-slate-950 p-1">
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playClick();
                    setLandingTab('classroom');
                  }}
                  className={`flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-extrabold transition-colors whitespace-nowrap ${
                    landingTab === 'classroom'
                      ? isTeacher
                        ? 'bg-amber-500 text-slate-950'
                        : 'bg-sky-500 text-slate-950'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  {isTeacher ? (
                    <>
                      <GraduationCap className="h-3.5 w-3.5" />
                      교실 방 만들기
                    </>
                  ) : (
                    <>
                      <DoorOpen className="h-3.5 w-3.5" />
                      교실 방 입장
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playClick();
                    setLandingTab('solo');
                  }}
                  className={`flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-extrabold transition-colors whitespace-nowrap ${
                    landingTab === 'solo'
                      ? 'bg-emerald-500 text-slate-950'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  <Gamepad2 className="h-3.5 w-3.5" />
                  싱글플레이 (AI 대전)
                </button>
              </div>

              <span className="text-[11px] font-semibold text-slate-400">
                {landingTab === 'solo'
                  ? '방 생성 없이 AI 러너 15명과 바로 플레이!'
                  : isTeacher
                  ? '실시간 교실 멀티플레이 · 텀블 로얄 by 의리T'
                  : '선생님이 만든 방에 6자리 숫자 코드로 입장'}
              </span>
            </div>
          )}

          {/* CASE 0: SINGLE-PLAYER MODE (Available to both Teacher & Student before joining a room) */}
          {!room && landingTab === 'solo' && (
            <div className="flex flex-col gap-4">
              <div className="flex flex-wrap items-end justify-between gap-3 border-b border-white/10 pb-3.5">
                <div>
                  <div className="flex items-center gap-2 text-xs font-bold text-emerald-400">
                    <Gamepad2 className="h-4 w-4" />
                    <span>싱글플레이 모드 · 텀블 로얄 by 의리T</span>
                  </div>
                  <h2 className="mt-1 font-display text-xl font-black text-white">
                    혼자서 바로 시작하기
                  </h2>
                  <p className="mt-0.5 text-xs text-slate-300">
                    개인 탈락전, 개인 누적 점수전, 팀 누적 점수전(2~8팀) 중 원하는 규칙을 골라 AI 15명과 바로 대결하세요.
                  </p>
                </div>

                <div className="flex flex-wrap items-end gap-2.5">
                  <label className="flex flex-col gap-1">
                    <span className="text-[11px] font-bold text-slate-400">내 닉네임</span>
                    <input
                      type="text"
                      maxLength={18}
                      value={nicknameInput}
                      onChange={(e) => setNicknameInput(e.target.value)}
                      placeholder="플레이어"
                      className="w-40 rounded-xl border border-white/15 bg-slate-950 px-3 py-2.5 text-xs font-bold text-white outline-none focus:border-emerald-400"
                    />
                  </label>

                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.playClick();
                      onStartSoloMatch(
                        nicknameInput.trim() || defaultNickname || '플레이어',
                        soloConfig
                      );
                    }}
                    className="flex h-[42px] items-center gap-2 rounded-xl bg-emerald-500 px-6 font-display text-sm font-black text-slate-950 shadow-lg transition-colors hover:bg-emerald-400 whitespace-nowrap"
                  >
                    <Play className="h-4 w-4 fill-slate-950" />
                    싱글플레이 시작
                  </button>
                </div>
              </div>

              <MatchSettingsControls
                config={soloConfig}
                onChangeConfig={onChangeSoloConfig}
              />

              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-3 text-xs text-slate-400">
                <span>Google 계정 로그인 시 싱글플레이 우승·점수 기록도 리더보드에 저장됩니다.</span>
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playClick();
                    onOpenWardrobe();
                  }}
                  className="flex items-center gap-1 font-bold text-slate-200 transition-colors hover:text-amber-300"
                >
                  <Shirt className="h-3.5 w-3.5" />
                  캐릭터 꾸미기
                </button>
              </div>
            </div>
          )}

          {/* CASE 1: TEACHER INITIAL SCREEN (CREATE ROOM FIRST) */}
          {isTeacher && !room && landingTab === 'classroom' && (
            <div className="flex flex-col gap-4">
              <div className="flex flex-wrap items-end justify-between gap-3 border-b border-white/10 pb-3.5">
                <div>
                  <div className="flex items-center gap-2 text-xs font-bold text-amber-400">
                    <GraduationCap className="h-4 w-4" />
                    <span>교사 전용 · 텀블 로얄 by 의리T</span>
                  </div>
                  <h2 className="mt-1 font-display text-xl font-black text-white">
                    게임방 만들기
                  </h2>
                  <p className="mt-0.5 text-xs text-slate-300">
                    방을 만들어야 교실 멀티플레이를 시작할 수 있습니다. 방 생성 후 팀 섞기·참여/관전 전환·학생 초대가 가능합니다.
                  </p>
                </div>

                <div className="flex flex-wrap items-end gap-2.5">
                  <label className="flex flex-col gap-1">
                    <span className="text-[11px] font-bold text-slate-400">교사 닉네임</span>
                    <input
                      type="text"
                      maxLength={18}
                      value={nicknameInput}
                      onChange={(e) => setNicknameInput(e.target.value)}
                      placeholder="선생님"
                      className="w-44 rounded-xl border border-white/15 bg-slate-950 px-3 py-2.5 text-xs font-bold text-white outline-none focus:border-amber-400"
                    />
                  </label>

                  <button
                    type="button"
                    disabled={!connected}
                    onClick={() => {
                      soundEngine.playClick();
                      onCreateRoom(
                        nicknameInput.trim() || '선생님',
                        teacherDraftSettings
                      );
                    }}
                    className="flex h-[42px] items-center gap-2 rounded-xl bg-amber-500 px-6 font-display text-sm font-black text-slate-950 shadow-lg transition-colors hover:bg-amber-400 disabled:opacity-50 whitespace-nowrap"
                  >
                    <DoorOpen className="h-4 w-4" />
                    {connected ? '방 만들기' : '서버 연결 중...'}
                  </button>
                </div>
              </div>

              <MatchSettingsControls
                config={teacherDraftSettings}
                onChangeConfig={handleMatchConfigChange}
              />

              {/* Prominent Student Entry Switcher */}
              <div className="flex flex-wrap items-center justify-between gap-2.5 border-t border-white/10 pt-3 text-xs text-slate-300">
                <span>
                  학생이라면 방 코드를 입력해 바로 대기 광장에 입장하세요.
                </span>
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playClick();
                    onNavigatePortal('student');
                  }}
                  className="flex items-center gap-1.5 rounded-xl border border-sky-400/50 bg-sky-500/20 px-4 py-2 text-xs font-extrabold text-sky-200 transition-colors hover:bg-sky-500/30 hover:text-white whitespace-nowrap"
                >
                  <Users className="h-3.5 w-3.5" />
                  학생으로 입장하기 →
                </button>
              </div>
            </div>
          )}

          {/* CASE 2: TEACHER IN WAITING ROOM (AFTER CREATING ROOM) */}
          {isTeacher && room && (
            <div className="flex flex-col gap-4">
              {/* Top Header: Room Code + Student Link + Post-Create Spectator/Player Toggle + Start CTA */}
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-3.5">
                <div className="flex flex-wrap items-center gap-3">
                  {/* Random 6-Digit Numeric Room Code + Copy Code / Student Link */}
                  <div className="rounded-xl border border-amber-400/40 bg-slate-950 px-4 py-2">
                    <span className="block text-[10px] font-bold text-slate-400">
                      학생 입장 숫자 코드 (6자리) · /?role=student
                    </span>
                    <div className="mt-0.5 flex flex-wrap items-center gap-2">
                      <span className="font-mono-num text-2xl font-black tracking-[0.22em] text-amber-400">
                        {room.roomCode}
                      </span>
                      <button
                        type="button"
                        onClick={handleCopyCode}
                        className="flex items-center gap-1 rounded-lg bg-slate-800 px-2.5 py-1 text-[11px] font-bold text-slate-200 transition-colors hover:bg-slate-700 hover:text-white whitespace-nowrap"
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
                        className="flex items-center gap-1 rounded-lg bg-sky-500/20 border border-sky-400/40 px-2.5 py-1 text-[11px] font-bold text-sky-200 transition-colors hover:bg-sky-500/30 whitespace-nowrap"
                      >
                        {copiedLink ? (
                          <>
                            <Check className="h-3.5 w-3.5 text-emerald-400" />
                            링크 복사됨
                          </>
                        ) : (
                          <>
                            <Link2 className="h-3.5 w-3.5" />
                            학생 링크 복사
                          </>
                        )}
                      </button>
                    </div>
                    <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[11px]">
                      <span className="max-w-[300px] truncate font-mono-num text-slate-400" title={studentJoinUrl}>
                        {studentJoinUrl}
                      </span>
                      <button
                        type="button"
                        onClick={() => setShowUrlEditor((v) => !v)}
                        className="font-bold text-sky-400 hover:text-sky-300 whitespace-nowrap"
                      >
                        {showUrlEditor ? '닫기' : '배포 주소 설정'}
                      </button>
                    </div>
                    {(effectiveIsPrivatePreview || showUrlEditor) && (
                      <div className="mt-2 rounded-lg border border-amber-400/35 bg-amber-950/50 p-2 text-[11px] text-amber-100">
                        {effectiveIsPrivatePreview && (
                          <p className="mb-1.5 leading-snug">
                            현재 주소(<strong className="text-amber-300">{currentHost}</strong>)는 교사 전용 미리보기라 학생이 접속하면 404/접근차단이 발생합니다. Netlify·GitHub Pages 등 <strong>배포된 공개 주소</strong>에서 열거나 아래에 입력해 주세요.
                          </p>
                        )}
                        <input
                          type="url"
                          value={customDeployUrl}
                          onChange={(e) => handleCustomDeployUrlChange(e.target.value)}
                          placeholder="예: https://내사이트.netlify.app 또는 https://아이디.github.io/저장소/"
                          className="w-full rounded-lg border border-white/15 bg-slate-950 px-2.5 py-1.5 text-[11px] text-white outline-none focus:border-amber-400"
                        />
                      </div>
                    )}
                  </div>

                  {/* Post-Creation Teacher Mode Toggle (Spectator / Player) */}
                  <div className="flex flex-col gap-1">
                    <span className="text-[11px] font-bold text-slate-300">
                      교사 참여 여부 변경
                    </span>
                    <div className="flex items-center gap-1 rounded-xl border border-white/10 bg-slate-950 p-1">
                      <button
                        type="button"
                        onClick={() => handleTeacherModeChange('spectator')}
                        className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-extrabold transition-colors whitespace-nowrap ${
                          room.settings.teacherMode === 'spectator'
                            ? 'bg-sky-500 text-slate-950'
                            : 'text-slate-400 hover:text-white'
                        }`}
                      >
                        <Eye className="h-3.5 w-3.5" />
                        관전 모드
                      </button>
                      <button
                        type="button"
                        onClick={() => handleTeacherModeChange('player')}
                        className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-extrabold transition-colors whitespace-nowrap ${
                          room.settings.teacherMode === 'player'
                            ? 'bg-emerald-500 text-slate-950'
                            : 'text-slate-400 hover:text-white'
                        }`}
                      >
                        <Gamepad2 className="h-3.5 w-3.5" />
                        참여 모드
                      </button>
                    </div>
                  </div>

                  {/* Fill Bots Toggle */}
                  <div className="flex flex-col gap-1">
                    <span className="text-[11px] font-bold text-slate-400">빈 자리</span>
                    <button
                      type="button"
                      onClick={handleFillBotsToggle}
                      className={`rounded-xl border px-3 py-2 text-xs font-bold transition-colors whitespace-nowrap ${
                        room.settings.fillWithBots
                          ? 'border-emerald-400/50 bg-emerald-500/15 text-emerald-300'
                          : 'border-white/15 bg-slate-950 text-slate-400 hover:text-white'
                      }`}
                    >
                      AI 봇 채우기 {room.settings.fillWithBots ? 'ON' : 'OFF'}
                    </button>
                  </div>
                </div>

                {/* Primary Actions */}
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.playClick();
                      onLeaveRoom();
                    }}
                    className="rounded-xl border border-white/15 px-3.5 py-2.5 text-xs font-bold text-slate-300 transition-colors hover:border-rose-400/50 hover:text-rose-300 whitespace-nowrap"
                  >
                    방 닫기
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.playClick();
                      onStartGame();
                    }}
                    className="flex items-center gap-2 rounded-xl bg-amber-500 px-6 py-2.5 font-display text-sm font-black text-slate-950 shadow-lg transition-colors hover:bg-amber-400 whitespace-nowrap"
                  >
                    <Play className="h-4 w-4 fill-slate-950" />
                    게임 시작
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-sky-400/25 bg-sky-950/40 px-3.5 py-2 text-xs text-sky-100">
                <span>
                  대기 광장 자유 이동 ON · 게임 시작 전까지 <strong className="text-amber-300">WASD · Space · Shift</strong>로 친구들과 함께 뛰어놀 수 있어요!
                </span>
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playClick();
                    toggleCollapsed();
                  }}
                  className="font-bold text-amber-300 hover:text-amber-200 whitespace-nowrap"
                >
                  창 접고 광장 즐기기 →
                </button>
              </div>

              {/* Body: Left Match Settings + Right Live Waiting Roster */}
              <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
                <div className="lg:col-span-8">
                  <MatchSettingsControls
                    config={room.settings}
                    onChangeConfig={handleMatchConfigChange}
                    onShuffleTeams={handleShuffleTeamsClick}
                    compact
                  />
                </div>

                {/* Waiting Roster */}
                <div className="flex flex-col rounded-xl border border-white/10 bg-slate-950/80 p-3 lg:col-span-4">
                  <div className="mb-2 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-white">
                      <Users className="h-4 w-4 text-sky-400" />
                      대기자 목록
                    </div>
                    <span className="font-mono-num text-xs font-bold text-amber-400">
                      학생 {studentCount}명 · 총 {room.members.length}명
                    </span>
                  </div>

                  {/* Quick Team Shuffle Action right above roster when in Team Mode */}
                  {room.settings.mode === 'team_cumulative' && (
                    <div className="mb-2 flex items-center justify-between gap-2 rounded-lg border border-sky-400/25 bg-sky-950/35 px-2.5 py-1.5">
                      <span className="text-[11px] font-semibold text-sky-200">
                        {teamsShuffledToast ? '팀이 랜덤으로 섞였습니다!' : `${room.settings.teamCount}팀 랜덤 배치`}
                      </span>
                      <button
                        type="button"
                        onClick={handleShuffleTeamsClick}
                        className="flex items-center gap-1 rounded-md bg-sky-500/25 px-2 py-1 text-[11px] font-extrabold text-sky-100 transition-colors hover:bg-sky-500/40 whitespace-nowrap"
                      >
                        <Shuffle className="h-3 w-3" />
                        팀 배치 섞기
                      </button>
                    </div>
                  )}

                  {/* One-click Kick Disconnected Students Banner */}
                  {disconnectedStudents.length > 0 && (
                    <div className="mb-2 flex items-center justify-between gap-2 rounded-lg border border-rose-500/40 bg-rose-950/50 px-2.5 py-1.5">
                      <span className="flex items-center gap-1 text-[11px] font-bold text-rose-200">
                        <WifiOff className="h-3.5 w-3.5 text-rose-400" />
                        연결 끊김 {disconnectedStudents.length}명
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          soundEngine.playClick();
                          onKickDisconnected();
                        }}
                        className="rounded-md bg-rose-500 px-2 py-1 text-[11px] font-extrabold text-white transition-colors hover:bg-rose-400 whitespace-nowrap"
                      >
                        연결 끊긴 학생 내보내기
                      </button>
                    </div>
                  )}

                  <div className="custom-scroll flex max-h-52 flex-col gap-1.5 overflow-y-auto pr-1">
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
                          className={`flex items-center justify-between rounded-lg border px-2.5 py-1.5 text-xs ${
                            isDisconnected
                              ? 'border-rose-500/40 bg-rose-950/30'
                              : 'border-white/8 bg-slate-900/90'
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
                            </span>
                            {memberTeam && (
                              <span
                                className="shrink-0 rounded px-1.5 py-0.5 text-[10px] font-extrabold text-slate-950"
                                style={{ backgroundColor: memberTeam.hex }}
                              >
                                {memberTeam.name.replace(' 팀', '')}
                              </span>
                            )}
                            {isDisconnected ? (
                              <span className="flex shrink-0 items-center gap-0.5 rounded bg-rose-500/25 px-1.5 py-0.5 text-[10px] font-bold text-rose-300">
                                <WifiOff className="h-2.5 w-2.5" />
                                연결 끊김
                              </span>
                            ) : (
                              <span className="shrink-0 text-[10px] font-bold text-slate-400">
                                {m.role === 'teacher'
                                  ? room.settings.teacherMode === 'spectator'
                                    ? '교사 · 관전'
                                    : '교사 · 참여'
                                  : '학생'}
                              </span>
                            )}
                          </div>
                          {!isSelf && m.role === 'student' && (
                            <button
                              type="button"
                              title="학생 내보내기"
                              onClick={() => {
                                soundEngine.playClick();
                                onKickMember(m.clientId);
                              }}
                              className={`ml-2 flex shrink-0 items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] font-bold transition-colors ${
                                isDisconnected
                                  ? 'bg-rose-500/30 text-rose-100 hover:bg-rose-500 hover:text-white'
                                  : 'text-slate-400 hover:bg-rose-500/20 hover:text-rose-300'
                              }`}
                            >
                              <UserMinus className="h-3 w-3" />
                              내보내기
                            </button>
                          )}
                        </div>
                      );
                    })}
                    {studentCount === 0 && (
                      <p className="py-4 text-center text-[11px] leading-relaxed text-slate-400">
                        학생에게 <strong className="text-sky-300">학생 링크</strong> 또는 방 코드{' '}
                        <strong className="text-amber-300">{room.roomCode}</strong> 를 안내하면 실시간으로 입장합니다.
                      </p>
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* CASE 3: STUDENT PORTAL BEFORE JOINING (JOIN ONLY — NO ROOM CREATION) */}
          {!isTeacher && !room && landingTab === 'classroom' && (
            <div className="flex flex-col gap-4">
              {/* Student Google Account Sign-In Strip */}
              <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-white/10 bg-slate-950/90 px-3.5 py-2.5">
                {user ? (
                  <>
                    <div className="flex items-center gap-2 text-xs">
                      <span className="inline-flex h-5 w-5 items-center justify-center rounded-md bg-emerald-500/20 text-[11px] font-black text-emerald-300">
                        G
                      </span>
                      <span className="font-bold text-white">
                        {user.displayName || user.email || 'Google 계정'}
                      </span>
                      <span className="text-[11px] text-emerald-300">
                        로그인됨 · 전적·캐릭터 자동 저장
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        soundEngine.playClick();
                        onSignOut();
                      }}
                      className="flex items-center gap-1 rounded-lg border border-white/15 px-2.5 py-1 text-[11px] font-bold text-slate-300 transition-colors hover:border-rose-400/50 hover:text-rose-300 whitespace-nowrap"
                    >
                      <LogOut className="h-3 w-3" />
                      로그아웃
                    </button>
                  </>
                ) : (
                  <>
                    <div className="flex items-center gap-2 text-xs text-slate-300">
                      <span className="inline-flex h-5 w-5 items-center justify-center rounded-md bg-white text-[11px] font-black text-slate-900">
                        G
                      </span>
                      <span>
                        Google 계정으로 로그인하면 내 이름·캐릭터·순위 전적이 저장됩니다.
                      </span>
                    </div>
                    <button
                      type="button"
                      disabled={!authReady || authLoading}
                      onClick={() => {
                        soundEngine.playClick();
                        onSignIn();
                      }}
                      className="flex items-center gap-1.5 rounded-lg bg-white px-3.5 py-1.5 text-xs font-extrabold text-slate-900 shadow-sm transition-colors hover:bg-slate-100 disabled:opacity-50 whitespace-nowrap"
                    >
                      <LogIn className="h-3.5 w-3.5" />
                      {authLoading ? '로그인 중...' : 'Google 계정으로 로그인'}
                    </button>
                  </>
                )}
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const cleanCode = roomCodeInput.trim().replace(/[^0-9]/g, '');
                  if (cleanCode.length !== 6) return;
                  soundEngine.playClick();
                  onJoinRoom(cleanCode, nicknameInput.trim() || '학생');
                }}
                className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between"
              >
                <div>
                  <div className="flex items-center gap-2 text-xs font-bold text-sky-400">
                    <Users className="h-4 w-4" />
                    <span>학생 전용 입장 · 텀블 로얄 by 의리T</span>
                  </div>
                  <h2 className="mt-1 font-display text-xl font-black text-white">
                    게임방 입장하기
                  </h2>
                  <p className="mt-0.5 text-xs text-slate-300">
                    선생님이 만든 방의 6자리 숫자 코드와 사용할 닉네임을 입력해 대기실에 입장하세요.
                  </p>
                </div>

                <div className="flex flex-wrap items-end gap-2.5">
                  <label className="flex flex-col gap-1">
                    <span className="text-[11px] font-bold text-slate-400">내 닉네임</span>
                    <input
                      type="text"
                      required
                      maxLength={18}
                      value={nicknameInput}
                      onChange={(e) => setNicknameInput(e.target.value)}
                      placeholder="닉네임 입력"
                      className="w-40 rounded-xl border border-white/15 bg-slate-950 px-3 py-2.5 text-xs font-bold text-white outline-none focus:border-sky-400"
                    />
                  </label>

                  <label className="flex flex-col gap-1">
                    <span className="text-[11px] font-bold text-slate-400">입장 코드 (숫자 6자리)</span>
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
                      placeholder="예: 482915"
                      className="font-mono-num w-36 rounded-xl border border-white/15 bg-slate-950 px-3 py-2.5 text-center text-sm font-black tracking-[0.2em] text-amber-400 outline-none focus:border-amber-400"
                    />
                  </label>

                  <button
                    type="submit"
                    disabled={!connected || normalizeDigits(roomCodeInput).length !== 6}
                    className="flex h-[42px] items-center gap-2 rounded-xl bg-sky-500 px-6 font-display text-sm font-black text-slate-950 shadow-lg transition-colors hover:bg-sky-400 disabled:opacity-50 whitespace-nowrap"
                  >
                    <DoorOpen className="h-4 w-4" />
                    방 입장
                  </button>
                </div>
              </form>

              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-3 text-xs text-slate-400">
                <span>방 생성은 교사 전용 화면에서만 가능합니다.</span>
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playClick();
                    onOpenWardrobe();
                  }}
                  className="flex items-center gap-1 font-bold text-slate-200 transition-colors hover:text-amber-300"
                >
                  <Shirt className="h-3.5 w-3.5" />
                  입장 전 캐릭터 꾸미기
                </button>
              </div>
            </div>
          )}

          {/* CASE 4: STUDENT IN WAITING ROOM */}
          {!isTeacher && room && (
            <div className="flex flex-col gap-4">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-3">
                <div className="flex flex-wrap items-center gap-3">
                  <div className="rounded-xl border border-sky-400/40 bg-slate-950 px-3.5 py-2">
                    <span className="block text-[10px] font-bold text-slate-400">입장한 방</span>
                    <span className="font-mono-num text-lg font-black tracking-[0.18em] text-sky-300">
                      {room.roomCode}
                    </span>
                  </div>
                  <div>
                    <div className="text-sm font-extrabold text-white">
                      교사가 게임 시작을 누를 때까지 대기 중입니다
                    </div>
                    <div className="mt-0.5 text-xs text-slate-300">
                      {room.settings.mode === 'quiz_relay' ? (
                        <>
                          퀴즈 릴레이 (10문제 · 객관식/단답형) · 구간별 대기 공간 동시 출발 · 교사{' '}
                          {room.settings.teacherMode === 'spectator' ? '관전 모드' : '참여 모드'}
                        </>
                      ) : (
                        <>
                          {room.settings.mode === 'team_cumulative'
                            ? `팀 누적 점수전 (${room.settings.teamCount}팀)`
                            : room.settings.mode === 'solo_cumulative'
                            ? '개인 누적 점수전'
                            : '개인 탈락전'}{' '}
                          · {room.settings.roundCount === 1 ? '단판' : `${room.settings.roundCount}라운드`}{' '}
                          ·{' '}
                          {room.settings.stagePickMode === 'manual'
                            ? `선택 스테이지: ${room.settings.selectedStages
                                .slice(0, room.settings.roundCount)
                                .map((id) => STAGE_MAP[id]?.name)
                                .join(', ')}`
                            : '랜덤 스테이지'}{' '}
                          · 교사 {room.settings.teacherMode === 'spectator' ? '관전 모드' : '참여 모드'}
                        </>
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {!user && (
                    <button
                      type="button"
                      disabled={!authReady || authLoading}
                      onClick={() => {
                        soundEngine.playClick();
                        onSignIn();
                      }}
                      className="flex items-center gap-1.5 rounded-xl bg-white px-3 py-2 text-xs font-extrabold text-slate-900 transition-colors hover:bg-slate-100 disabled:opacity-50 whitespace-nowrap"
                    >
                      <LogIn className="h-3.5 w-3.5" />
                      {authLoading ? '로그인 중...' : 'Google 로그인'}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.playClick();
                      onOpenWardrobe();
                    }}
                    className="flex items-center gap-1.5 rounded-xl border border-white/15 bg-slate-900 px-3.5 py-2 text-xs font-bold text-slate-200 transition-colors hover:border-amber-400/60 hover:text-white whitespace-nowrap"
                  >
                    <Shirt className="h-3.5 w-3.5" />
                    캐릭터 꾸미기
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.playClick();
                      onLeaveRoom();
                    }}
                    className="rounded-xl border border-white/15 px-3.5 py-2 text-xs font-bold text-slate-300 transition-colors hover:border-rose-400/50 hover:text-rose-300 whitespace-nowrap"
                  >
                    방 나가기
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-sky-400/25 bg-sky-950/40 px-3.5 py-2 text-xs text-sky-100">
                <span>
                  대기 광장 자유 이동 ON · 시작 전까지 <strong className="text-amber-300">WASD · Space · Shift</strong>로 트램펄린·파쿠르·비치볼을 즐겨보세요!
                </span>
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playClick();
                    toggleCollapsed();
                  }}
                  className="font-bold text-amber-300 hover:text-amber-200 whitespace-nowrap"
                >
                  창 접고 뛰어다니기 →
                </button>
              </div>

              <div className="grid grid-cols-1 gap-4 md:grid-cols-12">
                {/* Student Nickname Editor */}
                <form
                  onSubmit={handleApplyNickname}
                  className="flex flex-col justify-between gap-2 rounded-xl border border-white/10 bg-slate-950/80 p-3 md:col-span-4"
                >
                  <div>
                    <span className="text-xs font-bold text-white">내 닉네임 변경</span>
                    <p className="mt-0.5 text-[11px] text-slate-400">
                      게임 시작 전 언제든 닉네임을 바꿀 수 있습니다.
                    </p>
                    <input
                      type="text"
                      maxLength={18}
                      value={nicknameInput}
                      onChange={(e) => setNicknameInput(e.target.value)}
                      className="mt-2.5 w-full rounded-xl border border-white/15 bg-slate-900 px-3 py-2 text-xs font-bold text-white outline-none focus:border-sky-400"
                    />
                  </div>
                  <button
                    type="submit"
                    className="mt-2 w-full rounded-xl bg-slate-800 py-2 text-xs font-bold text-white transition-colors hover:bg-sky-500 hover:text-slate-950"
                  >
                    {nicknameSaved ? '닉네임이 적용되었습니다' : '닉네임 적용'}
                  </button>
                </form>

                {/* Live Waiting Room Roster for Students */}
                <div className="flex flex-col rounded-xl border border-white/10 bg-slate-950/80 p-3 md:col-span-8">
                  <div className="mb-2 flex items-center justify-between">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-white">
                      <Users className="h-4 w-4 text-sky-400" />
                      현재 입장한 대기자 목록
                    </div>
                    <span className="font-mono-num text-xs font-bold text-sky-300">
                      총 {room.members.length}명
                    </span>
                  </div>
                  <div className="custom-scroll grid max-h-40 grid-cols-2 gap-1.5 overflow-y-auto pr-1 sm:grid-cols-3">
                    {room.members.map((m) => {
                      const isSelf = m.clientId === myClientId;
                      const memberTeam =
                        room.settings.mode === 'team_cumulative' &&
                        m.teamId !== null &&
                        TEAMS[m.teamId]
                          ? TEAMS[m.teamId]
                          : null;
                      return (
                        <div
                          key={m.clientId}
                          className={`flex items-center gap-2 rounded-lg border px-2.5 py-1.5 text-xs ${
                            isSelf
                              ? 'border-sky-400/50 bg-sky-500/15'
                              : !m.connected
                              ? 'border-rose-500/35 bg-rose-950/30 opacity-75'
                              : 'border-white/8 bg-slate-900/90'
                          }`}
                        >
                          <span
                            className="h-3 w-3 shrink-0 rounded-sm border border-white/25"
                            style={{ backgroundColor: m.appearance.bodyColor }}
                          />
                          <span className="truncate font-bold text-white">
                            {m.nickname}
                            {isSelf ? ' (나)' : ''}
                          </span>
                          {memberTeam && (
                            <span
                              className="ml-auto shrink-0 rounded px-1.5 py-0.5 text-[10px] font-extrabold text-slate-950"
                              style={{ backgroundColor: memberTeam.hex }}
                            >
                              {memberTeam.name.replace(' 팀', '')}
                            </span>
                          )}
                          {!memberTeam && m.role === 'teacher' && (
                            <span className="ml-auto shrink-0 text-[10px] font-bold text-amber-400">
                              교사
                            </span>
                          )}
                          {!m.connected && m.role === 'student' && (
                            <WifiOff className="h-3 w-3 shrink-0 text-rose-400" />
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
