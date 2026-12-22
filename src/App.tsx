import { useCallback, useEffect, useRef, useState } from 'react';
import { onAuthStateChanged, User } from 'firebase/auth';
import { Coins, LogOut } from 'lucide-react';
import {
  auth,
  consumePendingRedirectLogin,
  flushUserCoins,
  formatAuthError,
  loadOrCreateUserProfile,
  recordMatchOutcome,
  sanitizeAppearance,
  sanitizeDisplayName,
  saveUserCustomization,
  signInWithGoogle,
  signOutAccount,
} from './firebase';
import { soundEngine } from './game/audio';
import { TumbleGameEngine } from './game/engine';
import { ClassroomRoomClient } from './game/roomClient';
import { RoomMatchSettings, RoomSnapshot } from './game/roomTypes';
import {
  calculateMatchFinishCoins,
  sanitizeUnlockedItems,
  ShopItemDef,
} from './game/shopCatalog';
import {
  CharacterAppearance,
  DEFAULT_APPEARANCE,
  DEFAULT_MATCH_CONFIG,
  detectRecommendedGraphicsQuality,
  GamePhase,
  GraphicsQuality,
  HudSnapshot,
  MatchConfig,
  RoundSummary,
  TEAMS,
  UserProfileDoc,
} from './game/types';
import { BgmVolumeControl } from './components/BgmVolumeControl';
import { ClassroomPanel } from './components/ClassroomPanel';
import { ControlsModal } from './components/ControlsModal';
import { GameHud } from './components/GameHud';
import { GraphicsQualityControl } from './components/GraphicsQualityControl';
import { LeaderboardModal } from './components/LeaderboardModal';
import { QuizGateModal } from './components/QuizGateModal';
import { RoundResultOverlay } from './components/RoundResultOverlay';
import { WardrobeModal } from './components/WardrobeModal';

const LOCAL_STORAGE_KEY = 'tumble_royale_guest_v1';
const GRAPHICS_STORAGE_KEY = 'tumble_royale_graphics_v1';

function loadGraphicsQuality(): GraphicsQuality {
  try {
    const saved = localStorage.getItem(GRAPHICS_STORAGE_KEY);
    if (saved === 'low' || saved === 'medium' || saved === 'high') {
      return saved;
    }
  } catch {
    // Ignore storage errors
  }
  return detectRecommendedGraphicsQuality();
}

function saveGraphicsQuality(quality: GraphicsQuality): void {
  try {
    localStorage.setItem(GRAPHICS_STORAGE_KEY, quality);
  } catch {
    // Ignore storage errors
  }
}

interface GuestStore {
  displayName: string;
  appearance: CharacterAppearance;
  crowns: number;
  totalScore: number;
  soloWins: number;
  teamWins: number;
  matchesPlayed: number;
  bestRaceMs: number;
  coins: number;
  unlockedItems: string[];
}

type PortalType = 'teacher' | 'student';

interface PortalRoute {
  portal: PortalType;
  initialCode: string;
}

function normalizeDigits(raw: string): string {
  return raw
    .replace(/[０-９]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) - 0xfee0))
    .replace(/[^0-9]/g, '');
}

function parsePortalRoute(): PortalRoute {
  const pathname = window.location.pathname.toLowerCase();
  const params = new URLSearchParams(window.location.search);
  const hash = window.location.hash || '';
  const hashQueryIdx = hash.indexOf('?');
  const hashRawQuery =
    hashQueryIdx >= 0
      ? hash.slice(hashQueryIdx + 1)
      : hash.includes('=')
      ? hash.replace(/^#\/?/, '')
      : '';
  const hashParams = hashRawQuery ? new URLSearchParams(hashRawQuery) : null;

  const rawCode = params.get('code') || hashParams?.get('code') || '';
  const queryCode = normalizeDigits(rawCode).slice(0, 6);
  const roleParam = (params.get('role') || hashParams?.get('role') || '').toLowerCase();
  const hashPath = (hashQueryIdx >= 0 ? hash.slice(0, hashQueryIdx) : hash).toLowerCase();

  const joinPathMatch = pathname.match(/\/join\/([0-9]{6})/i);
  if (joinPathMatch) {
    return { portal: 'student', initialCode: joinPathMatch[1].slice(0, 6) };
  }
  const hashJoinMatch = hashPath.match(/^#\/?join\/([0-9]{6})/i);
  if (hashJoinMatch) {
    return { portal: 'student', initialCode: hashJoinMatch[1].slice(0, 6) };
  }

  if (
    roleParam === 'student' ||
    queryCode.length === 6 ||
    /\/student\/?$/i.test(pathname) ||
    /^#\/?student\b/i.test(hashPath) ||
    /\/join\/?$/i.test(pathname) ||
    /^#\/?join\b/i.test(hashPath)
  ) {
    return { portal: 'student', initialCode: queryCode };
  }
  return { portal: 'teacher', initialCode: '' };
}

function loadGuestStore(): GuestStore {
  try {
    const raw = localStorage.getItem(LOCAL_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        displayName: sanitizeDisplayName(String(parsed.displayName || '텀블 러너')),
        appearance: sanitizeAppearance(parsed.appearance || {}),
        crowns: Number(parsed.crowns) || 0,
        totalScore: Number(parsed.totalScore) || 0,
        soloWins: Number(parsed.soloWins) || 0,
        teamWins: Number(parsed.teamWins) || 0,
        matchesPlayed: Number(parsed.matchesPlayed) || 0,
        bestRaceMs: Number(parsed.bestRaceMs) || 0,
        coins: Math.max(0, Math.trunc(Number(parsed.coins) || 0)),
        unlockedItems: sanitizeUnlockedItems(parsed.unlockedItems),
      };
    }
  } catch {
    // Ignore storage errors
  }
  return {
    displayName: '텀블 러너',
    appearance: { ...DEFAULT_APPEARANCE },
    crowns: 0,
    totalScore: 0,
    soloWins: 0,
    teamWins: 0,
    matchesPlayed: 0,
    bestRaceMs: 0,
    coins: 0,
    unlockedItems: [],
  };
}

function saveGuestStore(store: GuestStore): void {
  try {
    localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(store));
  } catch {
    // Ignore storage quota errors
  }
}

export default function App() {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<TumbleGameEngine | null>(null);
  const roomClientRef = useRef<ClassroomRoomClient | null>(null);

  const [routeState, setRouteState] = useState<PortalRoute>(() => parsePortalRoute());
  const [guestStore, setGuestStore] = useState<GuestStore>(() => loadGuestStore());
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [profile, setProfile] = useState<UserProfileDoc | null>(null);
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [teacherDraftSettings, setTeacherDraftSettings] = useState<RoomMatchSettings>({
    ...DEFAULT_MATCH_CONFIG,
    teacherMode: 'spectator',
    fillWithBots: true,
  });
  const [soloConfig, setSoloConfig] = useState<MatchConfig>({ ...DEFAULT_MATCH_CONFIG });
  const [room, setRoom] = useState<RoomSnapshot | null>(null);
  const [myClientId, setMyClientId] = useState<string | null>(null);
  const [roomConnected, setRoomConnected] = useState(false);
  const [roomBusy, setRoomBusy] = useState(false);
  const [roomError, setRoomError] = useState<string | null>(null);

  const [phase, setPhase] = useState<GamePhase>('lobby');
  const [hud, setHud] = useState<HudSnapshot | null>(null);
  const [roundSummary, setRoundSummary] = useState<RoundSummary | null>(null);

  const [activeModal, setActiveModal] = useState<
    'none' | 'wardrobe' | 'leaderboard' | 'history' | 'controls'
  >('none');
  const [muted, setMuted] = useState(false);
  const [bgmEnabled, setBgmEnabled] = useState(true);
  const [bgmVolume, setBgmVolume] = useState<number>(() => soundEngine.getBgmVolume());
  const [graphicsQuality, setGraphicsQuality] = useState<GraphicsQuality>(() =>
    loadGraphicsQuality()
  );
  const initialGraphicsQualityRef = useRef<GraphicsQuality>(graphicsQuality);
  const [lobbyPanelCollapsed, setLobbyPanelCollapsed] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);
  const [syncingResult, setSyncingResult] = useState(false);
  const [webglLost, setWebglLost] = useState(false);
  const [unsyncedCoins, setUnsyncedCoins] = useState(0);
  const [lastMatchEarnedCoins, setLastMatchEarnedCoins] = useState(0);
  const lobbyJoyBaseRef = useRef<HTMLDivElement | null>(null);
  const lobbyJoyActiveRef = useRef(false);

  const profileRef = useRef<UserProfileDoc | null>(null);
  const guestRef = useRef<GuestStore>(guestStore);
  const soloConfigRef = useRef<MatchConfig>(soloConfig);
  const roomRef = useRef<RoomSnapshot | null>(null);
  const myClientIdRef = useRef<string | null>(null);
  const roomNicknameLockRef = useRef<string | null>(null);
  const phaseRef = useRef<GamePhase>('lobby');
  const matchBestRaceMsRef = useRef<number | null>(null);
  const matchRoundsQualifiedRef = useRef<number>(0);
  const sessionQuizCoinsRef = useRef<number>(0);
  const unsyncedCoinsRef = useRef<number>(0);

  useEffect(() => {
    soloConfigRef.current = soloConfig;
  }, [soloConfig]);

  useEffect(() => {
    profileRef.current = profile;
  }, [profile]);

  useEffect(() => {
    guestRef.current = guestStore;
  }, [guestStore]);

  useEffect(() => {
    roomRef.current = room;
  }, [room]);

  useEffect(() => {
    myClientIdRef.current = myClientId;
  }, [myClientId]);

  useEffect(() => {
    phaseRef.current = phase;
  }, [phase]);

  // Listen to browser navigation (popstate & hashchange) between teacher and student portals
  useEffect(() => {
    const handleRouteChange = () => {
      setRouteState(parsePortalRoute());
    };
    window.addEventListener('popstate', handleRouteChange);
    window.addEventListener('hashchange', handleRouteChange);
    return () => {
      window.removeEventListener('popstate', handleRouteChange);
      window.removeEventListener('hashchange', handleRouteChange);
    };
  }, []);

  const currentAppearance: CharacterAppearance = profile
    ? {
        bodyColor: profile.bodyColor,
        pattern: profile.pattern,
        patternColor: profile.patternColor,
        visorStyle: profile.visorStyle,
        hatType: profile.hatType,
      }
    : guestStore.appearance;

  const currentDisplayName = profile ? profile.displayName : guestStore.displayName;
  const currentCoins = profile ? (profile.coins || 0) + unsyncedCoins : guestStore.coins;
  const currentUnlockedItems = profile ? profile.unlockedItems || [] : guestStore.unlockedItems;
  const isRoomHost = Boolean(room && myClientId && room.hostClientId === myClientId);
  const portal = routeState.portal;

  // Unlock Web Audio BGM cleanly on first user interaction anywhere on the page
  useEffect(() => {
    const unlockAudio = () => {
      soundEngine.unlock();
    };
    window.addEventListener('pointerdown', unlockAudio, { once: true, capture: true });
    window.addEventListener('keydown', unlockAudio, { once: true, capture: true });
    return () => {
      window.removeEventListener('pointerdown', unlockAudio, { capture: true });
      window.removeEventListener('keydown', unlockAudio, { capture: true });
    };
  }, []);

  // Sync wardrobe close-up camera preview mode
  useEffect(() => {
    engineRef.current?.setWardrobePreview(activeModal === 'wardrobe');
  }, [activeModal]);

  // Sync joined waiting-room members & nicknames onto the 3D Sky Festival Waiting Plaza
  useEffect(() => {
    if (phase === 'lobby') {
      engineRef.current?.syncLobbyMembers(room?.members ?? [], myClientId);
    }
  }, [room, myClientId, phase]);

  // Firebase Auth subscription + redirect login completion
  useEffect(() => {
    void consumePendingRedirectLogin();
    const unsub = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
      if (nextUser) {
        setAuthError(null);
        try {
          const loaded = await loadOrCreateUserProfile(nextUser, guestRef.current.appearance);
          setProfile(loaded);
          const loadedAppearance: CharacterAppearance = {
            bodyColor: loaded.bodyColor,
            pattern: loaded.pattern,
            patternColor: loaded.patternColor,
            visorStyle: loaded.visorStyle,
            hatType: loaded.hatType,
          };
          const activeName = roomNicknameLockRef.current || loaded.displayName;
          engineRef.current?.updatePlayerProfile(loadedAppearance, activeName);
          if (roomRef.current && !roomNicknameLockRef.current) {
            roomClientRef.current?.updateProfile(loaded.displayName, loadedAppearance);
          }
        } catch (err) {
          console.error('Failed to load user profile:', err);
          // Still reflect the signed-in Google account cleanly with a local fallback profile
          const fallbackName = sanitizeDisplayName(
            nextUser.displayName || nextUser.email?.split('@')[0] || guestRef.current.displayName
          );
          const fallbackApp = sanitizeAppearance(guestRef.current.appearance);
          const fallbackProfile: UserProfileDoc = {
            uid: nextUser.uid,
            displayName: fallbackName,
            ...fallbackApp,
            crowns: guestRef.current.crowns,
            totalScore: guestRef.current.totalScore,
            soloWins: guestRef.current.soloWins,
            teamWins: guestRef.current.teamWins,
            matchesPlayed: guestRef.current.matchesPlayed,
            roundsQualified: 0,
            bestRaceMs: guestRef.current.bestRaceMs,
            coins: guestRef.current.coins,
            unlockedItems: guestRef.current.unlockedItems,
          };
          setProfile(fallbackProfile);
          const activeName = roomNicknameLockRef.current || fallbackName;
          engineRef.current?.updatePlayerProfile(fallbackApp, activeName);
          if (roomRef.current && !roomNicknameLockRef.current) {
            roomClientRef.current?.updateProfile(fallbackName, fallbackApp);
          }
        }
      } else {
        setProfile(null);
        engineRef.current?.updatePlayerProfile(
          guestRef.current.appearance,
          roomNicknameLockRef.current || guestRef.current.displayName
        );
      }
    });
    return unsub;
  }, []);

  // Classroom WebSocket Room Client lifecycle
  useEffect(() => {
    const client = new ClassroomRoomClient({
      onJoined: (clientId, nextRoom) => {
        myClientIdRef.current = clientId;
        roomRef.current = nextRoom;
        setMyClientId(clientId);
        setRoom(nextRoom);
        setRoomBusy(false);
        setRoomError(null);
      },
      onState: (nextRoom) => {
        roomRef.current = nextRoom;
        setRoom(nextRoom);
        if (nextRoom.status === 'waiting' && phaseRef.current !== 'lobby') {
          setRoundSummary(null);
          engineRef.current?.enterLobby();
        }
      },
      onGameStart: (nextRoom) => {
        roomRef.current = nextRoom;
        setRoom(nextRoom);
        setActiveModal('none');
        setRoundSummary(null);
        matchBestRaceMsRef.current = null;
        matchRoundsQualifiedRef.current = 0;
        sessionQuizCoinsRef.current = 0;
        setLastMatchEarnedCoins(0);
        engineRef.current?.startRoomTournament(nextRoom, myClientIdRef.current || '');
      },
      onRoundAdvance: (nextRoom) => {
        roomRef.current = nextRoom;
        setRoom(nextRoom);
        setRoundSummary(null);
        engineRef.current?.syncRoundFromRoom(nextRoom.currentRoundIdx);
      },
      onAuthoritativeRoundResult: (result) => {
        const synced = engineRef.current?.applyAuthoritativeRoundResult(
          result,
          myClientIdRef.current || ''
        );
        if (synced) {
          if (synced.playerQualified) {
            matchRoundsQualifiedRef.current += 1;
          }
          if (
            synced.bestRaceMsInRound &&
            synced.bestRaceMsInRound > 0 &&
            (matchBestRaceMsRef.current === null ||
              synced.bestRaceMsInRound < matchBestRaceMsRef.current)
          ) {
            matchBestRaceMsRef.current = synced.bestRaceMsInRound;
          }
          setRoundSummary(synced);
        }
      },
      onPodiumOpen: (nextRoom) => {
        roomRef.current = nextRoom;
        setRoom(nextRoom);
        engineRef.current?.enterPodium();
      },
      onMotions: (motions) => {
        engineRef.current?.applyRemoteMotions(motions);
      },
      onSyncSignal: (signal) => {
        engineRef.current?.applyHostSyncSignal(signal);
      },
      onClosed: (reason) => {
        roomRef.current = null;
        myClientIdRef.current = null;
        roomNicknameLockRef.current = null;
        setRoom(null);
        setMyClientId(null);
        setRoomBusy(false);
        setRoundSummary(null);
        setRoomError(reason);
        engineRef.current?.syncLobbyMembers([], null);
        engineRef.current?.enterLobby();
      },
      onError: (message) => {
        setRoomBusy(false);
        setRoomError(message);
      },
      onConnectionChange: (connected) => {
        setRoomConnected(connected);
      },
    });
    client.connect();
    roomClientRef.current = client;

    return () => {
      client.dispose();
      roomClientRef.current = null;
    };
  }, []);

  // Mount Three.js 3D Engine ONCE in isolated container
  useEffect(() => {
    const mount = canvasMountRef.current;
    if (!mount) return;

    const engine = new TumbleGameEngine(
      mount,
      guestRef.current.appearance,
      guestRef.current.displayName,
      {
        onHudUpdate: (snapshot) => {
          setHud(snapshot);
        },
        onPhaseChange: (nextPhase) => {
          setPhase(nextPhase);
        },
        onLocalMotion: (motion) => {
          if (roomRef.current) {
            roomClientRef.current?.sendMotion(motion);
          }
        },
        onSyncSignal: (signal) => {
          if (roomRef.current) {
            roomClientRef.current?.sendSyncSignal(signal);
          }
        },
        onQuizCoinsEarned: (coinsDelta) => {
          if (coinsDelta <= 0) return;
          sessionQuizCoinsRef.current += coinsDelta;
          setLastMatchEarnedCoins(sessionQuizCoinsRef.current);
          if (profileRef.current) {
            unsyncedCoinsRef.current += coinsDelta;
            setUnsyncedCoins(unsyncedCoinsRef.current);
          } else {
            const prev = guestRef.current;
            const nextGuest: GuestStore = {
              ...prev,
              coins: prev.coins + coinsDelta,
            };
            saveGuestStore(nextGuest);
            setGuestStore(nextGuest);
          }
        },
        onRoundComplete: (summary) => {
          if (summary.playerQualified) {
            matchRoundsQualifiedRef.current += 1;
          }
          if (
            summary.bestRaceMsInRound &&
            summary.bestRaceMsInRound > 0 &&
            (matchBestRaceMsRef.current === null ||
              summary.bestRaceMsInRound < matchBestRaceMsRef.current)
          ) {
            matchBestRaceMsRef.current = summary.bestRaceMsInRound;
          }
          setRoundSummary(summary);
          if (
            roomRef.current &&
            myClientIdRef.current &&
            roomRef.current.hostClientId === myClientIdRef.current
          ) {
            roomClientRef.current?.publishRoundResult(summary);
          }
        },
        onMatchComplete: async (summary) => {
          const bestMs = matchBestRaceMsRef.current;
          const qualifiedDelta = matchRoundsQualifiedRef.current;
          const playerPart = summary.participants.find((p) => p.isPlayer);
          const teamName =
            playerPart?.teamId !== null && playerPart?.teamId !== undefined && TEAMS[playerPart.teamId]
              ? TEAMS[playerPart.teamId].name
              : '개인전';

          const isLocalPlayerInMatch = Boolean(playerPart);
          const finishBonusCoins = isLocalPlayerInMatch
            ? calculateMatchFinishCoins({
                mode: summary.mode,
                placement: summary.playerRank || 1,
                wonCrown: summary.playerWonCrown,
              })
            : 0;
          const totalMatchCoins = sessionQuizCoinsRef.current + finishBonusCoins;
          setLastMatchEarnedCoins(totalMatchCoins);

          const activeProfile = profileRef.current;
          if (activeProfile) {
            const coinsToPersist = unsyncedCoinsRef.current + finishBonusCoins;
            setSyncingResult(true);
            try {
              const updated = await recordMatchOutcome({
                profile: activeProfile,
                mode: summary.mode,
                roundCount: summary.totalRounds,
                placement: summary.playerRank || 1,
                earnedScore: summary.playerCumulativeScore,
                earnedCoins: coinsToPersist,
                wonCrown: summary.playerWonCrown,
                roundsQualifiedDelta: qualifiedDelta,
                bestRaceMsInMatch: bestMs,
                teamName,
              });
              unsyncedCoinsRef.current = 0;
              setUnsyncedCoins(0);
              setProfile(updated);
            } catch (err) {
              console.error('Failed to sync match result:', err);
              if (finishBonusCoins > 0) {
                unsyncedCoinsRef.current += finishBonusCoins;
                setUnsyncedCoins(unsyncedCoinsRef.current);
              }
            } finally {
              setSyncingResult(false);
            }
          } else {
            const prev = guestRef.current;
            const nextGuest: GuestStore = {
              ...prev,
              crowns: prev.crowns + (summary.playerWonCrown ? 1 : 0),
              totalScore: prev.totalScore + summary.playerCumulativeScore,
              soloWins:
                prev.soloWins +
                (summary.playerWonCrown && summary.mode !== 'team_cumulative' ? 1 : 0),
              teamWins: prev.teamWins + (summary.playerWonCrown && summary.mode === 'team_cumulative' ? 1 : 0),
              matchesPlayed: prev.matchesPlayed + 1,
              bestRaceMs:
                bestMs && bestMs > 0
                  ? prev.bestRaceMs === 0
                    ? bestMs
                    : Math.min(prev.bestRaceMs, bestMs)
                  : prev.bestRaceMs,
              coins: prev.coins + finishBonusCoins,
            };
            saveGuestStore(nextGuest);
            setGuestStore(nextGuest);
          }
        },
        onWebglContextLost: () => setWebglLost(true),
      },
      initialGraphicsQualityRef.current
    );

    engineRef.current = engine;
    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  const handleSignIn = async () => {
    setAuthError(null);
    setAuthLoading(true);
    try {
      await signInWithGoogle();
    } catch (err) {
      const formatted = formatAuthError(err);
      if (formatted) {
        setAuthError(formatted);
      }
    } finally {
      setAuthLoading(false);
    }
  };

  const handleSignOut = async () => {
    soundEngine.playClick();
    await signOutAccount();
  };

  const handleNavigatePortal = useCallback((nextPortal: PortalType) => {
    if (roomRef.current) {
      roomClientRef.current?.leaveRoom();
      roomRef.current = null;
      myClientIdRef.current = null;
      setRoom(null);
      setMyClientId(null);
    }
    setRoomError(null);
    const cleanPath = window.location.pathname
      .replace(/\/index\.html$/i, '/')
      .replace(/\/(student|teacher|join(\/[^/]*)?)\/?$/i, '/');
    const basePath = cleanPath.endsWith('/') ? cleanPath : `${cleanPath}/`;
    const nextUrl = nextPortal === 'student' ? `${basePath}?role=student` : basePath;
    window.history.pushState({}, '', nextUrl);
    setRouteState({ portal: nextPortal, initialCode: '' });
  }, []);

  const flushPendingQuizCoins = useCallback(async () => {
    const activeProfile = profileRef.current;
    const pending = unsyncedCoinsRef.current;
    if (!activeProfile || pending <= 0) return;
    try {
      const nextCoins = await flushUserCoins(activeProfile.uid, activeProfile.coins || 0, pending);
      unsyncedCoinsRef.current = 0;
      setUnsyncedCoins(0);
      setProfile((prev) => (prev ? { ...prev, coins: nextCoins } : prev));
    } catch (err) {
      console.error('Failed to flush pending quiz coins:', err);
    }
  }, []);

  const handleBackToLobby = useCallback(() => {
    soundEngine.playClick();
    void flushPendingQuizCoins();
    setRoundSummary(null);
    if (roomRef.current) {
      if (myClientIdRef.current && roomRef.current.hostClientId === myClientIdRef.current) {
        roomClientRef.current?.returnWaiting();
      } else {
        roomClientRef.current?.leaveRoom();
        roomRef.current = null;
        myClientIdRef.current = null;
        setRoom(null);
        setMyClientId(null);
      }
    }
    engineRef.current?.enterLobby();
  }, [flushPendingQuizCoins]);

  const handleStartSoloMatch = useCallback(
    (nickname: string, config: MatchConfig) => {
      const cleanName = sanitizeDisplayName(nickname);
      if (!profileRef.current) {
        const nextGuest = { ...guestRef.current, displayName: cleanName };
        saveGuestStore(nextGuest);
        setGuestStore(nextGuest);
      }
      engineRef.current?.updatePlayerProfile(currentAppearance, cleanName);
      setSoloConfig(config);
      soloConfigRef.current = config;
      setActiveModal('none');
      setRoundSummary(null);
      matchBestRaceMsRef.current = null;
      matchRoundsQualifiedRef.current = 0;
      sessionQuizCoinsRef.current = 0;
      setLastMatchEarnedCoins(0);
      engineRef.current?.startTournament(config);
    },
    [currentAppearance]
  );

  const handleNextRound = useCallback(() => {
    soundEngine.playClick();
    setRoundSummary(null);
    if (roomRef.current) {
      if (myClientIdRef.current === roomRef.current.hostClientId) {
        roomClientRef.current?.nextRound();
      }
    } else {
      engineRef.current?.startNextRound();
    }
  }, []);

  const handleShowPodium = useCallback(() => {
    soundEngine.playClick();
    if (roomRef.current) {
      if (myClientIdRef.current === roomRef.current.hostClientId) {
        roomClientRef.current?.showPodium();
      }
    } else {
      engineRef.current?.enterPodium();
    }
  }, []);

  const handleRematch = useCallback(() => {
    soundEngine.playClick();
    if (roomRef.current) {
      if (myClientIdRef.current === roomRef.current.hostClientId) {
        roomClientRef.current?.startGame();
      }
    } else {
      setRoundSummary(null);
      matchBestRaceMsRef.current = null;
      matchRoundsQualifiedRef.current = 0;
      sessionQuizCoinsRef.current = 0;
      setLastMatchEarnedCoins(0);
      engineRef.current?.startTournament(soloConfigRef.current);
    }
  }, []);

  const handleKickMember = useCallback((clientId: string) => {
    roomClientRef.current?.kickMember(clientId);
    engineRef.current?.removeDisconnectedParticipant(clientId);
  }, []);

  const handleKickDisconnected = useCallback(() => {
    const kickedIds = roomClientRef.current?.kickDisconnectedMembers() ?? [];
    kickedIds.forEach((cid) => {
      engineRef.current?.removeDisconnectedParticipant(cid);
    });
  }, []);

  const handleCreateRoom = useCallback(
    (nickname: string, settings: RoomMatchSettings) => {
      if (routeState.portal !== 'teacher' || roomBusy) return;
      setRoomError(null);
      setRoomBusy(true);
      const cleanName = sanitizeDisplayName(nickname || '선생님');
      roomNicknameLockRef.current = cleanName;
      engineRef.current?.updatePlayerProfile(currentAppearance, cleanName);
      roomClientRef.current?.createRoom(cleanName, currentAppearance, settings);
    },
    [currentAppearance, roomBusy, routeState.portal]
  );

  const handleJoinRoom = useCallback(
    (roomCode: string, nickname: string) => {
      if (roomBusy) return;
      setRoomError(null);
      setRoomBusy(true);
      const cleanName = sanitizeDisplayName(nickname || '학생');
      roomNicknameLockRef.current = cleanName;
      if (!profileRef.current) {
        const nextGuest = { ...guestRef.current, displayName: cleanName };
        saveGuestStore(nextGuest);
        setGuestStore(nextGuest);
      }
      engineRef.current?.updatePlayerProfile(currentAppearance, cleanName);
      roomClientRef.current?.joinRoom(roomCode, cleanName, currentAppearance);
    },
    [currentAppearance, roomBusy]
  );

  const handleLeaveRoom = useCallback(() => {
    roomClientRef.current?.leaveRoom();
    roomRef.current = null;
    myClientIdRef.current = null;
    roomNicknameLockRef.current = null;
    setRoom(null);
    setMyClientId(null);
    setRoomBusy(false);
    setRoomError(null);
    engineRef.current?.syncLobbyMembers([], null);
    engineRef.current?.enterLobby();
  }, []);

  const handleUpdateRoomSettings = useCallback((settings: RoomMatchSettings) => {
    setTeacherDraftSettings(settings);
    roomClientRef.current?.updateSettings(settings);
  }, []);

  const handleUpdateRoomNickname = useCallback(
    (nickname: string) => {
      const cleanName = sanitizeDisplayName(nickname);
      roomNicknameLockRef.current = cleanName;
      if (!profileRef.current) {
        const nextGuest = { ...guestRef.current, displayName: cleanName };
        saveGuestStore(nextGuest);
        setGuestStore(nextGuest);
      }
      engineRef.current?.updatePlayerProfile(currentAppearance, cleanName);
      roomClientRef.current?.updateProfile(cleanName, currentAppearance);
    },
    [currentAppearance]
  );

  const handleWardrobeLive = useCallback((app: CharacterAppearance, name: string) => {
    engineRef.current?.setWardrobePreviewProfile(app, name);
  }, []);

  const handleWardrobeClose = useCallback(() => {
    engineRef.current?.setWardrobePreviewProfile(null);
    setActiveModal('none');
  }, []);

  const handleWardrobeSave = useCallback(
    async (app: CharacterAppearance, name: string, purchaseItems?: ShopItemDef[]) => {
      const cleanName = sanitizeDisplayName(name);
      const cleanApp = sanitizeAppearance(app);
      const purchaseList = purchaseItems || [];
      const totalCost = purchaseList.reduce((sum, item) => sum + item.price, 0);

      setSavingProfile(true);
      try {
        if (profile) {
          let baseCoins = profile.coins || 0;
          if (unsyncedCoinsRef.current > 0) {
            try {
              baseCoins = await flushUserCoins(profile.uid, baseCoins, unsyncedCoinsRef.current);
              unsyncedCoinsRef.current = 0;
              setUnsyncedCoins(0);
            } catch (err) {
              console.error('Failed to flush coins before purchase:', err);
            }
          }
          if (totalCost > baseCoins) return;
          const nextCoins = baseCoins - totalCost;
          const nextUnlocked = sanitizeUnlockedItems([
            ...(profile.unlockedItems || []),
            ...purchaseList.map((i) => i.itemKey),
          ]);
          const walletPatch =
            purchaseList.length > 0
              ? { coins: nextCoins, unlockedItems: nextUnlocked }
              : undefined;
          await saveUserCustomization(profile.uid, cleanName, cleanApp, walletPatch);
          setProfile((prev) =>
            prev
              ? {
                  ...prev,
                  displayName: cleanName,
                  ...cleanApp,
                  coins: purchaseList.length > 0 ? nextCoins : baseCoins,
                  unlockedItems: purchaseList.length > 0 ? nextUnlocked : prev.unlockedItems,
                }
              : prev
          );
        } else {
          const prev = guestRef.current;
          if (totalCost > prev.coins) return;
          const nextCoins = prev.coins - totalCost;
          const nextUnlocked = sanitizeUnlockedItems([
            ...prev.unlockedItems,
            ...purchaseList.map((i) => i.itemKey),
          ]);
          const nextGuest: GuestStore = {
            ...prev,
            displayName: cleanName,
            appearance: cleanApp,
            coins: nextCoins,
            unlockedItems: nextUnlocked,
          };
          saveGuestStore(nextGuest);
          setGuestStore(nextGuest);
        }
        if (roomRef.current) {
          roomNicknameLockRef.current = cleanName;
          roomClientRef.current?.updateProfile(cleanName, cleanApp);
        }
        engineRef.current?.setWardrobePreviewProfile(null);
        engineRef.current?.updatePlayerProfile(cleanApp, cleanName);
      } finally {
        setSavingProfile(false);
      }
    },
    [profile]
  );

  const toggleMute = () => {
    const next = !muted;
    setMuted(next);
    soundEngine.setMuted(next);
  };

  const toggleBgm = () => {
    soundEngine.unlock();
    const next = !bgmEnabled;
    soundEngine.setBgmEnabled(next);
    setBgmEnabled(soundEngine.isBgmEnabled());
    setBgmVolume(soundEngine.getBgmVolume());
  };

  const handleBgmVolumeChange = (volume: number) => {
    soundEngine.unlock();
    if (muted && volume > 0) {
      setMuted(false);
      soundEngine.setMuted(false);
    }
    soundEngine.setBgmVolume(volume);
    setBgmVolume(soundEngine.getBgmVolume());
    setBgmEnabled(soundEngine.isBgmEnabled());
  };

  const handleChangeGraphicsQuality = useCallback((next: GraphicsQuality) => {
    soundEngine.playClick();
    setGraphicsQuality(next);
    saveGraphicsQuality(next);
    engineRef.current?.setGraphicsQuality(next);
  }, []);

  const updateLobbyJoy = (clientX: number, clientY: number) => {
    const el = lobbyJoyBaseRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const maxR = rect.width * 0.42;
    const dx = Math.max(-maxR, Math.min(maxR, clientX - cx)) / maxR;
    const dy = Math.max(-maxR, Math.min(maxR, clientY - cy)) / maxR;
    engineRef.current?.setTouchInput(dx, dy);
  };

  const isLobby = phase === 'lobby';
  const isInMatch = phase === 'intro' || phase === 'countdown' || phase === 'playing';
  const isResultOrPodium = (phase === 'round_result' || phase === 'podium') && roundSummary !== null;

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-slate-950">
      {/* Dedicated Isolated 3D WebGL Canvas Mount */}
      <div ref={canvasMountRef} className="fixed inset-0 h-full w-full" />

      {/* WebGL Context Lost Graceful Fallback */}
      {webglLost && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/90 p-6">
          <div className="hud-panel-strong max-w-md rounded-2xl p-6 text-center">
            <h2 className="font-display text-lg font-bold text-white">3D 그래픽 컨텍스트가 중단되었습니다</h2>
            <p className="mt-2 text-xs text-slate-300">페이지를 새로고침하면 3D 경기장을 다시 불러옵니다.</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-4 rounded-xl bg-amber-500 px-5 py-2 text-xs font-bold text-slate-950"
            >
              다시 불러오기
            </button>
          </div>
        </div>
      )}

      {/* Lobby Top Bar: Strict 3-Zone Contract */}
      {isLobby && (
        <header className="pointer-events-none fixed inset-x-0 top-0 z-20 flex items-center justify-between gap-8 px-5 py-4 sm:px-8">
          {/* Zone 1: Single-line Brand Wordmark + Creator Credit + Portal Label */}
          <div className="hud-panel pointer-events-auto flex items-center gap-2 rounded-xl px-4 py-2">
            <span className="font-display text-lg font-black tracking-tight text-white whitespace-nowrap shrink-0">
              텀블 로얄
            </span>
            <span className="rounded-md bg-amber-400/15 px-1.5 py-0.5 text-[11px] font-extrabold text-amber-300 whitespace-nowrap shrink-0">
              by 의리T
            </span>
            <span className="text-slate-500" aria-hidden="true">·</span>
            <span
              className={`text-xs font-extrabold whitespace-nowrap shrink-0 ${
                portal === 'teacher' ? 'text-amber-400' : 'text-sky-400'
              }`}
            >
              {portal === 'teacher' ? '교사' : '학생'}
            </span>
          </div>

          {/* Zone 2: 4 Clean Single-Line Nav Links + Graphics Quality + Sound Toggle */}
          <nav className="hud-panel pointer-events-auto hidden items-center gap-4 rounded-xl px-4 py-2.5 text-sm font-semibold text-slate-200 md:flex lg:gap-5 lg:px-5">
            <button
              type="button"
              onClick={() => {
                soundEngine.playClick();
                setActiveModal('wardrobe');
              }}
              className="transition-colors hover:text-amber-400 whitespace-nowrap shrink-0"
            >
              옷장
            </button>
            <button
              type="button"
              onClick={() => {
                soundEngine.playClick();
                setActiveModal('leaderboard');
              }}
              className="transition-colors hover:text-amber-400 whitespace-nowrap shrink-0"
            >
              리더보드
            </button>
            <button
              type="button"
              onClick={() => {
                soundEngine.playClick();
                setActiveModal('history');
              }}
              className="transition-colors hover:text-amber-400 whitespace-nowrap shrink-0"
            >
              내 전적
            </button>
            <button
              type="button"
              onClick={() => {
                soundEngine.playClick();
                setActiveModal('controls');
              }}
              className="transition-colors hover:text-amber-400 whitespace-nowrap shrink-0"
            >
              조작법
            </button>
            <div className="h-4 w-px bg-white/15 shrink-0" aria-hidden="true" />
            <GraphicsQualityControl
              quality={graphicsQuality}
              onChange={handleChangeGraphicsQuality}
            />
            <div className="h-4 w-px bg-white/15 shrink-0" aria-hidden="true" />
            <BgmVolumeControl
              bgmEnabled={bgmEnabled}
              bgmVolume={bgmVolume}
              muted={muted}
              onToggleBgm={toggleBgm}
              onChangeBgmVolume={handleBgmVolumeChange}
              onToggleMute={toggleMute}
            />
          </nav>

          {/* Zone 3: Jelly Coin Wallet + Primary Account Action */}
          <div className="pointer-events-auto flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                soundEngine.playClick();
                setActiveModal('wardrobe');
              }}
              title="젤리 코인으로 옷장 상점에서 코스튬 해금하기"
              className="hud-panel flex items-center gap-1.5 rounded-xl border border-amber-400/35 px-3 py-2 text-xs font-extrabold text-amber-300 transition-colors hover:border-amber-300 hover:bg-amber-500/15 whitespace-nowrap shrink-0"
            >
              <Coins className="h-3.5 w-3.5 text-amber-400" />
              <span className="font-mono-num">{currentCoins.toLocaleString()} C</span>
            </button>

            {!authReady ? (
              <div className="hud-panel rounded-xl px-4 py-2 text-xs text-slate-300">연결 중...</div>
            ) : user ? (
              <div className="hud-panel flex items-center gap-3 rounded-xl px-4 py-2">
                <span className="max-w-[140px] truncate text-xs font-bold text-white">
                  {currentDisplayName}
                </span>
                <span className="font-mono-num text-xs font-bold text-amber-400">
                  {profile?.crowns ?? 0} 크라운
                </span>
                <button
                  type="button"
                  onClick={handleSignOut}
                  title="로그아웃"
                  aria-label="로그아웃"
                  className="text-slate-400 transition-colors hover:text-rose-400"
                >
                  <LogOut className="h-3.5 w-3.5" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                disabled={authLoading}
                onClick={handleSignIn}
                className="rounded-xl bg-white px-4 py-2 text-xs font-extrabold text-slate-900 shadow-md transition-colors hover:bg-slate-100 whitespace-nowrap shrink-0"
              >
                {authLoading ? '로그인 중...' : 'Google 로그인'}
              </button>
            )}
          </div>
        </header>
      )}

      {/* Mobile Secondary Quick Nav Strip (Only < md in Lobby) */}
      {isLobby && (
        <div className="pointer-events-auto fixed inset-x-0 top-16 z-20 flex justify-center px-3 md:hidden">
          <div className="hud-panel flex flex-wrap items-center justify-center gap-3 rounded-xl px-3 py-1.5 text-xs font-semibold text-slate-200">
            <button type="button" onClick={() => setActiveModal('wardrobe')}>
              옷장
            </button>
            <button type="button" onClick={() => setActiveModal('leaderboard')}>
              리더보드
            </button>
            <button type="button" onClick={() => setActiveModal('history')}>
              내 전적
            </button>
            <button type="button" onClick={() => setActiveModal('controls')}>
              조작법
            </button>
            <GraphicsQualityControl
              compact
              quality={graphicsQuality}
              onChange={handleChangeGraphicsQuality}
            />
            <BgmVolumeControl
              bgmEnabled={bgmEnabled}
              bgmVolume={bgmVolume}
              muted={muted}
              onToggleBgm={toggleBgm}
              onChangeBgmVolume={handleBgmVolumeChange}
              onToggleMute={toggleMute}
            />
          </div>
        </div>
      )}

      {/* Auth Error Toast */}
      {authError && (
        <div className="pointer-events-auto fixed left-1/2 top-20 z-50 -translate-x-1/2 rounded-xl border border-rose-500/40 bg-slate-900 px-4 py-2 text-xs text-rose-200 shadow-lg">
          {authError}
          <button
            type="button"
            onClick={() => setAuthError(null)}
            className="ml-3 font-bold text-white"
          >
            닫기
          </button>
        </div>
      )}

      {/* Room-Gated Entry Panel (Teacher Create Room by default on / & /teacher; Student Join Only on /student) */}
      {isLobby && activeModal !== 'wardrobe' && (
        <ClassroomPanel
          portal={portal}
          initialRoomCode={routeState.initialCode}
          room={room}
          myClientId={myClientId}
          connected={roomConnected}
          roomBusy={roomBusy}
          roomError={roomError}
          authError={authError}
          collapsed={lobbyPanelCollapsed}
          onToggleCollapsed={() => setLobbyPanelCollapsed((c) => !c)}
          defaultNickname={
            portal === 'teacher'
              ? profile?.displayName || '선생님'
              : profile?.displayName || (guestStore.displayName !== '텀블 러너' ? guestStore.displayName : '')
          }
          currentAppearance={currentAppearance}
          user={user}
          profile={profile}
          authReady={authReady}
          authLoading={authLoading}
          onSignIn={handleSignIn}
          onSignOut={handleSignOut}
          teacherDraftSettings={teacherDraftSettings}
          onChangeTeacherDraft={setTeacherDraftSettings}
          soloConfig={soloConfig}
          onChangeSoloConfig={setSoloConfig}
          onStartSoloMatch={handleStartSoloMatch}
          onCreateRoom={handleCreateRoom}
          onJoinRoom={handleJoinRoom}
          onLeaveRoom={handleLeaveRoom}
          onUpdateSettings={handleUpdateRoomSettings}
          onUpdateNickname={handleUpdateRoomNickname}
          onShuffleTeams={() => roomClientRef.current?.shuffleTeams()}
          onKickMember={handleKickMember}
          onKickDisconnected={handleKickDisconnected}
          onStartGame={() => roomClientRef.current?.startGame()}
          onOpenWardrobe={() => setActiveModal('wardrobe')}
          onOpenHistory={() => setActiveModal('history')}
          onNavigatePortal={handleNavigatePortal}
          onClearError={() => setRoomError(null)}
          onClearAuthError={() => setAuthError(null)}
        />
      )}

      {/* PUBG-style Waiting Plaza Play Controls when bottom panel is collapsed */}
      {isLobby && activeModal === 'none' && lobbyPanelCollapsed && (
        <div className="pointer-events-none fixed inset-x-0 bottom-14 z-10 flex items-end justify-between px-4 sm:px-6">
          {/* Mobile Virtual Joystick in Waiting Plaza */}
          <div
            ref={lobbyJoyBaseRef}
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId);
              lobbyJoyActiveRef.current = true;
              updateLobbyJoy(e.clientX, e.clientY);
            }}
            onPointerMove={(e) => {
              if (!lobbyJoyActiveRef.current) return;
              updateLobbyJoy(e.clientX, e.clientY);
            }}
            onPointerUp={() => {
              lobbyJoyActiveRef.current = false;
              engineRef.current?.setTouchInput(0, 0);
            }}
            onPointerCancel={() => {
              lobbyJoyActiveRef.current = false;
              engineRef.current?.setTouchInput(0, 0);
            }}
            className="hud-panel pointer-events-auto flex h-24 w-24 items-center justify-center rounded-full lg:hidden"
          >
            <div className="h-10 w-10 rounded-full bg-amber-400/75" />
          </div>

          {/* Desktop Subtle Plaza Controls Hint */}
          <div className="hud-panel mx-auto hidden items-center gap-3 rounded-xl px-4 py-2 text-xs text-slate-200 lg:flex">
            <span className="font-bold text-amber-300">
              {room ? `방 ${room.roomCode} 대기 광장` : '하늘 축제 대기 광장'}
            </span>
            <span aria-hidden="true">·</span>
            <span>WASD / 방향키 이동</span>
            <span aria-hidden="true">·</span>
            <span>Space 점프</span>
            <span aria-hidden="true">·</span>
            <span>Shift 다이브</span>
            <span aria-hidden="true">·</span>
            <span>드래그 / Q·E 시점</span>
          </div>

          {/* Mobile Jump & Dive Buttons in Waiting Plaza */}
          <div className="pointer-events-auto flex items-center gap-2 lg:hidden">
            <button
              type="button"
              onPointerDown={(e) => {
                e.preventDefault();
                engineRef.current?.triggerPlayerDive();
              }}
              className="hud-panel-strong flex h-14 w-14 items-center justify-center rounded-full text-xs font-extrabold text-sky-300 active:scale-95"
            >
              다이브
            </button>
            <button
              type="button"
              onPointerDown={(e) => {
                e.preventDefault();
                engineRef.current?.triggerPlayerJump();
              }}
              className="flex h-16 w-16 items-center justify-center rounded-full bg-amber-500 text-xs font-black text-slate-950 shadow-lg active:scale-95"
            >
              점프
            </button>
          </div>
        </div>
      )}

      {/* In-Game HUD */}
      {isInMatch && hud && (
        <GameHud
          hud={hud}
          roomCode={room?.roomCode || null}
          isRoomHost={isRoomHost}
          disconnectedMembers={
            room
              ? room.members.filter((m) => m.role === 'student' && !m.connected)
              : []
          }
          onKickMember={handleKickMember}
          bgmEnabled={bgmEnabled}
          bgmVolume={bgmVolume}
          muted={muted}
          onToggleBgm={toggleBgm}
          onChangeBgmVolume={handleBgmVolumeChange}
          onToggleMute={toggleMute}
          graphicsQuality={graphicsQuality}
          onChangeGraphicsQuality={handleChangeGraphicsQuality}
          onExitMatch={handleBackToLobby}
          onTouchMove={(x, z) => engineRef.current?.setTouchInput(x, z)}
          onJump={() => engineRef.current?.triggerPlayerJump()}
          onDive={() => engineRef.current?.triggerPlayerDive()}
          onSelectSpectateTarget={(id) => engineRef.current?.setSpectateTarget(id)}
          onCycleSpectateTarget={(delta) => engineRef.current?.cycleSpectateTarget(delta)}
          onAdvanceQuizSection={() => engineRef.current?.advanceQuizSectionEarly()}
        />
      )}

      {/* TalesRunner-style Quiz Gate Modal (Blocks gate passage until answered correctly) */}
      {isInMatch && hud && !hud.isSpectator && hud.quizState?.promptQuestion && (
        <QuizGateModal
          quizState={hud.quizState}
          onSubmitAnswer={(payload) =>
            Boolean(engineRef.current?.submitQuizAnswer(payload)?.correct)
          }
        />
      )}

      {/* Round Result & Final Podium Overlay */}
      {isResultOrPodium && roundSummary && (
        <RoundResultOverlay
          phase={phase}
          summary={roundSummary}
          syncingResult={syncingResult}
          isRoomMode={Boolean(room)}
          isRoomHost={isRoomHost}
          isSpectator={Boolean(hud?.isSpectator)}
          earnedCoins={lastMatchEarnedCoins}
          totalCoins={currentCoins}
          onNextRound={handleNextRound}
          onShowPodium={handleShowPodium}
          onRematch={handleRematch}
          onBackToLobby={handleBackToLobby}
        />
      )}

      {/* Modals */}
      {activeModal === 'wardrobe' && isLobby && (() => {
        const myRoomMember = room?.members.find((m) => m.clientId === myClientId);
        return (
          <WardrobeModal
            appearance={myRoomMember ? myRoomMember.appearance : currentAppearance}
            displayName={myRoomMember ? myRoomMember.nickname : currentDisplayName}
            coins={currentCoins}
            unlockedItems={currentUnlockedItems}
            isSignedIn={Boolean(user)}
            saving={savingProfile}
            onChangeLive={handleWardrobeLive}
            onSave={handleWardrobeSave}
            onClose={handleWardrobeClose}
          />
        );
      })()}

      {(activeModal === 'leaderboard' || activeModal === 'history') && (
        <LeaderboardModal
          initialTab={activeModal === 'history' ? 'history' : 'leaderboard'}
          currentUserId={user?.uid || null}
          profile={profile}
          localStats={guestStore}
          onSignIn={handleSignIn}
          onClose={() => setActiveModal('none')}
        />
      )}

      {activeModal === 'controls' && <ControlsModal onClose={() => setActiveModal('none')} />}
    </div>
  );
}
