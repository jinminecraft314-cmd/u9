import React, { useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  Box,
  Check,
  Copy,
  Dices,
  Download,
  ExternalLink,
  RotateCcw,
  Sparkles,
  Swords,
  Volume2,
} from 'lucide-react';
import type { SkinEntry } from '../../types/launcher';
import { playGameSound } from './gameSound';
import { MinecraftSkinActor, type SkinMood } from './MinecraftSkinActor';

export type NHSide = 1 | 2; // 1 = 青(下・あなた), 2 = 赤(上・相手/BOT)
export type NHTerrain = 'plain' | 'castle1' | 'castle2' | 'mountain' | 'forest' | 'lake' | 'wall';
export type NHUnitKind = 'samurai' | 'catapult' | 'cavalry';

export interface NHUnit {
  id: string;
  side: NHSide;
  kind: NHUnitKind;
  row: number;
  col: number;
}

export interface NinjaHopeGameProps {
  mode: 'bot' | 'local';
  activeSkin?: SkinEntry | null;
  playerName?: string;
  mcTheme?: boolean;
  onDownloadSource?: () => void;
  onCopySource?: () => void;
  sourceCopied?: boolean;
}

export const NH_SIZE = 9; // 公式ベース 9マス × 9マス（完全左右・上下対称）

interface UnitMeta {
  name: string;
  short: string;
  icon: string;
  rps: string;
  rpsIcon: string;
  beats: NHUnitKind;
  losesTo: NHUnitKind;
  passTerrain: string;
  color1: string;
  color2: string;
}

const UNIT_META: Record<NHUnitKind, UnitMeta> = {
  samurai: {
    name: 'サムライ',
    short: '侍',
    icon: '⚔️',
    rps: 'グー',
    rpsIcon: '✊',
    beats: 'catapult',
    losesTo: 'cavalry',
    passTerrain: '湖・森を通れる',
    color1: 'from-sky-500 to-blue-700',
    color2: 'from-rose-500 to-red-700',
  },
  catapult: {
    name: 'カタパルト',
    short: '投',
    icon: '🪨',
    rps: 'チョキ',
    rpsIcon: '✌️',
    beats: 'cavalry',
    losesTo: 'samurai',
    passTerrain: '平地のみ',
    color1: 'from-amber-400 to-amber-600',
    color2: 'from-orange-500 to-rose-600',
  },
  cavalry: {
    name: '騎馬兵',
    short: '騎',
    icon: '🐎',
    rps: 'パー',
    rpsIcon: '✋',
    beats: 'samurai',
    losesTo: 'catapult',
    passTerrain: '山を越えられる',
    color1: 'from-emerald-400 to-teal-700',
    color2: 'from-pink-500 to-fuchsia-700',
  },
};

// 公式ルール準拠（ninjahope.com/game-rules/）の 9×9 対称マップ
function buildBoard(): NHTerrain[][] {
  const b: NHTerrain[][] = Array.from({ length: NH_SIZE }, () =>
    Array<NHTerrain>(NH_SIZE).fill('plain')
  );
  // 城（相手の城に先に入った方が勝ち！）
  b[0][4] = 'castle2'; // 赤の城（上）
  b[8][4] = 'castle1'; // 青の城（下）

  // 石垣（誰も超えられない・攻撃すり抜け×）
  b[2][4] = 'wall';
  b[6][4] = 'wall';

  // 森（サムライだけ通り抜け○・森の中への攻撃○・すり抜け×）
  b[2][1] = 'forest';
  b[2][7] = 'forest';
  b[6][1] = 'forest';
  b[6][7] = 'forest';

  // 山（騎馬兵だけ越えられる○・すり抜け×）— 中央左
  b[4][2] = 'mountain';
  b[4][3] = 'mountain';

  // 湖（サムライだけ通れる○・湖を越えての攻撃○！）— 中央右
  b[4][5] = 'lake';
  b[4][6] = 'lake';

  return b;
}

const BOARD_MAP: NHTerrain[][] = buildBoard();

function createInitialUnits(): NHUnit[] {
  return [
    // 青（下・プレイヤー1）: 3兵種×2体 = 6駒
    { id: 'p1-cav-l', side: 1, kind: 'cavalry', row: 7, col: 1 },
    { id: 'p1-sam-l', side: 1, kind: 'samurai', row: 7, col: 2 },
    { id: 'p1-cat-l', side: 1, kind: 'catapult', row: 7, col: 3 },
    { id: 'p1-cat-r', side: 1, kind: 'catapult', row: 7, col: 5 },
    { id: 'p1-sam-r', side: 1, kind: 'samurai', row: 7, col: 6 },
    { id: 'p1-cav-r', side: 1, kind: 'cavalry', row: 7, col: 7 },
    // 赤（上・プレイヤー2/BOT）: 左右・上下完全鏡像
    { id: 'p2-cav-l', side: 2, kind: 'cavalry', row: 1, col: 1 },
    { id: 'p2-sam-l', side: 2, kind: 'samurai', row: 1, col: 2 },
    { id: 'p2-cat-l', side: 2, kind: 'catapult', row: 1, col: 3 },
    { id: 'p2-cat-r', side: 2, kind: 'catapult', row: 1, col: 5 },
    { id: 'p2-sam-r', side: 2, kind: 'samurai', row: 1, col: 6 },
    { id: 'p2-cav-r', side: 2, kind: 'cavalry', row: 1, col: 7 },
  ];
}

// 地形進入ルール（rule72-zu 100%準拠）
function canEnterTerrain(unit: NHUnit, terrain: NHTerrain): boolean {
  if (terrain === 'plain') return true;
  if (terrain === 'wall') return false; // 石垣は誰も超えられない
  if (terrain === 'mountain') return unit.kind === 'cavalry'; // 山を越えられるのは騎馬だけ
  if (terrain === 'lake') return unit.kind === 'samurai'; // 湖を通れるのはサムライだけ
  if (terrain === 'forest') return unit.kind === 'samurai'; // 森を通り抜けられるのはサムライだけ
  if (terrain === 'castle1') return unit.side === 2; // 相手の城に入ると勝ち！
  if (terrain === 'castle2') return unit.side === 1;
  return false;
}

// 攻撃の射線チェック（rule73-zu & rule74-zu 100%準拠）
function canArrowHit(
  fromR: number,
  fromC: number,
  toR: number,
  toC: number,
  maxRange: number
): boolean {
  const dr = toR - fromR;
  const dc = toC - fromC;
  // タテ・ヨコ直線のみ
  if (dr !== 0 && dc !== 0) return false;
  const dist = Math.abs(dr) + Math.abs(dc);
  if (dist < 1 || dist > maxRange) return false;

  const stepR = Math.sign(dr);
  const stepC = Math.sign(dc);
  for (let i = 1; i < dist; i++) {
    const t = BOARD_MAP[fromR + stepR * i][fromC + stepC * i];
    // 山・森・石垣・城をすり抜けての攻撃は ×（湖を越えての攻撃のみ ○！）
    if (t === 'mountain' || t === 'forest' || t === 'wall' || t === 'castle1' || t === 'castle2') {
      return false;
    }
  }
  // 目標マスの森の中への攻撃は ○！
  return true;
}

// タテ・ヨコ BFS 移動可能マス（障害物＋他駒ブロック考慮）
function getReachableCells(
  unit: NHUnit,
  units: NHUnit[],
  maxSteps: number
): Array<{ row: number; col: number; dist: number }> {
  const occupied = new Set(units.filter((u) => u.id !== unit.id).map((u) => `${u.row},${u.col}`));
  const visited = new Map<string, number>();
  const queue: Array<{ row: number; col: number; dist: number }> = [
    { row: unit.row, col: unit.col, dist: 0 },
  ];
  visited.set(`${unit.row},${unit.col}`, 0);
  const result: Array<{ row: number; col: number; dist: number }> = [];
  const dirs = [
    [-1, 0],
    [1, 0],
    [0, -1],
    [0, 1],
  ];

  while (queue.length > 0) {
    const cur = queue.shift()!;
    if (cur.dist > 0) result.push(cur);
    if (cur.dist >= maxSteps) continue;

    for (const [dr, dc] of dirs) {
      const nr = cur.row + dr;
      const nc = cur.col + dc;
      if (nr < 0 || nr >= NH_SIZE || nc < 0 || nc >= NH_SIZE) continue;
      const key = `${nr},${nc}`;
      if (occupied.has(key)) continue;
      if (!canEnterTerrain(unit, BOARD_MAP[nr][nc])) continue;
      const nextDist = cur.dist + 1;
      if (visited.has(key) && visited.get(key)! <= nextDist) continue;
      visited.set(key, nextDist);
      queue.push({ row: nr, col: nc, dist: nextDist });
    }
  }
  return result;
}

// 攻撃結果（じゃんけん相性）
type ClashResult = 'win' | 'draw' | 'lose';
function resolveClash(attacker: NHUnitKind, defender: NHUnitKind): ClashResult {
  if (attacker === defender) return 'draw';
  if (UNIT_META[attacker].beats === defender) return 'win';
  return 'lose';
}

// 白いサイコロ（実物の面 5, 6, 7, 8）
function rollWhiteDie(): number {
  const faces = [5, 6, 7, 8];
  return faces[Math.floor(Math.random() * faces.length)];
}

// 緑/赤のサイコロ（実物の面 1, 2, 3）
function rollAtkDie(): number {
  return Math.floor(Math.random() * 3) + 1;
}

// 3D風ダイス表示コンポーネント
const DieFace: React.FC<{
  value: number;
  tone: 'white' | 'green' | 'red';
  rolling?: boolean;
  label?: string;
}> = ({ value, tone, rolling, label }) => {
  const cls =
    tone === 'white'
      ? 'bg-gradient-to-br from-white via-slate-50 to-slate-200 text-slate-900 border-slate-300 shadow-[0_6px_0_#94a3b8,0_10px_18px_rgba(0,0,0,0.4)]'
      : tone === 'green'
      ? 'bg-gradient-to-br from-emerald-400 via-emerald-500 to-emerald-700 text-white border-emerald-200 shadow-[0_6px_0_#065f46,0_10px_18px_rgba(0,0,0,0.45)]'
      : 'bg-gradient-to-br from-rose-400 via-red-500 to-red-700 text-white border-rose-200 shadow-[0_6px_0_#7f1d1d,0_10px_18px_rgba(0,0,0,0.45)]';

  return (
    <div className="flex flex-col items-center gap-1">
      <div
        className={`w-12 h-12 rounded-xl border-2 flex items-center justify-center font-black text-2xl select-none transition-transform duration-150 ${cls} ${
          rolling ? 'animate-spin scale-95' : 'hover:-translate-y-0.5'
        }`}
      >
        {value}
      </div>
      {label && <span className="text-[10px] font-bold text-amber-100/90 tracking-wide">{label}</span>}
    </div>
  );
};

interface ArrowFx {
  fromR: number;
  fromC: number;
  toR: number;
  toC: number;
  result: ClashResult;
}

type Phase = 'choose' | 'move' | 'atk_move' | 'atk_shoot' | 'gameover';

export const NinjaHopeGame: React.FC<NinjaHopeGameProps> = ({
  mode,
  activeSkin,
  playerName,
  mcTheme = false,
  onDownloadSource,
  onCopySource,
  sourceCopied,
}) => {
  const [units, setUnits] = useState<NHUnit[]>(createInitialUnits);
  const [turn, setTurn] = useState<NHSide>(1);
  const [phase, setPhase] = useState<Phase>('choose');
  const [rolling, setRolling] = useState(false);
  const [tilt3d, setTilt3d] = useState(false);
  const [hopUnitId, setHopUnitId] = useState<string | null>(null);
  const [skinMood, setSkinMood] = useState<SkinMood>('idle');

  // サイコロ出目
  const [whiteDice, setWhiteDice] = useState<[number, number]>([6, 7]);
  const [greenDie, setGreenDie] = useState<number>(2);
  const [redDie, setRedDie] = useState<number>(2);

  // 選択中
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [winner, setWinner] = useState<NHSide | null>(null);
  const [winReason, setWinReason] = useState<string>('');
  const [statusMsg, setStatusMsg] = useState<string>('「移動サイコロ」か「攻撃サイコロ」を振ろう！');
  const [showRules, setShowRules] = useState<boolean>(true);
  const [arrowFx, setArrowFx] = useState<ArrowFx | null>(null);
  const [lastMovedId, setLastMovedId] = useState<string | null>(null);

  const selectedUnit = useMemo(
    () => units.find((u) => u.id === selectedId) || null,
    [units, selectedId]
  );

  // 移動ステップ上限（公式：白は最大3マス、緑は出目1〜3マス）
  const moveBudget = phase === 'move' ? 3 : phase === 'atk_move' ? greenDie : 0;

  const reachableCells = useMemo(() => {
    if (!selectedUnit || selectedUnit.side !== turn) return [];
    if (phase !== 'move' && phase !== 'atk_move') return [];
    return getReachableCells(selectedUnit, units, moveBudget);
  }, [selectedUnit, units, turn, phase, moveBudget]);

  const reachableMap = useMemo(() => {
    const m = new Map<string, number>();
    for (const c of reachableCells) m.set(`${c.row},${c.col}`, c.dist);
    return m;
  }, [reachableCells]);

  // 攻撃ターゲット候補（atk_shoot フェーズ）
  const attackTargets = useMemo(() => {
    if (phase !== 'atk_shoot' || !selectedUnit || selectedUnit.side !== turn) return [];
    return units.filter(
      (u) =>
        u.side !== turn &&
        canArrowHit(selectedUnit.row, selectedUnit.col, u.row, u.col, redDie)
    );
  }, [phase, selectedUnit, turn, units, redDie]);

  const attackTargetIds = useMemo(() => new Set(attackTargets.map((u) => u.id)), [attackTargets]);

  const checkWinAfterUnits = (nextUnits: NHUnit[], mover: NHSide, reasonIfElim?: string): boolean => {
    const enemyCastle: NHTerrain = mover === 1 ? 'castle2' : 'castle1';
    const invader = nextUnits.find((u) => u.side === mover && BOARD_MAP[u.row][u.col] === enemyCastle);
    if (invader) {
      setWinner(mover);
      setWinReason(`${UNIT_META[invader.kind].name}が敵の城に侵入！`);
      setPhase('gameover');
      setStatusMsg(mover === 1 ? '🏆 勝利！相手の城に入りました！' : '💀 敗北…相手の駒に城へ入られました');
      playGameSound(mover === 1 ? 'win' : 'lose');
      return true;
    }
    const p1Alive = nextUnits.some((u) => u.side === 1);
    const p2Alive = nextUnits.some((u) => u.side === 2);
    if (!p1Alive || !p2Alive) {
      const w: NHSide = p2Alive ? 2 : 1;
      setWinner(w);
      setWinReason(reasonIfElim || '相手の駒を全滅させた！');
      setPhase('gameover');
      setStatusMsg(w === 1 ? '🏆 勝利！相手の駒を全滅！' : '💀 敗北…味方の駒が全滅しました');
      playGameSound(w === 1 ? 'win' : 'lose');
      return true;
    }
    return false;
  };

  const endTurn = (nextUnits?: NHUnit[], nextMsg?: string) => {
    const list = nextUnits ?? units;
    const prevTurn = turn;
    if (checkWinAfterUnits(list, prevTurn)) return;
    const nextSide: NHSide = prevTurn === 1 ? 2 : 1;
    setTurn(nextSide);
    setPhase('choose');
    setSelectedId(null);
    setStatusMsg(
      nextMsg ||
        (nextSide === 1
          ? 'あなたの番！移動か攻撃サイコロを振ろう！'
          : mode === 'bot'
          ? 'BOTが思考中...'
          : '赤プレイヤーの番！サイコロを振ろう！')
    );
  };

  const triggerRollMove = () => {
    if (phase !== 'choose' || rolling) return;
    if (mode === 'bot' && turn === 2) return;
    playGameSound('dice');
    setRolling(true);
    let ticks = 0;
    const iv = window.setInterval(() => {
      setWhiteDice([rollWhiteDie(), rollWhiteDie()]);
      ticks++;
      if (ticks >= 7) {
        window.clearInterval(iv);
        const w1 = rollWhiteDie();
        const w2 = rollWhiteDie();
        setWhiteDice([w1, w2]);
        setRolling(false);
        setPhase('move');
        setSelectedId(null);
        setStatusMsg(`白サイコロ【${w1}・${w2}】！好きな駒をタテ・ヨコ最大3マス動かそう`);
      }
    }, 55);
  };

  const triggerRollAttack = () => {
    if (phase !== 'choose' || rolling) return;
    if (mode === 'bot' && turn === 2) return;
    playGameSound('dice');
    setRolling(true);
    let ticks = 0;
    const iv = window.setInterval(() => {
      setGreenDie(rollAtkDie());
      setRedDie(rollAtkDie());
      ticks++;
      if (ticks >= 7) {
        window.clearInterval(iv);
        const g = rollAtkDie();
        const r = rollAtkDie();
        setGreenDie(g);
        setRedDie(r);
        setRolling(false);
        setPhase('atk_move');
        setSelectedId(null);
        setStatusMsg(`緑【${g}】で駒を最大${g}マス近づけて、赤【${r}】で直線に弓を飛ばそう！`);
      }
    }, 55);
  };

  const fireArrowAt = (attacker: NHUnit, target: NHUnit, currentUnits: NHUnit[]) => {
    const res = resolveClash(attacker.kind, target.kind);
    setArrowFx({
      fromR: attacker.row,
      fromC: attacker.col,
      toR: target.row,
      toC: target.col,
      result: res,
    });
    window.setTimeout(() => setArrowFx(null), 650);

    let nextUnits: NHUnit[] = currentUnits;
    let msg = '';
    if (res === 'win') {
      playGameSound('capture');
      nextUnits = currentUnits.filter((u) => u.id !== target.id);
      msg = `🎯 ${UNIT_META[attacker.kind].name}の勝利！相手の${UNIT_META[target.kind].name}を撃破！`;
    } else if (res === 'draw') {
      playGameSound('boom');
      nextUnits = currentUnits.filter((u) => u.id !== target.id && u.id !== attacker.id);
      msg = `💥 相打ち！${UNIT_META[attacker.kind].name}同士で両方撃破！`;
    } else {
      playGameSound('error');
      nextUnits = currentUnits.filter((u) => u.id !== attacker.id);
      msg = `🛡 反撃された！${UNIT_META[attacker.kind].name}は${UNIT_META[target.kind].name}に敗北…`;
    }
    setUnits(nextUnits);
    endTurn(nextUnits, msg);
  };

  const handleCellClick = (r: number, c: number) => {
    if (phase === 'gameover' || rolling) return;
    if (mode === 'bot' && turn === 2) return;
    const clickedUnit = units.find((u) => u.row === r && u.col === c);

    // 攻撃フェーズ: 敵ターゲットをクリックで弓発射！
    if (phase === 'atk_shoot' && selectedUnit && clickedUnit && attackTargetIds.has(clickedUnit.id)) {
      fireArrowAt(selectedUnit, clickedUnit, units);
      return;
    }

    // 移動 / 攻撃の近づきフェーズ
    if (phase === 'move' || phase === 'atk_move') {
      // 自分の駒を選択・切替
      if (clickedUnit && clickedUnit.side === turn) {
        playGameSound('click');
        setSelectedId(clickedUnit.id);
        return;
      }
      // 移動先クリック
      if (selectedUnit && reachableMap.has(`${r},${c}`)) {
        playGameSound('move');
        const nextUnits = units.map((u) =>
          u.id === selectedUnit.id ? { ...u, row: r, col: c } : u
        );
        setUnits(nextUnits);
        setLastMovedId(selectedUnit.id);
        setHopUnitId(selectedUnit.id);
        setSkinMood('deal');
        window.setTimeout(() => setHopUnitId(null), 380);
        window.setTimeout(() => setSkinMood((m) => (m === 'win' || m === 'lose' ? m : 'idle')), 550);
        if (checkWinAfterUnits(nextUnits, turn)) return;

        if (phase === 'move') {
          endTurn(nextUnits, `${UNIT_META[selectedUnit.kind].name}を移動しました`);
        } else {
          // atk_move -> 同じ駒でそのまま弓を撃つ！
          const movedUnit = { ...selectedUnit, row: r, col: c };
          const hasTarget = nextUnits.some(
            (u) => u.side !== turn && canArrowHit(movedUnit.row, movedUnit.col, u.row, u.col, redDie)
          );
          setSelectedId(selectedUnit.id);
          if (hasTarget) {
            setPhase('atk_shoot');
            setStatusMsg(`赤【${redDie}】射程内に敵あり！赤い枠の敵をクリックして弓を発射！`);
          } else {
            endTurn(nextUnits, `接近完了（射程${redDie}マス内に攻撃できる敵はいませんでした）`);
          }
        }
      }
    }
  };

  // その場から攻撃へ進む（緑サイコロを使わずに撃つ）
  const skipToShootFromHere = () => {
    if (phase !== 'atk_move' || !selectedUnit) return;
    const hasTarget = units.some(
      (u) => u.side !== turn && canArrowHit(selectedUnit.row, selectedUnit.col, u.row, u.col, redDie)
    );
    if (hasTarget) {
      playGameSound('click');
      setPhase('atk_shoot');
      setStatusMsg(`その場から射撃！赤【${redDie}】で光る敵をクリック！`);
    } else {
      playGameSound('error');
      setStatusMsg('この位置からは射程内に敵がいません。先に緑サイコロで近づこう');
    }
  };

  // BOT AI（公式ルール準拠・賢く城を狙いつつ相性の良い敵を撃つ）
  useEffect(() => {
    if (mode !== 'bot' || turn !== 2 || phase === 'gameover') return;
    const timer = window.setTimeout(() => {
      const myUnits = units.filter((u) => u.side === 2);
      const enemyUnits = units.filter((u) => u.side === 1);
      if (myUnits.length === 0 || enemyUnits.length === 0) return;

      // まず城に即到達できるなら迷わず移動！
      const winMove = (() => {
        for (const u of myUnits) {
          const cells = getReachableCells(u, units, 3);
          const castleCell = cells.find((c) => BOARD_MAP[c.row][c.col] === 'castle1');
          if (castleCell) return { unit: u, cell: castleCell };
        }
        return null;
      })();

      if (winMove) {
        playGameSound('dice');
        setWhiteDice([rollWhiteDie(), rollWhiteDie()]);
        const nextUnits = units.map((u) =>
          u.id === winMove.unit.id ? { ...u, row: winMove.cell.row, col: winMove.cell.col } : u
        );
        setUnits(nextUnits);
        setLastMovedId(winMove.unit.id);
        playGameSound('move');
        checkWinAfterUnits(nextUnits, 2);
        return;
      }

      // 攻撃チャンスがあるか判定
      const g = rollAtkDie();
      const r = rollAtkDie();
      let bestAtk: { u: NHUnit; cell: { row: number; col: number }; target: NHUnit; score: number } | null = null;
      for (const u of myUnits) {
        const spots = [{ row: u.row, col: u.col }, ...getReachableCells(u, units, g)];
        for (const sp of spots) {
          for (const t of enemyUnits) {
            if (!canArrowHit(sp.row, sp.col, t.row, t.col, r)) continue;
            const res = resolveClash(u.kind, t.kind);
            if (res === 'lose') continue;
            const sc = (res === 'win' ? 100 : 25) + sp.row * 2;
            if (!bestAtk || sc > bestAtk.score) bestAtk = { u, cell: sp, target: t, score: sc };
          }
        }
      }

      if (bestAtk && Math.random() < 0.78) {
        playGameSound('dice');
        setGreenDie(g);
        setRedDie(r);
        const movedUnits = units.map((u) =>
          u.id === bestAtk!.u.id ? { ...u, row: bestAtk!.cell.row, col: bestAtk!.cell.col } : u
        );
        const movedUnit = { ...bestAtk.u, row: bestAtk.cell.row, col: bestAtk.cell.col };
        setUnits(movedUnits);
        setLastMovedId(movedUnit.id);
        window.setTimeout(() => {
          fireArrowAt(movedUnit, bestAtk!.target, movedUnits);
        }, 320);
        return;
      }

      // 通常の移動（敵城 (8,4) へ近づく）
      playGameSound('dice');
      const w1 = rollWhiteDie();
      const w2 = rollWhiteDie();
      setWhiteDice([w1, w2]);
      let bestMove: { u: NHUnit; cell: { row: number; col: number }; score: number } | null = null;
      for (const u of myUnits) {
        const cells = getReachableCells(u, units, 3);
        for (const c of cells) {
          const distBefore = Math.abs(u.row - 8) + Math.abs(u.col - 4);
          const distAfter = Math.abs(c.row - 8) + Math.abs(c.col - 4);
          const progress = distBefore - distAfter;
          const sc = progress * 10 + c.row * 0.4 + Math.random() * 2;
          if (!bestMove || sc > bestMove.score) bestMove = { u, cell: c, score: sc };
        }
      }
      if (bestMove) {
        playGameSound('move');
        const nextUnits = units.map((u) =>
          u.id === bestMove!.u.id ? { ...u, row: bestMove!.cell.row, col: bestMove!.cell.col } : u
        );
        setUnits(nextUnits);
        setLastMovedId(bestMove.u.id);
        endTurn(nextUnits, `BOTが白【${w1}・${w2}】で${UNIT_META[bestMove.u.kind].name}を進軍させました`);
      } else {
        endTurn(units, 'BOTは動けるマスがなくパスしました');
      }
    }, 680);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, turn, phase]);

  const resetGame = () => {
    playGameSound('shuffle');
    setUnits(createInitialUnits());
    setTurn(1);
    setPhase('choose');
    setSelectedId(null);
    setWinner(null);
    setWinReason('');
    setArrowFx(null);
    setLastMovedId(null);
    setStatusMsg('「移動サイコロ」か「攻撃サイコロ」を振ろう！');
  };

  const p1Count = units.filter((u) => u.side === 1).length;
  const p2Count = units.filter((u) => u.side === 2).length;

  return (
    <div className="space-y-4">
      {/* Top Status & Controls Bar */}
      <div className="rounded-2xl bg-gradient-to-r from-[#1f2937] via-[#2b211a] to-[#1f2937] border border-amber-400/35 p-4 shadow-[0_12px_30px_rgba(0,0,0,0.45)] flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-amber-400 to-orange-600 text-stone-950 font-black text-xl flex items-center justify-center shadow-[0_6px_16px_rgba(245,158,11,0.4)] shrink-0">
            忍
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-base font-black text-white tracking-tight">
                Ninja HOPE（公式9×9盤面）
              </span>
              <span className="px-2 py-0.5 rounded bg-amber-400/20 border border-amber-300/40 text-amber-200 text-[10px] font-bold">
                9マス × 9マス
              </span>
            </div>
            <p className="text-xs text-amber-100/85 mt-0.5 font-medium">{statusMsg}</p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {onDownloadSource && (
            <button
              type="button"
              onClick={onDownloadSource}
              className="h-9 px-3 rounded-xl bg-amber-500/20 hover:bg-amber-500/35 border border-amber-300/40 text-amber-100 text-xs font-bold inline-flex items-center gap-1.5 shadow"
            >
              <Download className="w-3.5 h-3.5" />
              <span>ソースDL (.tsx)</span>
            </button>
          )}
          {onCopySource && (
            <button
              type="button"
              onClick={onCopySource}
              className="h-9 px-3 rounded-xl bg-white/8 hover:bg-white/15 border border-white/15 text-slate-100 text-xs font-bold inline-flex items-center gap-1.5"
            >
              {sourceCopied ? <Check className="w-3.5 h-3.5 text-emerald-300" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{sourceCopied ? 'コピー完了' : 'コードコピー'}</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setTilt3d((v) => !v)}
            className={`h-9 px-3 rounded-xl border text-xs font-bold inline-flex items-center gap-1.5 ${
              tilt3d
                ? 'bg-sky-500/20 border-sky-400/50 text-sky-100'
                : 'bg-white/8 border-white/15 text-slate-200'
            }`}
          >
            <Box className="w-3.5 h-3.5" />
            <span>{tilt3d ? '立体3D' : '平面'}</span>
          </button>
          <button
            type="button"
            onClick={() => setShowRules((v) => !v)}
            className="h-9 px-3 rounded-xl bg-white/8 hover:bg-white/15 border border-white/15 text-white text-xs font-bold inline-flex items-center gap-1.5"
          >
            <BookOpen className="w-3.5 h-3.5" />
            <span>{showRules ? 'ルールを閉じる' : 'ルールを見る'}</span>
          </button>
          <button
            type="button"
            onClick={resetGame}
            className="h-9 px-3.5 rounded-xl bg-white/10 hover:bg-white/20 border border-white/20 text-white text-xs font-bold inline-flex items-center gap-1.5"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>やり直す</span>
          </button>
        </div>
      </div>

      {/* Main Arena Grid */}
      <div className={`grid gap-4 items-start ${showRules ? 'lg:grid-cols-[1fr_320px]' : 'grid-cols-1'}`}>
        {/* Left: Board + Dice Bar */}
        <div className="flex flex-col items-center gap-4">
          {/* Score & Turn Pill Row */}
          <div className="w-full max-w-[660px] flex items-center justify-between gap-3">
            <div
              className={`px-3.5 py-2 rounded-xl border flex items-center gap-2 transition-all shadow-md ${
                turn === 1 && !winner
                  ? 'bg-sky-600/30 border-sky-300 text-white shadow-[0_0_18px_rgba(56,189,248,0.4)] scale-[1.02]'
                  : 'bg-frost-surface border-white/12 text-slate-300'
              }`}
            >
              <span className="w-3.5 h-3.5 rounded-full bg-sky-400 shadow-inner" />
              <span className="text-xs font-black">あなた（青）残 {p1Count}</span>
            </div>
            <div className="text-xs font-black text-amber-200 flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-black/35 border border-amber-400/25">
              <Sparkles className="w-3.5 h-3.5 text-amber-300" />
              <span>{winner ? (winner === 1 ? '青の勝利！' : '赤の勝利！') : turn === 1 ? '青の手番' : '赤の手番'}</span>
            </div>
            <div
              className={`px-3.5 py-2 rounded-xl border flex items-center gap-2 transition-all shadow-md ${
                turn === 2 && !winner
                  ? 'bg-rose-600/30 border-rose-300 text-white shadow-[0_0_18px_rgba(244,63,94,0.4)] scale-[1.02]'
                  : 'bg-frost-surface border-white/12 text-slate-300'
              }`}
            >
              <span className="w-3.5 h-3.5 rounded-full bg-rose-400 shadow-inner" />
              <span className="text-xs font-black">{mode === 'bot' ? 'BOT' : '相手'}（赤）残 {p2Count}</span>
            </div>
          </div>

          {/* 9x9 Traditional / Minecraft Voxel Battlefield Board */}
          <div className="frost-3d-stage w-full flex justify-center">
          <div
            className={`relative p-3 sm:p-4 w-full max-w-[660px] ${
              tilt3d ? 'frost-3d-board-tilt' : 'frost-3d-board-flat'
            } ${
              mcTheme
                ? 'rounded-none border-[6px] border-[#3d2511] shadow-[0_18px_0_#3d2511,0_26px_50px_rgba(0,0,0,0.68)]'
                : 'rounded-3xl border-[6px] border-[#5c3d24] shadow-[0_22px_50px_rgba(0,0,0,0.65),inset_0_2px_12px_rgba(255,235,190,0.2)]'
            }`}
            style={{
              background: mcTheme
                ? 'repeating-conic-gradient(#4d8f34 0% 25%, #417d2b 0% 50%) 0 0 / 32px 32px'
                : 'radial-gradient(circle at 30% 20%, #8ea84f 0%, #6f8939 45%, #556b2e 100%)',
            }}
          >
            {/* Inner subtle parchment-wood frame */}
            <div className="relative rounded-xl overflow-hidden border-2 border-[#3e2a17]/80 shadow-inner">
              <div className="grid grid-cols-9 aspect-square w-full">
                {BOARD_MAP.map((rowArr, r) =>
                  rowArr.map((terrain, c) => {
                    const key = `${r},${c}`;
                    const unit = units.find((u) => u.row === r && u.col === c);
                    const isSelected = unit && unit.id === selectedId;
                    const moveDist = reachableMap.get(key);
                    const isReachable = moveDist !== undefined;
                    const isTarget = unit ? attackTargetIds.has(unit.id) : false;
                    const isCheckerAlt = (r + c) % 2 === 1;
                    const isMoved = unit && unit.id === lastMovedId;

                    // Terrain visual themes matching ninjahope.com board illustration
                    let terrainBg = isCheckerAlt
                      ? 'bg-[#7d9942]/80'
                      : 'bg-[#90ac4e]/85';
                    let terrainOverlay: React.ReactNode = null;

                    if (terrain === 'castle2') {
                      terrainBg = 'bg-gradient-to-b from-rose-900/90 to-rose-700/80';
                      terrainOverlay = (
                        <div className="flex flex-col items-center justify-center leading-none">
                          <span className="text-xl sm:text-2xl drop-shadow-[0_2px_3px_rgba(0,0,0,0.65)]">🏯</span>
                          <span className="text-[8px] sm:text-[9px] font-black text-rose-100 bg-black/55 px-1 rounded mt-0.5">赤城</span>
                        </div>
                      );
                    } else if (terrain === 'castle1') {
                      terrainBg = 'bg-gradient-to-b from-sky-700/80 to-sky-900/90';
                      terrainOverlay = (
                        <div className="flex flex-col items-center justify-center leading-none">
                          <span className="text-xl sm:text-2xl drop-shadow-[0_2px_3px_rgba(0,0,0,0.65)]">🏯</span>
                          <span className="text-[8px] sm:text-[9px] font-black text-sky-100 bg-black/55 px-1 rounded mt-0.5">青城</span>
                        </div>
                      );
                    } else if (terrain === 'wall') {
                      terrainBg = 'bg-gradient-to-br from-stone-400 via-stone-500 to-stone-700';
                      terrainOverlay = (
                        <div className="flex flex-col items-center justify-center leading-none opacity-95">
                          <span className="text-lg sm:text-xl drop-shadow">🧱</span>
                          <span className="text-[8px] font-black text-white/95 drop-shadow">石垣</span>
                        </div>
                      );
                    } else if (terrain === 'mountain') {
                      terrainBg = 'bg-gradient-to-br from-[#9e7348] via-[#7c532e] to-[#56381e]';
                      terrainOverlay = (
                        <div className="flex flex-col items-center justify-center leading-none">
                          <span className="text-xl sm:text-2xl drop-shadow-[0_2px_2px_rgba(0,0,0,0.6)]">⛰️</span>
                          <span className="text-[8px] font-black text-amber-100 drop-shadow">騎馬○</span>
                        </div>
                      );
                    } else if (terrain === 'lake') {
                      terrainBg = 'bg-gradient-to-br from-sky-400 via-blue-500 to-blue-700';
                      terrainOverlay = (
                        <div className="flex flex-col items-center justify-center leading-none">
                          <span className="text-lg sm:text-xl drop-shadow">🌊</span>
                          <span className="text-[8px] font-black text-sky-50 drop-shadow">侍○/弓○</span>
                        </div>
                      );
                    } else if (terrain === 'forest') {
                      terrainBg = 'bg-gradient-to-br from-emerald-600 via-emerald-700 to-green-900';
                      terrainOverlay = (
                        <div className="flex flex-col items-center justify-center leading-none">
                          <span className="text-lg sm:text-xl drop-shadow">🌲</span>
                          <span className="text-[8px] font-black text-emerald-100 drop-shadow">侍○</span>
                        </div>
                      );
                    }

                    // Clash preview badge when targeting an enemy
                    const clashPreview =
                      isTarget && selectedUnit && unit
                        ? resolveClash(selectedUnit.kind, unit.kind)
                        : null;

                    return (
                      <button
                        key={key}
                        type="button"
                        onClick={() => handleCellClick(r, c)}
                        className={`relative border border-[#3f2c1a]/45 flex items-center justify-center transition-all duration-150 ${terrainBg} ${
                          isReachable
                            ? 'cursor-pointer after:absolute after:inset-1 after:rounded-lg after:bg-amber-300/35 after:border-2 after:border-amber-200 hover:brightness-110'
                            : isTarget
                            ? 'cursor-pointer ring-3 ring-inset ring-rose-300 z-20 animate-pulse'
                            : unit && unit.side === turn && (phase === 'move' || phase === 'atk_move')
                            ? 'cursor-pointer hover:brightness-110'
                            : ''
                        }`}
                      >
                        {/* Terrain label behind piece */}
                        {terrainOverlay && (
                          <div className={`absolute inset-0 flex items-center justify-center pointer-events-none ${unit ? 'opacity-45' : ''}`}>
                            {terrainOverlay}
                          </div>
                        )}

                        {/* Step dot */}
                        {isReachable && !unit && (
                          <div className="relative z-10 w-5 h-5 sm:w-6 sm:h-6 rounded-full bg-amber-300/90 border-2 border-white shadow-[0_2px_6px_rgba(0,0,0,0.45)] flex items-center justify-center text-[10px] font-black text-stone-900">
                            {moveDist}
                          </div>
                        )}

                        {/* Unit Piece (Glossy rounded token with crisp shadow & RPS badge!) */}
                        {unit && (
                          <div
                            className={`relative z-10 w-[86%] h-[86%] border-2 border-white bg-gradient-to-b flex flex-col items-center justify-center select-none transition-all duration-150 ${
                              mcTheme ? 'rounded-[3px]' : 'rounded-xl'
                            } ${
                              unit.side === 1 ? UNIT_META[unit.kind].color1 : UNIT_META[unit.kind].color2
                            } ${
                              hopUnitId === unit.id ? 'anim-piece-hop z-30' : ''
                            } ${
                              isSelected
                                ? 'scale-110 -translate-y-1 ring-3 ring-amber-300 shadow-[0_10px_18px_rgba(0,0,0,0.65)]'
                                : isMoved
                                ? 'ring-2 ring-amber-200/80 shadow-[0_6px_12px_rgba(0,0,0,0.5)]'
                                : 'shadow-[0_4px_0_rgba(0,0,0,0.4),0_6px_12px_rgba(0,0,0,0.42)]'
                            }`}
                          >
                            {/* Top gloss sheen */}
                            <div className="absolute inset-x-0.5 top-0.5 h-[36%] rounded-t-lg bg-gradient-to-b from-white/35 to-transparent pointer-events-none" />

                            {/* RPS badge top-right */}
                            <span className="absolute -top-1.5 -right-1.5 w-4 h-4 sm:w-5 sm:h-5 rounded-full bg-white text-[9px] sm:text-[11px] flex items-center justify-center shadow border border-black/20">
                              {UNIT_META[unit.kind].rpsIcon}
                            </span>

                            <span className="text-base sm:text-xl leading-none drop-shadow-[0_1px_2px_rgba(0,0,0,0.6)]">
                              {UNIT_META[unit.kind].icon}
                            </span>
                            <span className="text-[8px] sm:text-[9px] font-black text-white leading-tight drop-shadow-[0_1px_1px_rgba(0,0,0,0.85)]">
                              {UNIT_META[unit.kind].short}
                            </span>

                            {/* Clash result hint badge */}
                            {clashPreview && (
                              <span
                                className={`absolute -bottom-2 px-1.5 py-0.5 rounded-md text-[8px] font-black border border-white shadow whitespace-nowrap z-30 ${
                                  clashPreview === 'win'
                                    ? 'bg-emerald-500 text-white'
                                    : clashPreview === 'draw'
                                    ? 'bg-amber-400 text-stone-950'
                                    : 'bg-slate-800 text-rose-200'
                                }`}
                              >
                                {clashPreview === 'win' ? '有利○' : clashPreview === 'draw' ? '相打△' : '不利×'}
                              </span>
                            )}
                          </div>
                        )}
                      </button>
                    );
                  })
                )}
              </div>

              {/* Arrow flying FX SVG overlay */}
              {arrowFx && (
                <svg
                  className="absolute inset-0 w-full h-full pointer-events-none z-30"
                  viewBox="0 0 90 90"
                >
                  <line
                    x1={arrowFx.fromC * 10 + 5}
                    y1={arrowFx.fromR * 10 + 5}
                    x2={arrowFx.toC * 10 + 5}
                    y2={arrowFx.toR * 10 + 5}
                    stroke={arrowFx.result === 'win' ? '#fde047' : arrowFx.result === 'draw' ? '#fb923c' : '#94a3b8'}
                    strokeWidth="1.4"
                    strokeDasharray="3 1.5"
                  />
                  <circle
                    cx={arrowFx.toC * 10 + 5}
                    cy={arrowFx.toR * 10 + 5}
                    r="4.2"
                    fill={arrowFx.result === 'win' ? '#ef4444' : '#f59e0b'}
                    opacity="0.9"
                  />
                </svg>
              )}
            </div>
          </div>
          </div>

          {/* Interactive Dice & Action Panel */}
          <div className="w-full max-w-[660px] rounded-2xl bg-gradient-to-b from-[#1a2232] to-[#111827] border border-amber-400/30 p-4 shadow-[0_12px_28px_rgba(0,0,0,0.45)] flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <MinecraftSkinActor
                skin={activeSkin}
                username={playerName}
                mood={
                  winner === 1
                    ? 'win'
                    : winner === 2
                    ? 'lose'
                    : rolling
                    ? 'shuffle'
                    : skinMood
                }
                compact
                showShuffleCards={false}
              />
              <div className="flex items-center gap-2 pr-3 border-r border-white/10">
                <DieFace value={whiteDice[0]} tone="white" rolling={rolling && phase === 'choose'} label="白1" />
                <DieFace value={whiteDice[1]} tone="white" rolling={rolling && phase === 'choose'} label="白2" />
              </div>
              <div className="flex items-center gap-2">
                <DieFace value={greenDie} tone="green" rolling={rolling && phase === 'choose'} label="移動" />
                <DieFace value={redDie} tone="red" rolling={rolling && phase === 'choose'} label="弓射程" />
              </div>
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              {phase === 'choose' && (mode === 'local' || turn === 1) && (
                <>
                  <button
                    type="button"
                    onClick={triggerRollMove}
                    disabled={rolling}
                    className="h-11 px-4 rounded-xl bg-gradient-to-b from-white to-slate-200 hover:brightness-105 text-slate-900 border border-slate-300 text-xs font-black inline-flex items-center gap-1.5 shadow-[0_4px_0_#94a3b8] active:translate-y-0.5 cursor-pointer"
                  >
                    <Dices className="w-4 h-4" />
                    <span>移動サイコロ（白2個）</span>
                  </button>
                  <button
                    type="button"
                    onClick={triggerRollAttack}
                    disabled={rolling}
                    className="h-11 px-4 rounded-xl bg-gradient-to-b from-emerald-500 via-rose-500 to-red-600 hover:brightness-110 text-white border border-rose-200/70 text-xs font-black inline-flex items-center gap-1.5 shadow-[0_4px_0_#7f1d1d] active:translate-y-0.5 cursor-pointer"
                  >
                    <Swords className="w-4 h-4" />
                    <span>攻撃サイコロ（緑＆赤）</span>
                  </button>
                </>
              )}

              {phase === 'atk_move' && selectedUnit && (
                <button
                  type="button"
                  onClick={skipToShootFromHere}
                  className="h-10 px-4 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-black inline-flex items-center gap-1.5 shadow"
                >
                  <Swords className="w-3.5 h-3.5" />
                  <span>動かずここから撃つ</span>
                </button>
              )}

              {(phase === 'move' || phase === 'atk_move' || phase === 'atk_shoot') && (
                <button
                  type="button"
                  onClick={() => endTurn(units, 'ターンをパスしました')}
                  className="h-10 px-3.5 rounded-xl bg-white/10 hover:bg-white/20 text-slate-200 text-xs font-bold"
                >
                  パスして終了
                </button>
              )}

              {phase === 'gameover' && (
                <div className="flex items-center gap-3">
                  <span className="text-sm font-black text-amber-300">{winReason}</span>
                  <button
                    type="button"
                    onClick={resetGame}
                    className="h-10 px-4 rounded-xl bg-amber-400 hover:bg-amber-300 text-stone-950 text-xs font-black"
                  >
                    もう1戦する！
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Right: Visual Quick Rule Sheet (crystal clear!) */}
        {showRules && (
          <div className="rounded-2xl bg-frost-surface border border-amber-400/30 p-4 space-y-4 shadow-xl">
            <div className="flex items-center justify-between border-b border-white/10 pb-2.5">
              <div className="flex items-center gap-2 text-sm font-black text-amber-200">
                <Volume2 className="w-4 h-4" />
                <span>公式かんたんルール</span>
              </div>
              <a
                href="https://ninjahope.com/game-rules/"
                target="_blank"
                rel="noopener noreferrer"
                className="text-[11px] font-bold text-sky-300 hover:text-sky-200 inline-flex items-center gap-1"
              >
                <span>公式サイト</span>
                <ExternalLink className="w-3 h-3" />
              </a>
            </div>

            {/* 1. Victory */}
            <div className="space-y-1">
              <div className="text-xs font-black text-white">【1】勝利条件</div>
              <p className="text-[11px] text-[#C5CEDD] leading-relaxed">
                自分の駒を<strong className="text-amber-300">相手の城（🏯）</strong>に先に入れれば勝ち！（または相手の全駒を撃破！）
              </p>
            </div>

            {/* 2. RPS Triangle */}
            <div className="space-y-2">
              <div className="text-xs font-black text-white">【2】駒の関係（じゃんけん）</div>
              <div className="rounded-xl bg-black/30 border border-white/10 p-3 space-y-1.5 text-[11px]">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-sky-200">✊ サムライ（侍）</span>
                  <span className="text-amber-300 font-black">→ 勝ち →</span>
                  <span className="font-bold text-amber-200">✌️ カタパルト</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="font-bold text-amber-200">✌️ カタパルト（投）</span>
                  <span className="text-amber-300 font-black">→ 勝ち →</span>
                  <span className="font-bold text-emerald-200">✋ 騎馬兵</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="font-bold text-emerald-200">✋ 騎馬兵（騎）</span>
                  <span className="text-amber-300 font-black">→ 勝ち →</span>
                  <span className="font-bold text-sky-200">✊ サムライ</span>
                </div>
                <div className="text-[10px] text-rose-200/90 pt-1 border-t border-white/10">
                  ※ 同じ兵種同士は<strong>相打ち（両方撃破）</strong>！
                </div>
              </div>
            </div>

            {/* 3. Dice */}
            <div className="space-y-1.5 text-[11px] text-[#C5CEDD]">
              <div className="text-xs font-black text-white">【3】【4】サイコロの選び方</div>
              <div className="rounded-xl bg-white/6 p-2.5 border border-white/10">
                <div className="font-black text-white mb-0.5">⬜ 移動サイコロ（白2個・目: 5/6/7/8）</div>
                <div>好きな駒を<strong>タテ・ヨコ最大3マス</strong>まで進められる。</div>
              </div>
              <div className="rounded-xl bg-white/6 p-2.5 border border-white/10">
                <div className="font-black text-emerald-200 mb-0.5">🟩🟥 攻撃サイコロ（緑＆赤・目: 1〜3）</div>
                <div><span className="text-emerald-300 font-bold">緑</span>のマス数だけ近づき、<span className="text-rose-300 font-bold">赤</span>の距離まで直線に弓を飛ばす！</div>
              </div>
            </div>

            {/* 4. Terrain */}
            <div className="space-y-1.5 text-[11px]">
              <div className="text-xs font-black text-white">【5】障害物と弓ルール</div>
              <div className="grid grid-cols-2 gap-1.5 text-[10px]">
                <div className="rounded-lg bg-amber-900/35 border border-amber-400/30 p-2">
                  <div className="font-black text-amber-200">⛰️ 山</div>
                  <div className="text-slate-200">移動: 騎馬だけ○</div>
                  <div className="text-rose-300">弓すり抜け: ×</div>
                </div>
                <div className="rounded-lg bg-blue-900/35 border border-sky-400/30 p-2">
                  <div className="font-black text-sky-200">🌊 湖</div>
                  <div className="text-slate-200">移動: サムライ○</div>
                  <div className="text-emerald-300">弓越し射撃: ○</div>
                </div>
                <div className="rounded-lg bg-emerald-900/35 border border-emerald-400/30 p-2">
                  <div className="font-black text-emerald-200">🌲 森</div>
                  <div className="text-slate-200">移動: サムライ○</div>
                  <div className="text-emerald-200">森の中へ攻撃: ○</div>
                </div>
                <div className="rounded-lg bg-stone-800 border border-stone-400/30 p-2">
                  <div className="font-black text-stone-200">🧱 石垣 / 🏯 城</div>
                  <div className="text-slate-200">通過: 誰も不可</div>
                  <div className="text-rose-300">弓すり抜け: ×</div>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
