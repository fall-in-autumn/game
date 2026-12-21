import React from 'react';
import { Music, Volume2, VolumeX } from 'lucide-react';

interface BgmVolumeControlProps {
  bgmEnabled: boolean;
  bgmVolume: number; // 0..1
  muted: boolean;
  onToggleBgm: () => void;
  onChangeBgmVolume: (volume: number) => void;
  onToggleMute: () => void;
  compact?: boolean;
}

export const BgmVolumeControl: React.FC<BgmVolumeControlProps> = ({
  bgmEnabled,
  bgmVolume,
  muted,
  onToggleBgm,
  onChangeBgmVolume,
  onToggleMute,
  compact = false,
}) => {
  const effectivePercent = muted || !bgmEnabled ? 0 : Math.round(bgmVolume * 100);

  return (
    <div
      className={`pointer-events-auto flex items-center gap-2 ${
        compact ? 'hud-panel h-11 rounded-xl px-2.5' : ''
      }`}
    >
      <button
        type="button"
        onClick={onToggleBgm}
        title={bgmEnabled ? '배경음악 끄기' : '배경음악 켜기'}
        aria-label={bgmEnabled ? '배경음악 끄기' : '배경음악 켜기'}
        className={`flex items-center gap-1 transition-colors whitespace-nowrap shrink-0 ${
          bgmEnabled && !muted && bgmVolume > 0
            ? 'text-amber-400 hover:text-amber-300'
            : 'text-slate-500 hover:text-slate-200'
        }`}
      >
        <Music className="h-4 w-4" />
        {!compact && <span className="text-xs font-bold">BGM</span>}
      </button>

      <input
        type="range"
        min={0}
        max={100}
        step={5}
        value={effectivePercent}
        aria-label="배경음악 볼륨"
        onChange={(e) => onChangeBgmVolume(Number(e.target.value) / 100)}
        className="h-1.5 w-16 cursor-pointer appearance-none rounded-full bg-slate-700 accent-amber-400 sm:w-20"
      />

      <span className="font-mono-num w-8 text-right text-[11px] font-bold text-slate-300">
        {effectivePercent}%
      </span>

      <button
        type="button"
        onClick={onToggleMute}
        title={muted ? '전체 소리 켜기' : '전체 음소거'}
        aria-label={muted ? '전체 소리 켜기' : '전체 음소거'}
        className="flex h-7 w-7 items-center justify-center rounded-lg text-slate-300 transition-colors hover:bg-white/10 hover:text-white shrink-0"
      >
        {muted ? (
          <VolumeX className="h-4 w-4 text-rose-400" />
        ) : (
          <Volume2 className="h-4 w-4" />
        )}
      </button>
    </div>
  );
};
