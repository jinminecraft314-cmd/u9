import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  Bot,
  Box,
  Check,
  Crown,
  ExternalLink,
  Gamepad2,
  Globe,
  Loader2,
  RotateCcw,
  Search,
  Send,
  Shuffle,
  Sparkles,
  Star,
  Trophy,
  UserPlus,
  Users,
  Volume2,
  VolumeX,
  Wifi,
  X,
} from 'lucide-react';
import {
  CATEGORY_LABELS,
  GAME_CATALOG,
  type BoardGameId,
  type GameCatalogEntry,
  type GameCategory,
} from './games/gameCatalog';
import { SoloGameEngine } from './games/SoloGameEngine';
import {
  BattleshipBoard,
  HexBoard,
  MiniShogiBoard,
  NimBoard,
  TicTacToeBoard,
  UrBoard,
} from './games/WorldBoardEngines';
import {
  BlackjackGame,
  HighLowGame,
  YachtDiceGame,
} from './games/TabletopCardGames';
import { UnoSuiteGame, type UnoVariant } from './games/UnoSuiteGame';
import { NinjaHopeGame } from './games/NinjaHopeGame';
import { HonShogi9x9, type ShogiBaseKind } from './games/HonShogi9x9';
import { AimTrainerGame } from './games/AimTrainerGame';
import ninjaHopeSource from './games/NinjaHopeGame.tsx?raw';
import {
  DaifugoGame,
  HanafudaGame,
  OldMaidGame,
  PokerDrawGame,
  SevensGame,
  SpeedCardGame,
} from './games/ClassicCardGames';
import {
  ChessBoard,
  FiveFiveShogiBoard,
  NimmitGame,
  NineMensMorrisBoard,
  SenetBoard,
  SkullGame,
  VultureGame,
} from './games/WorldClassicGames';
import {
  ENCYCLOPEDIA_GENRES,
  type EncyclopediaGenre,
  WORLD_GAMES_DIRECTORY,
} from './games/worldGamesDirectory';
import {
  isGameSoundEnabled,
  playGameSound,
  setGameSoundEnabled,
} from './games/gameSound';
import type { FriendEntry, GroupEntry, MinecraftAccount, SkinEntry } from '../types/launcher';
import { getFrostDesktop } from '../services/desktopBridge';
import {
  applyCheckerMove,
  applyDbEdge,
  type BotLevel,
  C4_COLS,
  C4_ROWS,
  type C4Cell,
  checkConnect4Win,
  checkGomokuWin,
  type CheckerCell,
  checkerOwner,
  createInitialCheckers,
  createInitialConnect4,
  createInitialDb,
  createInitialGomoku,
  DB_BOXES,
  type DbState,
  getAllCheckerMoves,
  getC4DropIndex,
  getCheckerMovesForPiece,
  GOMOKU_SIZE,
  type GomokuCell,
  isCheckerKing,
  pickCheckerBotMove,
  pickConnect4BotCol,
  pickDbBotEdge,
  pickGomokuBotMove,
} from './games/extraGameLogic';

export interface PendingGameInvite {
  gameId: string;
  gameTitle: string;
  roomId: string;
  hostName: string;
  maxPlayers: number;
  ts: number;
}

export interface GameInviteSendPayload {
  gameId: BoardGameId;
  gameTitle: string;
  roomId: string;
  maxPlayers: number;
  targetType: 'dm' | 'group';
  targetId: string;
  targetName: string;
}

interface GamesViewProps {
  activeAccount: MinecraftAccount | null;
  activeSkin?: SkinEntry | null;
  friends?: FriendEntry[];
  groups?: GroupEntry[];
  pendingGameInvite?: PendingGameInvite | null;
  onClearPendingGameInvite?: () => void;
  onSendGameInvite?: (payload: GameInviteSendPayload) => void | Promise<void>;
  onNotify?: (msg: string) => void;
}

type GameId = BoardGameId;
type PlayMode = 'bot' | 'local' | 'match' | 'online';

const GAME_LIST: ReadonlyArray<{ id: GameId; label: string; sub: string }> = [
  { id: 'ninjahope', label: '★ Ninja HOPE', sub: '特別収録' },
  { id: 'shogi99', label: '本将棋 9×9', sub: '公式ルール' },
  { id: 'shogi55', label: '5五将棋', sub: '日本' },
  { id: 'chess', label: 'チェス', sub: '世界標準' },
  { id: 'morris', label: 'モリス', sub: '古代ローマ' },
  { id: 'senet', label: 'セネト', sub: '古代エジプト' },
  { id: 'skull', label: 'スカル', sub: 'フランス' },
  { id: 'vulture', label: 'ハゲタカ', sub: 'ドイツ' },
  { id: 'nimmit', label: 'ニムト', sub: 'ドイツ' },
  { id: 'oldmaid', label: 'ババ抜き', sub: 'トランプ' },
  { id: 'sevens', label: '七並べ', sub: 'トランプ' },
  { id: 'speed', label: 'スピード', sub: 'トランプ' },
  { id: 'daifugo', label: '大富豪', sub: 'トランプ' },
  { id: 'hanafuda', label: '花札', sub: 'こいこい' },
  { id: 'poker', label: 'ポーカー', sub: '5カード' },
  { id: 'othello', label: 'オセロ', sub: '日本/英国' },
  { id: 'mancala', label: 'マンカラ', sub: 'アフリカ' },
  { id: 'gomoku', label: '五目並べ', sub: '東アジア' },
  { id: 'connect4', label: '四目並べ', sub: '世界定番' },
  { id: 'checkers', label: 'チェッカー', sub: '欧米' },
  { id: 'dots', label: 'ドット＆ボックス', sub: 'フランス' },
  { id: 'tictactoe', label: '三目並べ', sub: '古代ローマ' },
  { id: 'ur', label: 'ウル王家のゲーム', sub: 'メソポタミア' },
  { id: 'minishogi', label: 'ミニ将棋', sub: '日本' },
  { id: 'nim', label: 'ニム', sub: '石取り戦' },
  { id: 'hex', label: 'ヘックス', sub: 'デンマーク' },
  { id: 'battleship', label: '海戦ゲーム', sub: '6×6 艦隊' },
  { id: 'uno', label: 'ウノ 通常版', sub: '定番カード' },
  { id: 'uno_flip', label: 'ウノ フリップ', sub: '表裏反転' },
  { id: 'uno_allwild', label: 'オールワイルド', sub: '高速勝負' },
  { id: 'uno_flex', label: 'ウノ フレックス', sub: 'パワー切替' },
  { id: 'uno_teams', label: 'ウノ チームズ', sub: 'チーム戦' },
  { id: 'uno_nomercy', label: 'ハンパねぇ！', sub: '25枚脱落' },
  { id: 'uno_liar', label: 'うそウノ', sub: '心理戦' },
  { id: 'uno_stacko', label: 'ウノ スタッコ', sub: '積み上げ' },
  { id: 'blackjack', label: 'ブラックジャック', sub: 'トランプ21' },
  { id: 'highlow', label: 'ハイ＆ロー', sub: '連続予想' },
  { id: 'yacht', label: 'ヨットダイス', sub: 'サイコロ役' },
  { id: 'aim', label: '🎯 エイム練習', sub: '追従/クリック' },
];

const LOCAL_ONLY_BOARDS: ReadonlySet<BoardGameId> = new Set([
  'ninjahope', 'shogi55', 'chess', 'morris', 'senet', 'skull', 'vulture', 'nimmit',
  'oldmaid', 'sevens', 'speed', 'daifugo', 'hanafuda', 'poker',
  'tictactoe', 'ur', 'minishogi', 'nim', 'hex', 'battleship',
  'uno', 'uno_flip', 'uno_allwild', 'uno_flex', 'uno_teams', 'uno_nomercy', 'uno_liar', 'uno_stacko',
  'blackjack', 'highlow', 'yacht', 'aim',
]);

const OTHELLO_DIRS = [
  [-1, -1], [-1, 0], [-1, 1],
  [0, -1],           [0, 1],
  [1, -1],  [1, 0],  [1, 1],
];

const OTHELLO_WEIGHTS = [
  100, -20, 10,  5,  5, 10, -20, 100,
  -20, -50, -2, -2, -2, -2, -50, -20,
   10,  -2,  5,  1,  1,  5,  -2,  10,
    5,  -2,  1,  0,  0,  1,  -2,   5,
    5,  -2,  1,  0,  0,  1,  -2,   5,
   10,  -2,  5,  1,  1,  5,  -2,  10,
  -20, -50, -2, -2, -2, -2, -50, -20,
  100, -20, 10,  5,  5, 10, -20, 100,
];

function createInitialOthello(): Array<0 | 1 | 2> {
  const b = new Array<0 | 1 | 2>(64).fill(0);
  b[27] = 2;
  b[28] = 1;
  b[35] = 1;
  b[36] = 2;
  return b;
}

function getOthelloFlips(board: Array<0 | 1 | 2>, idx: number, player: 1 | 2): number[] {
  if (board[idx] !== 0) return [];
  const opp: 1 | 2 = player === 1 ? 2 : 1;
  const r0 = Math.floor(idx / 8);
  const c0 = idx % 8;
  const allFlips: number[] = [];
  for (const [dr, dc] of OTHELLO_DIRS) {
    let r = r0 + dr;
    let c = c0 + dc;
    const line: number[] = [];
    while (r >= 0 && r < 8 && c >= 0 && c < 8) {
      const val = board[r * 8 + c];
      if (val === opp) {
        line.push(r * 8 + c);
      } else if (val === player) {
        if (line.length > 0) allFlips.push(...line);
        break;
      } else {
        break;
      }
      r += dr;
      c += dc;
    }
  }
  return allFlips;
}

function getOthelloValidMoves(board: Array<0 | 1 | 2>, player: 1 | 2): number[] {
  const moves: number[] = [];
  for (let i = 0; i < 64; i++) {
    if (getOthelloFlips(board, i, player).length > 0) moves.push(i);
  }
  return moves;
}

function applyOthelloMove(board: Array<0 | 1 | 2>, idx: number, player: 1 | 2): Array<0 | 1 | 2> {
  const flips = getOthelloFlips(board, idx, player);
  if (flips.length === 0) return board;
  const next = [...board];
  next[idx] = player;
  for (const f of flips) next[f] = player;
  return next;
}

function pickOthelloBotMove(board: Array<0 | 1 | 2>, player: 1 | 2, level: BotLevel): number | null {
  const moves = getOthelloValidMoves(board, player);
  if (moves.length === 0) return null;
  if (level === 'easy') return moves[Math.floor(Math.random() * moves.length)];
  let bestMove = moves[0];
  let bestScore = -Infinity;
  const opp: 1 | 2 = player === 1 ? 2 : 1;
  for (const m of moves) {
    const flips = getOthelloFlips(board, m, player);
    let score = OTHELLO_WEIGHTS[m] + flips.length * 2;
    if (level === 'hard') {
      const next = applyOthelloMove(board, m, player);
      const oppMoves = getOthelloValidMoves(next, opp);
      score -= oppMoves.length * 6;
      const oppBest = oppMoves.reduce((acc, om) => Math.max(acc, OTHELLO_WEIGHTS[om]), -100);
      if (oppMoves.length > 0) score -= oppBest * 0.45;
    }
    if (score > bestScore) {
      bestScore = score;
      bestMove = m;
    }
  }
  return bestMove;
}

function createInitialMancala(): number[] {
  return [4, 4, 4, 4, 4, 4, 0, 4, 4, 4, 4, 4, 4, 0];
}

function playMancalaMove(
  pits: number[],
  pitIdx: number,
  player: 1 | 2
): {
  pits: number[];
  extraTurn: boolean;
  nextPlayer: 1 | 2;
  gameOver: boolean;
  captured: number;
  lastPos: number;
} {
  const next = [...pits];
  let stones = next[pitIdx];
  next[pitIdx] = 0;
  let pos = pitIdx;
  const skipStore = player === 1 ? 13 : 6;
  const myStore = player === 1 ? 6 : 13;

  while (stones > 0) {
    pos = (pos + 1) % 14;
    if (pos === skipStore) continue;
    next[pos] += 1;
    stones -= 1;
  }

  let extraTurn = pos === myStore;
  let captured = 0;
  const isMyPit = player === 1 ? pos >= 0 && pos <= 5 : pos >= 7 && pos <= 12;
  if (isMyPit && next[pos] === 1) {
    const oppPit = 12 - pos;
    if (next[oppPit] > 0) {
      captured = next[oppPit] + 1;
      next[myStore] += captured;
      next[oppPit] = 0;
      next[pos] = 0;
    }
  }

  const p1Empty = next.slice(0, 6).every((v) => v === 0);
  const p2Empty = next.slice(7, 13).every((v) => v === 0);
  let gameOver = false;
  if (p1Empty || p2Empty) {
    gameOver = true;
    extraTurn = false;
    for (let i = 0; i <= 5; i++) {
      next[6] += next[i];
      next[i] = 0;
    }
    for (let i = 7; i <= 12; i++) {
      next[13] += next[i];
      next[i] = 0;
    }
  }

  const nextPlayer: 1 | 2 = gameOver ? player : extraTurn ? player : player === 1 ? 2 : 1;
  return { pits: next, extraTurn, nextPlayer, gameOver, captured, lastPos: pos };
}

function previewMancalaPath(
  pits: number[],
  pitIdx: number,
  player: 1 | 2
): {
  pathSet: Set<number>;
  lastPos: number;
  isExtraTurn: boolean;
  isCapture: boolean;
  captureOppIdx: number | null;
  captureCount: number;
} | null {
  const count = pits[pitIdx];
  if (!count || count <= 0) return null;
  const sim = [...pits];
  sim[pitIdx] = 0;
  let pos = pitIdx;
  let rem = count;
  const skipStore = player === 1 ? 13 : 6;
  const myStore = player === 1 ? 6 : 13;
  const pathSet = new Set<number>();

  while (rem > 0) {
    pos = (pos + 1) % 14;
    if (pos === skipStore) continue;
    sim[pos] += 1;
    pathSet.add(pos);
    rem -= 1;
  }

  const isExtraTurn = pos === myStore;
  const isMyPit = player === 1 ? pos >= 0 && pos <= 5 : pos >= 7 && pos <= 12;
  let isCapture = false;
  let captureOppIdx: number | null = null;
  let captureCount = 0;
  if (isMyPit && sim[pos] === 1) {
    const opp = 12 - pos;
    if (sim[opp] > 0) {
      isCapture = true;
      captureOppIdx = opp;
      captureCount = sim[opp] + 1;
    }
  }
  return { pathSet, lastPos: pos, isExtraTurn, isCapture, captureOppIdx, captureCount };
}

const MANCALA_STONE_STYLES = [
  'radial-gradient(circle at 32% 28%, #a7f3d0 0%, #10b981 45%, #064e3b 100%)',
  'radial-gradient(circle at 32% 28%, #bae6fd 0%, #0ea5e9 45%, #0c4a6e 100%)',
  'radial-gradient(circle at 32% 28%, #fde68a 0%, #f59e0b 48%, #78350f 100%)',
  'radial-gradient(circle at 32% 28%, #fecdd3 0%, #f43f5e 45%, #881337 100%)',
  'radial-gradient(circle at 32% 28%, #e9d5ff 0%, #a855f7 45%, #4c1d95 100%)',
  'radial-gradient(circle at 32% 28%, #f8fafc 0%, #94a3b8 55%, #334155 100%)',
  'radial-gradient(circle at 32% 28%, #fed7aa 0%, #ea580c 48%, #7c2d12 100%)',
];

const MancalaStones: React.FC<{ count: number; pitSeed: number; store?: boolean }> = ({
  count,
  pitSeed,
  store = false,
}) => {
  const maxShow = store ? 28 : 16;
  const shown = Math.min(count, maxShow);
  if (shown === 0) return null;

  const items = [];
  for (let i = 0; i < shown; i++) {
    const h1 = Math.sin((pitSeed + 1) * 93.7 + (i + 1) * 41.3) * 43758.5453;
    const h2 = Math.sin((pitSeed + 1) * 57.1 + (i + 1) * 19.9) * 24634.6345;
    const f1 = h1 - Math.floor(h1);
    const f2 = h2 - Math.floor(h2);
    const angle = (i * 2.39996 + f1 * 0.65) % (Math.PI * 2);
    const ring = store ? Math.sqrt((i + 0.5) / Math.max(1, shown)) : Math.sqrt((i + 0.4) / Math.max(1, shown));
    const rx = store ? 28 : 30;
    const ry = store ? 38 : 30;
    const leftPct = 50 + Math.cos(angle) * ring * rx + (f1 - 0.5) * 6;
    const topPct = 50 + Math.sin(angle) * ring * ry + (f2 - 0.5) * 6;
    const bg = MANCALA_STONE_STYLES[(pitSeed * 3 + i) % MANCALA_STONE_STYLES.length];
    const sizeClass = store ? 'w-4 h-4 sm:w-[18px] sm:h-[18px]' : 'w-3.5 h-3.5 sm:w-[16px] sm:h-[16px]';

    items.push(
      <span
        key={i}
        className={`pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 rounded-full ${sizeClass}`}
        style={{
          left: `${leftPct}%`,
          top: `${topPct}%`,
          background: bg,
          boxShadow:
            '0 2px 3px rgba(0,0,0,0.65), inset 0 1px 2px rgba(255,255,255,0.65)',
          border: '1px solid rgba(255,255,255,0.22)',
        }}
      />
    );
  }

  return <>{items}</>;
};

function pickMancalaBotMove(pits: number[], level: BotLevel): number | null {
  const valid = [7, 8, 9, 10, 11, 12].filter((i) => pits[i] > 0);
  if (valid.length === 0) return null;
  if (level === 'easy') return valid[Math.floor(Math.random() * valid.length)];
  let best = valid[0];
  let bestScore = -Infinity;
  for (const pit of valid) {
    const res = playMancalaMove(pits, pit, 2);
    let score = (res.pits[13] - pits[13]) * 5 + (res.extraTurn ? 12 : 0);
    if (level === 'hard') {
      score += res.pits[13] - res.pits[6];
      const nextP1Moves = [0, 1, 2, 3, 4, 5].filter((i) => res.pits[i] > 0);
      if (!res.extraTurn && nextP1Moves.length > 0) {
        const worst = nextP1Moves.reduce((acc, m) => {
          const pr = playMancalaMove(res.pits, m, 1);
          return Math.max(acc, pr.pits[6] - res.pits[6]);
        }, 0);
        score -= worst * 2.5;
      }
    }
    if (score > bestScore) {
      bestScore = score;
      best = pit;
    }
  }
  return best;
}

const RELAY_BASE = 'https://ntfy.envs.net';

function roomTopic(code: string): string {
  return `frost-game-${code.replace(/[^a-zA-Z0-9]/g, '').toLowerCase().slice(0, 16)}-v1`;
}

export const GamesView: React.FC<GamesViewProps> = ({
  activeAccount,
  activeSkin = null,
  friends = [],
  groups = [],
  pendingGameInvite = null,
  onClearPendingGameInvite,
  onSendGameInvite,
  onNotify,
}) => {
  const [selectedEntry, setSelectedEntry] = useState<GameCatalogEntry | null>(null);
  const [hubTab, setHubTab] = useState<'playable' | 'encyclopedia'>('playable');
  const [encGenre, setEncGenre] = useState<'all' | EncyclopediaGenre>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [catFilter, setCatFilter] = useState<'all' | GameCategory>('all');
  const [modeFilter, setModeFilter] = useState<'all' | 'multi' | 'solo' | 'fav' | 'recent'>('all');
  const [visibleCount, setVisibleCount] = useState(48);
  const [favorites, setFavorites] = useState<string[]>(() => {
    try { return JSON.parse(localStorage.getItem('frostlauncher:game-favs-v1') || '[]'); } catch { return []; }
  });
  const [recents, setRecents] = useState<string[]>(() => {
    try { return JSON.parse(localStorage.getItem('frostlauncher:game-recents-v1') || '[]'); } catch { return []; }
  });
  const [bestScores, setBestScores] = useState<Record<string, number>>(() => {
    try { return JSON.parse(localStorage.getItem('frostlauncher:game-best-v1') || '{}'); } catch { return {}; }
  });

  const [game, setGame] = useState<GameId>('othello');
  const [mode, setMode] = useState<PlayMode>('bot');
  const [botLevel, setBotLevel] = useState<BotLevel>('normal');
  const [soundOn, setSoundOn] = useState<boolean>(() => isGameSoundEnabled());
  const [mcTheme, setMcTheme] = useState<boolean>(() => {
    try { return localStorage.getItem('frostlauncher:game-mc-theme-v1') === '1'; } catch { return false; }
  });

  const toggleSound = () => {
    setSoundOn((prev) => {
      const next = !prev;
      setGameSoundEnabled(next);
      if (next) playGameSound('match');
      return next;
    });
  };

  const toggleMcTheme = () => {
    setMcTheme((prev) => {
      const next = !prev;
      try { localStorage.setItem('frostlauncher:game-mc-theme-v1', next ? '1' : '0'); } catch {}
      playGameSound('click');
      onNotify?.(next ? 'マイクラ風テーマをONにしました！' : '通常テーマに戻しました');
      return next;
    });
  };

  const toggleFav = (id: string) => {
    setFavorites((prev) => {
      const next = prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id];
      try { localStorage.setItem('frostlauncher:game-favs-v1', JSON.stringify(next)); } catch {}
      return next;
    });
  };

  const recordScore = (id: string, score: number) => {
    setBestScores((prev) => {
      if ((prev[id] || 0) >= score) return prev;
      const next = { ...prev, [id]: score };
      try { localStorage.setItem('frostlauncher:game-best-v1', JSON.stringify(next)); } catch {}
      return next;
    });
  };

  const openCatalogGame = (entry: GameCatalogEntry) => {
    playGameSound('click');
    setSelectedEntry(entry);
    if (entry.engine === 'board' && entry.boardId) {
      setGame(entry.boardId);
      if (LOCAL_ONLY_BOARDS.has(entry.boardId) && (mode === 'online' || mode === 'match')) {
        setMode('bot');
      }
    }
    setRecents((prev) => {
      const next = [entry.id, ...prev.filter((x) => x !== entry.id)].slice(0, 30);
      try { localStorage.setItem('frostlauncher:game-recents-v1', JSON.stringify(next)); } catch {}
      return next;
    });
  };

  const filteredCatalog = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return GAME_CATALOG.filter((item) => {
      if (catFilter !== 'all' && item.category !== catFilter) return false;
      if (modeFilter === 'multi' && item.mode !== 'multi') return false;
      if (modeFilter === 'solo' && item.mode !== 'solo') return false;
      if (modeFilter === 'fav' && !favorites.includes(item.id)) return false;
      if (modeFilter === 'recent' && !recents.includes(item.id)) return false;
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.subtitle.toLowerCase().includes(q) ||
        item.tags.some((t) => t.toLowerCase().includes(q)) ||
        item.difficulty.toLowerCase().includes(q)
      );
    }).sort((a, b) => {
      if (modeFilter === 'recent') return recents.indexOf(a.id) - recents.indexOf(b.id);
      return 0;
    });
  }, [searchQuery, catFilter, modeFilter, favorites, recents]);

  const filteredEncyclopedia = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return WORLD_GAMES_DIRECTORY.filter((item) => {
      if (encGenre !== 'all' && item.genre !== encGenre) return false;
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.en.toLowerCase().includes(q) ||
        item.region.toLowerCase().includes(q) ||
        item.summary.toLowerCase().includes(q)
      );
    });
  }, [searchQuery, encGenre]);

  const openById = (id?: string) => {
    if (!id) return;
    const hit = GAME_CATALOG.find((g) => g.id === id);
    if (hit) openCatalogGame(hit);
  };

  // Othello
  const [otBoard, setOtBoard] = useState<Array<0 | 1 | 2>>(() => createInitialOthello());
  const [otTurn, setOtTurn] = useState<1 | 2>(1);
  const [otMsg, setOtMsg] = useState('');

  // Mancala
  const [mcPits, setMcPits] = useState<number[]>(() => createInitialMancala());
  const [mcTurn, setMcTurn] = useState<1 | 2>(1);
  const [mcGameOver, setMcGameOver] = useState(false);
  const [mcMsg, setMcMsg] = useState('');
  const [mcHoverPit, setMcHoverPit] = useState<number | null>(null);
  const [mcLastPos, setMcLastPos] = useState<number | null>(null);

  // Gomoku
  const [gmBoard, setGmBoard] = useState<GomokuCell[]>(() => createInitialGomoku());
  const [gmTurn, setGmTurn] = useState<1 | 2>(1);
  const [gmLast, setGmLast] = useState<number | null>(null);

  // Connect Four
  const [c4Board, setC4Board] = useState<C4Cell[]>(() => createInitialConnect4());
  const [c4Turn, setC4Turn] = useState<1 | 2>(1);
  const [c4HoverCol, setC4HoverCol] = useState<number | null>(null);

  // Checkers
  const [ckBoard, setCkBoard] = useState<CheckerCell[]>(() => createInitialCheckers());
  const [ckTurn, setCkTurn] = useState<1 | 2>(1);
  const [ckSelected, setCkSelected] = useState<number | null>(null);
  const [ckForcedPiece, setCkForcedPiece] = useState<number | null>(null);
  const [ckMsg, setCkMsg] = useState('');

  // Dots & Boxes
  const [dbState, setDbState] = useState<DbState>(() => createInitialDb());
  const [dbTurn, setDbTurn] = useState<1 | 2>(1);
  const [dbGameOver, setDbGameOver] = useState(false);
  const [dbMsg, setDbMsg] = useState('');

  // Online lobby via DM / Group Invite (ntfy relay — no room codes needed!)
  const [inviteTargetType, setInviteTargetType] = useState<'dm' | 'group'>('dm');
  const [selectedInviteTargetId, setSelectedInviteTargetId] = useState<string>('');
  const [inviteMaxPlayers, setInviteMaxPlayers] = useState<number>(2);
  const [lobbyPlayers, setLobbyPlayers] = useState<Array<{ id: string; name: string; isHost?: boolean }>>([]);
  const [lobbyMaxPlayers, setLobbyMaxPlayers] = useState<number>(2);
  const [inviteSentTo, setInviteSentTo] = useState<string>('');
  const [nhCopied, setNhCopied] = useState(false);
  const [activeRoom, setActiveRoom] = useState<string | null>(null);
  const [mySeat, setMySeat] = useState<1 | 2>(1);
  const [onlineStatus, setOnlineStatus] = useState('');
  const [mmSearching, setMmSearching] = useState(false);
  const [mmOpponent, setMmOpponent] = useState('');
  const mmTicketRef = useRef('');
  const [shogiResetSeq, setShogiResetSeq] = useState(0);
  const shogiSeqRef = useRef(0);
  const [shogiExtMove, setShogiExtMove] = useState<{
    seq: number;
    fromR?: number;
    fromC?: number;
    toR: number;
    toC: number;
    promote?: boolean;
    drop?: ShogiBaseKind;
    player: 1 | 2;
  } | null>(null);
  const selfIdRef = useRef(`p-${Math.random().toString(36).slice(2, 8)}`);
  const isOnlineMode = mode === 'online' || mode === 'match';

  const invitableFriends = useMemo(
    () => friends.filter((f) => !f.isAi && f.uuid),
    [friends]
  );

  // Keep selected target valid
  useEffect(() => {
    if (inviteTargetType === 'dm') {
      if (!invitableFriends.some((f) => (f.uuid || f.id) === selectedInviteTargetId)) {
        setSelectedInviteTargetId(invitableFriends[0]?.uuid || invitableFriends[0]?.id || '');
      }
    } else {
      if (!groups.some((g) => g.id === selectedInviteTargetId)) {
        setSelectedInviteTargetId(groups[0]?.id || '');
      }
    }
  }, [inviteTargetType, invitableFriends, groups, selectedInviteTargetId]);

  const downloadNinjaHopeSource = () => {
    try {
      const blob = new Blob([ninjaHopeSource], { type: 'text/typescript;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'NinjaHopeGame.tsx';
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1500);
      playGameSound('score');
      onNotify?.('NinjaHopeGame.tsx のソースコードをダウンロードしました！');
    } catch {
      onNotify?.('ダウンロードに失敗しました');
    }
  };

  const copyNinjaHopeSource = () => {
    void navigator.clipboard
      ?.writeText(ninjaHopeSource)
      .then(() => {
        setNhCopied(true);
        playGameSound('score');
        onNotify?.('NinjaHopeGame.tsx のソースコードをコピーしました！');
        window.setTimeout(() => setNhCopied(false), 2000);
      })
      .catch(() => {
        onNotify?.('クリップボードコピーに失敗しました');
      });
  };

  const publishMove = async (payload: Record<string, unknown>) => {
    if (!activeRoom) return;
    const topic = roomTopic(activeRoom);
    const body = JSON.stringify({ ...payload, sender: selfIdRef.current, ts: Date.now() });
    const desktop = getFrostDesktop();
    try {
      if (desktop?.ntfyPublish) {
        await desktop.ntfyPublish({ base: RELAY_BASE, topic, body });
      } else {
        await fetch(`${RELAY_BASE}/${encodeURIComponent(topic)}`, {
          method: 'POST',
          headers: { 'Content-Type': 'text/plain; charset=utf-8' },
          body,
        });
      }
    } catch {
      // ignore transient relay errors
    }
  };

  const resetLocalByGame = (target: GameId) => {
    if (target === 'othello') {
      setOtBoard(createInitialOthello());
      setOtTurn(1);
      setOtMsg('');
    } else if (target === 'mancala') {
      setMcPits(createInitialMancala());
      setMcTurn(1);
      setMcGameOver(false);
      setMcMsg('');
      setMcHoverPit(null);
      setMcLastPos(null);
    } else if (target === 'gomoku') {
      setGmBoard(createInitialGomoku());
      setGmTurn(1);
      setGmLast(null);
    } else if (target === 'connect4') {
      setC4Board(createInitialConnect4());
      setC4Turn(1);
    } else if (target === 'checkers') {
      setCkBoard(createInitialCheckers());
      setCkTurn(1);
      setCkSelected(null);
      setCkForcedPiece(null);
      setCkMsg('');
    } else if (target === 'dots') {
      setDbState(createInitialDb());
      setDbTurn(1);
      setDbGameOver(false);
      setDbMsg('');
    } else if (target === 'shogi99') {
      setShogiResetSeq((s) => s + 1);
      setShogiExtMove(null);
    }
  };

  useEffect(() => {
    if (!activeRoom || !isOnlineMode) return;
    const topic = roomTopic(activeRoom);
    const desktop = getFrostDesktop();
    const seen = new Set<string>();

    const handleRaw = (line: string) => {
      try {
        const w = JSON.parse(line) as { message?: string; id?: string };
        if (w.id && seen.has(w.id)) return;
        if (w.id) seen.add(w.id);
        const msg = JSON.parse(w.message || '') as {
          sender?: string;
          name?: string;
          isHost?: boolean;
          maxPlayers?: number;
          kind?: string;
          game?: GameId;
          idx?: number;
          from?: number;
          to?: number;
          fromR?: number;
          fromC?: number;
          toR?: number;
          toC?: number;
          promote?: boolean;
          drop?: ShogiBaseKind;
          capture?: number;
          edge?: string;
          player?: 1 | 2;
        };
        if (msg.sender === selfIdRef.current) return;
        if (msg.kind === 'join') {
          const pName = msg.name || 'フレンド';
          const pId = msg.sender || pName;
          setLobbyPlayers((prev) =>
            prev.some((p) => p.id === pId) ? prev : [...prev, { id: pId, name: pName, isHost: msg.isHost }]
          );
          if (typeof msg.maxPlayers === 'number') setLobbyMaxPlayers(msg.maxPlayers);
          setOnlineStatus(`${pName} がロビーに参加しました！`);
          playGameSound('score');
        } else if (msg.kind === 'reset' && msg.game) {
          resetLocalByGame(msg.game);
          setOnlineStatus('相手がリセットしました');
        } else if (msg.kind === 'move' && msg.player) {
          if (msg.game === 'othello' && typeof msg.idx === 'number') {
            setOtBoard((prev) => {
              const next = applyOthelloMove(prev, msg.idx!, msg.player!);
              const opp: 1 | 2 = msg.player === 1 ? 2 : 1;
              if (getOthelloValidMoves(next, opp).length > 0) setOtTurn(opp);
              return next;
            });
          } else if (msg.game === 'mancala' && typeof msg.idx === 'number') {
            setMcPits((prev) => {
              const res = playMancalaMove(prev, msg.idx!, msg.player!);
              setMcTurn(res.nextPlayer);
              setMcGameOver(res.gameOver);
              setMcLastPos(res.lastPos);
              setMcMsg(
                res.captured > 0
                  ? `相手が向かい取り！${res.captured}個ゲット！`
                  : res.extraTurn
                  ? '相手はぴったりゴールでもう1回！'
                  : ''
              );
              return res.pits;
            });
          } else if (msg.game === 'gomoku' && typeof msg.idx === 'number') {
            setGmBoard((prev) => {
              if (prev[msg.idx!] !== 0) return prev;
              const next = [...prev];
              next[msg.idx!] = msg.player!;
              return next;
            });
            setGmLast(msg.idx);
            setGmTurn(msg.player === 1 ? 2 : 1);
          } else if (msg.game === 'connect4' && typeof msg.idx === 'number') {
            setC4Board((prev) => {
              const drop = getC4DropIndex(prev, msg.idx!);
              if (drop === -1) return prev;
              const next = [...prev];
              next[drop] = msg.player!;
              return next;
            });
            setC4Turn(msg.player === 1 ? 2 : 1);
          } else if (
            msg.game === 'checkers' &&
            typeof msg.from === 'number' &&
            typeof msg.to === 'number'
          ) {
            setCkBoard((prev) => {
              const res = applyCheckerMove(prev, {
                from: msg.from!,
                to: msg.to!,
                capture: msg.capture,
              });
              if (res.canMultiCapture) {
                setCkForcedPiece(msg.to!);
                setCkTurn(msg.player!);
              } else {
                setCkForcedPiece(null);
                setCkTurn(msg.player === 1 ? 2 : 1);
              }
              return res.board;
            });
          } else if (msg.game === 'dots' && typeof msg.edge === 'string') {
            setDbState((prev) => {
              const res = applyDbEdge(prev, msg.edge!, msg.player!);
              setDbTurn(res.nextPlayer);
              setDbGameOver(res.gameOver);
              setDbMsg(res.completed > 0 ? '相手がボックスを獲得！' : '');
              return res.state;
            });
          } else if (
            msg.game === 'shogi99' &&
            typeof msg.toR === 'number' &&
            typeof msg.toC === 'number'
          ) {
            shogiSeqRef.current += 1;
            setShogiExtMove({
              seq: shogiSeqRef.current,
              fromR: msg.fromR,
              fromC: msg.fromC,
              toR: msg.toR,
              toC: msg.toC,
              promote: msg.promote,
              drop: msg.drop,
              player: msg.player!,
            });
          }
        }
      } catch {
        // ignore non-json
      }
    };

    let cleanup = () => {};
    if (desktop?.ntfySubscribe && desktop?.onNtfyEvent) {
      const subId = `game-${Date.now()}`;
      const off = desktop.onNtfyEvent((ev) => {
        if (ev.subId === subId) handleRaw(ev.data);
      });
      void desktop.ntfySubscribe({ base: RELAY_BASE, subId, topic, since: 'all' });
      cleanup = () => {
        off();
        void desktop.ntfyUnsubscribe?.(subId);
      };
    } else {
      const es = new EventSource(`${RELAY_BASE}/${encodeURIComponent(topic)}/sse?since=all`);
      es.onmessage = (e) => handleRaw(e.data);
      cleanup = () => es.close();
    }

    return cleanup;
  }, [activeRoom, isOnlineMode]);

  // Quick Online Matchmaking (ntfy.envs.net queue per game)
  useEffect(() => {
    if (mode !== 'match' || !mmSearching) return;
    if (LOCAL_ONLY_BOARDS.has(game)) {
      setMmSearching(false);
      return;
    }
    const queueTopic = `frost-mm-${game}-v1`;
    const myTicket = mmTicketRef.current || `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    mmTicketRef.current = myTicket;
    const myName = activeAccount?.username || 'プレイヤー';
    const desktop = getFrostDesktop();
    const seen = new Set<string>();
    let matched = false;

    const sendQueue = async (payload: Record<string, unknown>) => {
      const body = JSON.stringify({ ...payload, sender: selfIdRef.current, ts: Date.now() });
      try {
        if (desktop?.ntfyPublish) {
          await desktop.ntfyPublish({ base: RELAY_BASE, topic: queueTopic, body });
        } else {
          await fetch(`${RELAY_BASE}/${encodeURIComponent(queueTopic)}`, {
            method: 'POST',
            headers: { 'Content-Type': 'text/plain; charset=utf-8' },
            body,
          });
        }
      } catch {
        // ignore transient errors
      }
    };

    const finalizeMatch = (room: string, hostTicket: string, hostName: string, guestName: string) => {
      if (matched) return;
      matched = true;
      const iAmHost = myTicket === hostTicket;
      const oppName = iAmHost ? guestName : hostName;
      setActiveRoom(room);
      setMySeat(iAmHost ? 1 : 2);
      setMmOpponent(oppName);
      setLobbyMaxPlayers(2);
      setLobbyPlayers([
        { id: iAmHost ? selfIdRef.current : 'opp', name: hostName, isHost: true },
        { id: iAmHost ? 'opp' : selfIdRef.current, name: guestName },
      ]);
      setMmSearching(false);
      resetLocalByGame(game);
      setOnlineStatus(`${oppName} とマッチング成立！（あなたは${iAmHost ? '先手' : '後手'}）`);
      playGameSound('match');
      onNotify?.(`オンラインマッチ成立！相手: ${oppName}`);
    };

    const handleRaw = (line: string) => {
      if (matched) return;
      try {
        const w = JSON.parse(line) as { message?: string; id?: string };
        if (w.id && seen.has(w.id)) return;
        if (w.id) seen.add(w.id);
        const msg = JSON.parse(w.message || '') as {
          kind?: string;
          ticket?: string;
          sender?: string;
          name?: string;
          game?: GameId;
          ts?: number;
          room?: string;
          hostTicket?: string;
          guestTicket?: string;
          hostName?: string;
          guestName?: string;
        };
        if (msg.sender === selfIdRef.current) return;
        if (msg.game !== game) return;
        if (msg.ts && Date.now() - msg.ts > 30000) return;

        if (msg.kind === 'seeking' && msg.ticket && msg.ticket !== myTicket) {
          const [hostTicket, guestTicket] = [myTicket, msg.ticket].sort();
          const room = `MM-${hostTicket.slice(-6)}-${guestTicket.slice(-6)}`;
          const peerName = msg.name || 'オンライン対戦相手';
          const hostName = hostTicket === myTicket ? myName : peerName;
          const guestName = hostTicket === myTicket ? peerName : myName;
          void sendQueue({ kind: 'paired', game, room, hostTicket, guestTicket, hostName, guestName });
          finalizeMatch(room, hostTicket, hostName, guestName);
        } else if (
          msg.kind === 'paired' &&
          msg.room &&
          msg.hostTicket &&
          msg.guestTicket &&
          (msg.hostTicket === myTicket || msg.guestTicket === myTicket)
        ) {
          finalizeMatch(
            msg.room,
            msg.hostTicket,
            msg.hostName || '先手',
            msg.guestName || '後手'
          );
        }
      } catch {
        // ignore non-json
      }
    };

    let cleanup = () => {};
    if (desktop?.ntfySubscribe && desktop?.onNtfyEvent) {
      const subId = `mm-${Date.now()}`;
      const off = desktop.onNtfyEvent((ev) => {
        if (ev.subId === subId) handleRaw(ev.data);
      });
      void desktop.ntfySubscribe({ base: RELAY_BASE, subId, topic: queueTopic, since: '30s' });
      cleanup = () => {
        off();
        void desktop.ntfyUnsubscribe?.(subId);
      };
    } else {
      const es = new EventSource(`${RELAY_BASE}/${encodeURIComponent(queueTopic)}/sse?since=30s`);
      es.onmessage = (e) => handleRaw(e.data);
      cleanup = () => es.close();
    }

    const announce = () => {
      if (!matched) void sendQueue({ kind: 'seeking', game, ticket: myTicket, name: myName });
    };
    announce();
    const timer = window.setInterval(announce, 4000);

    return () => {
      window.clearInterval(timer);
      cleanup();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, mmSearching, game]);

  const startQuickMatch = () => {
    if (LOCAL_ONLY_BOARDS.has(game)) {
      onNotify?.('このゲームは現在 オンラインマッチ非対応です（将棋・オセロ・五目並べ等でお試しください）');
      return;
    }
    mmTicketRef.current = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setActiveRoom(null);
    setMmOpponent('');
    setOnlineStatus('世界中のプレイヤーを検索中...');
    setMmSearching(true);
    playGameSound('click');
  };

  const cancelQuickMatch = () => {
    setMmSearching(false);
    setOnlineStatus('');
    playGameSound('click');
  };

  /* ---------------- Derived State ---------------- */
  const otValidMoves = useMemo(() => getOthelloValidMoves(otBoard, otTurn), [otBoard, otTurn]);
  const otCounts = useMemo(() => {
    let b = 0;
    let w = 0;
    for (const v of otBoard) {
      if (v === 1) b++;
      else if (v === 2) w++;
    }
    return { b, w };
  }, [otBoard]);
  const otGameOver =
    otCounts.b + otCounts.w === 64 ||
    (getOthelloValidMoves(otBoard, 1).length === 0 && getOthelloValidMoves(otBoard, 2).length === 0);

  const gmWin = useMemo(() => checkGomokuWin(gmBoard), [gmBoard]);
  const gmFull = useMemo(() => gmBoard.every((v) => v !== 0), [gmBoard]);
  const gmGameOver = Boolean(gmWin) || gmFull;

  const c4Win = useMemo(() => checkConnect4Win(c4Board), [c4Board]);
  const c4Full = useMemo(() => c4Board.every((v) => v !== 0), [c4Board]);
  const c4GameOver = Boolean(c4Win) || c4Full;

  const ckLegalMoves = useMemo(() => {
    if (ckForcedPiece !== null) {
      return getCheckerMovesForPiece(ckBoard, ckForcedPiece).filter(
        (m) => typeof m.capture === 'number'
      );
    }
    return getAllCheckerMoves(ckBoard, ckTurn);
  }, [ckBoard, ckTurn, ckForcedPiece]);
  const ckCounts = useMemo(() => {
    let p1 = 0;
    let p2 = 0;
    for (const v of ckBoard) {
      const o = checkerOwner(v);
      if (o === 1) p1++;
      else if (o === 2) p2++;
    }
    return { p1, p2 };
  }, [ckBoard]);
  const ckWinner: 0 | 1 | 2 =
    ckCounts.p2 === 0 || (ckTurn === 2 && ckLegalMoves.length === 0)
      ? 1
      : ckCounts.p1 === 0 || (ckTurn === 1 && ckLegalMoves.length === 0)
      ? 2
      : 0;
  const ckGameOver = ckWinner !== 0;

  const dbScores = useMemo(() => {
    let p1 = 0;
    let p2 = 0;
    for (const o of dbState.owners) {
      if (o === 1) p1++;
      else if (o === 2) p2++;
    }
    return { p1, p2 };
  }, [dbState.owners]);

  /* ---------------- BOT Loops ---------------- */
  useEffect(() => {
    if (game !== 'othello' || mode !== 'bot' || otTurn !== 2 || otGameOver) return;
    const timer = window.setTimeout(() => {
      const move = pickOthelloBotMove(otBoard, 2, botLevel);
      if (move === null) {
        setOtTurn(1);
        setOtMsg('BOTはパスしました');
        return;
      }
      const next = applyOthelloMove(otBoard, move, 2);
      setOtBoard(next);
      if (getOthelloValidMoves(next, 1).length > 0) {
        setOtTurn(1);
        setOtMsg('');
      } else if (getOthelloValidMoves(next, 2).length > 0) {
        setOtMsg('置ける場所がないためパス');
      } else {
        setOtMsg('ゲーム終了');
      }
    }, 420);
    return () => window.clearTimeout(timer);
  }, [game, mode, otTurn, otBoard, botLevel, otGameOver]);

  useEffect(() => {
    if (game !== 'mancala' || mode !== 'bot' || mcTurn !== 2 || mcGameOver) return;
    const timer = window.setTimeout(() => {
      const pit = pickMancalaBotMove(mcPits, botLevel);
      if (pit === null) return;
      const res = playMancalaMove(mcPits, pit, 2);
      playGameSound(res.gameOver ? 'win' : res.captured > 0 ? 'capture' : res.extraTurn ? 'score' : 'move');
      setMcPits(res.pits);
      setMcTurn(res.nextPlayer);
      setMcGameOver(res.gameOver);
      setMcLastPos(res.lastPos);
      setMcMsg(
        res.captured > 0
          ? `BOTが向かい取り！${res.captured}個獲得！`
          : res.extraTurn
          ? 'BOTがぴったりゴール！もう一度動きます！'
          : ''
      );
    }, 520);
    return () => window.clearTimeout(timer);
  }, [game, mode, mcTurn, mcPits, botLevel, mcGameOver]);

  useEffect(() => {
    if (game !== 'gomoku' || mode !== 'bot' || gmTurn !== 2 || gmGameOver) return;
    const timer = window.setTimeout(() => {
      const idx = pickGomokuBotMove(gmBoard, 2, botLevel);
      if (idx === null) return;
      const next = [...gmBoard];
      next[idx] = 2;
      setGmBoard(next);
      setGmLast(idx);
      setGmTurn(1);
    }, 420);
    return () => window.clearTimeout(timer);
  }, [game, mode, gmTurn, gmBoard, botLevel, gmGameOver]);

  useEffect(() => {
    if (game !== 'connect4' || mode !== 'bot' || c4Turn !== 2 || c4GameOver) return;
    const timer = window.setTimeout(() => {
      const col = pickConnect4BotCol(c4Board, 2, botLevel);
      if (col === null) return;
      const drop = getC4DropIndex(c4Board, col);
      if (drop === -1) return;
      const next = [...c4Board];
      next[drop] = 2;
      setC4Board(next);
      setC4Turn(1);
    }, 420);
    return () => window.clearTimeout(timer);
  }, [game, mode, c4Turn, c4Board, botLevel, c4GameOver]);

  useEffect(() => {
    if (game !== 'checkers' || mode !== 'bot' || ckTurn !== 2 || ckGameOver) return;
    const timer = window.setTimeout(() => {
      const move = pickCheckerBotMove(ckBoard, 2, botLevel, ckForcedPiece);
      if (!move) return;
      const res = applyCheckerMove(ckBoard, move);
      setCkBoard(res.board);
      if (res.canMultiCapture) {
        setCkForcedPiece(move.to);
        setCkMsg('BOTが連続ジャンプ中...');
      } else {
        setCkForcedPiece(null);
        setCkTurn(1);
        setCkMsg(res.promoted ? 'BOTがキングに昇格！' : '');
      }
    }, 480);
    return () => window.clearTimeout(timer);
  }, [game, mode, ckTurn, ckBoard, botLevel, ckGameOver, ckForcedPiece]);

  useEffect(() => {
    if (game !== 'dots' || mode !== 'bot' || dbTurn !== 2 || dbGameOver) return;
    const timer = window.setTimeout(() => {
      const edge = pickDbBotEdge(dbState, botLevel);
      if (!edge) return;
      const res = applyDbEdge(dbState, edge, 2);
      setDbState(res.state);
      setDbTurn(res.nextPlayer);
      setDbGameOver(res.gameOver);
      setDbMsg(res.completed > 0 ? 'BOTがボックスを獲得！もう1回！' : '');
    }, 420);
    return () => window.clearTimeout(timer);
  }, [game, mode, dbTurn, dbState, botLevel, dbGameOver]);

  /* ---------------- Handlers ---------------- */
  const handleOthelloClick = (idx: number) => {
    if (otGameOver) return;
    if (mode === 'bot' && otTurn !== 1) return;
    if (isOnlineMode && (!activeRoom || otTurn !== mySeat)) return;
    if (!otValidMoves.includes(idx)) return;

    const next = applyOthelloMove(otBoard, idx, otTurn);
    setOtBoard(next);
    const opp: 1 | 2 = otTurn === 1 ? 2 : 1;
    if (getOthelloValidMoves(next, opp).length > 0) {
      playGameSound('flip');
      setOtTurn(opp);
      setOtMsg('');
    } else if (getOthelloValidMoves(next, otTurn).length > 0) {
      playGameSound('flip');
      setOtMsg('相手はパス！もう一度あなたの番です');
    } else {
      playGameSound('win');
      setOtMsg('ゲーム終了');
    }
    if (isOnlineMode) {
      void publishMove({ kind: 'move', game: 'othello', idx, player: otTurn });
    }
  };

  const handleMancalaClick = (pitIdx: number) => {
    if (mcGameOver) return;
    if (mode === 'bot' && mcTurn !== 1) return;
    if (isOnlineMode && (!activeRoom || mcTurn !== mySeat)) return;
    const isValid = mcTurn === 1 ? pitIdx >= 0 && pitIdx <= 5 : pitIdx >= 7 && pitIdx <= 12;
    if (!isValid || mcPits[pitIdx] === 0) return;

    const res = playMancalaMove(mcPits, pitIdx, mcTurn);
    playGameSound(res.gameOver ? 'win' : res.captured > 0 ? 'capture' : res.extraTurn ? 'score' : 'move');
    setMcPits(res.pits);
    setMcTurn(res.nextPlayer);
    setMcGameOver(res.gameOver);
    setMcHoverPit(null);
    setMcLastPos(res.lastPos);
    setMcMsg(
      res.captured > 0
        ? `向かい取り！相手側の石と合わせて ${res.captured} 個ゲット！`
        : res.extraTurn
        ? 'ぴったりゴール！もう1回！'
        : ''
    );
    if (isOnlineMode) {
      void publishMove({ kind: 'move', game: 'mancala', idx: pitIdx, player: mcTurn });
    }
  };

  const handleGomokuClick = (idx: number) => {
    if (gmGameOver || gmBoard[idx] !== 0) return;
    if (mode === 'bot' && gmTurn !== 1) return;
    if (isOnlineMode && (!activeRoom || gmTurn !== mySeat)) return;
    const next = [...gmBoard];
    next[idx] = gmTurn;
    playGameSound(checkGomokuWin(next) ? 'win' : 'move');
    setGmBoard(next);
    setGmLast(idx);
    setGmTurn(gmTurn === 1 ? 2 : 1);
    if (isOnlineMode) {
      void publishMove({ kind: 'move', game: 'gomoku', idx, player: gmTurn });
    }
  };

  const handleConnect4Click = (col: number) => {
    if (c4GameOver) return;
    if (mode === 'bot' && c4Turn !== 1) return;
    if (isOnlineMode && (!activeRoom || c4Turn !== mySeat)) return;
    const drop = getC4DropIndex(c4Board, col);
    if (drop === -1) return;
    const next = [...c4Board];
    next[drop] = c4Turn;
    playGameSound(checkConnect4Win(next) ? 'win' : 'move');
    setC4Board(next);
    setC4Turn(c4Turn === 1 ? 2 : 1);
    if (isOnlineMode) {
      void publishMove({ kind: 'move', game: 'connect4', idx: col, player: c4Turn });
    }
  };

  const handleCheckersClick = (idx: number) => {
    if (ckGameOver) return;
    if (mode === 'bot' && ckTurn !== 1) return;
    if (isOnlineMode && (!activeRoom || ckTurn !== mySeat)) return;

    if (ckSelected !== null) {
      const targetMove = ckLegalMoves.find((m) => m.from === ckSelected && m.to === idx);
      if (targetMove) {
        const res = applyCheckerMove(ckBoard, targetMove);
        playGameSound(targetMove.capture !== undefined ? 'capture' : res.promoted ? 'score' : 'move');
        setCkBoard(res.board);
        if (res.canMultiCapture) {
          setCkForcedPiece(targetMove.to);
          setCkSelected(targetMove.to);
          setCkMsg('連続ジャンプできます！');
        } else {
          setCkForcedPiece(null);
          setCkSelected(null);
          setCkTurn(ckTurn === 1 ? 2 : 1);
          setCkMsg(res.promoted ? 'キングに昇格しました！' : '');
        }
        if (isOnlineMode) {
          void publishMove({
            kind: 'move',
            game: 'checkers',
            from: targetMove.from,
            to: targetMove.to,
            capture: targetMove.capture,
            player: ckTurn,
          });
        }
        return;
      }
    }

    if (checkerOwner(ckBoard[idx]) === ckTurn && (ckForcedPiece === null || ckForcedPiece === idx)) {
      const hasMove = ckLegalMoves.some((m) => m.from === idx);
      if (hasMove) playGameSound('click');
      setCkSelected(hasMove ? idx : null);
    } else if (ckForcedPiece === null) {
      setCkSelected(null);
    }
  };

  const handleDbEdgeClick = (edgeKey: string) => {
    if (dbGameOver || dbState.edges[edgeKey]) return;
    if (mode === 'bot' && dbTurn !== 1) return;
    if (isOnlineMode && (!activeRoom || dbTurn !== mySeat)) return;
    const res = applyDbEdge(dbState, edgeKey, dbTurn);
    playGameSound(res.gameOver ? 'win' : res.completed > 0 ? 'score' : 'move');
    setDbState(res.state);
    setDbTurn(res.nextPlayer);
    setDbGameOver(res.gameOver);
    setDbMsg(res.completed > 0 ? 'ボックス獲得！もう1回引けます！' : '');
    if (isOnlineMode) {
      void publishMove({ kind: 'move', game: 'dots', edge: edgeKey, player: dbTurn });
    }
  };

  const resetGame = () => {
    playGameSound('click');
    resetLocalByGame(game);
    if (isOnlineMode && activeRoom) {
      void publishMove({ kind: 'reset', game });
    }
  };

  const sendGameInviteToTarget = async () => {
    const gameMeta = GAME_LIST.find((g) => g.id === game);
    const title = gameMeta?.label || selectedEntry?.title || 'ゲーム';
    const room = activeRoom || Math.random().toString(36).slice(2, 10).toUpperCase();
    const myName = activeAccount?.username || 'あなた';
    const maxP = inviteTargetType === 'group' ? inviteMaxPlayers : 2;

    if (inviteTargetType === 'dm') {
      const friend = invitableFriends.find((f) => (f.uuid || f.id) === selectedInviteTargetId);
      if (!friend) {
        onNotify?.('招待できるフレンドがまだいません');
        return;
      }
      setActiveRoom(room);
      setMySeat(1);
      setLobbyMaxPlayers(2);
      setLobbyPlayers([{ id: selfIdRef.current, name: myName, isHost: true }]);
      setMode('online');
      setOnlineStatus(`${friend.mcid} の承諾を待っています...`);
      setInviteSentTo(friend.mcid);
      playGameSound('score');
      await onSendGameInvite?.({
        gameId: game,
        gameTitle: title,
        roomId: room,
        maxPlayers: 2,
        targetType: 'dm',
        targetId: friend.uuid || friend.id,
        targetName: friend.mcid,
      });
      onNotify?.(`${friend.mcid} のDMに「${title}」の招待を送信しました！`);
      window.setTimeout(() => setInviteSentTo(''), 3000);
    } else {
      const group = groups.find((g) => g.id === selectedInviteTargetId);
      if (!group) {
        onNotify?.('招待できるグループがありません');
        return;
      }
      setActiveRoom(room);
      setMySeat(1);
      setLobbyMaxPlayers(maxP);
      setLobbyPlayers([{ id: selfIdRef.current, name: myName, isHost: true }]);
      setMode('online');
      setOnlineStatus(`グループ「${group.name}」の参加者を待っています（最大${maxP}人）...`);
      setInviteSentTo(group.name);
      playGameSound('score');
      await onSendGameInvite?.({
        gameId: game,
        gameTitle: title,
        roomId: room,
        maxPlayers: maxP,
        targetType: 'group',
        targetId: group.id,
        targetName: group.name,
      });
      onNotify?.(`グループ「${group.name}」に最大${maxP}人で招待を送信しました！`);
      window.setTimeout(() => setInviteSentTo(''), 3000);
    }
  };

  // Auto-open game & join room when user clicks "承諾して参加" in DM or Group chat!
  useEffect(() => {
    if (!pendingGameInvite) return;
    const hit =
      GAME_CATALOG.find((g) => g.boardId === pendingGameInvite.gameId) ||
      GAME_CATALOG.find((g) => g.id === `board-${pendingGameInvite.gameId}`);
    if (hit) {
      setSelectedEntry(hit);
      if (hit.boardId) setGame(hit.boardId);
    }
    const myName = activeAccount?.username || '参加者';
    setMode('online');
    setActiveRoom(pendingGameInvite.roomId);
    setMySeat(2);
    setLobbyMaxPlayers(pendingGameInvite.maxPlayers || 2);
    setLobbyPlayers([
      { id: 'host', name: pendingGameInvite.hostName, isHost: true },
      { id: selfIdRef.current, name: myName },
    ]);
    setOnlineStatus(`${pendingGameInvite.hostName} のゲームに参加しました！`);
    playGameSound('match');
    window.setTimeout(() => {
      void publishMove({
        kind: 'join',
        name: myName,
        maxPlayers: pendingGameInvite.maxPlayers || 2,
      });
    }, 250);
    onClearPendingGameInvite?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingGameInvite?.ts]);

  const p1Name = activeAccount?.username || 'P1';
  const p2Name =
    mode === 'bot'
      ? 'BOT'
      : mode === 'match'
      ? mmOpponent || '相手'
      : mode === 'online'
      ? lobbyPlayers.find((p) => p.id !== selfIdRef.current)?.name || 'フレンド'
      : 'P2';

  // 1) CATALOG HUB VIEW (default)
  if (!selectedEntry) {
    const soloTotal = GAME_CATALOG.filter((g) => g.mode === 'solo').length;
    const multiTotal = GAME_CATALOG.filter((g) => g.mode === 'multi').length;
    return (
      <div className="flex-1 min-w-0 overflow-y-auto p-5 sm:p-8 bg-frost-bg">
        <div className="max-w-6xl mx-auto space-y-5">
          {/* Header */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h1 className="text-xl font-bold text-white flex items-center gap-2">
                <Gamepad2 className="w-5 h-5 text-frost-ice" />
                <span>ゲームセンター</span>
              </h1>
              <p className="text-xs text-[#9AA4B4] mt-0.5">
                本格プレイ対応 {GAME_CATALOG.length} 種（Ninja HOPE・将棋・チェス・花札・大富豪など）＋ 世界ボードゲーム辞典 {WORLD_GAMES_DIRECTORY.length} 作品（重複・水増しなし）。
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={toggleMcTheme}
                className={`h-9 px-3 rounded-xl border text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap ${
                  mcTheme
                    ? 'bg-[#5f9f35]/25 border-[#8bc34a] text-[#dcedc8]'
                    : 'bg-white/6 border-white/12 text-[#9AA4B4] hover:text-white'
                }`}
              >
                <Box className="w-3.5 h-3.5" />
                <span>{mcTheme ? 'マイクラ風ON' : 'マイクラ風'}</span>
              </button>
              <button
                type="button"
                onClick={toggleSound}
                className={`h-9 px-3 rounded-xl border text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap ${
                  soundOn
                    ? 'bg-emerald-500/15 border-emerald-400/40 text-emerald-200'
                    : 'bg-white/6 border-white/12 text-[#9AA4B4]'
                }`}
              >
                {soundOn ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
                <span>{soundOn ? 'サウンドON' : 'サウンドOFF'}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  const pool = filteredCatalog.length > 0 ? filteredCatalog : GAME_CATALOG;
                  openCatalogGame(pool[Math.floor(Math.random() * pool.length)]);
                }}
                className="h-9 px-4 rounded-xl frost-primary-btn text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap"
              >
                <Shuffle className="w-3.5 h-3.5" />
                <span>おまかせで1本遊ぶ</span>
              </button>
            </div>
          </div>

          {/* Featured Special: Ninja HOPE Banner */}
          <div className="rounded-2xl bg-gradient-to-r from-amber-900/45 via-stone-900/90 to-rose-900/35 border border-amber-400/40 p-4 flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3.5 min-w-0">
              <div className="w-12 h-12 rounded-2xl bg-amber-500/20 border border-amber-300/40 flex items-center justify-center text-2xl shrink-0">
                🥷
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="px-2 py-0.5 rounded bg-amber-400/20 text-amber-200 text-[10px] font-bold inline-flex items-center gap-1">
                    <Sparkles className="w-3 h-3" />
                    特別収録
                  </span>
                  <span className="text-sm font-black text-white">Ninja HOPE（公式9×9盤面）</span>
                </div>
                <p className="text-xs text-amber-100/80 mt-0.5">
                  白サイコロ（移動）か緑・赤サイコロ（接近＋弓）を振り、サムライ・カタパルト・騎馬兵と地形を活かして相手の城を落とせ！
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <a
                href="https://ninjahope.com/shop/"
                target="_blank"
                rel="noopener noreferrer"
                className="h-9 px-3.5 rounded-xl bg-white/8 hover:bg-white/15 border border-amber-300/30 text-amber-100 text-xs font-bold inline-flex items-center gap-1.5"
              >
                <span>公式ショップ</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
              <button
                type="button"
                onClick={() => openById('board-aim')}
                className="h-9 px-3.5 rounded-xl bg-cyan-500/20 hover:bg-cyan-500/35 border border-cyan-300/50 text-cyan-100 text-xs font-black inline-flex items-center gap-1.5"
              >
                <span>🎯 エイム練習</span>
              </button>
              <button
                type="button"
                onClick={() => openById('board-ninjahope')}
                className="h-9 px-4 rounded-xl bg-amber-500 hover:bg-amber-400 text-stone-950 text-xs font-black inline-flex items-center gap-1.5"
              >
                <span>今すぐ遊ぶ</span>
              </button>
            </div>
          </div>

          {/* Hub Tab Switch */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => { setHubTab('playable'); setVisibleCount(48); }}
              className={`h-9 px-4 rounded-xl text-xs font-bold border inline-flex items-center gap-1.5 transition-colors ${
                hubTab === 'playable'
                  ? 'bg-frost-blue border-frost-ice text-white'
                  : 'bg-frost-surface border-[var(--frost-border)] text-[#9AA4B4] hover:text-white'
              }`}
            >
              <Gamepad2 className="w-3.5 h-3.5" />
              <span>遊べるゲーム（{GAME_CATALOG.length}種）</span>
            </button>
            <button
              type="button"
              onClick={() => { setHubTab('encyclopedia'); setVisibleCount(48); }}
              className={`h-9 px-4 rounded-xl text-xs font-bold border inline-flex items-center gap-1.5 transition-colors ${
                hubTab === 'encyclopedia'
                  ? 'bg-frost-blue border-frost-ice text-white'
                  : 'bg-frost-surface border-[var(--frost-border)] text-[#9AA4B4] hover:text-white'
              }`}
            >
              <BookOpen className="w-3.5 h-3.5" />
              <span>世界ボードゲーム辞典（{WORLD_GAMES_DIRECTORY.length}作品）</span>
            </button>
          </div>

          {/* Search & Mode Filters */}
          <div className="rounded-2xl bg-frost-surface border border-[var(--frost-border)] p-4 space-y-3">
            <div className="relative">
              <Search className="w-4 h-4 text-[#8E99AD] absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setVisibleCount(48);
                }}
                placeholder="ゲーム名・地域・ジャンルで検索（例: Ninja HOPE, 将棋, カタン, 花札, UNO, 大富豪）"
                className="w-full h-10 pl-10 pr-4 rounded-xl bg-frost-input border border-[var(--frost-border)] text-xs text-white focus:border-frost-ice focus:outline-none"
              />
            </div>

            {hubTab === 'playable' ? (
              <>
                <div className="flex flex-wrap items-center gap-2">
                  {([
                    ['all', `すべて (${GAME_CATALOG.length})`],
                    ['multi', `対戦・BOT (${multiTotal})`],
                    ['solo', `1人プレイ (${soloTotal})`],
                    ['fav', `★ お気に入り (${favorites.length})`],
                    ['recent', `最近遊んだ (${recents.length})`],
                  ] as const).map(([id, label]) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => {
                        setModeFilter(id);
                        setVisibleCount(48);
                      }}
                      className={`h-8 px-3 rounded-lg text-xs font-semibold border transition-colors ${
                        modeFilter === id
                          ? 'bg-frost-blue border-frost-ice text-white'
                          : 'bg-frost-bg border-[var(--frost-border)] text-[#9AA4B4] hover:text-white'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>

                <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-white/8">
                  {(Object.keys(CATEGORY_LABELS) as Array<'all' | GameCategory>).map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => {
                        setCatFilter(cat);
                        setVisibleCount(48);
                      }}
                      className={`h-7 px-2.5 rounded-lg text-[11px] font-semibold transition-colors ${
                        catFilter === cat
                          ? 'bg-[var(--frost-blue-soft)] text-frost-ice-light border border-frost-ice/40'
                          : 'bg-white/5 text-[#9AA4B4] hover:text-white border border-transparent'
                      }`}
                    >
                      {CATEGORY_LABELS[cat]}
                    </button>
                  ))}
                  <span className="ml-auto text-[11px] text-[#7D91AA] font-semibold tabular-nums">
                    {filteredCatalog.length.toLocaleString()} 件ヒット
                  </span>
                </div>
              </>
            ) : (
              <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-white/8">
                {ENCYCLOPEDIA_GENRES.map((g) => (
                  <button
                    key={g}
                    type="button"
                    onClick={() => {
                      setEncGenre(g);
                      setVisibleCount(48);
                    }}
                    className={`h-7 px-2.5 rounded-lg text-[11px] font-semibold transition-colors ${
                      encGenre === g
                        ? 'bg-[var(--frost-blue-soft)] text-frost-ice-light border border-frost-ice/40'
                        : 'bg-white/5 text-[#9AA4B4] hover:text-white border border-transparent'
                    }`}
                  >
                    {g === 'all' ? 'すべて' : g}
                  </button>
                ))}
                <span className="ml-auto text-[11px] text-[#7D91AA] font-semibold tabular-nums">
                  {filteredEncyclopedia.length.toLocaleString()} 作品ヒット
                </span>
              </div>
            )}
          </div>

          {/* Grid */}
          {hubTab === 'encyclopedia' ? (
            filteredEncyclopedia.length === 0 ? (
              <div className="rounded-2xl bg-frost-surface border border-[var(--frost-border)] p-12 text-center text-sm text-[#8E99AD]">
                条件に一致するボードゲームが見つかりませんでした。
              </div>
            ) : (
              <>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {filteredEncyclopedia.slice(0, visibleCount).map((item) => (
                    <div
                      key={item.id}
                      className={`rounded-2xl bg-frost-surface border p-4 flex flex-col justify-between gap-3 ${
                        item.playableId === 'board-ninjahope'
                          ? 'border-amber-400/50 bg-amber-950/20'
                          : 'border-[var(--frost-border)]'
                      }`}
                    >
                      <div className="space-y-1.5">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="text-xs font-black text-white">{item.title}</div>
                            <div className="text-[10px] text-[#7D91AA]">{item.en}</div>
                          </div>
                          <span className="text-[10px] px-2 py-0.5 rounded bg-white/8 text-[#C5CEDD] whitespace-nowrap shrink-0">
                            {item.region}
                          </span>
                        </div>
                        <p className="text-[11px] text-[#AAB4C6] leading-relaxed">{item.summary}</p>
                        <div className="flex flex-wrap gap-1.5 text-[10px] text-[#8E99AD]">
                          <span className="px-1.5 py-0.5 rounded bg-black/25">{item.genre}</span>
                          <span className="px-1.5 py-0.5 rounded bg-black/25">👥 {item.players}</span>
                          <span className="px-1.5 py-0.5 rounded bg-black/25">⏱ {item.time}</span>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 pt-2 border-t border-white/8">
                        {item.playableId ? (
                          <button
                            type="button"
                            onClick={() => openById(item.playableId)}
                            className="h-7 px-3 rounded-lg bg-frost-blue hover:bg-frost-blue-hover text-white text-[11px] font-bold"
                          >
                            今すぐ遊ぶ
                          </button>
                        ) : item.similarId ? (
                          <button
                            type="button"
                            onClick={() => openById(item.similarId)}
                            className="h-7 px-3 rounded-lg bg-white/8 hover:bg-white/15 text-slate-200 text-[11px] font-semibold"
                          >
                            近いルールで遊ぶ
                          </button>
                        ) : null}
                        <a
                          href={
                            item.officialUrl ||
                            `https://boardgamegeek.com/geeksearch.php?action=search&objecttype=boardgame&q=${encodeURIComponent(item.en)}`
                          }
                          target="_blank"
                          rel="noopener noreferrer"
                          className="ml-auto h-7 px-2.5 rounded-lg bg-white/5 hover:bg-white/12 text-[#9AA4B4] hover:text-white text-[10px] font-semibold inline-flex items-center gap-1"
                        >
                          <span>{item.officialUrl ? '公式' : 'BGG'}</span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      </div>
                    </div>
                  ))}
                </div>
                {filteredEncyclopedia.length > visibleCount && (
                  <div className="flex justify-center pt-2 pb-6">
                    <button
                      type="button"
                      onClick={() => setVisibleCount((v) => v + 48)}
                      className="h-10 px-6 rounded-xl bg-frost-surface hover:bg-frost-surface-hover border border-[var(--frost-border)] text-xs font-bold text-white"
                    >
                      さらに表示（残り {(filteredEncyclopedia.length - visibleCount).toLocaleString()} 作品）
                    </button>
                  </div>
                )}
              </>
            )
          ) : filteredCatalog.length === 0 ? (
            <div className="rounded-2xl bg-frost-surface border border-[var(--frost-border)] p-12 text-center text-sm text-[#8E99AD]">
              条件に一致するゲームが見つかりませんでした。検索ワードやカテゴリを変えてみてください。
            </div>
          ) : (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
                {filteredCatalog.slice(0, visibleCount).map((entry) => {
                  const isFav = favorites.includes(entry.id);
                  const best = bestScores[entry.id];
                  return (
                    <div
                      key={entry.id}
                      onClick={() => openCatalogGame(entry)}
                      className={`group rounded-2xl bg-frost-surface border p-3.5 cursor-pointer transition-all flex flex-col justify-between gap-3 ${
                        entry.id === 'board-ninjahope'
                          ? 'border-amber-400/60 hover:border-amber-300 bg-amber-950/15'
                          : 'border-[var(--frost-border)] hover:border-frost-ice/60'
                      }`}
                    >
                      <div className="flex items-start gap-3">
                        <div
                          className="w-10 h-10 rounded-xl flex items-center justify-center text-xl shrink-0 border border-white/10"
                          style={{ background: `${entry.accent}20` }}
                        >
                          {entry.icon}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="text-xs font-bold text-white truncate group-hover:text-frost-ice-light transition-colors">
                            {entry.title}
                          </div>
                          <div className="text-[10px] text-[#8E99AD] truncate mt-0.5">
                            {entry.subtitle}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            toggleFav(entry.id);
                          }}
                          className="p-1 rounded-lg hover:bg-white/10 shrink-0"
                          title="お気に入り"
                        >
                          <Star
                            className={`w-3.5 h-3.5 ${
                              isFav ? 'fill-amber-300 text-amber-300' : 'text-[#64748b]'
                            }`}
                          />
                        </button>
                      </div>
                      <div className="flex items-center justify-between text-[10px] pt-2 border-t border-white/8">
                        <span className="px-2 py-0.5 rounded bg-white/6 text-[#C5CEDD] font-semibold">
                          {entry.region ? entry.region : entry.mode === 'multi' ? '対戦 / BOT' : '1人プレイ'}
                        </span>
                        <div className="flex items-center gap-2">
                          {best > 0 && (
                            <span className="text-amber-300 font-bold tabular-nums">
                              ★ {best}
                            </span>
                          )}
                          <span
                            className={`font-semibold ${
                              entry.difficulty === 'hard'
                                ? 'text-rose-300'
                                : entry.difficulty === 'easy'
                                ? 'text-emerald-300'
                                : 'text-sky-300'
                            }`}
                          >
                            {entry.difficulty === 'hard' ? '上級' : entry.difficulty === 'easy' ? '初級' : '標準'}
                          </span>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              {filteredCatalog.length > visibleCount && (
                <div className="flex justify-center pt-2 pb-6">
                  <button
                    type="button"
                    onClick={() => setVisibleCount((v) => v + 48)}
                    className="h-10 px-6 rounded-xl bg-frost-surface hover:bg-frost-surface-hover border border-[var(--frost-border)] text-xs font-bold text-white"
                  >
                    さらに読み込む（残り {(filteredCatalog.length - visibleCount).toLocaleString()} 件）
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    );
  }

  // 2) SOLO GAME VIEW
  if (selectedEntry.engine !== 'board') {
    return (
      <div className="flex-1 min-w-0 overflow-y-auto p-5 sm:p-8 bg-frost-bg">
        <div className="max-w-4xl mx-auto space-y-4">
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setSelectedEntry(null)}
              className="h-9 px-3.5 rounded-xl bg-frost-surface hover:bg-frost-surface-hover border border-[var(--frost-border)] text-xs font-bold text-white inline-flex items-center gap-1.5"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>ゲーム一覧に戻る（{GAME_CATALOG.length}種）</span>
            </button>
            <button
              type="button"
              onClick={toggleSound}
              className={`h-9 px-3 rounded-xl border text-xs font-bold inline-flex items-center gap-1.5 ${
                soundOn
                  ? 'bg-emerald-500/15 border-emerald-400/40 text-emerald-200'
                  : 'bg-white/6 border-white/12 text-[#9AA4B4]'
              }`}
            >
              {soundOn ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
              <span>{soundOn ? 'サウンドON' : 'サウンドOFF'}</span>
            </button>
          </div>
          <SoloGameEngine
            game={selectedEntry}
            bestScore={bestScores[selectedEntry.id] || 0}
            isFavorite={favorites.includes(selectedEntry.id)}
            onToggleFavorite={() => toggleFav(selectedEntry.id)}
            onRecordScore={(s) => recordScore(selectedEntry.id, s)}
          />
        </div>
      </div>
    );
  }

  // 3) MULTIPLAYER / BOT BOARD ARENA
  return (
    <div className="flex-1 min-w-0 overflow-y-auto p-5 sm:p-8 bg-frost-bg">
      <div className="max-w-5xl mx-auto space-y-5">
        {/* Header */}
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h1 className="text-xl font-bold text-white flex items-center gap-2">
                <Gamepad2 className="w-5 h-5 text-frost-ice" />
                <span>世界のボード・カードゲーム（全{GAME_LIST.length}種）</span>
              </h1>
              <p className="text-xs text-[#9AA4B4] mt-0.5">
                世界各地の定番・古代ボードゲームを BOT / 2P / オンラインで遊べます（効果音対応）。
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={toggleMcTheme}
                className={`h-9 px-3 rounded-xl border text-xs font-bold inline-flex items-center gap-1.5 ${
                  mcTheme
                    ? 'bg-[#5f9f35]/25 border-[#8bc34a] text-[#dcedc8]'
                    : 'bg-white/6 border-white/12 text-[#9AA4B4] hover:text-white'
                }`}
              >
                <Box className="w-3.5 h-3.5" />
                <span>{mcTheme ? 'マイクラ風ON' : 'マイクラ風'}</span>
              </button>
              <button
                type="button"
                onClick={toggleSound}
                className={`h-9 px-3 rounded-xl border text-xs font-bold inline-flex items-center gap-1.5 ${
                  soundOn
                    ? 'bg-emerald-500/15 border-emerald-400/40 text-emerald-200'
                    : 'bg-white/6 border-white/12 text-[#9AA4B4]'
                }`}
              >
                {soundOn ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
                <span>{soundOn ? 'ON' : 'OFF'}</span>
              </button>
              <button
                type="button"
                onClick={() => setSelectedEntry(null)}
                className="h-9 px-3.5 rounded-xl bg-frost-surface hover:bg-frost-surface-hover border border-[var(--frost-border)] text-xs font-bold text-white inline-flex items-center gap-1.5"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>ゲーム一覧へ</span>
              </button>
            </div>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-1.5 p-1.5 rounded-2xl bg-frost-surface border border-[var(--frost-border)]">
            {GAME_LIST.map((g) => (
              <button
                key={g.id}
                type="button"
                onClick={() => setGame(g.id)}
                className={`h-11 px-2 rounded-xl flex flex-col items-center justify-center transition-colors ${
                  game === g.id
                    ? 'bg-frost-blue text-white shadow'
                    : 'text-[#9AA4B4] hover:text-white hover:bg-white/6'
                }`}
              >
                <span className="text-xs font-bold whitespace-nowrap">{g.label}</span>
                <span className="text-[10px] opacity-75">{g.sub}</span>
              </button>
            ))}
          </div>
        </div>

        {/* Mode & Controls */}
        <div className="rounded-2xl bg-frost-surface border border-[var(--frost-border)] p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 flex-wrap">
            {([
              ['bot', 'BOT対戦', Bot],
              ['local', 'ローカル2P', Users],
              ['match', 'オンラインマッチ', Globe],
              ['online', 'フレンド招待', Wifi],
            ] as const).map(([id, label, Icon]) => (
              <button
                key={id}
                type="button"
                onClick={() => {
                  setMode(id);
                  setMmSearching(false);
                  if (id !== 'online' && id !== 'match') {
                    setActiveRoom(null);
                    setMmOpponent('');
                    setOnlineStatus('');
                  }
                }}
                className={`h-8 px-3 rounded-lg text-xs font-semibold border inline-flex items-center gap-1.5 ${
                  mode === id
                    ? 'bg-[var(--frost-blue-soft)] border-frost-ice text-white'
                    : 'bg-frost-bg border-[var(--frost-border)] text-[#9AA4B4] hover:text-white'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{label}</span>
              </button>
            ))}

            {mode === 'bot' && (
              <select
                value={botLevel}
                onChange={(e) => setBotLevel(e.target.value as BotLevel)}
                className="h-8 px-2.5 rounded-lg bg-frost-input border border-[var(--frost-border)] text-xs text-white"
              >
                <option value="easy">かんたん</option>
                <option value="normal">ふつう</option>
                <option value="hard">つよい</option>
              </select>
            )}
          </div>

          <button
            type="button"
            onClick={resetGame}
            className="h-8 px-3 rounded-lg bg-white/8 hover:bg-white/15 border border-white/12 text-xs font-semibold text-white inline-flex items-center gap-1.5"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>リセット</span>
          </button>
        </div>

        {/* Quick Online Matchmaking Panel */}
        {mode === 'match' && (
          <div className="rounded-2xl bg-gradient-to-r from-[#12263a] via-[#182942] to-[#12302c] border border-sky-400/40 p-4 flex flex-wrap items-center justify-between gap-3 shadow-lg">
            <div className="space-y-0.5 min-w-0">
              <div className="flex items-center gap-2 text-xs font-black text-sky-200">
                <Globe className="w-4 h-4" />
                <span>オンラインマッチ（自動ランダム対戦）</span>
              </div>
              <p className="text-[11px] text-[#B8C5D6]">
                {LOCAL_ONLY_BOARDS.has(game)
                  ? 'このゲームは現在 オンラインマッチ非対応です（本将棋 9×9 / オセロ / 五目並べ / 四目並べ / チェッカー / マンカラ / ドット＆ボックス で対応）'
                  : activeRoom
                  ? `対戦中：${p1Name}（${mySeat === 1 ? '先手' : '後手'}） vs ${mmOpponent || '相手'}`
                  : mmSearching
                  ? '同じゲームを選んでいる相手を探しています...'
                  : 'ボタンを押すと、同じゲームで待機中のプレイヤーと自動マッチングします。'}
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {mmSearching ? (
                <button
                  type="button"
                  onClick={cancelQuickMatch}
                  className="h-9 px-4 rounded-xl bg-rose-500/20 hover:bg-rose-500/35 border border-rose-400/40 text-rose-100 text-xs font-bold inline-flex items-center gap-1.5"
                >
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>検索中... キャンセル</span>
                  <X className="w-3.5 h-3.5" />
                </button>
              ) : (
                <button
                  type="button"
                  disabled={LOCAL_ONLY_BOARDS.has(game)}
                  onClick={startQuickMatch}
                  className="h-9 px-4 rounded-xl bg-gradient-to-r from-sky-500 to-emerald-500 hover:brightness-110 disabled:opacity-40 text-stone-950 text-xs font-black inline-flex items-center gap-1.5 shadow cursor-pointer"
                >
                  <Globe className="w-3.5 h-3.5" />
                  <span>{activeRoom ? '別の相手をさがす' : '対戦相手をさがす'}</span>
                </button>
              )}
            </div>
          </div>
        )}

        {/* Friend & Group DM Invite Panel (VC-style — NO room code input!) */}
        {mode === 'online' && (
          <div className="rounded-2xl bg-gradient-to-r from-[#172133] via-[#1a253b] to-[#13222b] border border-emerald-400/35 p-4 space-y-3 shadow-lg">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-black text-emerald-200">
                <UserPlus className="w-4 h-4" />
                <span>フレンド / グループに招待を送る（DMのボタンをクリックして参加！）</span>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setInviteTargetType('dm')}
                  className={`h-7 px-3 rounded-lg text-[11px] font-bold border ${
                    inviteTargetType === 'dm'
                      ? 'bg-emerald-500/25 border-emerald-400 text-emerald-100'
                      : 'bg-black/25 border-white/12 text-[#9AA4B4] hover:text-white'
                  }`}
                >
                  フレンドDM（2人）
                </button>
                <button
                  type="button"
                  onClick={() => setInviteTargetType('group')}
                  className={`h-7 px-3 rounded-lg text-[11px] font-bold border ${
                    inviteTargetType === 'group'
                      ? 'bg-sky-500/25 border-sky-400 text-sky-100'
                      : 'bg-black/25 border-white/12 text-[#9AA4B4] hover:text-white'
                  }`}
                >
                  グループ招待（最大人数設定）
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              {inviteTargetType === 'dm' ? (
                invitableFriends.length > 0 ? (
                  <select
                    value={selectedInviteTargetId}
                    onChange={(e) => setSelectedInviteTargetId(e.target.value)}
                    className="h-9 px-3 rounded-xl bg-frost-input border border-white/15 text-xs font-bold text-white min-w-[200px]"
                  >
                    {invitableFriends.map((f) => (
                      <option key={f.uuid || f.id} value={f.uuid || f.id}>
                        {f.mcid} ({f.status === 'offline' ? 'オフライン' : 'オンライン'})
                      </option>
                    ))}
                  </select>
                ) : (
                  <span className="text-xs text-amber-200/90 font-semibold">
                    ※ フレンドタブからフレンドを追加すると、ここから直接DM招待できます
                  </span>
                )
              ) : groups.length > 0 ? (
                <>
                  <select
                    value={selectedInviteTargetId}
                    onChange={(e) => setSelectedInviteTargetId(e.target.value)}
                    className="h-9 px-3 rounded-xl bg-frost-input border border-white/15 text-xs font-bold text-white min-w-[180px]"
                  >
                    {groups.map((g) => (
                      <option key={g.id} value={g.id}>
                        {g.name} ({g.members.length}人)
                      </option>
                    ))}
                  </select>
                  <label className="inline-flex items-center gap-1.5 text-xs font-bold text-sky-100">
                    <span>最大人数</span>
                    <select
                      value={inviteMaxPlayers}
                      onChange={(e) => setInviteMaxPlayers(Number(e.target.value))}
                      className="h-9 px-2.5 rounded-xl bg-frost-input border border-sky-400/40 text-xs font-black text-white"
                    >
                      {[2, 3, 4, 5, 6, 8, 10].map((n) => (
                        <option key={n} value={n}>{n}人</option>
                      ))}
                    </select>
                  </label>
                </>
              ) : (
                <span className="text-xs text-amber-200/90 font-semibold">
                  ※ フレンドタブでグループを作成すると、最大人数を決めて全員に招待を送れます
                </span>
              )}

              <button
                type="button"
                disabled={
                  (inviteTargetType === 'dm' ? invitableFriends.length === 0 : groups.length === 0) ||
                  !onSendGameInvite
                }
                onClick={() => void sendGameInviteToTarget()}
                className="h-9 px-4 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 hover:brightness-110 disabled:opacity-40 text-stone-950 text-xs font-black inline-flex items-center gap-1.5 shadow cursor-pointer"
              >
                {inviteSentTo ? <Check className="w-3.5 h-3.5" /> : <Send className="w-3.5 h-3.5" />}
                <span>{inviteSentTo ? `${inviteSentTo} に送信済み！` : '招待を送信'}</span>
              </button>

              {onlineStatus && (
                <span className="text-xs text-emerald-300 font-bold ml-auto">
                  {onlineStatus}
                </span>
              )}
            </div>

            {activeRoom && (
              <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-white/10">
                <span className="text-[11px] font-black text-slate-300">
                  参加中 ({lobbyPlayers.length} / {lobbyMaxPlayers}人):
                </span>
                {lobbyPlayers.map((p) => (
                  <span
                    key={p.id}
                    className="px-2.5 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-400/40 text-emerald-100 text-[11px] font-bold"
                  >
                    {p.isHost ? '👑 ' : ''}{p.name}
                  </span>
                ))}
              </div>
            )}
          </div>
        )}

        {/* AUTHENTIC 9x9 HON-SHOGI */}
        {game === 'shogi99' && (
          <div className={`rounded-2xl border p-4 sm:p-6 flex flex-col items-center ${mcTheme ? 'bg-[#3b2f1e] border-[#78c257]' : 'bg-frost-surface border-[var(--frost-border)]'}`}>
            <HonShogi9x9
              mode={isOnlineMode ? 'online' : mode === 'local' ? 'local' : 'bot'}
              mySeat={mySeat}
              mcTheme={mcTheme}
              activeSkin={activeSkin}
              playerName={p1Name}
              opponentName={p2Name}
              externalMove={shogiExtMove}
              externalResetSeq={shogiResetSeq}
              onLocalMove={(mv) => {
                if (isOnlineMode && activeRoom) {
                  void publishMove({ kind: 'move', game: 'shogi99', ...mv });
                }
              }}
            />
          </div>
        )}

        {/* OTHELLO */}
        {game === 'othello' && (
          <div className="flex flex-col items-center gap-4">
            <div className="flex items-center gap-6 text-sm font-bold">
              <div
                className={`px-4 py-2 rounded-xl border flex items-center gap-2 ${
                  otTurn === 1 && !otGameOver
                    ? 'bg-[#172131] border-emerald-400 text-white'
                    : 'bg-frost-surface border-[var(--frost-border)] text-[#9AA4B4]'
                }`}
              >
                <span className="w-4 h-4 rounded-full bg-[#111827] border border-white/40 inline-block" />
                <span>{p1Name}: {otCounts.b}</span>
              </div>
              <div
                className={`px-4 py-2 rounded-xl border flex items-center gap-2 ${
                  otTurn === 2 && !otGameOver
                    ? 'bg-[#172131] border-emerald-400 text-white'
                    : 'bg-frost-surface border-[var(--frost-border)] text-[#9AA4B4]'
                }`}
              >
                <span className="w-4 h-4 rounded-full bg-[#f8fafc] border border-black/20 inline-block" />
                <span>{p2Name}: {otCounts.w}</span>
              </div>
            </div>
            {otGameOver ? (
              <div className="px-4 py-2 rounded-xl bg-amber-500/20 border border-amber-400/40 text-amber-200 text-xs font-bold flex items-center gap-2">
                <Trophy className="w-4 h-4" />
                <span>
                  {otCounts.b > otCounts.w ? '黒の勝利！' : otCounts.w > otCounts.b ? `${p2Name}の勝利！` : '引き分け！'}
                </span>
              </div>
            ) : (
              otMsg && <div className="text-xs text-frost-ice-light font-semibold">{otMsg}</div>
            )}
            <div
              className={`grid grid-cols-8 gap-1.5 p-3.5 shadow-2xl border-4 ${
                mcTheme
                  ? 'rounded-sm bg-[#5d4037] border-[#3e2723]'
                  : 'rounded-2xl bg-[#0e3f2d] border-[#09291d]'
              }`}
            >
              {otBoard.map((cell, idx) => {
                const canPlace = !otGameOver && otValidMoves.includes(idx) && (mode !== 'bot' || otTurn === 1);
                return (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => handleOthelloClick(idx)}
                    className={`w-12 h-12 sm:w-16 sm:h-16 flex items-center justify-center relative transition-colors ${
                      mcTheme
                        ? 'rounded-[2px] bg-[#64a338] hover:bg-[#76b843] border-2 border-t-[#8bc34a] border-l-[#8bc34a] border-b-[#467527] border-r-[#467527]'
                        : 'rounded-lg bg-[#145c42] hover:bg-[#1a7051]'
                    }`}
                  >
                    {cell === 1 && (
                      <span
                        className={`w-9 h-9 sm:w-12 sm:h-12 shadow-lg border-2 ${
                          mcTheme
                            ? 'rounded-[3px] bg-gradient-to-br from-[#3b2654] to-[#120b1f] border-[#6b4d94]'
                            : 'rounded-full bg-gradient-to-br from-[#334155] to-[#020617] border-white/25'
                        }`}
                      />
                    )}
                    {cell === 2 && (
                      <span
                        className={`w-9 h-9 sm:w-12 sm:h-12 shadow-lg border-2 ${
                          mcTheme
                            ? 'rounded-[3px] bg-gradient-to-br from-[#fdfbf7] to-[#d6cfc2] border-[#b5ab98]'
                            : 'rounded-full bg-gradient-to-br from-white to-[#cbd5e1] border-black/20'
                        }`}
                      />
                    )}
                    {canPlace && (
                      <span
                        className={`w-3.5 h-3.5 bg-amber-300/85 ring-2 ring-white/40 ${
                          mcTheme ? 'rounded-[2px]' : 'rounded-full'
                        }`}
                      />
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* MANCALA */}
        {game === 'mancala' && (() => {
          const mcPreview =
            mcHoverPit !== null && !mcGameOver
              ? previewMancalaPath(mcPits, mcHoverPit, mcTurn)
              : null;
          return (
            <div className="flex flex-col items-center gap-4 w-full">
              <div className="flex flex-wrap items-center justify-center gap-4 text-sm font-bold">
                <div
                  className={`px-4 py-2 rounded-xl border flex items-center gap-2 transition-all ${
                    mcTurn === 1 && !mcGameOver
                      ? 'bg-[#132920] border-emerald-400 text-white shadow-[0_0_16px_rgba(52,211,153,0.2)]'
                      : 'bg-frost-surface border-[var(--frost-border)] text-[#9AA4B4]'
                  }`}
                >
                  <span className="w-2.5 h-2.5 rounded-full bg-emerald-400" />
                  <span>{p1Name}: {mcPits[6]}</span>
                </div>
                <div
                  className={`px-4 py-2 rounded-xl border flex items-center gap-2 transition-all ${
                    mcTurn === 2 && !mcGameOver
                      ? 'bg-[#2c2112] border-amber-400 text-white shadow-[0_0_16px_rgba(251,191,36,0.2)]'
                      : 'bg-frost-surface border-[var(--frost-border)] text-[#9AA4B4]'
                  }`}
                >
                  <span className="w-2.5 h-2.5 rounded-full bg-amber-400" />
                  <span>{p2Name}: {mcPits[13]}</span>
                </div>
              </div>

              {/* Dynamic Status / Hover Preview */}
              {mcGameOver ? (
                <div className="px-4 py-2 rounded-xl bg-amber-500/20 border border-amber-400/50 text-amber-200 text-xs font-black flex items-center gap-2 shadow-lg">
                  <Trophy className="w-4 h-4" />
                  <span>
                    {mcPits[6] > mcPits[13]
                      ? `${p1Name} の勝利！（${mcPits[6]} - ${mcPits[13]}）`
                      : mcPits[13] > mcPits[6]
                      ? `${p2Name} の勝利！（${mcPits[13]} - ${mcPits[6]}）`
                      : `引き分け！（${mcPits[6]} - ${mcPits[13]}）`}
                  </span>
                </div>
              ) : mcPreview ? (
                <div className="h-7 px-3.5 rounded-full bg-white/8 border border-white/15 text-[11px] font-bold flex items-center gap-2">
                  <span className="text-slate-300">石 {mcPits[mcHoverPit!]}個を反時計回りに配る</span>
                  {mcPreview.isExtraTurn && (
                    <span className="text-amber-300 font-black">★ ぴったりゴール！もう1回！</span>
                  )}
                  {mcPreview.isCapture && (
                    <span className="text-rose-300 font-black">⚔ 向かい取り！{mcPreview.captureCount}個ゲット！</span>
                  )}
                </div>
              ) : mcMsg ? (
                <div className="h-7 px-3.5 rounded-full bg-amber-500/15 border border-amber-300/40 text-amber-200 text-xs font-black flex items-center">
                  {mcMsg}
                </div>
              ) : (
                <div className="h-7 text-[11px] text-[#8E99AD] flex items-center">
                  自分の穴にカーソルを合わせると着地先をプレビューできます
                </div>
              )}

              {/* Carved Walnut Mancala Board */}
              <div
                className="w-full max-w-[780px] rounded-[28px] p-4 sm:p-6 shadow-[0_24px_48px_rgba(0,0,0,0.6),inset_0_2px_4px_rgba(255,220,170,0.28)] border-[5px] border-[#241409] grid grid-cols-[76px_1fr_76px] sm:grid-cols-[100px_1fr_100px] gap-3 sm:gap-5 items-center"
                style={{
                  background:
                    'repeating-linear-gradient(93deg, rgba(255,255,255,0.025) 0px, rgba(255,255,255,0.025) 2px, transparent 2px, transparent 10px), linear-gradient(165deg, #6b4222 0%, #4e2d15 52%, #351d0d 100%)',
                }}
                onMouseLeave={() => setMcHoverPit(null)}
              >
                {/* P2 Store (left) */}
                <div
                  className={`relative h-48 sm:h-56 rounded-[36px] border-2 transition-all overflow-hidden flex flex-col items-center justify-between py-2.5 shadow-[inset_0_8px_18px_rgba(0,0,0,0.75),inset_0_-2px_6px_rgba(255,210,160,0.12)] ${
                    mcPreview?.lastPos === 13 && mcPreview.isExtraTurn
                      ? 'border-amber-300 ring-4 ring-amber-300/40 bg-[#27180c]'
                      : mcPreview?.pathSet.has(13)
                      ? 'border-amber-400/75 bg-[#23150a]'
                      : mcLastPos === 13
                      ? 'border-amber-300/80 bg-[#211309]'
                      : 'border-[#221208] bg-[#1e1108]'
                  }`}
                >
                  <MancalaStones count={mcPits[13]} pitSeed={13} store />
                  <span className="relative z-10 px-2 py-0.5 rounded-full bg-black/60 text-[10px] text-amber-200/90 font-bold backdrop-blur-sm">
                    {p2Name}
                  </span>
                  <span className="relative z-10 px-2.5 py-0.5 rounded-full bg-black/70 border border-amber-300/35 text-xl font-black text-amber-200 tabular-nums backdrop-blur-sm">
                    {mcPits[13]}
                  </span>
                </div>

                {/* Center 2x6 Pits */}
                <div className="space-y-4 sm:space-y-5">
                  {/* Top Row: P2 (12..7) */}
                  <div className="grid grid-cols-6 gap-2 sm:gap-3">
                    {[12, 11, 10, 9, 8, 7].map((idx) => {
                      const playable = !mcGameOver && mode !== 'bot' && mcTurn === 2 && mcPits[idx] > 0;
                      const isHovered = mcHoverPit === idx;
                      const inPath = mcPreview?.pathSet.has(idx);
                      const isLastPreview = mcPreview?.lastPos === idx;
                      const isCaptureTarget = mcPreview?.captureOppIdx === idx;
                      return (
                        <button
                          key={idx}
                          type="button"
                          disabled={!playable}
                          onMouseEnter={() => playable && setMcHoverPit(idx)}
                          onClick={() => handleMancalaClick(idx)}
                          className={`relative aspect-square rounded-full transition-all overflow-hidden flex items-end justify-center pb-1.5 shadow-[inset_0_6px_14px_rgba(0,0,0,0.82),inset_0_-2px_4px_rgba(255,215,170,0.14)] border-2 ${
                            isCaptureTarget
                              ? 'border-rose-400 ring-3 ring-rose-400/60 scale-105 bg-[#36141a]'
                              : isHovered
                              ? 'border-amber-300 ring-3 ring-amber-300/50 scale-105 bg-[#2d1a0d] cursor-pointer'
                              : isLastPreview
                              ? 'border-amber-300 bg-[#28180c]'
                              : inPath
                              ? 'border-amber-400/70 bg-[#25150a]'
                              : playable
                              ? 'border-amber-300/65 hover:border-amber-200 hover:scale-105 cursor-pointer bg-[#1f1209]'
                              : mcLastPos === idx
                              ? 'border-amber-300/65 bg-[#23140a]'
                              : 'border-[#201107] bg-[#1c1008]'
                          }`}
                        >
                          <MancalaStones count={mcPits[idx]} pitSeed={idx} />
                          <span className="relative z-10 min-w-[22px] px-1.5 py-0 rounded-full bg-black/70 border border-amber-200/30 text-[11px] sm:text-xs font-black text-amber-100 tabular-nums">
                            {mcPits[idx]}
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  {/* Bottom Row: P1 (0..5) */}
                  <div className="grid grid-cols-6 gap-2 sm:gap-3">
                    {[0, 1, 2, 3, 4, 5].map((idx) => {
                      const playable =
                        !mcGameOver && mcTurn === 1 && mcPits[idx] > 0 && (!isOnlineMode || mySeat === 1);
                      const isHovered = mcHoverPit === idx;
                      const inPath = mcPreview?.pathSet.has(idx);
                      const isLastPreview = mcPreview?.lastPos === idx;
                      const isCaptureTarget = mcPreview?.captureOppIdx === idx;
                      return (
                        <button
                          key={idx}
                          type="button"
                          disabled={!playable}
                          onMouseEnter={() => playable && setMcHoverPit(idx)}
                          onClick={() => handleMancalaClick(idx)}
                          className={`relative aspect-square rounded-full transition-all overflow-hidden flex items-end justify-center pb-1.5 shadow-[inset_0_6px_14px_rgba(0,0,0,0.82),inset_0_-2px_4px_rgba(255,215,170,0.14)] border-2 ${
                            isCaptureTarget
                              ? 'border-rose-400 ring-3 ring-rose-400/60 scale-105 bg-[#36141a]'
                              : isHovered
                              ? 'border-emerald-300 ring-3 ring-emerald-300/60 scale-105 bg-[#122b20] cursor-pointer'
                              : isLastPreview
                              ? 'border-amber-300 ring-2 ring-amber-300/50 bg-[#271b0d]'
                              : inPath
                              ? 'border-emerald-400/75 bg-[#172219]'
                              : playable
                              ? 'border-emerald-400/75 hover:border-emerald-200 hover:scale-105 cursor-pointer bg-[#1f1209] shadow-[inset_0_6px_14px_rgba(0,0,0,0.82),0_0_12px_rgba(52,211,153,0.18)]'
                              : mcLastPos === idx
                              ? 'border-emerald-300/65 bg-[#1b1a10]'
                              : 'border-[#201107] bg-[#1c1008]'
                          }`}
                        >
                          <MancalaStones count={mcPits[idx]} pitSeed={idx} />
                          <span className="relative z-10 min-w-[22px] px-1.5 py-0 rounded-full bg-black/70 border border-emerald-300/35 text-[11px] sm:text-xs font-black text-emerald-200 tabular-nums">
                            {mcPits[idx]}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* P1 Store (right) */}
                <div
                  className={`relative h-48 sm:h-56 rounded-[36px] border-2 transition-all overflow-hidden flex flex-col items-center justify-between py-2.5 shadow-[inset_0_8px_18px_rgba(0,0,0,0.75),inset_0_-2px_6px_rgba(255,210,160,0.12)] ${
                    mcPreview?.lastPos === 6 && mcPreview.isExtraTurn
                      ? 'border-amber-300 ring-4 ring-amber-300/45 bg-[#29220e]'
                      : mcPreview?.pathSet.has(6)
                      ? 'border-emerald-300/80 bg-[#142318]'
                      : mcLastPos === 6
                      ? 'border-emerald-300/85 bg-[#152218]'
                      : 'border-[#221208] bg-[#1e1108]'
                  }`}
                >
                  <MancalaStones count={mcPits[6]} pitSeed={6} store />
                  <span className="relative z-10 px-2 py-0.5 rounded-full bg-black/60 text-[10px] text-emerald-200/90 font-bold backdrop-blur-sm">
                    P1
                  </span>
                  <span className="relative z-10 px-2.5 py-0.5 rounded-full bg-black/70 border border-emerald-300/35 text-xl font-black text-emerald-200 tabular-nums backdrop-blur-sm">
                    {mcPits[6]}
                  </span>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-center gap-3 text-[11px] text-[#9AA4B4]">
                <span className="px-2.5 py-1 rounded-full bg-white/5 border border-white/10">↺ 反時計回りに1個ずつ配る</span>
                <span className="px-2.5 py-1 rounded-full bg-amber-500/10 border border-amber-300/30 text-amber-200">★ 最後が自分のゴール＝もう1回</span>
                <span className="px-2.5 py-1 rounded-full bg-rose-500/10 border border-rose-300/30 text-rose-200">⚔ 最後が空の自穴＝向かいの石も全部獲得</span>
              </div>
            </div>
          );
        })()}

        {/* GOMOKU (13x13) */}
        {game === 'gomoku' && (
          <div className="flex flex-col items-center gap-4">
            <div className="flex items-center gap-6 text-sm font-bold">
              <div
                className={`px-4 py-2 rounded-xl border flex items-center gap-2 ${
                  gmTurn === 1 && !gmGameOver
                    ? 'bg-[#172131] border-emerald-400 text-white'
                    : 'bg-frost-surface border-[var(--frost-border)] text-[#9AA4B4]'
                }`}
              >
                <span className="w-4 h-4 rounded-full bg-[#111827] border border-white/40 inline-block" />
                <span>{p1Name}（黒）</span>
              </div>
              <div
                className={`px-4 py-2 rounded-xl border flex items-center gap-2 ${
                  gmTurn === 2 && !gmGameOver
                    ? 'bg-[#172131] border-emerald-400 text-white'
                    : 'bg-frost-surface border-[var(--frost-border)] text-[#9AA4B4]'
                }`}
              >
                <span className="w-4 h-4 rounded-full bg-white border border-black/20 inline-block" />
                <span>{p2Name}（白）</span>
              </div>
            </div>
            {gmGameOver && (
              <div className="px-4 py-2 rounded-xl bg-amber-500/20 border border-amber-400/40 text-amber-200 text-xs font-bold flex items-center gap-2">
                <Trophy className="w-4 h-4" />
                <span>
                  {gmWin ? (gmWin.winner === 1 ? `${p1Name}（黒）の勝利！` : `${p2Name}（白）の勝利！`) : '引き分け！'}
                </span>
              </div>
            )}
            <div
              className="p-3.5 rounded-2xl bg-[#d4a562] border-4 border-[#6e4c23] shadow-2xl grid gap-0 overflow-x-auto max-w-full"
              style={{ gridTemplateColumns: `repeat(${GOMOKU_SIZE}, minmax(30px, 42px))` }}
            >
              {gmBoard.map((cell, idx) => {
                const isWin = gmWin?.line.includes(idx);
                const isLast = gmLast === idx;
                return (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => handleGomokuClick(idx)}
                    className="w-[30px] h-[30px] sm:w-[42px] sm:h-[42px] relative flex items-center justify-center hover:bg-black/10 transition-colors"
                  >
                    <span className="absolute left-0 right-0 top-1/2 h-[1.5px] bg-[#4a3216]/80 -translate-y-1/2" />
                    <span className="absolute top-0 bottom-0 left-1/2 w-[1.5px] bg-[#4a3216]/80 -translate-x-1/2" />
                    {cell !== 0 && (
                      <span
                        className={`relative z-10 w-6 h-6 sm:w-9 sm:h-9 rounded-full shadow-lg flex items-center justify-center ${
                          cell === 1
                            ? 'bg-gradient-to-br from-[#475569] to-[#020617] border border-white/25'
                            : 'bg-gradient-to-br from-white to-[#cbd5e1] border-2 border-slate-500/40'
                        } ${isWin ? 'ring-3 ring-amber-300' : isLast ? 'ring-3 ring-emerald-400' : ''}`}
                      >
                        {isLast && (
                          <span className={`w-2 h-2 rounded-full ${cell === 1 ? 'bg-amber-300' : 'bg-rose-500'}`} />
                        )}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
            <p className="text-[11px] text-[#8E99AD]">ルール: 縦・横・斜めのいずれかに先に5つ並べたら勝ち！</p>
          </div>
        )}

        {/* CONNECT FOUR (7x6) */}
        {game === 'connect4' && (
          <div className="flex flex-col items-center gap-4">
            <div className="flex items-center gap-6 text-sm font-bold">
              <div
                className={`px-4 py-2 rounded-xl border flex items-center gap-2 ${
                  c4Turn === 1 && !c4GameOver
                    ? 'bg-[#172131] border-emerald-400 text-white'
                    : 'bg-frost-surface border-[var(--frost-border)] text-[#9AA4B4]'
                }`}
              >
                <span className="w-4 h-4 rounded-full bg-rose-500 inline-block" />
                <span>{p1Name}（赤）</span>
              </div>
              <div
                className={`px-4 py-2 rounded-xl border flex items-center gap-2 ${
                  c4Turn === 2 && !c4GameOver
                    ? 'bg-[#172131] border-emerald-400 text-white'
                    : 'bg-frost-surface border-[var(--frost-border)] text-[#9AA4B4]'
                }`}
              >
                <span className="w-4 h-4 rounded-full bg-amber-400 inline-block" />
                <span>{p2Name}（黄）</span>
              </div>
            </div>
            {c4GameOver && (
              <div className="px-4 py-2 rounded-xl bg-amber-500/20 border border-amber-400/40 text-amber-200 text-xs font-bold flex items-center gap-2">
                <Trophy className="w-4 h-4" />
                <span>
                  {c4Win ? (c4Win.winner === 1 ? `${p1Name}（赤）の勝利！` : `${p2Name}（黄）の勝利！`) : '引き分け！'}
                </span>
              </div>
            )}
            <div className="p-4 sm:p-5 rounded-3xl bg-[#1d4ed8] border-4 border-[#1e3a8a] shadow-2xl">
              <div
                className="grid gap-2.5"
                style={{ gridTemplateColumns: `repeat(${C4_COLS}, minmax(48px, 66px))` }}
                onMouseLeave={() => setC4HoverCol(null)}
              >
                {Array.from({ length: C4_ROWS * C4_COLS }).map((_, idx) => {
                  const col = idx % C4_COLS;
                  const cell = c4Board[idx];
                  const isWin = c4Win?.line.includes(idx);
                  const isHoverCol = c4HoverCol === col && !c4GameOver;
                  return (
                    <button
                      key={idx}
                      type="button"
                      onMouseEnter={() => setC4HoverCol(col)}
                      onClick={() => handleConnect4Click(col)}
                      className={`w-12 h-12 sm:w-[66px] sm:h-[66px] rounded-full border-3 flex items-center justify-center transition-all ${
                        isHoverCol ? 'border-white/75' : 'border-[#172554]/80'
                      } ${
                        cell === 1
                          ? 'bg-gradient-to-br from-rose-400 to-rose-600 shadow-inner'
                          : cell === 2
                          ? 'bg-gradient-to-br from-amber-300 to-amber-500 shadow-inner'
                          : 'bg-[#0b1324]'
                      } ${isWin ? 'ring-4 ring-white scale-105' : ''}`}
                    />
                  );
                })}
              </div>
            </div>
            <p className="text-[11px] text-[#8E99AD]">ルール: 列を選んでコマを落とし、縦・横・斜めに4つ揃えたら勝ち！</p>
          </div>
        )}

        {/* CHECKERS (8x8) */}
        {game === 'checkers' && (
          <div className="flex flex-col items-center gap-4">
            <div className="flex items-center gap-6 text-sm font-bold">
              <div
                className={`px-4 py-2 rounded-xl border flex items-center gap-2 ${
                  ckTurn === 1 && !ckGameOver
                    ? 'bg-[#172131] border-emerald-400 text-white'
                    : 'bg-frost-surface border-[var(--frost-border)] text-[#9AA4B4]'
                }`}
              >
                <span className="w-4 h-4 rounded-full bg-rose-500 inline-block" />
                <span>{p1Name}: {ckCounts.p1}</span>
              </div>
              <div
                className={`px-4 py-2 rounded-xl border flex items-center gap-2 ${
                  ckTurn === 2 && !ckGameOver
                    ? 'bg-[#172131] border-emerald-400 text-white'
                    : 'bg-frost-surface border-[var(--frost-border)] text-[#9AA4B4]'
                }`}
              >
                <span className="w-4 h-4 rounded-full bg-[#e2e8f0] inline-block" />
                <span>{p2Name}: {ckCounts.p2}</span>
              </div>
            </div>
            {ckGameOver ? (
              <div className="px-4 py-2 rounded-xl bg-amber-500/20 border border-amber-400/40 text-amber-200 text-xs font-bold flex items-center gap-2">
                <Trophy className="w-4 h-4" />
                <span>{ckWinner === 1 ? `${p1Name}の勝利！` : `${p2Name}の勝利！`}</span>
              </div>
            ) : (
              ckMsg && <div className="text-xs text-amber-300 font-semibold">{ckMsg}</div>
            )}
            <div className="grid grid-cols-8 p-3 rounded-2xl bg-[#3b2514] border-4 border-[#24160b] shadow-2xl">
              {ckBoard.map((cell, idx) => {
                const r = Math.floor(idx / 8);
                const c = idx % 8;
                const isDark = (r + c) % 2 === 1;
                const isSelected = ckSelected === idx;
                const isTarget = ckSelected !== null && ckLegalMoves.some((m) => m.from === ckSelected && m.to === idx);
                const canPick =
                  !ckGameOver &&
                  (mode !== 'bot' || ckTurn === 1) &&
                  checkerOwner(cell) === ckTurn &&
                  ckLegalMoves.some((m) => m.from === idx);
                return (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => handleCheckersClick(idx)}
                    className={`w-12 h-12 sm:w-16 sm:h-16 flex items-center justify-center relative ${
                      isDark ? 'bg-[#5c3a21]' : 'bg-[#e3caa5]'
                    } ${isSelected ? 'ring-3 ring-inset ring-emerald-300' : ''}`}
                  >
                    {isTarget && (
                      <span className="w-5 h-5 rounded-full bg-emerald-400/85 ring-3 ring-white/70" />
                    )}
                    {cell !== 0 && (
                      <span
                        className={`w-10 h-10 sm:w-12 sm:h-12 rounded-full shadow-lg flex items-center justify-center border-3 transition-transform ${
                          checkerOwner(cell) === 1
                            ? 'bg-gradient-to-br from-rose-400 to-rose-700 border-rose-100'
                            : 'bg-gradient-to-br from-white to-slate-200 border-slate-700'
                        } ${canPick ? 'hover:scale-105 cursor-pointer' : ''} ${
                          isSelected ? 'scale-110 ring-3 ring-emerald-300' : ''
                        }`}
                      >
                        {isCheckerKing(cell) && (
                          <Crown
                            className={`w-5 h-5 ${
                              checkerOwner(cell) === 1 ? 'text-amber-200' : 'text-amber-600'
                            }`}
                          />
                        )}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
            <p className="text-[11px] text-[#8E99AD]">
              ルール: 斜め前に進み、相手のコマを飛び越えて取ります（取れる手がある時はジャンプ優先）。奥の列に届くとキング昇格！
            </p>
          </div>
        )}

        {/* DOTS & BOXES (4x4 boxes / 5x5 dots) */}
        {game === 'dots' && (
          <div className="flex flex-col items-center gap-4">
            <div className="flex items-center gap-6 text-sm font-bold">
              <div
                className={`px-4 py-2 rounded-xl border flex items-center gap-2 ${
                  dbTurn === 1 && !dbGameOver
                    ? 'bg-[#172131] border-emerald-400 text-white'
                    : 'bg-frost-surface border-[var(--frost-border)] text-[#9AA4B4]'
                }`}
              >
                <span className="w-3.5 h-3.5 rounded bg-sky-400 inline-block" />
                <span>{p1Name}: {dbScores.p1}</span>
              </div>
              <div
                className={`px-4 py-2 rounded-xl border flex items-center gap-2 ${
                  dbTurn === 2 && !dbGameOver
                    ? 'bg-[#172131] border-emerald-400 text-white'
                    : 'bg-frost-surface border-[var(--frost-border)] text-[#9AA4B4]'
                }`}
              >
                <span className="w-3.5 h-3.5 rounded bg-rose-400 inline-block" />
                <span>{p2Name}: {dbScores.p2}</span>
              </div>
            </div>
            {dbGameOver ? (
              <div className="px-4 py-2 rounded-xl bg-amber-500/20 border border-amber-400/40 text-amber-200 text-xs font-bold flex items-center gap-2">
                <Trophy className="w-4 h-4" />
                <span>
                  {dbScores.p1 > dbScores.p2 ? `${p1Name}の勝利！` : dbScores.p2 > dbScores.p1 ? `${p2Name}の勝利！` : '引き分け！'}
                </span>
              </div>
            ) : (
              dbMsg && <div className="text-xs text-sky-300 font-semibold">{dbMsg}</div>
            )}
            <div className="p-6 rounded-3xl bg-[#0e1524] border border-white/10 shadow-2xl">
              <div className="flex flex-col">
                {Array.from({ length: DB_BOXES * 2 + 1 }).map((_, gridR) => {
                  const isDotRow = gridR % 2 === 0;
                  const r = Math.floor(gridR / 2);
                  return (
                    <div key={gridR} className="flex items-center">
                      {Array.from({ length: DB_BOXES * 2 + 1 }).map((__, gridC) => {
                        const isDotCol = gridC % 2 === 0;
                        const c = Math.floor(gridC / 2);
                        if (isDotRow && isDotCol) {
                          return <div key={gridC} className="w-4 h-4 rounded-full bg-slate-200 shrink-0" />;
                        }
                        if (isDotRow && !isDotCol) {
                          const key = `h-${r}-${c}`;
                          const owner = dbState.edges[key];
                          return (
                            <button
                              key={gridC}
                              type="button"
                              onClick={() => handleDbEdgeClick(key)}
                              className="w-14 sm:w-16 h-4 flex items-center justify-center group"
                              title="線を引く"
                            >
                              <span
                                className={`w-full h-2 rounded-full transition-colors ${
                                  owner === 1
                                    ? 'bg-sky-400'
                                    : owner === 2
                                    ? 'bg-rose-400'
                                    : 'bg-white/10 group-hover:bg-white/45'
                                }`}
                              />
                            </button>
                          );
                        }
                        if (!isDotRow && isDotCol) {
                          const key = `v-${r}-${c}`;
                          const owner = dbState.edges[key];
                          return (
                            <button
                              key={gridC}
                              type="button"
                              onClick={() => handleDbEdgeClick(key)}
                              className="w-4 h-14 sm:h-16 flex items-center justify-center group"
                              title="線を引く"
                            >
                              <span
                                className={`h-full w-2 rounded-full transition-colors ${
                                  owner === 1
                                    ? 'bg-sky-400'
                                    : owner === 2
                                    ? 'bg-rose-400'
                                    : 'bg-white/10 group-hover:bg-white/45'
                                }`}
                              />
                            </button>
                          );
                        }
                        const boxOwner = dbState.owners[r * DB_BOXES + c];
                        return (
                          <div
                            key={gridC}
                            className={`w-14 h-14 sm:w-16 sm:h-16 rounded-lg flex items-center justify-center text-sm font-black transition-colors ${
                              boxOwner === 1
                                ? 'bg-sky-500/35 text-sky-200'
                                : boxOwner === 2
                                ? 'bg-rose-500/35 text-rose-200'
                                : 'bg-transparent'
                            }`}
                          >
                            {boxOwner === 1 ? 'P1' : boxOwner === 2 ? (mode === 'bot' ? 'BOT' : 'P2') : ''}
                          </div>
                        );
                      })}
                    </div>
                  );
                })}
              </div>
            </div>
            <p className="text-[11px] text-[#8E99AD]">
              ルール: 点と点を結んで四角形（ボックス）の4辺目を引くと自分の陣地になり、もう1回引けます！
            </p>
          </div>
        )}

        {LOCAL_ONLY_BOARDS.has(game) && (
          <div className={`rounded-2xl border p-5 flex flex-col items-center ${mcTheme ? 'bg-[#2a3324] border-[#78c257]' : 'bg-frost-surface border-[var(--frost-border)]'}`}>
            {game === 'ninjahope' && (
              <NinjaHopeGame
                mode={mode === 'local' ? 'local' : 'bot'}
                activeSkin={activeSkin}
                playerName={p1Name}
                mcTheme={mcTheme}
                onDownloadSource={downloadNinjaHopeSource}
                onCopySource={copyNinjaHopeSource}
                sourceCopied={nhCopied}
              />
            )}
            {game === 'shogi55' && (
              <FiveFiveShogiBoard mode={mode === 'local' ? 'local' : 'bot'} />
            )}
            {game === 'chess' && (
              <ChessBoard mode={mode === 'local' ? 'local' : 'bot'} />
            )}
            {game === 'morris' && <NineMensMorrisBoard />}
            {game === 'senet' && <SenetBoard />}
            {game === 'skull' && <SkullGame />}
            {game === 'vulture' && <VultureGame />}
            {game === 'nimmit' && <NimmitGame />}
            {game === 'oldmaid' && <OldMaidGame />}
            {game === 'sevens' && <SevensGame />}
            {game === 'speed' && <SpeedCardGame />}
            {game === 'daifugo' && <DaifugoGame />}
            {game === 'hanafuda' && <HanafudaGame />}
            {game === 'poker' && <PokerDrawGame />}
            {game === 'tictactoe' && (
              <TicTacToeBoard mode={mode === 'local' ? 'local' : 'bot'} botLevel={botLevel} />
            )}
            {game === 'ur' && (
              <UrBoard mode={mode === 'local' ? 'local' : 'bot'} botLevel={botLevel} />
            )}
            {game === 'minishogi' && (
              <MiniShogiBoard mode={mode === 'local' ? 'local' : 'bot'} botLevel={botLevel} />
            )}
            {game === 'nim' && (
              <NimBoard mode={mode === 'local' ? 'local' : 'bot'} botLevel={botLevel} />
            )}
            {game === 'hex' && (
              <HexBoard mode={mode === 'local' ? 'local' : 'bot'} botLevel={botLevel} />
            )}
            {game === 'battleship' && (
              <BattleshipBoard mode={mode === 'local' ? 'local' : 'bot'} botLevel={botLevel} />
            )}
            {(game === 'uno' ||
              game === 'uno_flip' ||
              game === 'uno_allwild' ||
              game === 'uno_flex' ||
              game === 'uno_teams' ||
              game === 'uno_nomercy' ||
              game === 'uno_liar' ||
              game === 'uno_stacko') && (
              <UnoSuiteGame
                key={game}
                initialVariant={
                  (game === 'uno' ? 'classic' : game.replace('uno_', '')) as UnoVariant
                }
                activeSkin={activeSkin}
                playerName={p1Name}
                mcTheme={mcTheme}
              />
            )}
            {game === 'blackjack' && <BlackjackGame />}
            {game === 'highlow' && <HighLowGame />}
            {game === 'yacht' && <YachtDiceGame />}
            {game === 'aim' && (
              <AimTrainerGame
                activeSkin={activeSkin}
                username={p1Name}
                mcTheme={mcTheme}
              />
            )}
          </div>
        )}
      </div>
    </div>
  );
};
