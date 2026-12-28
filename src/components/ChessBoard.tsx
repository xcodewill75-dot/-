import { useEffect, useMemo, useState } from 'react';
import { Crown, Crosshair, Eye, Gem } from 'lucide-react';
import {
  getLegalMovesForSquare,
  isPromotionMove,
} from '../shared/chessEngine.ts';
import type {
  DestroyedSnapshot,
  GameState,
  PeterOneState,
  Piece,
  PieceColor,
  PieceType,
  Square,
  TransformationSnapshot,
} from '../shared/chessEngine.ts';
import type { BestMoveHint } from '../types/chess.ts';
import { ChessPieceIcon } from './ChessPieces.tsx';
import { GenghisOverlay } from './GenghisOverlay.tsx';
import { MolluskOverlay } from './MolluskOverlay.tsx';
import { PeashooterOverlay } from './PeashooterOverlay.tsx';
import { GreatWallOverlay } from './GreatWallOverlay.tsx';

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];

interface ChessBoardProps {
  game: GameState;
  displayBoard: GameState['board'];
  orientation: PieceColor;
  canInteract: boolean;
  myPeterOne: PeterOneState | null;
  peashooterTargeting: boolean;
  onPeashooterPick: (sq: Square) => void;
  bestMove: BestMoveHint | null;
  opponentSelectedSquare: Square | null;
  onSelectedChange: (sq: Square | null) => void;
  onMove: (from: Square, to: Square, promotion?: PieceType) => void;
  genghisEffect: {
    eventId: string;
    actorColor: PieceColor;
    transformed: TransformationSnapshot[];
  } | null;
  onGenghisComplete: () => void;
  molluskEffect: {
    eventId: string;
    destroyed: DestroyedSnapshot[];
  } | null;
  onSquareKicked: (key: string) => void;
  onMolluskComplete: () => void;
  peashooterEffect: {
    eventId: string;
    target: Square;
    removedPiece: Piece;
  } | null;
  onPeashooterHit: (key: string) => void;
  onPeashooterComplete: () => void;
  greatWallEffect: {
    eventId: string;
    actorColor: PieceColor;
    wallRows: number[];
  } | null;
  onGreatWallComplete: () => void;
  hiddenSquares: Set<string>;
  scorchedSquares: Set<string>;
  isShakingHoard: boolean;
}

function squareToPercent(sq: Square, orientation: PieceColor) {
  const vRow = orientation === 'w' ? sq.row : 7 - sq.row;
  const vCol = orientation === 'w' ? sq.col : 7 - sq.col;
  return {
    x: vCol * 12.5 + 6.25,
    y: vRow * 12.5 + 6.25,
  };
}

export function ChessBoard({
  game,
  displayBoard,
  orientation,
  canInteract,
  myPeterOne,
  peashooterTargeting,
  onPeashooterPick,
  bestMove,
  opponentSelectedSquare,
  onSelectedChange,
  onMove,
  genghisEffect,
  onGenghisComplete,
  molluskEffect,
  onSquareKicked,
  onMolluskComplete,
  peashooterEffect,
  onPeashooterHit,
  onPeashooterComplete,
  greatWallEffect,
  onGreatWallComplete,
  hiddenSquares,
  scorchedSquares,
  isShakingHoard,
}: ChessBoardProps) {
  const [selected, setSelected] = useState<Square | null>(null);
  const [dragFrom, setDragFrom] = useState<Square | null>(null);
  const [dragOver, setDragOver] = useState<Square | null>(null);
  const [pendingPromo, setPendingPromo] = useState<{ from: Square; to: Square } | null>(null);

  const isOverlayBusy = Boolean(genghisEffect || molluskEffect || peashooterEffect || greatWallEffect);

  // Inform server whenever selection changes so host's Cheater Mode can spy live
  useEffect(() => {
    onSelectedChange(selected);
  }, [selected, onSelectedChange]);

  // Clear local selection when entering Peashooter targeting or losing turn
  useEffect(() => {
    if (peashooterTargeting || !canInteract) {
      setSelected(null);
      setDragFrom(null);
      setDragOver(null);
    }
  }, [peashooterTargeting, canInteract]);

  const legalTargets = useMemo(() => {
    if (!selected || !canInteract || peashooterTargeting) return [];
    return getLegalMovesForSquare(game, selected);
  }, [game, selected, canInteract, peashooterTargeting]);

  const legalSet = useMemo(() => {
    const s = new Set<string>();
    for (const sq of legalTargets) s.add(`${sq.row}-${sq.col}`);
    return s;
  }, [legalTargets]);

  const rows = useMemo(
    () => (orientation === 'w' ? [0, 1, 2, 3, 4, 5, 6, 7] : [7, 6, 5, 4, 3, 2, 1, 0]),
    [orientation]
  );
  const cols = useMemo(
    () => (orientation === 'w' ? [0, 1, 2, 3, 4, 5, 6, 7] : [7, 6, 5, 4, 3, 2, 1, 0]),
    [orientation]
  );

  const isPeashooterTargetable = (piece: Piece | null) =>
    Boolean(
      peashooterTargeting &&
        piece &&
        piece.color !== orientation &&
        piece.type !== 'k' &&
        piece.type !== 'q'
    );

  const executeMove = (from: Square, to: Square) => {
    if (isPromotionMove(game, from, to)) {
      setPendingPromo({ from, to });
      setSelected(null);
      return;
    }
    onMove(from, to);
    setSelected(null);
  };

  const handleSquareClick = (row: number, col: number) => {
    if (isOverlayBusy || pendingPromo) return;
    const clickedPiece = displayBoard[row][col];

    if (peashooterTargeting) {
      if (isPeashooterTargetable(clickedPiece)) {
        onPeashooterPick({ row, col });
      }
      return;
    }

    if (!canInteract) return;

    if (selected) {
      if (selected.row === row && selected.col === col) {
        setSelected(null);
        return;
      }
      if (legalSet.has(`${row}-${col}`)) {
        executeMove(selected, { row, col });
        return;
      }
      if (clickedPiece && clickedPiece.color === orientation && game.turn === orientation) {
        setSelected({ row, col });
        return;
      }
      setSelected(null);
      return;
    }

    if (clickedPiece && clickedPiece.color === orientation && game.turn === orientation) {
      setSelected({ row, col });
    }
  };

  const handleDragStart = (row: number, col: number, e: React.DragEvent) => {
    if (!canInteract || pendingPromo || isOverlayBusy || peashooterTargeting) {
      e.preventDefault();
      return;
    }
    const piece = displayBoard[row][col];
    if (!piece || piece.color !== orientation || game.turn !== orientation) {
      e.preventDefault();
      return;
    }
    setDragFrom({ row, col });
    setSelected({ row, col });
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', `${row}-${col}`);
  };

  const handleDrop = (row: number, col: number, e: React.DragEvent) => {
    e.preventDefault();
    setDragOver(null);
    if (!dragFrom) return;
    const legal = getLegalMovesForSquare(game, dragFrom);
    if (legal.some((sq) => sq.row === row && sq.col === col)) {
      executeMove(dragFrom, { row, col });
    }
    setDragFrom(null);
  };

  const isLight = (row: number, col: number) => (row + col) % 2 === 0;

  // Arrow coordinates for host-only Cheater Mode best move
  const bestMoveArrow = useMemo(() => {
    if (!bestMove || peashooterTargeting) return null;
    const from = squareToPercent(bestMove.from, orientation);
    const to = squareToPercent(bestMove.to, orientation);
    const dx = to.x - from.x;
    const dy = to.y - from.y;
    const len = Math.hypot(dx, dy) || 1;
    const ux = dx / len;
    const uy = dy / len;
    // Shorten tip slightly so arrowhead sits cleanly centered on target square
    const endX = to.x - ux * 2.2;
    const endY = to.y - uy * 2.2;
    return { x1: from.x, y1: from.y, x2: endX, y2: endY };
  }, [bestMove, orientation, peashooterTargeting]);

  const lastHistoryMove = game.history.length > 0 ? game.history[game.history.length - 1] : null;
  const brilliantDestKey =
    lastHistoryMove && lastHistoryMove.brilliant && !lastHistoryMove.special
      ? `${lastHistoryMove.to.row}-${lastHistoryMove.to.col}`
      : null;

  return (
    <div
      className={`relative w-full max-w-[600px] select-none ${
        isShakingHoard ? 'animate-hoard-shake' : ''
      }`}
    >
      {/* Walnut tournament frame */}
      <div className="relative rounded-xl border border-[#3E3228] bg-[#241D17] p-2.5 shadow-[0_24px_70px_rgba(0,0,0,0.65)] sm:p-3.5">
        <div className="relative aspect-square w-full overflow-visible rounded-md">
          <div className="grid h-full w-full grid-cols-8 grid-rows-8 overflow-hidden rounded-md ring-1 ring-black/40">
            {rows.map((row, visualRowIdx) =>
              cols.map((col, visualColIdx) => {
                const key = `${row}-${col}`;
                const piece = displayBoard[row][col];
                const light = isLight(row, col);
                const isSelected = selected?.row === row && selected?.col === col;
                const isLegal = legalSet.has(key);
                const isLastFrom = game.lastMove?.from.row === row && game.lastMove?.from.col === col;
                const isLastTo = game.lastMove?.to.row === row && game.lastMove?.to.col === col;
                const isKingCheck =
                  game.inCheckColor !== null &&
                  piece?.type === 'k' &&
                  piece?.color === game.inCheckColor;
                const isDragTarget = dragOver?.row === row && dragOver?.col === col;
                const isHidden = hiddenSquares.has(key);
                const isScorched = scorchedSquares.has(key);
                const isPeaTarget = isPeashooterTargetable(piece);
                const isOppSpy =
                  opponentSelectedSquare?.row === row && opponentSelectedSquare?.col === col;
                const isBrilliantDest = brilliantDestKey === key;

                // Owner-only Peter I decoy / real king tags
                const isRealKingPawn =
                  Boolean(myPeterOne && piece && myPeterOne.realKingPawnId === piece.id);
                const isFakeKing =
                  Boolean(myPeterOne && piece && myPeterOne.fakeKingId === piece.id);

                let bg = light ? '#EDE0CC' : '#7D5E44';
                if (isLastFrom || isLastTo) {
                  bg = light ? '#E7D18A' : '#A98A46';
                }
                if (isSelected) {
                  bg = light ? '#D9C074' : '#9B803C';
                }
                if (isBrilliantDest) {
                  bg = light ? '#7DD3FC' : '#0284C7';
                }

                return (
                  <button
                    key={key}
                    type="button"
                    data-square={key}
                    onClick={() => handleSquareClick(row, col)}
                    onDragOver={(e) => {
                      if (!dragFrom) return;
                      e.preventDefault();
                      setDragOver({ row, col });
                    }}
                    onDragLeave={() => setDragOver((prev) => (prev?.row === row && prev?.col === col ? null : prev))}
                    onDrop={(e) => handleDrop(row, col, e)}
                    aria-label={`${FILES[col]}${8 - row}`}
                    className={`relative flex h-full w-full items-center justify-center focus:outline-none focus-visible:z-10 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#E3B25A] ${
                      isDragTarget ? 'ring-2 ring-inset ring-amber-300' : ''
                    } ${isPeaTarget ? 'cursor-crosshair' : ''}`}
                    style={{ backgroundColor: bg }}
                  >
                    {/* Check danger halo */}
                    {isKingCheck && (
                      <div
                        className="pointer-events-none absolute inset-0"
                        style={{
                          background:
                            'radial-gradient(circle, rgba(220,38,38,0.85) 0%, rgba(185,28,28,0.5) 55%, rgba(185,28,28,0) 80%)',
                        }}
                      />
                    )}

                    {/* Scorched burn decal after lasers */}
                    {isScorched && (
                      <div
                        className="pointer-events-none absolute inset-0"
                        style={{
                          background:
                            'radial-gradient(circle, rgba(15,8,6,0.86) 0%, rgba(45,14,10,0.55) 48%, rgba(0,0,0,0) 78%)',
                        }}
                      />
                    )}

                    {/* Peashooter targetable highlight */}
                    {isPeaTarget && (
                      <div className="pointer-events-none absolute inset-[3%] z-20 rounded-md border-2 border-lime-400 bg-lime-400/20 shadow-[inset_0_0_12px_rgba(132,204,22,0.55)]">
                        <Crosshair className="absolute right-0.5 top-0.5 h-3.5 w-3.5 text-lime-200 drop-shadow" />
                      </div>
                    )}

                    {/* Cheater Mode opponent spy ring */}
                    {isOppSpy && (
                      <div className="pointer-events-none absolute inset-[4%] z-20 animate-pulse rounded-md border-2 border-dashed border-fuchsia-400 bg-fuchsia-500/20 shadow-[0_0_14px_rgba(232,121,249,0.65)]">
                        <Eye className="absolute left-0.5 top-0.5 h-3.5 w-3.5 text-fuchsia-200 drop-shadow" />
                      </div>
                    )}

                    {/* Peter I owner-only Real King Pawn indicator */}
                    {isRealKingPawn && !isHidden && (
                      <div
                        className="pointer-events-none absolute inset-[4%] z-20 rounded-md ring-2 ring-amber-300/90 shadow-[0_0_12px_rgba(251,191,36,0.75)]"
                        title="Настоящий король"
                      >
                        <span className="absolute -right-0.5 -top-0.5 flex h-4 w-4 items-center justify-center rounded-full border border-amber-900 bg-amber-300 text-amber-950 shadow">
                          <Crown className="h-2.5 w-2.5" />
                        </span>
                      </div>
                    )}

                    {/* Peter I owner-only Fake King decoy indicator */}
                    {isFakeKing && !isHidden && (
                      <div
                        className="pointer-events-none absolute inset-[6%] z-20 rounded-md border border-dashed border-white/60"
                        title="Обманка"
                      >
                        <span className="absolute bottom-0 left-1/2 -translate-x-1/2 rounded bg-black/75 px-1 text-[8px] font-bold leading-tight text-amber-100 uppercase">
                          фейк
                        </span>
                      </div>
                    )}

                    {/* Brilliant Move (!!) cyan diamond badge */}
                    {isBrilliantDest && (
                      <span
                        className="pointer-events-none absolute right-0.5 top-0.5 z-30 flex items-center gap-0.5 rounded-full border border-cyan-100 bg-cyan-500 px-1 py-0.5 text-[9px] font-black leading-none text-white shadow-[0_2px_10px_rgba(6,182,212,0.85)]"
                        title="Бриллиантовый ход!!"
                      >
                        <Gem className="h-2.5 w-2.5" />
                        !!
                      </span>
                    )}

                    {/* Rank label along left edge */}
                    {visualColIdx === 0 && (
                      <span
                        className="pointer-events-none absolute left-1 top-0.5 font-mono text-[10px] font-semibold leading-none sm:text-[11px]"
                        style={{ color: light ? '#7D5E44' : '#EDE0CC', opacity: 0.85 }}
                      >
                        {8 - row}
                      </span>
                    )}

                    {/* File label along bottom edge */}
                    {visualRowIdx === 7 && (
                      <span
                        className="pointer-events-none absolute bottom-0.5 right-1 font-mono text-[10px] font-semibold leading-none sm:text-[11px]"
                        style={{ color: light ? '#7D5E44' : '#EDE0CC', opacity: 0.85 }}
                      >
                        {FILES[col]}
                      </span>
                    )}

                    {/* Piece */}
                    {piece && !isHidden && (
                      <div
                        draggable={
                          canInteract &&
                          !peashooterTargeting &&
                          !isOverlayBusy &&
                          piece.color === orientation &&
                          game.turn === orientation
                        }
                        onDragStart={(e) => handleDragStart(row, col, e)}
                        onDragEnd={() => {
                          setDragFrom(null);
                          setDragOver(null);
                        }}
                        className={`relative z-10 h-[84%] w-[84%] transition-transform duration-150 ${
                          isPeaTarget
                            ? 'cursor-crosshair hover:scale-[1.08]'
                            : canInteract && piece.color === orientation && game.turn === orientation
                              ? 'cursor-grab active:cursor-grabbing hover:scale-[1.06]'
                              : 'cursor-default'
                        }`}
                      >
                        <ChessPieceIcon type={piece.type} color={piece.color} />
                      </div>
                    )}

                    {/* Legal move indicator dot or capture ring */}
                    {isLegal && !piece && (
                      <span className="pointer-events-none absolute z-20 h-[28%] w-[28%] rounded-full bg-black/28" />
                    )}
                    {isLegal && piece && (
                      <span className="pointer-events-none absolute inset-[6%] z-20 rounded-full ring-4 ring-black/30" />
                    )}
                  </button>
                );
              })
            )}
          </div>

          {/* Host-only Cheater Mode Best Move Arrow */}
          {bestMoveArrow && (
            <svg
              viewBox="0 0 100 100"
              className="pointer-events-none absolute inset-0 z-20 h-full w-full overflow-visible"
              aria-hidden="true"
            >
              <defs>
                <marker
                  id="cheat-arrow-head"
                  markerWidth="4.5"
                  markerHeight="4.5"
                  refX="2.5"
                  refY="2.25"
                  orient="auto"
                >
                  <polygon points="0 0, 4.5 2.25, 0 4.5" fill="#10b981" />
                </marker>
              </defs>
              <line
                x1={bestMoveArrow.x1}
                y1={bestMoveArrow.y1}
                x2={bestMoveArrow.x2}
                y2={bestMoveArrow.y2}
                stroke="rgba(16,185,129,0.88)"
                strokeWidth="2.1"
                strokeLinecap="round"
                markerEnd="url(#cheat-arrow-head)"
              />
              <circle
                cx={bestMoveArrow.x1}
                cy={bestMoveArrow.y1}
                r="2.2"
                fill="#10b981"
                opacity="0.85"
              />
            </svg>
          )}

          {/* Genghis Khan Cavalry Stampede Overlay */}
          {genghisEffect && (
            <GenghisOverlay
              key={genghisEffect.eventId}
              transformed={genghisEffect.transformed}
              actorColor={genghisEffect.actorColor}
              orientation={orientation}
              onComplete={onGenghisComplete}
            />
          )}

          {/* Mollusk Cat Debut Overlay */}
          {molluskEffect && (
            <MolluskOverlay
              key={molluskEffect.eventId}
              destroyed={molluskEffect.destroyed}
              orientation={orientation}
              onSquareKicked={onSquareKicked}
              onComplete={onMolluskComplete}
            />
          )}

          {/* Peashooter Debut Overlay (on RIGHT edge of board) */}
          {peashooterEffect && (
            <PeashooterOverlay
              key={peashooterEffect.eventId}
              target={peashooterEffect.target}
              orientation={orientation}
              removedPiece={peashooterEffect.removedPiece}
              onTargetHit={onPeashooterHit}
              onComplete={onPeashooterComplete}
            />
          )}

          {/* Great Wall of China Debut Overlay */}
          {greatWallEffect && (
            <GreatWallOverlay
              key={greatWallEffect.eventId}
              actorColor={greatWallEffect.actorColor}
              wallRows={greatWallEffect.wallRows}
              orientation={orientation}
              onComplete={onGreatWallComplete}
            />
          )}

          {/* Pawn Promotion Picker */}
          {pendingPromo && (
            <div className="absolute inset-0 z-40 flex items-center justify-center rounded-md bg-black/55 backdrop-blur-[2px]">
              <div className="animate-modal-in rounded-xl border border-[#4A3B2E] bg-[#1C1814] p-4 shadow-2xl">
                <div className="mb-3 text-center text-sm font-medium text-[#EDE0CC]">
                  Выберите фигуру для превращения
                </div>
                <div className="flex items-center gap-2">
                  {(['q', 'r', 'b', 'n'] as PieceType[]).map((type) => (
                    <button
                      key={type}
                      type="button"
                      onClick={() => {
                        onMove(pendingPromo.from, pendingPromo.to, type);
                        setPendingPromo(null);
                      }}
                      className="flex h-16 w-16 items-center justify-center rounded-lg border border-[#3E3228] bg-[#2B231C] p-2 transition-colors hover:border-[#C69B56] hover:bg-[#3A2F24]"
                    >
                      <ChessPieceIcon type={type} color={orientation} />
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => setPendingPromo(null)}
                  className="mt-3 w-full rounded-md py-1.5 text-xs text-[#A89F92] hover:bg-white/5 hover:text-[#F2EFE9]"
                >
                  Отмена
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
