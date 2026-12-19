import { useRef, useState } from 'react';
import { ArrowUp, Zap } from 'lucide-react';

interface TouchControlsProps {
  onMove: (x: number, y: number) => void;
  onJump: () => void;
  onDash: () => void;
  dashReadyRatio: number;
}

export function TouchControls({ onMove, onJump, onDash, dashReadyRatio }: TouchControlsProps) {
  const baseRef = useRef<HTMLDivElement>(null);
  const activePointerId = useRef<number | null>(null);
  const [knob, setKnob] = useState({ x: 0, y: 0 });

  const updateStick = (clientX: number, clientY: number) => {
    const el = baseRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const maxR = rect.width * 0.36;
    let dx = clientX - cx;
    let dy = clientY - cy;
    const dist = Math.hypot(dx, dy);
    if (dist > maxR) {
      dx = (dx / dist) * maxR;
      dy = (dy / dist) * maxR;
    }
    setKnob({ x: dx, y: dy });
    onMove(dx / maxR, dy / maxR);
  };

  const resetStick = () => {
    activePointerId.current = null;
    setKnob({ x: 0, y: 0 });
    onMove(0, 0);
  };

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-4 z-20 flex items-end justify-between px-5 md:hidden">
      {/* Virtual thumbstick */}
      <div
        ref={baseRef}
        className="pointer-events-auto relative h-28 w-28 rounded-full border border-white/25 bg-slate-950/60"
        style={{ touchAction: 'none' }}
        onPointerDown={(e) => {
          e.stopPropagation();
          e.currentTarget.setPointerCapture(e.pointerId);
          activePointerId.current = e.pointerId;
          updateStick(e.clientX, e.clientY);
        }}
        onPointerMove={(e) => {
          if (activePointerId.current !== e.pointerId) return;
          e.stopPropagation();
          updateStick(e.clientX, e.clientY);
        }}
        onPointerUp={(e) => {
          if (activePointerId.current !== e.pointerId) return;
          e.stopPropagation();
          resetStick();
        }}
        onPointerCancel={resetStick}
      >
        <div
          className="absolute left-1/2 top-1/2 h-12 w-12 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white/85 shadow-md"
          style={{
            transform: `translate(calc(-50% + ${knob.x}px), calc(-50% + ${knob.y}px))`,
          }}
        />
      </div>

      {/* Action buttons */}
      <div className="pointer-events-auto flex items-end gap-3">
        <button
          type="button"
          onPointerDown={(e) => {
            e.stopPropagation();
            onDash();
          }}
          aria-label="Turbo-Dash"
          className={`flex h-14 w-14 flex-col items-center justify-center rounded-full border text-xs font-semibold transition-transform active:scale-95 ${
            dashReadyRatio >= 0.99
              ? 'border-sky-300/60 bg-sky-500/85 text-white'
              : 'border-white/20 bg-slate-900/70 text-slate-300'
          }`}
        >
          <Zap className="h-5 w-5" />
        </button>

        <button
          type="button"
          onPointerDown={(e) => {
            e.stopPropagation();
            onJump();
          }}
          aria-label="Springen"
          className="flex h-20 w-20 items-center justify-center rounded-full border-2 border-amber-200/70 bg-amber-500/90 text-slate-950 shadow-lg transition-transform active:scale-95"
        >
          <ArrowUp className="h-8 w-8 stroke-[2.75]" />
        </button>
      </div>
    </div>
  );
}
