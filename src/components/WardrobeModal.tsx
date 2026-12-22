import React, { useMemo, useState } from 'react';
import { Check, Coins, Lock, RotateCcw, ShoppingBag, Sparkles, X } from 'lucide-react';
import { CharacterAppearance } from '../game/types';
import {
  getLockedItemsInAppearance,
  isItemUnlocked,
  SHOP_COLORS,
  SHOP_HATS,
  SHOP_PATTERNS,
  SHOP_VISORS,
  ShopItemDef,
  ShopRarity,
} from '../game/shopCatalog';
import { soundEngine } from '../game/audio';

interface WardrobeModalProps {
  appearance: CharacterAppearance;
  displayName: string;
  coins: number;
  unlockedItems: string[];
  isSignedIn: boolean;
  saving: boolean;
  onChangeLive: (appearance: CharacterAppearance, displayName: string) => void;
  onSave: (
    appearance: CharacterAppearance,
    displayName: string,
    purchaseItems?: ShopItemDef[]
  ) => Promise<void>;
  onClose: () => void;
}

function rarityBadgeClass(rarity: ShopRarity): string {
  switch (rarity) {
    case 'legendary':
      return 'border-cyan-400/50 bg-cyan-500/15 text-cyan-200';
    case 'epic':
      return 'border-violet-400/50 bg-violet-500/15 text-violet-200';
    case 'rare':
      return 'border-amber-400/40 bg-amber-500/10 text-amber-200';
    default:
      return 'border-white/10 bg-slate-900/70 text-slate-300';
  }
}

export const WardrobeModal: React.FC<WardrobeModalProps> = ({
  appearance,
  displayName,
  coins,
  unlockedItems,
  isSignedIn,
  saving,
  onChangeLive,
  onSave,
  onClose,
}) => {
  const [draftApp, setDraftApp] = useState<CharacterAppearance>(appearance);
  const [draftName, setDraftName] = useState<string>(displayName);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  const lockedSelected = useMemo(
    () => getLockedItemsInAppearance(draftApp, unlockedItems),
    [draftApp, unlockedItems]
  );
  const totalPurchaseCost = useMemo(
    () => lockedSelected.reduce((sum, item) => sum + item.price, 0),
    [lockedSelected]
  );
  const canAfford = coins >= totalPurchaseCost;

  const hasUnsavedChanges =
    draftName !== displayName ||
    draftApp.bodyColor.toLowerCase() !== appearance.bodyColor.toLowerCase() ||
    draftApp.pattern !== appearance.pattern ||
    draftApp.patternColor.toLowerCase() !== appearance.patternColor.toLowerCase() ||
    draftApp.visorStyle !== appearance.visorStyle ||
    draftApp.hatType !== appearance.hatType;

  const patch = (next: Partial<CharacterAppearance>) => {
    soundEngine.playClick();
    const updated = { ...draftApp, ...next };
    setDraftApp(updated);
    setSavedNotice(null);
    onChangeLive(updated, draftName);
  };

  const handleNameChange = (val: string) => {
    const clipped = val.slice(0, 32);
    setDraftName(clipped);
    setSavedNotice(null);
    onChangeLive(draftApp, clipped);
  };

  const handleRevertLockedOnly = () => {
    soundEngine.playClick();
    const reverted: CharacterAppearance = {
      bodyColor: isItemUnlocked(`color:${draftApp.bodyColor.toLowerCase()}`, unlockedItems)
        ? draftApp.bodyColor
        : appearance.bodyColor,
      pattern: isItemUnlocked(`pattern:${draftApp.pattern}`, unlockedItems)
        ? draftApp.pattern
        : appearance.pattern,
      patternColor: isItemUnlocked(`color:${draftApp.patternColor.toLowerCase()}`, unlockedItems)
        ? draftApp.patternColor
        : appearance.patternColor,
      visorStyle: isItemUnlocked(`visor:${draftApp.visorStyle}`, unlockedItems)
        ? draftApp.visorStyle
        : appearance.visorStyle,
      hatType: isItemUnlocked(`hat:${draftApp.hatType}`, unlockedItems)
        ? draftApp.hatType
        : appearance.hatType,
    };
    setDraftApp(reverted);
    setSavedNotice(null);
    onChangeLive(reverted, draftName);
  };

  const handleSaveOrPurchase = async () => {
    if (lockedSelected.length > 0 && !canAfford) return;
    if (lockedSelected.length > 0) {
      soundEngine.playVictory();
    } else {
      soundEngine.playQualify();
    }
    await onSave(draftApp, draftName, lockedSelected.length > 0 ? lockedSelected : undefined);
    setSavedNotice(lockedSelected.length > 0 ? '구매 및 장착 완료!' : '저장 완료!');
    setTimeout(() => setSavedNotice(null), 2000);
  };

  const unlockedCount = unlockedItems.length;
  const totalPremiumCount =
    SHOP_COLORS.filter((i) => i.price > 0).length +
    SHOP_PATTERNS.filter((i) => i.price > 0).length +
    SHOP_VISORS.filter((i) => i.price > 0).length +
    SHOP_HATS.filter((i) => i.price > 0).length;

  return (
    <div className="pointer-events-auto fixed inset-y-0 right-0 z-30 flex w-full max-w-md flex-col justify-center p-4 sm:p-6">
      <div className="hud-panel-strong flex max-h-[88vh] flex-col overflow-hidden rounded-2xl shadow-2xl">
        {/* Header + Coin Wallet */}
        <div className="border-b border-white/10 px-5 py-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <h2 className="font-display text-lg font-bold text-white">캐릭터 옷장 · 상점</h2>
                <span className="font-mono-num rounded-md bg-white/10 px-1.5 py-0.5 text-[10px] font-bold text-slate-300">
                  해금 {unlockedCount}/{totalPremiumCount}
                </span>
              </div>
              <p className="mt-0.5 text-[11px] text-slate-400">
                {lockedSelected.length > 0
                  ? '미보유 아이템을 미리 착용 중입니다 · 구매 후 장착할 수 있어요'
                  : hasUnsavedChanges
                    ? '미리보기 중 · 저장하지 않고 닫으면 원래 모습으로 돌아갑니다'
                    : isSignedIn
                      ? '보유 코인과 옷장 아이템이 온라인 계정에 저장됩니다'
                      : '퀴즈 정답·연속 원샷으로 젤리 코인을 모아 아이템을 해금하세요!'}
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="닫기"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-white/10 hover:text-white"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          <div className="mt-3 flex items-center justify-between gap-2 rounded-xl border border-amber-400/35 bg-amber-500/10 px-3.5 py-2">
            <div className="flex items-center gap-2">
              <Coins className="h-4 w-4 text-amber-400" />
              <span className="text-xs font-bold text-amber-200">보유 젤리 코인</span>
            </div>
            <span className="font-mono-num text-base font-black text-amber-300">
              {coins.toLocaleString()} C
            </span>
          </div>
        </div>

        {/* Scrollable Customization Sections */}
        <div className="custom-scroll flex-1 space-y-5 overflow-y-auto px-5 py-4">
          <div>
            <label htmlFor="runner-name" className="block text-xs font-semibold text-slate-300">
              러너 닉네임 (최대 32자)
            </label>
            <input
              id="runner-name"
              type="text"
              maxLength={32}
              value={draftName}
              onChange={(e) => handleNameChange(e.target.value)}
              placeholder="닉네임을 입력하세요"
              className="mt-1.5 w-full rounded-xl border border-white/15 bg-slate-900 px-3.5 py-2.5 text-sm font-medium text-white outline-none transition-colors focus:border-amber-400"
            />
          </div>

          {/* Body Color */}
          <div>
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-300">바디 컬러</span>
              <span className="text-[10px] font-semibold text-slate-400">기본 8 + 스페셜 8</span>
            </div>
            <div className="mt-2 grid grid-cols-4 gap-2">
              {SHOP_COLORS.map((sw) => {
                const active = draftApp.bodyColor.toLowerCase() === sw.value.toLowerCase();
                const unlocked = isItemUnlocked(sw.itemKey, unlockedItems);
                return (
                  <button
                    key={sw.itemKey}
                    type="button"
                    onClick={() => patch({ bodyColor: sw.value })}
                    title={unlocked ? sw.label : `${sw.label} (${sw.price} C)`}
                    className={`relative flex h-10 flex-col items-center justify-center rounded-xl border transition-transform ${
                      active
                        ? 'scale-105 border-white ring-2 ring-amber-400'
                        : 'border-white/15 hover:scale-105'
                    }`}
                    style={{ backgroundColor: sw.value }}
                  >
                    {active && unlocked && (
                      <Check
                        className={`h-4 w-4 drop-shadow ${
                          sw.value === '#0f172a' || sw.value === '#334155' || sw.value === '#4f46e5'
                            ? 'text-white'
                            : 'text-slate-950'
                        }`}
                      />
                    )}
                    {!unlocked && (
                      <span className="font-mono-num flex items-center gap-0.5 rounded-md bg-slate-950/85 px-1.5 py-0.5 text-[9px] font-extrabold text-amber-300 shadow">
                        <Lock className="h-2.5 w-2.5" />
                        {sw.price}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Pattern Style */}
          <div>
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-300">패턴 스타일</span>
              <span className="text-[10px] font-semibold text-slate-400">눌러서 3D 미리보기</span>
            </div>
            <div className="mt-2 grid grid-cols-2 gap-1.5 rounded-xl bg-slate-950/70 p-1.5">
              {SHOP_PATTERNS.map((p) => {
                const active = draftApp.pattern === p.value;
                const unlocked = isItemUnlocked(p.itemKey, unlockedItems);
                return (
                  <button
                    key={p.itemKey}
                    type="button"
                    onClick={() => patch({ pattern: p.value })}
                    className={`flex items-center justify-between gap-1.5 rounded-lg border px-2.5 py-2 text-xs font-semibold transition-colors ${
                      active
                        ? 'border-amber-400 bg-slate-800 text-amber-300'
                        : unlocked
                          ? 'border-transparent bg-slate-900/70 text-slate-300 hover:text-white'
                          : `${rarityBadgeClass(p.rarity)} hover:brightness-110`
                    }`}
                  >
                    <span className="truncate">{p.label}</span>
                    {!unlocked ? (
                      <span className="font-mono-num flex shrink-0 items-center gap-0.5 text-[10px] font-extrabold text-amber-300">
                        <Lock className="h-2.5 w-2.5" />
                        {p.price}
                      </span>
                    ) : p.price > 0 ? (
                      <Sparkles className="h-3 w-3 shrink-0 text-amber-300" />
                    ) : null}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Pattern Point Color */}
          {draftApp.pattern !== 'solid' && (
            <div>
              <span className="block text-xs font-semibold text-slate-300">패턴 포인트 컬러</span>
              <div className="mt-2 grid grid-cols-4 gap-2">
                {SHOP_COLORS.map((sw) => {
                  const active = draftApp.patternColor.toLowerCase() === sw.value.toLowerCase();
                  const unlocked = isItemUnlocked(sw.itemKey, unlockedItems);
                  return (
                    <button
                      key={`pat_${sw.itemKey}`}
                      type="button"
                      onClick={() => patch({ patternColor: sw.value })}
                      title={unlocked ? sw.label : `${sw.label} (${sw.price} C)`}
                      className={`relative flex h-9 items-center justify-center rounded-lg border transition-transform ${
                        active
                          ? 'scale-105 border-white ring-2 ring-amber-400'
                          : 'border-white/15 hover:scale-105'
                      }`}
                      style={{ backgroundColor: sw.value }}
                    >
                      {active && unlocked && (
                        <Check
                          className={`h-3.5 w-3.5 ${
                            sw.value === '#0f172a' || sw.value === '#334155' || sw.value === '#4f46e5'
                              ? 'text-white'
                              : 'text-slate-950'
                          }`}
                        />
                      )}
                      {!unlocked && (
                        <span className="font-mono-num flex items-center gap-0.5 rounded bg-slate-950/85 px-1 py-0.5 text-[9px] font-extrabold text-amber-300">
                          <Lock className="h-2 w-2" />
                          {sw.price}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Visor Style */}
          <div>
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-300">표정 · 바이저</span>
              <span className="text-[10px] font-semibold text-slate-400">특수 발광 눈 포함</span>
            </div>
            <div className="mt-2 grid grid-cols-2 gap-1.5 rounded-xl bg-slate-950/70 p-1.5">
              {SHOP_VISORS.map((v) => {
                const active = draftApp.visorStyle === v.value;
                const unlocked = isItemUnlocked(v.itemKey, unlockedItems);
                return (
                  <button
                    key={v.itemKey}
                    type="button"
                    onClick={() => patch({ visorStyle: v.value })}
                    className={`flex items-center justify-between gap-1.5 rounded-lg border px-2.5 py-2 text-xs font-semibold transition-colors ${
                      active
                        ? 'border-amber-400 bg-slate-800 text-amber-300'
                        : unlocked
                          ? 'border-transparent bg-slate-900/70 text-slate-300 hover:text-white'
                          : `${rarityBadgeClass(v.rarity)} hover:brightness-110`
                    }`}
                  >
                    <span className="truncate">{v.label}</span>
                    {!unlocked ? (
                      <span className="font-mono-num flex shrink-0 items-center gap-0.5 text-[10px] font-extrabold text-amber-300">
                        <Lock className="h-2.5 w-2.5" />
                        {v.price}
                      </span>
                    ) : v.price > 0 ? (
                      <Sparkles className="h-3 w-3 shrink-0 text-amber-300" />
                    ) : null}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Hats & Accessories */}
          <div>
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-300">모자 · 액세서리</span>
              <span className="text-[10px] font-semibold text-slate-400">전설 3D 코스튬</span>
            </div>
            <div className="mt-2 grid grid-cols-2 gap-1.5 rounded-xl bg-slate-950/70 p-1.5">
              {SHOP_HATS.map((h) => {
                const active = draftApp.hatType === h.value;
                const unlocked = isItemUnlocked(h.itemKey, unlockedItems);
                return (
                  <button
                    key={h.itemKey}
                    type="button"
                    onClick={() => patch({ hatType: h.value })}
                    className={`flex items-center justify-between gap-1.5 rounded-lg border px-2.5 py-2 text-xs font-semibold transition-colors ${
                      active
                        ? 'border-amber-400 bg-slate-800 text-amber-300'
                        : unlocked
                          ? 'border-transparent bg-slate-900/70 text-slate-300 hover:text-white'
                          : `${rarityBadgeClass(h.rarity)} hover:brightness-110`
                    }`}
                  >
                    <span className="truncate">{h.label}</span>
                    {!unlocked ? (
                      <span className="font-mono-num flex shrink-0 items-center gap-0.5 text-[10px] font-extrabold text-amber-300">
                        <Lock className="h-2.5 w-2.5" />
                        {h.price}
                      </span>
                    ) : h.price > 0 ? (
                      <Sparkles className="h-3 w-3 shrink-0 text-amber-300" />
                    ) : null}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Locked Cart Banner (when trying on unowned shop items) */}
        {lockedSelected.length > 0 && (
          <div className="border-t border-amber-400/25 bg-slate-950/85 px-5 py-2.5">
            <div className="flex items-center justify-between gap-2 text-[11px]">
              <div className="min-w-0 truncate text-slate-200">
                <span className="font-bold text-amber-300">미보유 {lockedSelected.length}개: </span>
                <span className="text-slate-300">
                  {lockedSelected.map((i) => `${i.label}(${i.price}C)`).join(', ')}
                </span>
              </div>
              <button
                type="button"
                onClick={handleRevertLockedOnly}
                className="flex shrink-0 items-center gap-1 rounded-md border border-white/15 px-2 py-0.5 text-[10px] font-bold text-slate-300 transition-colors hover:bg-white/10 hover:text-white"
              >
                <RotateCcw className="h-2.5 w-2.5" />
                미보유 해제
              </button>
            </div>
          </div>
        )}

        {/* Footer Buttons */}
        <div className="flex items-center justify-between gap-3 border-t border-white/10 px-5 py-3.5">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-white/15 px-4 py-2.5 text-xs font-semibold text-slate-300 transition-colors hover:bg-white/5 hover:text-white whitespace-nowrap"
          >
            {hasUnsavedChanges ? '취소' : '닫기'}
          </button>

          {lockedSelected.length > 0 ? (
            <button
              type="button"
              disabled={saving || !canAfford}
              onClick={handleSaveOrPurchase}
              className={`flex flex-1 items-center justify-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-extrabold transition-colors whitespace-nowrap ${
                canAfford
                  ? 'bg-gradient-to-r from-amber-400 to-yellow-300 text-slate-950 shadow-lg hover:brightness-105'
                  : 'cursor-not-allowed bg-slate-800 text-slate-400'
              }`}
            >
              <ShoppingBag className="h-4 w-4" />
              {saving
                ? '구매 처리 중...'
                : canAfford
                  ? `구매 후 장착 (${totalPurchaseCost.toLocaleString()} C)`
                  : `코인 부족 (${(totalPurchaseCost - coins).toLocaleString()} C 더 필요)`}
            </button>
          ) : (
            <button
              type="button"
              disabled={saving}
              onClick={handleSaveOrPurchase}
              className="flex-1 rounded-xl bg-amber-500 px-4 py-2.5 text-xs font-bold text-slate-950 transition-colors hover:bg-amber-400 disabled:opacity-60 whitespace-nowrap"
            >
              {saving ? '저장 중...' : savedNotice || '저장하기'}
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
