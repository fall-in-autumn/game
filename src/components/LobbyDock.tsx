import React, { useState } from 'react';
import { ChevronDown, ChevronUp, Play } from 'lucide-react';
import { soundEngine } from '../game/audio';
import { MatchConfig } from '../game/types';
import { MatchSettingsControls } from './MatchSettingsControls';

interface LobbyDockProps {
  config: MatchConfig;
  onChangeConfig: (next: MatchConfig) => void;
  onStartMatch: () => void;
}

export const LobbyDock: React.FC<LobbyDockProps> = ({
  config,
  onChangeConfig,
  onStartMatch,
}) => {
  const [collapsed, setCollapsed] = useState(false);

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-4 z-20 flex flex-col items-center px-3">
      {/* Collapse / Expand Handle (Zen / Cinema Mode) */}
      <button
        type="button"
        onClick={() => {
          soundEngine.playClick();
          setCollapsed((c) => !c);
        }}
        className="hud-panel pointer-events-auto mb-1.5 flex items-center gap-1.5 rounded-lg px-3 py-1 text-xs font-semibold text-slate-200 transition-colors hover:text-white"
      >
        {collapsed ? (
          <>
            <ChevronUp className="h-3.5 w-3.5" />
            매치 설정 열기
          </>
        ) : (
          <>
            <ChevronDown className="h-3.5 w-3.5" />
            컨트롤 숨기기
          </>
        )}
      </button>

      {/* Collapsible Unified Bottom Control Dock */}
      <div
        className={`hud-panel-strong pointer-events-auto w-full max-w-[960px] rounded-2xl shadow-2xl transition-transform duration-200 ${
          collapsed ? 'translate-y-[120%] pointer-events-none' : 'translate-y-0'
        }`}
      >
        <div className="custom-scroll flex max-h-[68vh] flex-col gap-3 overflow-y-auto p-4">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-end">
            <div className="flex-1">
              <MatchSettingsControls
                config={config}
                onChangeConfig={onChangeConfig}
              />
            </div>

            <button
              type="button"
              onClick={onStartMatch}
              className="flex h-[42px] items-center justify-center gap-2 rounded-xl bg-amber-500 px-6 font-display text-sm font-black text-slate-950 shadow-lg transition-colors hover:bg-amber-400 whitespace-nowrap shrink-0"
            >
              <Play className="h-4 w-4 fill-slate-950" />
              매치 시작
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
