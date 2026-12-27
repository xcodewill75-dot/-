import { useEffect, useMemo, useState } from 'react';
import type { PieceColor, TransformationSnapshot } from '../shared/chessEngine.ts';
import { ChessPieceIcon } from './ChessPieces.tsx';
import { sound } from '../utils/sound.ts';

interface GenghisOverlayProps {
  transformed: TransformationSnapshot[];
  actorColor: PieceColor;
  orientation: PieceColor;
  onComplete: () => void;
}

interface RiderSpec {
  id: string;
  targetRow: number;
  targetCol: number;
  startX: number; // percentage of board width (-40 to 140)
  startY: number; // percentage of board height
  delay: number;  // ms
  duration: number; // ms
  isExtra?: boolean;
}

interface FleeSpec {
  id: string;
  row: number;
  col: number;
  dx: number; // px flee direction
  dy: number;
  rot: number;
  type: TransformationSnapshot['previousPiece']['type'];
  color: PieceColor;
  delay: number;
}

function toBoardPercent(row: number, col: number, orientation: PieceColor) {
  const visualRow = orientation === 'w' ? row : 7 - row;
  const visualCol = orientation === 'w' ? col : 7 - col;
  return {
    x: visualCol * 12.5 + 6.25,
    y: visualRow * 12.5 + 6.25,
  };
}

/**
 * Synchronized board-level animation for «Дебют Чингисхана»:
 * 1) All host pieces except the King panic and scatter off the board
 * 2) A horde of galloping knights storms in with dust clouds and lands on every vacated square
 */
export function GenghisOverlay({
  transformed,
  actorColor,
  orientation,
  onComplete,
}: GenghisOverlayProps) {
  const [phase, setPhase] = useState<'scatter' | 'charge' | 'landed'>('scatter');
  const [progress, setProgress] = useState(0);

  const fleeSpecs = useMemo<FleeSpec[]>(() => {
    return transformed.map((item, idx) => {
      const angle = ((idx * 137.5) % 360) * (Math.PI / 180);
      const dist = 340 + (idx % 3) * 95;
      return {
        id: `flee_${item.previousPiece.id}_${idx}`,
        row: item.square.row,
        col: item.square.col,
        dx: Math.cos(angle) * dist,
        dy: Math.sin(angle) * dist - 40,
        rot: (idx % 2 === 0 ? 1 : -1) * (240 + (idx % 4) * 60),
        type: item.previousPiece.type,
        color: item.previousPiece.color,
        delay: (idx % 5) * 45,
      };
    });
  }, [transformed]);

  const riders = useMemo<RiderSpec[]>(() => {
    const mainRiders: RiderSpec[] = transformed.map((item, idx) => {
      const pos = toBoardPercent(item.square.row, item.square.col, orientation);
      const fromLeft = idx % 2 === 0 || pos.x < 50;
      return {
        id: `rider_${item.newPiece.id}`,
        targetRow: item.square.row,
        targetCol: item.square.col,
        startX: fromLeft ? -28 - (idx % 4) * 14 : 128 + (idx % 4) * 14,
        startY: pos.y + ((idx % 3) - 1) * 18,
        delay: 320 + idx * 42,
        duration: 980 + (idx % 3) * 110,
      };
    });

    // Extra background stampede knights tearing straight across the board
    const extras: RiderSpec[] = Array.from({ length: 10 }, (_, idx) => {
      const fromLeft = idx % 2 === 0;
      const laneY = 12 + idx * 8.2;
      return {
        id: `extra_${idx}`,
        targetRow: Math.min(7, Math.floor((laneY / 100) * 8)),
        targetCol: fromLeft ? 9 : -2,
        startX: fromLeft ? -35 - idx * 8 : 135 + idx * 8,
        startY: laneY,
        delay: 180 + idx * 68,
        duration: 1350,
        isExtra: true,
      };
    });

    return [...extras, ...mainRiders];
  }, [transformed, orientation]);

  useEffect(() => {
    sound.playGenghisKhan();

    const start = performance.now();
    const totalMs = 2450;
    let rafId = 0;

    const tick = (now: number) => {
      const elapsed = now - start;
      const p = Math.min(1, elapsed / totalMs);
      setProgress(elapsed);

      if (elapsed < 380) {
        setPhase('scatter');
      } else if (elapsed < 2080) {
        setPhase('charge');
      } else {
        setPhase('landed');
      }

      if (p < 1) {
        rafId = requestAnimationFrame(tick);
      } else {
        onComplete();
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [onComplete]);

  return (
    <div className="pointer-events-none absolute inset-0 z-30 overflow-visible select-none">
      {/* Warm steppe dust wash */}
      <div
        className="absolute inset-0 rounded-sm transition-opacity duration-300"
        style={{
          background:
            'radial-gradient(circle at 50% 60%, rgba(214, 160, 74, 0.24), rgba(62, 34, 12, 0.42) 70%, rgba(18, 12, 8, 0.55) 100%)',
          opacity: phase === 'landed' ? 0 : 0.92,
        }}
      />

      {/* Dust clouds streaking horizontally */}
      <div className="absolute inset-0 overflow-hidden">
        {Array.from({ length: 12 }).map((_, i) => {
          const topPct = 8 + i * 7.8;
          const active = Math.max(0, Math.min(1, (progress - 120 - i * 45) / 1600));
          const leftPct = i % 2 === 0 ? -25 + active * 155 : 125 - active * 155;
          return (
            <div
              key={i}
              className="absolute h-10 w-28 rounded-full blur-xl"
              style={{
                top: `${topPct}%`,
                left: `${leftPct}%`,
                background: 'rgba(222, 179, 108, 0.36)',
                opacity: active > 0 && active < 0.95 ? Math.sin(active * Math.PI) * 0.65 : 0,
                transform: 'translate(-50%, -50%)',
              }}
            />
          );
        })}
      </div>

      {/* Fleeing pieces scattering off the board */}
      {fleeSpecs.map((f) => {
        const pos = toBoardPercent(f.row, f.col, orientation);
        const t = Math.max(0, Math.min(1, (progress - f.delay) / 850));
        const eased = 1 - Math.pow(1 - t, 2.2);
        const scale = 1 - eased * 0.45;
        const opacity = t < 0.72 ? 1 : Math.max(0, (1 - t) / 0.28);

        return (
          <div
            key={f.id}
            className="absolute flex items-center justify-center"
            style={{
              width: '12.5%',
              height: '12.5%',
              left: `${pos.x}%`,
              top: `${pos.y}%`,
              opacity,
              transform: `translate(calc(-50% + ${f.dx * eased}px), calc(-50% + ${f.dy * eased}px)) rotate(${f.rot * eased}deg) scale(${scale})`,
            }}
          >
            <div className="w-[82%] h-[82%]">
              <ChessPieceIcon type={f.type} color={f.color} />
            </div>
          </div>
        );
      })}

      {/* Galloping horde of knights */}
      {riders.map((r) => {
        const localT = Math.max(0, Math.min(1, (progress - r.delay) / r.duration));
        if (localT <= 0) return null;

        const targetPos = r.isExtra
          ? { x: r.startX < 50 ? 128 : -28, y: r.startY }
          : toBoardPercent(r.targetRow, r.targetCol, orientation);

        // Smooth ease-out landing for real knights, linear rush for background riders
        const eased = r.isExtra ? localT : 1 - Math.pow(1 - localT, 3);
        const curX = r.startX + (targetPos.x - r.startX) * eased;
        const curY = r.startY + (targetPos.y - r.startY) * eased;

        // Gallop vertical bounce + slight forward tilt
        const gallopPhase = (progress - r.delay) * 0.028;
        const bounce = r.isExtra
          ? Math.abs(Math.sin(gallopPhase)) * -14
          : Math.abs(Math.sin(gallopPhase)) * -16 * (1 - localT);
        const tilt = (r.startX < targetPos.x ? 1 : -1) * (1 - eased) * 18;
        const flipX = r.startX < targetPos.x ? -1 : 1;
        const landSquash =
          !r.isExtra && localT > 0.92
            ? 1 + Math.sin(((localT - 0.92) / 0.08) * Math.PI) * 0.18
            : 1;

        return (
          <div
            key={r.id}
            className="absolute flex items-center justify-center"
            style={{
              width: r.isExtra ? '11%' : '12.5%',
              height: r.isExtra ? '11%' : '12.5%',
              left: `${curX}%`,
              top: `${curY}%`,
              opacity: r.isExtra ? (localT > 0.85 ? (1 - localT) / 0.15 : 0.72) : 1,
              zIndex: r.isExtra ? 2 : 10,
              transform: `translate(-50%, calc(-50% + ${bounce}px)) rotate(${tilt}deg) scaleX(${flipX}) scale(${landSquash})`,
            }}
          >
            <div className="w-[86%] h-[86%]">
              <ChessPieceIcon type="n" color={actorColor} />
            </div>
          </div>
        );
      })}

      {/* Impact rings when the knights land */}
      {phase === 'landed' &&
        transformed.map((item) => {
          const pos = toBoardPercent(item.square.row, item.square.col, orientation);
          return (
            <div
              key={`ring_${item.newPiece.id}`}
              className="animate-shock-ring absolute rounded-full border-2 border-[#E3B25A]"
              style={{
                width: '10%',
                height: '10%',
                left: `${pos.x}%`,
                top: `${pos.y}%`,
              }}
            />
          );
        })}

      {/* Dramatic Title Banner */}
      <div
        className="animate-banner-slam absolute left-1/2 top-1/2 z-40 whitespace-nowrap rounded-lg border border-[#E3B25A]/70 bg-[#1B1209]/92 px-7 py-3 text-center shadow-[0_12px_45px_rgba(0,0,0,0.75)]"
      >
        <div
          className="font-semibold tracking-wide text-[#F6D58E]"
          style={{ fontFamily: 'var(--font-display)', fontSize: 'clamp(1.7rem, 3.2vw, 2.5rem)' }}
        >
          Дебют Чингисхана
        </div>
        <div className="text-xs font-medium text-[#E5CFA2]/85">
          Все фигуры заменены конницей
        </div>
      </div>
    </div>
  );
}
