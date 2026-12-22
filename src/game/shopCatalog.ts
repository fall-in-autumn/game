import { CharacterAppearance, HatType, PatternType, VisorStyle } from './types';

export type ShopCategory = 'color' | 'pattern' | 'visor' | 'hat';
export type ShopRarity = 'free' | 'rare' | 'epic' | 'legendary';

export interface ShopItemDef<T extends string = string> {
  /** Stable unlock ID persisted in user profile / guest store (e.g. "hat:cat_ears") */
  itemKey: string;
  category: ShopCategory;
  value: T;
  label: string;
  price: number;
  rarity: ShopRarity;
  description?: string;
}

export const SHOP_COLORS: ShopItemDef<string>[] = [
  // Starter (Free)
  { itemKey: 'color:#f43f5e', category: 'color', value: '#f43f5e', label: '코랄 로즈', price: 0, rarity: 'free' },
  { itemKey: 'color:#0ea5e9', category: 'color', value: '#0ea5e9', label: '스카이 블루', price: 0, rarity: 'free' },
  { itemKey: 'color:#f59e0b', category: 'color', value: '#f59e0b', label: '선샤인 골드', price: 0, rarity: 'free' },
  { itemKey: 'color:#10b981', category: 'color', value: '#10b981', label: '민트 에메랄드', price: 0, rarity: 'free' },
  { itemKey: 'color:#8b5cf6', category: 'color', value: '#8b5cf6', label: '로열 바이올렛', price: 0, rarity: 'free' },
  { itemKey: 'color:#f97316', category: 'color', value: '#f97316', label: '탠저린 오렌지', price: 0, rarity: 'free' },
  { itemKey: 'color:#f8fafc', category: 'color', value: '#f8fafc', label: '크림 화이트', price: 0, rarity: 'free' },
  { itemKey: 'color:#334155', category: 'color', value: '#334155', label: '미드나잇 슬레이트', price: 0, rarity: 'free' },
  // Premium Unlockables
  { itemKey: 'color:#06b6d4', category: 'color', value: '#06b6d4', label: '네온 시안', price: 80, rarity: 'rare' },
  { itemKey: 'color:#ec4899', category: 'color', value: '#ec4899', label: '핫 마젠타', price: 80, rarity: 'rare' },
  { itemKey: 'color:#84cc16', category: 'color', value: '#84cc16', label: '일렉트릭 라임', price: 90, rarity: 'rare' },
  { itemKey: 'color:#f9a8d4', category: 'color', value: '#f9a8d4', label: '체리 블라썸', price: 90, rarity: 'rare' },
  { itemKey: 'color:#eab308', category: 'color', value: '#eab308', label: '로열 골드', price: 120, rarity: 'epic' },
  { itemKey: 'color:#4f46e5', category: 'color', value: '#4f46e5', label: '갤럭시 인디고', price: 120, rarity: 'epic' },
  { itemKey: 'color:#34d399', category: 'color', value: '#34d399', label: '에메랄드 네온', price: 130, rarity: 'epic' },
  { itemKey: 'color:#0f172a', category: 'color', value: '#0f172a', label: '옵시디언 블랙', price: 150, rarity: 'legendary' },
];

export const SHOP_PATTERNS: ShopItemDef<PatternType>[] = [
  { itemKey: 'pattern:solid', category: 'pattern', value: 'solid', label: '단색', price: 0, rarity: 'free' },
  { itemKey: 'pattern:twotone', category: 'pattern', value: 'twotone', label: '투톤', price: 0, rarity: 'free' },
  { itemKey: 'pattern:stripe', category: 'pattern', value: 'stripe', label: '스트라이프', price: 0, rarity: 'free' },
  { itemKey: 'pattern:star', category: 'pattern', value: 'star', label: '별 패턴', price: 0, rarity: 'free' },
  { itemKey: 'pattern:checker', category: 'pattern', value: 'checker', label: '체커보드', price: 120, rarity: 'rare', description: '레이싱 체커 패턴' },
  { itemKey: 'pattern:heart', category: 'pattern', value: 'heart', label: '하트 패턴', price: 150, rarity: 'rare', description: '톡톡 튀는 하트 무늬' },
  { itemKey: 'pattern:lightning', category: 'pattern', value: 'lightning', label: '번개 패턴', price: 180, rarity: 'epic', description: '스피드 번개 지그재그' },
  { itemKey: 'pattern:galaxy', category: 'pattern', value: 'galaxy', label: '갤럭시 오로라', price: 250, rarity: 'legendary', description: '별빛이 빛나는 우주 성운' },
];

export const SHOP_VISORS: ShopItemDef<VisorStyle>[] = [
  { itemKey: 'visor:classic', category: 'visor', value: 'classic', label: '클래식', price: 0, rarity: 'free' },
  { itemKey: 'visor:happy', category: 'visor', value: 'happy', label: '스마일', price: 0, rarity: 'free' },
  { itemKey: 'visor:cool', category: 'visor', value: 'cool', label: '선글라스', price: 0, rarity: 'free' },
  { itemKey: 'visor:wink', category: 'visor', value: 'wink', label: '윙크', price: 0, rarity: 'free' },
  { itemKey: 'visor:star_eyes', category: 'visor', value: 'star_eyes', label: '별빛 눈', price: 120, rarity: 'rare', description: '반짝이는 황금 별 눈동자' },
  { itemKey: 'visor:heart_eyes', category: 'visor', value: 'heart_eyes', label: '하트 눈', price: 140, rarity: 'rare', description: '사랑스러운 핑크 하트 눈' },
  { itemKey: 'visor:cyber', category: 'visor', value: 'cyber', label: '사이버 바이저', price: 180, rarity: 'epic', description: '네온 시안 발광 미래형 고글' },
  { itemKey: 'visor:laser', category: 'visor', value: 'laser', label: '레이저 아이', price: 220, rarity: 'legendary', description: '강렬하게 빛나는 루비 아이' },
];

export const SHOP_HATS: ShopItemDef<HatType>[] = [
  { itemKey: 'hat:none', category: 'hat', value: 'none', label: '없음', price: 0, rarity: 'free' },
  { itemKey: 'hat:crown', category: 'hat', value: 'crown', label: '크라운', price: 0, rarity: 'free' },
  { itemKey: 'hat:cap', category: 'hat', value: 'cap', label: '캡 모자', price: 0, rarity: 'free' },
  { itemKey: 'hat:antenna', category: 'hat', value: 'antenna', label: '안테나', price: 0, rarity: 'free' },
  { itemKey: 'hat:halo', category: 'hat', value: 'halo', label: '헤일로', price: 0, rarity: 'free' },
  { itemKey: 'hat:horns', category: 'hat', value: 'horns', label: '뿔', price: 0, rarity: 'free' },
  { itemKey: 'hat:cat_ears', category: 'hat', value: 'cat_ears', label: '고양이 귀', price: 150, rarity: 'rare', description: '귀여운 3D 고양이 귀' },
  { itemKey: 'hat:propeller', category: 'hat', value: 'propeller', label: '프로펠러 모자', price: 180, rarity: 'rare', description: '빙글빙글 돌아가는 프로펠러 캡' },
  { itemKey: 'hat:party_hat', category: 'hat', value: 'party_hat', label: '파티 고깔', price: 200, rarity: 'epic', description: '알록달록 축제 고깔모자' },
  { itemKey: 'hat:wizard', category: 'hat', value: 'wizard', label: '마법사 모자', price: 260, rarity: 'epic', description: '별빛 밴드 마법사 모자' },
  { itemKey: 'hat:astronaut', category: 'hat', value: 'astronaut', label: '우주 헬멧', price: 320, rarity: 'legendary', description: '투명 돔 + 골드 바이저 헬멧' },
  { itemKey: 'hat:diamond_crown', category: 'hat', value: 'diamond_crown', label: '다이아 왕관', price: 450, rarity: 'legendary', description: '빛나는 전설의 다이아몬드 왕관' },
];

export const ALL_SHOP_ITEMS: ShopItemDef[] = [
  ...SHOP_COLORS,
  ...SHOP_PATTERNS,
  ...SHOP_VISORS,
  ...SHOP_HATS,
];

export const SHOP_ITEM_MAP: Record<string, ShopItemDef> = ALL_SHOP_ITEMS.reduce(
  (acc, item) => {
    acc[item.itemKey] = item;
    return acc;
  },
  {} as Record<string, ShopItemDef>
);

export const VALID_UNLOCK_KEYS = new Set<string>(
  ALL_SHOP_ITEMS.filter((i) => i.price > 0).map((i) => i.itemKey)
);

export function sanitizeUnlockedItems(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const dedup = new Set<string>();
  for (const v of raw) {
    if (typeof v === 'string' && VALID_UNLOCK_KEYS.has(v)) {
      dedup.add(v);
    }
  }
  return Array.from(dedup).slice(0, 64);
}

export function isItemUnlocked(itemKey: string, unlockedItems: readonly string[]): boolean {
  const item = SHOP_ITEM_MAP[itemKey];
  if (!item || item.price <= 0) return true;
  return unlockedItems.includes(itemKey);
}

/**
 * Returns the unique list of locked shop items currently selected in a preview appearance.
 */
export function getLockedItemsInAppearance(
  appearance: CharacterAppearance,
  unlockedItems: readonly string[]
): ShopItemDef[] {
  const keysToCheck: string[] = [
    `color:${appearance.bodyColor.toLowerCase()}`,
    `pattern:${appearance.pattern}`,
    `visor:${appearance.visorStyle}`,
    `hat:${appearance.hatType}`,
  ];
  if (appearance.pattern !== 'solid') {
    keysToCheck.push(`color:${appearance.patternColor.toLowerCase()}`);
  }

  const locked: ShopItemDef[] = [];
  const seen = new Set<string>();
  for (const key of keysToCheck) {
    if (seen.has(key)) continue;
    seen.add(key);
    const def = SHOP_ITEM_MAP[key];
    if (def && def.price > 0 && !unlockedItems.includes(key)) {
      locked.push(def);
    }
  }
  return locked;
}

/**
 * Calculates Jelly Coin reward for answering a quiz gate correctly.
 * Rewards accuracy (first-try bonus), speed, and consecutive first-try streaks!
 */
export function calculateQuizAnswerCoins(params: {
  remainingSec: number;
  limitSec: number;
  wrongAttempts: number;
  nextOneShotStreak: number;
}): {
  totalCoins: number;
  baseCoins: number;
  oneShotBonus: number;
  speedBonus: number;
  streakBonus: number;
} {
  const baseCoins = 20;
  const isOneShot = params.wrongAttempts === 0;
  const oneShotBonus = isOneShot ? 15 : 0;
  const ratio = Math.max(0, Math.min(1, params.remainingSec / Math.max(1, params.limitSec)));
  const speedBonus = Math.round(ratio * 20);
  const streakBonus =
    isOneShot && params.nextOneShotStreak >= 2
      ? Math.min(40, (params.nextOneShotStreak - 1) * 10)
      : 0;
  return {
    totalCoins: baseCoins + oneShotBonus + speedBonus + streakBonus,
    baseCoins,
    oneShotBonus,
    speedBonus,
    streakBonus,
  };
}

/**
 * Calculates end-of-match Jelly Coin bonus based on placement & mode.
 */
export function calculateMatchFinishCoins(params: {
  mode: string;
  placement: number;
  wonCrown: boolean;
}): number {
  if (params.mode === 'quiz_relay') {
    if (params.wonCrown || params.placement === 1) return 150;
    if (params.placement === 2) return 100;
    if (params.placement === 3) return 70;
    return 40;
  }
  if (params.wonCrown || params.placement === 1) return 120;
  if (params.placement <= 3) return 60;
  return 30;
}
