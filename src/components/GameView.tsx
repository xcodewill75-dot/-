import { useMemo, useState } from 'react';
import {
  BrickWall,
  Cat,
  Check,
  Copy,
  Crosshair,
  Crown,
  Eye,
  Flag,
  Flame,
  Gem,
  LogOut,
  RotateCcw,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react';
import {
  getMaterialScore,
  oppositeColor,
} from '../shared/chessEngine.ts';
import type {
  DestroyedSnapshot,
  GameState,
  Piece,
  PieceColor,
  PieceType,
  Square,
  TransformationSnapshot,
} from '../shared/chessEngine.ts';
import type { RoomStatePayload } from '../types/chess.ts';
import { ChessBoard } from './ChessBoard.tsx';
import { ChessPieceIcon } from './ChessPieces.tsx';
import { ChatPanel } from './ChatPanel.tsx';

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];

function formatAlg(sq: Square | null): string {
  if (!sq) return '—';
  return `${FILES[sq.col]}${8 - sq.row}`;
}

export type SpecialEffectAction =
  | 'genghis'
  | 'old_god'
  | 'mollusk'
  | 'peter_one'
  | 'diamond'
  | 'peashooter'
  | 'great_wall'
  | 'cheater';

interface GameViewProps {
  room: RoomStatePayload;
  displayBoard: GameState['board'];
  opponentSelectedSquare: Square | null;
  peashooterTargeting: boolean;
  onTogglePeashooterTargeting: (active: boolean) => void;
  onPeashooterPick: (sq: Square) => void;
  onSelectedChange: (sq: Square | null) => void;
  onMove: (from: Square, to: Square, promotion?: PieceType) => void;
  onSendChat: (text: string) => void;
  onResign: () => void;
  onRematch: () => void;
  onLeave: () => void;
  onTriggerSpecial: (effect: SpecialEffectAction, target?: Square) => void;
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
  muted: boolean;
  onToggleMute: () => void;
  showEndModal: boolean;
  onDismissEndModal: () => void;
  toastMsg: string | null;
}

function CapturedTray({ types, color }: { types: PieceType[]; color: PieceColor }) {
  const order: Record<PieceType, number> = { q: 1, r: 2, b: 3, n: 4, p: 5, k: 0 };
  const sorted = useMemo(
    () => [...types].sort((a, b) => order[a] - order[b]),
    [types]
  );

  if (sorted.length === 0) return null;

  return (
    <div className="flex flex-wrap items-center gap-0.5">
      {sorted.slice(0, 16).map((t, i) => (
        <div key={`${t}_${i}`} className="h-4 w-4 opacity-90 sm:h-[18px] sm:w-[18px]">
          <ChessPieceIcon type={t} color={color} />
        </div>
      ))}
    </div>
  );
}

export function GameView({
  room,
  displayBoard,
  opponentSelectedSquare,
  peashooterTargeting,
  onTogglePeashooterTargeting,
  onPeashooterPick,
  onSelectedChange,
  onMove,
  onSendChat,
  onResign,
  onRematch,
  onLeave,
  onTriggerSpecial,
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
  muted,
  onToggleMute,
  showEndModal,
  onDismissEndModal,
  toastMsg,
}: GameViewProps) {
  const [copied, setCopied] = useState(false);

  const myColor = room.myColor;
  const oppColor = oppositeColor(myColor);
  const myPlayer = room.players[myColor];
  const oppPlayer = room.players[oppColor];
  const bothJoined = Boolean(room.players.w && room.players.b);
  const game = room.game;
  const isPlaying = game.status === 'playing' || game.status === 'check';
  const isBusy = Boolean(genghisEffect || molluskEffect || peashooterEffect || greatWallEffect);
  const canInteract = bothJoined && isPlaying && game.turn === myColor;

  const used = game.usedDebuts?.[myColor] ?? [];
  const hasPeterOne = used.includes('peter_one');
  const hasPeashooter = used.includes('peashooter');
  const hasGreatWall = used.includes('great_wall');
  const diamondOn = Boolean(game.diamondActive?.[myColor]);
  const myPeterOne = game.peterOne?.[myColor] ?? null;

  const material = useMemo(() => getMaterialScore(game.board), [game.board]);
  const myAdv = myColor === 'w' ? material.diff : -material.diff;
  const oppAdv = -myAdv;

  const movePairs = useMemo(() => {
    const pairs: {
      num: number;
      w?: { text: string; brilliant?: boolean };
      b?: { text: string; brilliant?: boolean };
    }[] = [];
    let moveNum = 1;
    for (let i = 0; i < game.history.length; i++) {
      const m = game.history[i];
      const entry = { text: m.notation, brilliant: Boolean(m.brilliant) };
      if (m.special) {
        pairs.push({ num: moveNum++, w: entry });
      } else if (m.color === 'w') {
        pairs.push({ num: moveNum++, w: entry });
      } else {
        const last = pairs[pairs.length - 1];
        if (last && !last.b) {
          last.b = entry;
        } else {
          pairs.push({ num: moveNum++, b: entry });
        }
      }
    }
    return pairs;
  }, [game.history]);

  const inviteUrl = `${window.location.origin}${window.location.pathname}?room=${room.code}`;

  const handleCopyInvite = async () => {
    try {
      await navigator.clipboard.writeText(inviteUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Fallback
    }
  };

  const statusText = (() => {
    if (!bothJoined) return 'Ожидаем подключения друга...';
    if (game.status === 'old_god_victory') {
      return game.winner === myColor ? 'Победа · Старый бог здесь' : 'Поражение · Старый бог здесь';
    }
    if (game.status === 'mollusk_victory') {
      return game.winner === myColor ? 'Победа · Дебют малюска' : 'Поражение · Дебют малюска';
    }
    if (game.status === 'chatgpt_laser_victory') {
      return 'Поражение · ТА ПОШОЛ ТЫ НАХУЙ ПЬЯНЫЙ МАГНУС!';
    }
    if (game.status === 'checkmate') {
      return game.winner === myColor ? 'Победа · Вы поставили мат' : 'Поражение · Вам поставили мат';
    }
    if (game.status === 'stalemate') return 'Ничья · Пат';
    if (game.status === 'draw') return `Ничья · ${game.winReason || ''}`;
    if (game.status === 'resigned') {
      return game.winner === myColor ? 'Победа · Соперник сдался' : 'Вы сдались';
    }
    if (game.status === 'check') {
      return game.turn === myColor ? 'Вам шах — ваш ход' : 'Шах сопернику';
    }
    return game.turn === myColor ? 'Ваш ход' : `Ход соперника (${oppPlayer?.name || '...'})`;
  })();

  return (
    <div className="min-h-screen bg-[#121316] text-[#F2EFE9]">
      {/* Top Bar */}
      <header className="border-b border-white/8 bg-[#15161A]">
        <div className="mx-auto flex max-w-[1280px] items-center justify-between gap-4 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-4">
            <span
              className="text-xl font-bold tracking-tight text-[#F2EFE9] whitespace-nowrap shrink-0"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              Ладья
            </span>
            <span className="hidden h-4 w-px bg-white/12 sm:inline-block" aria-hidden="true" />
            <div className="flex items-center gap-2 text-xs text-[#A5A097]">
              <span className="hidden sm:inline">Комната</span>
              <span className="font-mono text-sm font-semibold tracking-wider text-[#E8D09B]">
                {room.code}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onToggleMute}
              aria-label={muted ? 'Включить звук' : 'Выключить звук'}
              className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/10 bg-[#1B1D22] text-[#C5C0B8] transition-colors hover:border-white/20 hover:text-[#F2EFE9]"
            >
              {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
            </button>

            {!room.isBotGame && (
              <button
                type="button"
                onClick={handleCopyInvite}
                className="flex h-9 items-center gap-1.5 rounded-lg border border-white/10 bg-[#1B1D22] px-3 text-xs font-medium text-[#E8E2D7] transition-colors hover:border-[#C69B56]/60 hover:text-[#F6E2BA] whitespace-nowrap shrink-0"
              >
                {copied ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
                {copied ? 'Ссылка скопирована' : 'Пригласить друга'}
              </button>
            )}

            <button
              type="button"
              onClick={onLeave}
              aria-label="Выйти из комнаты"
              className="flex h-9 items-center gap-1.5 rounded-lg border border-white/10 bg-[#1B1D22] px-3 text-xs font-medium text-[#A5A097] transition-colors hover:border-red-500/40 hover:text-red-300 whitespace-nowrap shrink-0"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Выйти</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Play Workspace */}
      <main className="mx-auto grid max-w-[1280px] gap-6 px-4 py-5 sm:px-6 lg:grid-cols-[minmax(0,1fr)_360px] lg:items-start lg:py-7">
        {/* Left: Board Column (elevated z-index so Peashooter pops freely on the right) */}
        <div className="relative z-20 flex flex-col items-center">
          <div className="w-full max-w-[600px] space-y-2.5">
            {/* Opponent Nameplate */}
            <div className="flex min-h-[40px] items-center justify-between gap-3 rounded-lg bg-[#18191D] px-3.5 py-2">
              <div className="flex min-w-0 items-center gap-2.5">
                {oppPlayer?.isBot ? (
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-white p-1">
                    <img
                      src="/assets/aistudio/IMG_2006_a8d0b45c.png"
                      alt="ChatGPT"
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-contain"
                    />
                  </span>
                ) : (
                  <span
                    className="inline-block h-3.5 w-3.5 shrink-0 rounded-sm border border-white/25"
                    style={{ backgroundColor: oppColor === 'w' ? '#FBF7EE' : '#1E2025' }}
                  />
                )}
                <span className="truncate text-sm font-semibold text-[#F2EFE9]">
                  {oppPlayer ? oppPlayer.name : 'Ожидаем соперника'}
                </span>
                {oppPlayer?.isBot && (
                  <span className="text-xs text-emerald-400/90">бот</span>
                )}
                {oppPlayer && !oppPlayer.connected && !oppPlayer.isBot && (
                  <span className="text-xs text-amber-300/90">не в сети</span>
                )}
                {(game.brilliantCount?.[oppColor] ?? 0) > 0 && (
                  <span className="flex items-center gap-0.5 rounded bg-cyan-500/20 px-1.5 py-0.5 font-mono text-[11px] font-bold text-cyan-300">
                    <Gem className="h-3 w-3" />
                    {game.brilliantCount[oppColor]}
                  </span>
                )}
              </div>
              <div className="flex items-center gap-2">
                <CapturedTray types={game.captured[myColor]} color={myColor} />
                {oppAdv > 0 && (
                  <span className="font-mono text-xs tabular-nums text-[#C69B56]">+{oppAdv}</span>
                )}
              </div>
            </div>

            {/* Chessboard */}
            <ChessBoard
              game={game}
              displayBoard={displayBoard}
              orientation={myColor}
              canInteract={canInteract}
              myPeterOne={myPeterOne}
              peashooterTargeting={peashooterTargeting}
              onPeashooterPick={onPeashooterPick}
              bestMove={room.cheatActive ? room.bestMove : null}
              opponentSelectedSquare={room.cheatActive ? opponentSelectedSquare : null}
              onSelectedChange={onSelectedChange}
              onMove={onMove}
              genghisEffect={genghisEffect}
              onGenghisComplete={onGenghisComplete}
              molluskEffect={molluskEffect}
              onSquareKicked={onSquareKicked}
              onMolluskComplete={onMolluskComplete}
              peashooterEffect={peashooterEffect}
              onPeashooterHit={onPeashooterHit}
              onPeashooterComplete={onPeashooterComplete}
              greatWallEffect={greatWallEffect}
              onGreatWallComplete={onGreatWallComplete}
              hiddenSquares={hiddenSquares}
              scorchedSquares={scorchedSquares}
              isShakingHoard={isShakingHoard}
            />

            {/* Player Nameplate */}
            <div className="flex min-h-[40px] items-center justify-between gap-3 rounded-lg bg-[#18191D] px-3.5 py-2">
              <div className="flex min-w-0 items-center gap-2.5">
                <span
                  className="inline-block h-3.5 w-3.5 shrink-0 rounded-sm border border-white/25"
                  style={{ backgroundColor: myColor === 'w' ? '#FBF7EE' : '#1E2025' }}
                />
                <span className="truncate text-sm font-semibold text-[#F2EFE9]">
                  {myPlayer?.name || 'Вы'}
                </span>
                <span className="text-xs text-[#8F939D]">вы</span>
                {(game.brilliantCount?.[myColor] ?? 0) > 0 && (
                  <span className="flex items-center gap-0.5 rounded bg-cyan-500/20 px-1.5 py-0.5 font-mono text-[11px] font-bold text-cyan-300">
                    <Gem className="h-3 w-3" />
                    {game.brilliantCount[myColor]}
                  </span>
                )}
              </div>
              <div className="flex items-center gap-2">
                <CapturedTray types={game.captured[oppColor]} color={oppColor} />
                {myAdv > 0 && (
                  <span className="font-mono text-xs tabular-nums text-[#C69B56]">+{myAdv}</span>
                )}
              </div>
            </div>

            {/* Peashooter Targeting Prompt */}
            {peashooterTargeting && (
              <div className="flex items-center justify-between gap-3 rounded-xl border border-lime-400/60 bg-[#172214] px-4 py-2.5 shadow-lg">
                <div className="flex items-center gap-2 text-xs font-semibold text-lime-200 sm:text-sm">
                  <Crosshair className="h-4 w-4 shrink-0 text-lime-400" />
                  <span>Выберите фигуру соперника (кроме короля и ферзя)</span>
                </div>
                <button
                  type="button"
                  onClick={() => onTogglePeashooterTargeting(false)}
                  className="shrink-0 rounded-md border border-white/15 bg-black/30 px-2.5 py-1 text-xs font-medium text-[#E8E2D7] hover:bg-white/10"
                >
                  Отмена
                </button>
              </div>
            )}

            {/* SHARED DEBUTS PANEL — visible to BOTH host and guest */}
            <div className="mt-3 rounded-xl border border-[#C69B56]/25 bg-[#181716] p-3.5 shadow-[0_10px_30px_rgba(0,0,0,0.3)]">
              <div className="mb-2.5 flex items-center justify-between">
                <span className="text-xs font-semibold text-[#E8D09B]">
                  Дебюты
                </span>
                <span className="text-[11px] text-[#9E9384]">
                  доступны обоим игрокам
                </span>
              </div>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                <button
                  type="button"
                  disabled={!isPlaying || isBusy}
                  onClick={() => onTriggerSpecial('genghis')}
                  className="flex h-10 items-center justify-center gap-1.5 rounded-lg border border-[#C69B56]/55 bg-[#2C2115] px-2.5 text-xs font-semibold text-[#F6D58E] transition-colors hover:border-[#E3B25A] hover:bg-[#3A2B19] disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <Flame className="h-3.5 w-3.5 shrink-0 text-[#E3B25A]" />
                  <span className="truncate">Чингисхан</span>
                </button>

                <button
                  type="button"
                  disabled={!isPlaying || isBusy}
                  onClick={() => onTriggerSpecial('mollusk')}
                  className="flex h-10 items-center justify-center gap-1.5 rounded-lg border border-amber-400/55 bg-[#232018] px-2.5 text-xs font-semibold text-amber-100 transition-colors hover:border-amber-300 hover:bg-[#312B1E] disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <Cat className="h-3.5 w-3.5 shrink-0 text-amber-300" />
                  <span className="truncate">Дебют малюска</span>
                </button>

                <button
                  type="button"
                  disabled={!isPlaying || isBusy || hasPeterOne}
                  onClick={() => onTriggerSpecial('peter_one')}
                  className="flex h-10 items-center justify-center gap-1.5 rounded-lg border border-indigo-400/55 bg-[#1B1D2E] px-2.5 text-xs font-semibold text-indigo-100 transition-colors hover:border-indigo-300 hover:bg-[#262942] disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <Crown className="h-3.5 w-3.5 shrink-0 text-indigo-300" />
                  <span className="truncate">{hasPeterOne ? 'Пётр 1 (включён)' : 'Пётр 1'}</span>
                </button>

                <button
                  type="button"
                  disabled={!isPlaying || isBusy || diamondOn}
                  onClick={() => onTriggerSpecial('diamond')}
                  className={`flex h-10 items-center justify-center gap-1.5 rounded-lg border px-2.5 text-xs font-semibold transition-colors disabled:cursor-not-allowed ${
                    diamondOn
                      ? 'border-cyan-300 bg-cyan-500/25 text-cyan-100 shadow-[0_0_16px_rgba(34,211,238,0.35)] opacity-90'
                      : 'border-cyan-400/55 bg-[#12252B] text-cyan-100 hover:border-cyan-300 hover:bg-[#19353E] disabled:opacity-40'
                  }`}
                >
                  <Gem className="h-3.5 w-3.5 shrink-0 text-cyan-300" />
                  <span className="truncate">
                    {diamondOn ? 'Бриллианты!!' : 'Бриллиант. гамбит'}
                  </span>
                </button>

                <button
                  type="button"
                  disabled={!isPlaying || isBusy || hasPeashooter}
                  onClick={() => onTogglePeashooterTargeting(!peashooterTargeting)}
                  className={`flex h-10 items-center justify-center gap-1.5 rounded-lg border px-2.5 text-xs font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${
                    peashooterTargeting
                      ? 'border-lime-300 bg-lime-500/25 text-lime-100 shadow-[0_0_14px_rgba(132,204,22,0.4)]'
                      : 'border-lime-500/55 bg-[#1A2614] text-lime-100 hover:border-lime-400 hover:bg-[#24361C]'
                  }`}
                >
                  <Crosshair className="h-3.5 w-3.5 shrink-0 text-lime-400" />
                  <span className="truncate">
                    {hasPeashooter ? 'Горохострел (✓)' : 'Горохострел'}
                  </span>
                </button>

                <button
                  type="button"
                  disabled={!isPlaying || isBusy || hasGreatWall}
                  onClick={() => onTriggerSpecial('great_wall')}
                  className="flex h-10 items-center justify-center gap-1.5 rounded-lg border border-orange-400/55 bg-[#291C12] px-2.5 text-xs font-semibold text-orange-100 transition-colors hover:border-orange-300 hover:bg-[#3A2718] disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <BrickWall className="h-3.5 w-3.5 shrink-0 text-orange-300" />
                  <span className="truncate">
                    {hasGreatWall ? 'Стена (✓)' : 'Китайская стена'}
                  </span>
                </button>

                {/* Old God debut ONLY against ChatGPT! */}
                {room.isBotGame && (
                  <button
                    type="button"
                    disabled={!isPlaying || isBusy}
                    onClick={() => onTriggerSpecial('old_god')}
                    className="col-span-2 flex h-10 items-center justify-center gap-1.5 rounded-lg border border-red-500/55 bg-[#2D1416] px-2.5 text-xs font-semibold text-red-100 transition-colors hover:border-red-400 hover:bg-[#3D181B] disabled:cursor-not-allowed disabled:opacity-40 sm:col-span-3"
                  >
                    <Zap className="h-3.5 w-3.5 shrink-0 text-red-400" />
                    <span className="truncate">Дебют старого бога (только с ChatGPT)</span>
                  </button>
                )}
              </div>
            </div>

            {/* HOST-ONLY SECRET CHEATER DEBUT — NEVER rendered for the opponent */}
            {room.isHost && (
              <div className="rounded-xl border border-fuchsia-500/35 bg-gradient-to-r from-[#1D1322] via-[#191520] to-[#131F1B] p-3.5 shadow-[0_10px_28px_rgba(0,0,0,0.38)]">
                <div className="flex flex-wrap items-center justify-between gap-2.5">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-semibold text-fuchsia-200">
                      Секретный дебют создателя
                    </span>
                    <span className="text-[11px] text-[#9E93A6]">виден только вам</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => onTriggerSpecial('cheater')}
                    className={`flex h-9 items-center gap-1.5 rounded-lg border px-3 text-xs font-semibold transition-colors ${
                      room.cheatActive
                        ? 'border-emerald-400 bg-emerald-500/20 text-emerald-200 shadow-[0_0_16px_rgba(16,185,129,0.35)]'
                        : 'border-fuchsia-400/60 bg-fuchsia-500/15 text-fuchsia-100 hover:border-fuchsia-300 hover:bg-fuchsia-500/25'
                    }`}
                  >
                    <Eye className="h-3.5 w-3.5" />
                    {room.cheatActive ? 'Дебют читера · ВКЛ' : 'Дебют читера'}
                  </button>
                </div>

                {room.cheatActive && (
                  <div className="mt-2.5 grid grid-cols-2 gap-2 text-xs">
                    <div className="rounded-lg border border-emerald-500/25 bg-black/25 px-2.5 py-1.5">
                      <div className="text-[10px] text-emerald-300/80 uppercase">Лучший ход</div>
                      <div className="font-mono font-semibold text-emerald-200">
                        {room.bestMove?.notation || '—'}
                      </div>
                    </div>
                    <div className="rounded-lg border border-fuchsia-500/25 bg-black/25 px-2.5 py-1.5">
                      <div className="text-[10px] text-fuchsia-300/80 uppercase">Выбор соперника</div>
                      <div className="font-mono font-semibold text-fuchsia-200">
                        {formatAlg(opponentSelectedSquare)}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Right Rail: Status, Moves, Actions, Chat */}
        <aside className="relative z-10 flex flex-col gap-3.5 lg:sticky lg:top-5">
          {/* Status & Controls */}
          <div className="rounded-xl border border-white/8 bg-[#18191D] p-4">
            <div className="text-sm font-semibold text-[#F2EFE9]">{statusText}</div>
            {!bothJoined && (
              <div className="mt-2.5 space-y-2">
                <p className="text-xs leading-relaxed text-[#9A9389]">
                  Отправьте другу ссылку или код комнаты, чтобы начать партию.
                </p>
                <div className="flex items-center gap-2">
                  <code className="flex-1 truncate rounded-md bg-[#121316] px-2.5 py-2 font-mono text-xs text-[#E8D09B]">
                    {room.code}
                  </code>
                  <button
                    type="button"
                    onClick={handleCopyInvite}
                    className="flex h-8 shrink-0 items-center gap-1.5 rounded-md bg-[#C69B56] px-3 text-xs font-semibold text-[#14110C] hover:bg-[#D5AD69]"
                  >
                    {copied ? 'Готово' : 'Копировать'}
                  </button>
                </div>
              </div>
            )}

            {bothJoined && (
              <div className="mt-3 flex items-center gap-2">
                {isPlaying ? (
                  <button
                    type="button"
                    onClick={onResign}
                    className="flex h-9 items-center gap-1.5 rounded-lg border border-white/10 bg-[#121316] px-3 text-xs font-medium text-[#C5C0B8] transition-colors hover:border-red-500/40 hover:text-red-300"
                  >
                    <Flag className="h-3.5 w-3.5" />
                    Сдаться
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={onRematch}
                    className="flex h-9 items-center gap-1.5 rounded-lg bg-[#C69B56] px-4 text-xs font-semibold text-[#14110C] transition-colors hover:bg-[#D5AD69]"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    {room.rematchOfferedBy === oppColor
                      ? 'Принять реванш'
                      : room.rematchOfferedBy === myColor
                        ? 'Ожидаем ответа...'
                        : 'Реванш'}
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Move List */}
          <div className="rounded-xl border border-white/8 bg-[#18191D]">
            <div className="flex items-center justify-between border-b border-white/8 px-4 py-2.5">
              <span className="text-sm font-semibold text-[#F2EFE9]">Ходы</span>
              <span className="font-mono text-xs tabular-nums text-[#8F939D]">
                {game.history.length}
              </span>
            </div>
            <div className="lounge-scroll max-h-[168px] min-h-[72px] overflow-y-auto px-3 py-2">
              {movePairs.length === 0 ? (
                <div className="py-3 text-center text-xs text-[#6E727C]">
                  Партия ещё не началась
                </div>
              ) : (
                <div className="space-y-1">
                  {movePairs.map((pair) => (
                    <div
                      key={pair.num}
                      className="grid grid-cols-[28px_1fr_1fr] items-center rounded px-2 py-0.5 font-mono text-xs tabular-nums hover:bg-white/4"
                    >
                      <span className="text-[#6E727C]">{pair.num}.</span>
                      <span
                        className={`flex items-center gap-1 truncate pr-1 ${
                          pair.w?.brilliant ? 'font-semibold text-cyan-300' : 'text-[#EDE7DB]'
                        }`}
                      >
                        {pair.w?.brilliant && <Gem className="h-3 w-3 shrink-0 text-cyan-400" />}
                        <span className="truncate">{pair.w?.text || ''}</span>
                      </span>
                      <span
                        className={`flex items-center gap-1 truncate ${
                          pair.b?.brilliant ? 'font-semibold text-cyan-300' : 'text-[#C7C1B5]'
                        }`}
                      >
                        {pair.b?.brilliant && <Gem className="h-3 w-3 shrink-0 text-cyan-400" />}
                        <span className="truncate">{pair.b?.text || ''}</span>
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Live Chat */}
          <ChatPanel messages={room.messages} onSend={onSendChat} />
        </aside>
      </main>

      {/* Transient Toast Banner */}
      {toastMsg && (
        <div
          key={toastMsg}
          className="animate-toast-pop pointer-events-none fixed bottom-6 left-1/2 z-50 rounded-xl border border-[#C69B56]/45 bg-[#1B1917]/95 px-4 py-2.5 text-center text-sm font-semibold text-[#F6E2BA] shadow-[0_12px_36px_rgba(0,0,0,0.65)]"
        >
          {toastMsg}
        </div>
      )}

      {/* End Game / Victory Modal */}
      {showEndModal && !isPlaying && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/62 p-4 backdrop-blur-[2px]">
          <div className="animate-modal-in w-full max-w-sm rounded-2xl border border-[#C69B56]/40 bg-[#1A1817] p-6 text-center shadow-[0_28px_80px_rgba(0,0,0,0.85)]">
            {game.status === 'old_god_victory' && (
              <div className="mx-auto mb-4 h-24 w-24 overflow-hidden rounded-full border-2 border-red-500/80 shadow-[0_0_30px_rgba(239,68,68,0.55)]">
                <img
                  src="/assets/aistudio/IMG_2004_4d0c9f85.jpeg"
                  alt="Старый бог"
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover"
                />
              </div>
            )}
            {game.status === 'mollusk_victory' && (
              <div className="mx-auto mb-4 h-24 w-24 overflow-hidden rounded-full border-2 border-amber-400/80 bg-[#141214] p-1 shadow-[0_0_30px_rgba(245,158,11,0.45)]">
                <img
                  src="/assets/aistudio/BEDDC412-8DAB-4661-AC5E-D8D9098C1C6D_bd29d660.png"
                  alt="Малюск"
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-contain"
                />
              </div>
            )}
            {game.status === 'chatgpt_laser_victory' && (
              <div className="mx-auto mb-4 flex h-24 w-24 items-center justify-center rounded-full border-2 border-red-500 bg-white p-4 shadow-[0_0_35px_rgba(239,68,68,0.65)]">
                <img
                  src="/assets/aistudio/IMG_2006_a8d0b45c.png"
                  alt="ChatGPT"
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-contain"
                />
              </div>
            )}

            <h2
              className="text-3xl font-bold tracking-tight text-[#F6E2BA]"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              {game.winner === myColor
                ? 'Победа!'
                : game.winner === oppColor
                  ? 'Поражение'
                  : 'Ничья'}
            </h2>
            <p className="mt-1.5 text-sm text-[#B8B0A4]">
              {game.winReason || 'Партия завершена'}
            </p>

            <div className="mt-6 flex flex-col gap-2 sm:flex-row">
              <button
                type="button"
                onClick={onRematch}
                className="flex h-11 flex-1 items-center justify-center gap-2 rounded-lg bg-[#C69B56] px-4 text-sm font-semibold text-[#14110C] transition-colors hover:bg-[#D5AD69]"
              >
                <RotateCcw className="h-4 w-4" />
                {room.rematchOfferedBy === oppColor
                  ? 'Принять реванш'
                  : room.rematchOfferedBy === myColor
                    ? 'Ждём соперника'
                    : 'Реванш'}
              </button>
              <button
                type="button"
                onClick={onDismissEndModal}
                className="flex h-11 items-center justify-center rounded-lg border border-white/12 bg-white/5 px-4 text-sm font-medium text-[#D6D3CE] hover:bg-white/10"
              >
                К доске
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
