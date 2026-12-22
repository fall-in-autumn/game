import React from 'react';
import { SlidersHorizontal } from 'lucide-react';
import { GRAPHICS_QUALITY_OPTIONS, GraphicsQuality } from '../game/types';

interface GraphicsQualityControlProps {
  quality: GraphicsQuality;
  onChange: (quality: GraphicsQuality) => void;
  compact?: boolean;
}

export const GraphicsQualityControl: React.FC<GraphicsQualityControlProps> = ({
  quality,
  onChange,
  compact = false,
}) => {
  const activeStyle = (id: GraphicsQuality): string => {
    if (quality !== id) {
      return 'text-slate-400 hover:bg-white/10 hover:text-white';
    }
    if (id === 'low') {
      return 'bg-emerald-500 text-slate-950 font-black';
    }
    if (id === 'medium') {
      return 'bg-sky-400 text-slate-950 font-black';
    }
    return 'bg-amber-400 text-slate-950 font-black';
  };

  return (
    <div
      className={`pointer-events-auto flex items-center gap-1.5 ${
        compact ? 'hud-panel h-11 rounded-xl px-2.5' : ''
      }`}
      role="group"
      aria-label="그래픽 사양 선택"
    >
      {!compact && (
        <span
          className="hidden items-center gap-1 text-xs font-bold text-slate-300 lg:inline-flex whitespace-nowrap shrink-0"
          title="기기 성능에 맞게 그래픽 사양을 선택하세요"
        >
          <SlidersHorizontal className="h-3.5 w-3.5 text-sky-400" />
          화질
        </span>
      )}
      <div className="flex items-center rounded-lg bg-slate-900/90 p-0.5 border border-white/10">
        {GRAPHICS_QUALITY_OPTIONS.map((opt) => (
          <button
            key={opt.id}
            type="button"
            onClick={() => onChange(opt.id)}
            title={`${opt.label}: ${opt.description}`}
            aria-pressed={quality === opt.id}
            className={`rounded-md px-2 py-1 text-[11px] font-bold transition-colors whitespace-nowrap shrink-0 ${activeStyle(
              opt.id
            )}`}
          >
            {compact ? opt.shortLabel : opt.label}
          </button>
        ))}
      </div>
    </div>
  );
};
