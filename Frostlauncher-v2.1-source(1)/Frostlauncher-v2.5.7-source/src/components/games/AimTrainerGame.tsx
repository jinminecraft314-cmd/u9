import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Crosshair, Play, RotateCcw, Target, Trophy, Zap } from 'lucide-react';
import type { SkinEntry } from '../../types/launcher';
import { MinecraftSkinActor, type SkinMood } from './MinecraftSkinActor';
import { playGameSound } from './gameSound';

type AimMode = 'track' | 'gridshot' | 'flick';
type TargetSize = 'lg' | 'md' | 'sm';
type TrackSpeed = 'slow' | 'normal' | 'fast' | 'random';
type CrosshairColor = 'cyan' | 'lime' | 'white' | 'yellow';
type Phase = 'idle' | 'countdown' | 'playing' | 'done';

interface BestRecord {
  score: number;
  accuracy: number;
  avgMs?: number;
}

type BestMap = Partial<Record<AimMode, BestRecord>>;

interface TargetItem {
  id: number;
  x: number; // % in arena (0-100)
  y: number; // % in arena (0-100)
  cell?: number; // for gridshot
  spawnAt: number;
}

interface HitBurst {
  id: number;
  x: number;
  y: number;
  kind: 'hit' | 'miss';
  label?: string;
  createdAt: number;
}

const STORAGE_KEY = 'frostlauncher:aim-best-v1';
const ARENA_W = 860;
const ARENA_H = 440;
const GRID_COLS = 5;
const GRID_ROWS = 4;

const SIZE_RADIUS_PX: Record<TargetSize, number> = {
  lg: 38,
  md: 28,
  sm: 20,
};

const SIZE_LABELS: Record<TargetSize, string> = {
  lg: '大',
  md: '中',
  sm: '小',
};

const SPEED_LABELS: Record<TrackSpeed, string> = {
  slow: 'ゆっくり',
  normal: 'ふつう',
  fast: '高速',
  random: 'ランダム',
};

const CROSSHAIR_HEX: Record<CrosshairColor, { label: string; color: string }> = {
  cyan: { label: 'シアン', color: '#22d3ee' },
  lime: { label: 'ライム', color: '#4ade80' },
  white: { label: 'ホワイト', color: '#ffffff' },
  yellow: { label: 'イエロー', color: '#facc15' },
};

const MODE_META: Record<AimMode, { label: string; short: string; desc: string }> = {
  track: {
    label: 'トラッキング',
    short: 'ずっと合わせる系',
    desc: '滑らかに動き回るターゲットにクロスヘアを合わせ続けてロック率とスコアを伸ばそう！',
  },
  gridshot: {
    label: 'グリッドショット',
    short: 'クリックする系',
    desc: '同時出現する3つのターゲットを素早く連続クリック！TPS（撃破速度）と命中率に挑戦。',
  },
  flick: {
    label: 'フリック精密',
    short: '単発クリック系',
    desc: '離れた位置に次々現れる1個のターゲットを即座に撃ち抜け！平均反応速度(ms)を鍛えよう。',
  },
};

function loadBestMap(): BestMap {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as BestMap;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function saveBestMap(map: BestMap): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(map));
  } catch {
    // ignore storage errors
  }
}

function gridCellToPercent(cell: number): { x: number; y: number } {
  const c = cell % GRID_COLS;
  const r = Math.floor(cell / GRID_COLS);
  const padX = 16;
  const padY = 18;
  const spanX = 100 - padX * 2;
  const spanY = 100 - padY * 2;
  return {
    x: padX + (spanX * c) / (GRID_COLS - 1),
    y: padY + (spanY * r) / (GRID_ROWS - 1),
  };
}

function pickRandomCell(exclude: Set<number>): number {
  const candidates: number[] = [];
  for (let i = 0; i < GRID_COLS * GRID_ROWS; i++) {
    if (!exclude.has(i)) candidates.push(i);
  }
  return candidates[Math.floor(Math.random() * candidates.length)] ?? 0;
}

function pickFlickPos(prevX?: number, prevY?: number): { x: number; y: number } {
  for (let tries = 0; tries < 25; tries++) {
    const x = 10 + Math.random() * 80;
    const y = 14 + Math.random() * 72;
    if (prevX === undefined || prevY === undefined) return { x, y };
    const dist = Math.hypot(x - prevX, y - prevY);
    if (dist >= 22 && dist <= 72) return { x, y };
  }
  return { x: 18 + Math.random() * 64, y: 20 + Math.random() * 60 };
}

interface AimTrainerGameProps {
  activeSkin?: SkinEntry | null;
  username?: string;
  mcTheme?: boolean;
}

export const AimTrainerGame: React.FC<AimTrainerGameProps> = ({
  activeSkin,
  username = 'Player',
  mcTheme = false,
}) => {
  const [aimMode, setAimMode] = useState<AimMode>('track');
  const [duration, setDuration] = useState<15 | 30 | 60>(30);
  const [size, setSize] = useState<TargetSize>('md');
  const [trackSpeed, setTrackSpeed] = useState<TrackSpeed>('normal');
  const [crosshairColor, setCrosshairColor] = useState<CrosshairColor>('cyan');

  const [phase, setPhase] = useState<Phase>('idle');
  const [countdown, setCountdown] = useState(3);
  const [timeLeft, setTimeLeft] = useState(30);
  const [bestMap, setBestMap] = useState<BestMap>(() => loadBestMap());
  const [isNewBest, setIsNewBest] = useState(false);

  // Shared stats displayed in UI
  const [score, setScore] = useState(0);
  const [hits, setHits] = useState(0);
  const [misses, setMisses] = useState(0);
  const [combo, setCombo] = useState(0);
  const [maxCombo, setMaxCombo] = useState(0);
  const [avgMs, setAvgMs] = useState<number | null>(null);
  const [bestMs, setBestMs] = useState<number | null>(null);
  const [lockRate, setLockRate] = useState(0);
  const [lockedMs, setLockedMs] = useState(0);
  const [isLockedNow, setIsLockedNow] = useState(false);

  // Visual targets & effects
  const [targets, setTargets] = useState<TargetItem[]>([]);
  const [trackPos, setTrackPos] = useState({ x: 50, y: 50 });
  const [cursorPos, setCursorPos] = useState<{ x: number; y: number; inside: boolean }>({
    x: ARENA_W / 2,
    y: ARENA_H / 2,
    inside: false,
  });
  const [bursts, setBursts] = useState<HitBurst[]>([]);

  // Refs for 60fps loop
  const arenaRef = useRef<HTMLDivElement | null>(null);
  const rafRef = useRef<number | null>(null);
  const phaseRef = useRef<Phase>('idle');
  const nextIdRef = useRef(1);
  const burstIdRef = useRef(1);
  const pointerPxRef = useRef<{ x: number; y: number; active: boolean }>({
    x: ARENA_W / 2,
    y: ARENA_H / 2,
    active: false,
  });
  const trackStateRef = useRef({
    x: ARENA_W / 2,
    y: ARENA_H / 2,
    vx: 190,
    vy: 140,
    nextShiftAt: 0,
    lockedMs: 0,
    elapsedMs: 0,
    score: 0,
    streakMs: 0,
    bestStreakMs: 0,
    lastTickSfxAt: 0,
    lastFrameAt: 0,
    startedAt: 0,
  });
  const statsRef = useRef({
    score: 0,
    hits: 0,
    misses: 0,
    combo: 0,
    maxCombo: 0,
    reactions: [] as number[],
  });
  const roundEndRef = useRef(0);
  const lastUiSyncRef = useRef(0);

  phaseRef.current = phase;
  const radiusPx = SIZE_RADIUS_PX[size];
  const crossHex = CROSSHAIR_HEX[crosshairColor].color;

  const stopLoop = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
  }, []);

  const addBurst = useCallback((xPct: number, yPct: number, kind: 'hit' | 'miss', label?: string) => {
    const id = burstIdRef.current++;
    const now = performance.now();
    setBursts((prev) => [...prev.slice(-10), { id, x: xPct, y: yPct, kind, label, createdAt: now }]);
    window.setTimeout(() => {
      setBursts((prev) => prev.filter((b) => b.id !== id));
    }, 460);
  }, []);

  const spawnInitialTargets = useCallback((mode: AimMode) => {
    const now = performance.now();
    if (mode === 'gridshot') {
      const used = new Set<number>();
      const list: TargetItem[] = [];
      for (let i = 0; i < 3; i++) {
        const cell = pickRandomCell(used);
        used.add(cell);
        const pos = gridCellToPercent(cell);
        list.push({ id: nextIdRef.current++, x: pos.x, y: pos.y, cell, spawnAt: now });
      }
      setTargets(list);
    } else if (mode === 'flick') {
      const pos = pickFlickPos();
      setTargets([{ id: nextIdRef.current++, x: pos.x, y: pos.y, spawnAt: now }]);
    } else {
      setTargets([]);
    }
  }, []);

  const finishRound = useCallback(
    (mode: AimMode) => {
      stopLoop();
      setPhase('done');
      setTimeLeft(0);
      setIsLockedNow(false);

      let finalScore = 0;
      let finalAcc = 0;
      let finalAvgMs: number | undefined;

      if (mode === 'track') {
        const t = trackStateRef.current;
        const pct = t.elapsedMs > 0 ? Math.min(100, (t.lockedMs / t.elapsedMs) * 100) : 0;
        finalScore = Math.round(t.score);
        finalAcc = Math.round(pct * 10) / 10;
        setScore(finalScore);
        setLockRate(finalAcc);
        setLockedMs(t.lockedMs);
        setMaxCombo(Math.round(t.bestStreakMs / 100) / 10);
      } else {
        const s = statsRef.current;
        const total = s.hits + s.misses;
        finalScore = s.score;
        finalAcc = total > 0 ? Math.round((s.hits / total) * 1000) / 10 : 0;
        finalAvgMs =
          s.reactions.length > 0
            ? Math.round(s.reactions.reduce((a, b) => a + b, 0) / s.reactions.length)
            : undefined;
        setScore(finalScore);
        setHits(s.hits);
        setMisses(s.misses);
        setMaxCombo(s.maxCombo);
        setAvgMs(finalAvgMs ?? null);
        setBestMs(s.reactions.length > 0 ? Math.min(...s.reactions) : null);
      }

      setBestMap((prev) => {
        const existing = prev[mode];
        if (!existing || finalScore > existing.score) {
          const updated: BestMap = {
            ...prev,
            [mode]: { score: finalScore, accuracy: finalAcc, avgMs: finalAvgMs },
          };
          saveBestMap(updated);
          setIsNewBest(true);
          playGameSound('win');
          return updated;
        }
        setIsNewBest(false);
        playGameSound(finalScore > 0 ? 'score' : 'lose');
        return prev;
      });
    },
    [stopLoop]
  );

  // Main 60fps loop during 'playing'
  useEffect(() => {
    if (phase !== 'playing') return;

    const getSpeedRange = (): [number, number] => {
      if (trackSpeed === 'slow') return [130, 210];
      if (trackSpeed === 'fast') return [310, 460];
      if (trackSpeed === 'random') return [140, 470];
      return [210, 320];
    };

    const nowInit = performance.now();
    roundEndRef.current = nowInit + duration * 1000;
    lastUiSyncRef.current = nowInit;

    if (aimMode === 'track') {
      const [minSpd, maxSpd] = getSpeedRange();
      const angle = Math.random() * Math.PI * 2;
      const spd = minSpd + Math.random() * (maxSpd - minSpd);
      trackStateRef.current = {
        x: ARENA_W / 2,
        y: ARENA_H / 2,
        vx: Math.cos(angle) * spd,
        vy: Math.sin(angle) * spd,
        nextShiftAt: nowInit + 900 + Math.random() * 800,
        lockedMs: 0,
        elapsedMs: 0,
        score: 0,
        streakMs: 0,
        bestStreakMs: 0,
        lastTickSfxAt: nowInit,
        lastFrameAt: nowInit,
        startedAt: nowInit,
      };
      setTrackPos({ x: 50, y: 50 });
    }

    const step = (now: number) => {
      if (phaseRef.current !== 'playing') return;

      const remainMs = roundEndRef.current - now;
      if (remainMs <= 0) {
        finishRound(aimMode);
        return;
      }

      if (aimMode === 'track') {
        const t = trackStateRef.current;
        const dtMs = Math.min(50, Math.max(0, now - t.lastFrameAt));
        const dt = dtMs / 1000;
        t.lastFrameAt = now;
        t.elapsedMs += dtMs;

        // Smooth velocity changes / random strafing
        if (now >= t.nextShiftAt) {
          const [minSpd, maxSpd] = getSpeedRange();
          const newSpd = minSpd + Math.random() * (maxSpd - minSpd);
          const curAngle = Math.atan2(t.vy, t.vx);
          const turn = (Math.random() - 0.5) * Math.PI * (trackSpeed === 'random' ? 1.6 : 1.05);
          const nextAngle = Math.random() < 0.35 ? Math.PI - curAngle + (Math.random() - 0.5) * 0.7 : curAngle + turn;
          t.vx = Math.cos(nextAngle) * newSpd;
          t.vy = Math.sin(nextAngle) * newSpd;
          t.nextShiftAt =
            now +
            (trackSpeed === 'random'
              ? 450 + Math.random() * 900
              : trackSpeed === 'fast'
              ? 650 + Math.random() * 650
              : 1000 + Math.random() * 900);
        }

        // Move and bounce softly inside arena padding
        const pad = radiusPx + 14;
        t.x += t.vx * dt;
        t.y += t.vy * dt;
        if (t.x < pad) {
          t.x = pad;
          t.vx = Math.abs(t.vx);
        } else if (t.x > ARENA_W - pad) {
          t.x = ARENA_W - pad;
          t.vx = -Math.abs(t.vx);
        }
        if (t.y < pad) {
          t.y = pad;
          t.vy = Math.abs(t.vy);
        } else if (t.y > ARENA_H - pad) {
          t.y = ARENA_H - pad;
          t.vy = -Math.abs(t.vy);
        }

        // Check pointer lock-on
        const ptr = pointerPxRef.current;
        const dist = ptr.active ? Math.hypot(ptr.x - t.x, ptr.y - t.y) : Infinity;
        const locked = dist <= radiusPx + 4;
        if (locked) {
          t.lockedMs += dtMs;
          t.streakMs += dtMs;
          if (t.streakMs > t.bestStreakMs) t.bestStreakMs = t.streakMs;
          const mult = 1 + Math.min(2, t.streakMs / 2500);
          t.score += dtMs * 0.25 * mult;
          if (now - t.lastTickSfxAt > 180) {
            playGameSound('tone2');
            t.lastTickSfxAt = now;
          }
        } else {
          t.streakMs = 0;
        }

        setTrackPos({ x: (t.x / ARENA_W) * 100, y: (t.y / ARENA_H) * 100 });
        setIsLockedNow(locked);

        if (now - lastUiSyncRef.current >= 80) {
          lastUiSyncRef.current = now;
          setTimeLeft(Math.max(0, remainMs / 1000));
          setScore(Math.round(t.score));
          setLockedMs(t.lockedMs);
          setLockRate(t.elapsedMs > 0 ? Math.min(100, Math.round((t.lockedMs / t.elapsedMs) * 1000) / 10) : 0);
          setCombo(Math.round(t.streakMs / 100) / 10);
        }
      } else {
        if (now - lastUiSyncRef.current >= 80) {
          lastUiSyncRef.current = now;
          setTimeLeft(Math.max(0, remainMs / 1000));
        }
      }

      rafRef.current = requestAnimationFrame(step);
    };

    rafRef.current = requestAnimationFrame(step);
    return stopLoop;
  }, [phase, aimMode, duration, radiusPx, trackSpeed, finishRound, stopLoop]);

  // Countdown timer
  useEffect(() => {
    if (phase !== 'countdown') return;
    if (countdown <= 0) {
      playGameSound('match');
      setPhase('playing');
      spawnInitialTargets(aimMode);
      return;
    }
    playGameSound('click');
    const t = window.setTimeout(() => setCountdown((c) => c - 1), 460);
    return () => window.clearTimeout(t);
  }, [phase, countdown, aimMode, spawnInitialTargets]);

  const startGame = () => {
    stopLoop();
    setIsNewBest(false);
    setScore(0);
    setHits(0);
    setMisses(0);
    setCombo(0);
    setMaxCombo(0);
    setAvgMs(null);
    setBestMs(null);
    setLockRate(0);
    setLockedMs(0);
    setIsLockedNow(false);
    setTimeLeft(duration);
    setBursts([]);
    setTargets([]);
    statsRef.current = { score: 0, hits: 0, misses: 0, combo: 0, maxCombo: 0, reactions: [] };
    setCountdown(3);
    setPhase('countdown');
  };

  const resetToIdle = () => {
    stopLoop();
    setPhase('idle');
    setTargets([]);
    setBursts([]);
    setTimeLeft(duration);
    setIsLockedNow(false);
  };

  const handleModeChange = (next: AimMode) => {
    if (next === aimMode) return;
    stopLoop();
    setAimMode(next);
    setPhase('idle');
    setTargets([]);
    setBursts([]);
    setIsNewBest(false);
    setScore(0);
    setHits(0);
    setMisses(0);
    setCombo(0);
    setMaxCombo(0);
    setAvgMs(null);
    setBestMs(null);
    setLockRate(0);
    setLockedMs(0);
    setIsLockedNow(false);
    setTimeLeft(duration);
    playGameSound('click');
  };

  const updatePointer = (e: React.PointerEvent<HTMLDivElement>) => {
    const el = arenaRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const nx = Math.max(0, Math.min(ARENA_W, ((e.clientX - rect.left) / rect.width) * ARENA_W));
    const ny = Math.max(0, Math.min(ARENA_H, ((e.clientY - rect.top) / rect.height) * ARENA_H));
    pointerPxRef.current = { x: nx, y: ny, active: true };
    setCursorPos({ x: nx, y: ny, inside: true });
  };

  const handleArenaPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    updatePointer(e);
    if (phase !== 'playing' || aimMode === 'track') return;

    const el = arenaRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const px = ((e.clientX - rect.left) / rect.width) * ARENA_W;
    const py = ((e.clientY - rect.top) / rect.height) * ARENA_H;
    const xPct = (px / ARENA_W) * 100;
    const yPct = (py / ARENA_H) * 100;

    // Check closest target hit in arena virtual pixels
    let hitTarget: TargetItem | null = null;
    let bestDist = Infinity;
    for (const tgt of targets) {
      const tx = (tgt.x / 100) * ARENA_W;
      const ty = (tgt.y / 100) * ARENA_H;
      const d = Math.hypot(px - tx, py - ty);
      if (d <= radiusPx + 5 && d < bestDist) {
        bestDist = d;
        hitTarget = tgt;
      }
    }

    const now = performance.now();
    const s = statsRef.current;

    if (hitTarget) {
      const reactionMs = Math.max(60, Math.round(now - hitTarget.spawnAt));
      s.hits += 1;
      s.combo += 1;
      if (s.combo > s.maxCombo) s.maxCombo = s.combo;
      s.reactions.push(reactionMs);
      const speedBonus = Math.max(0, Math.round((800 - reactionMs) * 0.25));
      const comboMult = 1 + Math.min(2, s.combo * 0.08);
      s.score += Math.round((100 + speedBonus) * comboMult);

      setHits(s.hits);
      setCombo(s.combo);
      setMaxCombo(s.maxCombo);
      setScore(s.score);
      setAvgMs(Math.round(s.reactions.reduce((a, b) => a + b, 0) / s.reactions.length));
      setBestMs(Math.min(...s.reactions));

      playGameSound(s.combo >= 8 ? 'score' : 'hit');
      addBurst(hitTarget.x, hitTarget.y, 'hit', `${reactionMs}ms`);

      if (aimMode === 'gridshot') {
        const usedCells = new Set<number>();
        for (const t of targets) {
          if (t.id !== hitTarget.id && typeof t.cell === 'number') usedCells.add(t.cell);
        }
        const nextCell = pickRandomCell(usedCells);
        const pos = gridCellToPercent(nextCell);
        setTargets((prev) =>
          prev.map((t) =>
            t.id === hitTarget!.id
              ? { id: nextIdRef.current++, x: pos.x, y: pos.y, cell: nextCell, spawnAt: now }
              : t
          )
        );
      } else {
        const pos = pickFlickPos(hitTarget.x, hitTarget.y);
        setTargets([{ id: nextIdRef.current++, x: pos.x, y: pos.y, spawnAt: now }]);
      }
    } else {
      s.misses += 1;
      s.combo = 0;
      s.score = Math.max(0, s.score - 25);
      setMisses(s.misses);
      setCombo(0);
      setScore(s.score);
      playGameSound('error');
      addBurst(xPct, yPct, 'miss');
    }
  };

  const accuracyDisplay = useMemo(() => {
    if (aimMode === 'track') return lockRate;
    const total = hits + misses;
    return total > 0 ? Math.round((hits / total) * 1000) / 10 : 0;
  }, [aimMode, lockRate, hits, misses]);

  const tpsDisplay = useMemo(() => {
    const elapsed = Math.max(0.5, duration - timeLeft);
    return phase === 'idle' ? 0 : Math.round((hits / elapsed) * 100) / 100;
  }, [hits, duration, timeLeft, phase]);

  const skinMood: SkinMood = useMemo(() => {
    if (phase === 'done') return isNewBest || accuracyDisplay >= 65 ? 'win' : 'lose';
    if (phase === 'playing') {
      if (aimMode === 'track') return isLockedNow ? 'win' : 'think';
      return combo >= 5 ? 'win' : 'think';
    }
    return 'idle';
  }, [phase, isNewBest, accuracyDisplay, aimMode, isLockedNow, combo]);

  const skinCaption = useMemo(() => {
    if (phase === 'countdown') return `${countdown}!`;
    if (phase === 'done') return isNewBest ? '新記録だ！' : 'ナイスエイム！';
    if (phase === 'playing') {
      if (aimMode === 'track') return isLockedNow ? 'ロック中！' : '追いかけろ！';
      return combo >= 5 ? `${combo}コンボ！` : '狙って撃て！';
    }
    return '準備OK！';
  }, [phase, countdown, isNewBest, aimMode, isLockedNow, combo]);

  const bestForMode = bestMap[aimMode];

  return (
    <div className="w-full max-w-[1040px] flex flex-col gap-4">
      {/* Mode Switcher */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
        {(['track', 'gridshot', 'flick'] as AimMode[]).map((m) => {
          const meta = MODE_META[m];
          const active = aimMode === m;
          const b = bestMap[m];
          return (
            <button
              key={m}
              type="button"
              onClick={() => handleModeChange(m)}
              className={`p-3.5 rounded-2xl border text-left transition-all ${
                active
                  ? mcTheme
                    ? 'bg-[#36442c] border-[#78c257] shadow-[0_0_0_2px_rgba(120,194,87,0.3)]'
                    : 'bg-[#12243a] border-cyan-400 shadow-[0_0_20px_rgba(34,211,238,0.18)]'
                  : 'bg-[#0b1322]/90 border-white/10 hover:border-white/25'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  {m === 'track' ? (
                    <Crosshair className={`w-4 h-4 ${active ? 'text-cyan-300' : 'text-slate-400'}`} />
                  ) : m === 'gridshot' ? (
                    <Target className={`w-4 h-4 ${active ? 'text-emerald-300' : 'text-slate-400'}`} />
                  ) : (
                    <Zap className={`w-4 h-4 ${active ? 'text-amber-300' : 'text-slate-400'}`} />
                  )}
                  <span className="text-sm font-black text-white">{meta.label}</span>
                </div>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-white/8 text-cyan-200">
                  {meta.short}
                </span>
              </div>
              <div className="mt-1.5 flex items-center justify-between text-[11px] text-slate-400">
                <span>{b ? `自己ベスト: ${b.score.toLocaleString()}` : '未プレイ'}</span>
                {b && (
                  <span className="text-amber-300 font-bold tabular-nums">
                    {m === 'track' ? `追従 ${b.accuracy}%` : `命中 ${b.accuracy}%`}
                  </span>
                )}
              </div>
            </button>
          );
        })}
      </div>

      {/* Settings Row */}
      <div className="rounded-2xl bg-[#0b1322]/90 border border-white/10 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-[11px]">
          <div className="flex items-center gap-1.5">
            <span className="text-slate-400 font-bold">時間</span>
            {([15, 30, 60] as const).map((sec) => (
              <button
                key={sec}
                type="button"
                disabled={phase === 'playing' || phase === 'countdown'}
                onClick={() => {
                  setDuration(sec);
                  setTimeLeft(sec);
                }}
                className={`px-2.5 py-1 rounded-lg font-bold border transition-colors ${
                  duration === sec
                    ? 'bg-cyan-500/25 border-cyan-400 text-cyan-100'
                    : 'bg-white/5 border-white/10 text-slate-300 hover:bg-white/10 disabled:opacity-50'
                }`}
              >
                {sec}秒
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1.5">
            <span className="text-slate-400 font-bold">的サイズ</span>
            {(['lg', 'md', 'sm'] as TargetSize[]).map((sz) => (
              <button
                key={sz}
                type="button"
                disabled={phase === 'playing' || phase === 'countdown'}
                onClick={() => setSize(sz)}
                className={`px-2.5 py-1 rounded-lg font-bold border transition-colors ${
                  size === sz
                    ? 'bg-emerald-500/25 border-emerald-400 text-emerald-100'
                    : 'bg-white/5 border-white/10 text-slate-300 hover:bg-white/10 disabled:opacity-50'
                }`}
              >
                {SIZE_LABELS[sz]}
              </button>
            ))}
          </div>

          {aimMode === 'track' && (
            <div className="flex items-center gap-1.5">
              <span className="text-slate-400 font-bold">速度</span>
              {(['slow', 'normal', 'fast', 'random'] as TrackSpeed[]).map((sp) => (
                <button
                  key={sp}
                  type="button"
                  disabled={phase === 'playing' || phase === 'countdown'}
                  onClick={() => setTrackSpeed(sp)}
                  className={`px-2.5 py-1 rounded-lg font-bold border transition-colors ${
                    trackSpeed === sp
                      ? 'bg-amber-500/25 border-amber-400 text-amber-100'
                      : 'bg-white/5 border-white/10 text-slate-300 hover:bg-white/10 disabled:opacity-50'
                  }`}
                >
                  {SPEED_LABELS[sp]}
                </button>
              ))}
            </div>
          )}

          <div className="flex items-center gap-1.5">
            <span className="text-slate-400 font-bold">照準色</span>
            {(['cyan', 'lime', 'white', 'yellow'] as CrosshairColor[]).map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setCrosshairColor(c)}
                title={CROSSHAIR_HEX[c].label}
                className={`w-6 h-6 rounded-full border-2 transition-transform ${
                  crosshairColor === c ? 'scale-110 border-white shadow' : 'border-white/20 opacity-80 hover:opacity-100'
                }`}
                style={{ backgroundColor: CROSSHAIR_HEX[c].color }}
              />
            ))}
          </div>
        </div>

        <div className="flex items-center gap-2">
          {phase === 'playing' || phase === 'countdown' ? (
            <button
              type="button"
              onClick={resetToIdle}
              className="h-8 px-3 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-bold inline-flex items-center gap-1.5"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>中断</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={startGame}
              className="h-8 px-4 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 text-xs font-black inline-flex items-center gap-1.5 shadow-lg shadow-cyan-500/20"
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              <span>{phase === 'done' ? 'もう一度プレイ' : 'スタート'}</span>
            </button>
          )}
        </div>
      </div>

      {/* Main Arena + Live Stats & Avatar */}
      <div className="flex flex-col lg:flex-row gap-4 items-stretch">
        <div className="flex-1 min-w-0 flex flex-col gap-3">
          {/* HUD Bar */}
          <div className="grid grid-cols-4 gap-2">
            <div className="rounded-xl bg-[#0b1322] border border-white/10 px-3 py-2 text-center">
              <div className="text-[10px] text-slate-400 font-bold">残り時間</div>
              <div className={`text-lg font-black tabular-nums ${timeLeft <= 5 && phase === 'playing' ? 'text-rose-400' : 'text-white'}`}>
                {timeLeft.toFixed(1)}s
              </div>
            </div>
            <div className="rounded-xl bg-[#0b1322] border border-white/10 px-3 py-2 text-center">
              <div className="text-[10px] text-slate-400 font-bold">スコア</div>
              <div className="text-lg font-black tabular-nums text-cyan-300">{score.toLocaleString()}</div>
            </div>
            <div className="rounded-xl bg-[#0b1322] border border-white/10 px-3 py-2 text-center">
              <div className="text-[10px] text-slate-400 font-bold">
                {aimMode === 'track' ? '追従率' : '命中率'}
              </div>
              <div className={`text-lg font-black tabular-nums ${accuracyDisplay >= 75 ? 'text-emerald-300' : 'text-amber-300'}`}>
                {accuracyDisplay}%
              </div>
            </div>
            <div className="rounded-xl bg-[#0b1322] border border-white/10 px-3 py-2 text-center">
              <div className="text-[10px] text-slate-400 font-bold">
                {aimMode === 'track' ? '連続ロック' : '平均反応'}
              </div>
              <div className="text-lg font-black tabular-nums text-white">
                {aimMode === 'track' ? `${combo.toFixed(1)}s` : avgMs ? `${avgMs}ms` : '--'}
              </div>
            </div>
          </div>

          {/* Interactive Shooting Range Arena */}
          <div
            ref={arenaRef}
            onPointerMove={updatePointer}
            onPointerEnter={updatePointer}
            onPointerLeave={() => {
              pointerPxRef.current.active = false;
              setCursorPos((p) => ({ ...p, inside: false }));
            }}
            onPointerDown={handleArenaPointerDown}
            className={`relative w-full aspect-[860/440] rounded-2xl overflow-hidden select-none border-2 transition-colors ${
              phase === 'playing' && aimMode === 'track' && isLockedNow
                ? 'border-emerald-400 shadow-[0_0_28px_rgba(52,211,153,0.3)]'
                : mcTheme
                ? 'border-[#78c257]/70'
                : 'border-cyan-500/35 shadow-2xl'
            } ${phase === 'playing' ? 'cursor-none' : 'cursor-crosshair'}`}
            style={{
              backgroundColor: mcTheme ? '#182417' : '#060c18',
              backgroundImage: mcTheme
                ? 'linear-gradient(rgba(120,194,87,0.09) 1px, transparent 1px), linear-gradient(90deg, rgba(120,194,87,0.09) 1px, transparent 1px)'
                : 'linear-gradient(rgba(56,189,248,0.07) 1px, transparent 1px), linear-gradient(90deg, rgba(56,189,248,0.07) 1px, transparent 1px)',
              backgroundSize: '40px 40px',
            }}
          >
            {/* Subtle center crosshair guide lines */}
            <div className="pointer-events-none absolute inset-x-0 top-1/2 h-px bg-white/5" />
            <div className="pointer-events-none absolute inset-y-0 left-1/2 w-px bg-white/5" />

            {/* Tracking Target */}
            {phase === 'playing' && aimMode === 'track' && (
              <div
                className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 rounded-full flex items-center justify-center transition-[box-shadow,border-color] duration-75"
                style={{
                  left: `${trackPos.x}%`,
                  top: `${trackPos.y}%`,
                  width: `${radiusPx * 2}px`,
                  height: `${radiusPx * 2}px`,
                  background: isLockedNow
                    ? 'radial-gradient(circle at 35% 30%, #bbf7d0 0%, #22c55e 45%, #14532d 100%)'
                    : 'radial-gradient(circle at 35% 30%, #e0f2fe 0%, #06b6d4 48%, #164e63 100%)',
                  boxShadow: isLockedNow
                    ? '0 0 28px rgba(74,222,128,0.85), inset 0 2px 6px rgba(255,255,255,0.65)'
                    : '0 0 20px rgba(34,211,238,0.55), inset 0 2px 6px rgba(255,255,255,0.5)',
                  border: isLockedNow ? '3px solid #dcfce7' : '2px solid rgba(255,255,255,0.75)',
                }}
              >
                <div className="w-[46%] h-[46%] rounded-full border-2 border-white/80 flex items-center justify-center">
                  <div className="w-[40%] h-[40%] rounded-full bg-white shadow" />
                </div>
              </div>
            )}

            {/* Click Targets (Gridshot / Flick) */}
            {phase === 'playing' &&
              aimMode !== 'track' &&
              targets.map((tgt) => (
                <div
                  key={tgt.id}
                  className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 rounded-full flex items-center justify-center animate-in zoom-in-75 duration-75"
                  style={{
                    left: `${tgt.x}%`,
                    top: `${tgt.y}%`,
                    width: `${radiusPx * 2}px`,
                    height: `${radiusPx * 2}px`,
                    background:
                      aimMode === 'gridshot'
                        ? 'radial-gradient(circle at 35% 30%, #ecfeff 0%, #0ea5e9 46%, #0c4a6e 100%)'
                        : 'radial-gradient(circle at 35% 30%, #fef3c7 0%, #f43f5e 48%, #881337 100%)',
                    boxShadow:
                      aimMode === 'gridshot'
                        ? '0 0 18px rgba(14,165,233,0.65), inset 0 2px 6px rgba(255,255,255,0.65)'
                        : '0 0 20px rgba(244,63,94,0.75), inset 0 2px 6px rgba(255,255,255,0.6)',
                    border: '2px solid rgba(255,255,255,0.85)',
                  }}
                >
                  <div className="w-[48%] h-[48%] rounded-full border-2 border-white/85 flex items-center justify-center">
                    <div className="w-[36%] h-[36%] rounded-full bg-white" />
                  </div>
                </div>
              ))}

            {/* Hit / Miss Bursts */}
            {bursts.map((b) => (
              <div
                key={b.id}
                className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2"
                style={{ left: `${b.x}%`, top: `${b.y}%` }}
              >
                <div
                  className={`w-10 h-10 -m-5 rounded-full border-2 animate-ping ${
                    b.kind === 'hit' ? 'border-emerald-300' : 'border-rose-400'
                  }`}
                />
                {b.label && (
                  <div className="absolute left-1/2 -translate-x-1/2 -top-7 text-[11px] font-black text-emerald-200 whitespace-nowrap drop-shadow">
                    {b.label}
                  </div>
                )}
              </div>
            ))}

            {/* Custom SVG Crosshair inside Active Arena */}
            {phase === 'playing' && cursorPos.inside && (
              <svg
                className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 drop-shadow-[0_0_4px_rgba(0,0,0,0.9)]"
                style={{
                  left: `${(cursorPos.x / ARENA_W) * 100}%`,
                  top: `${(cursorPos.y / ARENA_H) * 100}%`,
                }}
                width="30"
                height="30"
                viewBox="0 0 30 30"
              >
                <line x1="15" y1="3" x2="15" y2="10" stroke={crossHex} strokeWidth="2.4" strokeLinecap="round" />
                <line x1="15" y1="20" x2="15" y2="27" stroke={crossHex} strokeWidth="2.4" strokeLinecap="round" />
                <line x1="3" y1="15" x2="10" y2="15" stroke={crossHex} strokeWidth="2.4" strokeLinecap="round" />
                <line x1="20" y1="15" x2="27" y2="15" stroke={crossHex} strokeWidth="2.4" strokeLinecap="round" />
                <circle cx="15" cy="15" r="2" fill={crossHex} />
              </svg>
            )}

            {/* Idle Overlay */}
            {phase === 'idle' && (
              <div className="absolute inset-0 bg-slate-950/65 backdrop-blur-[2px] flex flex-col items-center justify-center p-6 text-center gap-3">
                <div className="w-14 h-14 rounded-2xl bg-cyan-500/20 border border-cyan-400/40 flex items-center justify-center">
                  {aimMode === 'track' ? (
                    <Crosshair className="w-7 h-7 text-cyan-300" />
                  ) : aimMode === 'gridshot' ? (
                    <Target className="w-7 h-7 text-emerald-300" />
                  ) : (
                    <Zap className="w-7 h-7 text-amber-300" />
                  )}
                </div>
                <div className="text-xl font-black text-white">
                  {MODE_META[aimMode].label}（{MODE_META[aimMode].short}）
                </div>
                <p className="text-xs text-slate-300 max-w-md leading-relaxed">
                  {MODE_META[aimMode].desc}
                </p>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    startGame();
                  }}
                  className="mt-2 h-11 px-7 rounded-2xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 text-sm font-black inline-flex items-center gap-2 shadow-lg shadow-cyan-500/30 transition-transform active:scale-95"
                >
                  <Play className="w-4 h-4 fill-current" />
                  <span>トレーニング開始（{duration}秒）</span>
                </button>
              </div>
            )}

            {/* Countdown Overlay */}
            {phase === 'countdown' && (
              <div className="absolute inset-0 bg-slate-950/55 flex items-center justify-center">
                <div className="text-7xl font-black text-cyan-300 drop-shadow-[0_0_24px_rgba(34,211,238,0.8)] animate-pulse tabular-nums">
                  {countdown}
                </div>
              </div>
            )}

            {/* Result Overlay */}
            {phase === 'done' && (
              <div className="absolute inset-0 bg-slate-950/82 backdrop-blur-sm flex flex-col items-center justify-center p-6 text-center gap-4">
                <div className="flex items-center gap-2">
                  <Trophy className="w-6 h-6 text-amber-300" />
                  <span className="text-xl font-black text-white">リザルト</span>
                  {isNewBest && (
                    <span className="px-2.5 py-0.5 rounded-full bg-amber-400/20 border border-amber-300/60 text-amber-200 text-xs font-black">
                      自己ベスト更新！
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 w-full max-w-xl">
                  <div className="rounded-xl bg-white/8 border border-white/10 p-3">
                    <div className="text-[10px] text-slate-400 font-bold">スコア</div>
                    <div className="text-2xl font-black text-cyan-300 tabular-nums">{score.toLocaleString()}</div>
                  </div>
                  <div className="rounded-xl bg-white/8 border border-white/10 p-3">
                    <div className="text-[10px] text-slate-400 font-bold">
                      {aimMode === 'track' ? '追従率' : '命中率'}
                    </div>
                    <div className="text-2xl font-black text-emerald-300 tabular-nums">{accuracyDisplay}%</div>
                  </div>
                  <div className="rounded-xl bg-white/8 border border-white/10 p-3">
                    <div className="text-[10px] text-slate-400 font-bold">
                      {aimMode === 'track' ? 'ロック時間' : '平均反応'}
                    </div>
                    <div className="text-2xl font-black text-white tabular-nums">
                      {aimMode === 'track' ? `${(lockedMs / 1000).toFixed(1)}s` : avgMs ? `${avgMs}ms` : '--'}
                    </div>
                  </div>
                  <div className="rounded-xl bg-white/8 border border-white/10 p-3">
                    <div className="text-[10px] text-slate-400 font-bold">
                      {aimMode === 'track' ? '最大連続ロック' : '最速 / ヒット'}
                    </div>
                    <div className="text-xl font-black text-amber-200 tabular-nums">
                      {aimMode === 'track'
                        ? `${maxCombo.toFixed(1)}s`
                        : bestMs
                        ? `${bestMs}ms`
                        : `${hits}回`}
                    </div>
                  </div>
                </div>

                {aimMode !== 'track' && (
                  <div className="text-xs text-slate-300 font-bold">
                    ヒット: {hits} / ミス: {misses} / 最大コンボ: {maxCombo} / TPS: {tpsDisplay}
                  </div>
                )}

                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    startGame();
                  }}
                  className="h-10 px-6 rounded-2xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 text-sm font-black inline-flex items-center gap-2"
                >
                  <RotateCcw className="w-4 h-4" />
                  <span>もう一度挑戦</span>
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Right Panel: Skin Actor + Quick Metrics */}
        <div className="w-full lg:w-[210px] shrink-0 flex flex-row lg:flex-col items-center justify-between lg:justify-start gap-3 rounded-2xl bg-[#0b1322]/90 border border-white/10 p-4">
          <MinecraftSkinActor
            skin={activeSkin}
            username={username}
            mood={skinMood}
            caption={skinCaption}
            compact
            showShuffleCards={false}
          />
          <div className="w-full space-y-2 text-[11px]">
            <div className="rounded-xl bg-white/5 border border-white/10 px-3 py-2 flex items-center justify-between">
              <span className="text-slate-400 font-bold">自己ベスト</span>
              <span className="font-black text-amber-300 tabular-nums">
                {bestForMode ? bestForMode.score.toLocaleString() : '---'}
              </span>
            </div>
            {aimMode !== 'track' ? (
              <>
                <div className="rounded-xl bg-white/5 border border-white/10 px-3 py-2 flex items-center justify-between">
                  <span className="text-slate-400 font-bold">ヒット / ミス</span>
                  <span className="font-black text-white tabular-nums">
                    <span className="text-emerald-300">{hits}</span> / <span className="text-rose-400">{misses}</span>
                  </span>
                </div>
                <div className="rounded-xl bg-white/5 border border-white/10 px-3 py-2 flex items-center justify-between">
                  <span className="text-slate-400 font-bold">TPS（撃破/秒）</span>
                  <span className="font-black text-cyan-300 tabular-nums">{tpsDisplay.toFixed(2)}</span>
                </div>
              </>
            ) : (
              <div className="rounded-xl bg-white/5 border border-white/10 px-3 py-2 flex items-center justify-between">
                <span className="text-slate-400 font-bold">合計ロック</span>
                <span className="font-black text-emerald-300 tabular-nums">
                  {(lockedMs / 1000).toFixed(1)}s
                </span>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
