import { useEffect } from 'react';
import type { PieceColor } from '../shared/chessEngine.ts';
import { sound } from '../utils/sound.ts';

interface GreatWallOverlayProps {
  actorColor: PieceColor;
  wallRows: number[];
  orientation: PieceColor;
  onComplete: () => void;
}

export function GreatWallOverlay({
  actorColor,
  wallRows,
  orientation,
  onComplete,
}: GreatWallOverlayProps) {
  useEffect(() => {
    sound.playGreatWall();
    const timer = window.setTimeout(() => {
      onComplete();
    }, 1900);
    return () => window.clearTimeout(timer);
  }, [onComplete]);

  const rowLabels = ['1-й ряд · Ферзи и король', '2-й ряд · Стена ладей', '3-й ряд · Конница'];
  const visualRows = wallRows.map((r) => (orientation === 'w' ? r : 7 - r));

  return (
    <div className="pointer-events-none absolute inset-0 z-30 overflow-hidden rounded-md">
      {/* Subtle golden dust wash */}
      <div
        className="animate-flash-out absolute inset-0"
        style={{
          background:
            actorColor === 'w'
              ? 'radial-gradient(circle, rgba(245,198,105,0.42) 0%, rgba(180,120,40,0.12) 60%, rgba(0,0,0,0) 100%)'
              : 'radial-gradient(circle, rgba(217,119,6,0.45) 0%, rgba(120,53,15,0.18) 60%, rgba(0,0,0,0) 100%)',
        }}
      />

      {/* Rising masonry waves across rank 1, rank 2, rank 3 */}
      {visualRows.map((vRow, idx) => (
        <div
          key={`${vRow}-${idx}`}
          className="animate-wall-rise absolute left-0 right-0 flex h-[12.5%] items-center justify-center border-y border-amber-300/75"
          style={{
            top: `${vRow * 12.5}%`,
            animationDelay: `${idx * 220}ms`,
            opacity: 0,
            background:
              idx === 1
                ? 'linear-gradient(90deg, rgba(180,83,9,0.55) 0%, rgba(251,191,36,0.68) 50%, rgba(180,83,9,0.55) 100%)'
                : 'linear-gradient(90deg, rgba(120,53,15,0.42) 0%, rgba(245,158,11,0.55) 50%, rgba(120,53,15,0.42) 100%)',
            boxShadow: 'inset 0 0 18px rgba(254,243,199,0.55), 0 0 22px rgba(217,119,6,0.45)',
          }}
        >
          <span className="rounded bg-[#1a130b]/80 px-2 py-0.5 text-[10px] font-semibold tracking-wider text-amber-200 uppercase">
            {rowLabels[idx] || ''}
          </span>
        </div>
      ))}

      {/* Slam title banner */}
      <div className="animate-banner-slam absolute left-1/2 top-1/2 w-[88%] max-w-[380px] rounded-xl border border-amber-300/70 bg-[#1A130B]/92 px-5 py-3 text-center shadow-[0_20px_60px_rgba(0,0,0,0.8)]">
        <div
          className="text-2xl font-bold tracking-tight text-amber-200 sm:text-3xl"
          style={{ fontFamily: 'var(--font-display)' }}
        >
          Дебют китайской стены
        </div>
        <div className="mt-1 text-xs font-medium text-amber-100/80">
          Ферзи в тылу · Ладьи стеной · Кони впереди
        </div>
      </div>
    </div>
  );
}
