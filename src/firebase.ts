import { initializeApp } from 'firebase/app';
import {
  getAuth,
  getRedirectResult,
  GoogleAuthProvider,
  signInWithPopup,
  signInWithRedirect,
  signOut,
  User,
} from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  getFirestore,
  limit,
  query,
  serverTimestamp,
  where,
  writeBatch,
} from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';
import {
  CharacterAppearance,
  DEFAULT_APPEARANCE,
  GameMode,
  HatType,
  LeaderboardEntryDoc,
  MatchRecordDoc,
  PatternType,
  UserProfileDoc,
  VisorStyle,
} from './game/types';
import { sanitizeUnlockedItems } from './game/shopCatalog';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

async function testConnection(): Promise<void> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}
testConnection();

// Blueprint-synchronized validation helpers
const HEX_REGEX = /^#[0-9a-fA-F]{6}$/;
const VALID_PATTERNS: PatternType[] = [
  'solid',
  'twotone',
  'stripe',
  'star',
  'checker',
  'heart',
  'lightning',
  'galaxy',
];
const VALID_VISORS: VisorStyle[] = [
  'classic',
  'happy',
  'cool',
  'wink',
  'star_eyes',
  'heart_eyes',
  'cyber',
  'laser',
];
const VALID_HATS: HatType[] = [
  'none',
  'crown',
  'cap',
  'antenna',
  'halo',
  'horns',
  'cat_ears',
  'propeller',
  'party_hat',
  'wizard',
  'astronaut',
  'diamond_crown',
];

export function sanitizeDisplayName(raw: string): string {
  const trimmed = raw.trim().replace(/\s+/g, ' ').slice(0, 32);
  return trimmed.length > 0 ? trimmed : '러너';
}

export function sanitizeAppearance(input: Partial<CharacterAppearance>): CharacterAppearance {
  return {
    bodyColor:
      typeof input.bodyColor === 'string' && HEX_REGEX.test(input.bodyColor)
        ? input.bodyColor.toLowerCase()
        : DEFAULT_APPEARANCE.bodyColor,
    pattern: VALID_PATTERNS.includes(input.pattern as PatternType)
      ? (input.pattern as PatternType)
      : DEFAULT_APPEARANCE.pattern,
    patternColor:
      typeof input.patternColor === 'string' && HEX_REGEX.test(input.patternColor)
        ? input.patternColor.toLowerCase()
        : DEFAULT_APPEARANCE.patternColor,
    visorStyle: VALID_VISORS.includes(input.visorStyle as VisorStyle)
      ? (input.visorStyle as VisorStyle)
      : DEFAULT_APPEARANCE.visorStyle,
    hatType: VALID_HATS.includes(input.hatType as HatType)
      ? (input.hatType as HatType)
      : DEFAULT_APPEARANCE.hatType,
  };
}

export async function consumePendingRedirectLogin(): Promise<User | null> {
  try {
    const result = await getRedirectResult(auth);
    return result?.user ?? null;
  } catch (err) {
    console.error('Redirect login check failed:', err);
    return null;
  }
}

export function formatAuthError(err: unknown): string | null {
  const code =
    typeof err === 'object' && err !== null && 'code' in err
      ? String((err as { code?: unknown }).code || '')
      : '';
  const msg = err instanceof Error ? err.message : String(err || '');

  if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
    return null;
  }
  if (code === 'auth/unauthorized-domain' || msg.includes('unauthorized-domain')) {
    const host = typeof window !== 'undefined' ? window.location.hostname : '';
    return `현재 주소(${host})가 Firebase 승인 도메인에 없습니다. Firebase 콘솔 → Authentication → Settings → 승인된 도메인에 '${host}'을 추가해 주세요.`;
  }
  if (code === 'auth/popup-blocked' || msg.includes('popup-blocked')) {
    return '브라우저에서 로그인 팝업이 차단되었습니다. 주소창의 팝업 차단을 해제한 뒤 다시 시도해 주세요.';
  }
  if (code === 'auth/operation-not-allowed') {
    return 'Firebase 콘솔에서 Google 로그인 기능이 켜져 있지 않습니다. Authentication → Sign-in method에서 Google을 활성화해 주세요.';
  }
  if (code === 'auth/network-request-failed') {
    return '네트워크 연결이 불안정합니다. 인터넷 연결을 확인한 뒤 다시 시도해 주세요.';
  }
  if (code === 'auth/internal-error' || code === 'auth/web-storage-unsupported') {
    return '브라우저의 타사 쿠키 또는 스토리지가 차단되어 로그인할 수 없습니다. 새 탭에서 열거나 쿠키를 허용해 주세요.';
  }
  return `Google 로그인에 실패했습니다${code ? ` (${code})` : ''}. 잠시 후 다시 시도해 주세요.`;
}

export async function signInWithGoogle(): Promise<User | null> {
  try {
    const result = await signInWithPopup(auth, googleProvider);
    return result.user;
  } catch (err) {
    const code =
      typeof err === 'object' && err !== null && 'code' in err
        ? String((err as { code?: unknown }).code || '')
        : '';
    const isTopLevelWindow = typeof window !== 'undefined' && window.self === window.top;
    // On standalone mobile/desktop sites (Netlify/GitHub Pages), fall back to redirect if popup is blocked
    if (
      isTopLevelWindow &&
      (code === 'auth/popup-blocked' || code === 'auth/operation-not-supported-in-this-environment')
    ) {
      await signInWithRedirect(auth, googleProvider);
      return null;
    }
    throw err;
  }
}

export async function signOutAccount(): Promise<void> {
  await signOut(auth);
}

export async function loadOrCreateUserProfile(
  user: User,
  fallbackAppearance: CharacterAppearance
): Promise<UserProfileDoc> {
  const uid = user.uid;
  const userRef = doc(db, 'users', uid);
  const lbRef = doc(db, 'leaderboard', uid);

  try {
    const snap = await getDoc(userRef);
    if (snap.exists()) {
      const data = snap.data();
      const appearance = sanitizeAppearance(data);
      return {
        uid,
        displayName: sanitizeDisplayName(String(data.displayName || user.displayName || '러너')),
        ...appearance,
        crowns: Number(data.crowns) || 0,
        totalScore: Number(data.totalScore) || 0,
        soloWins: Number(data.soloWins) || 0,
        teamWins: Number(data.teamWins) || 0,
        matchesPlayed: Number(data.matchesPlayed) || 0,
        roundsQualified: Number(data.roundsQualified) || 0,
        bestRaceMs: Number(data.bestRaceMs) || 0,
        coins: Math.max(0, Math.trunc(Number(data.coins) || 0)),
        unlockedItems: sanitizeUnlockedItems(data.unlockedItems),
      };
    }

    // Create initial profile & leaderboard entry atomically
    const cleanAppearance = sanitizeAppearance(fallbackAppearance);
    const displayName = sanitizeDisplayName(user.displayName || '텀블 러너');

    const batch = writeBatch(db);
    batch.set(userRef, {
      uid,
      displayName,
      ...cleanAppearance,
      crowns: 0,
      totalScore: 0,
      soloWins: 0,
      teamWins: 0,
      matchesPlayed: 0,
      roundsQualified: 0,
      bestRaceMs: 0,
      coins: 0,
      unlockedItems: [],
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.set(lbRef, {
      uid,
      displayName,
      bodyColor: cleanAppearance.bodyColor,
      hatType: cleanAppearance.hatType,
      crowns: 0,
      totalScore: 0,
      teamWins: 0,
      bestRaceMs: 0,
      matchesPlayed: 0,
      isPublic: true,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await batch.commit();

    return {
      uid,
      displayName,
      ...cleanAppearance,
      crowns: 0,
      totalScore: 0,
      soloWins: 0,
      teamWins: 0,
      matchesPlayed: 0,
      roundsQualified: 0,
      bestRaceMs: 0,
      coins: 0,
      unlockedItems: [],
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${uid}`);
  }
}

export async function saveUserCustomization(
  uid: string,
  displayName: string,
  appearance: CharacterAppearance,
  wallet?: { coins: number; unlockedItems: string[] }
): Promise<{
  displayName: string;
  appearance: CharacterAppearance;
  coins?: number;
  unlockedItems?: string[];
}> {
  const cleanName = sanitizeDisplayName(displayName);
  const cleanApp = sanitizeAppearance(appearance);
  const userRef = doc(db, 'users', uid);
  const lbRef = doc(db, 'leaderboard', uid);

  const userPatch: Record<string, unknown> = {
    displayName: cleanName,
    bodyColor: cleanApp.bodyColor,
    pattern: cleanApp.pattern,
    patternColor: cleanApp.patternColor,
    visorStyle: cleanApp.visorStyle,
    hatType: cleanApp.hatType,
    updatedAt: serverTimestamp(),
  };

  let safeCoins: number | undefined;
  let safeUnlocked: string[] | undefined;
  if (wallet) {
    safeCoins = Math.max(0, Math.min(10000000, Math.trunc(wallet.coins)));
    safeUnlocked = sanitizeUnlockedItems(wallet.unlockedItems);
    userPatch.coins = safeCoins;
    userPatch.unlockedItems = safeUnlocked;
  }

  try {
    const batch = writeBatch(db);
    batch.update(userRef, userPatch);
    batch.update(lbRef, {
      displayName: cleanName,
      bodyColor: cleanApp.bodyColor,
      hatType: cleanApp.hatType,
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
    return {
      displayName: cleanName,
      appearance: cleanApp,
      coins: safeCoins,
      unlockedItems: safeUnlocked,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${uid}`);
  }
}

export async function flushUserCoins(
  uid: string,
  currentCoins: number,
  earnedDelta: number
): Promise<number> {
  const safeDelta = Math.max(0, Math.min(1500, Math.trunc(earnedDelta)));
  const nextCoins = Math.max(0, Math.min(10000000, Math.trunc(currentCoins) + safeDelta));
  if (safeDelta <= 0) return nextCoins;
  const userRef = doc(db, 'users', uid);
  try {
    const batch = writeBatch(db);
    batch.update(userRef, {
      coins: nextCoins,
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
    return nextCoins;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${uid}`);
  }
}

export interface MatchOutcomeInput {
  profile: UserProfileDoc;
  mode: GameMode;
  roundCount: number;
  placement: number;
  earnedScore: number;
  earnedCoins?: number;
  wonCrown: boolean;
  roundsQualifiedDelta: number;
  bestRaceMsInMatch: number | null;
  teamName: string;
}

export async function recordMatchOutcome(input: MatchOutcomeInput): Promise<UserProfileDoc> {
  const {
    profile,
    mode,
    roundCount,
    placement,
    earnedScore,
    earnedCoins = 0,
    wonCrown,
    roundsQualifiedDelta,
    bestRaceMsInMatch,
    teamName,
  } = input;

  const uid = profile.uid;
  const safeEarned = Math.max(0, Math.min(100000, Math.round(earnedScore)));
  const safeCoinsDelta = Math.max(0, Math.min(2000, Math.round(earnedCoins)));
  const safePlacement = Math.max(1, Math.min(20, Math.round(placement)));
  const safeTeamName = teamName.trim().slice(0, 32);

  const nextCrowns = profile.crowns + (wonCrown ? 1 : 0);
  const nextTotalScore = profile.totalScore + safeEarned;
  const nextCoins = Math.min(10000000, (profile.coins || 0) + safeCoinsDelta);
  const nextSoloWins =
    profile.soloWins + (wonCrown && mode !== 'team_cumulative' ? 1 : 0);
  const nextTeamWins = profile.teamWins + (wonCrown && mode === 'team_cumulative' ? 1 : 0);
  const nextMatchesPlayed = profile.matchesPlayed + 1;
  const nextRoundsQualified = profile.roundsQualified + Math.max(0, roundsQualifiedDelta);
  const nextBestRaceMs =
    bestRaceMsInMatch && bestRaceMsInMatch > 0
      ? profile.bestRaceMs === 0
        ? bestRaceMsInMatch
        : Math.min(profile.bestRaceMs, bestRaceMsInMatch)
      : profile.bestRaceMs;

  const userRef = doc(db, 'users', uid);
  const lbRef = doc(db, 'leaderboard', uid);
  const matchId = `m_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const matchRef = doc(db, 'users', uid, 'matches', matchId);

  try {
    const batch = writeBatch(db);
    batch.update(userRef, {
      crowns: nextCrowns,
      totalScore: nextTotalScore,
      soloWins: nextSoloWins,
      teamWins: nextTeamWins,
      matchesPlayed: nextMatchesPlayed,
      roundsQualified: nextRoundsQualified,
      bestRaceMs: nextBestRaceMs,
      coins: nextCoins,
      updatedAt: serverTimestamp(),
    });
    batch.update(lbRef, {
      crowns: nextCrowns,
      totalScore: nextTotalScore,
      teamWins: nextTeamWins,
      bestRaceMs: nextBestRaceMs,
      matchesPlayed: nextMatchesPlayed,
      updatedAt: serverTimestamp(),
    });
    batch.set(matchRef, {
      uid,
      mode,
      roundCount,
      placement: safePlacement,
      earnedScore: safeEarned,
      wonCrown,
      teamName: safeTeamName,
      createdAt: serverTimestamp(),
    });
    await batch.commit();

    return {
      ...profile,
      crowns: nextCrowns,
      totalScore: nextTotalScore,
      soloWins: nextSoloWins,
      teamWins: nextTeamWins,
      matchesPlayed: nextMatchesPlayed,
      roundsQualified: nextRoundsQualified,
      bestRaceMs: nextBestRaceMs,
      coins: nextCoins,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${uid}/matches/${matchId}`);
  }
}

export async function fetchLeaderboard(): Promise<LeaderboardEntryDoc[]> {
  const path = 'leaderboard';
  try {
    const q = query(collection(db, path), where('isPublic', '==', true), limit(50));
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        uid: String(data.uid || d.id),
        displayName: String(data.displayName || '러너'),
        bodyColor: String(data.bodyColor || '#f43f5e'),
        hatType: (data.hatType as HatType) || 'none',
        crowns: Number(data.crowns) || 0,
        totalScore: Number(data.totalScore) || 0,
        teamWins: Number(data.teamWins) || 0,
        bestRaceMs: Number(data.bestRaceMs) || 0,
        matchesPlayed: Number(data.matchesPlayed) || 0,
        isPublic: Boolean(data.isPublic),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchUserMatchHistory(uid: string): Promise<MatchRecordDoc[]> {
  const path = `users/${uid}/matches`;
  try {
    const q = query(
      collection(db, 'users', uid, 'matches'),
      where('uid', '==', uid),
      limit(30)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => {
        const data = d.data();
        const ts = data.createdAt?.toMillis ? data.createdAt.toMillis() : 0;
        return {
          id: d.id,
          uid: String(data.uid || uid),
          mode: (data.mode as GameMode) || 'solo_knockout',
          roundCount: Number(data.roundCount) || 1,
          placement: Number(data.placement) || 1,
          earnedScore: Number(data.earnedScore) || 0,
          wonCrown: Boolean(data.wonCrown),
          teamName: String(data.teamName || ''),
          createdAtMs: ts,
        };
      })
      .sort((a, b) => (b.createdAtMs || 0) - (a.createdAtMs || 0))
      .slice(0, 12);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}
