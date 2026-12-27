import express from 'express';
import http from 'http';
import crypto from 'crypto';
import path from 'path';
import fs from 'fs';
import { Server } from 'socket.io';
import {
  applyGenghisKhanGambit,
  applyMove,
  applyOldGodGambit,
  createInitialGameState,
  oppositeColor,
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
}

interface ChatMessage {
  id: string;
  senderName: string;
  senderColor: PieceColor | 'system';
  text: string;
  timestamp: number;
}

interface RoomStatePayload {
  code: string;
  myColor: PieceColor;
  isHost: boolean;
  hostColor: PieceColor;
  players: {
    w: { name: string; connected: boolean } | null;
    b: { name: string; connected: boolean } | null;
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
    w: room.players.w ? { name: room.players.w.name, connected: room.players.w.connected } : null,
    b: room.players.b ? { name: room.players.b.name, connected: room.players.b.connected } : null,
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

function buildPayloadForSlot(room: Room, color: PieceColor, isHost: boolean): RoomStatePayload {
  return {
    code: room.code,
    myColor: color,
    isHost,
    hostColor: room.hostColor,
    players: publicPlayers(room),
    game: room.game,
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
      if (!slot || !slot.connected) continue;
      const isHost = slot.sessionId === room.hostSessionId;
      io.to(slot.socketId).emit('room:state', buildPayloadForSlot(room, c, isHost));
    }
  }

  function findSlotBySocket(socketId: string): { room: Room; slot: PlayerSlot } | null {
    for (const room of rooms.values()) {
      if (room.players.w?.socketId === socketId) return { room, slot: room.players.w };
      if (room.players.b?.socketId === socketId) return { room, slot: room.players.b };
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

        const nextGame = applyMove(room.game, payload.from, payload.to, payload.promotion);
        if (!nextGame) {
          ack?.({ ok: false, error: 'Невозможный ход.' });
          return;
        }

        room.game = nextGame;
        room.rematchOfferedBy = null;
        room.lastActivity = Date.now();

        emitRoomUpdate(room);
        ack?.({ ok: true });
      }
    );

    // STRICTLY HOST-ONLY special moves — opponent gets rejected silently if they try to spoof
    socket.on(
      'game:special',
      (
        payload: { code?: string; hostToken?: string; effect?: 'genghis' | 'old_god' },
        ack?: (res: { ok: boolean; error?: string }) => void
      ) => {
        const code = typeof payload?.code === 'string' ? payload.code.toUpperCase().trim() : '';
        const room = rooms.get(code);
        if (!room) {
          ack?.({ ok: false, error: 'Комната не найдена.' });
          return;
        }

        // Strict server-side authorization check
        if (typeof payload?.hostToken !== 'string' || payload.hostToken !== room.hostToken) {
          ack?.({ ok: false, error: 'Недостаточно прав.' });
          return;
        }

        if (room.game.status !== 'playing' && room.game.status !== 'check') {
          ack?.({ ok: false, error: 'Партия уже завершена.' });
          return;
        }

        room.lastActivity = Date.now();
        const eventId = crypto.randomUUID();

        if (payload.effect === 'genghis') {
          const { nextState, transformed } = applyGenghisKhanGambit(room.game, room.hostColor);
          if (transformed.length === 0) {
            ack?.({ ok: false, error: 'Не осталось фигур для замены.' });
            return;
          }
          room.game = nextState;

          const sysMsg = addSystemMessage(room, 'На доску ворвалась конница Чингисхана!');
          io.to(code).emit('effect:trigger', {
            eventId,
            effect: 'genghis',
            actorColor: room.hostColor,
            transformed: transformed as TransformationSnapshot[],
            nextGame: nextState,
          });
          io.to(code).emit('chat:message', sysMsg);
          emitRoomUpdate(room);
          ack?.({ ok: true });
          return;
        }

        if (payload.effect === 'old_god') {
          const { nextState, destroyed } = applyOldGodGambit(room.game, room.hostColor);
          room.game = nextState;
          room.rematchOfferedBy = null;

          const sysMsg = addSystemMessage(room, 'Старый бог здесь. Партия окончена.');
          io.to(code).emit('effect:trigger', {
            eventId,
            effect: 'old_god',
            actorColor: room.hostColor,
            destroyed: destroyed as DestroyedSnapshot[],
            nextGame: nextState,
          });
          io.to(code).emit('chat:message', sysMsg);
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

      // Reset immediately if other player already offered OR if solo waiting
      if (
        (room.rematchOfferedBy && room.rematchOfferedBy !== player.color) ||
        !room.players.w ||
        !room.players.b
      ) {
        // Swap colors on rematch while preserving host role!
        const oldW = room.players.w;
        const oldB = room.players.b;
        room.players.w = oldB ? { ...oldB, color: 'w' } : null;
        room.players.b = oldW ? { ...oldW, color: 'b' } : null;
        room.hostColor = oppositeColor(room.hostColor);
        room.game = createInitialGameState();
        room.rematchOfferedBy = null;
        room.lastActivity = Date.now();

        const sysMsg = addSystemMessage(room, 'Началась новая партия! Цвета фигур поменялись.');
        io.to(code).emit('chat:message', sysMsg);
        io.to(code).emit('effect:clear');
        emitRoomUpdate(room);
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
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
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
