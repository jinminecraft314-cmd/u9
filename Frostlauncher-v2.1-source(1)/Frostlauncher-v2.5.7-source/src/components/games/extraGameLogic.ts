export type BotLevel = 'easy' | 'normal' | 'hard';

/* =========================================================================
 * 1. GOMOKU (五目並べ) - 13x13 board
 * ========================================================================= */
export const GOMOKU_SIZE = 13;
export type GomokuCell = 0 | 1 | 2;

export function createInitialGomoku(): GomokuCell[] {
  return new Array<GomokuCell>(GOMOKU_SIZE * GOMOKU_SIZE).fill(0);
}

const GOMOKU_AXES: ReadonlyArray<readonly [number, number]> = [
  [0, 1],
  [1, 0],
  [1, 1],
  [1, -1],
];

export function checkGomokuWin(board: GomokuCell[]): { winner: 1 | 2; line: number[] } | null {
  const N = GOMOKU_SIZE;
  for (let r = 0; r < N; r++) {
    for (let c = 0; c < N; c++) {
      const p = board[r * N + c];
      if (p === 0) continue;
      for (const [dr, dc] of GOMOKU_AXES) {
        const line = [r * N + c];
        for (let k = 1; k < 5; k++) {
          const nr = r + dr * k;
          const nc = c + dc * k;
          if (nr < 0 || nr >= N || nc < 0 || nc >= N) break;
          if (board[nr * N + nc] !== p) break;
          line.push(nr * N + nc);
        }
        if (line.length === 5) return { winner: p, line };
      }
    }
  }
  return null;
}

function evalGomokuLine(board: GomokuCell[], idx: number, player: 1 | 2): number {
  const N = GOMOKU_SIZE;
  const r0 = Math.floor(idx / N);
  const c0 = idx % N;
  let total = 0;
  for (const [dr, dc] of GOMOKU_AXES) {
    let count = 1;
    let openEnds = 0;
    for (const dir of [-1, 1]) {
      let r = r0 + dr * dir;
      let c = c0 + dc * dir;
      while (r >= 0 && r < N && c >= 0 && c < N && board[r * N + c] === player) {
        count++;
        r += dr * dir;
        c += dc * dir;
      }
      if (r >= 0 && r < N && c >= 0 && c < N && board[r * N + c] === 0) openEnds++;
    }
    if (count >= 5) total += 100000;
    else if (count === 4 && openEnds === 2) total += 12000;
    else if (count === 4 && openEnds === 1) total += 2500;
    else if (count === 3 && openEnds === 2) total += 1800;
    else if (count === 3 && openEnds === 1) total += 250;
    else if (count === 2 && openEnds === 2) total += 120;
    else if (count === 2 && openEnds === 1) total += 20;
  }
  return total;
}

export function pickGomokuBotMove(board: GomokuCell[], player: 1 | 2, level: BotLevel): number | null {
  const N = GOMOKU_SIZE;
  const opp: 1 | 2 = player === 1 ? 2 : 1;
  const empties: number[] = [];
  for (let i = 0; i < board.length; i++) {
    if (board[i] === 0) empties.push(i);
  }
  if (empties.length === 0) return null;

  // Center on empty board
  if (empties.length === board.length) return Math.floor(N / 2) * N + Math.floor(N / 2);

  // Restrict candidates near existing stones
  const candidates = empties.filter((idx) => {
    const r = Math.floor(idx / N);
    const c = idx % N;
    for (let dr = -2; dr <= 2; dr++) {
      for (let dc = -2; dc <= 2; dc++) {
        const nr = r + dr;
        const nc = c + dc;
        if (nr >= 0 && nr < N && nc >= 0 && nc < N && board[nr * N + nc] !== 0) return true;
      }
    }
    return false;
  });
  const pool = candidates.length > 0 ? candidates : empties;

  if (level === 'easy') {
    // Still block immediate wins 40% of time, else random neighbor
    for (const idx of pool) {
      if (evalGomokuLine(board, idx, player) >= 100000) return idx;
    }
    return pool[Math.floor(Math.random() * pool.length)];
  }

  let best = pool[0];
  let bestScore = -Infinity;
  const center = (N - 1) / 2;
  const defWeight = level === 'hard' ? 1.08 : 0.92;

  for (const idx of pool) {
    const r = Math.floor(idx / N);
    const c = idx % N;
    const atk = evalGomokuLine(board, idx, player);
    const def = evalGomokuLine(board, idx, opp);
    const centerBonus = Math.max(0, 12 - (Math.abs(r - center) + Math.abs(c - center)));
    const score = atk + def * defWeight + centerBonus;
    if (score > bestScore) {
      bestScore = score;
      best = idx;
    }
  }
  return best;
}

/* =========================================================================
 * 2. CONNECT FOUR (コネクト4 / 四目並べ) - 7 cols x 6 rows
 * ========================================================================= */
export const C4_COLS = 7;
export const C4_ROWS = 6;
export type C4Cell = 0 | 1 | 2;

export function createInitialConnect4(): C4Cell[] {
  return new Array<C4Cell>(C4_COLS * C4_ROWS).fill(0);
}

export function getC4DropIndex(board: C4Cell[], col: number): number {
  if (col < 0 || col >= C4_COLS) return -1;
  for (let r = C4_ROWS - 1; r >= 0; r--) {
    const idx = r * C4_COLS + col;
    if (board[idx] === 0) return idx;
  }
  return -1;
}

export function checkConnect4Win(board: C4Cell[]): { winner: 1 | 2; line: number[] } | null {
  for (let r = 0; r < C4_ROWS; r++) {
    for (let c = 0; c < C4_COLS; c++) {
      const p = board[r * C4_COLS + c];
      if (p === 0) continue;
      for (const [dr, dc] of GOMOKU_AXES) {
        const line = [r * C4_COLS + c];
        for (let k = 1; k < 4; k++) {
          const nr = r + dr * k;
          const nc = c + dc * k;
          if (nr < 0 || nr >= C4_ROWS || nc < 0 || nc >= C4_COLS) break;
          if (board[nr * C4_COLS + nc] !== p) break;
          line.push(nr * C4_COLS + nc);
        }
        if (line.length === 4) return { winner: p, line };
      }
    }
  }
  return null;
}

function scoreC4Window(cells: C4Cell[], player: 1 | 2): number {
  const opp: 1 | 2 = player === 1 ? 2 : 1;
  let me = 0;
  let them = 0;
  let empty = 0;
  for (const v of cells) {
    if (v === player) me++;
    else if (v === opp) them++;
    else empty++;
  }
  if (me === 4) return 10000;
  if (me === 3 && empty === 1) return 60;
  if (me === 2 && empty === 2) return 10;
  if (them === 3 && empty === 1) return -80;
  if (them === 4) return -10000;
  return 0;
}

function evalConnect4(board: C4Cell[], player: 1 | 2): number {
  let score = 0;
  for (let r = 0; r < C4_ROWS; r++) {
    if (board[r * C4_COLS + 3] === player) score += 6;
  }
  for (let r = 0; r < C4_ROWS; r++) {
    for (let c = 0; c < C4_COLS; c++) {
      for (const [dr, dc] of GOMOKU_AXES) {
        const endR = r + dr * 3;
        const endC = c + dc * 3;
        if (endR < 0 || endR >= C4_ROWS || endC < 0 || endC >= C4_COLS) continue;
        score += scoreC4Window(
          [
            board[r * C4_COLS + c],
            board[(r + dr) * C4_COLS + (c + dc)],
            board[(r + dr * 2) * C4_COLS + (c + dc * 2)],
            board[endR * C4_COLS + endC],
          ],
          player
        );
      }
    }
  }
  return score;
}

export function pickConnect4BotCol(board: C4Cell[], player: 1 | 2, level: BotLevel): number | null {
  const validCols: number[] = [];
  for (let c = 0; c < C4_COLS; c++) {
    if (getC4DropIndex(board, c) !== -1) validCols.push(c);
  }
  if (validCols.length === 0) return null;
  if (level === 'easy') return validCols[Math.floor(Math.random() * validCols.length)];

  const opp: 1 | 2 = player === 1 ? 2 : 1;
  // Immediate win check
  for (const c of validCols) {
    const idx = getC4DropIndex(board, c);
    const next = [...board];
    next[idx] = player;
    if (checkConnect4Win(next)?.winner === player) return c;
  }
  // Immediate block check
  for (const c of validCols) {
    const idx = getC4DropIndex(board, c);
    const next = [...board];
    next[idx] = opp;
    if (checkConnect4Win(next)?.winner === opp) return c;
  }

  let bestCol = validCols[0];
  let bestScore = -Infinity;
  for (const c of validCols) {
    const idx = getC4DropIndex(board, c);
    const next = [...board];
    next[idx] = player;
    let score = evalConnect4(next, player) - Math.abs(c - 3) * 2;
    if (level === 'hard') {
      // One-ply adversarial lookahead
      let worstReply = 0;
      for (let oc = 0; oc < C4_COLS; oc++) {
        const oi = getC4DropIndex(next, oc);
        if (oi === -1) continue;
        const reply = [...next];
        reply[oi] = opp;
        if (checkConnect4Win(reply)?.winner === opp) {
          worstReply = -50000;
          break;
        }
        worstReply = Math.min(worstReply, evalConnect4(reply, player));
      }
      score = worstReply;
    }
    if (score > bestScore) {
      bestScore = score;
      bestCol = c;
    }
  }
  return bestCol;
}

/* =========================================================================
 * 3. CHECKERS (チェッカー / ドラフツ) - 8x8 board
 * 0 = empty, 1 = P1 man (moves up), 2 = P2 man (moves down), 3 = P1 king, 4 = P2 king
 * ========================================================================= */
export type CheckerCell = 0 | 1 | 2 | 3 | 4;

export interface CheckerMove {
  from: number;
  to: number;
  capture?: number;
}

export function createInitialCheckers(): CheckerCell[] {
  const b = new Array<CheckerCell>(64).fill(0);
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      if ((r + c) % 2 === 1) {
        if (r < 3) b[r * 8 + c] = 2;
        else if (r > 4) b[r * 8 + c] = 1;
      }
    }
  }
  return b;
}

export function checkerOwner(v: CheckerCell): 0 | 1 | 2 {
  if (v === 1 || v === 3) return 1;
  if (v === 2 || v === 4) return 2;
  return 0;
}

export function isCheckerKing(v: CheckerCell): boolean {
  return v === 3 || v === 4;
}

export function getCheckerMovesForPiece(board: CheckerCell[], idx: number): CheckerMove[] {
  const v = board[idx];
  const owner = checkerOwner(v);
  if (!owner) return [];
  const opp: 1 | 2 = owner === 1 ? 2 : 1;
  const r = Math.floor(idx / 8);
  const c = idx % 8;
  const dirs = isCheckerKing(v)
    ? [-1, 1]
    : owner === 1
    ? [-1]
    : [1];

  const moves: CheckerMove[] = [];
  for (const dr of dirs) {
    for (const dc of [-1, 1]) {
      const nr = r + dr;
      const nc = c + dc;
      if (nr < 0 || nr >= 8 || nc < 0 || nc >= 8) continue;
      const nIdx = nr * 8 + nc;
      if (board[nIdx] === 0) {
        moves.push({ from: idx, to: nIdx });
      } else if (checkerOwner(board[nIdx]) === opp) {
        const jr = nr + dr;
        const jc = nc + dc;
        if (jr >= 0 && jr < 8 && jc >= 0 && jc < 8 && board[jr * 8 + jc] === 0) {
          moves.push({ from: idx, to: jr * 8 + jc, capture: nIdx });
        }
      }
    }
  }
  return moves;
}

export function getAllCheckerMoves(board: CheckerCell[], player: 1 | 2): CheckerMove[] {
  const all: CheckerMove[] = [];
  for (let i = 0; i < 64; i++) {
    if (checkerOwner(board[i]) === player) {
      all.push(...getCheckerMovesForPiece(board, i));
    }
  }
  const caps = all.filter((m) => typeof m.capture === 'number');
  return caps.length > 0 ? caps : all;
}

export function applyCheckerMove(
  board: CheckerCell[],
  move: CheckerMove
): { board: CheckerCell[]; promoted: boolean; canMultiCapture: boolean } {
  const next = [...board];
  let piece = next[move.from];
  const owner = checkerOwner(piece);
  next[move.from] = 0;
  if (typeof move.capture === 'number') {
    next[move.capture] = 0;
  }
  const toRow = Math.floor(move.to / 8);
  let promoted = false;
  if (piece === 1 && toRow === 0) {
    piece = 3;
    promoted = true;
  } else if (piece === 2 && toRow === 7) {
    piece = 4;
    promoted = true;
  }
  next[move.to] = piece;
  const followCaps =
    typeof move.capture === 'number' && !promoted && owner
      ? getCheckerMovesForPiece(next, move.to).filter((m) => typeof m.capture === 'number')
      : [];
  return { board: next, promoted, canMultiCapture: followCaps.length > 0 };
}

export function pickCheckerBotMove(
  board: CheckerCell[],
  player: 1 | 2,
  level: BotLevel,
  forcedPiece?: number | null
): CheckerMove | null {
  const moves =
    typeof forcedPiece === 'number'
      ? getCheckerMovesForPiece(board, forcedPiece).filter((m) => typeof m.capture === 'number')
      : getAllCheckerMoves(board, player);
  if (moves.length === 0) return null;
  if (level === 'easy') return moves[Math.floor(Math.random() * moves.length)];

  let best = moves[0];
  let bestScore = -Infinity;
  const opp: 1 | 2 = player === 1 ? 2 : 1;

  for (const m of moves) {
    const res = applyCheckerMove(board, m);
    let score = (m.capture !== undefined ? 18 : 0) + (res.promoted ? 25 : 0) + (res.canMultiCapture ? 15 : 0);
    const toRow = Math.floor(m.to / 8);
    score += player === 2 ? toRow * 1.2 : (7 - toRow) * 1.2;
    if (level === 'hard') {
      const oppMoves = getAllCheckerMoves(res.board, opp);
      if (oppMoves.some((om) => om.capture !== undefined)) score -= 22;
      if (m.to % 8 === 0 || m.to % 8 === 7) score += 3;
    }
    score += Math.random() * 1.5;
    if (score > bestScore) {
      bestScore = score;
      best = m;
    }
  }
  return best;
}

/* =========================================================================
 * 4. DOTS & BOXES (ドット＆ボックス) - 4x4 boxes (5x5 dots)
 * Edges keyed as "h-r-c" (r: 0..4, c: 0..3) and "v-r-c" (r: 0..3, c: 0..4)
 * ========================================================================= */
export const DB_BOXES = 4;

export interface DbState {
  edges: Record<string, 1 | 2>;
  owners: Array<0 | 1 | 2>; // 16 boxes
}

export function createInitialDb(): DbState {
  return {
    edges: {},
    owners: new Array<0 | 1 | 2>(DB_BOXES * DB_BOXES).fill(0),
  };
}

export function getAllDbEdges(): string[] {
  const keys: string[] = [];
  for (let r = 0; r <= DB_BOXES; r++) {
    for (let c = 0; c < DB_BOXES; c++) keys.push(`h-${r}-${c}`);
  }
  for (let r = 0; r < DB_BOXES; r++) {
    for (let c = 0; c <= DB_BOXES; c++) keys.push(`v-${r}-${c}`);
  }
  return keys;
}

function boxEdgeCount(edges: Record<string, 1 | 2>, r: number, c: number): number {
  let n = 0;
  if (edges[`h-${r}-${c}`]) n++;
  if (edges[`h-${r + 1}-${c}`]) n++;
  if (edges[`v-${r}-${c}`]) n++;
  if (edges[`v-${r}-${c + 1}`]) n++;
  return n;
}

export function applyDbEdge(
  state: DbState,
  edgeKey: string,
  player: 1 | 2
): { state: DbState; completed: number; nextPlayer: 1 | 2; gameOver: boolean } {
  if (state.edges[edgeKey]) {
    return { state, completed: 0, nextPlayer: player, gameOver: false };
  }
  const nextEdges: Record<string, 1 | 2> = { ...state.edges, [edgeKey]: player };
  const nextOwners = [...state.owners];
  let completed = 0;
  for (let r = 0; r < DB_BOXES; r++) {
    for (let c = 0; c < DB_BOXES; c++) {
      const bi = r * DB_BOXES + c;
      if (nextOwners[bi] === 0 && boxEdgeCount(nextEdges, r, c) === 4) {
        nextOwners[bi] = player;
        completed++;
      }
    }
  }
  const gameOver = nextOwners.every((v) => v !== 0);
  const nextPlayer: 1 | 2 = gameOver ? player : completed > 0 ? player : player === 1 ? 2 : 1;
  return {
    state: { edges: nextEdges, owners: nextOwners },
    completed,
    nextPlayer,
    gameOver,
  };
}

export function pickDbBotEdge(state: DbState, level: BotLevel): string | null {
  const open = getAllDbEdges().filter((k) => !state.edges[k]);
  if (open.length === 0) return null;
  if (level === 'easy') return open[Math.floor(Math.random() * open.length)];

  // 1. Take any edge that completes a box
  for (const k of open) {
    const res = applyDbEdge(state, k, 2);
    if (res.completed > 0) return k;
  }
  // 2. Prefer safe edges that don't leave a box with 3 sides
  const safe = open.filter((k) => {
    const nextEdges = { ...state.edges, [k]: 2 as const };
    for (let r = 0; r < DB_BOXES; r++) {
      for (let c = 0; c < DB_BOXES; c++) {
        if (state.owners[r * DB_BOXES + c] === 0 && boxEdgeCount(nextEdges, r, c) === 3) {
          return false;
        }
      }
    }
    return true;
  });
  if (safe.length > 0) return safe[Math.floor(Math.random() * safe.length)];
  return open[Math.floor(Math.random() * open.length)];
}
