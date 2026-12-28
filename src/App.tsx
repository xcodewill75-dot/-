import { useCallback, useEffect, useRef, useState } from 'react';
import { io, Socket } from 'socket.io-client';
import type {
  DestroyedSnapshot,
  GameState,
  Piece,
  PieceColor,
  PieceType,
  Square,
  TransformationSnapshot,
} from './shared/chessEngine.ts';
import type { ChatMessage, EffectTriggerEvent, RoomStatePayload } from './types/chess.ts';
import { Lobby } from './components/Lobby.tsx';
import { GameView } from './components/GameView.tsx';
import type { SpecialEffectAction } from './components/GameView.tsx';
import { OldGodOverlay } from './components/OldGodOverlay.tsx';
import { ChatGptLaserOverlay } from './components/ChatGptLaserOverlay.tsx';
import { sound } from './utils/sound.ts';

const SESSION_KEY = 'ladya_session_id';
const NAME_KEY = 'ladya_player_name';
const HOST_TOKENS_KEY = 'ladya_host_tokens';

function getOrCreateSessionId(): string {
  try {
    let existing = sessionStorage.getItem(SESSION_KEY);
    if (!existing) {
      existing = `s_${Math.random().toString(36).slice(2)}_${Date.now().toString(36)}`;
      sessionStorage.setItem(SESSION_KEY, existing);
    }
    return existing;
  } catch {
    return `s_${Math.random().toString(36).slice(2)}`;
  }
}

function getSavedHostToken(code: string): string | undefined {
  try {
    const raw = sessionStorage.getItem(HOST_TOKENS_KEY);
    if (!raw) return undefined;
    const map = JSON.parse(raw) as Record<string, string>;
    return map[code.toUpperCase()];
  } catch {
    return undefined;
  }
}

function saveHostToken(code: string, token: string) {
  try {
    const raw = sessionStorage.getItem(HOST_TOKENS_KEY);
    const map = raw ? (JSON.parse(raw) as Record<string, string>) : {};
    map[code.toUpperCase()] = token;
    sessionStorage.setItem(HOST_TOKENS_KEY, JSON.stringify(map));
  } catch {
    // Ignore storage errors
  }
}

function readInitialRoomFromUrl(): string {
  try {
    const params = new URLSearchParams(window.location.search);
    return (params.get('room') || '').toUpperCase().trim();
  } catch {
    return '';
  }
}

export default function App() {
  const socketRef = useRef<Socket | null>(null);
  const sessionIdRef = useRef<string>(getOrCreateSessionId());
  const activeCodeRef = useRef<string | null>(null);
  const lastMoveCountRef = useRef<number>(0);
  const toastTimerRef = useRef<number | null>(null);

  const [initialRoomCode] = useState<string>(readInitialRoomFromUrl);
  const [savedName] = useState<string>(() => {
    try {
      return localStorage.getItem(NAME_KEY) || '';
    } catch {
      return '';
    }
  });

  const [room, setRoom] = useState<RoomStatePayload | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isConnecting, setIsConnecting] = useState(false);
  const [muted, setMuted] = useState(false);
  const [showEndModal, setShowEndModal] = useState(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  // Interactive debut / cheat state
  const [peashooterTargeting, setPeashooterTargeting] = useState(false);
  const [opponentSelectedSquare, setOpponentSelectedSquare] = useState<Square | null>(null);

  // Visual staging state so animations run smoothly BEFORE pieces swap/vanish
  const [frozenBoard, setFrozenBoard] = useState<GameState['board'] | null>(null);
  const [hiddenSquares, setHiddenSquares] = useState<Set<string>>(new Set());
  const [scorchedSquares, setScorchedSquares] = useState<Set<string>>(new Set());

  const [genghisEffect, setGenghisEffect] = useState<{
    eventId: string;
    actorColor: PieceColor;
    transformed: TransformationSnapshot[];
  } | null>(null);

  const [oldGodEffect, setOldGodEffect] = useState<{
    eventId: string;
    destroyed: DestroyedSnapshot[];
  } | null>(null);

  const [molluskEffect, setMolluskEffect] = useState<{
    eventId: string;
    destroyed: DestroyedSnapshot[];
  } | null>(null);

  const [peashooterEffect, setPeashooterEffect] = useState<{
    eventId: string;
    target: Square;
    removedPiece: Piece;
  } | null>(null);

  const [greatWallEffect, setGreatWallEffect] = useState<{
    eventId: string;
    actorColor: PieceColor;
    wallRows: number[];
  } | null>(null);

  const [chatGptLaserEffect, setChatGptLaserEffect] = useState<{
    eventId: string;
    destroyed: DestroyedSnapshot[];
  } | null>(null);

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    if (toastTimerRef.current) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToastMsg(null);
      toastTimerRef.current = null;
    }, 3200);
  }, []);

  // Keep refs of current room board & color for effect triggers
  const latestBoardRef = useRef<GameState['board'] | null>(null);
  const latestMyColorRef = useRef<PieceColor | null>(null);
  useEffect(() => {
    latestBoardRef.current = room?.game.board ?? null;
    latestMyColorRef.current = room?.myColor ?? null;
  }, [room]);

  // Unlock browser audio on first interaction anywhere
  useEffect(() => {
    const unlockOnce = () => {
      sound.unlock();
      window.removeEventListener('pointerdown', unlockOnce);
      window.removeEventListener('keydown', unlockOnce);
    };
    window.addEventListener('pointerdown', unlockOnce);
    window.addEventListener('keydown', unlockOnce);
    return () => {
      window.removeEventListener('pointerdown', unlockOnce);
      window.removeEventListener('keydown', unlockOnce);
    };
  }, []);

  // Connect Socket.IO
  useEffect(() => {
    const socket = io({
      transports: ['websocket', 'polling'],
      autoConnect: true,
    });
    socketRef.current = socket;

    socket.on('room:state', (payload: RoomStatePayload) => {
      setOpponentSelectedSquare(payload.cheatActive ? payload.opponentSelectedSquare : null);

      setRoom((prev) => {
        // Sound feedback for normal moves, checks & brilliant moves
        if (prev && payload.code === prev.code) {
          const prevLen = prev.game.history.length;
          const nextLen = payload.game.history.length;
          if (nextLen > prevLen) {
            const last = payload.game.history[nextLen - 1];
            if (!last.special) {
              if (last.brilliant) {
                sound.playBrilliant();
              } else if (payload.game.status === 'check' || payload.game.status === 'checkmate') {
                sound.playCheck();
              } else if (last.captured) {
                sound.playCapture();
              } else {
                sound.playMove();
              }
            }
          }
          if (
            payload.game.lastFakeKingCapture &&
            payload.game.lastFakeKingCapture !== prev.game.lastFakeKingCapture
          ) {
            showToast('Обманка! Это был ненастоящий король Петра I!');
          }
          // Show end modal automatically on normal game end (special effects delay until animation finishes)
          const wasPlaying = prev.game.status === 'playing' || prev.game.status === 'check';
          const isNowOver =
            payload.game.status !== 'playing' && payload.game.status !== 'check';
          const isAnimatedEnd =
            payload.game.status === 'old_god_victory' ||
            payload.game.status === 'mollusk_victory' ||
            payload.game.status === 'chatgpt_laser_victory';
          if (wasPlaying && isNowOver && !isAnimatedEnd) {
            setShowEndModal(true);
          }
          if (payload.game.status === 'playing' && !wasPlaying) {
            setShowEndModal(false);
          }
        }
        lastMoveCountRef.current = payload.game.history.length;
        return payload;
      });
      activeCodeRef.current = payload.code;
    });

    // Live host-only spy highlight (server only ever sends this to verified host with Cheater Mode active)
    socket.on('cheat:opponent_piece', (sq: Square | null) => {
      setOpponentSelectedSquare(sq ?? null);
    });

    socket.on('chat:message', (msg: ChatMessage) => {
      setRoom((prev) => {
        if (!prev) return prev;
        if (prev.messages.some((m) => m.id === msg.id)) return prev;
        if (msg.senderColor !== 'system' && msg.senderColor !== prev.myColor) {
          sound.playChatPing();
        }
        return {
          ...prev,
          messages: [...prev.messages, msg],
        };
      });
    });

    socket.on('effect:clear', () => {
      setGenghisEffect(null);
      setOldGodEffect(null);
      setMolluskEffect(null);
      setPeashooterEffect(null);
      setGreatWallEffect(null);
      setChatGptLaserEffect(null);
      setPeashooterTargeting(false);
      setOpponentSelectedSquare(null);
      setFrozenBoard(null);
      setHiddenSquares(new Set());
      setScorchedSquares(new Set());
      setShowEndModal(false);
      sound.stopOldGodAudio();
    });

    socket.on('effect:trigger', (evt: EffectTriggerEvent) => {
      if (evt.effect === 'genghis') {
        if (latestBoardRef.current) {
          setFrozenBoard(latestBoardRef.current.map((r) => r.map((c) => (c ? { ...c } : null))));
        }
        const hide = new Set<string>();
        for (const t of evt.transformed) {
          hide.add(`${t.square.row}-${t.square.col}`);
        }
        setHiddenSquares(hide);
        setGenghisEffect({
          eventId: evt.eventId,
          actorColor: evt.actorColor,
          transformed: evt.transformed,
        });
        return;
      }

      if (evt.effect === 'old_god') {
        if (latestBoardRef.current) {
          setFrozenBoard(latestBoardRef.current.map((r) => r.map((c) => (c ? { ...c } : null))));
        }
        setHiddenSquares(new Set());
        setScorchedSquares(new Set());
        setShowEndModal(false);
        setOldGodEffect({
          eventId: evt.eventId,
          destroyed: evt.destroyed,
        });
        return;
      }

      if (evt.effect === 'mollusk') {
        if (latestBoardRef.current) {
          setFrozenBoard(latestBoardRef.current.map((r) => r.map((c) => (c ? { ...c } : null))));
        }
        setHiddenSquares(new Set());
        setScorchedSquares(new Set());
        setShowEndModal(false);
        setMolluskEffect({
          eventId: evt.eventId,
          destroyed: evt.destroyed,
        });
        return;
      }

      if (evt.effect === 'peter_one') {
        sound.playPeterOne();
        if (evt.actorColor === latestMyColorRef.current) {
          showToast('Пётр 1 активен! Настоящий король отмечен короной (видите только вы).');
        } else {
          showToast('Соперник применил «Дебют Петра 1»! Одна из его пешек — настоящий король.');
        }
        return;
      }

      if (evt.effect === 'diamond') {
        sound.playBrilliant();
        if (evt.actorColor === latestMyColorRef.current) {
          showToast('Бриллиантовый гамбит включён! Каждый ваш ход — бриллиантовый!!');
        } else {
          showToast('Соперник включил «Бриллиантовый гамбит»!!');
        }
        return;
      }

      if (evt.effect === 'peashooter') {
        // Freeze board so targeted enemy piece remains visible until the pea strikes!
        if (latestBoardRef.current) {
          const snap = latestBoardRef.current.map((r) => r.map((c) => (c ? { ...c } : null)));
          snap[evt.target.row][evt.target.col] = { ...evt.removedPiece };
          setFrozenBoard(snap);
        }
        setHiddenSquares(new Set());
        setPeashooterTargeting(false);
        setPeashooterEffect({
          eventId: evt.eventId,
          target: evt.target,
          removedPiece: evt.removedPiece,
        });
        return;
      }

      if (evt.effect === 'great_wall') {
        setGreatWallEffect({
          eventId: evt.eventId,
          actorColor: evt.actorColor,
          wallRows: evt.wallRows,
        });
        return;
      }

      if (evt.effect === 'chatgpt_laser') {
        const restored = evt.nextGame.board.map((r) => r.map((c) => (c ? { ...c } : null)));
        for (const d of evt.destroyed) {
          restored[d.square.row][d.square.col] = { ...d.piece };
        }
        setFrozenBoard(restored);
        setHiddenSquares(new Set());
        setScorchedSquares(new Set());
        setShowEndModal(false);
        setChatGptLaserEffect({
          eventId: evt.eventId,
          destroyed: evt.destroyed,
        });
      }
    });

    return () => {
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
      socket.disconnect();
      socketRef.current = null;
    };
  }, [showToast]);

  const persistName = (name: string) => {
    try {
      localStorage.setItem(NAME_KEY, name);
    } catch {
      // ignore
    }
  };

  const updateUrlRoom = (code: string | null) => {
    try {
      const url = new URL(window.location.href);
      if (code) {
        url.searchParams.set('room', code);
      } else {
        url.searchParams.delete('room');
      }
      window.history.replaceState({}, '', url.toString());
    } catch {
      // ignore
    }
  };

  const handleCreateRoom = (name: string, preferredColor: 'w' | 'b' | 'random') => {
    sound.unlock();
    const socket = socketRef.current;
    if (!socket) return;
    setError(null);
    setIsConnecting(true);
    persistName(name);

    socket.emit(
      'room:create',
      { name, preferredColor, sessionId: sessionIdRef.current },
      (res: { ok: boolean; error?: string; hostToken?: string; room?: RoomStatePayload }) => {
        setIsConnecting(false);
        if (!res?.ok || !res.room) {
          setError(res?.error || 'Не удалось создать комнату.');
          return;
        }
        if (res.hostToken) {
          saveHostToken(res.room.code, res.hostToken);
        }
        activeCodeRef.current = res.room.code;
        setRoom(res.room);
        setOpponentSelectedSquare(null);
        setPeashooterTargeting(false);
        setScorchedSquares(new Set());
        setHiddenSquares(new Set());
        setFrozenBoard(null);
        setShowEndModal(false);
        updateUrlRoom(res.room.code);
      }
    );
  };

  const handleCreateBotRoom = (name: string, preferredColor: 'w' | 'b' | 'random') => {
    sound.unlock();
    const socket = socketRef.current;
    if (!socket) return;
    setError(null);
    setIsConnecting(true);
    persistName(name);

    socket.emit(
      'room:create_bot',
      { name, preferredColor, sessionId: sessionIdRef.current },
      (res: { ok: boolean; error?: string; hostToken?: string; room?: RoomStatePayload }) => {
        setIsConnecting(false);
        if (!res?.ok || !res.room) {
          setError(res?.error || 'Не удалось начать партию с ChatGPT.');
          return;
        }
        if (res.hostToken) {
          saveHostToken(res.room.code, res.hostToken);
        }
        activeCodeRef.current = res.room.code;
        setRoom(res.room);
        setOpponentSelectedSquare(null);
        setPeashooterTargeting(false);
        setScorchedSquares(new Set());
        setHiddenSquares(new Set());
        setFrozenBoard(null);
        setShowEndModal(false);
        updateUrlRoom(null);
      }
    );
  };

  const handleJoinRoom = (code: string, name: string) => {
    sound.unlock();
    const socket = socketRef.current;
    if (!socket) return;
    setError(null);
    setIsConnecting(true);
    persistName(name);

    socket.emit(
      'room:join',
      {
        code,
        name,
        sessionId: sessionIdRef.current,
        hostToken: getSavedHostToken(code),
      },
      (res: { ok: boolean; error?: string; hostToken?: string; room?: RoomStatePayload }) => {
        setIsConnecting(false);
        if (!res?.ok || !res.room) {
          setError(res?.error || 'Не удалось войти в комнату.');
          return;
        }
        if (res.hostToken) {
          saveHostToken(res.room.code, res.hostToken);
        }
        activeCodeRef.current = res.room.code;
        setRoom(res.room);
        setOpponentSelectedSquare(res.room.cheatActive ? res.room.opponentSelectedSquare : null);
        setPeashooterTargeting(false);
        setScorchedSquares(new Set());
        setHiddenSquares(new Set());
        setFrozenBoard(null);
        setShowEndModal(
          res.room.game.status !== 'playing' && res.room.game.status !== 'check'
        );
        updateUrlRoom(res.room.code);
      }
    );
  };

  const handleMove = useCallback((from: Square, to: Square, promotion?: PieceType) => {
    sound.unlock();
    const socket = socketRef.current;
    const code = activeCodeRef.current;
    if (!socket || !code) return;
    socket.emit('game:move', {
      code,
      sessionId: sessionIdRef.current,
      from,
      to,
      promotion,
    });
  }, []);

  const handleSelectedChange = useCallback((sq: Square | null) => {
    const socket = socketRef.current;
    const code = activeCodeRef.current;
    if (!socket || !code) return;
    socket.emit('game:select_piece', {
      code,
      sessionId: sessionIdRef.current,
      square: sq,
    });
  }, []);

  const handleSendChat = useCallback((text: string) => {
    sound.unlock();
    const socket = socketRef.current;
    const code = activeCodeRef.current;
    if (!socket || !code) return;
    socket.emit('chat:send', {
      code,
      sessionId: sessionIdRef.current,
      text,
    });
  }, []);

  const handleResign = useCallback(() => {
    const socket = socketRef.current;
    const code = activeCodeRef.current;
    if (!socket || !code) return;
    socket.emit('game:resign', { code, sessionId: sessionIdRef.current });
  }, []);

  const handleRematch = useCallback(() => {
    sound.unlock();
    const socket = socketRef.current;
    const code = activeCodeRef.current;
    if (!socket || !code) return;
    socket.emit('game:rematch', { code, sessionId: sessionIdRef.current });
  }, []);

  const handleLeave = useCallback(() => {
    sound.stopOldGodAudio();
    activeCodeRef.current = null;
    setRoom(null);
    setGenghisEffect(null);
    setOldGodEffect(null);
    setMolluskEffect(null);
    setPeashooterEffect(null);
    setGreatWallEffect(null);
    setChatGptLaserEffect(null);
    setPeashooterTargeting(false);
    setOpponentSelectedSquare(null);
    setFrozenBoard(null);
    setHiddenSquares(new Set());
    setScorchedSquares(new Set());
    setShowEndModal(false);
    setToastMsg(null);
    updateUrlRoom(null);
  }, []);

  const handleTriggerSpecial = useCallback(
    (effect: SpecialEffectAction, target?: Square) => {
      sound.unlock();
      const socket = socketRef.current;
      const code = activeCodeRef.current;
      if (!socket || !code) return;
      socket.emit(
        'game:special',
        {
          code,
          sessionId: sessionIdRef.current,
          hostToken: getSavedHostToken(code),
          effect,
          target,
        },
        (res?: { ok: boolean; error?: string }) => {
          if (res && !res.ok && res.error) {
            showToast(res.error);
          }
        }
      );
    },
    [showToast]
  );

  const handlePeashooterPick = useCallback(
    (sq: Square) => {
      setPeashooterTargeting(false);
      handleTriggerSpecial('peashooter', sq);
    },
    [handleTriggerSpecial]
  );

  const handleGenghisComplete = useCallback(() => {
    setGenghisEffect(null);
    setFrozenBoard(null);
    setHiddenSquares(new Set());
  }, []);

  const handleSquareVaporized = useCallback((key: string) => {
    setHiddenSquares((prev) => {
      const next = new Set(prev);
      next.add(key);
      return next;
    });
    setScorchedSquares((prev) => {
      const next = new Set(prev);
      next.add(key);
      return next;
    });
  }, []);

  const handleSquareKicked = useCallback((key: string) => {
    setHiddenSquares((prev) => {
      const next = new Set(prev);
      next.add(key);
      return next;
    });
  }, []);

  const handlePeashooterHit = useCallback((key: string) => {
    setHiddenSquares((prev) => {
      const next = new Set(prev);
      next.add(key);
      return next;
    });
  }, []);

  const handlePeashooterComplete = useCallback(() => {
    setPeashooterEffect(null);
    setFrozenBoard(null);
    setHiddenSquares(new Set());
  }, []);

  const handleGreatWallComplete = useCallback(() => {
    setGreatWallEffect(null);
  }, []);

  const handleOldGodComplete = useCallback(() => {
    setOldGodEffect(null);
    setFrozenBoard(null);
    setHiddenSquares(new Set());
    setShowEndModal(true);
  }, []);

  const handleMolluskComplete = useCallback(() => {
    setMolluskEffect(null);
    setFrozenBoard(null);
    setHiddenSquares(new Set());
    setShowEndModal(true);
  }, []);

  const handleChatGptLaserComplete = useCallback(() => {
    setChatGptLaserEffect(null);
    setFrozenBoard(null);
    setHiddenSquares(new Set());
    setShowEndModal(true);
  }, []);

  const handleToggleMute = useCallback(() => {
    setMuted((prev) => {
      const next = !prev;
      sound.muted = next;
      if (next) sound.stopOldGodAudio();
      return next;
    });
  }, []);

  if (!room) {
    return (
      <Lobby
        initialRoomCode={initialRoomCode}
        initialName={savedName}
        onCreateRoom={handleCreateRoom}
        onCreateBotRoom={handleCreateBotRoom}
        onJoinRoom={handleJoinRoom}
        error={error}
        isConnecting={isConnecting}
      />
    );
  }

  const displayBoard = frozenBoard || room.game.board;

  return (
    <>
      <GameView
        room={room}
        displayBoard={displayBoard}
        opponentSelectedSquare={opponentSelectedSquare}
        peashooterTargeting={peashooterTargeting}
        onTogglePeashooterTargeting={setPeashooterTargeting}
        onPeashooterPick={handlePeashooterPick}
        onSelectedChange={handleSelectedChange}
        onMove={handleMove}
        onSendChat={handleSendChat}
        onResign={handleResign}
        onRematch={handleRematch}
        onLeave={handleLeave}
        onTriggerSpecial={handleTriggerSpecial}
        genghisEffect={genghisEffect}
        onGenghisComplete={handleGenghisComplete}
        molluskEffect={molluskEffect}
        onSquareKicked={handleSquareKicked}
        onMolluskComplete={handleMolluskComplete}
        peashooterEffect={peashooterEffect}
        onPeashooterHit={handlePeashooterHit}
        onPeashooterComplete={handlePeashooterComplete}
        greatWallEffect={greatWallEffect}
        onGreatWallComplete={handleGreatWallComplete}
        hiddenSquares={hiddenSquares}
        scorchedSquares={scorchedSquares}
        isShakingHoard={Boolean(genghisEffect || greatWallEffect)}
        muted={muted}
        onToggleMute={handleToggleMute}
        showEndModal={showEndModal}
        onDismissEndModal={() => setShowEndModal(false)}
        toastMsg={toastMsg}
      />

      {oldGodEffect && (
        <OldGodOverlay
          key={oldGodEffect.eventId}
          destroyed={oldGodEffect.destroyed}
          onSquareVaporized={handleSquareVaporized}
          onComplete={handleOldGodComplete}
        />
      )}

      {chatGptLaserEffect && (
        <ChatGptLaserOverlay
          key={chatGptLaserEffect.eventId}
          destroyed={chatGptLaserEffect.destroyed}
          onSquareVaporized={handleSquareVaporized}
          onComplete={handleChatGptLaserComplete}
        />
      )}
    </>
  );
}
