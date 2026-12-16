import { initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider, signInWithPopup, signOut, User } from 'firebase/auth';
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

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
const googleProvider = new GoogleAuthProvider();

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
const VALID_PATTERNS: PatternType[] = ['solid', 'twotone', 'stripe', 'star'];
const VALID_VISORS: VisorStyle[] = ['classic', 'happy', 'cool', 'wink'];
const VALID_HATS: HatType[] = ['none', 'crown', 'cap', 'antenna', 'halo', 'horns'];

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

export async function signInWithGoogle(): Promise<User> {
  const result = await signInWithPopup(auth, googleProvider);
  return result.user;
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
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${uid}`);
  }
}

export async function saveUserCustomization(
  uid: string,
  displayName: string,
  appearance: CharacterAppearance
): Promise<{ displayName: string; appearance: CharacterAppearance }> {
  const cleanName = sanitizeDisplayName(displayName);
  const cleanApp = sanitizeAppearance(appearance);
  const userRef = doc(db, 'users', uid);
  const lbRef = doc(db, 'leaderboard', uid);

  try {
    const batch = writeBatch(db);
    batch.update(userRef, {
      displayName: cleanName,
      bodyColor: cleanApp.bodyColor,
      pattern: cleanApp.pattern,
      patternColor: cleanApp.patternColor,
      visorStyle: cleanApp.visorStyle,
      hatType: cleanApp.hatType,
      updatedAt: serverTimestamp(),
    });
    batch.update(lbRef, {
      displayName: cleanName,
      bodyColor: cleanApp.bodyColor,
      hatType: cleanApp.hatType,
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
    return { displayName: cleanName, appearance: cleanApp };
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
    wonCrown,
    roundsQualifiedDelta,
    bestRaceMsInMatch,
    teamName,
  } = input;

  const uid = profile.uid;
  const safeEarned = Math.max(0, Math.min(100000, Math.round(earnedScore)));
  const safePlacement = Math.max(1, Math.min(20, Math.round(placement)));
  const safeTeamName = teamName.trim().slice(0, 32);

  const nextCrowns = profile.crowns + (wonCrown ? 1 : 0);
  const nextTotalScore = profile.totalScore + safeEarned;
  const nextSoloWins = profile.soloWins + (wonCrown && mode === 'solo_knockout' ? 1 : 0);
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
