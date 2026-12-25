import React, { useEffect, useMemo, useState } from 'react';
import { Box, Crown, RotateCcw, Sparkles } from 'lucide-react';
import type { SkinEntry } from '../../types/launcher';
import { playGameSound } from './gameSound';
import { MinecraftSkinActor, type SkinMood } from './MinecraftSkinActor';

export type ShogiSide = 1 | 2; // 1 = 先手 (下・あなた), 2 = 後手 (上・相手/BOT)
export type ShogiBaseKind = 'K' | 'R' | 'B' | 'G' | 'S' | 'N' | 'L' | 'P';

export interface ShogiPiece {
  side: ShogiSide;
  kind: ShogiBaseKind;
  promoted: boolean;
}

export interface ShogiState {
  board: Array<Array<ShogiPiece | null>>;
  hands: { 1: Record<ShogiBaseKind, number>; 2: Record<ShogiBaseKind, number> };
  turn: ShogiSide;
  lastMove: { fromR?: number; fromC?: number; toR: number; toC: number; drop?: ShogiBaseKind } | null;
  winner: ShogiSide | null;
}

export interface HonShogi9x9Props {
  mode: 'bot' | 'local' | 'online';
  mySeat?: ShogiSide;
  mcTheme?: boolean;
  activeSkin?: SkinEntry | null;
  playerName?: string;
  opponentName?: string;
  externalMove?: {
    seq: number;
    fromR?: number;
    fromC?: number;
    toR: number;
    toC: number;
    promote?: boolean;
    drop?: ShogiBaseKind;
    player: ShogiSide;
  } | null;
  onLocalMove?: (move: {
    fromR?: number;
    fromC?: number;
    toR: number;
    toC: number;
    promote?: boolean;
    drop?: ShogiBaseKind;
    player: ShogiSide;
  }) => void;
  externalResetSeq?: number;
}

const HAND_ORDER: ShogiBaseKind[] = ['R', 'B', 'G', 'S', 'N', 'L', 'P'];

const KANJI_NORMAL: Record<ShogiBaseKind, string> = {
  K: '玉',
  R: '飛',
  B: '角',
  G: '金',
  S: '銀',
  N: '桂',
  L: '香',
  P: '歩',
};

const KANJI_PROMOTED: Partial<Record<ShogiBaseKind, string>> = {
  R: '龍',
  B: '馬',
  S: '全',
  N: '圭',
  L: '杏',
  P: 'と',
};

const PIECE_VALUE: Record<ShogiBaseKind, number> = {
  K: 10000,
  R: 900,
  B: 800,
  G: 500,
  S: 440,
  N: 320,
  L: 310,
  P: 100,
};

const PROMO_BONUS: Partial<Record<ShogiBaseKind, number>> = {
  R: 350,
  B: 320,
  S: 100,
  N: 160,
  L: 160,
  P: 320,
};

const COL_LABELS = ['９', '８', '７', '６', '５', '４', '３', '２', '１'];
const ROW_LABELS = ['一', '二', '三', '四', '五', '六', '七', '八', '九'];

function emptyHand(): Record<ShogiBaseKind, number> {
  return { K: 0, R: 0, B: 0, G: 0, S: 0, N: 0, L: 0, P: 0 };
}

export function createInitialShogi9x9(): ShogiState {
  const board: Array<Array<ShogiPiece | null>> = Array.from({ length: 9 }, () =>
    Array<ShogiPiece | null>(9).fill(null)
  );
  const back: ShogiBaseKind[] = ['L', 'N', 'S', 'G', 'K', 'G', 'S', 'N', 'L'];
  for (let c = 0; c < 9; c++) {
    board[0][c] = { side: 2, kind: back[c], promoted: false };
    board[2][c] = { side: 2, kind: 'P', promoted: false };
    board[6][c] = { side: 1, kind: 'P', promoted: false };
    board[8][c] = { side: 1, kind: back[c], promoted: false };
  }
  // 飛・角の配置（本将棋公式）
  board[1][1] = { side: 2, kind: 'R', promoted: false };
  board[1][7] = { side: 2, kind: 'B', promoted: false };
  board[7][1] = { side: 1, kind: 'B', promoted: false };
  board[7][7] = { side: 1, kind: 'R', promoted: false };

  return {
    board,
    hands: { 1: emptyHand(), 2: emptyHand() },
    turn: 1,
    lastMove: null,
    winner: null,
  };
}

function cloneState(s: ShogiState): ShogiState {
  return {
    board: s.board.map((row) => row.map((c) => (c ? { ...c } : null))),
    hands: { 1: { ...s.hands[1] }, 2: { ...s.hands[2] } },
    turn: s.turn,
    lastMove: s.lastMove ? { ...s.lastMove } : null,
    winner: s.winner,
  };
}

function canPromoteKind(kind: ShogiBaseKind): boolean {
  return kind !== 'K' && kind !== 'G';
}

function inPromoZone(side: ShogiSide, r: number): boolean {
  return side === 1 ? r <= 2 : r >= 6;
}

function mustPromote(side: ShogiSide, kind: ShogiBaseKind, toR: number): boolean {
  if (side === 1) {
    if ((kind === 'P' || kind === 'L') && toR === 0) return true;
    if (kind === 'N' && toR <= 1) return true;
  } else {
    if ((kind === 'P' || kind === 'L') && toR === 8) return true;
    if (kind === 'N' && toR >= 7) return true;
  }
  return false;
}

function isIllegalDropRank(side: ShogiSide, kind: ShogiBaseKind, r: number): boolean {
  if (side === 1) {
    if ((kind === 'P' || kind === 'L') && r === 0) return true;
    if (kind === 'N' && r <= 1) return true;
  } else {
    if ((kind === 'P' || kind === 'L') && r === 8) return true;
    if (kind === 'N' && r >= 7) return true;
  }
  return false;
}

// 盤上の駒の擬似合法手（王手放置チェック前）
function getPseudoMoves(
  board: Array<Array<ShogiPiece | null>>,
  r: number,
  c: number
): Array<{ r: number; c: number }> {
  const p = board[r][c];
  if (!p) return [];
  const f = p.side === 1 ? -1 : 1; // 前方向
  const out: Array<{ r: number; c: number }> = [];

  const addStep = (dr: number, dc: number) => {
    const nr = r + dr;
    const nc = c + dc;
    if (nr < 0 || nr >= 9 || nc < 0 || nc >= 9) return;
    const t = board[nr][nc];
    if (!t || t.side !== p.side) out.push({ r: nr, c: nc });
  };

  const addSlide = (dr: number, dc: number) => {
    let nr = r + dr;
    let nc = c + dc;
    while (nr >= 0 && nr < 9 && nc >= 0 && nc < 9) {
      const t = board[nr][nc];
      if (!t) {
        out.push({ r: nr, c: nc });
      } else {
        if (t.side !== p.side) out.push({ r: nr, c: nc });
        break;
      }
      nr += dr;
      nc += dc;
    }
  };

  // 金の動き（成銀・成桂・成香・と も同じ）
  const goldMoves = () => {
    addStep(f, -1);
    addStep(f, 0);
    addStep(f, 1);
    addStep(0, -1);
    addStep(0, 1);
    addStep(-f, 0);
  };

  if (p.promoted && (p.kind === 'S' || p.kind === 'N' || p.kind === 'L' || p.kind === 'P')) {
    goldMoves();
    return out;
  }

  switch (p.kind) {
    case 'K':
      for (let dr = -1; dr <= 1; dr++) {
        for (let dc = -1; dc <= 1; dc++) {
          if (dr !== 0 || dc !== 0) addStep(dr, dc);
        }
      }
      break;
    case 'G':
      goldMoves();
      break;
    case 'S':
      addStep(f, -1);
      addStep(f, 0);
      addStep(f, 1);
      addStep(-f, -1);
      addStep(-f, 1);
      break;
    case 'N':
      addStep(f * 2, -1);
      addStep(f * 2, 1);
      break;
    case 'L':
      addSlide(f, 0);
      break;
    case 'P':
      addStep(f, 0);
      break;
    case 'R':
      addSlide(-1, 0);
      addSlide(1, 0);
      addSlide(0, -1);
      addSlide(0, 1);
      if (p.promoted) {
        // 龍王: 斜め1マスも可
        addStep(-1, -1);
        addStep(-1, 1);
        addStep(1, -1);
        addStep(1, 1);
      }
      break;
    case 'B':
      addSlide(-1, -1);
      addSlide(-1, 1);
      addSlide(1, -1);
      addSlide(1, 1);
      if (p.promoted) {
        // 龍馬: 縦横1マスも可
        addStep(-1, 0);
        addStep(1, 0);
        addStep(0, -1);
        addStep(0, 1);
      }
      break;
  }
  return out;
}

function findKing(board: Array<Array<ShogiPiece | null>>, side: ShogiSide): { r: number; c: number } | null {
  for (let r = 0; r < 9; r++) {
    for (let c = 0; c < 9; c++) {
      const p = board[r][c];
      if (p && p.side === side && p.kind === 'K') return { r, c };
    }
  }
  return null;
}

function isInCheck(board: Array<Array<ShogiPiece | null>>, side: ShogiSide): boolean {
  const k = findKing(board, side);
  if (!k) return true;
  const opp: ShogiSide = side === 1 ? 2 : 1;
  for (let r = 0; r < 9; r++) {
    for (let c = 0; c < 9; c++) {
      const p = board[r][c];
      if (!p || p.side !== opp) continue;
      if (getPseudoMoves(board, r, c).some((m) => m.r === k.r && m.c === k.c)) return true;
    }
  }
  return false;
}

function applyRawMove(
  st: ShogiState,
  move: { fromR?: number; fromC?: number; toR: number; toC: number; promote?: boolean; drop?: ShogiBaseKind }
): ShogiState {
  const next = cloneState(st);
  const side = next.turn;

  if (move.drop) {
    next.board[move.toR][move.toC] = { side, kind: move.drop, promoted: false };
    next.hands[side][move.drop] = Math.max(0, next.hands[side][move.drop] - 1);
  } else if (move.fromR !== undefined && move.fromC !== undefined) {
    const moving = next.board[move.fromR][move.fromC];
    if (!moving) return st;
    const cap = next.board[move.toR][move.toC];
    if (cap && cap.kind !== 'K') {
      next.hands[side][cap.kind] += 1;
    }
    const promoted =
      moving.promoted ||
      (canPromoteKind(moving.kind) &&
        (mustPromote(side, moving.kind, move.toR) || Boolean(move.promote)));
    next.board[move.toR][move.toC] = { side, kind: moving.kind, promoted };
    next.board[move.fromR][move.fromC] = null;
  }
  next.lastMove = { ...move };
  next.turn = side === 1 ? 2 : 1;
  return next;
}

function hasAnyLegalMove(st: ShogiState, side: ShogiSide): boolean {
  // 盤上移動
  for (let r = 0; r < 9; r++) {
    for (let c = 0; c < 9; c++) {
      const p = st.board[r][c];
      if (!p || p.side !== side) continue;
      for (const m of getPseudoMoves(st.board, r, c)) {
        const tmp = applyRawMove({ ...st, turn: side }, { fromR: r, fromC: c, toR: m.r, toC: m.c });
        if (!isInCheck(tmp.board, side)) return true;
      }
    }
  }
  // 持ち駒打ち
  for (const kind of HAND_ORDER) {
    if (st.hands[side][kind] <= 0) continue;
    for (let r = 0; r < 9; r++) {
      for (let c = 0; c < 9; c++) {
        if (st.board[r][c]) continue;
        if (isIllegalDropRank(side, kind, r)) continue;
        if (kind === 'P') {
          let hasUnpromoPawn = false;
          for (let rr = 0; rr < 9; rr++) {
            const fp = st.board[rr][c];
            if (fp && fp.side === side && fp.kind === 'P' && !fp.promoted) hasUnpromoPawn = true;
          }
          if (hasUnpromoPawn) continue;
        }
        const tmp = applyRawMove({ ...st, turn: side }, { drop: kind, toR: r, toC: c });
        if (!isInCheck(tmp.board, side)) return true;
      }
    }
  }
  return false;
}

function getLegalDropsForKind(st: ShogiState, side: ShogiSide, kind: ShogiBaseKind): Array<{ r: number; c: number }> {
  if (st.hands[side][kind] <= 0) return [];
  const opp: ShogiSide = side === 1 ? 2 : 1;
  const out: Array<{ r: number; c: number }> = [];
  for (let r = 0; r < 9; r++) {
    for (let c = 0; c < 9; c++) {
      if (st.board[r][c]) continue;
      if (isIllegalDropRank(side, kind, r)) continue;
      // 二歩禁止
      if (kind === 'P') {
        let nifu = false;
        for (let rr = 0; rr < 9; rr++) {
          const fp = st.board[rr][c];
          if (fp && fp.side === side && fp.kind === 'P' && !fp.promoted) nifu = true;
        }
        if (nifu) continue;
      }
      const tmp = applyRawMove({ ...st, turn: side }, { drop: kind, toR: r, toC: c });
      if (isInCheck(tmp.board, side)) continue;
      // 打ち歩詰め禁止
      if (kind === 'P' && isInCheck(tmp.board, opp) && !hasAnyLegalMove(tmp, opp)) continue;
      out.push({ r, c });
    }
  }
  return out;
}

function getLegalMovesFrom(st: ShogiState, r: number, c: number): Array<{ r: number; c: number }> {
  const p = st.board[r][c];
  if (!p) return [];
  const out: Array<{ r: number; c: number }> = [];
  for (const m of getPseudoMoves(st.board, r, c)) {
    const tmp = applyRawMove({ ...st, turn: p.side }, { fromR: r, fromC: c, toR: m.r, toC: m.c });
    if (!isInCheck(tmp.board, p.side)) out.push(m);
  }
  return out;
}

function evaluateBoard(st: ShogiState, side: ShogiSide): number {
  let score = 0;
  for (let r = 0; r < 9; r++) {
    for (let c = 0; c < 9; c++) {
      const p = st.board[r][c];
      if (!p) continue;
      let val = PIECE_VALUE[p.kind] + (p.promoted ? PROMO_BONUS[p.kind] || 0 : 0);
      // 陣地前進ボーナス
      val += p.side === 1 ? (8 - r) * 3 : r * 3;
      score += p.side === side ? val : -val;
    }
  }
  for (const kind of HAND_ORDER) {
    score += st.hands[side][kind] * (PIECE_VALUE[kind] * 1.08);
    const opp: ShogiSide = side === 1 ? 2 : 1;
    score -= st.hands[opp][kind] * (PIECE_VALUE[kind] * 1.08);
  }
  return score;
}

export const HonShogi9x9: React.FC<HonShogi9x9Props> = ({
  mode,
  mySeat = 1,
  mcTheme = false,
  activeSkin,
  playerName,
  opponentName,
  externalMove,
  onLocalMove,
  externalResetSeq,
}) => {
  const [st, setSt] = useState<ShogiState>(createInitialShogi9x9);
  const [selected, setSelected] = useState<{ r: number; c: number } | null>(null);
  const [selectedDrop, setSelectedDrop] = useState<ShogiBaseKind | null>(null);
  const [pendingPromo, setPendingPromo] = useState<{
    fromR: number;
    fromC: number;
    toR: number;
    toC: number;
  } | null>(null);
  const [tilt3d, setTilt3d] = useState(false);
  const [hopKey, setHopKey] = useState<string | null>(null);
  const [skinMood, setSkinMood] = useState<SkinMood>('idle');
  const [statusMsg, setStatusMsg] = useState<string>('先手の番です（本将棋 9×9）');
  const lastExtSeqRef = React.useRef<number>(0);

  const inCheckSide: ShogiSide | null = useMemo(() => {
    if (st.winner) return null;
    if (isInCheck(st.board, st.turn)) return st.turn;
    return null;
  }, [st]);

  const legalTargets = useMemo(() => {
    if (selectedDrop) return getLegalDropsForKind(st, st.turn, selectedDrop);
    if (selected) return getLegalMovesFrom(st, selected.r, selected.c);
    return [];
  }, [st, selected, selectedDrop]);

  const targetSet = useMemo(() => new Set(legalTargets.map((m) => `${m.r},${m.c}`)), [legalTargets]);

  const commitMove = (
    move: { fromR?: number; fromC?: number; toR: number; toC: number; promote?: boolean; drop?: ShogiBaseKind },
    fromRemote = false
  ) => {
    const mover = st.turn;
    const captured = st.board[move.toR][move.toC];
    const next = applyRawMove(st, move);
    const nextCheck = isInCheck(next.board, next.turn);
    const hasMoves = hasAnyLegalMove(next, next.turn);

    if (!hasMoves) {
      next.winner = mover;
      setStatusMsg(mover === 1 ? '🏆 詰み！先手（あなた）の勝ち！' : '💀 詰み！後手の勝ち…');
      playGameSound(mover === mySeat ? 'win' : 'lose');
      setSkinMood(mover === mySeat ? 'win' : 'lose');
    } else if (nextCheck) {
      setStatusMsg(
        next.turn === 1 ? '⚠ 王手！（先手玉が狙われています）' : '⚡ 王手！後手玉に迫りました！'
      );
      playGameSound('capture');
      setSkinMood(mover === mySeat ? 'deal' : 'think');
    } else {
      if (move.promote) playGameSound('score');
      else if (captured) playGameSound('capture');
      else playGameSound('move');
      setStatusMsg(
        next.turn === 1
          ? `${playerName || '先手'} の番です`
          : mode === 'bot'
          ? 'BOT が思考中...'
          : `${opponentName || '後手'} の番です`
      );
      setSkinMood(mover === mySeat ? 'deal' : 'think');
    }

    setSt(next);
    setSelected(null);
    setSelectedDrop(null);
    setPendingPromo(null);
    setHopKey(`${move.toR},${move.toC}`);
    window.setTimeout(() => setHopKey(null), 380);
    if (!next.winner) {
      window.setTimeout(() => {
        setSkinMood((m) => (m === 'win' || m === 'lose' ? m : 'idle'));
      }, 650);
    }

    if (!fromRemote && mode === 'online' && onLocalMove) {
      onLocalMove({ ...move, player: mover });
    }
  };

  // オンライン同期の受信
  useEffect(() => {
    if (!externalMove || externalMove.seq === lastExtSeqRef.current) return;
    lastExtSeqRef.current = externalMove.seq;
    if (externalMove.player !== st.turn) return;
    commitMove(
      {
        fromR: externalMove.fromR,
        fromC: externalMove.fromC,
        toR: externalMove.toR,
        toC: externalMove.toC,
        promote: externalMove.promote,
        drop: externalMove.drop,
      },
      true
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [externalMove?.seq]);

  // 外部リセット
  useEffect(() => {
    if (externalResetSeq && externalResetSeq > 0) reset();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [externalResetSeq]);

  // BOT AI (2手読み風の評価＋王手回避・成り優先)
  useEffect(() => {
    if (mode !== 'bot' || st.turn !== 2 || st.winner) return;
    setSkinMood('think');
    const timer = window.setTimeout(() => {
      const candidates: Array<{
        move: { fromR?: number; fromC?: number; toR: number; toC: number; promote?: boolean; drop?: ShogiBaseKind };
        score: number;
      }> = [];

      for (let r = 0; r < 9; r++) {
        for (let c = 0; c < 9; c++) {
          const p = st.board[r][c];
          if (!p || p.side !== 2) continue;
          for (const m of getLegalMovesFrom(st, r, c)) {
            const promoAllowed =
              !p.promoted &&
              canPromoteKind(p.kind) &&
              (inPromoZone(2, r) || inPromoZone(2, m.r));
            const promo = promoAllowed; // BOTは有利なら基本成る
            const tmp = applyRawMove(st, { fromR: r, fromC: c, toR: m.r, toC: m.c, promote: promo });
            let sc = evaluateBoard(tmp, 2) + Math.random() * 14;
            if (isInCheck(tmp.board, 1)) sc += 60;
            if (!hasAnyLegalMove(tmp, 1)) sc += 99999;
            candidates.push({
              move: { fromR: r, fromC: c, toR: m.r, toC: m.c, promote: promo },
              score: sc,
            });
          }
        }
      }

      // 持ち駒打ち候補（上限18マスだけサンプル評価）
      for (const kind of HAND_ORDER) {
        if (st.hands[2][kind] <= 0) continue;
        const drops = getLegalDropsForKind(st, 2, kind).slice(0, 22);
        for (const d of drops) {
          const tmp = applyRawMove(st, { drop: kind, toR: d.r, toC: d.c });
          let sc = evaluateBoard(tmp, 2) + Math.random() * 12;
          if (isInCheck(tmp.board, 1)) sc += 75;
          if (!hasAnyLegalMove(tmp, 1)) sc += 99999;
          candidates.push({ move: { drop: kind, toR: d.r, toC: d.c }, score: sc });
        }
      }

      if (candidates.length === 0) {
        setSt((prev) => ({ ...prev, winner: 1 }));
        setStatusMsg('🏆 詰み！あなたの勝ちです！');
        playGameSound('win');
        setSkinMood('win');
        return;
      }

      candidates.sort((a, b) => b.score - a.score);
      const top = candidates.slice(0, Math.min(3, candidates.length));
      const pick = top[Math.floor(Math.random() * (Math.random() < 0.72 ? 1 : top.length))];
      commitMove(pick.move);
    }, 520);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, st.turn, st.winner]);

  const handleCellClick = (r: number, c: number) => {
    if (st.winner || pendingPromo) return;
    if (mode === 'bot' && st.turn !== 1) return;
    if (mode === 'online' && st.turn !== mySeat) return;

    const clickedPiece = st.board[r][c];

    // 打ち駒モード
    if (selectedDrop) {
      if (targetSet.has(`${r},${c}`)) {
        commitMove({ drop: selectedDrop, toR: r, toC: c });
        return;
      }
      if (clickedPiece && clickedPiece.side === st.turn) {
        setSelectedDrop(null);
        setSelected({ r, c });
        playGameSound('click');
        return;
      }
      setSelectedDrop(null);
      return;
    }

    // 移動先クリック
    if (selected && targetSet.has(`${r},${c}`)) {
      const moving = st.board[selected.r][selected.c];
      if (!moving) return;
      const canPromo =
        !moving.promoted &&
        canPromoteKind(moving.kind) &&
        (inPromoZone(moving.side, selected.r) || inPromoZone(moving.side, r));
      if (canPromo && mustPromote(moving.side, moving.kind, r)) {
        commitMove({ fromR: selected.r, fromC: selected.c, toR: r, toC: c, promote: true });
      } else if (canPromo) {
        setPendingPromo({ fromR: selected.r, fromC: selected.c, toR: r, toC: c });
      } else {
        commitMove({ fromR: selected.r, fromC: selected.c, toR: r, toC: c, promote: false });
      }
      return;
    }

    // 自分の駒選択
    if (clickedPiece && clickedPiece.side === st.turn) {
      setSelected({ r, c });
      setSelectedDrop(null);
      playGameSound('click');
    } else {
      setSelected(null);
    }
  };

  const reset = () => {
    playGameSound('shuffle');
    setSt(createInitialShogi9x9());
    setSelected(null);
    setSelectedDrop(null);
    setPendingPromo(null);
    setSkinMood('shuffle');
    setStatusMsg('対局開始！先手（あなた）の番です');
    window.setTimeout(() => setSkinMood('idle'), 900);
  };

  const renderHand = (side: ShogiSide) => {
    const mine =
      (mode === 'local' && st.turn === side) ||
      (mode === 'bot' && side === 1 && st.turn === 1) ||
      (mode === 'online' && side === mySeat && st.turn === mySeat);
    const items = HAND_ORDER.filter((k) => st.hands[side][k] > 0);
    return (
      <div
        className={`rounded-2xl border-2 p-2.5 min-w-[140px] flex flex-wrap gap-1.5 items-center shadow-inner ${
          mcTheme
            ? 'bg-[#6e4b2c] border-[#3d2511]'
            : 'bg-gradient-to-br from-[#c69558] to-[#9a6b35] border-[#5c3d1e]'
        }`}
      >
        <div className="w-full text-[10px] font-black text-amber-50/95 drop-shadow">
          {side === 1 ? '▲ 先手 持ち駒' : '△ 後手 持ち駒'}
        </div>
        {items.length === 0 ? (
          <span className="text-[10px] text-amber-100/60 font-bold">なし</span>
        ) : (
          items.map((k) => {
            const active = selectedDrop === k && st.turn === side;
            return (
              <button
                key={k}
                type="button"
                disabled={!mine || Boolean(st.winner)}
                onClick={() => {
                  if (!mine) return;
                  playGameSound('click');
                  setSelected(null);
                  setSelectedDrop(active ? null : k);
                }}
                className={`relative w-10 h-11 flex items-center justify-center transition-transform ${
                  active ? 'scale-110 -translate-y-1' : mine ? 'hover:-translate-y-0.5 cursor-pointer' : 'opacity-85'
                }`}
              >
                <div
                  className={`w-full h-full flex items-center justify-center font-black text-base shadow-[0_3px_0_#78522b] ${
                    mcTheme
                      ? 'bg-[#f1dca7] border-2 border-[#5c3d1e] rounded-[3px] text-[#1c130a]'
                      : 'frost-shogi-koma bg-gradient-to-b from-[#fae7b5] via-[#edd18d] to-[#d4ad5d] text-[#1a120a]'
                  } ${active ? 'ring-2 ring-amber-300' : ''}`}
                >
                  {KANJI_NORMAL[k]}
                </div>
                {st.hands[side][k] > 1 && (
                  <span className="absolute -bottom-1 -right-1 w-4 h-4 rounded-full bg-stone-900 text-amber-200 text-[9px] font-black flex items-center justify-center border border-amber-300">
                    {st.hands[side][k]}
                  </span>
                )}
              </button>
            );
          })
        )}
      </div>
    );
  };

  return (
    <div className="w-full space-y-4">
      {/* Top Status Bar */}
      <div className="rounded-2xl bg-frost-surface border border-amber-400/35 p-3.5 flex flex-wrap items-center justify-between gap-3 shadow-lg">
        <div className="flex items-center gap-2.5">
          <span className="px-2.5 py-1 rounded-lg bg-amber-500/20 border border-amber-300/40 text-amber-200 text-xs font-black inline-flex items-center gap-1">
            <Crown className="w-3.5 h-3.5" />
            本将棋 9×9
          </span>
          <span
            className={`text-xs font-black ${
              inCheckSide ? 'text-rose-300 animate-pulse' : 'text-white'
            }`}
          >
            {statusMsg}
          </span>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setTilt3d((v) => !v)}
            className={`h-8 px-3 rounded-lg border text-[11px] font-bold inline-flex items-center gap-1 ${
              tilt3d
                ? 'bg-sky-500/20 border-sky-400/50 text-sky-100'
                : 'bg-white/8 border-white/15 text-slate-300'
            }`}
          >
            <Box className="w-3.5 h-3.5" />
            <span>{tilt3d ? '立体3D ON' : '平面 2D'}</span>
          </button>
          <button
            type="button"
            onClick={reset}
            className="h-8 px-3 rounded-lg bg-amber-500 hover:bg-amber-400 text-stone-950 text-[11px] font-black inline-flex items-center gap-1"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>やり直す</span>
          </button>
        </div>
      </div>

      {/* Promotion Choice Modal Bar */}
      {pendingPromo && (
        <div className="rounded-2xl bg-amber-950/90 border-2 border-amber-300 p-3.5 flex flex-wrap items-center justify-center gap-3 shadow-xl">
          <span className="text-sm font-black text-amber-100 flex items-center gap-1.5">
            <Sparkles className="w-4 h-4 text-amber-300" />
            成りますか？
          </span>
          <button
            type="button"
            onClick={() => commitMove({ ...pendingPromo, promote: true })}
            className="h-9 px-5 rounded-xl bg-rose-600 hover:bg-rose-500 border border-white text-white text-xs font-black shadow"
          >
            成る！（{KANJI_PROMOTED[st.board[pendingPromo.fromR][pendingPromo.fromC]!.kind]}）
          </button>
          <button
            type="button"
            onClick={() => commitMove({ ...pendingPromo, promote: false })}
            className="h-9 px-5 rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs font-bold"
          >
            成らない
          </button>
        </div>
      )}

      {/* Main Layout: Board + Minecraft Skin Sidekick */}
      <div className="flex flex-col lg:flex-row items-center lg:items-start justify-center gap-5">
        <div className="flex flex-col items-center gap-3 w-full max-w-[590px]">
          {renderHand(2)}

          {/* Shogi Board Stage */}
          <div className="frost-3d-stage w-full flex justify-center py-2">
            <div
              className={`${tilt3d ? 'frost-3d-board-tilt' : 'frost-3d-board-flat'} p-3.5 sm:p-5 w-full max-w-[590px] ${
                mcTheme
                  ? 'rounded-sm border-[6px] border-[#3d2511] bg-[#8f633a] shadow-[0_14px_0_#3d2511,0_24px_42px_rgba(0,0,0,0.65)]'
                  : 'rounded-xl border-[3px] border-[#7e5324] bg-gradient-to-br from-[#e2ae5c] via-[#d59d49] to-[#c18736] shadow-[0_14px_0_#5c3a17,0_24px_46px_rgba(0,0,0,0.6)]'
              }`}
            >
              {/* 筋ラベル (9..1) */}
              <div className="grid grid-cols-9 pr-5 mb-1">
                {COL_LABELS.map((lbl) => (
                  <div key={lbl} className="text-center text-[11px] font-black text-[#40260f]">
                    {lbl}
                  </div>
                ))}
              </div>

              <div className="flex items-stretch">
                {/* 9x9 Play Grid */}
                <div className="grid grid-cols-9 flex-1 aspect-square border-[2.5px] border-[#3c240d] bg-[#d8a14c]/40 shadow-inner">
                  {st.board.map((rowArr, r) =>
                    rowArr.map((piece, c) => {
                      const isSel = selected?.r === r && selected?.c === c;
                      const isTarget = targetSet.has(`${r},${c}`);
                      const isLast =
                        st.lastMove?.toR === r && st.lastMove?.toC === c;
                      const isKingInCheck =
                        piece?.kind === 'K' && piece.side === inCheckSide;
                      const isHopping = hopKey === `${r},${c}`;
                      const showStar =
                        (r === 2 || r === 5) && (c === 2 || c === 5);

                      return (
                        <button
                          key={`${r}-${c}`}
                          type="button"
                          onClick={() => handleCellClick(r, c)}
                          className={`relative border border-[#4a2e14]/80 flex items-center justify-center transition-colors cursor-pointer ${
                            isLast
                              ? 'bg-[#f4d047]/85'
                              : isSel
                              ? 'bg-sky-300/65'
                              : isKingInCheck
                              ? 'bg-rose-500/75 animate-pulse'
                              : mcTheme
                              ? (r + c) % 2 === 0
                                ? 'bg-[#d4a96a]/90 hover:bg-[#e1b97a]'
                                : 'bg-[#c49654]/90 hover:bg-[#d5a866]'
                              : 'hover:bg-amber-200/35'
                          }`}
                        >
                          {/* 星（伝統4点） */}
                          {showStar && (
                            <span className="pointer-events-none absolute -bottom-[3px] -right-[3px] w-[5px] h-[5px] rounded-full bg-[#3b2310] z-10" />
                          )}

                          {/* 移動可能ターゲット表示 */}
                          {isTarget && (
                            <span
                              className={`pointer-events-none absolute z-20 ${
                                piece
                                  ? 'inset-0.5 border-[3px] border-rose-500 rounded-md'
                                  : 'w-3 h-3 rounded-full bg-emerald-600/85 border border-white shadow'
                              }`}
                            />
                          )}

                          {/* 立体3D将棋駒 */}
                          {piece && (
                            <div
                              className={`relative w-[84%] h-[90%] flex items-center justify-center select-none transition-transform duration-150 ${
                                isHopping ? 'anim-piece-hop z-30' : 'z-10'
                              }`}
                              style={{
                                transform: `${piece.side === 2 ? 'rotate(180deg) ' : ''}${
                                  isSel ? 'translateY(-6px) scale(1.08)' : ''
                                }`,
                              }}
                            >
                              <div
                                className={`w-full h-full flex items-center justify-center font-black leading-none transition-shadow ${
                                  mcTheme
                                    ? 'bg-gradient-to-b from-[#f5e3b8] to-[#cfa45f] border-2 border-[#3b2310] rounded-[3px] shadow-[0_3px_0_#52351a]'
                                    : 'frost-shogi-koma bg-gradient-to-b from-[#fff0c4] via-[#f0d28b] to-[#c99e4b] shadow-[0_4px_0_#7d5824,0_6px_10px_rgba(0,0,0,0.45)]'
                                } ${
                                  piece.promoted ? 'text-[#c81e1e]' : 'text-[#18100a]'
                                } text-[15px] sm:text-[21px]`}
                              >
                                <span className="translate-y-[2px]">
                                  {piece.promoted
                                    ? KANJI_PROMOTED[piece.kind] || KANJI_NORMAL[piece.kind]
                                    : KANJI_NORMAL[piece.kind]}
                                </span>
                              </div>
                            </div>
                          )}
                        </button>
                      );
                    })
                  )}
                </div>

                {/* 段ラベル (一..九) */}
                <div className="flex flex-col justify-around w-4 pl-0.5">
                  {ROW_LABELS.map((lbl) => (
                    <div key={lbl} className="text-[10px] font-black text-[#3b2310] leading-none text-center">
                      {lbl}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {renderHand(1)}
        </div>

        {/* Right: Active Minecraft Skin Mascot cheering / thinking / celebrating! */}
        <div className="flex flex-col items-center gap-3 rounded-2xl bg-frost-surface/85 border border-white/15 p-4 shadow-xl min-w-[186px] shrink-0">
          <div className="text-xs font-black text-amber-200">あなたの対局アバター</div>
          <MinecraftSkinActor
            skin={activeSkin}
            username={playerName}
            mood={skinMood}
            showShuffleCards={false}
          />
          <div className="text-[11px] text-[#B8C5D6] text-center leading-relaxed max-w-[162px]">
            二歩禁止・王手警告・成り選択・打ち歩詰め禁止・詰み判定に完全対応した本格9×9本将棋です。
          </div>
        </div>
      </div>
    </div>
  );
};
