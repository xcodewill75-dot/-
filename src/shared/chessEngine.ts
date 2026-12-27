export type PieceColor = 'w' | 'b';
export type PieceType = 'p' | 'n' | 'b' | 'r' | 'q' | 'k';

export interface Piece {
  type: PieceType;
  color: PieceColor;
  id: string;
}

export interface Square {
  row: number; // 0 = rank 8 (top for White), 7 = rank 1 (bottom for White)
  col: number; // 0 = file a, 7 = file h
}

export interface MoveRecord {
  from: Square;
  to: Square;
  piece: PieceType;
  color: PieceColor;
  captured?: PieceType;
  promotion?: PieceType;
  notation: string;
  special?: 'genghis' | 'old_god';
  timestamp: number;
}

export interface CastlingRights {
  wK: boolean;
  wQ: boolean;
  bK: boolean;
  bQ: boolean;
}

export type GameStatus =
  | 'playing'
  | 'check'
  | 'checkmate'
  | 'stalemate'
  | 'draw'
  | 'resigned'
  | 'old_god_victory';

export interface GameState {
  board: (Piece | null)[][];
  turn: PieceColor;
  castling: CastlingRights;
  enPassant: Square | null;
  halfMoveClock: number;
  fullMoveNumber: number;
  history: MoveRecord[];
  captured: {
    w: PieceType[]; // white pieces lost (captured by black)
    b: PieceType[]; // black pieces lost (captured by white)
  };
  lastMove: { from: Square; to: Square } | null;
  status: GameStatus;
  winner: PieceColor | null;
  winReason: string | null;
  inCheckColor: PieceColor | null;
  genghisUsed: boolean;
  oldGodUsed: boolean;
}

export interface TransformationSnapshot {
  square: Square;
  previousPiece: Piece;
  newPiece: Piece;
}

export interface DestroyedSnapshot {
  square: Square;
  piece: Piece;
}

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];

export function squareToAlgebraic(sq: Square): string {
  return `${FILES[sq.col]}${8 - sq.row}`;
}

export function oppositeColor(color: PieceColor): PieceColor {
  return color === 'w' ? 'b' : 'w';
}

export function inBounds(row: number, col: number): boolean {
  return row >= 0 && row < 8 && col >= 0 && col < 8;
}

export function cloneBoard(board: (Piece | null)[][]): (Piece | null)[][] {
  return board.map((row) => row.map((cell) => (cell ? { ...cell } : null)));
}

export function createInitialGameState(): GameState {
  const board: (Piece | null)[][] = Array.from({ length: 8 }, () => Array(8).fill(null));
  const backRank: PieceType[] = ['r', 'n', 'b', 'q', 'k', 'b', 'n', 'r'];

  for (let c = 0; c < 8; c++) {
    board[0][c] = { type: backRank[c], color: 'b', id: `b_${backRank[c]}_${c}` };
    board[1][c] = { type: 'p', color: 'b', id: `b_p_${c}` };
    board[6][c] = { type: 'p', color: 'w', id: `w_p_${c}` };
    board[7][c] = { type: backRank[c], color: 'w', id: `w_${backRank[c]}_${c}` };
  }

  return {
    board,
    turn: 'w',
    castling: { wK: true, wQ: true, bK: true, bQ: true },
    enPassant: null,
    halfMoveClock: 0,
    fullMoveNumber: 1,
    history: [],
    captured: { w: [], b: [] },
    lastMove: null,
    status: 'playing',
    winner: null,
    winReason: null,
    inCheckColor: null,
    genghisUsed: false,
    oldGodUsed: false,
  };
}

export function findKing(board: (Piece | null)[][], color: PieceColor): Square | null {
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const p = board[r][c];
      if (p && p.color === color && p.type === 'k') {
        return { row: r, col: c };
      }
    }
  }
  return null;
}

export function isSquareAttacked(
  board: (Piece | null)[][],
  target: Square,
  byColor: PieceColor
): boolean {
  const { row: tr, col: tc } = target;

  // Pawn attacks
  const pawnDir = byColor === 'w' ? 1 : -1;
  const pr = tr + pawnDir;
  if (inBounds(pr, tc - 1)) {
    const p = board[pr][tc - 1];
    if (p && p.color === byColor && p.type === 'p') return true;
  }
  if (inBounds(pr, tc + 1)) {
    const p = board[pr][tc + 1];
    if (p && p.color === byColor && p.type === 'p') return true;
  }

  // Knight attacks
  const knightOffsets = [
    [-2, -1], [-2, 1], [-1, -2], [-1, 2],
    [1, -2], [1, 2], [2, -1], [2, 1],
  ];
  for (const [dr, dc] of knightOffsets) {
    const nr = tr + dr;
    const nc = tc + dc;
    if (inBounds(nr, nc)) {
      const p = board[nr][nc];
      if (p && p.color === byColor && p.type === 'n') return true;
    }
  }

  // King attacks
  for (let dr = -1; dr <= 1; dr++) {
    for (let dc = -1; dc <= 1; dc++) {
      if (dr === 0 && dc === 0) continue;
      const nr = tr + dr;
      const nc = tc + dc;
      if (inBounds(nr, nc)) {
        const p = board[nr][nc];
        if (p && p.color === byColor && p.type === 'k') return true;
      }
    }
  }

  // Orthogonal rays (Rook / Queen)
  const orthoDirs = [[-1, 0], [1, 0], [0, -1], [0, 1]];
  for (const [dr, dc] of orthoDirs) {
    let nr = tr + dr;
    let nc = tc + dc;
    while (inBounds(nr, nc)) {
      const p = board[nr][nc];
      if (p) {
        if (p.color === byColor && (p.type === 'r' || p.type === 'q')) return true;
        break;
      }
      nr += dr;
      nc += dc;
    }
  }

  // Diagonal rays (Bishop / Queen)
  const diagDirs = [[-1, -1], [-1, 1], [1, -1], [1, 1]];
  for (const [dr, dc] of diagDirs) {
    let nr = tr + dr;
    let nc = tc + dc;
    while (inBounds(nr, nc)) {
      const p = board[nr][nc];
      if (p) {
        if (p.color === byColor && (p.type === 'b' || p.type === 'q')) return true;
        break;
      }
      nr += dr;
      nc += dc;
    }
  }

  return false;
}

export function isKingInCheck(board: (Piece | null)[][], color: PieceColor): boolean {
  const king = findKing(board, color);
  if (!king) return false;
  return isSquareAttacked(board, king, oppositeColor(color));
}

function getPseudoLegalTargets(
  state: GameState,
  from: Square
): Square[] {
  const piece = state.board[from.row][from.col];
  if (!piece) return [];

  const targets: Square[] = [];
  const { row, col } = from;
  const enemy = oppositeColor(piece.color);

  if (piece.type === 'p') {
    const dir = piece.color === 'w' ? -1 : 1;
    const startRow = piece.color === 'w' ? 6 : 1;

    // Forward 1
    if (inBounds(row + dir, col) && !state.board[row + dir][col]) {
      targets.push({ row: row + dir, col });
      // Forward 2
      if (row === startRow && inBounds(row + dir * 2, col) && !state.board[row + dir * 2][col]) {
        targets.push({ row: row + dir * 2, col });
      }
    }

    // Diagonal captures + en passant
    for (const dc of [-1, 1]) {
      const nr = row + dir;
      const nc = col + dc;
      if (!inBounds(nr, nc)) continue;
      const occupant = state.board[nr][nc];
      if (occupant && occupant.color === enemy) {
        targets.push({ row: nr, col: nc });
      } else if (state.enPassant && state.enPassant.row === nr && state.enPassant.col === nc) {
        targets.push({ row: nr, col: nc });
      }
    }
  } else if (piece.type === 'n') {
    const offsets = [
      [-2, -1], [-2, 1], [-1, -2], [-1, 2],
      [1, -2], [1, 2], [2, -1], [2, 1],
    ];
    for (const [dr, dc] of offsets) {
      const nr = row + dr;
      const nc = col + dc;
      if (!inBounds(nr, nc)) continue;
      const occ = state.board[nr][nc];
      if (!occ || occ.color === enemy) {
        targets.push({ row: nr, col: nc });
      }
    }
  } else if (piece.type === 'b' || piece.type === 'r' || piece.type === 'q') {
    const dirs: [number, number][] = [];
    if (piece.type === 'b' || piece.type === 'q') {
      dirs.push([-1, -1], [-1, 1], [1, -1], [1, 1]);
    }
    if (piece.type === 'r' || piece.type === 'q') {
      dirs.push([-1, 0], [1, 0], [0, -1], [0, 1]);
    }
    for (const [dr, dc] of dirs) {
      let nr = row + dr;
      let nc = col + dc;
      while (inBounds(nr, nc)) {
        const occ = state.board[nr][nc];
        if (!occ) {
          targets.push({ row: nr, col: nc });
        } else {
          if (occ.color === enemy) {
            targets.push({ row: nr, col: nc });
          }
          break;
        }
        nr += dr;
        nc += dc;
      }
    }
  } else if (piece.type === 'k') {
    for (let dr = -1; dr <= 1; dr++) {
      for (let dc = -1; dc <= 1; dc++) {
        if (dr === 0 && dc === 0) continue;
        const nr = row + dr;
        const nc = col + dc;
        if (!inBounds(nr, nc)) continue;
        const occ = state.board[nr][nc];
        if (!occ || occ.color === enemy) {
          targets.push({ row: nr, col: nc });
        }
      }
    }

    // Castling
    if (!isKingInCheck(state.board, piece.color)) {
      const homeRow = piece.color === 'w' ? 7 : 0;
      if (row === homeRow && col === 4) {
        const canK = piece.color === 'w' ? state.castling.wK : state.castling.bK;
        const canQ = piece.color === 'w' ? state.castling.wQ : state.castling.bQ;
        const rookK = state.board[homeRow][7];
        const rookQ = state.board[homeRow][0];

        if (
          canK &&
          rookK &&
          rookK.type === 'r' &&
          rookK.color === piece.color &&
          !state.board[homeRow][5] &&
          !state.board[homeRow][6] &&
          !isSquareAttacked(state.board, { row: homeRow, col: 5 }, enemy) &&
          !isSquareAttacked(state.board, { row: homeRow, col: 6 }, enemy)
        ) {
          targets.push({ row: homeRow, col: 6 });
        }

        if (
          canQ &&
          rookQ &&
          rookQ.type === 'r' &&
          rookQ.color === piece.color &&
          !state.board[homeRow][1] &&
          !state.board[homeRow][2] &&
          !state.board[homeRow][3] &&
          !isSquareAttacked(state.board, { row: homeRow, col: 3 }, enemy) &&
          !isSquareAttacked(state.board, { row: homeRow, col: 2 }, enemy)
        ) {
          targets.push({ row: homeRow, col: 2 });
        }
      }
    }
  }

  return targets;
}

function simulateMove(board: (Piece | null)[][], from: Square, to: Square, enPassant: Square | null): (Piece | null)[][] {
  const next = cloneBoard(board);
  const piece = next[from.row][from.col];
  if (!piece) return next;

  // En passant capture
  if (piece.type === 'p' && enPassant && to.row === enPassant.row && to.col === enPassant.col && !next[to.row][to.col]) {
    next[from.row][to.col] = null;
  }

  next[to.row][to.col] = piece;
  next[from.row][from.col] = null;

  // Castling rook move
  if (piece.type === 'k' && Math.abs(to.col - from.col) === 2) {
    const r = from.row;
    if (to.col === 6) {
      next[r][5] = next[r][7];
      next[r][7] = null;
    } else if (to.col === 2) {
      next[r][3] = next[r][0];
      next[r][0] = null;
    }
  }

  return next;
}

export function getLegalMovesForSquare(state: GameState, from: Square): Square[] {
  if (state.status !== 'playing' && state.status !== 'check') return [];
  const piece = state.board[from.row][from.col];
  if (!piece || piece.color !== state.turn) return [];

  const pseudo = getPseudoLegalTargets(state, from);
  return pseudo.filter((to) => {
    const simulated = simulateMove(state.board, from, to, state.enPassant);
    return !isKingInCheck(simulated, piece.color);
  });
}

export function hasAnyLegalMove(state: GameState, color: PieceColor): boolean {
  const probeState: GameState = { ...state, turn: color, status: 'playing' };
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const p = state.board[r][c];
      if (p && p.color === color) {
        if (getLegalMovesForSquare(probeState, { row: r, col: c }).length > 0) {
          return true;
        }
      }
    }
  }
  return false;
}

function buildNotation(
  piece: Piece,
  from: Square,
  to: Square,
  captured: PieceType | undefined,
  isCastleK: boolean,
  isCastleQ: boolean,
  promotion: PieceType | undefined,
  givesCheck: boolean,
  givesMate: boolean
): string {
  const suffix = givesMate ? '#' : givesCheck ? '+' : '';
  if (isCastleK) return `O-O${suffix}`;
  if (isCastleQ) return `O-O-O${suffix}`;

  const pieceMap: Record<PieceType, string> = {
    p: '',
    n: 'К',
    b: 'С',
    r: 'Л',
    q: 'Ф',
    k: 'Кр',
  };

  if (piece.type === 'p') {
    const promo = promotion ? `=${pieceMap[promotion] || promotion.toUpperCase()}` : '';
    if (captured) {
      return `${FILES[from.col]}x${squareToAlgebraic(to)}${promo}${suffix}`;
    }
    return `${squareToAlgebraic(to)}${promo}${suffix}`;
  }

  const cap = captured ? 'x' : '';
  return `${pieceMap[piece.type]}${cap}${squareToAlgebraic(to)}${suffix}`;
}

export function isPromotionMove(state: GameState, from: Square, to: Square): boolean {
  const piece = state.board[from.row]?.[from.col];
  if (!piece || piece.type !== 'p') return false;
  return (piece.color === 'w' && to.row === 0) || (piece.color === 'b' && to.row === 7);
}

export function applyMove(
  state: GameState,
  from: Square,
  to: Square,
  promotion: PieceType = 'q'
): GameState | null {
  if (state.status !== 'playing' && state.status !== 'check') return null;
  if (!inBounds(from.row, from.col) || !inBounds(to.row, to.col)) return null;

  const piece = state.board[from.row][from.col];
  if (!piece || piece.color !== state.turn) return null;

  const legal = getLegalMovesForSquare(state, from);
  if (!legal.some((sq) => sq.row === to.row && sq.col === to.col)) {
    return null;
  }

  const nextBoard = cloneBoard(state.board);
  const movingPiece = nextBoard[from.row][from.col]!;
  let capturedType: PieceType | undefined;

  const isEnPassant =
    movingPiece.type === 'p' &&
    state.enPassant !== null &&
    to.row === state.enPassant.row &&
    to.col === state.enPassant.col &&
    !nextBoard[to.row][to.col];

  if (isEnPassant) {
    capturedType = 'p';
    nextBoard[from.row][to.col] = null;
  } else if (nextBoard[to.row][to.col]) {
    capturedType = nextBoard[to.row][to.col]!.type;
  }

  let appliedPromo: PieceType | undefined;
  const isPromo =
    movingPiece.type === 'p' &&
    ((movingPiece.color === 'w' && to.row === 0) || (movingPiece.color === 'b' && to.row === 7));

  const validPromos: PieceType[] = ['q', 'r', 'b', 'n'];
  if (isPromo) {
    appliedPromo = validPromos.includes(promotion) ? promotion : 'q';
  }

  nextBoard[to.row][to.col] = {
    ...movingPiece,
    type: appliedPromo ?? movingPiece.type,
  };
  nextBoard[from.row][from.col] = null;

  let isCastleK = false;
  let isCastleQ = false;
  if (movingPiece.type === 'k' && Math.abs(to.col - from.col) === 2) {
    if (to.col === 6) {
      isCastleK = true;
      nextBoard[from.row][5] = nextBoard[from.row][7];
      nextBoard[from.row][7] = null;
    } else if (to.col === 2) {
      isCastleQ = true;
      nextBoard[from.row][3] = nextBoard[from.row][0];
      nextBoard[from.row][0] = null;
    }
  }

  // Update castling rights
  const nextCastling: CastlingRights = { ...state.castling };
  if (movingPiece.type === 'k') {
    if (movingPiece.color === 'w') {
      nextCastling.wK = false;
      nextCastling.wQ = false;
    } else {
      nextCastling.bK = false;
      nextCastling.bQ = false;
    }
  }
  if (from.row === 7 && from.col === 0) nextCastling.wQ = false;
  if (from.row === 7 && from.col === 7) nextCastling.wK = false;
  if (from.row === 0 && from.col === 0) nextCastling.bQ = false;
  if (from.row === 0 && from.col === 7) nextCastling.bK = false;
  if (to.row === 7 && to.col === 0) nextCastling.wQ = false;
  if (to.row === 7 && to.col === 7) nextCastling.wK = false;
  if (to.row === 0 && to.col === 0) nextCastling.bQ = false;
  if (to.row === 0 && to.col === 7) nextCastling.bK = false;

  // Next en passant target
  let nextEnPassant: Square | null = null;
  if (movingPiece.type === 'p' && Math.abs(to.row - from.row) === 2) {
    nextEnPassant = { row: (from.row + to.row) / 2, col: from.col };
  }

  const nextCaptured = {
    w: [...state.captured.w],
    b: [...state.captured.b],
  };
  if (capturedType) {
    const enemy = oppositeColor(movingPiece.color);
    nextCaptured[enemy].push(capturedType);
  }

  const nextTurn = oppositeColor(state.turn);
  const nextHalfMove = movingPiece.type === 'p' || capturedType ? 0 : state.halfMoveClock + 1;
  const nextFullMove = state.turn === 'b' ? state.fullMoveNumber + 1 : state.fullMoveNumber;

  const tempState: GameState = {
    board: nextBoard,
    turn: nextTurn,
    castling: nextCastling,
    enPassant: nextEnPassant,
    halfMoveClock: nextHalfMove,
    fullMoveNumber: nextFullMove,
    history: state.history,
    captured: nextCaptured,
    lastMove: { from, to },
    status: 'playing',
    winner: null,
    winReason: null,
    inCheckColor: null,
    genghisUsed: state.genghisUsed,
    oldGodUsed: state.oldGodUsed,
  };

  const enemyInCheck = isKingInCheck(nextBoard, nextTurn);
  const enemyHasMoves = hasAnyLegalMove(tempState, nextTurn);

  let status: GameStatus = 'playing';
  let winner: PieceColor | null = null;
  let winReason: string | null = null;
  let inCheckColor: PieceColor | null = null;

  if (enemyInCheck) {
    inCheckColor = nextTurn;
    if (!enemyHasMoves) {
      status = 'checkmate';
      winner = movingPiece.color;
      winReason = 'Мат';
    } else {
      status = 'check';
    }
  } else if (!enemyHasMoves) {
    status = 'stalemate';
    winReason = 'Пат';
  } else if (nextHalfMove >= 100) {
    status = 'draw';
    winReason = 'Правило 50 ходов';
  }

  const notation = buildNotation(
    movingPiece,
    from,
    to,
    capturedType,
    isCastleK,
    isCastleQ,
    appliedPromo,
    enemyInCheck,
    status === 'checkmate'
  );

  return {
    ...tempState,
    status,
    winner,
    winReason,
    inCheckColor,
    history: [
      ...state.history,
      {
        from,
        to,
        piece: movingPiece.type,
        color: movingPiece.color,
        captured: capturedType,
        promotion: appliedPromo,
        notation,
        timestamp: Date.now(),
      },
    ],
  };
}

/**
 * Genghis Khan Gambit: every non-king piece of `color` runs away and is replaced by a knight!
 */
export function applyGenghisKhanGambit(
  state: GameState,
  color: PieceColor
): { nextState: GameState; transformed: TransformationSnapshot[] } {
  const nextBoard = cloneBoard(state.board);
  const transformed: TransformationSnapshot[] = [];

  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const p = nextBoard[r][c];
      if (p && p.color === color && p.type !== 'k') {
        const newPiece: Piece = {
          type: 'n',
          color,
          id: `${color}_khan_${r}_${c}_${Date.now()}`,
        };
        transformed.push({
          square: { row: r, col: c },
          previousPiece: { ...p },
          newPiece,
        });
        nextBoard[r][c] = newPiece;
      }
    }
  }

  const nextCastling: CastlingRights = { ...state.castling };
  if (color === 'w') {
    nextCastling.wK = false;
    nextCastling.wQ = false;
  } else {
    nextCastling.bK = false;
    nextCastling.bQ = false;
  }

  const tempState: GameState = {
    ...state,
    board: nextBoard,
    castling: nextCastling,
    enPassant: null,
    genghisUsed: true,
    history: [
      ...state.history,
      {
        from: { row: 0, col: 0 },
        to: { row: 0, col: 0 },
        piece: 'n',
        color,
        notation: 'Дебют Чингисхана',
        special: 'genghis',
        timestamp: Date.now(),
      },
    ],
  };

  // Re-evaluate check status for the side to move
  const sideToMoveInCheck = isKingInCheck(nextBoard, tempState.turn);
  const otherSide = oppositeColor(tempState.turn);
  const sideHasMoves = hasAnyLegalMove(tempState, tempState.turn);

  let status: GameStatus = 'playing';
  let winner: PieceColor | null = null;
  let winReason: string | null = null;
  let inCheckColor: PieceColor | null = null;

  if (sideToMoveInCheck) {
    inCheckColor = tempState.turn;
    if (!sideHasMoves) {
      status = 'checkmate';
      winner = otherSide;
      winReason = 'Мат конницей Чингисхана';
    } else {
      status = 'check';
    }
  } else if (isKingInCheck(nextBoard, otherSide)) {
    inCheckColor = otherSide;
    status = 'check';
  }

  return {
    nextState: {
      ...tempState,
      status,
      winner,
      winReason,
      inCheckColor,
    },
    transformed,
  };
}

/**
 * Old God Gambit: destroys every single opponent piece and awards immediate victory to `hostColor`.
 */
export function applyOldGodGambit(
  state: GameState,
  hostColor: PieceColor
): { nextState: GameState; destroyed: DestroyedSnapshot[] } {
  const nextBoard = cloneBoard(state.board);
  const destroyed: DestroyedSnapshot[] = [];
  const enemy = oppositeColor(hostColor);

  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const p = nextBoard[r][c];
      if (p && p.color === enemy) {
        destroyed.push({
          square: { row: r, col: c },
          piece: { ...p },
        });
        nextBoard[r][c] = null;
      }
    }
  }

  const nextCaptured = {
    w: [...state.captured.w],
    b: [...state.captured.b],
  };
  for (const item of destroyed) {
    nextCaptured[enemy].push(item.piece.type);
  }

  return {
    nextState: {
      ...state,
      board: nextBoard,
      captured: nextCaptured,
      inCheckColor: null,
      status: 'old_god_victory',
      winner: hostColor,
      winReason: 'Дебют старого бога',
      oldGodUsed: true,
      history: [
        ...state.history,
        {
          from: { row: 0, col: 0 },
          to: { row: 0, col: 0 },
          piece: 'k',
          color: hostColor,
          notation: 'Дебют старого бога',
          special: 'old_god',
          timestamp: Date.now(),
        },
      ],
    },
    destroyed,
  };
}

export function getMaterialScore(board: (Piece | null)[][]): { w: number; b: number; diff: number } {
  const vals: Record<PieceType, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
  let w = 0;
  let b = 0;
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const p = board[r][c];
      if (!p) continue;
      if (p.color === 'w') w += vals[p.type];
      else b += vals[p.type];
    }
  }
  return { w, b, diff: w - b };
}
