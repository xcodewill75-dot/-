import { useState } from 'react';
import { ArrowRight, Plus, Users } from 'lucide-react';
import { ChessPieceIcon } from './ChessPieces.tsx';

interface LobbyProps {
  initialRoomCode: string;
  initialName: string;
  onCreateRoom: (name: string, preferredColor: 'w' | 'b' | 'random') => void;
  onCreateBotRoom: (name: string, preferredColor: 'w' | 'b' | 'random') => void;
  onJoinRoom: (code: string, name: string) => void;
  error: string | null;
  isConnecting: boolean;
}

const PREVIEW_BOARD: (['w' | 'b', 'p' | 'n' | 'b' | 'r' | 'q' | 'k'] | null)[][] = [
  [['b', 'r'], null, ['b', 'b'], ['b', 'q'], ['b', 'k'], null, null, ['b', 'r']],
  [['b', 'p'], ['b', 'p'], ['b', 'p'], null, null, ['b', 'p'], ['b', 'p'], ['b', 'p']],
  [null, null, ['b', 'n'], null, null, ['b', 'n'], null, null],
  [null, null, null, null, ['b', 'p'], null, null, null],
  [null, null, ['w', 'b'], null, ['w', 'p'], null, null, null],
  [null, null, null, null, null, ['w', 'n'], null, null],
  [['w', 'p'], ['w', 'p'], ['w', 'p'], ['w', 'p'], null, ['w', 'p'], ['w', 'p'], ['w', 'p']],
  [['w', 'r'], ['w', 'n'], ['w', 'b'], ['w', 'q'], ['w', 'k'], null, null, ['w', 'r']],
];

export function Lobby({
  initialRoomCode,
  initialName,
  onCreateRoom,
  onCreateBotRoom,
  onJoinRoom,
  error,
  isConnecting,
}: LobbyProps) {
  const [name, setName] = useState(initialName);
  const [mode, setMode] = useState<'create' | 'join' | 'bot'>(initialRoomCode ? 'join' : 'create');
  const [roomCode, setRoomCode] = useState(initialRoomCode);
  const [preferredColor, setPreferredColor] = useState<'w' | 'b' | 'random'>('w');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const safeName = name.trim() || (mode === 'join' ? 'Игрок 2' : 'Игрок 1');
    if (mode === 'bot') {
      onCreateBotRoom(safeName, preferredColor);
    } else if (mode === 'create') {
      onCreateRoom(safeName, preferredColor);
    } else {
      const cleaned = roomCode.trim().toUpperCase();
      if (!cleaned) return;
      onJoinRoom(cleaned, safeName);
    }
  };

  return (
    <div className="min-h-screen bg-[#121316] text-[#F2EFE9]">
      {/* Clean single-row top bar */}
      <header className="mx-auto flex max-w-[1160px] items-center justify-between gap-8 px-6 py-5">
        <span
          className="text-2xl font-bold tracking-tight text-[#F2EFE9] whitespace-nowrap shrink-0"
          style={{ fontFamily: 'var(--font-display)' }}
        >
          Ладья
        </span>
        <div className="flex items-center gap-3 text-xs text-[#9A9389]">
          <span>Онлайн-партия</span>
          <span aria-hidden="true">·</span>
          <span>Живой чат</span>
        </div>
      </header>

      <main className="mx-auto grid max-w-[1160px] items-center gap-12 px-6 pb-16 pt-6 lg:grid-cols-[1.05fr_0.95fr] lg:pt-12">
        {/* Left: Editorial headline + Create / Join panel */}
        <div className="space-y-8">
          <div className="space-y-4">
            <h1
              className="max-w-xl font-bold leading-[1.06] tracking-tight text-[#F2EFE9]"
              style={{
                fontFamily: 'var(--font-display)',
                fontSize: 'clamp(2.6rem, 4.8vw, 4rem)',
                textWrap: 'balance',
              }}
            >
              Шахматы с друзьями без лишнего шума
            </h1>
            <p className="max-w-lg text-[15px] leading-relaxed text-[#A5A097]">
              Создайте комнату, отправьте короткую ссылку другу и сыграйте партию в реальном времени с чатом прямо рядом с доской.
            </p>
          </div>

          <div className="max-w-md rounded-2xl border border-white/10 bg-[#18191D] p-5 shadow-[0_20px_55px_rgba(0,0,0,0.45)]">
            {/* Mode segmented toggle */}
            <div className="mb-5 grid grid-cols-3 gap-1 rounded-lg bg-[#121316] p-1">
              <button
                type="button"
                onClick={() => setMode('create')}
                className={`flex h-9 items-center justify-center gap-1 rounded-md text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  mode === 'create'
                    ? 'bg-[#26282E] text-[#F2EFE9]'
                    : 'text-[#8F939D] hover:text-[#D6D3CE]'
                }`}
              >
                <Plus className="h-3.5 w-3.5" />
                Создать
              </button>
              <button
                type="button"
                onClick={() => setMode('bot')}
                className={`flex h-9 items-center justify-center gap-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  mode === 'bot'
                    ? 'bg-[#26282E] text-[#F2EFE9]'
                    : 'text-[#8F939D] hover:text-[#D6D3CE]'
                }`}
              >
                <span className="flex h-3.5 w-3.5 items-center justify-center rounded-full bg-white p-0.5">
                  <img
                    src="/assets/aistudio/IMG_2006_a8d0b45c.png"
                    alt=""
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-contain"
                  />
                </span>
                ChatGPT
              </button>
              <button
                type="button"
                onClick={() => setMode('join')}
                className={`flex h-9 items-center justify-center gap-1 rounded-md text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  mode === 'join'
                    ? 'bg-[#26282E] text-[#F2EFE9]'
                    : 'text-[#8F939D] hover:text-[#D6D3CE]'
                }`}
              >
                <Users className="h-3.5 w-3.5" />
                По коду
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label
                  htmlFor="player-name"
                  className="mb-1.5 block text-xs font-medium text-[#A5A097]"
                >
                  Ваше имя
                </label>
                <input
                  id="player-name"
                  type="text"
                  maxLength={24}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Например, Максим"
                  className="h-11 w-full rounded-lg border border-white/10 bg-[#121316] px-3.5 text-sm text-[#F2EFE9] placeholder-[#5F636E] focus:border-[#C69B56] focus:outline-none"
                />
              </div>

              {mode === 'create' || mode === 'bot' ? (
                <div>
                  <span className="mb-1.5 block text-xs font-medium text-[#A5A097]">
                    Цвет фигур
                  </span>
                  <div className="grid grid-cols-3 gap-2">
                    {[
                      { id: 'w' as const, label: 'Белые' },
                      { id: 'b' as const, label: 'Чёрные' },
                      { id: 'random' as const, label: 'Случайно' },
                    ].map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setPreferredColor(opt.id)}
                        className={`flex h-10 items-center justify-center gap-1.5 rounded-lg border text-xs font-medium transition-colors whitespace-nowrap ${
                          preferredColor === opt.id
                            ? 'border-[#C69B56] bg-[#C69B56]/15 text-[#F6E2BA]'
                            : 'border-white/10 bg-[#121316] text-[#A5A097] hover:border-white/20 hover:text-[#F2EFE9]'
                        }`}
                      >
                        {opt.id !== 'random' && (
                          <span
                            className="inline-block h-2.5 w-2.5 rounded-full border border-white/25"
                            style={{ backgroundColor: opt.id === 'w' ? '#FBF7EE' : '#1E2025' }}
                          />
                        )}
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                <div>
                  <label
                    htmlFor="room-code"
                    className="mb-1.5 block text-xs font-medium text-[#A5A097]"
                  >
                    Код комнаты
                  </label>
                  <input
                    id="room-code"
                    type="text"
                    maxLength={8}
                    value={roomCode}
                    onChange={(e) => setRoomCode(e.target.value.toUpperCase())}
                    placeholder="ABC123"
                    className="h-11 w-full rounded-lg border border-white/10 bg-[#121316] px-3.5 font-mono text-base tracking-widest text-[#F2EFE9] uppercase placeholder-[#5F636E] focus:border-[#C69B56] focus:outline-none"
                  />
                </div>
              )}

              {error && (
                <div className="rounded-lg border border-red-500/35 bg-red-950/40 px-3 py-2 text-xs text-red-200">
                  {error}
                </div>
              )}

              <button
                type="submit"
                disabled={isConnecting || (mode === 'join' && !roomCode.trim())}
                className="flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-[#C69B56] px-5 text-sm font-semibold text-[#14110C] transition-colors hover:bg-[#D5AD69] disabled:cursor-not-allowed disabled:opacity-50"
              >
                {isConnecting
                  ? 'Подключение...'
                  : mode === 'bot'
                    ? 'Сыграть с ChatGPT'
                    : mode === 'create'
                      ? 'Создать и перейти к доске'
                      : 'Присоединиться к партии'}
                <ArrowRight className="h-4 w-4" />
              </button>
            </form>
          </div>
        </div>

        {/* Right: Atmospheric tournament chessboard preview */}
        <div className="mx-auto w-full max-w-[490px]">
          <div className="rounded-2xl border border-[#3E3228] bg-[#241D17] p-3.5 shadow-[0_30px_80px_rgba(0,0,0,0.65)]">
            <div className="grid aspect-square grid-cols-8 grid-rows-8 overflow-hidden rounded-lg ring-1 ring-black/40">
              {PREVIEW_BOARD.map((row, r) =>
                row.map((cell, c) => {
                  const isLight = (r + c) % 2 === 0;
                  const isHighlight = (r === 4 && c === 4) || (r === 6 && c === 4);
                  const bg = isHighlight
                    ? isLight
                      ? '#E7D18A'
                      : '#A98A46'
                    : isLight
                      ? '#EDE0CC'
                      : '#7D5E44';
                  return (
                    <div
                      key={`${r}-${c}`}
                      className="flex items-center justify-center"
                      style={{ backgroundColor: bg }}
                    >
                      {cell && (
                        <div className="h-[82%] w-[82%]">
                          <ChessPieceIcon color={cell[0]} type={cell[1]} />
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
