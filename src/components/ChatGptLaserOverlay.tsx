import { useEffect, useRef, useState } from 'react';
import { Volume2 } from 'lucide-react';
import type { DestroyedSnapshot } from '../shared/chessEngine.ts';
import { sound } from '../utils/sound.ts';

const CHATGPT_ICON = '/assets/aistudio/IMG_2006_a8d0b45c.png';

// Angry glowing laser eyes anchored symmetrically inside the ChatGPT emblem
const LEFT_EYE_PCT = { x: 37, y: 45 };
const RIGHT_EYE_PCT = { x: 63, y: 45 };

interface Point {
  x: number;
  y: number;
}

interface TargetPoint extends Point {
  key: string;
}

interface ChatGptLaserOverlayProps {
  destroyed: DestroyedSnapshot[];
  onSquareVaporized: (key: string) => void;
  onComplete: () => void;
}

/**
 * Blunder punishment finale:
 * - ChatGPT icon slams onto the screen
 * - Plays the uploaded thunderous explosion sound (4bd08c8067970b7_f14168f6.mp3)
 * - Fires ONE massive simultaneous laser blast from its eyes that wipes ALL player pieces at once
 * - Displays «ТА ПОШОЛ ТЫ НАХУЙ ПЬЯНЫЙ МАГНУС!»
 */
export function ChatGptLaserOverlay({
  destroyed,
  onSquareVaporized,
  onComplete,
}: ChatGptLaserOverlayProps) {
  const iconRef = useRef<HTMLDivElement | null>(null);
  const firedRef = useRef(false);

  const [audioBlocked, setAudioBlocked] = useState(false);
  const [phase, setPhase] = useState<'rise' | 'blast' | 'aftermath'>('rise');
  const [eyes, setEyes] = useState<{ left: Point; right: Point } | null>(null);
  const [targets, setTargets] = useState<TargetPoint[]>([]);
  const [showFlash, setShowFlash] = useState(false);

  const measureEyes = (): { left: Point; right: Point } | null => {
    const el = iconRef.current;
    if (!el) return null;
    const rect = el.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return null;
    return {
      left: {
        x: rect.left + (rect.width * LEFT_EYE_PCT.x) / 100,
        y: rect.top + (rect.height * LEFT_EYE_PCT.y) / 100,
      },
      right: {
        x: rect.left + (rect.width * RIGHT_EYE_PCT.x) / 100,
        y: rect.top + (rect.height * RIGHT_EYE_PCT.y) / 100,
      },
    };
  };

  const measureTargets = (): TargetPoint[] => {
    const list: TargetPoint[] = [];
    for (const d of destroyed) {
      const key = `${d.square.row}-${d.square.col}`;
      const el = document.querySelector(`[data-square="${key}"]`);
      if (!el) continue;
      const rect = el.getBoundingClientRect();
      list.push({
        key,
        x: rect.left + rect.width / 2,
        y: rect.top + rect.height / 2,
      });
    }
    return list;
  };

  useEffect(() => {
    let cancelled = false;
    firedRef.current = false;

    const startTime = performance.now();
    const RISE_END = 700;
    const BLAST_END = 2900;
    const TOTAL_END = 4200;
    let rafId = 0;

    const tick = (now: number) => {
      if (cancelled) return;
      const elapsed = now - startTime;

      const measuredEyes = measureEyes();
      if (measuredEyes) setEyes(measuredEyes);

      if (elapsed < RISE_END) {
        setPhase('rise');
      } else if (elapsed < BLAST_END) {
        setPhase('blast');
        if (!firedRef.current) {
          firedRef.current = true;
          const pts = measureTargets();
          setTargets(pts);
          // Fire ONE devastating shot killing ALL player pieces simultaneously!
          sound.playChatGptLaserAudio().then((ok) => {
            if (!cancelled && !ok) setAudioBlocked(true);
          });
          setShowFlash(true);
          window.setTimeout(() => setShowFlash(false), 420);
          for (const pt of pts) {
            onSquareVaporized(pt.key);
          }
        }
      } else if (elapsed < TOTAL_END) {
        setPhase('aftermath');
      } else {
        onComplete();
        return;
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => {
      cancelled = true;
      cancelAnimationFrame(rafId);
    };
  }, [destroyed, onSquareVaporized, onComplete]);

  const handleManualAudio = () => {
    sound.playChatGptLaserAudio().then((ok) => {
      if (ok) setAudioBlocked(false);
    });
  };

  return (
    <div
      className={`fixed inset-0 z-50 overflow-hidden select-none ${
        phase === 'blast' ? 'animate-god-shake' : ''
      }`}
      style={{ pointerEvents: audioBlocked ? 'auto' : 'none' }}
    >
      {/* Stormy red-obsidian vignette */}
      <div
        className="absolute inset-0 transition-opacity duration-500"
        style={{
          background:
            phase === 'blast'
              ? 'radial-gradient(circle at 50% 24%, rgba(239, 68, 68, 0.45), rgba(14, 6, 8, 0.72) 62%, rgba(0, 0, 0, 0.88) 100%)'
              : 'radial-gradient(circle at 50% 25%, rgba(16, 185, 129, 0.18), rgba(12, 10, 14, 0.62) 65%, rgba(0, 0, 0, 0.82) 100%)',
          opacity: phase === 'aftermath' ? 0.35 : 0.96,
        }}
      />

      {audioBlocked && (
        <button
          type="button"
          onClick={handleManualAudio}
          className="pointer-events-auto fixed right-5 top-5 z-[80] flex items-center gap-2 rounded-lg border border-red-400/60 bg-black/85 px-4 py-2 text-sm font-semibold text-white shadow-xl hover:bg-red-950"
        >
          <Volume2 className="h-4 w-4 text-red-400" />
          Включить звук
        </button>
      )}

      {/* ChatGPT Emblem descending at top-center */}
      <div
        ref={iconRef}
        className="animate-god-ascend fixed left-1/2 top-[4vh] z-[60] flex aspect-square items-center justify-center rounded-full border-4 border-red-500 bg-white p-5 shadow-[0_0_95px_rgba(239,68,68,0.85)]"
        style={{
          width: 'clamp(170px, 24vh, 230px)',
          opacity: phase === 'aftermath' ? 0 : 1,
          transition: 'opacity 0.55s ease',
        }}
      >
        <img
          src={CHATGPT_ICON}
          alt="ChatGPT"
          referrerPolicy="no-referrer"
          className="h-full w-full object-contain"
        />

        {/* Angry glowing laser eyes */}
        <div
          className="animate-eye-charge pointer-events-none absolute rounded-full"
          style={{
            left: `${LEFT_EYE_PCT.x}%`,
            top: `${LEFT_EYE_PCT.y}%`,
            width: phase === 'blast' ? '28%' : '20%',
            height: phase === 'blast' ? '28%' : '20%',
            background:
              'radial-gradient(circle, #FFFFFF 0%, #FFE4E6 25%, #FF1A1A 56%, rgba(255,0,0,0) 78%)',
            boxShadow: '0 0 36px 12px rgba(255, 30, 30, 0.95)',
          }}
        />
        <div
          className="animate-eye-charge pointer-events-none absolute rounded-full"
          style={{
            left: `${RIGHT_EYE_PCT.x}%`,
            top: `${RIGHT_EYE_PCT.y}%`,
            width: phase === 'blast' ? '28%' : '20%',
            height: phase === 'blast' ? '28%' : '20%',
            background:
              'radial-gradient(circle, #FFFFFF 0%, #FFE4E6 25%, #FF1A1A 56%, rgba(255,0,0,0) 78%)',
            boxShadow: '0 0 36px 12px rgba(255, 30, 30, 0.95)',
          }}
        />
      </div>

      {/* Angry shout banner */}
      {phase !== 'aftermath' && (
        <div
          className="fixed left-1/2 z-[64] max-w-[92vw] -translate-x-1/2 rounded-xl border border-red-500/80 bg-black/90 px-5 py-2.5 text-center shadow-[0_14px_50px_rgba(220,38,38,0.45)]"
          style={{
            top: 'calc(4vh + clamp(170px, 24vh, 230px) + 14px)',
          }}
        >
          <span
            className="font-bold leading-tight tracking-wide text-red-100"
            style={{ fontSize: 'clamp(1rem, 2.3vw, 1.45rem)' }}
          >
            ТА ПОШОЛ ТЫ НАХУЙ ПЬЯНЫЙ МАГНУС!
          </span>
        </div>
      )}

      {/* ONE synchronized volley wiping ALL player pieces at once */}
      {phase === 'blast' && eyes && targets.length > 0 && (
        <svg className="pointer-events-none fixed inset-0 z-[62] h-full w-full overflow-visible">
          <defs>
            <filter id="gptLaserGlow" x="-40%" y="-40%" width="180%" height="180%">
              <feGaussianBlur stdDeviation="8" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          </defs>

          {targets.map((pt, i) => {
            const eye = i % 2 === 0 ? eyes.left : eyes.right;
            return (
              <g key={pt.key}>
                <line
                  x1={eye.x}
                  y1={eye.y}
                  x2={pt.x}
                  y2={pt.y}
                  stroke="#FF1A1A"
                  strokeWidth={16}
                  strokeLinecap="round"
                  opacity={0.78}
                  filter="url(#gptLaserGlow)"
                />
                <line
                  x1={eye.x}
                  y1={eye.y}
                  x2={pt.x}
                  y2={pt.y}
                  stroke="#FF8A1A"
                  strokeWidth={8}
                  strokeLinecap="round"
                />
                <line
                  x1={eye.x}
                  y1={eye.y}
                  x2={pt.x}
                  y2={pt.y}
                  stroke="#FFFFFF"
                  strokeWidth={3.5}
                  strokeLinecap="round"
                />
                <circle
                  cx={pt.x}
                  cy={pt.y}
                  r={24}
                  fill="rgba(255, 60, 20, 0.72)"
                  filter="url(#gptLaserGlow)"
                />
                <circle cx={pt.x} cy={pt.y} r={9} fill="#FFFFFF" />
              </g>
            );
          })}
        </svg>
      )}

      {/* Simultaneous explosion rings across every vaporized square */}
      {phase === 'blast' &&
        targets.map((pt) => (
          <div
            key={`exp_${pt.key}`}
            className="pointer-events-none fixed z-[66]"
            style={{ left: pt.x, top: pt.y }}
          >
            <div
              className="animate-shock-ring absolute h-20 w-20 rounded-full border-4 border-orange-300"
              style={{ boxShadow: '0 0 26px rgba(255, 69, 0, 0.9)' }}
            />
          </div>
        ))}

      {/* Blinding impact flash */}
      {showFlash && (
        <div
          className="animate-flash-out pointer-events-none fixed inset-0 z-[75]"
          style={{
            background:
              'radial-gradient(circle, rgba(255,255,255,0.95) 0%, rgba(255,70,30,0.85) 50%, rgba(160,16,16,0.65) 100%)',
          }}
        />
      )}
    </div>
  );
}
