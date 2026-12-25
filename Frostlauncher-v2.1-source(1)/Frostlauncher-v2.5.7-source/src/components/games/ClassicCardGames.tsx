import React, { useEffect, useState } from 'react';
import { RotateCcw } from 'lucide-react';
import { playGameSound } from './gameSound';

type Suit = '♠' | '♥' | '♦' | '♣';
interface PlayingCard {
  id: string;
  suit: Suit | 'J';
  rank: number; // 1=A..13=K, 99=Joker
}

const SUITS: Suit[] = ['♠', '♥', '♦', '♣'];

function rankText(r: number): string {
  if (r === 99) return 'JKR';
  if (r === 1) return 'A';
  if (r === 11) return 'J';
  if (r === 12) return 'Q';
  if (r === 13) return 'K';
  return String(r);
}

function makeStandardDeck(withJoker = false): PlayingCard[] {
  const d: PlayingCard[] = [];
  for (const suit of SUITS) {
    for (let rank = 1; rank <= 13; rank++) {
      d.push({ id: `${suit}-${rank}`, suit, rank });
    }
  }
  if (withJoker) d.push({ id: 'JKR-1', suit: 'J', rank: 99 });
  for (let i = d.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [d[i], d[j]] = [d[j], d[i]];
  }
  return d;
}

const CardFace: React.FC<{
  card: PlayingCard;
  selected?: boolean;
  highlight?: boolean;
  onClick?: () => void;
  small?: boolean;
}> = ({ card, selected, highlight, onClick, small }) => {
  const red = card.suit === '♥' || card.suit === '♦';
  const joker = card.suit === 'J';
  return (
    <button
      type="button"
      onClick={onClick}
      className={`${
        small ? 'w-12 h-[68px] text-sm' : 'w-16 h-24 sm:w-[74px] sm:h-[108px] text-lg'
      } rounded-xl border-2 flex flex-col items-center justify-center font-black shadow-lg transition-all ${
        joker
          ? 'bg-gradient-to-br from-purple-600 to-fuchsia-700 border-amber-300 text-amber-100'
          : 'bg-white border-slate-300 ' + (red ? 'text-rose-600' : 'text-slate-900')
      } ${selected ? '-translate-y-3 ring-3 ring-amber-400' : ''} ${
        highlight ? 'ring-3 ring-emerald-400 hover:-translate-y-1.5' : ''
      } ${onClick ? 'cursor-pointer' : 'cursor-default'}`}
    >
      <span className="leading-none">{rankText(card.rank)}</span>
      <span className={`${small ? 'text-xs' : 'text-base'} leading-none mt-1`}>{joker ? '🃏' : card.suit}</span>
    </button>
  );
};

/* ============================================================================
 * 1. ババ抜き (Old Maid)
 * ========================================================================== */
function stripPairs(hand: PlayingCard[]): PlayingCard[] {
  const buckets = new Map<number, PlayingCard[]>();
  for (const c of hand) {
    if (c.rank === 99) {
      buckets.set(99, [...(buckets.get(99) || []), c]);
      continue;
    }
    const arr = buckets.get(c.rank) || [];
    if (arr.length > 0) arr.pop();
    else arr.push(c);
    buckets.set(c.rank, arr);
  }
  const out: PlayingCard[] = [];
  for (const arr of buckets.values()) out.push(...arr);
  return out;
}

export const OldMaidGame: React.FC = () => {
  const [player, setPlayer] = useState<PlayingCard[]>([]);
  const [bot, setBot] = useState<PlayingCard[]>([]);
  const [turn, setTurn] = useState<'player' | 'bot'>('player');
  const [winner, setWinner] = useState<'player' | 'bot' | null>(null);
  const [msg, setMsg] = useState('');

  const init = () => {
    const deck = makeStandardDeck(true);
    const p: PlayingCard[] = [];
    const b: PlayingCard[] = [];
    deck.forEach((c, i) => (i % 2 === 0 ? p.push(c) : b.push(c)));
    const sp = stripPairs(p);
    const sb = stripPairs(b);
    setPlayer(sp);
    setBot(sb);
    setTurn('player');
    setWinner(null);
    setMsg('ペアは自動で捨てました。BOTの裏カードから1枚引いてください！');
  };

  useEffect(() => {
    init();
  }, []);

  const checkWin = (np: PlayingCard[], nb: PlayingCard[]) => {
    if (np.length === 0) {
      setWinner('player');
      playGameSound('win');
      setMsg('あなたの勝ち！ジョーカーを回避しました！');
      return true;
    }
    if (nb.length === 0) {
      setWinner('bot');
      playGameSound('lose');
      setMsg('BOTの勝ち…ジョーカーが残ってしまいました。');
      return true;
    }
    return false;
  };

  const pickFromBot = (idx: number) => {
    if (turn !== 'player' || winner || !bot[idx]) return;
    const picked = bot[idx];
    const nextB = bot.filter((_, i) => i !== idx);
    const prevLen = player.length;
    const nextP = stripPairs([...player, picked]);
    const matched = nextP.length < prevLen + 1;
    setPlayer(nextP);
    setBot(nextB);
    playGameSound(matched ? 'capture' : 'place');
    setMsg(
      picked.rank === 99
        ? 'あっ！ジョーカーを引いてしまいました…！'
        : `${picked.suit}${rankText(picked.rank)} を引きました${matched ? '（ペア成立で捨てた！）' : ''}`
    );
    if (!checkWin(nextP, nextB)) setTurn('bot');
  };

  useEffect(() => {
    if (turn !== 'bot' || winner) return;
    const t = setTimeout(() => {
      if (player.length === 0) return;
      const idx = Math.floor(Math.random() * player.length);
      const picked = player[idx];
      const nextP = player.filter((_, i) => i !== idx);
      const prevLen = bot.length;
      const nextB = stripPairs([...bot, picked]);
      setPlayer(nextP);
      setBot(nextB);
      playGameSound(nextB.length < prevLen + 1 ? 'capture' : 'click');
      setMsg(
        `BOTがあなたのカードを1枚引きました${
          nextB.length < prevLen + 1 ? '（ペアを捨てた！）' : '。'
        } あなたの番です！`
      );
      if (!checkWin(nextP, nextB)) setTurn('player');
    }, 650);
    return () => clearTimeout(t);
  }, [turn, winner, player, bot]);

  return (
    <div className="w-full max-w-2xl space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-base font-black text-white">ババ抜き (Old Maid)</h3>
          <p className="text-xs text-[#9AA4B4]">{msg}</p>
        </div>
        <button
          type="button"
          onClick={init}
          className="h-8 px-3 rounded-lg bg-white/10 hover:bg-white/15 text-xs font-bold text-white inline-flex items-center gap-1"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span>配り直し</span>
        </button>
      </div>

      <div className="rounded-2xl bg-emerald-950/60 border border-emerald-500/30 p-4 space-y-5">
        <div>
          <div className="text-[11px] font-bold text-emerald-200 mb-2">
            BOTの手札（残り {bot.length} 枚）— クリックして引く
          </div>
          <div className="flex flex-wrap gap-2">
            {bot.map((_, i) => (
              <button
                key={i}
                type="button"
                disabled={turn !== 'player' || !!winner}
                onClick={() => pickFromBot(i)}
                className="w-11 h-16 sm:w-12 sm:h-18 rounded-lg bg-gradient-to-br from-sky-700 to-indigo-900 border-2 border-sky-300/70 hover:-translate-y-1.5 disabled:opacity-50 text-sky-200 font-black text-sm shadow transition-transform"
              >
                ❄
              </button>
            ))}
          </div>
        </div>

        <div className="border-t border-white/10 pt-4">
          <div className="text-[11px] font-bold text-amber-200 mb-2">
            あなたの手札（残り {player.length} 枚）
          </div>
          <div className="flex flex-wrap gap-2">
            {player.map((c) => (
              <CardFace key={c.id} card={c} />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};

/* ============================================================================
 * 2. 七並べ (Sevens / Fan Tan)
 * ========================================================================== */
export const SevensGame: React.FC = () => {
  const [hands, setHands] = useState<PlayingCard[][]>([[], [], [], []]);
  const [layout, setLayout] = useState<Record<Suit, { min: number; max: number }>>({
    '♠': { min: 7, max: 7 },
    '♥': { min: 7, max: 7 },
    '♦': { min: 7, max: 7 },
    '♣': { min: 7, max: 7 },
  });
  const [passes, setPasses] = useState<number[]>([3, 3, 3, 3]);
  const [turn, setTurn] = useState<number>(0);
  const [winner, setWinner] = useState<number | null>(null);
  const [msg, setMsg] = useState('');

  const init = () => {
    const deck = makeStandardDeck(false);
    const hs: PlayingCard[][] = [[], [], [], []];
    deck.forEach((c, i) => {
      if (c.rank === 7) return;
      hs[i % 4].push(c);
    });
    hs.forEach((h) => h.sort((a, b) => a.suit.localeCompare(b.suit) || a.rank - b.rank));
    setHands(hs);
    setLayout({
      '♠': { min: 7, max: 7 },
      '♥': { min: 7, max: 7 },
      '♦': { min: 7, max: 7 },
      '♣': { min: 7, max: 7 },
    });
    setPasses([3, 3, 3, 3]);
    setTurn(0);
    setWinner(null);
    setMsg('4つのスートの7を場に並べました。隣り合う数字を出して先に0枚にしよう！');
  };

  useEffect(() => {
    init();
  }, []);

  const canPlay = (c: PlayingCard, lay: typeof layout) => {
    if (c.suit === 'J') return false;
    const range = lay[c.suit];
    return c.rank === range.min - 1 || c.rank === range.max + 1;
  };

  const playCard = (seat: number, card: PlayingCard) => {
    if (winner !== null || card.suit === 'J') return;
    const nextLay = { ...layout };
    const r = nextLay[card.suit];
    nextLay[card.suit] = {
      min: Math.min(r.min, card.rank),
      max: Math.max(r.max, card.rank),
    };
    const nextHands = hands.map((h, i) => (i === seat ? h.filter((x) => x.id !== card.id) : h));
    setLayout(nextLay);
    setHands(nextHands);
    playGameSound('place');
    if (nextHands[seat].length === 0) {
      setWinner(seat);
      playGameSound(seat === 0 ? 'win' : 'lose');
      setMsg(seat === 0 ? 'おめでとう！あなたの1位あがりです！' : `BOT ${seat} が先にあがりました！`);
      return;
    }
    setMsg(`${seat === 0 ? 'あなた' : `BOT ${seat}`}が ${card.suit}${rankText(card.rank)} を出しました`);
    setTurn((seat + 1) % 4);
  };

  const doPass = (seat: number) => {
    const nextPasses = passes.map((p, i) => (i === seat ? Math.max(0, p - 1) : p));
    setPasses(nextPasses);
    playGameSound('click');
    setMsg(`${seat === 0 ? 'あなた' : `BOT ${seat}`}はパスしました（残 ${nextPasses[seat]} 回）`);
    setTurn((seat + 1) % 4);
  };

  useEffect(() => {
    if (turn === 0 || winner !== null) return;
    const t = setTimeout(() => {
      const h = hands[turn];
      const playable = h.filter((c) => canPlay(c, layout));
      if (playable.length > 0) {
        // Pick card closest to A or K to unblock edges? Actually random/outermost
        const pick = playable[Math.floor(Math.random() * playable.length)];
        playCard(turn, pick);
      } else {
        doPass(turn);
      }
    }, 450);
    return () => clearTimeout(t);
  }, [turn, winner, hands, layout, passes]);

  return (
    <div className="w-full max-w-3xl space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-base font-black text-white">七並べ (Sevens)</h3>
          <p className="text-xs text-[#9AA4B4]">{msg}</p>
        </div>
        <button
          type="button"
          onClick={init}
          className="h-8 px-3 rounded-lg bg-white/10 hover:bg-white/15 text-xs font-bold text-white inline-flex items-center gap-1"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span>リセット</span>
        </button>
      </div>

      {/* Board rows */}
      <div className="rounded-2xl bg-emerald-950/60 border border-emerald-500/30 p-3 space-y-2 overflow-x-auto">
        {SUITS.map((s) => (
          <div key={s} className="flex items-center gap-1 min-w-max">
            <span
              className={`w-6 text-center text-sm font-black ${
                s === '♥' || s === '♦' ? 'text-rose-400' : 'text-slate-200'
              }`}
            >
              {s}
            </span>
            {Array.from({ length: 13 }).map((_, idx) => {
              const r = idx + 1;
              const open = r >= layout[s].min && r <= layout[s].max;
              return (
                <div
                  key={r}
                  className={`w-7 h-10 rounded flex items-center justify-center text-[11px] font-bold border ${
                    open
                      ? 'bg-[#fcfcfa] border-slate-300 ' +
                        (s === '♥' || s === '♦' ? 'text-rose-600' : 'text-slate-900')
                      : 'bg-black/25 border-white/10 text-white/20'
                  }`}
                >
                  {rankText(r)}
                </div>
              );
            })}
          </div>
        ))}
      </div>

      <div className="flex items-center justify-between text-[11px] text-slate-300">
        <div className="flex gap-3">
          <span>あなた: {hands[0].length}枚 (パス残{passes[0]})</span>
          <span>BOT1: {hands[1].length}枚</span>
          <span>BOT2: {hands[2].length}枚</span>
          <span>BOT3: {hands[3].length}枚</span>
        </div>
        {turn === 0 && winner === null && (
          <button
            type="button"
            onClick={() => doPass(0)}
            className="h-7 px-3 rounded-lg bg-amber-500/20 border border-amber-400/40 text-amber-200 font-bold"
          >
            パス（残{passes[0]}）
          </button>
        )}
      </div>

      <div className="flex flex-wrap gap-1.5">
        {hands[0].map((c) => {
          const ok = turn === 0 && winner === null && canPlay(c, layout);
          return (
            <CardFace
              key={c.id}
              card={c}
              small
              highlight={ok}
              onClick={ok ? () => playCard(0, c) : undefined}
            />
          );
        })}
      </div>
    </div>
  );
};

/* ============================================================================
 * 3. スピード (Speed)
 * ========================================================================== */
function isAdjacentRank(a: number, b: number): boolean {
  const diff = Math.abs(a - b);
  return diff === 1 || diff === 12;
}

export const SpeedCardGame: React.FC = () => {
  const [pDeck, setPDeck] = useState<PlayingCard[]>([]);
  const [bDeck, setBDeck] = useState<PlayingCard[]>([]);
  const [pHand, setPHand] = useState<PlayingCard[]>([]);
  const [bHand, setBHand] = useState<PlayingCard[]>([]);
  const [piles, setPiles] = useState<[PlayingCard, PlayingCard] | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [winner, setWinner] = useState<'player' | 'bot' | null>(null);
  const [msg, setMsg] = useState('');

  const init = () => {
    const deck = makeStandardDeck(false);
    const pAll = deck.slice(0, 25);
    const bAll = deck.slice(25, 50);
    setPHand(pAll.slice(0, 4));
    setPDeck(pAll.slice(4));
    setBHand(bAll.slice(0, 4));
    setBDeck(bAll.slice(4));
    setPiles([deck[50], deck[51]]);
    setSelected(null);
    setWinner(null);
    setMsg('場札と±1（A↔Kも可）のカードを素早く出そう！');
  };

  useEffect(() => {
    init();
  }, []);

  const dropToPile = (card: PlayingCard, pileIdx: 0 | 1) => {
    if (!piles || winner) return;
    if (!isAdjacentRank(card.rank, piles[pileIdx].rank)) {
      playGameSound('click');
      setMsg('その場札には±1の数字だけ出せます！');
      return;
    }
    const nextPiles: [PlayingCard, PlayingCard] = [...piles] as [PlayingCard, PlayingCard];
    nextPiles[pileIdx] = card;
    const rem = pHand.filter((c) => c.id !== card.id);
    const nextDeck = [...pDeck];
    if (nextDeck.length > 0 && rem.length < 4) rem.push(nextDeck.shift()!);
    setPiles(nextPiles);
    setPHand(rem);
    setPDeck(nextDeck);
    setSelected(null);
    playGameSound('place');
    if (rem.length === 0 && nextDeck.length === 0) {
      setWinner('player');
      playGameSound('win');
      setMsg('勝利！先に全カードを出しました！');
    }
  };

  // BOT periodically plays if possible
  useEffect(() => {
    if (!piles || winner) return;
    const iv = setInterval(() => {
      for (let pi = 0; pi < 2; pi++) {
        const hit = bHand.find((c) => isAdjacentRank(c.rank, piles[pi].rank));
        if (hit) {
          const np: [PlayingCard, PlayingCard] = [...piles] as [PlayingCard, PlayingCard];
          np[pi] = hit;
          const rem = bHand.filter((c) => c.id !== hit.id);
          const nd = [...bDeck];
          if (nd.length > 0 && rem.length < 4) rem.push(nd.shift()!);
          setPiles(np);
          setBHand(rem);
          setBDeck(nd);
          playGameSound('click');
          if (rem.length === 0 && nd.length === 0) {
            setWinner('bot');
            playGameSound('lose');
            setMsg('BOTが先に全カードを出しました…！');
          }
          return;
        }
      }
    }, 1500);
    return () => clearInterval(iv);
  }, [piles, bHand, bDeck, winner]);

  const flipNewPiles = () => {
    if (winner || !piles) return;
    const fresh = makeStandardDeck(false);
    setPiles([fresh[0], fresh[1]]);
    setMsg('場札をめくり直しました！スピード勝負再開！');
    playGameSound('place');
  };

  const canAny =
    piles &&
    (pHand.some((c) => isAdjacentRank(c.rank, piles[0].rank) || isAdjacentRank(c.rank, piles[1].rank)) ||
      bHand.some((c) => isAdjacentRank(c.rank, piles[0].rank) || isAdjacentRank(c.rank, piles[1].rank)));

  return (
    <div className="w-full max-w-2xl space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-base font-black text-white">スピード (Speed)</h3>
          <p className="text-xs text-[#9AA4B4]">{msg}</p>
        </div>
        <button
          type="button"
          onClick={init}
          className="h-8 px-3 rounded-lg bg-white/10 hover:bg-white/15 text-xs font-bold text-white inline-flex items-center gap-1"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span>リセット</span>
        </button>
      </div>

      <div className="rounded-2xl bg-emerald-950/60 border border-emerald-500/30 p-5 space-y-5 flex flex-col items-center">
        <div className="text-xs text-rose-200 font-bold">
          BOT 残り {bHand.length + bDeck.length} 枚（手札 {bHand.length}）
        </div>

        {piles && (
          <div className="flex items-center gap-6">
            <CardFace
              card={piles[0]}
              highlight={!!selected && isAdjacentRank(pHand.find((x) => x.id === selected)?.rank || 0, piles[0].rank)}
              onClick={() => {
                const c = pHand.find((x) => x.id === selected);
                if (c) dropToPile(c, 0);
              }}
            />
            <button
              type="button"
              onClick={flipNewPiles}
              className={`h-9 px-3 rounded-xl text-[11px] font-bold border ${
                canAny
                  ? 'bg-white/10 border-white/15 text-slate-200'
                  : 'bg-amber-500/30 border-amber-300 text-amber-100 animate-pulse'
              }`}
            >
              いっせーの！
            </button>
            <CardFace
              card={piles[1]}
              highlight={!!selected && isAdjacentRank(pHand.find((x) => x.id === selected)?.rank || 0, piles[1].rank)}
              onClick={() => {
                const c = pHand.find((x) => x.id === selected);
                if (c) dropToPile(c, 1);
              }}
            />
          </div>
        )}

        <div className="space-y-2 flex flex-col items-center">
          <div className="text-xs text-sky-200 font-bold">
            あなた 残り {pHand.length + pDeck.length} 枚（山札 {pDeck.length}）
          </div>
          <div className="flex gap-2">
            {pHand.map((c) => {
              const playable =
                piles && (isAdjacentRank(c.rank, piles[0].rank) || isAdjacentRank(c.rank, piles[1].rank));
              return (
                <CardFace
                  key={c.id}
                  card={c}
                  selected={selected === c.id}
                  highlight={!!playable}
                  onClick={() => {
                    if (piles && isAdjacentRank(c.rank, piles[0].rank) && !isAdjacentRank(c.rank, piles[1].rank)) {
                      dropToPile(c, 0);
                    } else if (piles && isAdjacentRank(c.rank, piles[1].rank) && !isAdjacentRank(c.rank, piles[0].rank)) {
                      dropToPile(c, 1);
                    } else {
                      setSelected(selected === c.id ? null : c.id);
                    }
                  }}
                />
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};

/* ============================================================================
 * 4. 大富豪 (Daifugo / President)
 * ========================================================================== */
function daifugoStrength(rank: number, rev: boolean): number {
  if (rank === 99) return 100;
  const base = rank === 2 ? 15 : rank === 1 ? 14 : rank;
  return rev ? 18 - base : base;
}

export const DaifugoGame: React.FC = () => {
  const [pHand, setPHand] = useState<PlayingCard[]>([]);
  const [bHand, setBHand] = useState<PlayingCard[]>([]);
  const [field, setField] = useState<PlayingCard[]>([]);
  const [selected, setSelected] = useState<string[]>([]);
  const [rev, setRev] = useState(false);
  const [turn, setTurn] = useState<'player' | 'bot'>('player');
  const [winner, setWinner] = useState<'player' | 'bot' | null>(null);
  const [msg, setMsg] = useState('');

  const init = () => {
    const d = makeStandardDeck(true);
    const p = d.slice(0, 13).sort((a, b) => daifugoStrength(a.rank, false) - daifugoStrength(b.rank, false));
    const b = d.slice(13, 26).sort((a, b) => daifugoStrength(a.rank, false) - daifugoStrength(b.rank, false));
    setPHand(p);
    setBHand(b);
    setField([]);
    setSelected([]);
    setRev(false);
    setTurn('player');
    setWinner(null);
    setMsg('3が最弱、2とジョーカーが最強！同じ数字でまとめて出して革命も狙おう。');
  };

  useEffect(() => {
    init();
  }, []);

  const canPlaySet = (cards: PlayingCard[]) => {
    if (cards.length === 0) return false;
    const ranks = Array.from(new Set(cards.filter((c) => c.rank !== 99).map((c) => c.rank)));
    if (ranks.length > 1) return false;
    if (field.length === 0) return true;
    if (cards.length !== field.length) return false;
    const fStr = Math.max(...field.map((c) => daifugoStrength(c.rank, rev)));
    const cStr = Math.max(...cards.map((c) => daifugoStrength(c.rank, rev)));
    return cStr > fStr;
  };

  const playSelected = () => {
    if (turn !== 'player' || winner) return;
    const cards = pHand.filter((c) => selected.includes(c.id));
    if (!canPlaySet(cards)) {
      setMsg('同じ数字を場と同じ枚数、より強いランクで出してください！');
      return;
    }
    const nextP = pHand.filter((c) => !selected.includes(c.id));
    setPHand(nextP);
    setField(cards);
    setSelected([]);
    let nextRev = rev;
    if (cards.length >= 4) {
      nextRev = !rev;
      setRev(nextRev);
      setMsg('革命発生！！強さが反転しました！');
    } else {
      setMsg(`あなたが ${cards.length}枚出し！`);
    }
    playGameSound('place');
    if (nextP.length === 0) {
      setWinner('player');
      playGameSound('win');
      setMsg('大富豪！！あなたの勝利です！');
      return;
    }
    if (cards.some((c) => c.rank === 8)) {
      setField([]);
      setMsg('8切り！場が流れてもう一度あなたの番です！');
      return;
    }
    setTurn('bot');
  };

  useEffect(() => {
    if (turn !== 'bot' || winner) return;
    const t = setTimeout(() => {
      const grouped = new Map<number, PlayingCard[]>();
      bHand.forEach((c) => {
        const list = grouped.get(c.rank) || [];
        list.push(c);
        grouped.set(c.rank, list);
      });
      let best: PlayingCard[] | null = null;
      for (const list of grouped.values()) {
        if (field.length === 0) {
          if (!best || daifugoStrength(list[0].rank, rev) < daifugoStrength(best[0].rank, rev)) {
            best = list;
          }
        } else if (list.length >= field.length) {
          const cand = list.slice(0, field.length);
          const fStr = Math.max(...field.map((c) => daifugoStrength(c.rank, rev)));
          const cStr = Math.max(...cand.map((c) => daifugoStrength(c.rank, rev)));
          if (cStr > fStr) {
            if (!best || cStr < Math.max(...best.map((c) => daifugoStrength(c.rank, rev)))) {
              best = cand;
            }
          }
        }
      }
      if (!best) {
        setField([]);
        setMsg('BOTはパス！場が流れてあなたの番です！');
        setTurn('player');
        playGameSound('click');
        return;
      }
      const nextB = bHand.filter((c) => !best!.some((x) => x.id === c.id));
      setBHand(nextB);
      setField(best);
      if (best.length >= 4) setRev((r) => !r);
      playGameSound('place');
      if (nextB.length === 0) {
        setWinner('bot');
        playGameSound('lose');
        setMsg('BOTが大富豪に…！');
        return;
      }
      if (best.some((c) => c.rank === 8)) {
        setField([]);
        setMsg('BOTの8切り！もう一度BOTの番です');
        return;
      }
      setMsg(`BOTが ${best.map((c) => rankText(c.rank)).join(' ')} を出しました！`);
      setTurn('player');
    }, 650);
    return () => clearTimeout(t);
  }, [turn, winner, bHand, field, rev]);

  return (
    <div className="w-full max-w-3xl space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-base font-black text-white">
            大富豪 {rev && <span className="text-rose-400 text-xs ml-1">【革命中】</span>}
          </h3>
          <p className="text-xs text-[#9AA4B4]">{msg}</p>
        </div>
        <button
          type="button"
          onClick={init}
          className="h-8 px-3 rounded-lg bg-white/10 hover:bg-white/15 text-xs font-bold text-white inline-flex items-center gap-1"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span>リセット</span>
        </button>
      </div>

      <div className="rounded-2xl bg-emerald-950/60 border border-emerald-500/30 p-4 space-y-4">
        <div className="text-xs text-rose-200 font-bold">BOT 残り {bHand.length} 枚</div>
        <div className="min-h-20 flex items-center justify-center gap-2 rounded-xl bg-black/25 p-3">
          {field.length === 0 ? (
            <span className="text-xs text-slate-400">場は空です（好きなカードを出せます）</span>
          ) : (
            field.map((c) => <CardFace key={c.id} card={c} />)
          )}
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={turn !== 'player' || !!winner || selected.length === 0}
            onClick={playSelected}
            className="h-9 px-4 rounded-xl frost-primary-btn text-xs font-bold disabled:opacity-40"
          >
            選択カードを出す ({selected.length})
          </button>
          <button
            type="button"
            disabled={turn !== 'player' || !!winner || field.length === 0}
            onClick={() => {
              setField([]);
              setSelected([]);
              setTurn('bot');
              setMsg('あなたはパスしました。場が流れます。');
              playGameSound('click');
            }}
            className="h-9 px-4 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-bold text-white disabled:opacity-40"
          >
            パス
          </button>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {pHand.map((c) => (
            <CardFace
              key={c.id}
              card={c}
              small
              selected={selected.includes(c.id)}
              onClick={() =>
                setSelected((prev) =>
                  prev.includes(c.id) ? prev.filter((x) => x !== c.id) : [...prev, c.id]
                )
              }
            />
          ))}
        </div>
      </div>
    </div>
  );
};

/* ============================================================================
 * 5. 花札・こいこい (Hanafuda Koi-Koi)
 * ========================================================================== */
interface HanaCard {
  id: string;
  month: number;
  label: string;
  emoji: string;
  kind: 'hikari' | 'tane' | 'tan' | 'kasu';
  tag?: 'ino' | 'shika' | 'cho' | 'sake' | 'sakura' | 'tsuki' | 'akatan' | 'aotan';
}

const MONTH_NAME = ['', '松', '梅', '桜', '藤', '菖蒲', '牡丹', '萩', '芒', '菊', '紅葉', '柳', '桐'];

function makeHanaDeck(): HanaCard[] {
  const c = (
    m: number,
    idx: number,
    label: string,
    emoji: string,
    kind: HanaCard['kind'],
    tag?: HanaCard['tag']
  ): HanaCard => ({ id: `${m}-${idx}`, month: m, label, emoji, kind, tag });
  const deck: HanaCard[] = [
    c(1, 0, '松に鶴', '🦩', 'hikari'), c(1, 1, '赤短', '🧧', 'tan', 'akatan'), c(1, 2, '松', '🌲', 'kasu'), c(1, 3, '松', '🌲', 'kasu'),
    c(2, 0, '梅に鶯', '🐦', 'tane'), c(2, 1, '赤短', '🧧', 'tan', 'akatan'), c(2, 2, '梅', '🌸', 'kasu'), c(2, 3, '梅', '🌸', 'kasu'),
    c(3, 0, '桜に幕', '🎪', 'hikari', 'sakura'), c(3, 1, '赤短', '🧧', 'tan', 'akatan'), c(3, 2, '桜', '🌸', 'kasu'), c(3, 3, '桜', '🌸', 'kasu'),
    c(4, 0, '藤に不如帰', '🕊️', 'tane'), c(4, 1, '短冊', '📜', 'tan'), c(4, 2, '藤', '🍇', 'kasu'), c(4, 3, '藤', '🍇', 'kasu'),
    c(5, 0, '菖蒲に橋', '🌉', 'tane'), c(5, 1, '短冊', '📜', 'tan'), c(5, 2, '菖蒲', '🪻', 'kasu'), c(5, 3, '菖蒲', '🪻', 'kasu'),
    c(6, 0, '牡丹に蝶', '🦋', 'tane', 'cho'), c(6, 1, '青短', '🔷', 'tan', 'aotan'), c(6, 2, '牡丹', '🌺', 'kasu'), c(6, 3, '牡丹', '🌺', 'kasu'),
    c(7, 0, '萩に猪', '🐗', 'tane', 'ino'), c(7, 1, '短冊', '📜', 'tan'), c(7, 2, '萩', '🌿', 'kasu'), c(7, 3, '萩', '🌿', 'kasu'),
    c(8, 0, '芒に月', '🌕', 'hikari', 'tsuki'), c(8, 1, '芒に雁', '🦆', 'tane'), c(8, 2, '芒', '🌾', 'kasu'), c(8, 3, '芒', '🌾', 'kasu'),
    c(9, 0, '菊に盃', '🍶', 'tane', 'sake'), c(9, 1, '青短', '🔷', 'tan', 'aotan'), c(9, 2, '菊', '🌼', 'kasu'), c(9, 3, '菊', '🌼', 'kasu'),
    c(10, 0, '紅葉に鹿', '🦌', 'tane', 'shika'), c(10, 1, '青短', '🔷', 'tan', 'aotan'), c(10, 2, '紅葉', '🍁', 'kasu'), c(10, 3, '紅葉', '🍁', 'kasu'),
    c(11, 0, '柳に道風', '☔', 'hikari'), c(11, 1, '柳に燕', '🐦', 'tane'), c(11, 2, '短冊', '📜', 'tan'), c(11, 3, '柳', '🌿', 'kasu'),
    c(12, 0, '桐に鳳凰', '🔥', 'hikari'), c(12, 1, '桐', '🍂', 'kasu'), c(12, 2, '桐', '🍂', 'kasu'), c(12, 3, '桐', '🍂', 'kasu'),
  ];
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return deck;
}

function calcHanaYaku(won: HanaCard[]): { pts: number; names: string[] } {
  const names: string[] = [];
  let pts = 0;
  const hikari = won.filter((c) => c.kind === 'hikari');
  if (hikari.length >= 5) { pts += 10; names.push('五光'); }
  else if (hikari.length === 4) { pts += 7; names.push('四光'); }
  else if (hikari.length === 3) { pts += 5; names.push('三光'); }
  const has = (tag: HanaCard['tag']) => won.some((c) => c.tag === tag);
  if (has('ino') && has('shika') && has('cho')) { pts += 5; names.push('猪鹿蝶'); }
  if (has('sakura') && has('sake')) { pts += 5; names.push('花見で一杯'); }
  if (has('tsuki') && has('sake')) { pts += 5; names.push('月見で一杯'); }
  if (won.filter((c) => c.tag === 'akatan').length === 3) { pts += 5; names.push('赤短'); }
  if (won.filter((c) => c.tag === 'aotan').length === 3) { pts += 5; names.push('青短'); }
  const tane = won.filter((c) => c.kind === 'tane').length;
  if (tane >= 5) { pts += tane - 4; names.push(`タネ(${tane})`); }
  const tan = won.filter((c) => c.kind === 'tan').length;
  if (tan >= 5) { pts += tan - 4; names.push(`タン(${tan})`); }
  const kasu = won.filter((c) => c.kind === 'kasu').length;
  if (kasu >= 10) { pts += kasu - 9; names.push(`カス(${kasu})`); }
  return { pts, names };
}

const HanaTile: React.FC<{ card: HanaCard; onClick?: () => void; highlight?: boolean }> = ({
  card,
  onClick,
  highlight,
}) => (
  <button
    type="button"
    onClick={onClick}
    className={`w-[72px] h-[106px] rounded-xl border-2 p-1.5 flex flex-col items-center justify-between text-center shadow-lg transition-all ${
      card.kind === 'hikari'
        ? 'bg-gradient-to-b from-amber-100 to-amber-300 border-amber-500 text-stone-950'
        : card.kind === 'tane'
        ? 'bg-[#fff7e6] border-rose-500 text-stone-950'
        : card.kind === 'tan'
        ? 'bg-[#fef2f2] border-sky-500 text-stone-950'
        : 'bg-[#f4f1ea] border-stone-500 text-stone-900'
    } ${highlight ? 'ring-3 ring-emerald-400 -translate-y-1.5' : ''} ${onClick ? 'cursor-pointer hover:-translate-y-1.5' : ''}`}
  >
    <span className="text-[10px] font-black">{card.month}月{MONTH_NAME[card.month]}</span>
    <span className="text-3xl leading-none">{card.emoji}</span>
    <span className="text-[10px] font-black leading-tight truncate w-full">{card.label}</span>
  </button>
);

export const HanafudaGame: React.FC = () => {
  const [deck, setDeck] = useState<HanaCard[]>([]);
  const [field, setField] = useState<HanaCard[]>([]);
  const [pHand, setPHand] = useState<HanaCard[]>([]);
  const [bHand, setBHand] = useState<HanaCard[]>([]);
  const [pWon, setPWon] = useState<HanaCard[]>([]);
  const [bWon, setBWon] = useState<HanaCard[]>([]);
  const [msg, setMsg] = useState('');
  const [done, setDone] = useState(false);

  const init = () => {
    const d = makeHanaDeck();
    setPHand(d.splice(0, 8));
    setBHand(d.splice(0, 8));
    setField(d.splice(0, 8));
    setDeck(d);
    setPWon([]);
    setBWon([]);
    setDone(false);
    setMsg('同じ月の札を合わせて獲得！光・猪鹿蝶・花見で一杯などを狙おう。');
  };

  useEffect(() => {
    init();
  }, []);

  const playTurn = (card: HanaCard) => {
    if (done) return;
    let nf = [...field];
    const nd = [...deck];
    const np = pHand.filter((c) => c.id !== card.id);
    const nwP = [...pWon];
    const match = nf.find((f) => f.month === card.month);
    if (match) {
      nf = nf.filter((f) => f.id !== match.id);
      nwP.push(card, match);
      playGameSound('capture');
    } else {
      nf.push(card);
      playGameSound('place');
    }
    const draw = nd.shift();
    if (draw) {
      const dm = nf.find((f) => f.month === draw.month);
      if (dm) {
        nf = nf.filter((f) => f.id !== dm.id);
        nwP.push(draw, dm);
      } else nf.push(draw);
    }

    // BOT move
    const nb = [...bHand];
    const nwB = [...bWon];
    if (nb.length > 0) {
      const bIdx = nb.findIndex((bc) => nf.some((f) => f.month === bc.month));
      const bc = nb.splice(bIdx >= 0 ? bIdx : 0, 1)[0];
      const bm = nf.find((f) => f.month === bc.month);
      if (bm) {
        nf = nf.filter((f) => f.id !== bm.id);
        nwB.push(bc, bm);
      } else nf.push(bc);
      const bd = nd.shift();
      if (bd) {
        const bdm = nf.find((f) => f.month === bd.month);
        if (bdm) {
          nf = nf.filter((f) => f.id !== bdm.id);
          nwB.push(bd, bdm);
        } else nf.push(bd);
      }
    }

    setPHand(np);
    setBHand(nb);
    setField(nf);
    setDeck(nd);
    setPWon(nwP);
    setBWon(nwB);

    const py = calcHanaYaku(nwP);
    const by = calcHanaYaku(nwB);
    if (np.length === 0) {
      setDone(true);
      playGameSound(py.pts >= by.pts ? 'win' : 'lose');
      setMsg(`決着！あなた ${py.pts}文 vs BOT ${by.pts}文`);
    } else {
      setMsg(
        py.names.length > 0
          ? `あなたの成立役: ${py.names.join('・')} (${py.pts}文)`
          : '札を選んで同じ月を合わせよう！'
      );
    }
  };

  const pYaku = calcHanaYaku(pWon);
  const bYaku = calcHanaYaku(bWon);

  return (
    <div className="w-full max-w-3xl space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-base font-black text-white">花札・こいこい (Hanafuda)</h3>
          <p className="text-xs text-[#9AA4B4]">{msg}</p>
        </div>
        <button
          type="button"
          onClick={init}
          className="h-8 px-3 rounded-lg bg-white/10 hover:bg-white/15 text-xs font-bold text-white inline-flex items-center gap-1"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span>リセット</span>
        </button>
      </div>

      <div className="rounded-2xl bg-gradient-to-b from-rose-950/60 to-stone-900/90 border border-rose-500/30 p-4 space-y-4">
        <div className="flex justify-between text-xs">
          <span className="text-rose-200 font-bold">BOT獲得: {bWon.length}枚 / {bYaku.pts}文</span>
          <span className="text-amber-200 font-bold">山札: {deck.length}枚</span>
          <span className="text-emerald-200 font-bold">あなた獲得: {pWon.length}枚 / {pYaku.pts}文</span>
        </div>

        <div>
          <div className="text-[10px] text-amber-200 mb-1.5 font-bold">場札</div>
          <div className="flex flex-wrap gap-2">
            {field.map((c) => <HanaTile key={c.id} card={c} />)}
          </div>
        </div>

        <div className="border-t border-white/10 pt-3">
          <div className="text-[10px] text-sky-200 mb-1.5 font-bold">あなたの手札（緑枠＝場で取れる月）</div>
          <div className="flex flex-wrap gap-2">
            {pHand.map((c) => (
              <HanaTile
                key={c.id}
                card={c}
                highlight={field.some((f) => f.month === c.month)}
                onClick={() => playTurn(c)}
              />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};

/* ============================================================================
 * 6. ポーカー (5-Card Draw Poker)
 * ========================================================================== */
function evalPokerHand(cards: PlayingCard[]): string {
  const ranks = cards.map((c) => (c.rank === 1 ? 14 : c.rank)).sort((a, b) => a - b);
  const suits = new Set(cards.map((c) => c.suit));
  const counts = new Map<number, number>();
  ranks.forEach((r) => counts.set(r, (counts.get(r) || 0) + 1));
  const freq = Array.from(counts.values()).sort((a, b) => b - a);
  const isFlush = suits.size === 1;
  const isStraight =
    ranks.every((r, i) => i === 0 || r === ranks[i - 1] + 1) ||
    ranks.join(',') === '2,3,4,5,14';
  if (isFlush && isStraight) return ranks[4] === 14 && ranks[0] === 10 ? 'ロイヤルフラッシュ！' : 'ストレートフラッシュ！';
  if (freq[0] === 4) return 'フォーカード！';
  if (freq[0] === 3 && freq[1] === 2) return 'フルハウス！';
  if (isFlush) return 'フラッシュ！';
  if (isStraight) return 'ストレート！';
  if (freq[0] === 3) return 'スリーカード';
  if (freq[0] === 2 && freq[1] === 2) return 'ツーペア';
  if (freq[0] === 2) return 'ワンペア';
  return 'ハイカード（ブタ）';
}

export const PokerDrawGame: React.FC = () => {
  const [deck, setDeck] = useState<PlayingCard[]>([]);
  const [hand, setHand] = useState<PlayingCard[]>([]);
  const [held, setHeld] = useState<boolean[]>([false, false, false, false, false]);
  const [stage, setStage] = useState<'draw' | 'done'>('draw');
  const [result, setResult] = useState('');

  const deal = () => {
    const d = makeStandardDeck(false);
    setHand(d.slice(0, 5));
    setDeck(d.slice(5));
    setHeld([false, false, false, false, false]);
    setStage('draw');
    setResult('残したいカードを選んで「引き直す」を押してください！');
    playGameSound('place');
  };

  useEffect(() => {
    deal();
  }, []);

  const draw = () => {
    if (stage !== 'draw') return;
    const nd = [...deck];
    const next = hand.map((c, i) => (held[i] ? c : nd.shift() || c));
    setHand(next);
    setDeck(nd);
    setStage('done');
    const r = evalPokerHand(next);
    setResult(`役: ${r}`);
    playGameSound(r.includes('ブタ') ? 'click' : 'win');
  };

  return (
    <div className="w-full max-w-2xl space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-base font-black text-white">5カード・ドローポーカー</h3>
          <p className="text-xs text-[#9AA4B4]">{result}</p>
        </div>
        <button
          type="button"
          onClick={deal}
          className="h-8 px-3 rounded-lg bg-white/10 hover:bg-white/15 text-xs font-bold text-white inline-flex items-center gap-1"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span>新規ディール</span>
        </button>
      </div>

      <div className="rounded-2xl bg-emerald-950/60 border border-emerald-500/30 p-6 flex flex-col items-center gap-5">
        <div className="flex flex-wrap justify-center gap-3">
          {hand.map((c, i) => (
            <div key={c.id} className="flex flex-col items-center gap-1.5">
              <CardFace
                card={c}
                selected={held[i]}
                onClick={
                  stage === 'draw'
                    ? () => {
                        setHeld((h) => h.map((v, j) => (j === i ? !v : v)));
                        playGameSound('click');
                      }
                    : undefined
                }
              />
              <span
                className={`text-[10px] font-black px-2 py-0.5 rounded ${
                  held[i] ? 'bg-amber-400 text-[#111]' : 'text-white/30'
                }`}
              >
                {held[i] ? 'HOLD' : 'SWAP'}
              </span>
            </div>
          ))}
        </div>

        <button
          type="button"
          onClick={stage === 'draw' ? draw : deal}
          className="h-10 px-6 rounded-xl frost-primary-btn text-xs font-bold"
        >
          {stage === 'draw' ? 'HOLD以外を引き直す' : 'もう1ハンド遊ぶ'}
        </button>
      </div>
    </div>
  );
};
