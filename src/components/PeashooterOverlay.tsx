import { useEffect, useState } from 'react';
import type { Piece, PieceColor, Square } from '../shared/chessEngine.ts';
import { ChessPieceIcon } from './ChessPieces.tsx';
import { sound } from '../utils/sound.ts';

interface PeashooterOverlayProps {
  target: Square;
  orientation: PieceColor;
  removedPiece: Piece;
  onTargetHit: (key: string) => void;
  onComplete: () => void;
}

const DROPLETS = [
  { px: '-32px', py: '-22px', size: 10 },
  { px: '-18px', py: '-36px', size: 8 },
  { px: '12px', py: '-34px', size: 9 },
  { px: '34px', py: '-18px', size: 11 },
  { px: '30px', py: '20px', size: 9 },
  { px: '6px', py: '34px', size: 8 },
  { px: '-22px', py: '30px', size: 10 },
  { px: '-40px', py: '6px', size: 8 },
];

export function PeashooterOverlay({
  target,
  orientation,
  removedPiece,
  onTargetHit,
  onComplete,
}: PeashooterOverlayProps) {
  const [phase, setPhase] = useState<'aim' | 'shoot' | 'hit' | 'done'>('aim');

  const visualRow = orientation === 'w' ? target.row : 7 - target.row;
  const visualCol = orientation === 'w' ? target.col : 7 - target.col;
  const rowCenterPct = visualRow * 12.5 + 6.25;
  const colCenterPct = visualCol * 12.5 + 6.25;
  const targetKey = `${target.row}-${target.col}`;

  useEffect(() => {
    const tShoot = window.setTimeout(() => {
      setPhase('shoot');
      sound.playPeashooterShoot();
    }, 220);

    // Splat aligns with sound.playPeashooterShoot() impact (~580ms after shoot)
    const tHit = window.setTimeout(() => {
      setPhase('hit');
      onTargetHit(targetKey);
    }, 800);

    const tDone = window.setTimeout(() => {
      setPhase('done');
      onComplete();
    }, 1520);

    return () => {
      window.clearTimeout(tShoot);
      window.clearTimeout(tHit);
      window.clearTimeout(tDone);
    };
  }, [targetKey, onTargetHit, onComplete]);

  return (
    <div className="pointer-events-none absolute inset-0 z-30 overflow-visible">
      {/* Crosshair ring pulsing on target until hit */}
      {(phase === 'aim' || phase === 'shoot') && (
        <div
          className="absolute h-[12.5%] w-[12.5%] -translate-x-1/2 -translate-y-1/2"
          style={{ left: `${colCenterPct}%`, top: `${rowCenterPct}%` }}
        >
          <div className="h-full w-full rounded-md border-2 border-lime-400 bg-lime-400/15 shadow-[0_0_20px_rgba(132,204,22,0.65)] animate-pulse" />
        </div>
      )}

      {/* Flying glowing pea projectile moving left from Peashooter snout to target */}
      {phase === 'shoot' && (
        <div
          className="absolute h-6 w-6 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-lime-950/70 bg-gradient-to-br from-lime-200 via-lime-400 to-green-700 shadow-[0_0_22px_rgba(132,204,22,0.95)]"
          style={{
            top: `${rowCenterPct}%`,
            left: '104%',
            transition: 'left 580ms linear',
          }}
          ref={(el) => {
            if (!el) return;
            requestAnimationFrame(() => {
              requestAnimationFrame(() => {
                el.style.left = `${colCenterPct}%`;
              });
            });
          }}
        >
          <div className="h-2 w-2 translate-x-1 translate-y-1 rounded-full bg-white/80" />
        </div>
      )}

      {/* Splash burst & knocked-out enemy piece */}
      {phase === 'hit' && (
        <div
          className="absolute -translate-x-1/2 -translate-y-1/2"
          style={{ left: `${colCenterPct}%`, top: `${rowCenterPct}%` }}
        >
          {/* Green shockwave ring */}
          <div className="animate-shock-ring h-16 w-16 rounded-full border-4 border-lime-300 shadow-[0_0_28px_rgba(132,204,22,0.9)]" />

          {/* Green pea droplets */}
          {DROPLETS.map((d, i) => (
            <span
              key={i}
              className="animate-pea-droplet absolute left-1/2 top-1/2 rounded-full bg-lime-400 shadow-[0_0_10px_rgba(132,204,22,0.9)]"
              style={
                {
                  width: d.size,
                  height: d.size,
                  '--px': d.px,
                  '--py': d.py,
                } as React.CSSProperties
              }
            />
          ))}

          {/* Target piece flying off left with spin */}
          <div
            className="absolute left-1/2 top-1/2 h-12 w-12 -translate-x-1/2 -translate-y-1/2 opacity-100"
            style={{
              transition: 'transform 560ms cubic-bezier(0.22, 1, 0.36, 1), opacity 560ms ease-in',
            }}
            ref={(el) => {
              if (!el) return;
              requestAnimationFrame(() => {
                requestAnimationFrame(() => {
                  el.style.transform = 'translate(-220%, -130%) rotate(-320deg) scale(0.35)';
                  el.style.opacity = '0';
                });
              });
            }}
          >
            <ChessPieceIcon type={removedPiece.type} color={removedPiece.color} />
          </div>
        </div>
      )}

      {/* Flipped Peashooter cutout standing on the RIGHT side of the board */}
      <div
        className="animate-peashooter-enter absolute w-[88px] sm:w-[122px] lg:w-[132px] left-[calc(100%-22px)] sm:left-[calc(100%+8px)]"
        style={{
          top: `${rowCenterPct + 2}%`,
        }}
      >
        <div className="relative drop-shadow-[0_14px_24px_rgba(0,0,0,0.65)]">
          <img
            src="/assets/aistudio/IMG_2015_d5429169.png"
            alt="Горохострел"
            referrerPolicy="no-referrer"
            className="block h-auto w-full select-none object-contain"
            style={{ transform: 'scaleX(-1)' }}
          />
          {phase === 'shoot' && (
            <div className="absolute left-[4%] top-[34%] h-7 w-7 -translate-x-1/2 -translate-y-1/2 rounded-full bg-lime-300/80 blur-sm" />
          )}
        </div>
      </div>

      {/* Subtle title stamp along bottom edge */}
      <div className="absolute -bottom-8 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-md border border-lime-400/40 bg-[#131b11]/92 px-3 py-1 text-xs font-semibold tracking-wide text-lime-200 shadow-lg">
        Дебют горохострела
      </div>
    </div>
  );
}
