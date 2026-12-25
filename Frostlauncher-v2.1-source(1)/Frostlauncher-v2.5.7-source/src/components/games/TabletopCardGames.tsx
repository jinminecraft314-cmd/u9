import React, { useEffect, useState } from 'react';
import { Dices, RotateCcw } from 'lucide-react';
import { playGameSound } from './gameSound';

/* ============================================================================
 * 1. UNO-Style Color Card Game (ウノ風カラーカード) — Player vs BOT
 * ========================================================================== */
type UnoColor = 'R' | 'G' | 'B' | 'Y' | 'W';
interface UnoCard {
  id: number;
  color: UnoColor;
  value: string; // '0'..'9', 'Skip', '+2', 'Wild', '+4'
}

const UNO_BG: Record<UnoColor, string> = {
  R: 'bg-rose-500 border-rose-300 text-white',
  G: 'bg-emerald-500 border-emerald-300 text-white',
  B: 'bg-sky-500 border-sky-300 text-white',
  Y: 'bg-amber-400 border-amber-200 text-[#111]',
  W: 'bg-gradient-to-br from-rose-500 via-amber-400 to-sky-500 border-white text-white',
};

const UNO_LABEL: Record<Exclude<UnoColor, 'W'>, string> = {
  R: '赤',
  G: '緑',
  B: '青',
  Y: '黄',
};

function makeUnoDeck(): UnoCard[] {
  const deck: UnoCard[] = [];
  let id = 1;
  const cols: Array<Exclude<UnoColor, 'W'>> = ['R', 'G', 'B', 'Y'];
  for (const c of cols) {
    deck.push({ id: id++, color: c, value: '0' });
    for (let n = 1; n <= 9; n++) {
      deck.push({ id: id++, color: c, value: String(n) });
      deck.push({ id: id++, color: c, value: String(n) });
    }
    deck.push({ id: id++, color: c, value: 'Skip' });
    deck.push({ id: id++, color: c, value: '+2' });
  }
  for (let i = 0; i < 4; i++) deck.push({ id: id++, color: 'W', value: 'Wild' });
  for (let i = 0; i < 2; i++) deck.push({ id: id++, color: 'W', value: '+4' });
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return deck;
}

export const UnoGame: React.FC = () => {
  const [deck, setDeck] = useState<UnoCard[]>([]);
  const [pHand, setPHand] = useState<UnoCard[]>([]);
  const [bHand, setBHand] = useState<UnoCard[]>([]);
  const [top, setTop] = useState<UnoCard | null>(null);
  const [activeColor, setActiveColor] = useState<Exclude<UnoColor, 'W'>>('R');
  const [turn, setTurn] = useState<'player' | 'bot'>('player');
  const [pendingWild, setPendingWild] = useState<UnoCard | null>(null);
  const [winner, setWinner] = useState<'player' | 'bot' | null>(null);
  const [msg, setMsg] = useState('');

  const init = () => {
    const d = makeUnoDeck();
    const ph = d.splice(0, 7);
    const bh = d.splice(0, 7);
    let firstIdx = d.findIndex((c) => c.color !== 'W');
    if (firstIdx < 0) firstIdx = 0;
    const [first] = d.splice(firstIdx, 1);
    setDeck(d);
    setPHand(ph);
    setBHand(bh);
    setTop(first);
    setActiveColor((first.color === 'W' ? 'R' : first.color) as Exclude<UnoColor, 'W'>);
    setTurn('player');
    setPendingWild(null);
    setWinner(null);
    setMsg('場と同じ色か数字を出してください');
  };

  useEffect(() => {
    init();
  }, []);

  const canPlay = (c: UnoCard) => {
    if (!top) return false;
    return c.color === 'W' || c.color === activeColor || c.value === top.value;
  };

  const drawCards = (curDeck: UnoCard[], n: number): [UnoCard[], UnoCard[]] => {
    const d = curDeck.length >= n ? [...curDeck] : [...curDeck, ...makeUnoDeck()];
    const taken = d.splice(0, n);
    return [taken, d];
  };

  const executePlay = (
    who: 'player' | 'bot',
    card: UnoCard,
    chosenColor?: Exclude<UnoColor, 'W'>
  ) => {
    const newColor = (card.color === 'W' ? chosenColor || 'R' : card.color) as Exclude<UnoColor, 'W'>;
    let nextP = who === 'player' ? pHand.filter((c) => c.id !== card.id) : [...pHand];
    let nextB = who === 'bot' ? bHand.filter((c) => c.id !== card.id) : [...bHand];
    let nextDeck = [...deck];

    setTop(card);
    setActiveColor(newColor);

    if (card.value === '+2') {
      const [taken, d] = drawCards(nextDeck, 2);
      nextDeck = d;
      if (who === 'player') nextB = [...nextB, ...taken];
      else nextP = [...nextP, ...taken];
      playGameSound('capture');
      setMsg(who === 'player' ? 'BOTに +2 ドロー！' : 'あなたに +2 ドロー！');
    } else if (card.value === '+4') {
      const [taken, d] = drawCards(nextDeck, 4);
      nextDeck = d;
      if (who === 'player') nextB = [...nextB, ...taken];
      else nextP = [...nextP, ...taken];
      playGameSound('boom');
      setMsg(who === 'player' ? 'BOTに +4 ドロー！' : 'あなたに +4 ドロー！');
    } else {
      playGameSound('flip');
      setMsg(
        card.value === 'Skip'
          ? 'スキップ！もう一度手番です'
          : `${UNO_LABEL[newColor]} の ${card.value}`
      );
    }

    setDeck(nextDeck);
    setPHand(nextP);
    setBHand(nextB);

    if (nextP.length === 0) {
      setWinner('player');
      playGameSound('win');
      setMsg('UNO クリア！あなたの勝利！');
      return;
    }
    if (nextB.length === 0) {
      setWinner('bot');
      playGameSound('lose');
      setMsg('BOT の勝利！');
      return;
    }
    if (nextP.length === 1 && who === 'player') setMsg('UNO！あと1枚！');
    if (card.value === 'Skip') return;
    setTurn(who === 'player' ? 'bot' : 'player');
  };

  useEffect(() => {
    if (turn !== 'bot' || winner || !top) return;
    const t = window.setTimeout(() => {
      const playable = bHand.filter(canPlay);
      if (playable.length === 0) {
        const [taken, d] = drawCards(deck, 1);
        setDeck(d);
        setBHand((prev) => [...prev, ...taken]);
        playGameSound('move');
        setMsg('BOTは1枚引いてパス');
        setTurn('player');
        return;
      }
      const pick = playable.sort((a, b) => (b.color === 'W' ? -1 : 1) - (a.color === 'W' ? -1 : 1))[0];
      const counts: Record<Exclude<UnoColor, 'W'>, number> = { R: 0, G: 0, B: 0, Y: 0 };
      for (const c of bHand) if (c.color !== 'W') counts[c.color]++;
      const bestCol = (Object.entries(counts).sort((a, b) => b[1] - a[1])[0]?.[0] || 'R') as Exclude<UnoColor, 'W'>;
      executePlay('bot', pick, bestCol);
    }, 650);
    return () => window.clearTimeout(t);
  }, [turn, winner, top, bHand, deck, activeColor]);

  return (
    <div className="flex flex-col items-center gap-4 w-full max-w-2xl">
      <div className="flex flex-wrap items-center justify-center gap-2 text-xs font-bold">
        <span className="px-3 py-1 rounded-lg bg-rose-500/20 text-rose-200">BOT残り: {bHand.length}枚</span>
        <span className="px-3 py-1 rounded-lg bg-sky-500/20 text-sky-200">あなた残り: {pHand.length}枚</span>
        <button type="button" onClick={() => { playGameSound('click'); init(); }} className="h-7 px-2.5 rounded-lg bg-white/8 hover:bg-white/15 text-[#CBD5E1] inline-flex items-center gap-1">
          <RotateCcw className="w-3 h-3" /> 新規配牌
        </button>
      </div>

      <div className="text-xs font-semibold text-[#CBD5E1]">{msg}</div>

      {/* Discard & Draw pile */}
      <div className="flex items-center gap-5 p-4 rounded-2xl bg-[#070b14] border border-white/10">
        <button
          type="button"
          disabled={turn !== 'player' || Boolean(winner) || Boolean(pendingWild)}
          onClick={() => {
            const [taken, d] = drawCards(deck, 1);
            setDeck(d);
            setPHand((prev) => [...prev, ...taken]);
            playGameSound('move');
            setMsg('山札から1枚引きました');
            setTurn('bot');
          }}
          className="w-20 h-28 rounded-xl bg-[#1a2234] hover:bg-[#24304a] border-2 border-dashed border-white/30 flex flex-col items-center justify-center text-xs font-bold text-[#CBD5E1] disabled:opacity-40"
        >
          <span>山札</span>
          <span className="text-[10px] text-[#8E99AD] mt-1">1枚引く</span>
        </button>

        {top && (
          <div className="flex flex-col items-center gap-1.5">
            <div className={`w-20 h-28 rounded-xl border-2 flex items-center justify-center text-2xl font-black shadow-lg ${UNO_BG[top.color]}`}>
              {top.value}
            </div>
            <span className="text-[10px] font-bold text-[#9AA4B4]">現在の色: {UNO_LABEL[activeColor]}</span>
          </div>
        )}
      </div>

      {/* Wild color picker */}
      {pendingWild && (
        <div className="flex items-center gap-2 p-2.5 rounded-xl bg-[#101829] border border-white/15">
          <span className="text-xs font-bold text-white">色を選択:</span>
          {(['R', 'G', 'B', 'Y'] as const).map((col) => (
            <button
              key={col}
              type="button"
              onClick={() => {
                const c = pendingWild;
                setPendingWild(null);
                executePlay('player', c, col);
              }}
              className={`h-8 px-3 rounded-lg border font-bold text-xs ${UNO_BG[col]}`}
            >
              {UNO_LABEL[col]}
            </button>
          ))}
        </div>
      )}

      {/* Player Hand */}
      <div className="flex flex-wrap items-center justify-center gap-2 pt-2">
        {pHand.map((card) => {
          const ok = turn === 'player' && !winner && !pendingWild && canPlay(card);
          return (
            <button
              key={card.id}
              type="button"
              disabled={!ok}
              onClick={() => {
                if (card.color === 'W') setPendingWild(card);
                else executePlay('player', card);
              }}
              className={`w-14 h-20 rounded-xl border-2 font-black text-base transition-all ${UNO_BG[card.color]} ${
                ok ? 'hover:-translate-y-2 shadow-md cursor-pointer' : 'opacity-40 cursor-not-allowed'
              }`}
            >
              {card.value}
            </button>
          );
        })}
      </div>
    </div>
  );
};

/* ============================================================================
 * 2. Blackjack (ブラックジャック 21)
 * ========================================================================== */
interface PlayingCard {
  suit: string;
  rank: string;
  val: number;
}

function makeShoe(): PlayingCard[] {
  const suits = ['♠', '♥', '♦', '♣'];
  const ranks = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
  const out: PlayingCard[] = [];
  for (const s of suits) {
    for (const r of ranks) {
      const val = r === 'A' ? 11 : ['J', 'Q', 'K'].includes(r) ? 10 : Number(r);
      out.push({ suit: s, rank: r, val });
    }
  }
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

function handTotal(hand: PlayingCard[]): number {
  let sum = hand.reduce((a, c) => a + c.val, 0);
  let aces = hand.filter((c) => c.rank === 'A').length;
  while (sum > 21 && aces > 0) {
    sum -= 10;
    aces -= 1;
  }
  return sum;
}

export const BlackjackGame: React.FC = () => {
  const [shoe, setShoe] = useState<PlayingCard[]>([]);
  const [player, setPlayer] = useState<PlayingCard[]>([]);
  const [dealer, setDealer] = useState<PlayingCard[]>([]);
  const [done, setDone] = useState(false);
  const [result, setResult] = useState('');
  const [wins, setWins] = useState(0);

  const deal = () => {
    const d = makeShoe();
    const p = [d.pop()!, d.pop()!];
    const dl = [d.pop()!, d.pop()!];
    setShoe(d);
    setPlayer(p);
    setDealer(dl);
    setDone(false);
    setResult('');
    playGameSound('flip');
    if (handTotal(p) === 21) {
      setDone(true);
      setWins((w) => w + 1);
      setResult('ブラックジャック！勝利！');
      playGameSound('win');
    }
  };

  useEffect(() => { deal(); }, []);

  const hit = () => {
    if (done) return;
    const d = [...shoe];
    const p = [...player, d.pop()!];
    setShoe(d);
    setPlayer(p);
    const total = handTotal(p);
    if (total > 21) {
      setDone(true);
      setResult('バースト！ディーラーの勝ち');
      playGameSound('lose');
    } else {
      playGameSound('move');
    }
  };

  const stand = () => {
    if (done) return;
    const d = [...shoe];
    const dl = [...dealer];
    while (handTotal(dl) < 17) dl.push(d.pop()!);
    setShoe(d);
    setDealer(dl);
    setDone(true);
    const pt = handTotal(player);
    const dt = handTotal(dl);
    if (dt > 21 || pt > dt) {
      setWins((w) => w + 1);
      setResult('あなたの勝ち！');
      playGameSound('win');
    } else if (pt === dt) {
      setResult('引き分け (Push)');
      playGameSound('click');
    } else {
      setResult('ディーラーの勝ち');
      playGameSound('lose');
    }
  };

  const renderCard = (c: PlayingCard, hidden = false) => (
    <div className={`w-[74px] h-[108px] rounded-xl border-2 shadow-lg flex flex-col items-center justify-center font-black text-2xl ${hidden ? 'bg-[#1a2234] border-white/35 text-slate-300' : 'bg-white border-slate-300 ' + (c.suit === '♥' || c.suit === '♦' ? 'text-rose-600' : 'text-slate-900')}`}>
      {hidden ? '?' : (<><span>{c.rank}</span><span className="text-lg">{c.suit}</span></>)}
    </div>
  );

  return (
    <div className="flex flex-col items-center gap-4">
      <div className="flex items-center gap-3 text-xs font-bold">
        <span className="px-3 py-1 rounded-lg bg-emerald-500/20 text-emerald-200">通算勝利: {wins}</span>
        {result && <span className="px-3 py-1 rounded-lg bg-amber-500/20 text-amber-200">{result}</span>}
      </div>
      <div className="space-y-4 p-5 rounded-2xl bg-[#0b2a1e] border border-emerald-400/25 min-w-[290px]">
        <div className="text-center space-y-2">
          <div className="text-xs font-bold text-emerald-200">ディーラー ({done ? handTotal(dealer) : '?'})</div>
          <div className="flex justify-center gap-2">
            {dealer.map((c, i) => <React.Fragment key={i}>{renderCard(c, !done && i === 1)}</React.Fragment>)}
          </div>
        </div>
        <div className="text-center space-y-2">
          <div className="text-xs font-bold text-white">あなた ({handTotal(player)})</div>
          <div className="flex justify-center gap-2 flex-wrap">
            {player.map((c, i) => <React.Fragment key={i}>{renderCard(c)}</React.Fragment>)}
          </div>
        </div>
      </div>
      <div className="flex items-center gap-2.5">
        {!done ? (
          <>
            <button type="button" onClick={hit} className="h-9 px-5 rounded-xl bg-sky-500 hover:bg-sky-400 text-white text-xs font-bold">ヒット (引く)</button>
            <button type="button" onClick={stand} className="h-9 px-5 rounded-xl bg-amber-500 hover:bg-amber-400 text-[#111] text-xs font-bold">スタンド (勝負)</button>
          </>
        ) : (
          <button type="button" onClick={deal} className="h-9 px-5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-[#04140d] text-xs font-bold inline-flex items-center gap-1.5">
            <RotateCcw className="w-3.5 h-3.5" /> 次のゲーム
          </button>
        )}
      </div>
    </div>
  );
};

/* ============================================================================
 * 3. High & Low (ハイ＆ロー)
 * ========================================================================== */
export const HighLowGame: React.FC = () => {
  const [cur, setCur] = useState<number>(() => Math.floor(Math.random() * 13) + 1);
  const [streak, setStreak] = useState(0);
  const [best, setBest] = useState(0);
  const [msg, setMsg] = useState('次のカードは今の数字より HIGH か LOW か？');

  const guess = (dir: 'high' | 'low') => {
    let next = Math.floor(Math.random() * 13) + 1;
    if (next === cur) next = ((next + 2) % 13) + 1;
    const ok = (dir === 'high' && next > cur) || (dir === 'low' && next < cur);
    setCur(next);
    if (ok) {
      const ns = streak + 1;
      setStreak(ns);
      if (ns > best) setBest(ns);
      setMsg(`正解！ ${next} （${ns} 連勝中）`);
      playGameSound('score');
    } else {
      setStreak(0);
      setMsg(`ハズレ… 出た数字は ${next}`);
      playGameSound('lose');
    }
  };

  const label = (n: number) => (n === 1 ? 'A' : n === 11 ? 'J' : n === 12 ? 'Q' : n === 13 ? 'K' : String(n));

  return (
    <div className="flex flex-col items-center gap-4">
      <div className="flex items-center gap-3 text-xs font-bold">
        <span className="px-3 py-1 rounded-lg bg-sky-500/20 text-sky-200">連勝: {streak}</span>
        <span className="px-3 py-1 rounded-lg bg-amber-500/20 text-amber-200">BEST: {best}</span>
      </div>
      <div className="w-28 h-40 rounded-2xl bg-white border-2 border-slate-300 flex items-center justify-center text-5xl font-black text-slate-900 shadow-xl">
        {label(cur)}
      </div>
      <div className="text-xs text-[#CBD5E1]">{msg}</div>
      <div className="flex items-center gap-3">
        <button type="button" onClick={() => guess('high')} className="h-10 px-6 rounded-xl bg-rose-500 hover:bg-rose-400 text-white text-sm font-bold">▲ HIGH</button>
        <button type="button" onClick={() => guess('low')} className="h-10 px-6 rounded-xl bg-sky-500 hover:bg-sky-400 text-white text-sm font-bold">▼ LOW</button>
      </div>
    </div>
  );
};

/* ============================================================================
 * 4. Yacht Dice (ヨット / ヤッツィー)
 * ========================================================================== */
const YACHT_CATS = ['1の目', '2の目', '3の目', '4の目', '5の目', '6の目', 'フルハウス', 'フォーダイス', 'ヨット(5個揃い)', 'チョイス'] as const;

function scoreYacht(cat: string, dice: number[]): number {
  const counts = [0, 0, 0, 0, 0, 0, 0];
  dice.forEach((d) => counts[d]++);
  const sum = dice.reduce((a, b) => a + b, 0);
  if (cat.endsWith('の目')) {
    const face = Number(cat[0]);
    return counts[face] * face;
  }
  if (cat === 'フルハウス') return counts.includes(3) && counts.includes(2) ? sum : 0;
  if (cat === 'フォーダイス') return counts.some((c) => c >= 4) ? sum : 0;
  if (cat === 'ヨット(5個揃い)') return counts.some((c) => c === 5) ? 50 : 0;
  return sum;
}

export const YachtDiceGame: React.FC = () => {
  const [dice, setDice] = useState<number[]>([1, 2, 3, 4, 5]);
  const [kept, setKept] = useState<boolean[]>([false, false, false, false, false]);
  const [rollsLeft, setRollsLeft] = useState(3);
  const [scores, setScores] = useState<Record<string, number>>({});

  const total = Object.values(scores).reduce((a, b) => a + b, 0);
  const finished = Object.keys(scores).length === YACHT_CATS.length;

  const roll = () => {
    if (rollsLeft <= 0 || finished) return;
    playGameSound('dice');
    setDice((prev) => prev.map((v, i) => (kept[i] ? v : Math.floor(Math.random() * 6) + 1)));
    setRollsLeft((r) => r - 1);
  };

  const lockCat = (cat: string) => {
    if (cat in scores || rollsLeft === 3) return;
    const pts = scoreYacht(cat, dice);
    const next = { ...scores, [cat]: pts };
    setScores(next);
    setKept([false, false, false, false, false]);
    setRollsLeft(3);
    playGameSound(Object.keys(next).length === YACHT_CATS.length ? 'win' : pts > 0 ? 'score' : 'move');
  };

  return (
    <div className="flex flex-col items-center gap-4 w-full max-w-lg">
      <div className="flex items-center gap-3 text-xs font-bold">
        <span className="px-3 py-1 rounded-lg bg-amber-500/20 text-amber-200">合計スコア: {total}</span>
        <button type="button" onClick={() => { playGameSound('click'); setScores({}); setRollsLeft(3); setKept([false, false, false, false, false]); }} className="h-7 px-2.5 rounded-lg bg-white/8 hover:bg-white/15 text-[#CBD5E1] inline-flex items-center gap-1">
          <RotateCcw className="w-3 h-3" /> リセット
        </button>
      </div>

      <div className="flex items-center gap-2">
        {dice.map((v, i) => (
          <button
            key={i}
            type="button"
            disabled={rollsLeft === 3}
            onClick={() => setKept((prev) => prev.map((k, idx) => (idx === i ? !k : k)))}
            className={`w-16 h-16 rounded-2xl border-2 text-3xl font-black shadow-lg transition-all ${
              kept[i]
                ? 'bg-emerald-500/35 border-emerald-300 text-emerald-100 -translate-y-1.5 ring-2 ring-emerald-300'
                : 'bg-[#121b2d] border-white/25 text-white hover:bg-[#1d2b47]'
            }`}
          >
            {v}
          </button>
        ))}
      </div>

      <button
        type="button"
        disabled={rollsLeft <= 0 || finished}
        onClick={roll}
        className="h-9 px-5 rounded-xl bg-amber-500 hover:bg-amber-400 text-[#111] text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-40"
      >
        <Dices className="w-4 h-4" />
        <span>サイコロを振る（残り {rollsLeft} 回）</span>
      </button>

      <div className="grid grid-cols-2 gap-1.5 w-full">
        {YACHT_CATS.map((cat) => {
          const used = cat in scores;
          const preview = rollsLeft < 3 ? scoreYacht(cat, dice) : '-';
          return (
            <button
              key={cat}
              type="button"
              disabled={used || rollsLeft === 3}
              onClick={() => lockCat(cat)}
              className={`h-9 px-3 rounded-lg border text-xs flex items-center justify-between ${
                used
                  ? 'bg-white/5 border-white/5 text-[#64748b]'
                  : 'bg-[#0e1524] hover:bg-[#18253d] border-white/12 text-white'
              }`}
            >
              <span className="truncate">{cat}</span>
              <span className="font-bold text-amber-300 tabular-nums">{used ? scores[cat] : preview}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
};
