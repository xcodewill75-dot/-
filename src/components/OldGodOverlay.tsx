import { useEffect, useMemo, useRef, useState } from 'react';
import { Volume2 } from 'lucide-react';
import type { DestroyedSnapshot } from '../shared/chessEngine.ts';
import { sound } from '../utils/sound.ts';

const OLD_GOD_IMAGE = '/assets/aistudio/IMG_2004_4d0c9f85.jpeg';

// Eye anchor percentages inside the square portrait frame of IMG_2004_4d0c9f85.jpeg
const LEFT_EYE_PCT = { x: 40.5, y: 41.2 };
const RIGHT_EYE_PCT = { x: 60.8, y: 38.4 };

interface Point {
  x: number;
  y: number;
}

interface ExplosionEffect {
  id: string;
  x: number;
  y: number;
  isKing: boolean;
  createdAt: number;
}

interface OldGodOverlayProps {
  destroyed: DestroyedSnapshot[];
  onSquareVaporized: (key: string) => void;
  onComplete: () => void;
}

/**
 * Full-viewport synchronized cinematic finale for «Дебют старого бога»:
 * - Plays the uploaded audio file immediately
 * - Pops up the guy's portrait above the chessboard
 * - Fires glowing twin laser beams straight from BOTH eyes directly onto every opponent square
 * - Vaporizes every opponent piece with shockwaves and sparks, finishing with a dramatic victory flash
 */
export function OldGodOverlay({
  destroyed,
  onSquareVaporized,
  onComplete,
}: OldGodOverlayProps) {
  const portraitRef = useRef<HTMLDivElement | null>(null);
  const vaporizedSetRef = useRef<Set<string>>(new Set());

  const [audioBlocked, setAudioBlocked] = useState(false);
  const [phase, setPhase] = useState<'rise' | 'charge' | 'laser' | 'aftermath'>('rise');
  const [laserTarget, setLaserTarget] = useState<Point | null>(null);
  const [eyePoints, setEyePoints] = useState<{ left: Point; right: Point } | null>(null);
  const [explosions, setExplosions] = useState<ExplosionEffect[]>([]);
  const [showFlash, setShowFlash] = useState(false);

  // Order targets so pawns/pieces get obliterated rapidly and the enemy King gets blasted last!
  const orderedTargets = useMemo(() => {
    const nonKings = destroyed.filter((d) => d.piece.type !== 'k');
    const kings = destroyed.filter((d) => d.piece.type === 'k');
    // Sweep roughly left-to-right across the board
    nonKings.sort((a, b) => a.square.col - b.square.col || a.square.row - b.square.row);
    return [...nonKings, ...kings];
  }, [destroyed]);

  const measureEyes = (): { left: Point; right: Point } | null => {
    const el = portraitRef.current;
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

  const measureSquareCenter = (row: number, col: number): Point | null => {
    const el = document.querySelector(`[data-square="${row}-${col}"]`);
    if (!el) return null;
    const rect = el.getBoundingClientRect();
    return {
      x: rect.left + rect.width / 2,
      y: rect.top + rect.height / 2,
    };
  };

  useEffect(() => {
    let cancelled = false;
    vaporizedSetRef.current = new Set();

    // Start the real uploaded audio right away
    sound.playOldGodAudio().then((ok) => {
      if (!cancelled && !ok) setAudioBlocked(true);
    });

    const startTime = performance.now();
    const RISE_END = 1500;
    const CHARGE_END = 2250;
    const targetCount = Math.max(1, orderedTargets.length);
    const perTargetMs = Math.max(145, Math.min(240, 3100 / targetCount));
    const LASER_END = CHARGE_END + targetCount * perTargetMs + 320;
    const TOTAL_END = LASER_END + 1150;

    let rafId = 0;
    let lastTargetIdx = -1;

    const tick = (now: number) => {
      if (cancelled) return;
      const elapsed = now - startTime;

      const eyes = measureEyes();
      if (eyes) setEyePoints(eyes);

      if (elapsed < RISE_END) {
        setPhase('rise');
      } else if (elapsed < CHARGE_END) {
        setPhase('charge');
      } else if (elapsed < LASER_END) {
        setPhase('laser');
        const idx = Math.min(
          orderedTargets.length - 1,
          Math.floor((elapsed - CHARGE_END) / perTargetMs)
        );
        const item = orderedTargets[idx];
        if (item) {
          const center = measureSquareCenter(item.square.row, item.square.col);
          if (center) {
            setLaserTarget(center);
          }

          if (idx !== lastTargetIdx) {
            lastTargetIdx = idx;
            const key = `${item.square.row}-${item.square.col}`;
            const isKing = item.piece.type === 'k';

            if (!vaporizedSetRef.current.has(key)) {
              vaporizedSetRef.current.add(key);
              onSquareVaporized(key);
              sound.playLaserZap(isKing ? 0.72 : 1 + (idx % 4) * 0.08);
              sound.playExplosion(isKing);

              if (center) {
                setExplosions((prev) => [
                  ...prev.slice(-18),
                  {
                    id: `${key}_${Date.now()}`,
                    x: center.x,
                    y: center.y,
                    isKing,
                    createdAt: now,
                  },
                ]);
              }

              if (isKing) {
                setShowFlash(true);
                window.setTimeout(() => setShowFlash(false), 420);
              }
            }
          }
        }
      } else if (elapsed < TOTAL_END) {
        setPhase('aftermath');
        setLaserTarget(null);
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
  }, [orderedTargets, onSquareVaporized, onComplete]);

  const handleManualAudioPlay = () => {
    sound.playOldGodAudio().then((ok) => {
      if (ok) setAudioBlocked(false);
    });
  };

  const eyesActive = phase === 'charge' || phase === 'laser';
  const showBeams = phase === 'laser' && eyePoints && laserTarget;

  return (
    <div
      className={`fixed inset-0 z-50 overflow-hidden select-none ${
        phase === 'laser' ? 'animate-god-shake' : ''
      }`}
      style={{ pointerEvents: audioBlocked ? 'auto' : 'none' }}
    >
      {/* Dramatic storm vignette behind portrait */}
      <div
        className="absolute inset-0 transition-opacity duration-500"
        style={{
          background:
            phase === 'laser'
              ? 'radial-gradient(circle at 50% 24%, rgba(220, 38, 38, 0.36), rgba(14, 6, 8, 0.68) 65%, rgba(0, 0, 0, 0.85) 100%)'
              : 'radial-gradient(circle at 50% 26%, rgba(190, 28, 28, 0.25), rgba(12, 8, 10, 0.65) 70%, rgba(0, 0, 0, 0.8) 100%)',
          opacity: phase === 'aftermath' ? 0.35 : 0.95,
        }}
      />

      {/* Fallback unmute button ONLY if browser blocked remote autoplay */}
      {audioBlocked && (
        <button
          type="button"
          onClick={handleManualAudioPlay}
          className="pointer-events-auto fixed right-5 top-5 z-[80] flex items-center gap-2 rounded-lg border border-red-400/60 bg-black/85 px-4 py-2 text-sm font-semibold text-white shadow-xl hover:bg-red-950"
        >
          <Volume2 className="h-4 w-4 text-red-400" />
          Включить звук
        </button>
      )}

      {/* Portrait rising at top-center */}
      <div
        ref={portraitRef}
        className="animate-god-ascend fixed left-1/2 top-[3.5vh] z-[60] aspect-square overflow-hidden rounded-2xl border-2 border-red-500/80 shadow-[0_0_90px_rgba(239,68,68,0.65)]"
        style={{
          width: 'clamp(190px, 28vh, 270px)',
          opacity: phase === 'aftermath' ? 0 : 1,
          transition: 'opacity 0.55s ease',
        }}
      >
        <img
          src={OLD_GOD_IMAGE}
          alt="Старый бог"
          referrerPolicy="no-referrer"
          className="h-full w-full object-cover"
          style={{
            filter:
              phase === 'laser'
                ? 'contrast(1.32) saturate(1.25) brightness(1.08)'
                : 'contrast(1.18) saturate(1.05)',
          }}
        />
        {/* Subtle crimson divine rim overlay */}
        <div
          className="pointer-events-none absolute inset-0"
          style={{
            boxShadow: 'inset 0 0 38px rgba(220, 38, 38, 0.55)',
          }}
        />

        {/* Glowing Eye Flares anchored directly onto his eyes */}
        {eyesActive && (
          <>
            <div
              className="animate-eye-charge pointer-events-none absolute rounded-full"
              style={{
                left: `${LEFT_EYE_PCT.x}%`,
                top: `${LEFT_EYE_PCT.y}%`,
                width: phase === 'laser' ? '26%' : '18%',
                height: phase === 'laser' ? '26%' : '18%',
                background:
                  'radial-gradient(circle, #FFFFFF 0%, #FFE4E6 22%, #FF1F1F 52%, rgba(255,0,0,0) 76%)',
                boxShadow: '0 0 32px 10px rgba(255, 30, 30, 0.9)',
              }}
            />
            <div
              className="animate-eye-charge pointer-events-none absolute rounded-full"
              style={{
                left: `${RIGHT_EYE_PCT.x}%`,
                top: `${RIGHT_EYE_PCT.y}%`,
                width: phase === 'laser' ? '26%' : '18%',
                height: phase === 'laser' ? '26%' : '18%',
                background:
                  'radial-gradient(circle, #FFFFFF 0%, #FFE4E6 22%, #FF1F1F 52%, rgba(255,0,0,0) 76%)',
                boxShadow: '0 0 32px 10px rgba(255, 30, 30, 0.9)',
              }}
            />
          </>
        )}
      </div>

      {/* Subtitle nameplate below portrait during entrance */}
      {phase !== 'aftermath' && (
        <div
          className="fixed left-1/2 z-[62] -translate-x-1/2 whitespace-nowrap rounded-md border border-red-500/60 bg-black/82 px-5 py-1.5 text-center shadow-lg"
          style={{
            top: 'calc(3.5vh + clamp(190px, 28vh, 270px) + 12px)',
          }}
        >
          <span
            className="font-bold tracking-wider text-red-100"
            style={{ fontFamily: 'var(--font-display)', fontSize: 'clamp(1.2rem, 2.2vw, 1.65rem)' }}
          >
            {phase === 'laser' ? 'СТАРЫЙ БОГ ЗДЕСЬ!' : 'Дебют старого бога'}
          </span>
        </div>
      )}

      {/* Twin SVG Laser Beams from exact pupil screen coords to target square */}
      {showBeams && (
        <svg className="pointer-events-none fixed inset-0 z-[65] h-full w-full overflow-visible">
          <defs>
            <filter id="oldGodGlow" x="-40%" y="-40%" width="180%" height="180%">
              <feGaussianBlur stdDeviation="7" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          </defs>

          {/* Outer red plasma glow */}
          <line
            x1={eyePoints.left.x}
            y1={eyePoints.left.y}
            x2={laserTarget.x}
            y2={laserTarget.y}
            stroke="#FF1A1A"
            strokeWidth={18}
            strokeLinecap="round"
            opacity={0.78}
            filter="url(#oldGodGlow)"
          />
          <line
            x1={eyePoints.right.x}
            y1={eyePoints.right.y}
            x2={laserTarget.x}
            y2={laserTarget.y}
            stroke="#FF1A1A"
            strokeWidth={18}
            strokeLinecap="round"
            opacity={0.78}
            filter="url(#oldGodGlow)"
          />

          {/* Inner fiery orange shaft */}
          <line
            x1={eyePoints.left.x}
            y1={eyePoints.left.y}
            x2={laserTarget.x}
            y2={laserTarget.y}
            stroke="#FF7A1A"
            strokeWidth={9}
            strokeLinecap="round"
          />
          <line
            x1={eyePoints.right.x}
            y1={eyePoints.right.y}
            x2={laserTarget.x}
            y2={laserTarget.y}
            stroke="#FF7A1A"
            strokeWidth={9}
            strokeLinecap="round"
          />

          {/* Blinding white laser core */}
          <line
            x1={eyePoints.left.x}
            y1={eyePoints.left.y}
            x2={laserTarget.x}
            y2={laserTarget.y}
            stroke="#FFFFFF"
            strokeWidth={4}
            strokeLinecap="round"
          />
          <line
            x1={eyePoints.right.x}
            y1={eyePoints.right.y}
            x2={laserTarget.x}
            y2={laserTarget.y}
            stroke="#FFFFFF"
            strokeWidth={4}
            strokeLinecap="round"
          />

          {/* Impact flare at target square */}
          <circle
            cx={laserTarget.x}
            cy={laserTarget.y}
            r={28}
            fill="rgba(255, 50, 20, 0.72)"
            filter="url(#oldGodGlow)"
          />
          <circle cx={laserTarget.x} cy={laserTarget.y} r={12} fill="#FFFFFF" />
        </svg>
      )}

      {/* Square Explosions & Scorch Shockwaves */}
      {explosions.map((exp) => (
        <div
          key={exp.id}
          className="pointer-events-none fixed z-[66]"
          style={{ left: exp.x, top: exp.y }}
        >
          <div
            className="animate-shock-ring absolute rounded-full border-4 border-orange-300"
            style={{
              width: exp.isKing ? 110 : 52,
              height: exp.isKing ? 110 : 52,
              boxShadow: '0 0 28px rgba(255, 69, 0, 0.9)',
            }}
          />
          <div
            className="animate-shock-ring absolute rounded-full bg-red-600/70"
            style={{
              width: exp.isKing ? 86 : 38,
              height: exp.isKing ? 86 : 38,
              filter: 'blur(6px)',
            }}
          />
        </div>
      ))}

      {/* Final blinding white-red flash when the enemy King gets vaporized */}
      {showFlash && (
        <div
          className="animate-flash-out pointer-events-none fixed inset-0 z-[75]"
          style={{
            background:
              'radial-gradient(circle, rgba(255,255,255,0.95) 0%, rgba(255,100,40,0.85) 45%, rgba(185,28,28,0.7) 100%)',
          }}
        />
      )}
    </div>
  );
}
