import React, { useEffect, useRef, useState } from 'react';
import { Compass, Minimize2 } from 'lucide-react';
import { MinimapCourseData, MinimapRunnerDot } from '../game/types';

interface MinimapProps {
  course: MinimapCourseData;
  runners: MinimapRunnerDot[];
  targetPoint?: { x: number; z: number; label: string } | null;
  className?: string;
}

const CANVAS_W = 168;
const CANVAS_H = 186;
const PAD = 12;

export const Minimap: React.FC<MinimapProps> = ({
  course,
  runners,
  targetPoint = null,
  className = '',
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [collapsed, setCollapsed] = useState(false);
  const [localZoom, setLocalZoom] = useState<boolean>(course.stageId === 'quiz_relay');

  // Auto-default zoom mode when switching stage
  useEffect(() => {
    setLocalZoom(course.stageId === 'quiz_relay');
  }, [course.stageId]);

  useEffect(() => {
    if (collapsed) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const targetW = Math.round(CANVAS_W * dpr);
    const targetH = Math.round(CANVAS_H * dpr);
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
    }

    ctx.save();
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, CANVAS_W, CANVAS_H);

    // Subtle dark radar backdrop + grid
    ctx.fillStyle = 'rgba(15, 23, 42, 0.92)';
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.08)';
    ctx.lineWidth = 1;
    for (let gx = 28; gx < CANVAS_W; gx += 28) {
      ctx.beginPath();
      ctx.moveTo(gx, 0);
      ctx.lineTo(gx, CANVAS_H);
      ctx.stroke();
    }
    for (let gy = 28; gy < CANVAS_H; gy += 28) {
      ctx.beginPath();
      ctx.moveTo(0, gy);
      ctx.lineTo(CANVAS_W, gy);
      ctx.stroke();
    }

    const focusRunner = runners.find((r) => r.isFocus) || runners[0] || null;

    let minX = course.minX;
    let maxX = course.maxX;
    let minZ = course.minZ;
    let maxZ = course.maxZ;

    if (localZoom && focusRunner) {
      const spanX = 48;
      const spanZ = 66;
      minX = focusRunner.x - spanX * 0.5;
      maxX = focusRunner.x + spanX * 0.5;
      minZ = focusRunner.z - spanZ * 0.62;
      maxZ = focusRunner.z + spanZ * 0.38;
    }

    const worldW = Math.max(12, maxX - minX);
    const worldD = Math.max(12, maxZ - minZ);
    const drawW = CANVAS_W - PAD * 2;
    const drawH = CANVAS_H - PAD * 2;
    const scale = Math.min(drawW / worldW, drawH / worldD);
    const offsetX = PAD + (drawW - worldW * scale) * 0.5;
    const offsetY = PAD + (drawH - worldD * scale) * 0.5;

    // World -Z is forward (top of minimap), +X is right
    const toScreenX = (wx: number) => offsetX + (wx - minX) * scale;
    const toScreenY = (wz: number) => offsetY + (wz - minZ) * scale;

    // Draw platforms
    for (const r of course.rects) {
      const sx = toScreenX(r.x - r.w * 0.5);
      const sy = toScreenY(r.z - r.d * 0.5);
      const sw = Math.max(2, r.w * scale);
      const sh = Math.max(2, r.d * scale);
      if (sx + sw < -4 || sx > CANVAS_W + 4 || sy + sh < -4 || sy > CANVAS_H + 4) continue;

      if (r.kind === 'finish') {
        ctx.fillStyle = 'rgba(245, 158, 11, 0.72)';
      } else if (r.kind === 'boost') {
        ctx.fillStyle = 'rgba(14, 165, 233, 0.62)';
      } else if (r.kind === 'hazard') {
        ctx.fillStyle = 'rgba(244, 63, 94, 0.55)';
      } else if (r.kind === 'moving') {
        ctx.fillStyle = 'rgba(168, 85, 247, 0.62)';
      } else if (r.kind === 'wait') {
        ctx.fillStyle = 'rgba(16, 185, 129, 0.45)';
      } else {
        ctx.fillStyle = 'rgba(148, 163, 184, 0.34)';
      }
      ctx.fillRect(sx, sy, sw, sh);
      ctx.strokeStyle = 'rgba(226, 232, 240, 0.18)';
      ctx.lineWidth = 0.75;
      ctx.strokeRect(sx, sy, sw, sh);
    }

    // Draw circular features (turntables, hex tiles, waiting pads, crown)
    for (const c of course.circles) {
      const cx = toScreenX(c.x);
      const cy = toScreenY(c.z);
      const cr = Math.max(1.5, c.r * scale);
      if (cx + cr < -4 || cx - cr > CANVAS_W + 4 || cy + cr < -4 || cy - cr > CANVAS_H + 4) {
        continue;
      }
      ctx.beginPath();
      ctx.arc(cx, cy, cr, 0, Math.PI * 2);
      if (c.kind === 'turntable') {
        ctx.fillStyle = 'rgba(251, 146, 60, 0.55)';
      } else if (c.kind === 'hex') {
        ctx.fillStyle = 'rgba(168, 85, 247, 0.32)';
      } else if (c.kind === 'pad') {
        ctx.fillStyle = 'rgba(56, 189, 248, 0.65)';
      } else {
        ctx.fillStyle = 'rgba(250, 204, 21, 0.9)';
      }
      ctx.fill();
    }

    // Draw dashed route centerline so students immediately read course direction & turns
    if (course.routePoints.length >= 2) {
      ctx.save();
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.55)';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([4, 3]);
      ctx.beginPath();
      course.routePoints.forEach((pt, i) => {
        const px = toScreenX(pt.x);
        const py = toScreenY(pt.z);
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      });
      ctx.stroke();
      ctx.restore();
    }

    // Draw Finish Line marker
    if (course.finishLine) {
      const fx1 = toScreenX(course.finishLine.x - course.finishLine.w * 0.5);
      const fx2 = toScreenX(course.finishLine.x + course.finishLine.w * 0.5);
      const fy = toScreenY(course.finishLine.z);
      if (fy >= -6 && fy <= CANVAS_H + 6) {
        ctx.strokeStyle = '#fbbf24';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(fx1, fy);
        ctx.lineTo(fx2, fy);
        ctx.stroke();
      }
    }

    // Draw Crown goal marker
    if (course.crownPoint) {
      const kx = toScreenX(course.crownPoint.x);
      const ky = toScreenY(course.crownPoint.z);
      ctx.beginPath();
      ctx.arc(kx, ky, 4.5, 0, Math.PI * 2);
      ctx.fillStyle = '#facc15';
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.2;
      ctx.stroke();
    }

    // Draw non-focus runners first
    for (const r of runners) {
      if (r.isFocus || r.eliminated) continue;
      const rx = toScreenX(r.x);
      const ry = toScreenY(r.z);
      if (rx < -4 || rx > CANVAS_W + 4 || ry < -4 || ry > CANVAS_H + 4) continue;
      ctx.beginPath();
      ctx.arc(rx, ry, 2.7, 0, Math.PI * 2);
      ctx.fillStyle = r.finished ? '#34d399' : r.color || '#38bdf8';
      ctx.fill();
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.9)';
      ctx.lineWidth = 0.8;
      ctx.stroke();
    }

    // Draw focus player / spectated target directional arrow on top
    if (focusRunner && !focusRunner.eliminated) {
      const px = Math.max(6, Math.min(CANVAS_W - 6, toScreenX(focusRunner.x)));
      const py = Math.max(6, Math.min(CANVAS_H - 6, toScreenY(focusRunner.z)));
      // In Three.js: forward vector is (sin(yaw), cos(yaw)), screen +Y is +Z
      const headingAngle = Math.atan2(Math.cos(focusRunner.yaw), Math.sin(focusRunner.yaw));

      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(headingAngle);
      ctx.beginPath();
      ctx.moveTo(6.5, 0);
      ctx.lineTo(-4.5, -4.2);
      ctx.lineTo(-2.5, 0);
      ctx.lineTo(-4.5, 4.2);
      ctx.closePath();
      ctx.fillStyle = '#fbbf24';
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.4;
      ctx.stroke();
      ctx.restore();
    }

    // Draw active objective marker (current quiz gate or waiting plaza)
    if (targetPoint) {
      const tx = Math.max(10, Math.min(CANVAS_W - 10, toScreenX(targetPoint.x)));
      const ty = Math.max(10, Math.min(CANVAS_H - 10, toScreenY(targetPoint.z)));
      ctx.beginPath();
      ctx.arc(tx, ty, 6, 0, Math.PI * 2);
      ctx.strokeStyle = '#22d3ee';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.fillStyle = 'rgba(34, 211, 238, 0.25)';
      ctx.fill();
      ctx.font = 'bold 9px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#e0f2fe';
      ctx.fillText(targetPoint.label, tx, ty - 8);
    }

    ctx.restore();
  }, [course, runners, targetPoint, collapsed, localZoom]);

  if (collapsed) {
    return (
      <button
        type="button"
        onClick={() => setCollapsed(false)}
        className={`hud-panel pointer-events-auto flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-extrabold text-sky-300 shadow-lg transition-colors hover:text-white ${className}`}
        title="미니맵 열기"
      >
        <Compass className="h-3.5 w-3.5" />
        미니맵
      </button>
    );
  }

  return (
    <div
      className={`hud-panel-strong pointer-events-auto overflow-hidden rounded-2xl border border-white/15 shadow-xl ${className}`}
    >
      <div className="flex items-center justify-between gap-2 border-b border-white/10 bg-slate-950/75 px-2.5 py-1.5">
        <span className="flex items-center gap-1 text-[11px] font-extrabold text-sky-300">
          <Compass className="h-3 w-3" />
          미니맵
        </span>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setLocalZoom((v) => !v)}
            title={localZoom ? '전체 코스 보기' : '내 주변 확대'}
            className="rounded-md bg-slate-800 px-1.5 py-0.5 text-[10px] font-bold text-slate-200 transition-colors hover:bg-slate-700"
          >
            {localZoom ? '전체' : '확대'}
          </button>
          <button
            type="button"
            onClick={() => setCollapsed(true)}
            title="미니맵 접기"
            aria-label="미니맵 접기"
            className="flex h-5 w-5 items-center justify-center rounded-md text-slate-400 transition-colors hover:bg-white/10 hover:text-white"
          >
            <Minimize2 className="h-3 w-3" />
          </button>
        </div>
      </div>
      <div className="relative">
        <canvas
          ref={canvasRef}
          style={{ width: CANVAS_W, height: CANVAS_H }}
          className="block"
        />
        <div className="pointer-events-none absolute bottom-1.5 left-2 right-2 flex items-center justify-between text-[9px] font-bold text-slate-400">
          <span className="flex items-center gap-1">
            <span className="inline-block h-2 w-2 rounded-full bg-amber-400" />나
          </span>
          {course.finishLine ? (
            <span className="text-amber-300">▲ 골인</span>
          ) : course.crownPoint ? (
            <span className="text-amber-300">★ 크라운</span>
          ) : (
            <span className="text-sky-300">{localZoom ? '주변 뷰' : '전체 맵'}</span>
          )}
        </div>
      </div>
    </div>
  );
};
