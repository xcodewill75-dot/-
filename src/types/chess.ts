import type {
  DestroyedSnapshot,
  GameState,
  Piece,
  PieceColor,
  PieceType,
  Square,
  TransformationSnapshot,
} from '../shared/chessEngine.ts';

export interface ChatMessage {
  id: string;
  senderName: string;
  senderColor: PieceColor | 'system';
  isBot?: boolean;
  text: string;
  timestamp: number;
}

export interface BestMoveHint {
  from: Square;
  to: Square;
  promotion?: PieceType;
  notation: string;
}

export interface RoomStatePayload {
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

export interface GenghisTriggerEvent {
  eventId: string;
  effect: 'genghis';
  actorColor: PieceColor;
  transformed: TransformationSnapshot[];
  nextGame: GameState;
}

export interface OldGodTriggerEvent {
  eventId: string;
  effect: 'old_god';
  actorColor: PieceColor;
  destroyed: DestroyedSnapshot[];
  nextGame: GameState;
}

export interface MolluskTriggerEvent {
  eventId: string;
  effect: 'mollusk';
  actorColor: PieceColor;
  destroyed: DestroyedSnapshot[];
  nextGame: GameState;
}

export interface PeashooterTriggerEvent {
  eventId: string;
  effect: 'peashooter';
  actorColor: PieceColor;
  target: Square;
  removedPiece: Piece;
  nextGame: GameState;
}

export interface GreatWallTriggerEvent {
  eventId: string;
  effect: 'great_wall';
  actorColor: PieceColor;
  wallRows: number[];
  nextGame: GameState;
}

export interface PeterOneTriggerEvent {
  eventId: string;
  effect: 'peter_one';
  actorColor: PieceColor;
  nextGame: GameState;
}

export interface DiamondTriggerEvent {
  eventId: string;
  effect: 'diamond';
  actorColor: PieceColor;
  nextGame: GameState;
}

export interface ChatGptLaserTriggerEvent {
  eventId: string;
  effect: 'chatgpt_laser';
  actorColor: PieceColor; // bot color
  destroyed: DestroyedSnapshot[];
  nextGame: GameState;
}

export type EffectTriggerEvent =
  | GenghisTriggerEvent
  | OldGodTriggerEvent
  | MolluskTriggerEvent
  | PeashooterTriggerEvent
  | GreatWallTriggerEvent
  | PeterOneTriggerEvent
  | DiamondTriggerEvent
  | ChatGptLaserTriggerEvent;
