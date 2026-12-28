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
  special?:
    | 'genghis'
    | 'old_god'
    | 'mollusk'
    | 'peter_one'
    | 'diamond'
    | 'peashooter'
    | 'great_wall'
    | 'chatgpt_laser';
  brilliant?: boolean;
  timestamp: number;
}

export type DebutId =
  | 'genghis'
  | 'old_god'
  | 'mollusk'
  | 'peter_one'
  | 'diamond'
  | 'peashooter'
  | 'great_wall';

export interface PeterOneState {
  realKingPawnId: string;
  fakeKingId: string | null;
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
  | 'old_god_victory'
  | 'mollusk_victory'
  | 'chatgpt_laser_victory';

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
  molluskUsed: boolean;
  usedDebuts: {
    w: DebutId[];
    b: DebutId[];
  };
  diamondActive: {
    w: boolean;
    b: boolean;
  };
  brilliantCount: {
    w: number;
    b: number;
  };
  peterOne: {
    w: PeterOneState | null;
    b: PeterOneState | null;
  };
  lastFakeKingCapture: number | null;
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
    molluskUsed: false,
    usedDebuts: { w: [], b: [] },
    diamondActive: { w: false, b: false },
    brilliantCount: { w: 0, b: 0 },
    peterOne: { w: null, b: null },
    lastFakeKingCapture: null,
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
  let capturedId: string | undefined;

  const isEnPassant =
    movingPiece.type === 'p' &&
    state.enPassant !== null &&
    to.row === state.enPassant.row &&
    to.col === state.enPassant.col &&
    !nextBoard[to.row][to.col];

  if (isEnPassant) {
    capturedType = 'p';
    capturedId = nextBoard[from.row][to.col]?.id;
    nextBoard[from.row][to.col] = null;
  } else if (nextBoard[to.row][to.col]) {
    capturedType = nextBoard[to.row][to.col]!.type;
    capturedId = nextBoard[to.row][to.col]!.id;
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

  const enemy = oppositeColor(movingPiece.color);
  const nextPeterOne = {
    w: state.peterOne.w ? { ...state.peterOne.w } : null,
    b: state.peterOne.b ? { ...state.peterOne.b } : null,
  };
  let nextLastFakeCapture: number | null = null;
  let realKingCaptured = false;

  const enemyPeter = nextPeterOne[enemy];
  if (enemyPeter && capturedId) {
    if (capturedId === enemyPeter.fakeKingId) {
      enemyPeter.fakeKingId = null;
      nextLastFakeCapture = Date.now();
    } else if (capturedId === enemyPeter.realKingPawnId) {
      realKingCaptured = true;
    }
  }

  const isBrilliant = Boolean(state.diamondActive[movingPiece.color]);
  const nextBrilliantCount = {
    w: state.brilliantCount.w + (isBrilliant && movingPiece.color === 'w' ? 1 : 0),
    b: state.brilliantCount.b + (isBrilliant && movingPiece.color === 'b' ? 1 : 0),
  };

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
    molluskUsed: state.molluskUsed,
    usedDebuts: { w: [...state.usedDebuts.w], b: [...state.usedDebuts.b] },
    diamondActive: { ...state.diamondActive },
    brilliantCount: nextBrilliantCount,
    peterOne: nextPeterOne,
    lastFakeKingCapture: nextLastFakeCapture,
  };

  const enemyInCheck = isKingInCheck(nextBoard, nextTurn);
  const enemyHasMoves = hasAnyLegalMove(tempState, nextTurn);

  let status: GameStatus = 'playing';
  let winner: PieceColor | null = null;
  let winReason: string | null = null;
  let inCheckColor: PieceColor | null = null;

  if (realKingCaptured) {
    status = 'checkmate';
    winner = movingPiece.color;
    winReason = 'Настоящий король Петра I повержен!';
  } else if (enemyInCheck) {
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
        notation: isBrilliant ? `${notation}!!` : notation,
        brilliant: isBrilliant || undefined,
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

const PIECE_VALUES: Record<PieceType, number> = {
  p: 1,
  n: 3,
  b: 3,
  r: 5,
  q: 9,
  k: 100,
};

/**
 * Returns all piece types of `byColor` currently attacking `target` (ignoring pins for fast threat check).
 */
export function getAttackersOfSquare(
  board: (Piece | null)[][],
  target: Square,
  byColor: PieceColor
): PieceType[] {
  const attackers: PieceType[] = [];
  const { row: tr, col: tc } = target;

  // Pawns
  const pawnDir = byColor === 'w' ? 1 : -1;
  const pr = tr + pawnDir;
  for (const dc of [-1, 1]) {
    if (inBounds(pr, tc + dc)) {
      const p = board[pr][tc + dc];
      if (p && p.color === byColor && p.type === 'p') attackers.push('p');
    }
  }

  // Knights
  const knightOffsets = [
    [-2, -1], [-2, 1], [-1, -2], [-1, 2],
    [1, -2], [1, 2], [2, -1], [2, 1],
  ];
  for (const [dr, dc] of knightOffsets) {
    const nr = tr + dr;
    const nc = tc + dc;
    if (inBounds(nr, nc)) {
      const p = board[nr][nc];
      if (p && p.color === byColor && p.type === 'n') attackers.push('n');
    }
  }

  // King
  for (let dr = -1; dr <= 1; dr++) {
    for (let dc = -1; dc <= 1; dc++) {
      if (dr === 0 && dc === 0) continue;
      const nr = tr + dr;
      const nc = tc + dc;
      if (inBounds(nr, nc)) {
        const p = board[nr][nc];
        if (p && p.color === byColor && p.type === 'k') attackers.push('k');
      }
    }
  }

  // Orthogonal rays
  const orthoDirs = [[-1, 0], [1, 0], [0, -1], [0, 1]];
  for (const [dr, dc] of orthoDirs) {
    let nr = tr + dr;
    let nc = tc + dc;
    while (inBounds(nr, nc)) {
      const p = board[nr][nc];
      if (p) {
        if (p.color === byColor && (p.type === 'r' || p.type === 'q')) {
          attackers.push(p.type);
        }
        break;
      }
      nr += dr;
      nc += dc;
    }
  }

  // Diagonal rays
  const diagDirs = [[-1, -1], [-1, 1], [1, -1], [1, 1]];
  for (const [dr, dc] of diagDirs) {
    let nr = tr + dr;
    let nc = tc + dc;
    while (inBounds(nr, nc)) {
      const p = board[nr][nc];
      if (p) {
        if (p.color === byColor && (p.type === 'b' || p.type === 'q')) {
          attackers.push(p.type);
        }
        break;
      }
      nr += dr;
      nc += dc;
    }
  }

  return attackers;
}

/**
 * Checks if a player just made an absurdly bad blunder (e.g., hanging the Queen for free,
 * moving the Queen straight into a pawn/minor/rook capture without fair trade, or leaving
 * the Queen / Rook hanging for free).
 */
export function isTerribleBlunder(
  prevState: GameState,
  nextState: GameState,
  from: Square,
  to: Square,
  playerColor: PieceColor
): boolean {
  if (nextState.status !== 'playing' && nextState.status !== 'check') return false;

  const movedPiece = prevState.board[from.row]?.[from.col];
  if (!movedPiece || movedPiece.color !== playerColor) return false;

  const capturedPiece = prevState.board[to.row]?.[to.col];
  const capturedVal = capturedPiece ? PIECE_VALUES[capturedPiece.type] : 0;
  const enemy = oppositeColor(playerColor);

  // Check if moved piece is immediately blundered (Queen or Rook)
  const attackersAfter = getAttackersOfSquare(nextState.board, to, enemy);
  if (attackersAfter.length > 0) {
    const defendersAfter = getAttackersOfSquare(nextState.board, to, playerColor);
    const minAttackerVal = Math.min(...attackersAfter.map((t) => PIECE_VALUES[t]));

    // Hanging Queen: moved Queen to attacked square where it's undefended OR attacked by weaker piece
    if (movedPiece.type === 'q' && capturedVal < 9) {
      if (defendersAfter.length === 0 || minAttackerVal < 9) {
        return true;
      }
    }

    // Blatant free Rook blunder (moved Rook to attacked square undefended or attacked by pawn/minor without trading equal)
    if (movedPiece.type === 'r' && capturedVal < 5) {
      if (defendersAfter.length === 0 || minAttackerVal < 5) {
        return true;
      }
    }
  }

  // Also detect leaving an existing Queen blatantly en prise after moving something else
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const p = nextState.board[r][c];
      if (!p || p.color !== playerColor || p.type !== 'q') continue;
      if (r === to.row && c === to.col) continue;
      const sq = { row: r, col: c };
      const atk = getAttackersOfSquare(nextState.board, sq, enemy);
      if (atk.length === 0) continue;
      const def = getAttackersOfSquare(nextState.board, sq, playerColor);
      const minAtk = Math.min(...atk.map((t) => PIECE_VALUES[t]));
      // Queen was left hanging AND wasn't already traded for an enemy queen
      if (capturedVal < 9 && (def.length === 0 || minAtk < 9)) {
        return true;
      }
    }
  }

  return false;
}

/**
 * Simple, responsive chess AI for ChatGPT: prioritizes checkmates, captures,
 * safe squares, center control, and piece development.
 */
export function pickBotMove(
  state: GameState,
  botColor: PieceColor
): { from: Square; to: Square; promotion?: PieceType } | null {
  if (state.status !== 'playing' && state.status !== 'check') return null;
  if (state.turn !== botColor) return null;

  const enemy = oppositeColor(botColor);
  const candidates: {
    from: Square;
    to: Square;
    promotion?: PieceType;
    score: number;
  }[] = [];

  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const piece = state.board[r][c];
      if (!piece || piece.color !== botColor) continue;
      const from = { row: r, col: c };
      const legal = getLegalMovesForSquare(state, from);
      for (const to of legal) {
        const promo: PieceType | undefined = isPromotionMove(state, from, to) ? 'q' : undefined;
        const next = applyMove(state, from, to, promo ?? 'q');
        if (!next) continue;

        let score = 0;
        if (next.status === 'checkmate' && next.winner === botColor) {
          score += 10000;
        } else if (next.status === 'check') {
          score += 1.4;
        }

        const victim = state.board[to.row][to.col];
        if (victim) {
          score += PIECE_VALUES[victim.type] * 10 - PIECE_VALUES[piece.type] * 0.4;
        } else if (piece.type === 'p' && to.col !== from.col) {
          // En passant capture
          score += 9.5;
        }

        if (promo === 'q') {
          score += 80;
        }

        // Penalize walking into an unprotected attack or weaker attacker
        const atk = getAttackersOfSquare(next.board, to, enemy);
        if (atk.length > 0) {
          const def = getAttackersOfSquare(next.board, to, botColor);
          const minAtk = Math.min(...atk.map((t) => PIECE_VALUES[t]));
          const myVal = PIECE_VALUES[promo ?? piece.type];
          if (def.length === 0) {
            score -= myVal * 9;
          } else if (minAtk < myVal) {
            score -= (myVal - minAtk) * 8;
          }
        }

        // Mild center control + opening development bonus
        const centerDist = Math.abs(to.row - 3.5) + Math.abs(to.col - 3.5);
        score += (7 - centerDist) * 0.25;
        if ((piece.type === 'n' || piece.type === 'b') && (from.row === 0 || from.row === 7)) {
          score += 0.9;
        }

        // Slight randomness for natural play
        score += Math.random() * 0.35;

        candidates.push({ from, to, promotion: promo, score });
      }
    }
  }

  if (candidates.length === 0) return null;
  candidates.sort((a, b) => b.score - a.score);
  return {
    from: candidates[0].from,
    to: candidates[0].to,
    promotion: candidates[0].promotion,
  };
}

/**
 * ChatGPT Blunder Punishment: vaporizes ALL of the player's pieces in one laser blast!
 */
export function applyChatGptLaserGambit(
  state: GameState,
  botColor: PieceColor
): { nextState: GameState; destroyed: DestroyedSnapshot[] } {
  const nextBoard = cloneBoard(state.board);
  const destroyed: DestroyedSnapshot[] = [];
  const victimColor = oppositeColor(botColor);

  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const p = nextBoard[r][c];
      if (p && p.color === victimColor) {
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
    nextCaptured[victimColor].push(item.piece.type);
  }

  return {
    nextState: {
      ...state,
      board: nextBoard,
      captured: nextCaptured,
      inCheckColor: null,
      status: 'chatgpt_laser_victory',
      winner: botColor,
      winReason: 'ТА ПОШОЛ ТЫ НАХУЙ ПЬЯНЫЙ МАГНУС!',
      history: [
        ...state.history,
        {
          from: { row: 0, col: 0 },
          to: { row: 0, col: 0 },
          piece: 'k',
          color: botColor,
          notation: 'Лазер ChatGPT',
          special: 'chatgpt_laser',
          timestamp: Date.now(),
        },
      ],
    },
    destroyed,
  };
}

/**
 * Mollusk Debut: summons the black cat «малюск» who kicks every opponent piece off the board!
 */
export function applyMolluskGambit(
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
      status: 'mollusk_victory',
      winner: hostColor,
      winReason: 'Дебют малюска · я че пьяный?',
      molluskUsed: true,
      history: [
        ...state.history,
        {
          from: { row: 0, col: 0 },
          to: { row: 0, col: 0 },
          piece: 'k',
          color: hostColor,
          notation: 'Дебют малюска',
          special: 'mollusk',
          timestamp: Date.now(),
        },
      ],
    },
    destroyed,
  };
}

/**
 * Peter I Gambit: player's current King becomes a fake decoy, and a random pawn of theirs
 * secretly becomes the REAL King (only visible to the activating player!).
 */
export function applyPeterOneGambit(
  state: GameState,
  color: PieceColor
): { nextState: GameState; realKingPawnSquare: Square } | null {
  const pawns: { sq: Square; piece: Piece }[] = [];
  let kingPiece: Piece | null = null;

  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const p = state.board[r][c];
      if (!p || p.color !== color) continue;
      if (p.type === 'p') pawns.push({ sq: { row: r, col: c }, piece: p });
      if (p.type === 'k') kingPiece = p;
    }
  }

  if (pawns.length === 0 || !kingPiece) return null;

  const chosen = pawns[Math.floor(Math.random() * pawns.length)];
  const nextUsed = {
    w: [...state.usedDebuts.w],
    b: [...state.usedDebuts.b],
  };
  if (!nextUsed[color].includes('peter_one')) {
    nextUsed[color].push('peter_one');
  }

  return {
    nextState: {
      ...state,
      usedDebuts: nextUsed,
      peterOne: {
        ...state.peterOne,
        [color]: {
          realKingPawnId: chosen.piece.id,
          fakeKingId: kingPiece.id,
        },
      },
      history: [
        ...state.history,
        {
          from: { row: 0, col: 0 },
          to: { row: 0, col: 0 },
          piece: 'k',
          color,
          notation: 'Дебют Петра 1',
          special: 'peter_one',
          timestamp: Date.now(),
        },
      ],
    },
    realKingPawnSquare: chosen.sq,
  };
}

/**
 * Diamond Gambit: from now on EVERY move by `color` is officially a Brilliant move (!!).
 */
export function applyDiamondGambit(state: GameState, color: PieceColor): GameState {
  const nextUsed = {
    w: [...state.usedDebuts.w],
    b: [...state.usedDebuts.b],
  };
  if (!nextUsed[color].includes('diamond')) {
    nextUsed[color].push('diamond');
  }

  // Upgrade the player's most recent normal move immediately too, if any, for instant gratification
  let bonus = 0;
  const nextHistory = state.history.map((m, idx) => {
    const isLastByColor =
      idx === state.history.length - 1 && m.color === color && !m.special && !m.brilliant;
    if (isLastByColor) {
      bonus = 1;
      return {
        ...m,
        brilliant: true,
        notation: m.notation.endsWith('!!') ? m.notation : `${m.notation}!!`,
      };
    }
    return m;
  });

  return {
    ...state,
    usedDebuts: nextUsed,
    diamondActive: {
      ...state.diamondActive,
      [color]: true,
    },
    brilliantCount: {
      w: state.brilliantCount.w + (color === 'w' ? bonus : 0),
      b: state.brilliantCount.b + (color === 'b' ? bonus : 0),
    },
    history: [
      ...nextHistory,
      {
        from: { row: 0, col: 0 },
        to: { row: 0, col: 0 },
        piece: 'p',
        color,
        notation: 'Бриллиантовый гамбит',
        special: 'diamond',
        brilliant: true,
        timestamp: Date.now(),
      },
    ],
  };
}

/**
 * Peashooter Gambit: eliminates one chosen opponent piece (cannot target King or Queen).
 */
export function applyPeashooterGambit(
  state: GameState,
  color: PieceColor,
  target: Square
): { nextState: GameState; removedPiece: Piece } | null {
  if (!inBounds(target.row, target.col)) return null;
  const occupant = state.board[target.row][target.col];
  if (!occupant) return null;
  const enemy = oppositeColor(color);
  if (occupant.color !== enemy) return null;
  if (occupant.type === 'k' || occupant.type === 'q') return null;

  const nextBoard = cloneBoard(state.board);
  nextBoard[target.row][target.col] = null;

  const nextCaptured = {
    w: [...state.captured.w],
    b: [...state.captured.b],
  };
  nextCaptured[enemy].push(occupant.type);

  const nextUsed = {
    w: [...state.usedDebuts.w],
    b: [...state.usedDebuts.b],
  };
  if (!nextUsed[color].includes('peashooter')) {
    nextUsed[color].push('peashooter');
  }

  const nextPeterOne = {
    w: state.peterOne.w ? { ...state.peterOne.w } : null,
    b: state.peterOne.b ? { ...state.peterOne.b } : null,
  };
  const realKingHit = Boolean(
    nextPeterOne[enemy] && nextPeterOne[enemy]!.realKingPawnId === occupant.id
  );

  const tempState: GameState = {
    ...state,
    board: nextBoard,
    captured: nextCaptured,
    usedDebuts: nextUsed,
    peterOne: nextPeterOne,
    history: [
      ...state.history,
      {
        from: target,
        to: target,
        piece: occupant.type,
        color,
        captured: occupant.type,
        notation: `Горохострел → ${squareToAlgebraic(target)}`,
        special: 'peashooter',
        timestamp: Date.now(),
      },
    ],
  };

  let status: GameStatus = 'playing';
  let winner: PieceColor | null = null;
  let winReason: string | null = null;
  let inCheckColor: PieceColor | null = null;

  if (realKingHit) {
    status = 'checkmate';
    winner = color;
    winReason = 'Горохострел поразил настоящего короля!';
  } else {
    const turnInCheck = isKingInCheck(nextBoard, tempState.turn);
    const other = oppositeColor(tempState.turn);
    if (turnInCheck) {
      inCheckColor = tempState.turn;
      if (!hasAnyLegalMove(tempState, tempState.turn)) {
        status = 'checkmate';
        winner = other;
        winReason = 'Мат';
      } else {
        status = 'check';
      }
    } else if (isKingInCheck(nextBoard, other)) {
      inCheckColor = other;
      status = 'check';
    }
  }

  return {
    nextState: {
      ...tempState,
      status,
      winner,
      winReason,
      inCheckColor,
    },
    removedPiece: occupant,
  };
}

/**
 * Great Wall of China Debut:
 * - 1st rank: Queens with King in the middle (col 4)
 * - 2nd rank: Solid wall of Rooks
 * - 3rd rank: Horde of Knights
 */
export function applyGreatWallGambit(
  state: GameState,
  color: PieceColor
): { nextState: GameState; wallRows: number[] } {
  const nextBoard = cloneBoard(state.board);
  const rank1 = color === 'w' ? 7 : 0;
  const rank2 = color === 'w' ? 6 : 1;
  const rank3 = color === 'w' ? 5 : 2;
  const enemy = oppositeColor(color);
  const stamp = Date.now();

  const canOverwrite = (r: number, c: number) => {
    const p = nextBoard[r][c];
    // Never overwrite an enemy King
    if (p && p.color === enemy && p.type === 'k') return false;
    return true;
  };

  // Rank 1: Queens + King centered at col 4
  for (let c = 0; c < 8; c++) {
    if (!canOverwrite(rank1, c)) continue;
    const type: PieceType = c === 4 ? 'k' : 'q';
    nextBoard[rank1][c] = {
      type,
      color,
      id: `${color}_wall1_${type}_${c}_${stamp}`,
    };
  }

  // Rank 2: Solid wall of Rooks
  for (let c = 0; c < 8; c++) {
    if (!canOverwrite(rank2, c)) continue;
    nextBoard[rank2][c] = {
      type: 'r',
      color,
      id: `${color}_wall2_r_${c}_${stamp}`,
    };
  }

  // Rank 3: Line of Knights
  for (let c = 0; c < 8; c++) {
    if (!canOverwrite(rank3, c)) continue;
    nextBoard[rank3][c] = {
      type: 'n',
      color,
      id: `${color}_wall3_n_${c}_${stamp}`,
    };
  }

  // Ensure activating player has a king if col 4 had been blocked by enemy king
  if (!findKing(nextBoard, color)) {
    nextBoard[rank1][3] = { type: 'k', color, id: `${color}_wall1_k_fb_${stamp}` };
  }

  const nextCastling: CastlingRights = { ...state.castling };
  if (color === 'w') {
    nextCastling.wK = false;
    nextCastling.wQ = false;
  } else {
    nextCastling.bK = false;
    nextCastling.bQ = false;
  }

  const nextUsed = {
    w: [...state.usedDebuts.w],
    b: [...state.usedDebuts.b],
  };
  if (!nextUsed[color].includes('great_wall')) {
    nextUsed[color].push('great_wall');
  }

  const tempState: GameState = {
    ...state,
    board: nextBoard,
    castling: nextCastling,
    enPassant: null,
    usedDebuts: nextUsed,
    peterOne: {
      ...state.peterOne,
      [color]: null,
    },
    history: [
      ...state.history,
      {
        from: { row: rank1, col: 4 },
        to: { row: rank1, col: 4 },
        piece: 'r',
        color,
        notation: 'Китайская стена',
        special: 'great_wall',
        timestamp: stamp,
      },
    ],
  };

  let status: GameStatus = 'playing';
  let winner: PieceColor | null = null;
  let winReason: string | null = null;
  let inCheckColor: PieceColor | null = null;

  const sideToMoveInCheck = isKingInCheck(nextBoard, tempState.turn);
  const other = oppositeColor(tempState.turn);
  if (sideToMoveInCheck) {
    inCheckColor = tempState.turn;
    if (!hasAnyLegalMove(tempState, tempState.turn)) {
      status = 'checkmate';
      winner = other;
      winReason = 'Мат Китайской стеной';
    } else {
      status = 'check';
    }
  } else if (isKingInCheck(nextBoard, other)) {
    inCheckColor = other;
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
    wallRows: [rank1, rank2, rank3],
  };
}

/**
 * Evaluates a position heuristically for the Cheater Debut best-move assistant.
 */
function evaluateBoardFor(board: (Piece | null)[][], color: PieceColor): number {
  let score = 0;
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const p = board[r][c];
      if (!p) continue;
      const val = PIECE_VALUES[p.type];
      const centerBonus = (3.5 - Math.abs(r - 3.5)) * 0.08 + (3.5 - Math.abs(c - 3.5)) * 0.08;
      const signed = val + (p.type === 'k' ? 0 : centerBonus);
      score += p.color === color ? signed : -signed;
    }
  }
  return score;
}

/**
 * Depth-2 tactical best-move finder used by the host-only «Дебют читера».
 */
export function findBestMove(
  state: GameState,
  color: PieceColor
): { from: Square; to: Square; promotion?: PieceType; notation: string } | null {
  if (state.status !== 'playing' && state.status !== 'check') return null;
  if (state.turn !== color) return null;

  const enemy = oppositeColor(color);
  let bestScore = -Infinity;
  let best: { from: Square; to: Square; promotion?: PieceType; notation: string } | null = null;

  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const piece = state.board[r][c];
      if (!piece || piece.color !== color) continue;
      const from = { row: r, col: c };
      const legal = getLegalMovesForSquare(state, from);
      for (const to of legal) {
        const promo: PieceType | undefined = isPromotionMove(state, from, to) ? 'q' : undefined;
        const after = applyMove(state, from, to, promo ?? 'q');
        if (!after) continue;

        let score = 0;
        if (after.status === 'checkmate' && after.winner === color) {
          score = 100000;
        } else {
          const reply = pickBotMove(after, enemy);
          if (reply) {
            const afterReply = applyMove(after, reply.from, reply.to, reply.promotion ?? 'q');
            score = afterReply
              ? evaluateBoardFor(afterReply.board, color)
              : evaluateBoardFor(after.board, color);
          } else {
            score = evaluateBoardFor(after.board, color);
          }
          if (after.status === 'check') score += 0.25;
        }

        if (score > bestScore) {
          bestScore = score;
          const last = after.history[after.history.length - 1];
          best = {
            from,
            to,
            promotion: promo,
            notation: last ? last.notation : `${squareToAlgebraic(from)}→${squareToAlgebraic(to)}`,
          };
        }
      }
    }
  }

  return best;
}


