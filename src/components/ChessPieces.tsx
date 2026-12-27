import type { PieceColor, PieceType } from '../shared/chessEngine.ts';

interface ChessPieceIconProps {
  type: PieceType;
  color: PieceColor;
  className?: string;
}

/**
 * Crisp Staunton-style inline SVG chess pieces with balanced strokes and highlights
 * for high legibility on both ivory and walnut squares.
 */
export function ChessPieceIcon({ type, color, className = 'w-full h-full' }: ChessPieceIconProps) {
  const isWhite = color === 'w';
  const fill = isWhite ? '#FBF7EE' : '#1E2025';
  const stroke = isWhite ? '#231D17' : '#D5CBB8';
  const detail = isWhite ? '#3D3125' : '#EFE7D6';
  const highlight = isWhite ? '#FFFFFF' : '#3C404A';
  const sw = isWhite ? 1.8 : 1.45;

  return (
    <svg
      viewBox="0 0 45 45"
      className={className}
      aria-hidden="true"
      style={{
        filter: isWhite
          ? 'drop-shadow(0 2px 2px rgba(10, 8, 6, 0.35))'
          : 'drop-shadow(0 2px 2px rgba(0, 0, 0, 0.55))',
      }}
    >
      {type === 'p' && (
        <g strokeLinejoin="round" strokeLinecap="round">
          <path
            d="M22.5 9c-2.21 0-4 1.79-4 4 0 .89.29 1.71.78 2.38C17.33 16.5 16 18.59 16 21c0 2.03.94 3.84 2.41 5.03-3 1.06-7.41 5.55-7.41 13.47h23c0-7.92-4.41-12.41-7.41-13.47 1.47-1.19 2.41-3 2.41-5.03 0-2.41-1.33-4.5-3.28-5.62.49-.67.78-1.49.78-2.38 0-2.21-1.79-4-4-4z"
            fill={fill}
            stroke={stroke}
            strokeWidth={sw}
          />
          <path d="M13.5 36.5h18" stroke={detail} strokeWidth={1.1} opacity={isWhite ? 0.35 : 0.45} />
          <ellipse cx="20.6" cy="12.2" rx="1.2" ry="1.6" fill={highlight} opacity={0.45} />
        </g>
      )}

      {type === 'r' && (
        <g strokeLinejoin="round" strokeLinecap="round">
          <path
            d="M9 39h27v-3H9v3zM12 36v-4h21v4H12zM11 14V9h4v2h5V9h5v2h5V9h4v5"
            fill={fill}
            stroke={stroke}
            strokeWidth={sw}
          />
          <path d="M34 14l-3 3H14l-3-3" fill={fill} stroke={stroke} strokeWidth={sw} />
          <path d="M31 17v12.5H14V17" fill={fill} stroke={stroke} strokeWidth={sw} />
          <path d="M31 29.5l1.5 2.5h-20l1.5-2.5" fill={fill} stroke={stroke} strokeWidth={sw} />
          <path d="M11 14h23" stroke={detail} strokeWidth={1.2} />
          <path d="M14 17h17M14 29.5h17" stroke={detail} strokeWidth={1.1} opacity={isWhite ? 0.4 : 0.5} />
        </g>
      )}

      {type === 'n' && (
        <g strokeLinejoin="round" strokeLinecap="round">
          <path
            d="M22 10c10.5 1 16.5 8 16 29H15c0-9 10-6.5 8-21"
            fill={fill}
            stroke={stroke}
            strokeWidth={sw}
          />
          <path
            d="M24 18c.38 2.91-5.55 7.37-8 9-3 2-2.82 4.34-5 4-1.042-.94 1.41-3.04 0-3-1 0 .19 1.23-1 2-1 0-4.003 1-4-4 0-2 6-12 6-12s1.89-1.9 2-3.5c-.73-.994-.5-2-.5-3 1-1 3 2.5 3 2.5h2s.78-1.992 2.5-3c1 0 1 3 1 3"
            fill={fill}
            stroke={stroke}
            strokeWidth={sw}
          />
          <circle cx="9.5" cy="25.5" r="0.8" fill={detail} stroke={detail} strokeWidth={0.8} />
          <path
            d="M15 15.5c-.5 1.1-1.3 1.7-2 2"
            stroke={detail}
            strokeWidth={1.5}
          />
          <path
            d="M24.55 10.4l-.45 1.45.5.15c3.15 1 5.65 2.49 7.9 6.75s2.75 10.56 2.25 20.25h-1.25c.5-9.5-1.15-15.1-3.05-18.85s-4.15-5.75-6.65-6.45"
            fill={isWhite ? '#DFD6C5' : '#D5CBB8'}
            opacity={isWhite ? 0.6 : 0.3}
          />
        </g>
      )}

      {type === 'b' && (
        <g strokeLinejoin="round" strokeLinecap="round">
          <path
            d="M9 36c3.39-.97 10.11.43 13.5-2 3.39 2.43 10.11 1.03 13.5 2 0 0 1.65.54 3 2-.68.97-1.65.99-3 .5-3.39-.97-10.11.46-13.5-1-3.39 1.46-10.11.03-13.5 1-1.354.49-2.323.47-3-.5 1.354-1.94 3-2 3-2z"
            fill={fill}
            stroke={stroke}
            strokeWidth={sw}
          />
          <path
            d="M15 32c2.5 2.5 12.5 2.5 15 0 .5-1.5 0-2 0-2 0-2.5-2.5-4-2.5-4 5.5-1.5 6-11.5-5-15.5-11 4-10.5 14-5 15.5 0 0-2.5 1.5-2.5 4 0 0-.5.5 0 2z"
            fill={fill}
            stroke={stroke}
            strokeWidth={sw}
          />
          <circle cx="22.5" cy="8" r="2.5" fill={fill} stroke={stroke} strokeWidth={sw} />
          <path d="M17.5 26h10M15 30h15M22.5 15.5v5M20 18h5" stroke={detail} strokeWidth={1.5} />
        </g>
      )}

      {type === 'q' && (
        <g strokeLinejoin="round" strokeLinecap="round">
          <path
            d="M9 26c8.5-1.5 21-1.5 27 0l2.5-12.5L31 25l-.3-14.1-5.2 13.6-3-14.5-3 14.5-5.2-13.6L14 25 6.5 13.5 9 26z"
            fill={fill}
            stroke={stroke}
            strokeWidth={sw}
          />
          <path
            d="M9 26c0 2 1.5 2 2.5 4 1 1.5 1 1 .5 3.5-1.5 1-1.5 2.5-1.5 2.5-1.5 1.5.5 2.5.5 2.5 6.5 1 16.5 1 23 0 0 0 1.5-1 0-2.5 0 0 .5-1.5-1-2.5-.5-2.5-.5-2 .5-3.5 1-2 2.5-2 2.5-4-8.5-1.5-18.5-1.5-27 0z"
            fill={fill}
            stroke={stroke}
            strokeWidth={sw}
          />
          <circle cx="6" cy="12" r="2" fill={fill} stroke={stroke} strokeWidth={1.5} />
          <circle cx="14" cy="9" r="2" fill={fill} stroke={stroke} strokeWidth={1.5} />
          <circle cx="22.5" cy="8" r="2" fill={fill} stroke={stroke} strokeWidth={1.5} />
          <circle cx="31" cy="9" r="2" fill={fill} stroke={stroke} strokeWidth={1.5} />
          <circle cx="39" cy="12" r="2" fill={fill} stroke={stroke} strokeWidth={1.5} />
          <path
            d="M11.5 30c3.5-1 18.5-1 22 0M12 33.5c6-1 15-1 21 0"
            fill="none"
            stroke={detail}
            strokeWidth={1.3}
          />
        </g>
      )}

      {type === 'k' && (
        <g strokeLinejoin="round" strokeLinecap="round">
          <path d="M22.5 11.63V6M20 8h5" stroke={stroke} strokeWidth={sw + 0.3} />
          <path
            d="M22.5 25s4.5-7.5 3-10.5c0 0-1-2.5-3-2.5s-3 2.5-3 2.5c-1.5 3 3 10.5 3 10.5"
            fill={fill}
            stroke={stroke}
            strokeWidth={sw}
          />
          <path
            d="M11.5 37c5.5 3.5 15.5 3.5 21 0v-7s9-4.5 6-10.5c-4-6.5-13.5-3.5-16 4V27v-3.5c-3.5-7.5-13-10.5-16-4-3 6 5 10 5 10V37z"
            fill={fill}
            stroke={stroke}
            strokeWidth={sw}
          />
          <path
            d="M11.5 30c5.5-3 15.5-3 21 0M11.5 33.5c5.5-3 15.5-3 21 0M11.5 37c5.5-3 15.5-3 21 0"
            fill="none"
            stroke={detail}
            strokeWidth={1.3}
          />
        </g>
      )}
    </svg>
  );
}
