import { useEffect, useMemo, useRef, useState } from 'react';
import type { DestroyedSnapshot, PieceColor } from '../shared/chessEngine.ts';
import { ChessPieceIcon } from './ChessPieces.tsx';
import { sound } from '../utils/sound.ts';

const MOLLUSK_IMG = '/assets/aistudio/BEDDC412-8DAB-4661-AC5E-D8D9098C1C6D_bd29d660.png';
const CHATGPT_ICON = '/assets/aistudio/IMG_2006_a8d0b45c.png';

interface MolluskOverlayProps {
  destroyed: DestroyedSnapshot[];
  orientation: PieceColor;
  onSquareKicked: (key: string) => void;
  onComplete: () => void;
}

interface KickedPiece {
  id: string;
  row: number;
  col: number;
  startX: number; // % of board
  startY: number;
  dx: number; // px kick vector
  dy: number;
  rot: number;
  type: DestroyedSnapshot['piece']['type'];
  color: PieceColor;
  hitTime: number; // ms
}

function toBoardPercent(row: number, col: number, orientation: PieceColor) {
  const vr = orientation === 'w' ? row : 7 - row;
  const vc = orientation === 'w' ? col : 7 - col;
  return {
    x: vc * 12.5 + 6.25,
    y: vr * 12.5 + 6.25,
  };
}

/**
 * Board-level chaotic sequence for «Дебют малюска»:
 * 1) New piece «малюск» (black cat) appears in the center of the board
 * 2) ChatGPT slides in trying to pet him
 * 3) «Малюск» snaps and kicks EVERY opponent piece flying off the board
 * 4) ChatGPT freezes in confusion and asks «я че пьяный?» before the match ends
 */
export function MolluskOverlay({
  destroyed,
  orientation,
  onSquareKicked,
  onComplete,
}: MolluskOverlayProps) {
  const kickedSetRef = useRef<Set<string>>(new Set());
  const [elapsed, setElapsed] = useState(0);
  const [phase, setPhase] = useState<'enter' | 'pet' | 'kick' | 'confused'>('enter');

  const kickedSpecs = useMemo<KickedPiece[]>(() => {
    const ordered = [...destroyed].sort(
      (a, b) => b.square.row - a.square.row || a.square.col - b.square.col
    );
    const step = Math.max(95, Math.min(165, 2200 / Math.max(1, ordered.length)));
    return ordered.map((item, idx) => {
      const pos = toBoardPercent(item.square.row, item.square.col, orientation);
      const angle = ((idx * 119 + 25) % 360) * (Math.PI / 180);
      const dist = 360 + (idx % 3) * 110;
      return {
        id: `kick_${item.piece.id}_${idx}`,
        row: item.square.row,
        col: item.square.col,
        startX: pos.x,
        startY: pos.y,
        dx: Math.cos(angle) * dist,
        dy: Math.sin(angle) * dist - 80,
        rot: (idx % 2 === 0 ? 1 : -1) * (420 + (idx % 4) * 90),
        type: item.piece.type,
        color: item.piece.color,
        hitTime: 2250 + idx * step,
      };
    });
  }, [destroyed, orientation]);

  useEffect(() => {
    sound.playMeow();
    kickedSetRef.current = new Set();

    const start = performance.now();
    const lastKick = kickedSpecs.length > 0 ? kickedSpecs[kickedSpecs.length - 1].hitTime : 2400;
    const CONFUSED_START = lastKick + 350;
    const TOTAL_END = CONFUSED_START + 1750;

    let rafId = 0;

    const tick = (now: number) => {
      const t = now - start;
      setElapsed(t);

      if (t < 1050) {
        setPhase('enter');
      } else if (t < 2250) {
        setPhase('pet');
      } else if (t < CONFUSED_START) {
        setPhase('kick');
      } else {
        setPhase('confused');
      }

      for (const kp of kickedSpecs) {
        const key = `${kp.row}-${kp.col}`;
        if (t >= kp.hitTime && !kickedSetRef.current.has(key)) {
          kickedSetRef.current.add(key);
          onSquareKicked(key);
          sound.playKick(0.85 + (Math.random() * 0.4));
        }
      }

      if (t < TOTAL_END) {
        rafId = requestAnimationFrame(tick);
      } else {
        onComplete();
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [kickedSpecs, onSquareKicked, onComplete]);

  // Calculate «малюск» live position: center -> hopping rapidly between enemy pieces
  const catPos = useMemo(() => {
    if (phase === 'enter' || phase === 'pet' || kickedSpecs.length === 0) {
      return { x: 50, y: 52, rot: 0, flip: 1, scale: phase === 'enter' ? Math.min(1, elapsed / 450) : 1 };
    }
    if (phase === 'confused') {
      return { x: 46, y: 50, rot: -4, flip: 1, scale: 1.05 };
    }
    // Find current active kick target
    let activeIdx = 0;
    for (let i = 0; i < kickedSpecs.length; i++) {
      if (elapsed >= kickedSpecs[i].hitTime - 110) activeIdx = i;
    }
    const target = kickedSpecs[activeIdx];
    const prev = activeIdx > 0 ? kickedSpecs[activeIdx - 1] : { startX: 50, startY: 52, hitTime: 2200 };
    const segDur = Math.max(85, target.hitTime - prev.hitTime);
    const segT = Math.max(0, Math.min(1, (elapsed - (target.hitTime - segDur)) / segDur));
    const x = prev.startX + (target.startX - prev.startX) * segT;
    const y = prev.startY + (target.startY - prev.startY) * segT - Math.sin(segT * Math.PI) * 10;
    const flip = target.startX < prev.startX ? -1 : 1;
    const rot = Math.sin(segT * Math.PI * 2) * 18;
    return { x, y, rot, flip, scale: 1.05 };
  }, [phase, elapsed, kickedSpecs]);

  // ChatGPT slides in to pet the cat, then recoils shocked!
  const gptState = useMemo(() => {
    if (phase === 'enter') {
      return { x: 118, y: 24, opacity: 0, petting: false };
    }
    if (phase === 'pet') {
      const p = Math.min(1, (elapsed - 1050) / 600);
      const eased = 1 - Math.pow(1 - p, 3);
      return { x: 110 - eased * 40, y: 30, opacity: 1, petting: p > 0.65 };
    }
    if (phase === 'kick') {
      return { x: 84, y: 18, opacity: 0.95, petting: false };
    }
    return { x: 76, y: 22, opacity: 1, petting: false };
  }, [phase, elapsed]);

  return (
    <div className="pointer-events-none absolute inset-0 z-30 overflow-visible select-none">
      {/* Subtle dramatic vignette */}
      <div
        className="absolute inset-0 rounded-md transition-opacity duration-300"
        style={{
          background:
            phase === 'kick'
              ? 'radial-gradient(circle at 50% 50%, rgba(245, 158, 11, 0.14), rgba(15, 12, 16, 0.45) 80%)'
              : 'radial-gradient(circle at 50% 50%, rgba(245, 200, 90, 0.16), rgba(10, 10, 14, 0.35) 75%)',
          opacity: phase === 'confused' ? 0.55 : 0.95,
        }}
      />

      {/* Flying kicked opponent pieces */}
      {kickedSpecs.map((kp) => {
        if (elapsed < kp.hitTime) return null;
        const t = Math.min(1, (elapsed - kp.hitTime) / 720);
        const eased = 1 - Math.pow(1 - t, 2.2);
        const opacity = t < 0.72 ? 1 : Math.max(0, (1 - t) / 0.28);
        return (
          <div key={kp.id}>
            {/* Kick impact ring */}
            {t < 0.45 && (
              <div
                className="animate-shock-ring absolute rounded-full border-2 border-amber-300"
                style={{
                  left: `${kp.startX}%`,
                  top: `${kp.startY}%`,
                  width: '12%',
                  height: '12%',
                }}
              />
            )}
            {/* Piece flying off board */}
            <div
              className="absolute flex items-center justify-center"
              style={{
                left: `${kp.startX}%`,
                top: `${kp.startY}%`,
                width: '12.5%',
                height: '12.5%',
                opacity,
                zIndex: 18,
                transform: `translate(calc(-50% + ${kp.dx * eased}px), calc(-50% + ${kp.dy * eased}px)) rotate(${kp.rot * eased}deg) scale(${1 - eased * 0.35})`,
              }}
            >
              <div className="h-[84%] w-[84%]">
                <ChessPieceIcon type={kp.type} color={kp.color} />
              </div>
            </div>
          </div>
        );
      })}

      {/* ChatGPT sliding in to pet «малюск», then shocked asking «я че пьяный?» */}
      {gptState.opacity > 0 && (
        <div
          className="absolute z-30 flex flex-col items-center transition-all duration-300"
          style={{
            left: `${gptState.x}%`,
            top: `${gptState.y}%`,
            opacity: gptState.opacity,
            transform: `translate(-50%, -50%) ${phase === 'kick' ? 'rotate(14deg) scale(0.95)' : 'rotate(0deg)'}`,
          }}
        >
          {/* Speech bubble */}
          {phase === 'pet' && (
            <div className="mb-1.5 whitespace-nowrap rounded-lg border border-emerald-400/50 bg-[#141A18]/95 px-2.5 py-1 text-[11px] font-semibold text-emerald-100 shadow-lg">
              О, котик, дай поглажу...
            </div>
          )}
          {phase === 'confused' && (
            <div className="animate-modal-in mb-1.5 whitespace-nowrap rounded-xl border border-amber-400/70 bg-white px-3.5 py-1.5 text-sm font-bold text-[#14110C] shadow-xl">
              я че пьяный?
            </div>
          )}

          <div className="relative flex h-14 w-14 items-center justify-center rounded-full border-2 border-emerald-400/70 bg-white p-2.5 shadow-[0_8px_30px_rgba(0,0,0,0.6)] sm:h-16 sm:w-16">
            <img
              src={CHATGPT_ICON}
              alt="ChatGPT"
              referrerPolicy="no-referrer"
              className="h-full w-full object-contain"
            />
            {/* Petting hand indicator when ChatGPT reaches toward cat */}
            {gptState.petting && (
              <span
                className="absolute -bottom-2 -left-4 text-2xl"
                style={{
                  transform: `rotate(${Math.sin(elapsed * 0.02) * 18}deg)`,
                }}
              >
                👋
              </span>
            )}
          </div>
        </div>
      )}

      {/* «Малюск» black cat figure */}
      <div
        className="absolute z-20"
        style={{
          left: `${catPos.x}%`,
          top: `${catPos.y}%`,
          width: phase === 'kick' ? '23%' : '30%',
          transform: `translate(-50%, -50%) scale(${catPos.scale}) scaleX(${catPos.flip}) rotate(${catPos.rot}deg)`,
          filter:
            phase === 'kick'
              ? 'drop-shadow(0 0 18px rgba(245, 158, 11, 0.78))'
              : 'drop-shadow(0 10px 26px rgba(0, 0, 0, 0.75))',
        }}
      >
        <img
          src={MOLLUSK_IMG}
          alt="Малюск"
          referrerPolicy="no-referrer"
          className="h-auto w-full object-contain"
        />
      </div>

      {/* Title banner on enter */}
      {phase === 'enter' && (
        <div className="animate-banner-slam absolute left-1/2 top-[16%] z-40 whitespace-nowrap rounded-lg border border-amber-400/60 bg-[#141214]/92 px-6 py-2.5 text-center shadow-2xl">
          <div
            className="font-bold tracking-wide text-amber-200"
            style={{ fontFamily: 'var(--font-display)', fontSize: 'clamp(1.6rem, 3vw, 2.2rem)' }}
          >
            Дебют малюска
          </div>
        </div>
      )}
    </div>
  );
}
