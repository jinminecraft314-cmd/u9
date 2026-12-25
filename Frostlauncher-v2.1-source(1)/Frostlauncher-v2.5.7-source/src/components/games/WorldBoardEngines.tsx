import React, { useEffect, useState } from 'react';
import { Dices, RotateCcw } from 'lucide-react';
import type { BotLevel } from './extraGameLogic';
import { playGameSound } from './gameSound';

export interface WorldBoardProps {
  mode: 'bot' | 'local';
  botLevel: BotLevel;
}

/* ============================================================================
 * 1. Tic-Tac-Toe (古代ローマ伝来 / 三目並べ) — unbeatable minimax on hard
 * ========================================================================== */
const TTT_LINES = [
  [0, 1, 2], [3, 4, 5], [6, 7, 8],
  [0, 3, 6], [1, 4, 7], [2, 5, 8],
  [0, 4, 8], [2, 4, 6],
];

function tttWinner(b: Array<0 | 1 | 2>): 0 | 1 | 2 {
  for (const [a, c, d] of TTT_LINES) {
    if (b[a] !== 0 && b[a] === b[c] && b[a] === b[d]) return b[a];
  }
  return 0;
}

function tttMinimax(b: Array<0 | 1 | 2>, player: 1 | 2): number {
  const w = tttWinner(b);
  if (w === 2) return 10;
  if (w === 1) return -10;
  if (b.every((v) => v !== 0)) return 0;
  let best = player === 2 ? -Infinity : Infinity;
  for (let i = 0; i < 9; i++) {
    if (b[i] !== 0) continue;
    b[i] = player;
    const sc = tttMinimax(b, player === 1 ? 2 : 1);
    b[i] = 0;
    best = player === 2 ? Math.max(best, sc) : Math.min(best, sc);
  }
  return best;
}

export const TicTacToeBoard: React.FC<WorldBoardProps> = ({ mode, botLevel }) => {
  const [board, setBoard] = useState<Array<0 | 1 | 2>>(() => new Array(9).fill(0));
  const [turn, setTurn] = useState<1 | 2>(1);
  const winner = tttWinner(board);
  const draw = !winner && board.every((v) => v !== 0);

  const reset = () => {
    playGameSound('click');
    setBoard(new Array(9).fill(0));
    setTurn(1);
  };

  const play = (idx: number, p: 1 | 2) => {
    if (winner || draw || board[idx] !== 0) return;
    const next = [...board];
    next[idx] = p;
    setBoard(next);
    const w = tttWinner(next);
    if (w) {
      playGameSound(w === 1 || mode === 'local' ? 'win' : 'lose');
    } else {
      playGameSound('move');
    }
    setTurn(p === 1 ? 2 : 1);
  };

  useEffect(() => {
    if (mode !== 'bot' || turn !== 2 || winner || draw) return;
    const t = window.setTimeout(() => {
      const empties = board.map((v, i) => (v === 0 ? i : -1)).filter((i) => i >= 0);
      if (!empties.length) return;
      let move = empties[Math.floor(Math.random() * empties.length)];
      if (botLevel === 'hard' || (botLevel === 'normal' && Math.random() < 0.7)) {
        let bestSc = -Infinity;
        const copy = [...board];
        for (const i of empties) {
          copy[i] = 2;
          const sc = tttMinimax(copy, 1);
          copy[i] = 0;
          if (sc > bestSc) {
            bestSc = sc;
            move = i;
          }
        }
      }
      play(move, 2);
    }, 320);
    return () => window.clearTimeout(t);
  }, [board, turn, mode, botLevel, winner, draw]);

  return (
    <div className="flex flex-col items-center gap-4">
      <div className="flex items-center gap-3 text-xs font-bold">
        <span className="px-3 py-1 rounded-lg bg-cyan-500/20 text-cyan-200">
          {winner ? (winner === 1 ? '○ あなたの勝利！' : '× BOT/2P の勝利！') : draw ? '引き分け' : turn === 1 ? '手番: ○ (P1)' : `手番: × (${mode === 'bot' ? 'BOT' : 'P2'})`}
        </span>
        <button type="button" onClick={reset} className="h-7 px-2.5 rounded-lg bg-white/8 hover:bg-white/15 text-[#CBD5E1] inline-flex items-center gap-1">
          <RotateCcw className="w-3 h-3" /> リセット
        </button>
      </div>
      <div className="grid grid-cols-3 gap-2.5 p-3 rounded-2xl bg-[#070b14] border border-white/10">
        {board.map((v, i) => (
          <button
            key={i}
            type="button"
            disabled={v !== 0 || Boolean(winner) || (mode === 'bot' && turn === 2)}
            onClick={() => play(i, turn)}
            className="w-20 h-20 rounded-xl bg-[#11192a] hover:bg-[#192640] border border-white/10 text-3xl font-black flex items-center justify-center transition-colors disabled:cursor-default"
          >
            {v === 1 ? <span className="text-cyan-300">○</span> : v === 2 ? <span className="text-rose-400">×</span> : ''}
          </button>
        ))}
      </div>
    </div>
  );
};

/* ============================================================================
 * 2. Royal Game of Ur (紀元前2600年 メソポタミア) — simplified 10-step binary dice race
 * ========================================================================== */
const UR_ROSETTES = new Set([3, 7]);
const UR_FINISH = 10;

export const UrBoard: React.FC<WorldBoardProps> = ({ mode, botLevel }) => {
  // Each player has 4 pieces: -1 = start, 0..9 = track (4..7 = shared war zone), 10 = home
  const [p1, setP1] = useState<number[]>([-1, -1, -1, -1]);
  const [p2, setP2] = useState<number[]>([-1, -1, -1, -1]);
  const [turn, setTurn] = useState<1 | 2>(1);
  const [roll, setRoll] = useState<number | null>(null);
  const [diceFaces, setDiceFaces] = useState<number[]>([0, 0, 0, 0]);
  const [msg, setMsg] = useState('サイコロを振ってください');

  const p1Done = p1.filter((v) => v === UR_FINISH).length;
  const p2Done = p2.filter((v) => v === UR_FINISH).length;
  const winner = p1Done === 4 ? 1 : p2Done === 4 ? 2 : 0;

  const reset = () => {
    playGameSound('click');
    setP1([-1, -1, -1, -1]);
    setP2([-1, -1, -1, -1]);
    setTurn(1);
    setRoll(null);
    setDiceFaces([0, 0, 0, 0]);
    setMsg('サイコロを振ってください');
  };

  const canMovePiece = (mine: number[], opp: number[], idx: number, r: number): boolean => {
    const pos = mine[idx];
    if (pos >= UR_FINISH || r === 0) return false;
    const target = pos === -1 ? r - 1 : pos + r;
    if (target > UR_FINISH) return false;
    if (target < UR_FINISH && mine.includes(target)) return false;
    if (target >= 4 && target <= 7 && UR_ROSETTES.has(target) && opp.includes(target)) return false;
    return true;
  };

  const rollDice = (who: 1 | 2) => {
    if (winner || roll !== null) return;
    playGameSound('dice');
    const faces: number[] = [0, 1, 2, 3].map(() => (Math.random() < 0.5 ? 1 : 0));
    const total = faces.reduce((a, b) => a + b, 0);
    setDiceFaces(faces);
    if (total === 0) {
      setMsg(`${who === 1 ? 'P1' : 'BOT/P2'} は 0！パスします`);
      setTurn(who === 1 ? 2 : 1);
      return;
    }
    const mine = who === 1 ? p1 : p2;
    const opp = who === 1 ? p2 : p1;
    const hasMove = mine.some((_, i) => canMovePiece(mine, opp, i, total));
    if (!hasMove) {
      setMsg(`出目 ${total}（動かせる駒なし・パス）`);
      setTurn(who === 1 ? 2 : 1);
      return;
    }
    setRoll(total);
    setMsg(`出目 ${total}！動かす駒を選んでください`);
  };

  const movePiece = (who: 1 | 2, idx: number, r: number) => {
    const mine = who === 1 ? [...p1] : [...p2];
    const opp = who === 1 ? [...p2] : [...p1];
    if (!canMovePiece(mine, opp, idx, r)) return;
    const target = mine[idx] === -1 ? r - 1 : mine[idx] + r;
    mine[idx] = target;
    let captured = false;
    if (target >= 4 && target <= 7 && !UR_ROSETTES.has(target)) {
      const hitIdx = opp.indexOf(target);
      if (hitIdx >= 0) {
        opp[hitIdx] = -1;
        captured = true;
      }
    }
    if (who === 1) {
      setP1(mine);
      setP2(opp);
    } else {
      setP2(mine);
      setP1(opp);
    }
    setRoll(null);
    const done = mine.filter((v) => v === UR_FINISH).length;
    if (done === 4) {
      playGameSound(who === 1 || mode === 'local' ? 'win' : 'lose');
      setMsg(`${who === 1 ? 'P1' : mode === 'bot' ? 'BOT' : 'P2'} の勝利！`);
      return;
    }
    if (captured) playGameSound('capture');
    else playGameSound('flip');

    if (UR_ROSETTES.has(target)) {
      setMsg('ロゼット（花マス）！もう1回振れます');
    } else {
      setMsg(captured ? '相手の駒を撃退！' : 'サイコロを振ってください');
      setTurn(who === 1 ? 2 : 1);
    }
  };

  useEffect(() => {
    if (mode !== 'bot' || turn !== 2 || winner) return;
    if (roll === null) {
      const t = window.setTimeout(() => rollDice(2), 550);
      return () => window.clearTimeout(t);
    }
    const valid = p2.map((_, i) => (canMovePiece(p2, p1, i, roll) ? i : -1)).filter((i) => i >= 0);
    if (!valid.length) return;
    const t = window.setTimeout(() => {
      let pick = valid[0];
      let bestSc = -Infinity;
      for (const i of valid) {
        const tgt = p2[i] === -1 ? roll - 1 : p2[i] + roll;
        let sc = tgt;
        if (botLevel !== 'easy') {
          if (UR_ROSETTES.has(tgt)) sc += 15;
          if (tgt >= 4 && tgt <= 7 && p1.includes(tgt)) sc += 20;
          if (tgt === UR_FINISH) sc += 25;
        }
        if (sc > bestSc) {
          bestSc = sc;
          pick = i;
        }
      }
      movePiece(2, pick, roll);
    }, 550);
    return () => window.clearTimeout(t);
  }, [turn, roll, mode, winner, p1, p2, botLevel]);

  const activeMine = turn === 1 ? p1 : p2;
  const activeOpp = turn === 1 ? p2 : p1;

  return (
    <div className="flex flex-col items-center gap-4 w-full max-w-xl">
      <div className="flex flex-wrap items-center justify-center gap-2 text-xs">
        <span className="px-3 py-1 rounded-lg bg-amber-500/20 text-amber-200 font-bold">
          P1 ゴール: {p1Done}/4
        </span>
        <span className="px-3 py-1 rounded-lg bg-rose-500/20 text-rose-200 font-bold">
          {mode === 'bot' ? 'BOT' : 'P2'} ゴール: {p2Done}/4
        </span>
        <button type="button" onClick={reset} className="h-7 px-2.5 rounded-lg bg-white/8 hover:bg-white/15 text-[#CBD5E1] inline-flex items-center gap-1 font-semibold">
          <RotateCcw className="w-3 h-3" /> リセット
        </button>
      </div>

      <div className="text-xs font-semibold text-[#CBD5E1]">{msg}</div>

      {/* Binary pyramid dice */}
      <div className="flex items-center gap-3">
        <div className="flex gap-1.5">
          {diceFaces.map((f, i) => (
            <div
              key={i}
              className={`w-10 h-10 rounded-lg border-2 flex items-center justify-center text-sm font-black ${
                f ? 'bg-amber-400/30 border-amber-300 text-amber-100' : 'bg-[#0e1524] border-white/15 text-[#64748b]'
              }`}
            >
              {f ? '▲' : '·'}
            </div>
          ))}
        </div>
        <button
          type="button"
          disabled={Boolean(winner) || roll !== null || (mode === 'bot' && turn === 2)}
          onClick={() => rollDice(turn)}
          className="h-9 px-4 rounded-xl bg-amber-500 hover:bg-amber-400 text-[#0c0a06] text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-40"
        >
          <Dices className="w-4 h-4" />
          <span>{roll !== null ? `出目: ${roll}` : 'サイコロを振る'}</span>
        </button>
      </div>

      {/* Track visualization */}
      <div className="w-full rounded-2xl bg-[#070b14] border border-amber-400/20 p-3 space-y-2">
        <div className="text-[10px] text-[#94a3b8] text-center">共通戦域 (4〜7は衝突で振り出しへ / ✿は安全＋再ロール)</div>
        <div className="grid grid-cols-10 gap-1">
          {Array.from({ length: 10 }, (_, sq) => {
            const has1 = p1.indexOf(sq);
            const has2 = p2.indexOf(sq);
            const isRos = UR_ROSETTES.has(sq);
            const isShared = sq >= 4 && sq <= 7;
            const clickable =
              roll !== null &&
              !(mode === 'bot' && turn === 2) &&
              ((turn === 1 && has1 >= 0 && canMovePiece(p1, p2, has1, roll)) ||
                (turn === 2 && has2 >= 0 && canMovePiece(p2, p1, has2, roll)));
            return (
              <button
                key={sq}
                type="button"
                disabled={!clickable}
                onClick={() => clickable && movePiece(turn, turn === 1 ? has1 : has2, roll!)}
                className={`h-[70px] rounded-xl border-2 flex flex-col items-center justify-center gap-1 transition-all ${
                  isRos
                    ? 'bg-amber-500/25 border-amber-300/80'
                    : isShared
                    ? 'bg-rose-500/18 border-rose-400/40'
                    : 'bg-[#101829] border-white/15'
                } ${clickable ? 'ring-3 ring-emerald-400 cursor-pointer hover:scale-105' : ''}`}
              >
                <span className="text-[11px] font-bold text-slate-200">{isRos ? '✿' : sq + 1}</span>
                {has1 >= 0 && <span className="w-7 h-7 rounded-full bg-cyan-400 text-[#041016] text-xs font-black flex items-center justify-center border border-white shadow">P</span>}
                {has2 >= 0 && <span className="w-7 h-7 rounded-full bg-rose-400 text-[#180409] text-xs font-black flex items-center justify-center border border-white shadow">B</span>}
              </button>
            );
          })}
        </div>

        {/* Start reserve pieces */}
        <div className="flex items-center justify-between pt-2 border-t border-white/10 gap-2">
          <button
            type="button"
            disabled={
              roll === null ||
              turn !== 1 ||
              !p1.includes(-1) ||
              !canMovePiece(p1, p2, p1.indexOf(-1), roll)
            }
            onClick={() => roll !== null && movePiece(1, p1.indexOf(-1), roll)}
            className="px-3 py-1.5 rounded-lg bg-cyan-500/18 border border-cyan-400/40 text-cyan-200 text-[11px] font-bold disabled:opacity-40"
          >
            P1 待機駒を出す ({p1.filter((v) => v === -1).length})
          </button>
          <button
            type="button"
            disabled={
              mode === 'bot' ||
              roll === null ||
              turn !== 2 ||
              !p2.includes(-1) ||
              !canMovePiece(activeMine, activeOpp, activeMine.indexOf(-1), roll)
            }
            onClick={() => roll !== null && movePiece(2, p2.indexOf(-1), roll)}
            className="px-3 py-1.5 rounded-lg bg-rose-500/18 border border-rose-400/40 text-rose-200 text-[11px] font-bold disabled:opacity-40"
          >
            {mode === 'bot' ? 'BOT' : 'P2'} 待機駒 ({p2.filter((v) => v === -1).length})
          </button>
        </div>
      </div>
    </div>
  );
};

/* ============================================================================
 * 3. Mini Shogi 3x4 (どうぶつしょうぎ風) — with captures, drops & promotion
 * ========================================================================== */
type PieceType = 'L' | 'G' | 'E' | 'C' | 'H'; // Lion, Giraffe, Elephant, Chick, Hen
interface ShogiPiece {
  owner: 1 | 2;
  type: PieceType;
}

const PIECE_ICON: Record<PieceType, string> = {
  L: '🦁',
  G: '🦒',
  E: '🐘',
  C: '🐤',
  H: '🐓',
};

function shogiInit(): Array<ShogiPiece | null> {
  return [
    { owner: 2, type: 'G' }, { owner: 2, type: 'L' }, { owner: 2, type: 'E' },
    null, { owner: 2, type: 'C' }, null,
    null, { owner: 1, type: 'C' }, null,
    { owner: 1, type: 'E' }, { owner: 1, type: 'L' }, { owner: 1, type: 'G' },
  ];
}

function pieceDirs(type: PieceType, owner: 1 | 2): Array<[number, number]> {
  const fwd = owner === 1 ? -1 : 1;
  if (type === 'L') return [[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0], [1, 1]];
  if (type === 'G') return [[-1, 0], [1, 0], [0, -1], [0, 1]];
  if (type === 'E') return [[-1, -1], [-1, 1], [1, -1], [1, 1]];
  if (type === 'C') return [[fwd, 0]];
  return [[fwd, -1], [fwd, 0], [fwd, 1], [0, -1], [0, 1], [-fwd, 0]];
}

export const MiniShogiBoard: React.FC<WorldBoardProps> = ({ mode }) => {
  const [board, setBoard] = useState<Array<ShogiPiece | null>>(shogiInit);
  const [hand1, setHand1] = useState<PieceType[]>([]);
  const [hand2, setHand2] = useState<PieceType[]>([]);
  const [turn, setTurn] = useState<1 | 2>(1);
  const [selected, setSelected] = useState<{ kind: 'board'; idx: number } | { kind: 'drop'; type: PieceType } | null>(null);
  const [winner, setWinner] = useState<0 | 1 | 2>(0);

  const reset = () => {
    playGameSound('click');
    setBoard(shogiInit());
    setHand1([]);
    setHand2([]);
    setTurn(1);
    setSelected(null);
    setWinner(0);
  };

  const validTargets = (sel: typeof selected): number[] => {
    if (!sel) return [];
    if (sel.kind === 'drop') {
      return board.map((p, i) => (p === null ? i : -1)).filter((i) => i >= 0);
    }
    const piece = board[sel.idx];
    if (!piece) return [];
    const r0 = Math.floor(sel.idx / 3);
    const c0 = sel.idx % 3;
    const out: number[] = [];
    for (const [dr, dc] of pieceDirs(piece.type, piece.owner)) {
      const r = r0 + dr;
      const c = c0 + dc;
      if (r < 0 || r >= 4 || c < 0 || c >= 3) continue;
      const tgt = r * 3 + c;
      if (board[tgt]?.owner !== piece.owner) out.push(tgt);
    }
    return out;
  };

  const applyMove = (
    who: 1 | 2,
    action: { kind: 'board'; from: number; to: number } | { kind: 'drop'; type: PieceType; to: number }
  ) => {
    const next = [...board];
    let h1 = [...hand1];
    let h2 = [...hand2];
    let capturedLion = false;
    let capturedAny = false;

    if (action.kind === 'drop') {
      next[action.to] = { owner: who, type: action.type };
      if (who === 1) {
        const i = h1.indexOf(action.type);
        if (i >= 0) h1.splice(i, 1);
      } else {
        const i = h2.indexOf(action.type);
        if (i >= 0) h2.splice(i, 1);
      }
      playGameSound('flip');
    } else {
      const p = next[action.from];
      if (!p) return;
      const target = next[action.to];
      if (target) {
        capturedAny = true;
        if (target.type === 'L') capturedLion = true;
        else {
          const baseType: PieceType = target.type === 'H' ? 'C' : target.type;
          if (who === 1) h1.push(baseType);
          else h2.push(baseType);
        }
      }
      const rTo = Math.floor(action.to / 3);
      const promoted = p.type === 'C' && ((who === 1 && rTo === 0) || (who === 2 && rTo === 3));
      next[action.to] = { owner: who, type: promoted ? 'H' : p.type };
      next[action.from] = null;
      playGameSound(capturedAny ? 'capture' : 'move');
    }

    setBoard(next);
    setHand1(h1);
    setHand2(h2);
    setSelected(null);

    if (capturedLion) {
      setWinner(who);
      playGameSound(who === 1 || mode === 'local' ? 'win' : 'lose');
      return;
    }
    setTurn(who === 1 ? 2 : 1);
  };

  useEffect(() => {
    if (mode !== 'bot' || turn !== 2 || winner) return;
    const t = window.setTimeout(() => {
      const candidates: Array<{ score: number; action: { kind: 'board'; from: number; to: number } | { kind: 'drop'; type: PieceType; to: number } }> = [];
      board.forEach((p, i) => {
        if (!p || p.owner !== 2) return;
        const r0 = Math.floor(i / 3);
        const c0 = i % 3;
        for (const [dr, dc] of pieceDirs(p.type, 2)) {
          const r = r0 + dr;
          const c = c0 + dc;
          if (r < 0 || r >= 4 || c < 0 || c >= 3) continue;
          const tgt = r * 3 + c;
          const dest = board[tgt];
          if (dest?.owner === 2) continue;
          let score = Math.random() * 2 + (r > r0 ? 1 : 0);
          if (dest?.type === 'L') score += 1000;
          else if (dest) score += 20;
          candidates.push({ score, action: { kind: 'board', from: i, to: tgt } });
        }
      });
      for (const ty of hand2) {
        board.forEach((p, i) => {
          if (p === null) candidates.push({ score: 5 + Math.random() * 3, action: { kind: 'drop', type: ty, to: i } });
        });
      }
      if (!candidates.length) return;
      candidates.sort((a, b) => b.score - a.score);
      applyMove(2, candidates[0].action);
    }, 450);
    return () => window.clearTimeout(t);
  }, [board, hand2, turn, mode, winner]);

  const targets = validTargets(selected);

  return (
    <div className="flex flex-col items-center gap-3">
      <div className="flex items-center gap-3 text-xs font-bold">
        <span className="px-3 py-1 rounded-lg bg-orange-500/20 text-orange-200">
          {winner ? (winner === 1 ? 'P1 の勝利！（ライオン捕獲）' : `${mode === 'bot' ? 'BOT' : 'P2'} の勝利！`) : turn === 1 ? '手番: P1 (下)' : `手番: ${mode === 'bot' ? 'BOT' : 'P2'} (上)`}
        </span>
        <button type="button" onClick={reset} className="h-7 px-2.5 rounded-lg bg-white/8 hover:bg-white/15 text-[#CBD5E1] inline-flex items-center gap-1">
          <RotateCcw className="w-3 h-3" /> リセット
        </button>
      </div>

      {/* P2 / BOT hand */}
      <div className="flex items-center gap-1.5 text-xs text-[#94a3b8] min-h-[28px]">
        <span>{mode === 'bot' ? 'BOT' : 'P2'} 持ち駒:</span>
        {hand2.length === 0 ? <span>なし</span> : hand2.map((ty, i) => (
          <button
            key={i}
            type="button"
            disabled={mode === 'bot' || turn !== 2 || Boolean(winner)}
            onClick={() => setSelected({ kind: 'drop', type: ty })}
            className="px-2 py-0.5 rounded bg-rose-500/20 border border-rose-400/30 text-base"
          >
            {PIECE_ICON[ty]}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-3 gap-1.5 p-2.5 rounded-2xl bg-[#1a1510] border border-amber-500/30">
        {board.map((p, idx) => {
          const isSel = selected?.kind === 'board' && selected.idx === idx;
          const isTgt = targets.includes(idx);
          return (
            <button
              key={idx}
              type="button"
              disabled={Boolean(winner) || (mode === 'bot' && turn === 2)}
              onClick={() => {
                if (isTgt && selected) {
                  if (selected.kind === 'board') applyMove(turn, { kind: 'board', from: selected.idx, to: idx });
                  else applyMove(turn, { kind: 'drop', type: selected.type, to: idx });
                } else if (p && p.owner === turn) {
                  setSelected({ kind: 'board', idx });
                } else {
                  setSelected(null);
                }
              }}
              className={`w-20 h-20 sm:w-24 sm:h-24 rounded-2xl border-2 flex items-center justify-center text-4xl sm:text-5xl transition-all ${
                isSel
                  ? 'bg-emerald-500/30 border-emerald-400 scale-105'
                  : isTgt
                  ? 'bg-sky-500/25 border-sky-400'
                  : 'bg-[#2a2117] border-amber-200/15 hover:bg-[#382b1e]'
              }`}
            >
              {p && (
                <span className={p.owner === 2 ? 'rotate-180 inline-block opacity-90' : ''}>
                  {PIECE_ICON[p.type]}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* P1 hand */}
      <div className="flex items-center gap-1.5 text-xs text-[#94a3b8] min-h-[28px]">
        <span>P1 持ち駒:</span>
        {hand1.length === 0 ? <span>なし</span> : hand1.map((ty, i) => (
          <button
            key={i}
            type="button"
            disabled={turn !== 1 || Boolean(winner)}
            onClick={() => setSelected({ kind: 'drop', type: ty })}
            className={`px-2 py-0.5 rounded border text-base ${
              selected?.kind === 'drop' && selected.type === ty
                ? 'bg-emerald-500/30 border-emerald-400'
                : 'bg-cyan-500/20 border-cyan-400/30'
            }`}
          >
            {PIECE_ICON[ty]}
          </button>
        ))}
      </div>
    </div>
  );
};

/* ============================================================================
 * 4. Nim (石取りゲーム) — classic XOR optimal BOT
 * ========================================================================== */
export const NimBoard: React.FC<WorldBoardProps> = ({ mode, botLevel }) => {
  const [heaps, setHeaps] = useState<number[]>([1, 3, 5, 7]);
  const [turn, setTurn] = useState<1 | 2>(1);
  const [winner, setWinner] = useState<0 | 1 | 2>(0);

  const reset = () => {
    playGameSound('click');
    setHeaps([1, 3, 5, 7]);
    setTurn(1);
    setWinner(0);
  };

  const take = (row: number, count: number, who: 1 | 2) => {
    if (winner || count <= 0 || heaps[row] < count) return;
    const next = [...heaps];
    next[row] -= count;
    setHeaps(next);
    if (next.every((v) => v === 0)) {
      // Misere rule: taking the last stone loses
      const w: 1 | 2 = who === 1 ? 2 : 1;
      setWinner(w);
      playGameSound(w === 1 || mode === 'local' ? 'win' : 'lose');
      return;
    }
    playGameSound('move');
    setTurn(who === 1 ? 2 : 1);
  };

  useEffect(() => {
    if (mode !== 'bot' || turn !== 2 || winner) return;
    const t = window.setTimeout(() => {
      const nonEmpty = heaps.map((v, i) => (v > 0 ? i : -1)).filter((i) => i >= 0);
      if (!nonEmpty.length) return;
      if (botLevel !== 'easy') {
        const xor = heaps.reduce((a, b) => a ^ b, 0);
        if (xor !== 0) {
          for (const i of nonEmpty) {
            const target = heaps[i] ^ xor;
            if (target < heaps[i]) {
              take(i, heaps[i] - target, 2);
              return;
            }
          }
        }
      }
      const r = nonEmpty[Math.floor(Math.random() * nonEmpty.length)];
      take(r, Math.max(1, Math.floor(Math.random() * heaps[r]) + 1), 2);
    }, 450);
    return () => window.clearTimeout(t);
  }, [heaps, turn, mode, botLevel, winner]);

  return (
    <div className="flex flex-col items-center gap-4">
      <div className="flex items-center gap-3 text-xs font-bold">
        <span className="px-3 py-1 rounded-lg bg-violet-500/20 text-violet-200">
          {winner ? (winner === 1 ? 'P1 の勝利！' : `${mode === 'bot' ? 'BOT' : 'P2'} の勝利！`) : `${turn === 1 ? 'P1' : mode === 'bot' ? 'BOT' : 'P2'} の手番（最後の1個を取ると負け）`}
        </span>
        <button type="button" onClick={reset} className="h-7 px-2.5 rounded-lg bg-white/8 hover:bg-white/15 text-[#CBD5E1] inline-flex items-center gap-1">
          <RotateCcw className="w-3 h-3" /> リセット
        </button>
      </div>
      <div className="space-y-2.5 p-4 rounded-2xl bg-[#070b14] border border-white/10 min-w-[300px]">
        {heaps.map((count, rIdx) => (
          <div key={rIdx} className="flex items-center justify-center gap-2 min-h-[38px]">
            <span className="text-[11px] font-bold text-[#64748b] w-8">段{rIdx + 1}</span>
            <div className="flex items-center gap-1.5 flex-wrap justify-center">
              {Array.from({ length: count }, (_, i) => (
                <button
                  key={i}
                  type="button"
                  disabled={Boolean(winner) || (mode === 'bot' && turn === 2)}
                  onClick={() => take(rIdx, count - i, turn)}
                  title={`ここから ${count - i} 個取る`}
                  className="w-11 h-11 rounded-full bg-gradient-to-b from-violet-300 to-violet-600 hover:from-amber-300 hover:to-orange-500 border-2 border-white/40 shadow transition-transform hover:scale-110 disabled:opacity-40"
                />
              ))}
              {count === 0 && <span className="text-[10px] text-[#475569]">空</span>}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

/* ============================================================================
 * 5. Hex 7x7 (デンマーク発祥・対辺接続バトル)
 * ========================================================================== */
const HEX_N = 7;
const HEX_DIRS = [[-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0]];

function hexWinner(board: Array<0 | 1 | 2>): 0 | 1 | 2 {
  // Player 1: top -> bottom, Player 2: left -> right
  for (const player of [1, 2] as const) {
    const visited = new Set<number>();
    const q: number[] = [];
    for (let i = 0; i < HEX_N; i++) {
      const idx = player === 1 ? i : i * HEX_N;
      if (board[idx] === player) {
        visited.add(idx);
        q.push(idx);
      }
    }
    while (q.length) {
      const cur = q.shift()!;
      const r = Math.floor(cur / HEX_N);
      const c = cur % HEX_N;
      if ((player === 1 && r === HEX_N - 1) || (player === 2 && c === HEX_N - 1)) return player;
      for (const [dr, dc] of HEX_DIRS) {
        const nr = r + dr;
        const nc = c + dc;
        if (nr < 0 || nr >= HEX_N || nc < 0 || nc >= HEX_N) continue;
        const ni = nr * HEX_N + nc;
        if (!visited.has(ni) && board[ni] === player) {
          visited.add(ni);
          q.push(ni);
        }
      }
    }
  }
  return 0;
}

export const HexBoard: React.FC<WorldBoardProps> = ({ mode }) => {
  const [board, setBoard] = useState<Array<0 | 1 | 2>>(() => new Array(HEX_N * HEX_N).fill(0));
  const [turn, setTurn] = useState<1 | 2>(1);
  const winner = hexWinner(board);

  const reset = () => {
    playGameSound('click');
    setBoard(new Array(HEX_N * HEX_N).fill(0));
    setTurn(1);
  };

  const place = (idx: number, who: 1 | 2) => {
    if (winner || board[idx] !== 0) return;
    const next = [...board];
    next[idx] = who;
    setBoard(next);
    const w = hexWinner(next);
    if (w) playGameSound(w === 1 || mode === 'local' ? 'win' : 'lose');
    else playGameSound('move');
    setTurn(who === 1 ? 2 : 1);
  };

  useEffect(() => {
    if (mode !== 'bot' || turn !== 2 || winner) return;
    const t = window.setTimeout(() => {
      const empties = board.map((v, i) => (v === 0 ? i : -1)).filter((i) => i >= 0);
      if (!empties.length) return;
      // Prefer center and adjacent to own stones
      empties.sort((a, b) => {
        const score = (idx: number) => {
          const r = Math.floor(idx / HEX_N);
          const c = idx % HEX_N;
          let s = -(Math.abs(r - 3) + Math.abs(c - 3)) + Math.random() * 2;
          for (const [dr, dc] of HEX_DIRS) {
            const nr = r + dr;
            const nc = c + dc;
            if (nr >= 0 && nr < HEX_N && nc >= 0 && nc < HEX_N && board[nr * HEX_N + nc] === 2) s += 2.5;
          }
          return s;
        };
        return score(b) - score(a);
      });
      place(empties[0], 2);
    }, 320);
    return () => window.clearTimeout(t);
  }, [board, turn, mode, winner]);

  return (
    <div className="flex flex-col items-center gap-3">
      <div className="flex items-center gap-3 text-xs font-bold">
        <span className="px-3 py-1 rounded-lg bg-teal-500/20 text-teal-200">
          {winner ? (winner === 1 ? '青 (上下) の勝利！' : '赤 (左右) の勝利！') : turn === 1 ? '手番: 青 (上下を繋ぐ)' : `手番: 赤 (左右を繋ぐ)`}
        </span>
        <button type="button" onClick={reset} className="h-7 px-2.5 rounded-lg bg-white/8 hover:bg-white/15 text-[#CBD5E1] inline-flex items-center gap-1">
          <RotateCcw className="w-3 h-3" /> リセット
        </button>
      </div>
      <div className="p-3 rounded-2xl bg-[#070b14] border-y-4 border-y-cyan-400/60 border-x-4 border-x-rose-400/60 overflow-x-auto">
        <div className="space-y-1">
          {Array.from({ length: HEX_N }, (_, r) => (
            <div key={r} className="flex gap-1" style={{ marginLeft: r * 14 }}>
              {Array.from({ length: HEX_N }, (_, c) => {
                const idx = r * HEX_N + c;
                const v = board[idx];
                return (
                  <button
                    key={c}
                    type="button"
                    disabled={v !== 0 || Boolean(winner) || (mode === 'bot' && turn === 2)}
                    onClick={() => place(idx, turn)}
                    className={`w-11 h-11 sm:w-12 sm:h-12 rounded-full border-2 transition-all ${
                      v === 1
                        ? 'bg-cyan-400 border-cyan-200 shadow-md shadow-cyan-500/40'
                        : v === 2
                        ? 'bg-rose-400 border-rose-200 shadow-md shadow-rose-500/40'
                        : 'bg-[#121b2d] border-white/15 hover:bg-[#1d2b47]'
                    }`}
                  />
                );
              })}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

/* ============================================================================
 * 6. Battleship 6x6 (海戦ゲーム) — solo vs hidden fleet or turn race
 * ========================================================================== */
const BS_N = 6;

function generateFleet(): Set<number> {
  const placed = new Set<number>();
  const lengths = [3, 2, 2, 1];
  for (const len of lengths) {
    let ok = false;
    for (let tries = 0; tries < 80 && !ok; tries++) {
      const horiz = Math.random() < 0.5;
      const r = Math.floor(Math.random() * (horiz ? BS_N : BS_N - len + 1));
      const c = Math.floor(Math.random() * (horiz ? BS_N - len + 1 : BS_N));
      const cells: number[] = [];
      for (let k = 0; k < len; k++) {
        cells.push((r + (horiz ? 0 : k)) * BS_N + (c + (horiz ? k : 0)));
      }
      if (cells.every((x) => !placed.has(x))) {
        cells.forEach((x) => placed.add(x));
        ok = true;
      }
    }
  }
  return placed;
}

export const BattleshipBoard: React.FC<WorldBoardProps> = () => {
  const [fleet, setFleet] = useState<Set<number>>(() => generateFleet());
  const [shots, setShots] = useState<Record<number, 'hit' | 'miss'>>({});
  const [turns, setTurns] = useState(0);

  const hits = Object.values(shots).filter((v) => v === 'hit').length;
  const totalShips = fleet.size;
  const won = hits >= totalShips && totalShips > 0;

  const reset = () => {
    playGameSound('click');
    setFleet(generateFleet());
    setShots({});
    setTurns(0);
  };

  const fire = (idx: number) => {
    if (won || shots[idx]) return;
    const isHit = fleet.has(idx);
    setShots((prev) => ({ ...prev, [idx]: isHit ? 'hit' : 'miss' }));
    setTurns((t) => t + 1);
    if (isHit && hits + 1 >= totalShips) playGameSound('win');
    else if (isHit) playGameSound('capture');
    else playGameSound('move');
  };

  return (
    <div className="flex flex-col items-center gap-4">
      <div className="flex items-center gap-3 text-xs font-bold">
        <span className="px-3 py-1 rounded-lg bg-sky-500/20 text-sky-200">
          {won ? `全艦撃沈！(${turns} 発)` : `命中: ${hits} / ${totalShips} · 発射: ${turns}`}
        </span>
        <button type="button" onClick={reset} className="h-7 px-2.5 rounded-lg bg-white/8 hover:bg-white/15 text-[#CBD5E1] inline-flex items-center gap-1">
          <RotateCcw className="w-3 h-3" /> 新しい艦隊
        </button>
      </div>
      <div className="grid grid-cols-6 gap-1.5 p-3 rounded-2xl bg-[#071324] border border-sky-400/25">
        {Array.from({ length: BS_N * BS_N }, (_, i) => {
          const st = shots[i];
          return (
            <button
              key={i}
              type="button"
              disabled={Boolean(st) || won}
              onClick={() => fire(i)}
              className={`w-14 h-14 sm:w-16 sm:h-16 rounded-xl border-2 text-2xl flex items-center justify-center transition-colors ${
                st === 'hit'
                  ? 'bg-rose-500/35 border-rose-400'
                  : st === 'miss'
                  ? 'bg-sky-900/40 border-white/5 text-sky-300/60'
                  : 'bg-[#0e223d] border-sky-400/20 hover:bg-[#17355c]'
              }`}
            >
              {st === 'hit' ? '💥' : st === 'miss' ? '·' : ''}
            </button>
          );
        })}
      </div>
    </div>
  );
};
