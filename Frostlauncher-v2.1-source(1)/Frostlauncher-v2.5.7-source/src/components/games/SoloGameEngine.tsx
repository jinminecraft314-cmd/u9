import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Flag, RotateCcw, Star, Trophy } from 'lucide-react';
import type { GameCatalogEntry } from './gameCatalog';
import { playGameSound } from './gameSound';

interface SoloGameEngineProps {
  game: GameCatalogEntry;
  bestScore: number;
  isFavorite: boolean;
  onToggleFavorite: () => void;
  onRecordScore: (score: number) => void;
}

const MEM_PACKS: Record<string, string[]> = {
  mc: ['⛏️', '🗡️', '🛡️', '💎', '🧱', '🔥', '🧨', '🏹', '🪵', '🍎', '🧭', '🧪', '🕯️', '🪨', '⚙️', '📦', '🧊', '⭐'],
  animal: ['🐶', '🐱', '🐭', '🐹', '🐰', '🦊', '🐻', '🐼', '🐨', '🐯', '🦁', '🐮', '🐷', '🐸', '🐵', '🐔', '🐧', '🦉'],
  food: ['🍎', '🍊', '🍋', '🍉', '🍇', '🍓', '🍒', '🍑', '🍍', '🥝', '🍩', '🍪', '🍰', '🧁', '🍫', '🍿', '🍕', '🍔'],
  space: ['🚀', '🛸', '🌍', '🌕', '⭐', '🌟', '☄️', '🪐', '🌌', '👨‍🚀', '🛰️', '🌙', '☀️', '🔭', '💫', '✨', '🌈', '⚡'],
  nature: ['🌲', '🌳', '🌴', '🌵', '🌷', '🌸', '🌹', '🌺', '🌻', '🌼', '🍀', '🍁', '🍂', '🍄', '🌾', '🌿', '🌊', '⛰️'],
  sport: ['⚽', '🏀', '🏈', '⚾', '🎾', '🏐', '🏉', '🎱', '🏓', '🏸', '🥊', '⛳', '🏹', '🎳', '🎯', '🏆', '🥇', '🎮'],
};

function shuffle<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export const SoloGameEngine: React.FC<SoloGameEngineProps> = ({
  game,
  bestScore,
  isFavorite,
  onToggleFavorite,
  onRecordScore,
}) => {
  const accent = String(game.config.accent || '#38bdf8');
  return (
    <div className="space-y-4">
      <div className="rounded-2xl bg-frost-surface border border-[var(--frost-border)] p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div
            className="w-11 h-11 rounded-xl flex items-center justify-center text-2xl border border-white/10"
            style={{ background: `${accent}22` }}
          >
            {game.icon}
          </div>
          <div>
            <div className="text-base font-bold text-white">{game.title}</div>
            <div className="text-xs text-[#9AA4B4]">{game.subtitle}</div>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <div className="px-3 py-1.5 rounded-xl bg-amber-500/15 border border-amber-400/30 text-amber-200 text-xs font-bold inline-flex items-center gap-1.5">
            <Trophy className="w-3.5 h-3.5" />
            <span>BEST: {bestScore}</span>
          </div>
          <button
            type="button"
            onClick={onToggleFavorite}
            className={`h-8 px-3 rounded-xl border text-xs font-bold inline-flex items-center gap-1.5 ${
              isFavorite
                ? 'bg-amber-400/20 border-amber-300/60 text-amber-200'
                : 'bg-white/6 border-white/12 text-[#9AA4B4] hover:text-white'
            }`}
          >
            <Star className={`w-3.5 h-3.5 ${isFavorite ? 'fill-amber-300 text-amber-300' : ''}`} />
            <span>{isFavorite ? 'お気に入り' : '保存'}</span>
          </button>
        </div>
      </div>

      <div className="rounded-2xl bg-frost-surface border border-[var(--frost-border)] p-5 flex flex-col items-center">
        {game.engine === '2048' && <Game2048 key={game.id} size={Number(game.config.size) || 4} target={Number(game.config.target) || 2048} accent={accent} onScore={onRecordScore} />}
        {game.engine === 'minesweeper' && <GameMinesweeper key={game.id} size={Number(game.config.size) || 8} mines={Number(game.config.mines) || 10} accent={accent} onScore={onRecordScore} />}
        {game.engine === 'snake' && <GameSnake key={game.id} grid={Number(game.config.grid) || 12} speedMs={Number(game.config.speedMs) || 120} wrap={Boolean(game.config.wrap)} accent={accent} onScore={onRecordScore} />}
        {game.engine === 'memory' && <GameMemory key={game.id} cols={Number(game.config.cols) || 4} rows={Number(game.config.rows) || 4} pack={String(game.config.pack || 'mc')} onScore={onRecordScore} />}
        {game.engine === 'sliding' && <GameSliding key={game.id} size={Number(game.config.size) || 4} scramble={Number(game.config.scramble) || 40} accent={accent} onScore={onRecordScore} />}
        {game.engine === 'lightsout' && <GameLightsOut key={game.id} size={Number(game.config.size) || 5} clicks={Number(game.config.clicks) || 7} accent={accent} onScore={onRecordScore} />}
        {game.engine === 'math' && <GameMath key={game.id} op={String(game.config.op || 'add')} max={Number(game.config.max) || 20} seconds={Number(game.config.seconds) || 30} onScore={onRecordScore} />}
        {game.engine === 'oddone' && <GameOddOne key={game.id} size={Number(game.config.size) || 4} delta={Number(game.config.delta) || 20} onScore={onRecordScore} />}
        {game.engine === 'reaction' && <GameReaction key={game.id} size={Number(game.config.size) || 4} seconds={Number(game.config.seconds) || 15} creeper={Boolean(game.config.creeper)} accent={accent} onScore={onRecordScore} />}
        {game.engine === 'simon' && <GameSimon key={game.id} onScore={onRecordScore} />}
        {game.engine === 'breakout' && <GameBreakout key={game.id} accent={accent} onScore={onRecordScore} />}
        {game.engine === 'flappy' && <GameFlappy key={game.id} accent={accent} onScore={onRecordScore} />}
      </div>
    </div>
  );
};

/* ---------------- 1. 2048 ---------------- */
const Game2048: React.FC<{ size: number; target: number; accent: string; onScore: (s: number) => void }> = ({ size, target, accent, onScore }) => {
  const spawn = useCallback((b: number[]) => {
    const empty = b.map((v, i) => (v === 0 ? i : -1)).filter((i) => i >= 0);
    if (!empty.length) return b;
    const next = [...b];
    next[empty[Math.floor(Math.random() * empty.length)]] = Math.random() < 0.9 ? 2 : 4;
    return next;
  }, []);

  const init = useCallback(() => spawn(spawn(new Array(size * size).fill(0))), [size, spawn]);
  const [board, setBoard] = useState<number[]>(init);
  const [score, setScore] = useState(0);
  const won = board.some((v) => v >= target);

  const move = useCallback((dir: 'L' | 'R' | 'U' | 'D') => {
    let gained = 0;
    let changed = false;
    const next = [...board];
    const slideLine = (line: number[]) => {
      const nz = line.filter((v) => v !== 0);
      const out: number[] = [];
      for (let i = 0; i < nz.length; i++) {
        if (nz[i] === nz[i + 1]) {
          const m = nz[i] * 2;
          out.push(m);
          gained += m;
          i++;
        } else {
          out.push(nz[i]);
        }
      }
      while (out.length < size) out.push(0);
      return out;
    };
    for (let i = 0; i < size; i++) {
      const idxs: number[] = [];
      for (let j = 0; j < size; j++) {
        idxs.push(dir === 'L' || dir === 'R' ? i * size + j : j * size + i);
      }
      if (dir === 'R' || dir === 'D') idxs.reverse();
      const before = idxs.map((k) => next[k]);
      const after = slideLine(before);
      idxs.forEach((k, p) => {
        if (next[k] !== after[p]) changed = true;
        next[k] = after[p];
      });
    }
    if (!changed) return;
    const withNew = spawn(next);
    const ns = score + gained;
    setBoard(withNew);
    setScore(ns);
    onScore(ns);
  }, [board, score, size, spawn, onScore]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if (k === 'arrowleft' || k === 'a') { e.preventDefault(); move('L'); }
      else if (k === 'arrowright' || k === 'd') { e.preventDefault(); move('R'); }
      else if (k === 'arrowup' || k === 'w') { e.preventDefault(); move('U'); }
      else if (k === 'arrowdown' || k === 's') { e.preventDefault(); move('D'); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [move]);

  return (
    <div className="flex flex-col items-center gap-4">
      <div className="flex items-center gap-4 text-sm font-bold">
        <span className="text-white">スコア: {score}</span>
        {won && <span className="text-amber-300">🎉 {target} 達成！</span>}
        <button type="button" onClick={() => { setBoard(init()); setScore(0); }} className="h-8 px-3 rounded-lg bg-white/10 hover:bg-white/20 text-xs text-white inline-flex items-center gap-1"><RotateCcw className="w-3.5 h-3.5" />リセット</button>
      </div>
      <div className="grid gap-1.5 p-2.5 rounded-2xl bg-[#0c1220] border border-white/10" style={{ gridTemplateColumns: `repeat(${size}, minmax(44px, 60px))` }}>
        {board.map((v, i) => (
          <div key={i} className="aspect-square rounded-lg flex items-center justify-center font-black text-sm sm:text-base transition-colors" style={{ background: v === 0 ? '#182235' : v >= 128 ? accent : `${accent}${Math.min(95, 25 + Math.log2(v) * 12).toString(16).slice(0, 2)}`, color: v === 0 ? 'transparent' : v >= 128 ? '#04101a' : '#fff' }}>
            {v || '.'}
          </div>
        ))}
      </div>
      <div className="grid grid-cols-3 gap-1.5 w-36">
        <div /><button type="button" onClick={() => move('U')} className="h-9 rounded-lg bg-white/10 hover:bg-white/20 text-white font-bold">↑</button><div />
        <button type="button" onClick={() => move('L')} className="h-9 rounded-lg bg-white/10 hover:bg-white/20 text-white font-bold">←</button>
        <button type="button" onClick={() => move('D')} className="h-9 rounded-lg bg-white/10 hover:bg-white/20 text-white font-bold">↓</button>
        <button type="button" onClick={() => move('R')} className="h-9 rounded-lg bg-white/10 hover:bg-white/20 text-white font-bold">→</button>
      </div>
    </div>
  );
};

/* ---------------- 2. MINESWEEPER ---------------- */
const GameMinesweeper: React.FC<{ size: number; mines: number; accent: string; onScore: (s: number) => void }> = ({ size, mines, accent, onScore }) => {
  const build = useCallback(() => {
    const mineSet = new Set<number>();
    while (mineSet.size < Math.min(mines, size * size - 1)) {
      mineSet.add(Math.floor(Math.random() * size * size));
    }
    return { mineSet, rev: new Set<number>(), flags: new Set<number>(), dead: false, won: false };
  }, [size, mines]);

  const [st, setSt] = useState(build);
  const [sec, setSec] = useState(0);

  useEffect(() => {
    if (st.dead || st.won || st.rev.size === 0) return;
    const t = window.setInterval(() => setSec((v) => v + 1), 1000);
    return () => window.clearInterval(t);
  }, [st.dead, st.won, st.rev.size]);

  const countAdj = (idx: number, mineSet: Set<number>) => {
    const r = Math.floor(idx / size), c = idx % size;
    let n = 0;
    for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
      if (!dr && !dc) continue;
      const nr = r + dr, nc = c + dc;
      if (nr >= 0 && nr < size && nc >= 0 && nc < size && mineSet.has(nr * size + nc)) n++;
    }
    return n;
  };

  const reveal = (idx: number) => {
    if (st.dead || st.won || st.flags.has(idx) || st.rev.has(idx)) return;
    if (st.mineSet.has(idx)) {
      setSt({ ...st, dead: true });
      return;
    }
    const nextRev = new Set(st.rev);
    const q = [idx];
    while (q.length) {
      const cur = q.pop()!;
      if (nextRev.has(cur) || st.mineSet.has(cur)) continue;
      nextRev.add(cur);
      if (countAdj(cur, st.mineSet) === 0) {
        const r = Math.floor(cur / size), c = cur % size;
        for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
          const nr = r + dr, nc = c + dc;
          if (nr >= 0 && nr < size && nc >= 0 && nc < size) q.push(nr * size + nc);
        }
      }
    }
    const won = nextRev.size >= size * size - st.mineSet.size;
    if (won) onScore(Math.max(100, 1000 - sec * 5 + mines * 20));
    setSt({ ...st, rev: nextRev, won });
  };

  const toggleFlag = (e: React.MouseEvent, idx: number) => {
    e.preventDefault();
    if (st.dead || st.won || st.rev.has(idx)) return;
    const f = new Set(st.flags);
    if (f.has(idx)) f.delete(idx); else f.add(idx);
    setSt({ ...st, flags: f });
  };

  return (
    <div className="flex flex-col items-center gap-3">
      <div className="flex items-center gap-4 text-xs font-bold">
        <span className="text-white inline-flex items-center gap-1"><Flag className="w-3.5 h-3.5 text-rose-400" />残り地雷: {Math.max(0, st.mineSet.size - st.flags.size)}</span>
        <span className="text-[#9AA4B4] tabular-nums">{sec}秒</span>
        {st.dead && <span className="text-rose-400">💥 爆発！</span>}
        {st.won && <span className="text-emerald-300">🎉 クリア！</span>}
        <button type="button" onClick={() => { setSt(build()); setSec(0); }} className="h-8 px-3 rounded-lg bg-white/10 hover:bg-white/20 text-white">リセット</button>
      </div>
      <div className="grid gap-1 p-2.5 rounded-2xl bg-[#0c1220] border border-white/10" style={{ gridTemplateColumns: `repeat(${size}, minmax(26px, 34px))` }}>
        {Array.from({ length: size * size }).map((_, i) => {
          const isRev = st.rev.has(i);
          const isMine = st.mineSet.has(i);
          const isFlag = st.flags.has(i);
          const adj = countAdj(i, st.mineSet);
          return (
            <button
              key={i}
              type="button"
              onClick={() => reveal(i)}
              onContextMenu={(e) => toggleFlag(e, i)}
              className="aspect-square rounded-md flex items-center justify-center text-xs font-black transition-colors"
              style={{
                background: isRev ? '#0f172a' : st.dead && isMine ? '#7f1d1d' : '#1e293b',
                border: isRev ? '1px solid rgba(255,255,255,0.06)' : `1px solid ${accent}44`,
              }}
            >
              {st.dead && isMine ? '💣' : isFlag ? '🚩' : isRev && adj > 0 ? <span style={{ color: ['#fff', '#38bdf8', '#34d399', '#fb7185', '#c084fc', '#fbbf24'][adj] || '#fff' }}>{adj}</span> : ''}
            </button>
          );
        })}
      </div>
    </div>
  );
};

/* ---------------- 3. SNAKE ---------------- */
const GameSnake: React.FC<{ grid: number; speedMs: number; wrap: boolean; accent: string; onScore: (s: number) => void }> = ({ grid, speedMs, wrap, accent, onScore }) => {
  const [snake, setSnake] = useState<number[]>([Math.floor(grid / 2) * grid + Math.floor(grid / 2)]);
  const [food, setFood] = useState<number>(2);
  const [dead, setDead] = useState(false);
  const dirRef = useRef<'L' | 'R' | 'U' | 'D'>('R');
  const [score, setScore] = useState(0);

  const reset = () => {
    dirRef.current = 'R';
    setSnake([Math.floor(grid / 2) * grid + Math.floor(grid / 2)]);
    setFood(Math.floor(Math.random() * grid * grid));
    setDead(false);
    setScore(0);
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if ((k === 'arrowleft' || k === 'a') && dirRef.current !== 'R') { e.preventDefault(); dirRef.current = 'L'; }
      else if ((k === 'arrowright' || k === 'd') && dirRef.current !== 'L') { e.preventDefault(); dirRef.current = 'R'; }
      else if ((k === 'arrowup' || k === 'w') && dirRef.current !== 'D') { e.preventDefault(); dirRef.current = 'U'; }
      else if ((k === 'arrowdown' || k === 's') && dirRef.current !== 'U') { e.preventDefault(); dirRef.current = 'D'; }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => {
    if (dead) return;
    const t = window.setInterval(() => {
      setSnake((prev) => {
        const head = prev[0];
        let r = Math.floor(head / grid), c = head % grid;
        if (dirRef.current === 'L') c--;
        else if (dirRef.current === 'R') c++;
        else if (dirRef.current === 'U') r--;
        else r++;
        if (wrap) {
          r = (r + grid) % grid;
          c = (c + grid) % grid;
        } else if (r < 0 || r >= grid || c < 0 || c >= grid) {
          setDead(true);
          return prev;
        }
        const nh = r * grid + c;
        if (prev.includes(nh)) {
          setDead(true);
          return prev;
        }
        const next = [nh, ...prev];
        if (nh === food) {
          setScore((s) => { const ns = s + 10; onScore(ns); return ns; });
          let nf = Math.floor(Math.random() * grid * grid);
          while (next.includes(nf)) nf = (nf + 1) % (grid * grid);
          setFood(nf);
        } else {
          next.pop();
        }
        return next;
      });
    }, speedMs);
    return () => window.clearInterval(t);
  }, [dead, grid, speedMs, wrap, food, onScore]);

  return (
    <div className="flex flex-col items-center gap-3">
      <div className="flex items-center gap-4 text-xs font-bold">
        <span className="text-white">スコア: {score}</span>
        {dead && <span className="text-rose-400">ゲームオーバー！</span>}
        <button type="button" onClick={reset} className="h-8 px-3 rounded-lg bg-white/10 hover:bg-white/20 text-white">リセット</button>
      </div>
      <div className="grid gap-[2px] p-2 rounded-2xl bg-[#0a0f1c] border border-white/10" style={{ gridTemplateColumns: `repeat(${grid}, minmax(18px, 24px))` }}>
        {Array.from({ length: grid * grid }).map((_, i) => {
          const isHead = snake[0] === i;
          const isBody = snake.includes(i);
          const isFood = food === i;
          return (
            <div key={i} className="aspect-square rounded-[3px]" style={{ background: isHead ? '#fff' : isBody ? accent : isFood ? '#f43f5e' : '#131d2f' }} />
          );
        })}
      </div>
      <div className="grid grid-cols-3 gap-1.5 w-36">
        <div /><button type="button" onClick={() => { if (dirRef.current !== 'D') dirRef.current = 'U'; }} className="h-9 rounded-lg bg-white/10 text-white font-bold">↑</button><div />
        <button type="button" onClick={() => { if (dirRef.current !== 'R') dirRef.current = 'L'; }} className="h-9 rounded-lg bg-white/10 text-white font-bold">←</button>
        <button type="button" onClick={() => { if (dirRef.current !== 'U') dirRef.current = 'D'; }} className="h-9 rounded-lg bg-white/10 text-white font-bold">↓</button>
        <button type="button" onClick={() => { if (dirRef.current !== 'L') dirRef.current = 'R'; }} className="h-9 rounded-lg bg-white/10 text-white font-bold">→</button>
      </div>
    </div>
  );
};

/* ---------------- 4. MEMORY ---------------- */
const GameMemory: React.FC<{ cols: number; rows: number; pack: string; onScore: (s: number) => void }> = ({ cols, rows, pack, onScore }) => {
  const build = useCallback(() => {
    const pairs = (cols * rows) / 2;
    const icons = (MEM_PACKS[pack] || MEM_PACKS.mc).slice(0, pairs);
    return shuffle([...icons, ...icons]);
  }, [cols, rows, pack]);
  const [cards, setCards] = useState<string[]>(build);
  const [open, setOpen] = useState<number[]>([]);
  const [matched, setMatched] = useState<Set<number>>(new Set());
  const [moves, setMoves] = useState(0);

  const pick = (i: number) => {
    if (open.length >= 2 || open.includes(i) || matched.has(i)) return;
    const next = [...open, i];
    setOpen(next);
    if (next.length === 2) {
      setMoves((m) => m + 1);
      if (cards[next[0]] === cards[next[1]]) {
        const nm = new Set(matched);
        nm.add(next[0]); nm.add(next[1]);
        setMatched(nm);
        setOpen([]);
        if (nm.size === cards.length) onScore(Math.max(100, 1000 - moves * 15));
      } else {
        window.setTimeout(() => setOpen([]), 650);
      }
    }
  };

  return (
    <div className="flex flex-col items-center gap-3">
      <div className="flex items-center gap-4 text-xs font-bold">
        <span className="text-white">手数: {moves}</span>
        <span className="text-emerald-300">{matched.size / 2} / {cards.length / 2} ペア</span>
        <button type="button" onClick={() => { setCards(build()); setOpen([]); setMatched(new Set()); setMoves(0); }} className="h-8 px-3 rounded-lg bg-white/10 text-white">リセット</button>
      </div>
      <div className="grid gap-2" style={{ gridTemplateColumns: `repeat(${cols}, minmax(48px, 64px))` }}>
        {cards.map((icon, i) => {
          const show = open.includes(i) || matched.has(i);
          return (
            <button key={i} type="button" onClick={() => pick(i)} className={`aspect-square rounded-xl border text-2xl flex items-center justify-center transition-all ${show ? 'bg-[#1e293b] border-frost-ice' : 'bg-[#0f172a] border-white/10 hover:border-white/30'}`}>
              {show ? icon : '?'}
            </button>
          );
        })}
      </div>
    </div>
  );
};

/* ---------------- 5. SLIDING PUZZLE ---------------- */
const GameSliding: React.FC<{ size: number; scramble: number; accent: string; onScore: (s: number) => void }> = ({ size, scramble, accent, onScore }) => {
  const build = useCallback(() => {
    const arr = Array.from({ length: size * size }, (_, i) => (i + 1) % (size * size));
    let zero = arr.length - 1;
    for (let s = 0; s < scramble; s++) {
      const r = Math.floor(zero / size), c = zero % size;
      const nbs: number[] = [];
      if (r > 0) nbs.push(zero - size);
      if (r < size - 1) nbs.push(zero + size);
      if (c > 0) nbs.push(zero - 1);
      if (c < size - 1) nbs.push(zero + 1);
      const pick = nbs[Math.floor(Math.random() * nbs.length)];
      [arr[zero], arr[pick]] = [arr[pick], arr[zero]];
      zero = pick;
    }
    return arr;
  }, [size, scramble]);

  const [tiles, setTiles] = useState<number[]>(build);
  const [moves, setMoves] = useState(0);
  const solved = tiles.every((v, i) => v === (i + 1) % tiles.length);

  const clickTile = (idx: number) => {
    const zero = tiles.indexOf(0);
    const r1 = Math.floor(idx / size), c1 = idx % size;
    const r2 = Math.floor(zero / size), c2 = zero % size;
    if (Math.abs(r1 - r2) + Math.abs(c1 - c2) !== 1) return;
    const next = [...tiles];
    [next[idx], next[zero]] = [next[zero], next[idx]];
    setTiles(next);
    const nm = moves + 1;
    setMoves(nm);
    if (next.every((v, i) => v === (i + 1) % next.length)) onScore(Math.max(100, 1200 - nm * 5));
  };

  return (
    <div className="flex flex-col items-center gap-3">
      <div className="flex items-center gap-4 text-xs font-bold">
        <span className="text-white">手数: {moves}</span>
        {solved && <span className="text-emerald-300">🎉 クリア！</span>}
        <button type="button" onClick={() => { setTiles(build()); setMoves(0); }} className="h-8 px-3 rounded-lg bg-white/10 text-white">シャッフル</button>
      </div>
      <div className="grid gap-1.5 p-2.5 rounded-2xl bg-[#0c1220] border border-white/10" style={{ gridTemplateColumns: `repeat(${size}, minmax(48px, 64px))` }}>
        {tiles.map((v, i) => (
          <button key={i} type="button" onClick={() => clickTile(i)} className="aspect-square rounded-xl font-black text-lg transition-all" style={{ background: v === 0 ? 'transparent' : `${accent}33`, border: v === 0 ? '1px dashed rgba(255,255,255,0.08)' : `1px solid ${accent}88`, color: '#fff' }}>
            {v || ''}
          </button>
        ))}
      </div>
    </div>
  );
};

/* ---------------- 6. LIGHTS OUT ---------------- */
const GameLightsOut: React.FC<{ size: number; clicks: number; accent: string; onScore: (s: number) => void }> = ({ size, clicks, accent, onScore }) => {
  const toggleAt = (arr: boolean[], idx: number) => {
    const next = [...arr];
    const r = Math.floor(idx / size), c = idx % size;
    [[0, 0], [-1, 0], [1, 0], [0, -1], [0, 1]].forEach(([dr, dc]) => {
      const nr = r + dr, nc = c + dc;
      if (nr >= 0 && nr < size && nc >= 0 && nc < size) next[nr * size + nc] = !next[nr * size + nc];
    });
    return next;
  };
  const build = useCallback(() => {
    let arr = new Array(size * size).fill(false);
    for (let i = 0; i < clicks; i++) arr = toggleAt(arr, Math.floor(Math.random() * arr.length));
    if (arr.every((v) => !v)) arr = toggleAt(arr, 0);
    return arr;
  }, [size, clicks]);

  const [lights, setLights] = useState<boolean[]>(build);
  const [moves, setMoves] = useState(0);
  const won = lights.every((v) => !v);

  return (
    <div className="flex flex-col items-center gap-3">
      <div className="flex items-center gap-4 text-xs font-bold">
        <span className="text-white">タップ数: {moves}</span>
        {won && <span className="text-emerald-300">🎉 全消灯クリア！</span>}
        <button type="button" onClick={() => { setLights(build()); setMoves(0); }} className="h-8 px-3 rounded-lg bg-white/10 text-white">リセット</button>
      </div>
      <div className="grid gap-1.5 p-2.5 rounded-2xl bg-[#0c1220] border border-white/10" style={{ gridTemplateColumns: `repeat(${size}, minmax(38px, 54px))` }}>
        {lights.map((on, i) => (
          <button key={i} type="button" onClick={() => { const n = toggleAt(lights, i); setLights(n); setMoves((m) => m + 1); if (n.every((v) => !v)) onScore(Math.max(100, 900 - moves * 20)); }} className="aspect-square rounded-xl border transition-all" style={{ background: on ? accent : '#182235', borderColor: on ? '#fff' : 'rgba(255,255,255,0.08)', boxShadow: on ? `0 0 14px ${accent}99` : 'none' }} />
        ))}
      </div>
    </div>
  );
};

/* ---------------- 7. MATH SPRINT ---------------- */
const GameMath: React.FC<{ op: string; max: number; seconds: number; onScore: (s: number) => void }> = ({ op, max, seconds, onScore }) => {
  const makeQ = useCallback(() => {
    const ops = op === 'mix' ? ['add', 'sub', 'mul', 'div'] : [op];
    const kind = ops[Math.floor(Math.random() * ops.length)];
    let a = Math.floor(Math.random() * max) + 1;
    let b = Math.floor(Math.random() * max) + 1;
    let ans = a + b, sym = '+';
    if (kind === 'sub') { if (b > a) [a, b] = [b, a]; ans = a - b; sym = '−'; }
    else if (kind === 'mul') { a = Math.max(2, Math.floor(Math.random() * Math.min(15, max)) + 1); b = Math.max(2, Math.floor(Math.random() * 12) + 1); ans = a * b; sym = '×'; }
    else if (kind === 'div') { b = Math.max(2, Math.floor(Math.random() * 12) + 1); ans = Math.floor(Math.random() * Math.min(12, max)) + 1; a = ans * b; sym = '÷'; }
    const choices = new Set<number>([ans]);
    while (choices.size < 4) choices.add(Math.max(0, ans + (Math.floor(Math.random() * 9) - 4) * (kind === 'mul' ? b : 1)));
    return { text: `${a} ${sym} ${b} = ?`, ans, choices: shuffle(Array.from(choices)) };
  }, [op, max]);

  const [q, setQ] = useState(makeQ);
  const [left, setLeft] = useState(seconds);
  const [score, setScore] = useState(0);
  const [running, setRunning] = useState(true);

  useEffect(() => {
    if (!running) return;
    if (left <= 0) { setRunning(false); onScore(score); return; }
    const t = window.setTimeout(() => setLeft((v) => v - 1), 1000);
    return () => window.clearTimeout(t);
  }, [left, running, score, onScore]);

  return (
    <div className="flex flex-col items-center gap-4 w-full max-w-sm">
      <div className="flex items-center justify-between w-full text-xs font-bold">
        <span className="text-white">スコア: {score}</span>
        <span className="text-amber-300 tabular-nums">残り {left}秒</span>
        <button type="button" onClick={() => { setLeft(seconds); setScore(0); setQ(makeQ()); setRunning(true); }} className="h-7 px-3 rounded-lg bg-white/10 text-white">再開</button>
      </div>
      <div className="text-4xl font-black text-white py-4">{q.text}</div>
      <div className="grid grid-cols-2 gap-3 w-full">
        {q.choices.map((c) => (
          <button key={c} type="button" disabled={!running} onClick={() => { if (c === q.ans) setScore((s) => s + 10); setQ(makeQ()); }} className="h-14 rounded-xl bg-[#182235] hover:bg-frost-blue/70 border border-white/15 text-xl font-black text-white disabled:opacity-40">
            {c}
          </button>
        ))}
      </div>
    </div>
  );
};

/* ---------------- 8. ODD ONE OUT ---------------- */
const GameOddOne: React.FC<{ size: number; delta: number; onScore: (s: number) => void }> = ({ size, delta, onScore }) => {
  const gen = useCallback(() => {
    const h = Math.floor(Math.random() * 360);
    const l = 48;
    return {
      odd: Math.floor(Math.random() * size * size),
      base: `hsl(${h} 65% ${l}%)`,
      diff: `hsl(${h} 65% ${Math.min(82, l + Math.max(5, Math.round(delta * 0.45)))}%)`,
    };
  }, [size, delta]);

  const [round, setRound] = useState(gen);
  const [score, setScore] = useState(0);
  return (
    <div className="flex flex-col items-center gap-3">
      <div className="flex items-center gap-4 text-xs font-bold">
        <span className="text-white">連続正解: {score}</span>
        <button type="button" onClick={() => { setScore(0); setRound(gen()); }} className="h-8 px-3 rounded-lg bg-white/10 text-white">リセット</button>
      </div>
      <div className="grid gap-1.5" style={{ gridTemplateColumns: `repeat(${size}, minmax(36px, 58px))` }}>
        {Array.from({ length: size * size }).map((_, i) => (
          <button key={i} type="button" onClick={() => { if (i === round.odd) { const ns = score + 1; setScore(ns); onScore(ns * 10); playGameSound('score'); } else { setScore(0); playGameSound('lose'); } setRound(gen()); }} className="aspect-square rounded-xl transition-transform hover:scale-95" style={{ background: i === round.odd ? round.diff : round.base }} />
        ))}
      </div>
    </div>
  );
};

/* ---------------- 9. REACTION / CREEPER WHACK ---------------- */
const GameReaction: React.FC<{ size: number; seconds: number; creeper: boolean; accent: string; onScore: (s: number) => void }> = ({ size, seconds, creeper, accent, onScore }) => {
  const [target, setTarget] = useState<number>(() => Math.floor(Math.random() * size * size));
  const [left, setLeft] = useState(seconds);
  const [score, setScore] = useState(0);
  const [running, setRunning] = useState(true);

  useEffect(() => {
    if (!running) return;
    if (left <= 0) { setRunning(false); onScore(score); return; }
    const t = window.setTimeout(() => setLeft((v) => v - 1), 1000);
    return () => window.clearTimeout(t);
  }, [left, running, score, onScore]);

  const hit = (i: number) => {
    if (!running) return;
    if (i === target) {
      playGameSound('score');
      setScore((s) => s + 10);
      setTarget((prev) => {
        let next = Math.floor(Math.random() * size * size);
        if (next === prev) next = (next + 1) % (size * size);
        return next;
      });
    } else {
      playGameSound('click');
    }
  };

  return (
    <div className="flex flex-col items-center gap-3">
      <div className="flex items-center gap-4 text-xs font-bold">
        <span className="text-white">スコア: {score}</span>
        <span className="text-amber-300 tabular-nums">残り {left}秒</span>
        <button type="button" onClick={() => { playGameSound('click'); setLeft(seconds); setScore(0); setRunning(true); setTarget(Math.floor(Math.random() * size * size)); }} className="h-8 px-3 rounded-lg bg-white/10 text-white">もう一度</button>
      </div>
      <div className="grid gap-1.5" style={{ gridTemplateColumns: `repeat(${size}, minmax(36px, 54px))` }}>
        {Array.from({ length: size * size }).map((_, i) => {
          const active = running && i === target;
          return (
            <button key={i} type="button" onClick={() => hit(i)} className="aspect-square rounded-xl border flex items-center justify-center text-xl transition-all" style={{ background: active ? accent : '#131d2f', borderColor: active ? '#fff' : 'rgba(255,255,255,0.08)' }}>
              {active ? (creeper ? '🟢' : '🎯') : ''}
            </button>
          );
        })}
      </div>
    </div>
  );
};

/* ---------------- 10. SIMON MEMORY (光と音) ---------------- */
const SIMON_COLORS = ['#34d399', '#ef4444', '#facc15', '#38bdf8'];
const SIMON_TONES = ['tone0', 'tone1', 'tone2', 'tone3'] as const;

const GameSimon: React.FC<{ onScore: (s: number) => void }> = ({ onScore }) => {
  const [seq, setSeq] = useState<number[]>([]);
  const [step, setStep] = useState(0);
  const [lit, setLit] = useState<number | null>(null);
  const [showing, setShowing] = useState(false);
  const [status, setStatus] = useState('スタートを押してください');

  const playSeq = async (target: number[]) => {
    setShowing(true);
    setStatus(`覚えてください (${target.length}音)`);
    for (let i = 0; i < target.length; i++) {
      const idx = target[i];
      await new Promise((r) => setTimeout(r, 220));
      setLit(idx);
      playGameSound(SIMON_TONES[idx]);
      await new Promise((r) => setTimeout(r, 380));
      setLit(null);
    }
    setShowing(false);
    setStep(0);
    setStatus('同じ順番でタップ！');
  };

  const start = () => {
    const first = [Math.floor(Math.random() * 4)];
    setSeq(first);
    void playSeq(first);
  };

  const press = (idx: number) => {
    if (showing || seq.length === 0) return;
    setLit(idx);
    playGameSound(SIMON_TONES[idx]);
    window.setTimeout(() => setLit(null), 180);
    if (seq[step] !== idx) {
      playGameSound('lose');
      setStatus(`ミス！記録: ${seq.length - 1} ラウンド`);
      onScore((seq.length - 1) * 10);
      setSeq([]);
      return;
    }
    if (step + 1 === seq.length) {
      const score = seq.length * 10;
      onScore(score);
      const next = [...seq, Math.floor(Math.random() * 4)];
      setSeq(next);
      window.setTimeout(() => void playSeq(next), 550);
    } else {
      setStep((s) => s + 1);
    }
  };

  return (
    <div className="flex flex-col items-center gap-4">
      <div className="flex items-center gap-3 text-xs font-bold">
        <span className="text-white">{status}</span>
        <button type="button" onClick={start} className="h-8 px-3.5 rounded-lg bg-purple-500 hover:bg-purple-400 text-white">
          {seq.length ? 'やり直す' : 'スタート'}
        </button>
      </div>
      <div className="grid grid-cols-2 gap-3 p-4 rounded-2xl bg-[#070b14] border border-white/10">
        {SIMON_COLORS.map((col, idx) => (
          <button
            key={idx}
            type="button"
            disabled={showing || seq.length === 0}
            onClick={() => press(idx)}
            className="w-28 h-28 rounded-2xl transition-all duration-100 border border-white/15"
            style={{
              background: col,
              opacity: lit === idx ? 1 : 0.42,
              transform: lit === idx ? 'scale(1.04)' : 'scale(1)',
              boxShadow: lit === idx ? `0 0 28px ${col}` : 'none',
            }}
          />
        ))}
      </div>
    </div>
  );
};

/* ---------------- 11. BREAKOUT (ブロック崩し) ---------------- */
const GameBreakout: React.FC<{ accent: string; onScore: (s: number) => void }> = ({ accent, onScore }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [score, setScore] = useState(0);
  const [state, setState] = useState<'ready' | 'playing' | 'won' | 'over'>('ready');
  const [runId, setRunId] = useState(0);

  useEffect(() => {
    if (state !== 'playing') return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const W = 420;
    const H = 300;
    let paddleX = W / 2 - 42;
    const paddleW = 84;
    let bx = W / 2;
    let by = H - 40;
    let dx = 2.6 * (Math.random() < 0.5 ? 1 : -1);
    let dy = -2.8;
    let curScore = 0;

    const rows = 4;
    const cols = 8;
    const bricks: Array<{ x: number; y: number; w: number; h: number; alive: boolean; c: string }> = [];
    const palette = ['#fb7185', '#fb923c', '#facc15', accent];
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        bricks.push({ x: 14 + c * 49, y: 26 + r * 20, w: 44, h: 14, alive: true, c: palette[r % palette.length] });
      }
    }

    const keys = { left: false, right: false };
    const onKey = (e: KeyboardEvent, down: boolean) => {
      if (e.key === 'ArrowLeft' || e.key.toLowerCase() === 'a') keys.left = down;
      if (e.key === 'ArrowRight' || e.key.toLowerCase() === 'd') keys.right = down;
    };
    const kd = (e: KeyboardEvent) => onKey(e, true);
    const ku = (e: KeyboardEvent) => onKey(e, false);
    const onMove = (e: MouseEvent) => {
      const rect = canvas.getBoundingClientRect();
      paddleX = Math.max(0, Math.min(W - paddleW, ((e.clientX - rect.left) / rect.width) * W - paddleW / 2));
    };
    window.addEventListener('keydown', kd);
    window.addEventListener('keyup', ku);
    canvas.addEventListener('mousemove', onMove);

    let raf = 0;
    const loop = () => {
      if (keys.left) paddleX = Math.max(0, paddleX - 5.5);
      if (keys.right) paddleX = Math.min(W - paddleW, paddleX + 5.5);

      bx += dx;
      by += dy;
      if (bx < 6 || bx > W - 6) { dx = -dx; playGameSound('click'); }
      if (by < 6) { dy = -dy; playGameSound('click'); }
      if (by > H - 22 && bx >= paddleX && bx <= paddleX + paddleW && dy > 0) {
        const hit = (bx - (paddleX + paddleW / 2)) / (paddleW / 2);
        dx = hit * 3.8;
        dy = -Math.abs(dy);
        playGameSound('move');
      }
      if (by > H) {
        playGameSound('lose');
        onScore(curScore);
        setState('over');
        return;
      }

      for (const br of bricks) {
        if (!br.alive) continue;
        if (bx > br.x && bx < br.x + br.w && by > br.y && by < br.y + br.h) {
          br.alive = false;
          dy = -dy;
          curScore += 10;
          setScore(curScore);
          playGameSound('score');
          break;
        }
      }

      if (bricks.every((b) => !b.alive)) {
        playGameSound('win');
        onScore(curScore + 100);
        setState('won');
        return;
      }

      ctx.fillStyle = '#070b14';
      ctx.fillRect(0, 0, W, H);
      for (const br of bricks) {
        if (!br.alive) continue;
        ctx.fillStyle = br.c;
        ctx.fillRect(br.x, br.y, br.w, br.h);
      }
      ctx.fillStyle = '#e2e8f0';
      ctx.fillRect(paddleX, H - 18, paddleW, 9);
      ctx.fillStyle = '#38bdf8';
      ctx.beginPath();
      ctx.arc(bx, by, 6, 0, Math.PI * 2);
      ctx.fill();

      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('keydown', kd);
      window.removeEventListener('keyup', ku);
      canvas.removeEventListener('mousemove', onMove);
    };
  }, [state, runId, accent, onScore]);

  return (
    <div className="flex flex-col items-center gap-3">
      <div className="flex items-center gap-3 text-xs font-bold">
        <span className="text-white">スコア: {score}</span>
        <button
          type="button"
          onClick={() => { playGameSound('click'); setScore(0); setRunId((r) => r + 1); setState('playing'); }}
          className="h-8 px-3.5 rounded-lg bg-orange-500 hover:bg-orange-400 text-white"
        >
          {state === 'playing' ? 'リスタート' : state === 'won' ? 'クリア！もう1回' : state === 'over' ? 'ゲームオーバー！再挑戦' : 'スタート'}
        </button>
      </div>
      <canvas ref={canvasRef} width={420} height={300} className="rounded-2xl border border-white/15 bg-[#070b14] max-w-full" />
      <p className="text-[11px] text-[#8E99AD]">マウス移動 または ←/→・A/D キーでパドル操作</p>
    </div>
  );
};

/* ---------------- 12. FLAPPY BLOCK (フラッピーブロック) ---------------- */
const GameFlappy: React.FC<{ accent: string; onScore: (s: number) => void }> = ({ accent, onScore }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const flapRef = useRef<() => void>(() => {});
  const [score, setScore] = useState(0);
  const [state, setState] = useState<'ready' | 'playing' | 'over'>('ready');
  const [runId, setRunId] = useState(0);

  useEffect(() => {
    if (state !== 'playing') return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const W = 400;
    const H = 300;
    let y = H / 2;
    let vy = 0;
    let curScore = 0;
    let pipes: Array<{ x: number; gapY: number; passed: boolean }> = [
      { x: W + 60, gapY: 130, passed: false },
      { x: W + 260, gapY: 165, passed: false },
    ];
    const gap = 96;

    const flap = () => {
      vy = -4.9;
      playGameSound('flip');
    };
    flapRef.current = flap;
    const kd = (e: KeyboardEvent) => {
      if (e.code === 'Space' || e.key === 'ArrowUp') {
        e.preventDefault();
        flap();
      }
    };
    window.addEventListener('keydown', kd);

    let raf = 0;
    const loop = () => {
      vy += 0.25;
      y += vy;
      let dead = y < 0 || y > H - 18;

      for (const p of pipes) {
        p.x -= 2.4;
        if (!p.passed && p.x + 38 < 80) {
          p.passed = true;
          curScore += 1;
          setScore(curScore);
          playGameSound('score');
        }
        if (80 + 18 > p.x && 80 < p.x + 38) {
          if (y < p.gapY - gap / 2 || y + 18 > p.gapY + gap / 2) dead = true;
        }
      }
      if (pipes[0].x < -44) {
        pipes.shift();
        pipes.push({ x: pipes[pipes.length - 1].x + 200, gapY: 75 + Math.random() * 150, passed: false });
      }

      ctx.fillStyle = '#070b14';
      ctx.fillRect(0, 0, W, H);
      for (const p of pipes) {
        ctx.fillStyle = '#10b981';
        ctx.fillRect(p.x, 0, 38, p.gapY - gap / 2);
        ctx.fillRect(p.x, p.gapY + gap / 2, 38, H);
      }
      ctx.fillStyle = accent;
      ctx.fillRect(80, y, 18, 18);

      if (dead) {
        playGameSound('boom');
        onScore(curScore * 10);
        setState('over');
        return;
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('keydown', kd);
    };
  }, [state, runId, accent, onScore]);

  return (
    <div className="flex flex-col items-center gap-3">
      <div className="flex items-center gap-3 text-xs font-bold">
        <span className="text-white">スコア: {score}</span>
        <button
          type="button"
          onClick={() => { playGameSound('click'); setScore(0); setRunId((r) => r + 1); setState('playing'); }}
          className="h-8 px-3.5 rounded-lg bg-sky-500 hover:bg-sky-400 text-white"
        >
          {state === 'playing' ? 'リスタート' : state === 'over' ? '衝突！もう1回' : 'スタート'}
        </button>
      </div>
      <canvas
        ref={canvasRef}
        width={400}
        height={300}
        onClick={() => state === 'playing' && flapRef.current()}
        className="rounded-2xl border border-white/15 bg-[#070b14] max-w-full cursor-pointer"
      />
      <p className="text-[11px] text-[#8E99AD]">画面クリック / Space / ↑ キーでジャンプ！</p>
    </div>
  );
};

