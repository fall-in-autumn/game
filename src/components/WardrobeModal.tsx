import React, { useState } from 'react';
import { Check, X } from 'lucide-react';
import {
  CharacterAppearance,
  COLOR_SWATCHES,
  HatType,
  PatternType,
  VisorStyle,
} from '../game/types';
import { soundEngine } from '../game/audio';

interface WardrobeModalProps {
  appearance: CharacterAppearance;
  displayName: string;
  isSignedIn: boolean;
  saving: boolean;
  onChangeLive: (appearance: CharacterAppearance, displayName: string) => void;
  onSave: (appearance: CharacterAppearance, displayName: string) => Promise<void>;
  onClose: () => void;
}

const PATTERNS: { id: PatternType; label: string }[] = [
  { id: 'solid', label: '단색' },
  { id: 'twotone', label: '투톤' },
  { id: 'stripe', label: '스트라이프' },
  { id: 'star', label: '별 패턴' },
];

const VISORS: { id: VisorStyle; label: string }[] = [
  { id: 'classic', label: '클래식' },
  { id: 'happy', label: '스마일' },
  { id: 'cool', label: '선글라스' },
  { id: 'wink', label: '윙크' },
];

const HATS: { id: HatType; label: string }[] = [
  { id: 'none', label: '없음' },
  { id: 'crown', label: '크라운' },
  { id: 'cap', label: '캡 모자' },
  { id: 'antenna', label: '안테나' },
  { id: 'halo', label: '헤일로' },
  { id: 'horns', label: '뿔' },
];

export const WardrobeModal: React.FC<WardrobeModalProps> = ({
  appearance,
  displayName,
  isSignedIn,
  saving,
  onChangeLive,
  onSave,
  onClose,
}) => {
  const [draftApp, setDraftApp] = useState<CharacterAppearance>(appearance);
  const [draftName, setDraftName] = useState<string>(displayName);
  const [savedNotice, setSavedNotice] = useState(false);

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
    setSavedNotice(false);
    onChangeLive(updated, draftName);
  };

  const handleNameChange = (val: string) => {
    const clipped = val.slice(0, 32);
    setDraftName(clipped);
    setSavedNotice(false);
    onChangeLive(draftApp, clipped);
  };

  const handleSave = async () => {
    soundEngine.playQualify();
    await onSave(draftApp, draftName);
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 1800);
  };

  return (
    <div className="pointer-events-auto fixed inset-y-0 right-0 z-30 flex w-full max-w-sm flex-col justify-center p-4 sm:p-6">
      <div className="hud-panel-strong flex max-h-[86vh] flex-col overflow-hidden rounded-2xl shadow-2xl">
        <div className="flex items-center justify-between border-b border-white/10 px-5 py-4">
          <div>
            <h2 className="font-display text-lg font-bold text-white">캐릭터 옷장</h2>
            <p className="text-xs text-slate-400">
              {hasUnsavedChanges
                ? '미리보기 중 · 저장하지 않고 닫으면 원래 모습으로 돌아갑니다'
                : isSignedIn
                  ? '변경 사항이 온라인 계정에 저장됩니다'
                  : '색상·모자를 누르면 왼쪽 캐릭터에 바로 미리보기가 표시됩니다'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="닫기"
            className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-white/10 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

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

          <div>
            <span className="block text-xs font-semibold text-slate-300">바디 컬러</span>
            <div className="mt-2 grid grid-cols-4 gap-2">
              {COLOR_SWATCHES.map((sw) => {
                const active = draftApp.bodyColor.toLowerCase() === sw.hex.toLowerCase();
                return (
                  <button
                    key={sw.hex}
                    type="button"
                    onClick={() => patch({ bodyColor: sw.hex })}
                    title={sw.name}
                    className={`flex h-10 items-center justify-center rounded-xl border transition-transform ${
                      active ? 'scale-105 border-white ring-2 ring-amber-400' : 'border-white/15 hover:scale-105'
                    }`}
                    style={{ backgroundColor: sw.hex }}
                  >
                    {active && <Check className="h-4 w-4 text-slate-950 drop-shadow" />}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <span className="block text-xs font-semibold text-slate-300">패턴 스타일</span>
            <div className="mt-2 grid grid-cols-2 gap-1.5 rounded-xl bg-slate-950/70 p-1">
              {PATTERNS.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => patch({ pattern: p.id })}
                  className={`rounded-lg px-3 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                    draftApp.pattern === p.id
                      ? 'bg-slate-800 text-amber-400'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>

          {draftApp.pattern !== 'solid' && (
            <div>
              <span className="block text-xs font-semibold text-slate-300">패턴 포인트 컬러</span>
              <div className="mt-2 grid grid-cols-4 gap-2">
                {COLOR_SWATCHES.map((sw) => {
                  const active = draftApp.patternColor.toLowerCase() === sw.hex.toLowerCase();
                  return (
                    <button
                      key={`pat_${sw.hex}`}
                      type="button"
                      onClick={() => patch({ patternColor: sw.hex })}
                      title={sw.name}
                      className={`flex h-9 items-center justify-center rounded-lg border transition-transform ${
                        active ? 'scale-105 border-white ring-2 ring-amber-400' : 'border-white/15 hover:scale-105'
                      }`}
                      style={{ backgroundColor: sw.hex }}
                    >
                      {active && <Check className="h-3.5 w-3.5 text-slate-950" />}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div>
            <span className="block text-xs font-semibold text-slate-300">표정 · 바이저</span>
            <div className="mt-2 grid grid-cols-2 gap-1.5 rounded-xl bg-slate-950/70 p-1">
              {VISORS.map((v) => (
                <button
                  key={v.id}
                  type="button"
                  onClick={() => patch({ visorStyle: v.id })}
                  className={`rounded-lg px-3 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                    draftApp.visorStyle === v.id
                      ? 'bg-slate-800 text-amber-400'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {v.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <span className="block text-xs font-semibold text-slate-300">모자 · 액세서리</span>
            <div className="mt-2 grid grid-cols-3 gap-1.5 rounded-xl bg-slate-950/70 p-1">
              {HATS.map((h) => (
                <button
                  key={h.id}
                  type="button"
                  onClick={() => patch({ hatType: h.id })}
                  className={`rounded-lg px-2.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                    draftApp.hatType === h.id
                      ? 'bg-slate-800 text-amber-400'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {h.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="flex items-center justify-between gap-3 border-t border-white/10 px-5 py-3.5">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-white/15 px-4 py-2.5 text-xs font-semibold text-slate-300 transition-colors hover:bg-white/5 hover:text-white whitespace-nowrap"
          >
            {hasUnsavedChanges ? '취소' : '닫기'}
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={handleSave}
            className="flex-1 rounded-xl bg-amber-500 px-4 py-2.5 text-xs font-bold text-slate-950 transition-colors hover:bg-amber-400 disabled:opacity-60 whitespace-nowrap"
          >
            {saving ? '저장 중...' : savedNotice ? '저장 완료!' : '저장하기'}
          </button>
        </div>
      </div>
    </div>
  );
};
