import React, { useEffect, useState } from 'react';
import { Dices, RotateCcw } from 'lucide-react';
import { playGameSound } from './gameSound';

/* ============================================================================
 * 1. 5五将棋 (Minishogi 5x5) — Real Promotion & Drops
 * ========================================================================== */
type SType = 'K' | 'R' | 'B' | 'G' | 'S' | 'P';
interface SPiece {
  side: 1 | 2; // 1=Player (bottom), 2=Enemy (top)
  type: SType;
  promoted: boolean;
}

const SHOGI_KANJI: Record<SType, string> = { K: '玉', R: '飛', B: '角', G: '金', S: '銀', P: '歩' };
const SHOGI_PROMO: Record<SType, string> = { K: '玉', R: '龍', B: '馬', G: '金', S: '全', P: 'と' };

function create5x5Shogi(): Array<SPiece | null> {
  const b: Array<SPiece | null> = Array(25).fill(null);
  // Top (Side 2): R B S G K  (right to left in real 55shogi)
  b[0] = { side: 2, type: 'R', promoted: false };
  b[1] = { side: 2, type: 'B', promoted: false };
  b[2] = { side: 2, type: 'S', promoted: false };
  b[3] = { side: 2, type: 'G', promoted: false };
  b[4] = { side: 2, type: 'K', promoted: false };
  b[9] = { side: 2, type: 'P', promoted: false };
  // Bottom (Side 1)
  b[15] = { side: 1, type: 'P', promoted: false };
  b[20] = { side: 1, type: 'K', promoted: false };
  b[21] = { side: 1, type: 'G', promoted: false };
  b[22] = { side: 1, type: 'S', promoted: false };
  b[23] = { side: 1, type: 'B', promoted: false };
  b[24] = { side: 1, type: 'R', promoted: false };
  return b;
}

function getShogiMoves(board: Array<SPiece | null>, from: number): number[] {
  const p = board[from];
  if (!p) return [];
  const r = Math.floor(from / 5);
  const c = from % 5;
  const dir = p.side === 1 ? -1 : 1;
  const out: number[] = [];
  const add = (nr: number, nc: number) => {
    if (nr < 0 || nr >= 5 || nc < 0 || nc >= 5) return false;
    const t = board[nr * 5 + nc];
    if (t && t.side === p.side) return false;
    out.push(nr * 5 + nc);
    return !t;
  };
  const slide = (dr: number, dc: number) => {
    let nr = r + dr;
    let nc = c + dc;
    while (add(nr, nc)) {
      nr += dr;
      nc += dc;
    }
  };
  const goldSteps = [[dir, -1], [dir, 0], [dir, 1], [0, -1], [0, 1], [-dir, 0]];
  if (p.type === 'K') {
    for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) if (dr || dc) add(r + dr, c + dc);
  } else if (p.type === 'G' || (p.promoted && (p.type === 'S' || p.type === 'P'))) {
    goldSteps.forEach(([dr, dc]) => add(r + dr, c + dc));
  } else if (p.type === 'S') {
    [[dir, -1], [dir, 0], [dir, 1], [-dir, -1], [-dir, 1]].forEach(([dr, dc]) => add(r + dr, c + dc));
  } else if (p.type === 'P') {
    add(r + dir, c);
  } else if (p.type === 'R') {
    slide(-1, 0); slide(1, 0); slide(0, -1); slide(0, 1);
    if (p.promoted) { add(r - 1, c - 1); add(r - 1, c + 1); add(r + 1, c - 1); add(r + 1, c + 1); }
  } else if (p.type === 'B') {
    slide(-1, -1); slide(-1, 1); slide(1, -1); slide(1, 1);
    if (p.promoted) { add(r - 1, c); add(r + 1, c); add(r, c - 1); add(r, c + 1); }
  }
  return out;
}

export const FiveFiveShogiBoard: React.FC<{ mode: 'bot' | 'local' }> = ({ mode }) => {
  const [board, setBoard] = useState<Array<SPiece | null>>(create5x5Shogi);
  const [hands, setHands] = useState<{ 1: SType[]; 2: SType[] }>({ 1: [], 2: [] });
  const [turn, setTurn] = useState<1 | 2>(1);
  const [sel, setSel] = useState<number | null>(null);
  const [dropType, setDropType] = useState<SType | null>(null);
  const [winner, setWinner] = useState<1 | 2 | null>(null);

  const reset = () => {
    setBoard(create5x5Shogi());
    setHands({ 1: [], 2: [] });
    setTurn(1);
    setSel(null);
    setDropType(null);
    setWinner(null);
  };

  const applyMove = (from: number, to: number) => {
    const nb = [...board];
    const p = nb[from];
    if (!p) return;
    const cap = nb[to];
    const nh = { 1: [...hands[1]], 2: [...hands[2]] };
    if (cap) {
      if (cap.type === 'K') {
        nb[to] = p;
        nb[from] = null;
        setBoard(nb);
        setWinner(turn);
        playGameSound(turn === 1 ? 'win' : 'lose');
        return;
      }
      nh[turn].push(cap.type);
    }
    const toRow = Math.floor(to / 5);
    const fromRow = Math.floor(from / 5);
    const inZone = turn === 1 ? toRow === 0 || fromRow === 0 : toRow === 4 || fromRow === 4;
    const promote = inZone && p.type !== 'K' && p.type !== 'G';
    nb[to] = { ...p, promoted: p.promoted || promote };
    nb[from] = null;
    setBoard(nb);
    setHands(nh);
    setSel(null);
    playGameSound(cap ? 'capture' : 'place');
    setTurn(turn === 1 ? 2 : 1);
  };

  const handleCell = (i: number) => {
    if (winner || (mode === 'bot' && turn === 2)) return;
    if (dropType) {
      if (board[i]) return;
      const nb = [...board];
      nb[i] = { side: turn, type: dropType, promoted: false };
      const nh = { 1: [...hands[1]], 2: [...hands[2]] };
      const idx = nh[turn].indexOf(dropType);
      if (idx >= 0) nh[turn].splice(idx, 1);
      setBoard(nb);
      setHands(nh);
      setDropType(null);
      playGameSound('place');
      setTurn(turn === 1 ? 2 : 1);
      return;
    }
    if (sel !== null && getShogiMoves(board, sel).includes(i)) {
      applyMove(sel, i);
      return;
    }
    const p = board[i];
    if (p && p.side === turn) {
      setSel(i);
      playGameSound('click');
    } else setSel(null);
  };

  useEffect(() => {
    if (mode !== 'bot' || turn !== 2 || winner) return;
    const t = setTimeout(() => {
      const moves: Array<{ from: number; to: number; score: number }> = [];
      board.forEach((p, from) => {
        if (!p || p.side !== 2) return;
        getShogiMoves(board, from).forEach((to) => {
          const cap = board[to];
          let score = Math.random() * 5;
          if (cap) score += cap.type === 'K' ? 999 : cap.type === 'R' || cap.type === 'B' ? 60 : 25;
          if (Math.floor(to / 5) === 4) score += 10;
          moves.push({ from, to, score });
        });
      });
      if (!moves.length) { setWinner(1); return; }
      moves.sort((a, b) => b.score - a.score);
      applyMove(moves[0].from, moves[0].to);
    }, 520);
    return () => clearTimeout(t);
  }, [mode, turn, winner, board]);

  const valid = sel !== null ? new Set(getShogiMoves(board, sel)) : new Set<number>();

  return (
    <div className="w-full max-w-xl space-y-3">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-base font-black text-white">5五将棋 (Shogi 5×5)</h3>
          <p className="text-xs text-[#9AA4B4]">
            {winner ? `${winner === 1 ? '先手(あなた)' : '後手'}の勝利！` : `${turn === 1 ? '先手' : '後手'}の番（成り・持ち駒打ち対応）`}
          </p>
        </div>
        <button type="button" onClick={reset} className="h-8 px-3 rounded-lg bg-white/10 text-xs font-bold text-white inline-flex items-center gap-1">
          <RotateCcw className="w-3.5 h-3.5" />リセット
        </button>
      </div>

      {/* Enemy Hand */}
      <div className="flex flex-wrap gap-1 min-h-6 text-[11px] text-rose-200">
        <span className="text-slate-400">後手持ち駒:</span>
        {hands[2].length === 0 ? <span>なし</span> : hands[2].map((t, i) => <span key={i} className="px-1.5 rounded bg-amber-200/20 text-amber-100">{SHOGI_KANJI[t]}</span>)}
      </div>

      <div className="grid grid-cols-5 gap-1.5 p-3.5 rounded-2xl bg-[#c9a165] border-4 border-[#6b4820] shadow-2xl">
        {board.map((p, i) => (
          <button
            key={i}
            type="button"
            onClick={() => handleCell(i)}
            className={`aspect-square rounded-lg flex items-center justify-center border-2 border-[#7c582b]/60 transition-colors ${
              sel === i ? 'bg-amber-300/85 ring-2 ring-white' : valid.has(i) ? 'bg-emerald-400/65' : 'bg-[#ebd09a] hover:bg-[#f2dba9]'
            }`}
          >
            {p && (
              <div
                className={`w-14 h-16 sm:w-[70px] sm:h-[78px] rounded-t-full rounded-b-md bg-[#fff5db] border-2 border-[#7c582b] shadow-md flex items-center justify-center font-black text-2xl sm:text-3xl ${
                  p.side === 2 ? 'rotate-180' : ''
                } ${p.promoted ? 'text-rose-700' : 'text-stone-950'}`}
              >
                {p.promoted ? SHOGI_PROMO[p.type] : SHOGI_KANJI[p.type]}
              </div>
            )}
          </button>
        ))}
      </div>

      {/* Player Hand */}
      <div className="flex flex-wrap items-center gap-1.5 text-xs">
        <span className="text-slate-400 text-[11px]">持ち駒（クリックで打つ）:</span>
        {hands[1].length === 0 ? <span className="text-slate-500 text-[11px]">なし</span> : hands[1].map((t, i) => (
          <button
            key={i}
            type="button"
            onClick={() => { setDropType(dropType === t ? null : t); setSel(null); }}
            className={`px-2 py-1 rounded font-bold border ${
              dropType === t ? 'bg-amber-400 text-black border-white' : 'bg-[#f9eed1] text-stone-900 border-[#8d6833]'
            }`}
          >
            {SHOGI_KANJI[t]}
          </button>
        ))}
      </div>
    </div>
  );
};

/* ============================================================================
 * 2. チェス (8x8 Chess)
 * ========================================================================== */
type CType = 'K' | 'Q' | 'R' | 'B' | 'N' | 'P';
interface CPiece { side: 'w' | 'b'; type: CType; }
const CHESS_GLYPH: Record<'w' | 'b', Record<CType, string>> = {
  w: { K: '♔', Q: '♕', R: '♖', B: '♗', N: '♘', P: '♙' },
  b: { K: '♚', Q: '♛', R: '♜', B: '♝', N: '♞', P: '♟' },
};

function createChessBoard(): Array<CPiece | null> {
  const b: Array<CPiece | null> = Array(64).fill(null);
  const back: CType[] = ['R', 'N', 'B', 'Q', 'K', 'B', 'N', 'R'];
  back.forEach((t, c) => {
    b[c] = { side: 'b', type: t };
    b[8 + c] = { side: 'b', type: 'P' };
    b[48 + c] = { side: 'w', type: 'P' };
    b[56 + c] = { side: 'w', type: t };
  });
  return b;
}

function getChessMoves(b: Array<CPiece | null>, from: number): number[] {
  const p = b[from];
  if (!p) return [];
  const r = Math.floor(from / 8);
  const c = from % 8;
  const out: number[] = [];
  const add = (nr: number, nc: number) => {
    if (nr < 0 || nr >= 8 || nc < 0 || nc >= 8) return false;
    const t = b[nr * 8 + nc];
    if (t && t.side === p.side) return false;
    out.push(nr * 8 + nc);
    return !t;
  };
  const slide = (dr: number, dc: number) => {
    let nr = r + dr, nc = c + dc;
    while (add(nr, nc)) { nr += dr; nc += dc; }
  };
  if (p.type === 'P') {
    const dir = p.side === 'w' ? -1 : 1;
    const start = p.side === 'w' ? 6 : 1;
    if (r + dir >= 0 && r + dir < 8 && !b[(r + dir) * 8 + c]) {
      out.push((r + dir) * 8 + c);
      if (r === start && !b[(r + dir * 2) * 8 + c]) out.push((r + dir * 2) * 8 + c);
    }
    for (const dc of [-1, 1]) {
      const nc = c + dc, nr = r + dir;
      if (nc >= 0 && nc < 8 && nr >= 0 && nr < 8) {
        const t = b[nr * 8 + nc];
        if (t && t.side !== p.side) out.push(nr * 8 + nc);
      }
    }
  } else if (p.type === 'N') {
    [[-2,-1],[-2,1],[-1,-2],[-1,2],[1,-2],[1,2],[2,-1],[2,1]].forEach(([dr,dc]) => add(r+dr, c+dc));
  } else if (p.type === 'K') {
    for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) if (dr || dc) add(r+dr, c+dc);
  } else {
    if (p.type === 'R' || p.type === 'Q') { slide(-1,0); slide(1,0); slide(0,-1); slide(0,1); }
    if (p.type === 'B' || p.type === 'Q') { slide(-1,-1); slide(-1,1); slide(1,-1); slide(1,1); }
  }
  return out;
}

export const ChessBoard: React.FC<{ mode: 'bot' | 'local' }> = ({ mode }) => {
  const [board, setBoard] = useState<Array<CPiece | null>>(createChessBoard);
  const [turn, setTurn] = useState<'w' | 'b'>('w');
  const [sel, setSel] = useState<number | null>(null);
  const [winner, setWinner] = useState<'w' | 'b' | null>(null);

  const reset = () => {
    setBoard(createChessBoard());
    setTurn('w');
    setSel(null);
    setWinner(null);
  };

  const applyMove = (from: number, to: number) => {
    const nb = [...board];
    const p = nb[from];
    if (!p) return;
    const cap = nb[to];
    const toRow = Math.floor(to / 8);
    nb[to] = p.type === 'P' && (toRow === 0 || toRow === 7) ? { ...p, type: 'Q' } : p;
    nb[from] = null;
    setBoard(nb);
    setSel(null);
    if (cap?.type === 'K') {
      setWinner(turn);
      playGameSound(turn === 'w' ? 'win' : 'lose');
      return;
    }
    playGameSound(cap ? 'capture' : 'place');
    setTurn(turn === 'w' ? 'b' : 'w');
  };

  const click = (i: number) => {
    if (winner || (mode === 'bot' && turn === 'b')) return;
    if (sel !== null && getChessMoves(board, sel).includes(i)) {
      applyMove(sel, i);
      return;
    }
    const p = board[i];
    if (p && p.side === turn) { setSel(i); playGameSound('click'); }
    else setSel(null);
  };

  useEffect(() => {
    if (mode !== 'bot' || turn !== 'b' || winner) return;
    const val: Record<CType, number> = { K: 999, Q: 90, R: 50, B: 30, N: 30, P: 10 };
    const t = setTimeout(() => {
      const moves: Array<{ from: number; to: number; score: number }> = [];
      board.forEach((p, from) => {
        if (!p || p.side !== 'b') return;
        getChessMoves(board, from).forEach((to) => {
          const cap = board[to];
          let score = Math.random() * 4;
          if (cap) score += val[cap.type];
          moves.push({ from, to, score });
        });
      });
      if (!moves.length) { setWinner('w'); return; }
      moves.sort((a, b) => b.score - a.score);
      applyMove(moves[0].from, moves[0].to);
    }, 450);
    return () => clearTimeout(t);
  }, [mode, turn, winner, board]);

  const valid = sel !== null ? new Set(getChessMoves(board, sel)) : new Set<number>();

  return (
    <div className="w-full max-w-2xl space-y-3">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-base font-black text-white">チェス (Chess 8×8)</h3>
          <p className="text-xs text-[#9AA4B4]">
            {winner ? `${winner === 'w' ? '白(あなた)' : '黒'}の勝利！` : `${turn === 'w' ? '白' : '黒'}の番`}
          </p>
        </div>
        <button type="button" onClick={reset} className="h-8 px-3 rounded-lg bg-white/10 text-xs font-bold text-white inline-flex items-center gap-1">
          <RotateCcw className="w-3.5 h-3.5" />リセット
        </button>
      </div>
      <div className="grid grid-cols-8 rounded-2xl overflow-hidden border-4 border-[#334155] shadow-2xl">
        {board.map((p, i) => {
          const r = Math.floor(i / 8), c = i % 8;
          const dark = (r + c) % 2 === 1;
          return (
            <button
              key={i}
              type="button"
              onClick={() => click(i)}
              className={`aspect-square flex items-center justify-center text-3xl sm:text-5xl transition-colors relative ${
                sel === i ? 'bg-amber-300 ring-2 ring-inset ring-white' : valid.has(i) ? 'bg-emerald-400/75' : dark ? 'bg-[#5c7c52]' : 'bg-[#eeeed2]'
              }`}
            >
              {valid.has(i) && !p && (
                <span className="w-4 h-4 rounded-full bg-emerald-950/35" />
              )}
              {p && (
                <span
                  className={`w-[82%] h-[82%] rounded-full flex items-center justify-center shadow ${
                    p.side === 'w'
                      ? 'bg-white text-stone-950 border-2 border-stone-700'
                      : 'bg-stone-900 text-white border-2 border-stone-300'
                  }`}
                >
                  <span className="text-2xl sm:text-4xl leading-none">
                    {CHESS_GLYPH[p.side][p.type]}
                  </span>
                </span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
};

/* ============================================================================
 * 3. ハゲタカのえじき (Hol's der Geier) — Simultaneous 1-15 Bidding
 * ========================================================================== */
export const VultureGame: React.FC = () => {
  const [prizeDeck, setPrizeDeck] = useState<number[]>([]);
  const [curPrize, setCurPrize] = useState<number>(0);
  const [pHand, setPHand] = useState<number[]>([]);
  const [bHand, setBHand] = useState<number[]>([]);
  const [pScore, setPScore] = useState(0);
  const [bScore, setBScore] = useState(0);
  const [msg, setMsg] = useState('');

  const init = () => {
    const prizes = [-5, -4, -3, -2, -1, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
    for (let i = prizes.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [prizes[i], prizes[j]] = [prizes[j], prizes[i]];
    }
    setCurPrize(prizes[0]);
    setPrizeDeck(prizes.slice(1));
    setPHand(Array.from({ length: 15 }, (_, i) => i + 1));
    setBHand(Array.from({ length: 15 }, (_, i) => i + 1));
    setPScore(0);
    setBScore(0);
    setMsg('ハゲタカカードを取り合う心理戦！数字が高い方が＋獲得、低い方が－回避。');
  };

  useEffect(() => { init(); }, []);

  const bid = (pVal: number) => {
    if (pHand.length === 0) return;
    // BOT picks proportional card with noise
    const target = curPrize > 0 ? Math.min(15, curPrize + 4) : Math.max(1, 7 + curPrize);
    let bVal = bHand[0];
    for (const c of bHand) if (Math.abs(c - target) < Math.abs(bVal - target)) bVal = c;

    let np = pScore, nb = bScore;
    let res = `あなた:${pVal} vs BOT:${bVal} → `;
    if (pVal === bVal) res += 'バッティング（無効）！';
    else if (curPrize > 0) {
      if (pVal > bVal) { np += curPrize; res += `あなたが +${curPrize} 獲得！`; playGameSound('win'); }
      else { nb += curPrize; res += `BOTが +${curPrize} 獲得`; playGameSound('click'); }
    } else {
      if (pVal < bVal) { np += curPrize; res += `あなたが ${curPrize} を引取…`; playGameSound('lose'); }
      else { nb += curPrize; res += `BOTが ${curPrize} を引取！`; playGameSound('capture'); }
    }
    setPScore(np);
    setBScore(nb);
    setPHand(pHand.filter((x) => x !== pVal));
    setBHand(bHand.filter((x) => x !== bVal));
    if (prizeDeck.length > 0) {
      setCurPrize(prizeDeck[0]);
      setPrizeDeck(prizeDeck.slice(1));
      setMsg(res);
    } else {
      setMsg(`${res} ／ 最終結果: あなた ${np} vs BOT ${nb} (${np > nb ? '勝利！' : np < nb ? '敗北' : '引き分け'})`);
    }
  };

  return (
    <div className="w-full max-w-2xl space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-base font-black text-white">ハゲタカのえじき</h3>
          <p className="text-xs text-[#9AA4B4]">{msg}</p>
        </div>
        <button type="button" onClick={init} className="h-8 px-3 rounded-lg bg-white/10 text-xs font-bold text-white inline-flex items-center gap-1">
          <RotateCcw className="w-3.5 h-3.5" />リセット
        </button>
      </div>
      <div className="rounded-2xl bg-amber-950/40 border border-amber-500/30 p-5 flex flex-col items-center gap-4">
        <div className="flex items-center gap-8 text-sm font-bold">
          <span className="text-sky-300">あなた: {pScore}点</span>
          <div className={`w-20 h-28 rounded-xl border-2 flex flex-col items-center justify-center text-3xl font-black shadow-lg ${
            curPrize > 0 ? 'bg-amber-400 border-amber-200 text-stone-900' : 'bg-rose-700 border-rose-300 text-white'
          }`}>
            <span className="text-[10px]">{curPrize > 0 ? '得点' : '減点'}</span>
            <span>{curPrize > 0 ? `+${curPrize}` : curPrize}</span>
          </div>
          <span className="text-rose-300">BOT: {bScore}点</span>
        </div>
        <div className="flex flex-wrap justify-center gap-1.5">
          {pHand.map((v) => (
            <button
              key={v}
              type="button"
              onClick={() => bid(v)}
              className="w-14 h-[76px] rounded-xl bg-white hover:bg-amber-200 border-2 border-slate-300 text-slate-950 font-black text-xl shadow-md transition-transform hover:-translate-y-1.5"
            >
              {v}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};

/* ============================================================================
 * 4. ニムト (6 nimmt!) — 4-Row Bull-Head Placement Game
 * ========================================================================== */
function bullsOf(n: number): number {
  if (n === 55) return 7;
  if (n % 11 === 0) return 5;
  if (n % 10 === 0) return 3;
  if (n % 5 === 0) return 2;
  return 1;
}

export const NimmitGame: React.FC = () => {
  const [rows, setRows] = useState<number[][]>([]);
  const [pHand, setPHand] = useState<number[]>([]);
  const [bHand, setBHand] = useState<number[]>([]);
  const [pPen, setPPen] = useState(0);
  const [bPen, setBPen] = useState(0);
  const [msg, setMsg] = useState('');

  const init = () => {
    const deck = Array.from({ length: 104 }, (_, i) => i + 1);
    for (let i = deck.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [deck[i], deck[j]] = [deck[j], deck[i]];
    }
    setRows([[deck[0]], [deck[1]], [deck[2]], [deck[3]]]);
    setPHand(deck.slice(4, 14).sort((a, b) => a - b));
    setBHand(deck.slice(14, 24).sort((a, b) => a - b));
    setPPen(0);
    setBPen(0);
    setMsg('出した数字は小さい順に列の右へ並びます。6枚目を置かされると牛(失点)を回収！');
  };

  useEffect(() => { init(); }, []);

  const playCard = (pVal: number) => {
    const bVal = bHand[Math.floor(Math.random() * bHand.length)];
    const nr = rows.map((r) => [...r]);
    let np = pPen, nb = bPen;
    const notes: string[] = [];

    const order: Array<{ who: 'あなた' | 'BOT'; val: number }> = (
      [
        { who: 'あなた', val: pVal },
        { who: 'BOT', val: bVal },
      ] as Array<{ who: 'あなた' | 'BOT'; val: number }>
    ).sort((a, b) => a.val - b.val);

    for (const item of order) {
      let bestRow = -1;
      let bestTail = -1;
      nr.forEach((r, idx) => {
        const tail = r[r.length - 1];
        if (tail < item.val && tail > bestTail) { bestTail = tail; bestRow = idx; }
      });
      if (bestRow === -1) {
        // Take row with fewest bull heads
        let minIdx = 0;
        let minB = Infinity;
        nr.forEach((r, idx) => {
          const sum = r.reduce((s, c) => s + bullsOf(c), 0);
          if (sum < minB) { minB = sum; minIdx = idx; }
        });
        const pen = minB;
        if (item.who === 'あなた') np += pen; else nb += pen;
        nr[minIdx] = [item.val];
        notes.push(`${item.who}(${item.val})が列${minIdx + 1}を引取(+${pen}牛)`);
      } else if (nr[bestRow].length >= 5) {
        const pen = nr[bestRow].reduce((s, c) => s + bullsOf(c), 0);
        if (item.who === 'あなた') np += pen; else nb += pen;
        nr[bestRow] = [item.val];
        notes.push(`${item.who}(${item.val})が6枚目!(+${pen}牛)`);
      } else {
        nr[bestRow].push(item.val);
      }
    }

    setRows(nr);
    setPPen(np);
    setBPen(nb);
    const nextP = pHand.filter((x) => x !== pVal);
    setPHand(nextP);
    setBHand(bHand.filter((x) => x !== bVal));
    playGameSound(notes.length > 0 ? 'capture' : 'place');
    if (nextP.length === 0) {
      setMsg(`終了！失点 あなた:${np} vs BOT:${nb}（${np <= nb ? '勝利！' : '敗北'}）`);
    } else {
      setMsg(notes.length > 0 ? notes.join(' / ') : `あなた:${pVal} BOT:${bVal} が並びました！`);
    }
  };

  return (
    <div className="w-full max-w-2xl space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-base font-black text-white">ニムト (6 nimmt!)</h3>
          <p className="text-xs text-[#9AA4B4]">{msg}</p>
        </div>
        <button type="button" onClick={init} className="h-8 px-3 rounded-lg bg-white/10 text-xs font-bold text-white inline-flex items-center gap-1">
          <RotateCcw className="w-3.5 h-3.5" />リセット
        </button>
      </div>
      <div className="flex justify-between text-xs font-bold">
        <span className="text-sky-300">あなた失点: 🐮 {pPen}</span>
        <span className="text-rose-300">BOT失点: 🐮 {bPen}</span>
      </div>
      <div className="space-y-2 rounded-2xl bg-black/30 border border-white/10 p-3">
        {rows.map((r, ri) => (
          <div key={ri} className="flex items-center gap-2">
            {Array.from({ length: 5 }).map((_, ci) => {
              const v = r[ci];
              return (
                <div
                  key={ci}
                  className={`w-16 h-20 rounded-xl border-2 flex flex-col items-center justify-center font-black ${
                    v !== undefined
                      ? 'bg-white text-stone-950 border-amber-400 shadow'
                      : 'bg-white/5 text-white/30 border-dashed border-white/20'
                  }`}
                >
                  {v !== undefined ? (
                    <>
                      <span className="text-lg">{v}</span>
                      <span className="text-[10px] text-rose-600">{'•'.repeat(Math.min(7, bullsOf(v)))}</span>
                    </>
                  ) : (
                    <span className="text-xs">{ci === 4 ? '×' : ''}</span>
                  )}
                </div>
              );
            })}
          </div>
        ))}
      </div>
      <div className="flex flex-wrap gap-2">
        {pHand.map((v) => (
          <button
            key={v}
            type="button"
            onClick={() => playCard(v)}
            className="w-14 h-20 rounded-xl bg-white hover:bg-amber-200 border-2 border-sky-400 text-stone-950 font-black flex flex-col items-center justify-center shadow hover:-translate-y-1 transition-transform"
          >
            <span className="text-lg">{v}</span>
            <span className="text-[10px] text-rose-600 font-black">🐮{bullsOf(v)}</span>
          </button>
        ))}
      </div>
    </div>
  );
};

/* ============================================================================
 * 5. スカル (Skull) — Bluffing Flower & Skull Coaster Game
 * ========================================================================== */
export const SkullGame: React.FC = () => {
  const [pStack, setPStack] = useState<Array<'F' | 'S'>>([]);
  const [bStack, setBStack] = useState<Array<'F' | 'S'>>([]);
  const [pPool, setPPool] = useState<Array<'F' | 'S'>>(['F', 'F', 'F', 'S']);
  const [bPool, setBPool] = useState<Array<'F' | 'S'>>(['F', 'F', 'F', 'S']);
  const [pScore, setPScore] = useState(0);
  const [bScore, setBScore] = useState(0);
  const [phase, setPhase] = useState<'place' | 'result'>('place');
  const [msg, setMsg] = useState('花🌸かドクロ💀を場に伏せて、ドクロを引かずに花だけめくれ！');

  const newRound = (resetScores = false) => {
    setPStack([]); setBStack([]);
    setPPool(['F', 'F', 'F', 'S']); setBPool(['F', 'F', 'F', 'S']);
    if (resetScores) { setPScore(0); setBScore(0); }
    setPhase('place');
    setMsg('ラウンド開始！コースターを1枚伏せるか、「めくりに挑戦」してください。');
  };

  const place = (kind: 'F' | 'S') => {
    const idx = pPool.indexOf(kind);
    if (idx < 0 || phase !== 'place') return;
    const np = [...pPool]; np.splice(idx, 1);
    setPPool(np); setPStack([...pStack, kind]);
    // BOT also places 1
    if (bPool.length > 0) {
      const bi = Math.floor(Math.random() * bPool.length);
      const nb = [...bPool]; const bk = nb.splice(bi, 1)[0];
      setBPool(nb); setBStack([...bStack, bk]);
    }
    playGameSound('place');
    setMsg(`あなたが${kind === 'F' ? '花' : 'ドクロ'}を伏せました（BOTも1枚伏せました）`);
  };

  const challenge = () => {
    if (bStack.length === 0) return;
    const top = bStack[bStack.length - 1];
    setPhase('result');
    if (top === 'F') {
      const next = pScore + 1;
      setPScore(next);
      playGameSound('win');
      setMsg(next >= 2 ? '🌸 花を引いた！2ポイント達成で完全勝利！' : '🌸 花を引いた！+1ポイント（もう1回で勝利）');
    } else {
      playGameSound('lose');
      setMsg('💀 ドクロを引いてしまった！失敗…');
    }
  };

  return (
    <div className="w-full max-w-xl space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-base font-black text-white">スカル (Skull)</h3>
          <p className="text-xs text-[#9AA4B4]">{msg}</p>
        </div>
        <button type="button" onClick={() => newRound(true)} className="h-8 px-3 rounded-lg bg-white/10 text-xs font-bold text-white inline-flex items-center gap-1">
          <RotateCcw className="w-3.5 h-3.5" />リセット
        </button>
      </div>
      <div className="rounded-2xl bg-purple-950/40 border border-purple-400/30 p-5 flex flex-col items-center gap-4">
        <div className="flex gap-6 text-xs font-bold">
          <span className="text-sky-300">あなた: ★{pScore}/2（山 {pStack.length}枚）</span>
          <span className="text-rose-300">BOT: ★{bScore}/2（山 {bStack.length}枚）</span>
        </div>
        {phase === 'place' ? (
          <div className="flex flex-wrap justify-center gap-2">
            <button type="button" disabled={!pPool.includes('F')} onClick={() => place('F')} className="h-12 px-4 rounded-xl bg-amber-400/20 border border-amber-300/50 text-amber-100 font-bold disabled:opacity-30">
              🌸 花を伏せる ({pPool.filter((x) => x === 'F').length})
            </button>
            <button type="button" disabled={!pPool.includes('S')} onClick={() => place('S')} className="h-12 px-4 rounded-xl bg-rose-500/20 border border-rose-300/50 text-rose-100 font-bold disabled:opacity-30">
              💀 ドクロを伏せる ({pPool.filter((x) => x === 'S').length})
            </button>
            <button type="button" disabled={bStack.length === 0} onClick={challenge} className="h-12 px-5 rounded-xl frost-primary-btn font-bold disabled:opacity-30">
              BOTの山をめくる！
            </button>
          </div>
        ) : (
          <button type="button" onClick={() => newRound(pScore >= 2)} className="h-10 px-6 rounded-xl frost-primary-btn text-xs font-bold">
            {pScore >= 2 ? 'もう一度遊ぶ' : '次のラウンドへ'}
          </button>
        )}
      </div>
    </div>
  );
};

/* ============================================================================
 * 6. ナイン・メンズ・モリス (Nine Men's Morris) — Simplified Ancient Roman Mill
 * ========================================================================== */
const NMM_LINES: number[][] = [
  [0,1,2],[3,4,5],[6,7,8],[9,10,11],[12,13,14],[15,16,17],[18,19,20],[21,22,23],
  [0,9,21],[3,10,18],[6,11,15],[1,4,7],[16,19,22],[8,12,17],[5,13,20],[2,14,23],
];
const NMM_COORDS: Array<[number, number]> = [
  [0,0],[3,0],[6,0],[1,1],[3,1],[5,1],[2,2],[3,2],[4,2],
  [0,3],[1,3],[2,3],[4,3],[5,3],[6,3],
  [2,4],[3,4],[4,4],[1,5],[3,5],[5,5],[0,6],[3,6],[6,6],
];

export const NineMensMorrisBoard: React.FC = () => {
  const [board, setBoard] = useState<Array<0 | 1 | 2>>(Array(24).fill(0));
  const [left, setLeft] = useState({ 1: 9, 2: 9 });
  const [turn, setTurn] = useState<1 | 2>(1);
  const [removing, setRemoving] = useState(false);
  const [msg, setMsg] = useState('空の交点に駒を置き、縦横3つ揃えたら相手の駒を1個取れます！');

  const reset = () => {
    setBoard(Array(24).fill(0));
    setLeft({ 1: 9, 2: 9 });
    setTurn(1);
    setRemoving(false);
    setMsg('古代ローマの陣取り戦！まずは9個の駒を交互に配置します。');
  };

  const formedMill = (nb: Array<0 | 1 | 2>, idx: number, who: 1 | 2) =>
    NMM_LINES.some((l) => l.includes(idx) && l.every((p) => nb[p] === who));

  const place = (i: number) => {
    if (removing) {
      if (board[i] === (turn === 1 ? 2 : 1)) {
        const nb = [...board]; nb[i] = 0;
        setBoard(nb); setRemoving(false); playGameSound('capture');
        setTurn(turn === 1 ? 2 : 1);
        setMsg('相手駒を除去しました！次のターンです。');
      }
      return;
    }
    if (board[i] !== 0 || left[turn] <= 0) return;
    const nb = [...board]; nb[i] = turn;
    const nl = { ...left, [turn]: left[turn] - 1 };
    setBoard(nb); setLeft(nl); playGameSound('place');
    if (formedMill(nb, i, turn)) {
      setRemoving(true);
      setMsg('ミル成立！相手の駒を1つ選んで取り除いてください！');
      return;
    }
    setTurn(turn === 1 ? 2 : 1);
  };

  return (
    <div className="w-full max-w-md space-y-3">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-base font-black text-white">ナイン・メンズ・モリス</h3>
          <p className="text-xs text-[#9AA4B4]">{msg}</p>
        </div>
        <button type="button" onClick={reset} className="h-8 px-3 rounded-lg bg-white/10 text-xs font-bold text-white inline-flex items-center gap-1">
          <RotateCcw className="w-3.5 h-3.5" />リセット
        </button>
      </div>
      <div className="flex justify-between text-xs font-bold">
        <span className="text-sky-300">P1 (残配置 {left[1]})</span>
        <span className="text-rose-300">P2 (残配置 {left[2]})</span>
      </div>
      <div className="relative w-72 h-72 sm:w-80 sm:h-80 mx-auto rounded-2xl bg-[#382d20] border-2 border-amber-700/60 p-4">
        <svg viewBox="0 0 60 60" className="w-full h-full">
          <rect x="0" y="0" width="60" height="60" fill="none" stroke="#a68a5e" strokeWidth="0.9" />
          <rect x="10" y="10" width="40" height="40" fill="none" stroke="#a68a5e" strokeWidth="0.9" />
          <rect x="20" y="20" width="20" height="20" fill="none" stroke="#a68a5e" strokeWidth="0.9" />
          <line x1="30" y1="0" x2="30" y2="20" stroke="#a68a5e" strokeWidth="0.9" />
          <line x1="30" y1="40" x2="30" y2="60" stroke="#a68a5e" strokeWidth="0.9" />
          <line x1="0" y1="30" x2="20" y2="30" stroke="#a68a5e" strokeWidth="0.9" />
          <line x1="40" y1="30" x2="60" y2="30" stroke="#a68a5e" strokeWidth="0.9" />
          {NMM_COORDS.map(([x, y], i) => (
            <g key={i} onClick={() => place(i)} className="cursor-pointer">
              <circle
                cx={x * 10}
                cy={y * 10}
                r={board[i] ? 3.5 : 2.3}
                fill={board[i] === 1 ? '#38bdf8' : board[i] === 2 ? '#fb7185' : '#e6d5b8'}
                stroke={removing && board[i] === (turn === 1 ? 2 : 1) ? '#facc15' : '#261d13'}
                strokeWidth="0.9"
              />
            </g>
          ))}
        </svg>
      </div>
    </div>
  );
};

/* ============================================================================
 * 7. セネト (Ancient Egyptian Senet) — 30-Square Throwing-Sticks Race
 * ========================================================================== */
export const SenetBoard: React.FC = () => {
  const [pPos, setPPos] = useState(0);
  const [bPos, setBPos] = useState(0);
  const [roll, setRoll] = useState<number | null>(null);
  const [winner, setWinner] = useState<'p' | 'b' | null>(null);
  const [msg, setMsg] = useState('紀元前3100年エジプトのすごろく！投げ棒を振って30マス目の来世を目指せ。');

  const reset = () => {
    setPPos(0); setBPos(0); setRoll(null); setWinner(null);
    setMsg('4本の投げ棒を振って進もう！');
  };

  const doRoll = () => {
    if (winner) return;
    const sticks: number[] = Array.from({ length: 4 }, () => (Math.random() < 0.5 ? 1 : 0));
    const sum = sticks.reduce((a, b) => a + b, 0);
    const step = sum === 0 ? 5 : sum;
    setRoll(step);
    let np = Math.min(29, pPos + step);
    let note = `あなた: ${step}マス進んだ！`;
    if (np === 26) { np = 14; note += '（川に落ちて15マス目へ…）'; }
    setPPos(np);
    playGameSound(np >= 29 ? 'win' : 'place');
    if (np >= 29) { setWinner('p'); setMsg('🏆 あなたの魂がゴール（30マス目）に到達！勝利！'); return; }

    // BOT move
    const bStep = Math.floor(Math.random() * 5) + 1;
    let nb = Math.min(29, bPos + bStep);
    if (nb === 26) nb = 14;
    setBPos(nb);
    if (nb >= 29) { setWinner('b'); setMsg('BOTが先に30マス目へ到達しました…'); playGameSound('lose'); return; }
    setMsg(`${note} ／ BOTは ${bStep} 進んだ`);
  };

  return (
    <div className="w-full max-w-2xl space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-base font-black text-white">セネト (古代エジプト)</h3>
          <p className="text-xs text-[#9AA4B4]">{msg}</p>
        </div>
        <button type="button" onClick={reset} className="h-8 px-3 rounded-lg bg-white/10 text-xs font-bold text-white inline-flex items-center gap-1">
          <RotateCcw className="w-3.5 h-3.5" />リセット
        </button>
      </div>
      <div className="grid grid-cols-5 sm:grid-cols-10 gap-1.5 p-3.5 rounded-2xl bg-[#3d301d] border-3 border-amber-500/60 shadow-xl">
        {Array.from({ length: 30 }).map((_, i) => (
          <div
            key={i}
            className={`h-16 sm:h-[74px] rounded-xl border-2 flex flex-col items-center justify-center text-xs font-black ${
              i === 26
                ? 'bg-cyan-900 border-cyan-300 text-cyan-100'
                : i === 29
                ? 'bg-amber-500/45 border-amber-300 text-amber-100'
                : 'bg-[#e6cf9f]/20 border-amber-400/35 text-amber-100'
            }`}
          >
            <span>{i === 26 ? '🌊' : i === 29 ? '☀' : i + 1}</span>
            <div className="flex gap-1 mt-1 text-base">
              {pPos === i && <span title="あなた">🔵</span>}
              {bPos === i && <span title="BOT">🔺</span>}
            </div>
          </div>
        ))}
      </div>
      <div className="flex items-center justify-center gap-3">
        <button type="button" disabled={!!winner} onClick={doRoll} className="h-10 px-6 rounded-xl frost-primary-btn text-xs font-bold inline-flex items-center gap-2 disabled:opacity-40">
          <Dices className="w-4 h-4" />
          <span>投げ棒を振る {roll ? `(前回:${roll})` : ''}</span>
        </button>
      </div>
    </div>
  );
};
