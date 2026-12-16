import React from 'react';
import { X } from 'lucide-react';
import { STAGES } from '../game/types';

interface ControlsModalProps {
  onClose: () => void;
}

export const ControlsModal: React.FC<ControlsModalProps> = ({ onClose }) => {
  return (
    <div className="pointer-events-auto fixed inset-0 z-40 flex items-center justify-center bg-slate-950/75 p-4">
      <div className="hud-panel-strong flex max-h-[85vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl shadow-2xl">
        <div className="flex items-center justify-between border-b border-white/10 px-6 py-4">
          <h2 className="font-display text-xl font-extrabold text-white">조작법 및 게임 규칙</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="닫기"
            className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-white/10 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="custom-scroll flex-1 space-y-6 overflow-y-auto px-6 py-5 text-sm text-slate-300">
          <div>
            <h3 className="font-display text-sm font-bold text-amber-400">기본 조작</h3>
            <div className="mt-2.5 grid grid-cols-1 gap-2 sm:grid-cols-2">
              <div className="rounded-xl border border-white/10 bg-slate-900/80 px-4 py-2.5">
                <span className="font-mono-num font-bold text-white">WASD / 방향키</span>
                <p className="mt-0.5 text-xs text-slate-400">캐릭터 전후좌우 이동</p>
              </div>
              <div className="rounded-xl border border-white/10 bg-slate-900/80 px-4 py-2.5">
                <span className="font-mono-num font-bold text-white">Space</span>
                <p className="mt-0.5 text-xs text-slate-400">장애물·회전 막대 점프</p>
              </div>
              <div className="rounded-xl border border-white/10 bg-slate-900/80 px-4 py-2.5">
                <span className="font-mono-num font-bold text-white">Shift / F</span>
                <p className="mt-0.5 text-xs text-slate-400">앞으로 빠르게 도약하는 다이브 대시</p>
              </div>
              <div className="rounded-xl border border-white/10 bg-slate-900/80 px-4 py-2.5">
                <span className="font-mono-num font-bold text-white">마우스 드래그 / Q·E</span>
                <p className="mt-0.5 text-xs text-slate-400">3인칭 추적 카메라 좌우 시점 회전</p>
              </div>
            </div>
          </div>

          <div>
            <h3 className="font-display text-sm font-bold text-sky-400">모드 및 라운드 규칙</h3>
            <ul className="mt-2 space-y-1.5 text-xs leading-relaxed text-slate-300">
              <li>• 라운드 수: 단판(1R), 3라운드, 5라운드, 7라운드 중 자유롭게 설정할 수 있습니다.</li>
              <li>• 개인 탈락전: 매 라운드 상위 통과 인원만 다음 라운드로 진출하며 최후의 1인이 크라운을 획득합니다.</li>
              <li>• 팀 누적 점수전: 2팀 또는 4팀으로 나뉘어 모든 라운드의 완주 순위, 생존 시간, 링 획득 점수를 누적 합산합니다. 4팀 다중 라운드에서는 팀 탈락전 ON/OFF도 선택할 수 있습니다.</li>
              <li>• 스테이지 선택: 랜덤 자동 구성 또는 라운드별 스테이지 직접 선택을 모두 지원합니다.</li>
            </ul>
          </div>

          <div>
            <h3 className="font-display text-sm font-bold text-emerald-400">5종의 3D 스테이지</h3>
            <div className="mt-2.5 space-y-2">
              {STAGES.map((s) => (
                <div
                  key={s.id}
                  className="rounded-xl border border-white/10 bg-slate-900/70 px-4 py-2.5"
                >
                  <div className="flex items-center gap-2 text-xs">
                    <span className="font-bold text-white">{s.name}</span>
                    <span className="text-slate-500">·</span>
                    <span className="text-slate-400">{s.categoryLabel}</span>
                    <span className="text-slate-500">·</span>
                    <span className="font-mono-num text-slate-400">{s.durationSec}초</span>
                  </div>
                  <p className="mt-1 text-xs text-slate-400">{s.description}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
