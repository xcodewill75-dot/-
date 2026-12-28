import express from 'express';
import http from 'http';
import crypto from 'crypto';
import path from 'path';
import fs from 'fs';
import { Server } from 'socket.io';
import {
  applyChatGptLaserGambit,
  applyDiamondGambit,
  applyGenghisKhanGambit,
  applyGreatWallGambit,
  applyMolluskGambit,
  applyMove,
  applyOldGodGambit,
  applyPeashooterGambit,
  applyPeterOneGambit,
  createInitialGameState,
  findBestMove,
  isTerribleBlunder,
  oppositeColor,
  pickBotMove,
} from './src/shared/chessEngine.ts';
import type {
  DestroyedSnapshot,
  GameState,
  PieceColor,
  PieceType,
  Square,
  TransformationSnapshot,
} from './src/shared/chessEngine.ts';

interface PlayerSlot {
  sessionId: string;
  socketId: string;
  name: string;
  color: PieceColor;
  connected: boolean;
  isBot?: boolean;
}

interface ChatMessage {
  id: string;
  senderName: string;
  senderColor: PieceColor | 'system';
  isBot?: boolean;
  text: string;
  timestamp: number;
}

interface BestMoveHint {
  from: Square;
  to: Square;
  promotion?: PieceType;
  notation: string;
}

interface RoomStatePayload {
  code: string;
  myColor: PieceColor;
  isHost: boolean;
  isBotGame: boolean;
  hostColor: PieceColor;
  cheatActive: boolean;
  bestMove: BestMoveHint | null;
  opponentSelectedSquare: Square | null;
  players: {
    w: { name: string; connected: boolean; isBot?: boolean } | null;
    b: { name: string; connected: boolean; isBot?: boolean } | null;
  };
  game: GameState;
  messages: ChatMessage[];
  rematchOfferedBy: PieceColor | null;
}

interface Room {
  code: string;
  hostToken: string;
  hostColor: PieceColor;
  hostSessionId: string;
  isBotGame: boolean;
  cheatActive: boolean;
  opponentSelectedSquare: Square | null;
  botTimer: ReturnType<typeof setTimeout> | null;
  botChatTimer: ReturnType<typeof setTimeout> | null;
  players: {
    w: PlayerSlot | null;
    b: PlayerSlot | null;
  };
  game: GameState;
  messages: ChatMessage[];
  rematchOfferedBy: PieceColor | null;
  createdAt: number;
  lastActivity: number;
}

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

const app = express();
app.use(express.json());

// Serve static assets from /public (including uploaded attachments in prod)
const publicDir = path.resolve(process.cwd(), 'public');
if (fs.existsSync(publicDir)) {
  app.use(express.static(publicDir));
}

const rooms = new Map<string, Room>();

function generateRoomCode(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  for (let attempt = 0; attempt < 20; attempt++) {
    let code = '';
    const bytes = crypto.randomBytes(6);
    for (let i = 0; i < 6; i++) {
      code += alphabet[bytes[i] % alphabet.length];
    }
    if (!rooms.has(code)) return code;
  }
  return crypto.randomBytes(4).toString('hex').toUpperCase();
}

function sanitizeName(raw: unknown, fallback: string): string {
  if (typeof raw !== 'string') return fallback;
  const trimmed = raw.trim().slice(0, 24);
  return trimmed.length > 0 ? trimmed : fallback;
}

function sanitizeChat(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw.replace(/\s+/g, ' ').trim().slice(0, 400);
}

function publicPlayers(room: Room) {
  return {
    w: room.players.w
      ? { name: room.players.w.name, connected: room.players.w.connected, isBot: room.players.w.isBot }
      : null,
    b: room.players.b
      ? { name: room.players.b.name, connected: room.players.b.connected, isBot: room.players.b.isBot }
      : null,
  };
}

function addSystemMessage(room: Room, text: string): ChatMessage {
  const msg: ChatMessage = {
    id: crypto.randomUUID(),
    senderName: 'Система',
    senderColor: 'system',
    text,
    timestamp: Date.now(),
  };
  room.messages.push(msg);
  if (room.messages.length > 200) room.messages.shift();
  return msg;
}

function addBotMessage(room: Room, botColor: PieceColor, text: string): ChatMessage {
  const msg: ChatMessage = {
    id: crypto.randomUUID(),
    senderName: 'ChatGPT',
    senderColor: botColor,
    isBot: true,
    text,
    timestamp: Date.now(),
  };
  room.messages.push(msg);
  if (room.messages.length > 200) room.messages.shift();
  return msg;
}

function clearBotTimers(room: Room) {
  if (room.botTimer) {
    clearTimeout(room.botTimer);
    room.botTimer = null;
  }
  if (room.botChatTimer) {
    clearTimeout(room.botChatTimer);
    room.botChatTimer = null;
  }
}

function buildPayloadForSlot(room: Room, color: PieceColor, isHost: boolean): RoomStatePayload {
  // Redact opponent's secret Peter I king so they never see which pawn is the real king!
  const redactedGame: GameState = {
    ...room.game,
    peterOne: {
      w: color === 'w' ? room.game.peterOne.w : null,
      b: color === 'b' ? room.game.peterOne.b : null,
    },
  };

  const showCheat = isHost && room.cheatActive;
  const bestMove =
    showCheat &&
    (room.game.status === 'playing' || room.game.status === 'check') &&
    room.game.turn === color
      ? findBestMove(room.game, color)
      : null;

  return {
    code: room.code,
    myColor: color,
    isHost,
    isBotGame: room.isBotGame,
    hostColor: room.hostColor,
    cheatActive: showCheat,
    bestMove,
    opponentSelectedSquare: showCheat ? room.opponentSelectedSquare : null,
    players: publicPlayers(room),
    game: redactedGame,
    messages: room.messages,
    rematchOfferedBy: room.rematchOfferedBy,
  };
}

// Cleanup inactive rooms every 10 minutes
setInterval(() => {
  const now = Date.now();
  const maxIdleMs = 1000 * 60 * 60 * 4; // 4 hours
  for (const [code, room] of rooms.entries()) {
    const anyConnected = Boolean(room.players.w?.connected || room.players.b?.connected);
    if (!anyConnected && now - room.lastActivity > 1000 * 60 * 30) {
      rooms.delete(code);
    } else if (now - room.lastActivity > maxIdleMs) {
      rooms.delete(code);
    }
  }
}, 1000 * 60 * 10);

app.get('/api/room/:code', (req, res) => {
  const code = String(req.params.code || '').toUpperCase().trim();
  const room = rooms.get(code);
  if (!room) {
    res.json({ exists: false });
    return;
  }
  const seatsTaken = Number(Boolean(room.players.w)) + Number(Boolean(room.players.b));
  res.json({
    exists: true,
    code: room.code,
    seatsTaken,
    players: publicPlayers(room),
  });
});

async function startServer() {
  const httpServer = http.createServer(app);
  const io = new Server(httpServer, {
    cors: { origin: true, credentials: true },
    transports: ['websocket', 'polling'],
  });

  function emitRoomUpdate(room: Room) {
    const slots: PieceColor[] = ['w', 'b'];
    for (const c of slots) {
      const slot = room.players[c];
      if (!slot || !slot.connected || slot.isBot) continue;
      const isHost = slot.sessionId === room.hostSessionId;
      io.to(slot.socketId).emit('room:state', buildPayloadForSlot(room, c, isHost));
    }
  }

  function emitToHost(room: Room, event: string, data: unknown) {
    const hostSlot = room.players[room.hostColor];
    if (hostSlot && hostSlot.connected && !hostSlot.isBot) {
      io.to(hostSlot.socketId).emit(event, data);
    }
  }

  function scheduleBotMove(room: Room, delayMs = 640) {
    if (!room.isBotGame) return;
    if (room.botTimer) {
      clearTimeout(room.botTimer);
      room.botTimer = null;
    }
    const botColor = oppositeColor(room.hostColor);
    if (room.game.status !== 'playing' && room.game.status !== 'check') return;
    if (room.game.turn !== botColor) return;

    // If Cheater Mode is active, preview the exact piece ChatGPT is about to move!
    const plannedMove = pickBotMove(room.game, botColor);
    if (room.cheatActive && plannedMove) {
      room.opponentSelectedSquare = plannedMove.from;
      emitToHost(room, 'cheat:opponent_piece', plannedMove.from);
    }
    const actualDelay = room.cheatActive ? Math.max(delayMs, 1150) : delayMs;

    room.botTimer = setTimeout(() => {
      room.botTimer = null;
      if (!rooms.has(room.code)) return;
      if (room.game.status !== 'playing' && room.game.status !== 'check') return;
      if (room.game.turn !== botColor) return;

      const move = plannedMove ?? pickBotMove(room.game, botColor);
      if (!move) return;
      const next = applyMove(room.game, move.from, move.to, move.promotion ?? 'q');
      if (!next) {
        const fallback = pickBotMove(room.game, botColor);
        if (!fallback) return;
        const nextFb = applyMove(room.game, fallback.from, fallback.to, fallback.promotion ?? 'q');
        if (!nextFb) return;
        room.game = nextFb;
      } else {
        room.game = next;
      }
      room.opponentSelectedSquare = null;
      if (room.game.lastFakeKingCapture) {
        const sysMsg = addSystemMessage(room, 'Обманка! ChatGPT съел ненастоящего короля Петра I!');
        io.to(room.code).emit('chat:message', sysMsg);
      }
      room.lastActivity = Date.now();
      emitRoomUpdate(room);
    }, actualDelay);
  }

  function findSlotBySocket(socketId: string): { room: Room; slot: PlayerSlot } | null {
    for (const room of rooms.values()) {
      if (room.players.w?.socketId === socketId && !room.players.w.isBot) {
        return { room, slot: room.players.w };
      }
      if (room.players.b?.socketId === socketId && !room.players.b.isBot) {
        return { room, slot: room.players.b };
      }
    }
    return null;
  }

  io.on('connection', (socket) => {
    socket.on(
      'room:create',
      (
        payload: { name?: string; preferredColor?: 'w' | 'b' | 'random'; sessionId?: string },
        ack?: (res: { ok: boolean; error?: string; hostToken?: string; room?: RoomStatePayload }) => void
      ) => {
        const name = sanitizeName(payload?.name, 'Игрок 1');
        const sessionId = typeof payload?.sessionId === 'string' && payload.sessionId.length > 0
          ? payload.sessionId
          : crypto.randomUUID();
        const pref = payload?.preferredColor || 'w';
        const hostColor: PieceColor =
          pref === 'random' ? (Math.random() < 0.5 ? 'w' : 'b') : pref;

        const code = generateRoomCode();
        const hostToken = crypto.randomBytes(16).toString('hex');

        const room: Room = {
          code,
          hostToken,
          hostColor,
          hostSessionId: sessionId,
          isBotGame: false,
          cheatActive: false,
          opponentSelectedSquare: null,
          botTimer: null,
          botChatTimer: null,
          players: {
            w: null,
            b: null,
          },
          game: createInitialGameState(),
          messages: [],
          rematchOfferedBy: null,
          createdAt: Date.now(),
          lastActivity: Date.now(),
        };

        room.players[hostColor] = {
          sessionId,
          socketId: socket.id,
          name,
          color: hostColor,
          connected: true,
        };

        addSystemMessage(room, `Комната ${code} создана. Отправьте ссылку другу, чтобы начать партию.`);
        rooms.set(code, room);
        socket.join(code);

        const statePayload = buildPayloadForSlot(room, hostColor, true);
        if (ack) {
          ack({ ok: true, hostToken, room: statePayload });
        } else {
          socket.emit('room:state', statePayload);
        }
      }
    );

    socket.on(
      'room:create_bot',
      (
        payload: { name?: string; preferredColor?: 'w' | 'b' | 'random'; sessionId?: string },
        ack?: (res: { ok: boolean; error?: string; hostToken?: string; room?: RoomStatePayload }) => void
      ) => {
        const name = sanitizeName(payload?.name, 'Игрок');
        const sessionId = typeof payload?.sessionId === 'string' && payload.sessionId.length > 0
          ? payload.sessionId
          : crypto.randomUUID();
        const pref = payload?.preferredColor || 'w';
        const hostColor: PieceColor =
          pref === 'random' ? (Math.random() < 0.5 ? 'w' : 'b') : pref;
        const botColor = oppositeColor(hostColor);

        const code = generateRoomCode();
        const hostToken = crypto.randomBytes(16).toString('hex');

        const room: Room = {
          code,
          hostToken,
          hostColor,
          hostSessionId: sessionId,
          isBotGame: true,
          cheatActive: false,
          opponentSelectedSquare: null,
          botTimer: null,
          botChatTimer: null,
          players: {
            w: null,
            b: null,
          },
          game: createInitialGameState(),
          messages: [],
          rematchOfferedBy: null,
          createdAt: Date.now(),
          lastActivity: Date.now(),
        };

        room.players[hostColor] = {
          sessionId,
          socketId: socket.id,
          name,
          color: hostColor,
          connected: true,
        };
        room.players[botColor] = {
          sessionId: 'bot_chatgpt',
          socketId: 'bot_chatgpt',
          name: 'ChatGPT',
          color: botColor,
          connected: true,
          isBot: true,
        };

        addSystemMessage(room, 'Партия против ИИ-бота ChatGPT началась.');
        rooms.set(code, room);
        socket.join(code);

        if (botColor === 'w') {
          scheduleBotMove(room, 650);
        }

        const statePayload = buildPayloadForSlot(room, hostColor, true);
        if (ack) {
          ack({ ok: true, hostToken, room: statePayload });
        } else {
          socket.emit('room:state', statePayload);
        }
      }
    );

    socket.on(
      'room:join',
      (
        payload: { code?: string; name?: string; sessionId?: string; hostToken?: string },
        ack?: (res: { ok: boolean; error?: string; hostToken?: string; room?: RoomStatePayload }) => void
      ) => {
        const code = typeof payload?.code === 'string' ? payload.code.toUpperCase().trim() : '';
        const room = rooms.get(code);
        if (!room) {
          ack?.({ ok: false, error: 'Комната не найдена. Проверьте код.' });
          return;
        }

        const sessionId = typeof payload?.sessionId === 'string' && payload.sessionId.length > 0
          ? payload.sessionId
          : crypto.randomUUID();
        const name = sanitizeName(payload?.name, 'Друг');
        room.lastActivity = Date.now();

        // Check reconnect by sessionId first
        let existingSlot: PlayerSlot | null = null;
        if (room.players.w?.sessionId === sessionId) existingSlot = room.players.w;
        else if (room.players.b?.sessionId === sessionId) existingSlot = room.players.b;

        if (existingSlot) {
          existingSlot.socketId = socket.id;
          existingSlot.connected = true;
          if (payload?.name) existingSlot.name = name;
          socket.join(code);

          const isHost =
            existingSlot.sessionId === room.hostSessionId &&
            (typeof payload?.hostToken === 'string' ? payload.hostToken === room.hostToken : true);

          if (isHost && payload?.hostToken === room.hostToken) {
            room.hostSessionId = sessionId;
          }

          emitRoomUpdate(room);
          ack?.({
            ok: true,
            hostToken: isHost ? room.hostToken : undefined,
            room: buildPayloadForSlot(room, existingSlot.color, isHost),
          });
          return;
        }

        // Check if reconnecting as host with hostToken on a new session
        if (typeof payload?.hostToken === 'string' && payload.hostToken === room.hostToken) {
          const slot = room.players[room.hostColor];
          if (slot) {
            slot.sessionId = sessionId;
            slot.socketId = socket.id;
            slot.connected = true;
            if (payload?.name) slot.name = name;
            room.hostSessionId = sessionId;
            socket.join(code);
            emitRoomUpdate(room);
            ack?.({
              ok: true,
              hostToken: room.hostToken,
              room: buildPayloadForSlot(room, slot.color, true),
            });
            return;
          }
        }

        // Take empty seat
        const openColor: PieceColor | null = !room.players.w
          ? 'w'
          : !room.players.b
            ? 'b'
            : null;

        if (!openColor) {
          ack?.({ ok: false, error: 'В комнате уже двое игроков.' });
          return;
        }

        room.players[openColor] = {
          sessionId,
          socketId: socket.id,
          name,
          color: openColor,
          connected: true,
        };

        const sysMsg = addSystemMessage(room, `${name} присоединился к партии.`);
        socket.join(code);
        io.to(code).emit('chat:message', sysMsg);
        emitRoomUpdate(room);

        ack?.({
          ok: true,
          room: buildPayloadForSlot(room, openColor, false),
        });
      }
    );

    socket.on(
      'game:move',
      (
        payload: { code?: string; sessionId?: string; from?: Square; to?: Square; promotion?: PieceType },
        ack?: (res: { ok: boolean; error?: string }) => void
      ) => {
        const code = typeof payload?.code === 'string' ? payload.code.toUpperCase().trim() : '';
        const room = rooms.get(code);
        if (!room || !payload?.from || !payload?.to) {
          ack?.({ ok: false, error: 'Неверные данные хода.' });
          return;
        }

        const player =
          room.players.w?.sessionId === payload.sessionId
            ? room.players.w
            : room.players.b?.sessionId === payload.sessionId
              ? room.players.b
              : null;

        if (!player) {
          ack?.({ ok: false, error: 'Вы не участвуете в этой партии.' });
          return;
        }

        if (!room.players.w || !room.players.b) {
          ack?.({ ok: false, error: 'Дождитесь второго игрока.' });
          return;
        }

        if (room.game.turn !== player.color) {
          ack?.({ ok: false, error: 'Сейчас не ваш ход.' });
          return;
        }

        const prevGame = room.game;
        const nextGame = applyMove(room.game, payload.from, payload.to, payload.promotion);
        if (!nextGame) {
          ack?.({ ok: false, error: 'Невозможный ход.' });
          return;
        }

        room.game = nextGame;
        room.rematchOfferedBy = null;
        if (player.sessionId !== room.hostSessionId) {
          room.opponentSelectedSquare = null;
        }
        room.lastActivity = Date.now();

        if (nextGame.lastFakeKingCapture) {
          const sysMsg = addSystemMessage(
            room,
            'Обманка! Это был ненастоящий король Петра I — игра продолжается!'
          );
          io.to(code).emit('chat:message', sysMsg);
        }

        // Check for absurd blunder against ChatGPT!
        if (
          room.isBotGame &&
          !player.isBot &&
          isTerribleBlunder(prevGame, nextGame, payload.from, payload.to, player.color)
        ) {
          clearBotTimers(room);
          const botColor = oppositeColor(player.color);
          const { nextState: nukedState, destroyed } = applyChatGptLaserGambit(nextGame, botColor);
          room.game = nukedState;

          const botMsg = addBotMessage(room, botColor, 'ТА ПОШОЛ ТЫ НАХУЙ ПЬЯНЫЙ МАГНУС!');
          io.to(code).emit('effect:trigger', {
            eventId: crypto.randomUUID(),
            effect: 'chatgpt_laser',
            actorColor: botColor,
            destroyed: destroyed as DestroyedSnapshot[],
            nextGame: nukedState,
          });
          io.to(code).emit('chat:message', botMsg);
          emitRoomUpdate(room);
          ack?.({ ok: true });
          return;
        }

        emitRoomUpdate(room);
        if (room.isBotGame && !player.isBot) {
          scheduleBotMove(room, 620);
        }
        ack?.({ ok: true });
      }
    );

    // Silent opponent piece selection spy -> forwarded ONLY to host when Cheater Mode is active!
    socket.on(
      'game:select_piece',
      (payload: { code?: string; sessionId?: string; square?: Square | null }) => {
        const code = typeof payload?.code === 'string' ? payload.code.toUpperCase().trim() : '';
        const room = rooms.get(code);
        if (!room || room.isBotGame) return;
        const player =
          room.players.w?.sessionId === payload.sessionId
            ? room.players.w
            : room.players.b?.sessionId === payload.sessionId
              ? room.players.b
              : null;
        if (!player || player.sessionId === room.hostSessionId) return;

        room.opponentSelectedSquare = payload.square ?? null;
        if (room.cheatActive) {
          emitToHost(room, 'cheat:opponent_piece', room.opponentSelectedSquare);
        }
      }
    );

    // Special debuts:
    // - Shared for BOTH players: genghis, mollusk, peter_one, diamond, peashooter, great_wall
    // - ChatGPT-only: old_god
    // - Strictly HOST-only: cheater
    socket.on(
      'game:special',
      (
        payload: {
          code?: string;
          sessionId?: string;
          hostToken?: string;
          target?: Square;
          effect?:
            | 'genghis'
            | 'old_god'
            | 'mollusk'
            | 'peter_one'
            | 'diamond'
            | 'peashooter'
            | 'great_wall'
            | 'cheater';
        },
        ack?: (res: { ok: boolean; error?: string }) => void
      ) => {
        const code = typeof payload?.code === 'string' ? payload.code.toUpperCase().trim() : '';
        const room = rooms.get(code);
        if (!room) {
          ack?.({ ok: false, error: 'Комната не найдена.' });
          return;
        }

        const player =
          room.players.w?.sessionId === payload.sessionId
            ? room.players.w
            : room.players.b?.sessionId === payload.sessionId
              ? room.players.b
              : null;
        const isHostVerified =
          typeof payload?.hostToken === 'string' && payload.hostToken === room.hostToken;

        if (!player && !isHostVerified) {
          ack?.({ ok: false, error: 'Вы не участвуете в этой партии.' });
          return;
        }

        const actorColor: PieceColor = player ? player.color : room.hostColor;
        const actorName = player ? player.name : 'Создатель';

        // Host-only Cheater debut toggle (can be toggled anytime during active play)
        if (payload.effect === 'cheater') {
          if (!isHostVerified) {
            ack?.({ ok: false, error: 'Недостаточно прав.' });
            return;
          }
          room.cheatActive = !room.cheatActive;
          room.lastActivity = Date.now();
          emitRoomUpdate(room);
          ack?.({ ok: true });
          return;
        }

        if (room.game.status !== 'playing' && room.game.status !== 'check') {
          ack?.({ ok: false, error: 'Партия уже завершена.' });
          return;
        }

        room.lastActivity = Date.now();
        const eventId = crypto.randomUUID();
        const botColor = oppositeColor(room.hostColor);

        // Old God debut is now ONLY allowed when playing against ChatGPT!
        if (payload.effect === 'old_god') {
          if (!room.isBotGame) {
            ack?.({ ok: false, error: 'Дебют старого бога доступен только против ChatGPT.' });
            return;
          }
          if (!isHostVerified) {
            ack?.({ ok: false, error: 'Недостаточно прав.' });
            return;
          }
          clearBotTimers(room);
          const { nextState, destroyed } = applyOldGodGambit(room.game, actorColor);
          room.game = nextState;
          room.rematchOfferedBy = null;

          const sysMsg = addSystemMessage(room, 'Старый бог здесь. Партия окончена.');
          io.to(code).emit('effect:trigger', {
            eventId,
            effect: 'old_god',
            actorColor,
            destroyed: destroyed as DestroyedSnapshot[],
            nextGame: nextState,
          });
          io.to(code).emit('chat:message', sysMsg);

          const botMsg = addBotMessage(room, botColor, 'Это че нахуй ты ахуел фраер??');
          io.to(code).emit('chat:message', botMsg);

          emitRoomUpdate(room);
          ack?.({ ok: true });
          return;
        }

        if (payload.effect === 'genghis') {
          const { nextState, transformed } = applyGenghisKhanGambit(room.game, actorColor);
          if (transformed.length === 0) {
            ack?.({ ok: false, error: 'Не осталось фигур для замены.' });
            return;
          }
          if (!nextState.usedDebuts[actorColor].includes('genghis')) {
            nextState.usedDebuts[actorColor].push('genghis');
          }
          room.game = nextState;

          const sysMsg = addSystemMessage(room, `${actorName}: на доску ворвалась конница Чингисхана!`);
          io.to(code).emit('effect:trigger', {
            eventId,
            effect: 'genghis',
            actorColor,
            transformed: transformed as TransformationSnapshot[],
            nextGame: nextState,
          });
          io.to(code).emit('chat:message', sysMsg);

          if (room.isBotGame) {
            const botMsg = addBotMessage(room, botColor, 'это че нахуй');
            io.to(code).emit('chat:message', botMsg);
            if (room.game.turn === botColor) {
              scheduleBotMove(room, 2600);
            }
          }

          emitRoomUpdate(room);
          ack?.({ ok: true });
          return;
        }

        if (payload.effect === 'mollusk') {
          clearBotTimers(room);
          const { nextState, destroyed } = applyMolluskGambit(room.game, actorColor);
          if (!nextState.usedDebuts[actorColor].includes('mollusk')) {
            nextState.usedDebuts[actorColor].push('mollusk');
          }
          room.game = nextState;
          room.rematchOfferedBy = null;

          const sysMsg = addSystemMessage(room, `${actorName}: на доске появился малюск!`);
          io.to(code).emit('effect:trigger', {
            eventId,
            effect: 'mollusk',
            actorColor,
            destroyed: destroyed as DestroyedSnapshot[],
            nextGame: nextState,
          });
          io.to(code).emit('chat:message', sysMsg);

          if (room.isBotGame) {
            room.botChatTimer = setTimeout(() => {
              room.botChatTimer = null;
              if (!rooms.has(room.code)) return;
              const botMsg = addBotMessage(room, botColor, 'я че пьяный?');
              io.to(code).emit('chat:message', botMsg);
            }, 4600);
          }

          emitRoomUpdate(room);
          ack?.({ ok: true });
          return;
        }

        if (payload.effect === 'peter_one') {
          if (room.game.usedDebuts[actorColor].includes('peter_one')) {
            ack?.({ ok: false, error: 'Дебют Петра 1 уже использован.' });
            return;
          }
          const result = applyPeterOneGambit(room.game, actorColor);
          if (!result) {
            ack?.({ ok: false, error: 'Нужна хотя бы одна своя пешка!' });
            return;
          }
          room.game = result.nextState;

          const sysMsg = addSystemMessage(
            room,
            `${actorName} применил «Дебют Петра 1»! Кто же настоящий король?..`
          );
          io.to(code).emit('effect:trigger', {
            eventId,
            effect: 'peter_one',
            actorColor,
            nextGame: {
              ...result.nextState,
              peterOne: { w: null, b: null },
            },
          });
          io.to(code).emit('chat:message', sysMsg);
          emitRoomUpdate(room);
          ack?.({ ok: true });
          return;
        }

        if (payload.effect === 'diamond') {
          if (room.game.diamondActive[actorColor]) {
            ack?.({ ok: false, error: 'Бриллиантовый гамбит уже активен.' });
            return;
          }
          room.game = applyDiamondGambit(room.game, actorColor);

          const sysMsg = addSystemMessage(
            room,
            `${actorName} включил «Бриллиантовый гамбит» — теперь каждый его ход бриллиантовый!!`
          );
          io.to(code).emit('effect:trigger', {
            eventId,
            effect: 'diamond',
            actorColor,
            nextGame: room.game,
          });
          io.to(code).emit('chat:message', sysMsg);
          emitRoomUpdate(room);
          ack?.({ ok: true });
          return;
        }

        if (payload.effect === 'peashooter') {
          if (room.game.usedDebuts[actorColor].includes('peashooter')) {
            ack?.({ ok: false, error: 'Горохострел уже стрелял в этой партии.' });
            return;
          }
          if (!payload.target) {
            ack?.({ ok: false, error: 'Выберите фигуру соперника.' });
            return;
          }
          const result = applyPeashooterGambit(room.game, actorColor, payload.target);
          if (!result) {
            ack?.({ ok: false, error: 'Нельзя выстрелить в эту клетку (не король и не ферзь).' });
            return;
          }
          room.game = result.nextState;

          const sysMsg = addSystemMessage(room, `${actorName}: Дебют горохострела! Бах!`);
          io.to(code).emit('effect:trigger', {
            eventId,
            effect: 'peashooter',
            actorColor,
            target: payload.target,
            removedPiece: result.removedPiece,
            nextGame: {
              ...result.nextState,
              peterOne: { w: null, b: null },
            },
          });
          io.to(code).emit('chat:message', sysMsg);
          emitRoomUpdate(room);
          ack?.({ ok: true });
          return;
        }

        if (payload.effect === 'great_wall') {
          if (room.game.usedDebuts[actorColor].includes('great_wall')) {
            ack?.({ ok: false, error: 'Китайская стена уже построена.' });
            return;
          }
          const result = applyGreatWallGambit(room.game, actorColor);
          room.game = result.nextState;

          const sysMsg = addSystemMessage(room, `${actorName} возвёл «Китайскую стену»!`);
          io.to(code).emit('effect:trigger', {
            eventId,
            effect: 'great_wall',
            actorColor,
            wallRows: result.wallRows,
            nextGame: result.nextState,
          });
          io.to(code).emit('chat:message', sysMsg);
          if (room.isBotGame && room.game.turn === botColor) {
            scheduleBotMove(room, 1900);
          }
          emitRoomUpdate(room);
          ack?.({ ok: true });
          return;
        }

        ack?.({ ok: false, error: 'Неизвестный дебют.' });
      }
    );

    socket.on('game:resign', (payload: { code?: string; sessionId?: string }) => {
      const code = typeof payload?.code === 'string' ? payload.code.toUpperCase().trim() : '';
      const room = rooms.get(code);
      if (!room) return;
      if (room.game.status !== 'playing' && room.game.status !== 'check') return;

      const player =
        room.players.w?.sessionId === payload.sessionId
          ? room.players.w
          : room.players.b?.sessionId === payload.sessionId
            ? room.players.b
            : null;
      if (!player) return;

      room.game = {
        ...room.game,
        status: 'resigned',
        winner: oppositeColor(player.color),
        winReason: `${player.name} сдался`,
      };
      room.lastActivity = Date.now();
      const sysMsg = addSystemMessage(room, `${player.name} сдался.`);
      io.to(code).emit('chat:message', sysMsg);
      emitRoomUpdate(room);
    });

    socket.on('game:rematch', (payload: { code?: string; sessionId?: string }) => {
      const code = typeof payload?.code === 'string' ? payload.code.toUpperCase().trim() : '';
      const room = rooms.get(code);
      if (!room) return;

      const player =
        room.players.w?.sessionId === payload.sessionId
          ? room.players.w
          : room.players.b?.sessionId === payload.sessionId
            ? room.players.b
            : null;
      if (!player) return;

      // Reset immediately if other player already offered, solo waiting, OR playing against ChatGPT
      if (
        room.isBotGame ||
        (room.rematchOfferedBy && room.rematchOfferedBy !== player.color) ||
        !room.players.w ||
        !room.players.b
      ) {
        clearBotTimers(room);
        // Swap colors on rematch while preserving host role!
        const oldW = room.players.w;
        const oldB = room.players.b;
        room.players.w = oldB ? { ...oldB, color: 'w' } : null;
        room.players.b = oldW ? { ...oldW, color: 'b' } : null;
        room.hostColor = oppositeColor(room.hostColor);
        room.game = createInitialGameState();
        room.opponentSelectedSquare = null;
        room.rematchOfferedBy = null;
        room.lastActivity = Date.now();

        const sysMsg = addSystemMessage(room, 'Началась новая партия! Цвета фигур поменялись.');
        io.to(code).emit('chat:message', sysMsg);
        io.to(code).emit('effect:clear');
        emitRoomUpdate(room);

        if (room.isBotGame && oppositeColor(room.hostColor) === 'w') {
          scheduleBotMove(room, 650);
        }
        return;
      }

      room.rematchOfferedBy = player.color;
      room.lastActivity = Date.now();
      const sysMsg = addSystemMessage(room, `${player.name} предлагает реванш.`);
      io.to(code).emit('chat:message', sysMsg);
      emitRoomUpdate(room);
    });

    socket.on('chat:send', (payload: { code?: string; sessionId?: string; text?: string }) => {
      const code = typeof payload?.code === 'string' ? payload.code.toUpperCase().trim() : '';
      const room = rooms.get(code);
      if (!room) return;

      const player =
        room.players.w?.sessionId === payload.sessionId
          ? room.players.w
          : room.players.b?.sessionId === payload.sessionId
            ? room.players.b
            : null;
      if (!player) return;

      const text = sanitizeChat(payload.text);
      if (!text) return;

      const msg: ChatMessage = {
        id: crypto.randomUUID(),
        senderName: player.name,
        senderColor: player.color,
        text,
        timestamp: Date.now(),
      };
      room.messages.push(msg);
      if (room.messages.length > 200) room.messages.shift();
      room.lastActivity = Date.now();
      io.to(code).emit('chat:message', msg);
    });

    socket.on('disconnect', () => {
      const found = findSlotBySocket(socket.id);
      if (!found) return;
      const { room, slot } = found;
      slot.connected = false;
      room.lastActivity = Date.now();
      emitRoomUpdate(room);
    });
  });

  if (!isProduction) {
    process.env.DISABLE_HMR = 'true';
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        ws: false,
      },
      appType: 'spa',
    });
    app.get('/@vite/client', async (_req, res, next) => {
      try {
        const result = await vite.transformRequest('/@vite/client');
        if (!result) {
          next();
          return;
        }
        const patched = result.code.replace(
          'transport.connect(createHMRHandler(handleMessage));',
          '/* HMR disabled in preview */'
        );
        res.setHeader('Content-Type', 'application/javascript');
        res.send(patched);
      } catch (err) {
        next(err);
      }
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
