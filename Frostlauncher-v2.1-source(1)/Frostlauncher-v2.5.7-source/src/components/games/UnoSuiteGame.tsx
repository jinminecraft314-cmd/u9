import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeftRight,
  Box,
  FlipHorizontal2,
  Layers,
  RotateCcw,
  ShieldAlert,
  Sparkles,
  Users,
  Zap,
} from 'lucide-react';
import type { SkinEntry } from '../../types/launcher';
import { playGameSound } from './gameSound';
import { MinecraftSkinActor, type SkinMood } from './MinecraftSkinActor';

export type UnoVariant =
  | 'classic'
  | 'flip'
  | 'allwild'
  | 'flex'
  | 'teams'
  | 'nomercy'
  | 'liar'
  | 'stacko';

export const UNO_VARIANTS: Array<{
  id: UnoVariant;
  name: string;
  short: string;
  badge: string;
  summary: string;
  accent: string;
}> = [
  {
    id: 'classic',
    name: 'ウノ（通常版）',
    short: '通常版',
    badge: '2〜6人',
    summary: '同じ色か数字を出して先に0枚！Skip・Rev・+2・Wild・+4の定番ルール。',
    accent: '#ef4444',
  },
  {
    id: 'flip',
    name: 'ウノ フリップ',
    short: 'フリップ',
    badge: '表裏反転',
    summary: 'FLIPで全員の手札と場がダークサイドへ！+5や全員スキップが炸裂する高スリル版。',
    accent: '#a855f7',
  },
  {
    id: 'allwild',
    name: 'ウノ オールワイルド',
    short: 'オールワイルド',
    badge: '高速勝負',
    summary: '全カードがワイルドで色合わせ不要！強制交換・Skip×2・+4で超スピード展開。',
    accent: '#f59e0b',
  },
  {
    id: 'flex',
    name: 'ウノ フレックス',
    short: 'フレックス',
    badge: 'パワー切替',
    summary: 'パワーカードが緑のときに2色＆強化効果（全員+1／全員Skip／指名+2）を発動！',
    accent: '#10b981',
  },
  {
    id: 'teams',
    name: 'ウノ チームズ',
    short: 'チーム戦',
    badge: '2〜4チーム',
    summary: 'パートナーと協力するチーム対戦！味方の誰かが上がったら応援＆ペア勝利を狙おう。',
    accent: '#38bdf8',
  },
  {
    id: 'nomercy',
    name: 'ウノ ハンパねぇ！',
    short: 'ハンパねぇ!',
    badge: '25枚脱落',
    summary: '25枚以上で即脱落！+6/+10スタック・7スワップ・0パス・出せるまで無限ドロー！',
    accent: '#dc2626',
  },
  {
    id: 'liar',
    name: 'うそウノ',
    short: 'うそウノ',
    badge: 'ブラフ心理戦',
    summary: 'カードを伏せて宣言！嘘と思ったら「うそウノ！」で見破れば相手が+2ペナルティ。',
    accent: '#ec4899',
  },
  {
    id: 'stacko',
    name: 'ウノ スタッコ',
    short: 'スタッコ',
    badge: '積み上げ',
    summary: '同じ色か数字・記号のブロックを抜き取って上へ積め！倒した人の負け！',
    accent: '#f97316',
  },
];

type LightColor = 'R' | 'G' | 'B' | 'Y';
type DarkColor = 'P' | 'T' | 'O' | 'V';
type AnyColor = LightColor | DarkColor | 'W';

const LIGHT_COLORS: LightColor[] = ['R', 'G', 'B', 'Y'];
const DARK_COLORS: DarkColor[] = ['P', 'T', 'O', 'V'];

const COLOR_STYLE: Record<
  AnyColor,
  { bg: string; face: string; text: string; corner: string; label: string; dot: string; border: string }
> = {
  R: {
    bg: 'bg-[#d92638]',
    face: 'from-[#ef4444] to-[#be123c]',
    text: 'text-[#b91c1c]',
    corner: 'text-white',
    label: '赤',
    dot: 'bg-red-500',
    border: 'border-white',
  },
  G: {
    bg: 'bg-[#16a34a]',
    face: 'from-[#22c55e] to-[#15803d]',
    text: 'text-[#15803d]',
    corner: 'text-white',
    label: '緑',
    dot: 'bg-emerald-500',
    border: 'border-white',
  },
  B: {
    bg: 'bg-[#1d4ed8]',
    face: 'from-[#3b82f6] to-[#1e40af]',
    text: 'text-[#1d4ed8]',
    corner: 'text-white',
    label: '青',
    dot: 'bg-blue-500',
    border: 'border-white',
  },
  Y: {
    bg: 'bg-[#facc15]',
    face: 'from-[#fde047] to-[#eab308]',
    text: 'text-[#92400e]',
    corner: 'text-[#1c1917]',
    label: '黄',
    dot: 'bg-yellow-400',
    border: 'border-white',
  },
  P: {
    bg: 'bg-[#db2777]',
    face: 'from-[#ec4899] to-[#9d174d]',
    text: 'text-[#9d174d]',
    corner: 'text-white',
    label: '桃',
    dot: 'bg-pink-500',
    border: 'border-pink-200',
  },
  T: {
    bg: 'bg-[#0d9488]',
    face: 'from-[#14b8a6] to-[#115e59]',
    text: 'text-[#0f766e]',
    corner: 'text-white',
    label: '青緑',
    dot: 'bg-teal-400',
    border: 'border-teal-200',
  },
  O: {
    bg: 'bg-[#ea580c]',
    face: 'from-[#f97316] to-[#c2410c]',
    text: 'text-[#c2410c]',
    corner: 'text-white',
    label: '橙',
    dot: 'bg-orange-500',
    border: 'border-orange-200',
  },
  V: {
    bg: 'bg-[#7c3aed]',
    face: 'from-[#a855f7] to-[#5b21b6]',
    text: 'text-[#6d28d9]',
    corner: 'text-white',
    label: '紫',
    dot: 'bg-purple-500',
    border: 'border-purple-200',
  },
  W: {
    bg: 'bg-[#0f172a]',
    face: 'from-[#0f172a] via-[#1e293b] to-[#020617]',
    text: 'text-slate-900',
    corner: 'text-white',
    label: 'ワイルド',
    dot: 'bg-gradient-to-tr from-red-500 via-yellow-400 to-blue-500',
    border: 'border-white',
  },
};

const TEAM_COLORS = [
  { name: '青チーム', badge: 'bg-sky-500/25 border-sky-400/50 text-sky-100', dot: 'bg-sky-400' },
  { name: '赤チーム', badge: 'bg-rose-500/25 border-rose-400/50 text-rose-100', dot: 'bg-rose-400' },
  { name: '緑チーム', badge: 'bg-emerald-500/25 border-emerald-400/50 text-emerald-100', dot: 'bg-emerald-400' },
  { name: '黄チーム', badge: 'bg-amber-500/25 border-amber-400/50 text-amber-100', dot: 'bg-amber-400' },
];

interface UnoCardData {
  id: string;
  color: AnyColor;
  value: string;
  // Flip side (for FLIP variant)
  backColor?: DarkColor | 'W';
  backValue?: string;
  // Flex secondary color & effect (for FLEX variant)
  flexColor?: LightColor;
  flexEffect?: 'all+1' | 'skipAll' | 'pick+2';
}

interface UnoSeat {
  id: number;
  name: string;
  isHuman: boolean;
  team: number;
  hand: UnoCardData[];
  eliminated: boolean;
  finished: boolean;
  saidUno: boolean;
  flexReady: boolean;
}

let uidCounter = 1;
const nextId = () => `u-${uidCounter++}`;

function shuffle<T>(arr: T[]): T[] {
  const out = [...arr];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

function displayValue(val: string): { main: string; sub?: string } {
  if (val === 'Skip') return { main: '⊘', sub: 'SKIP' };
  if (val === 'SkipAll') return { main: '⊘!', sub: '全員' };
  if (val === 'Skip2') return { main: '⊘2', sub: '2人' };
  if (val === 'Rev') return { main: '⇄', sub: 'REV' };
  if (val === 'Rev+4') return { main: '⇄+4', sub: 'REV' };
  if (val === 'Flip') return { main: '⇅', sub: 'FLIP' };
  if (val === 'Swap') return { main: '⇆', sub: '交換' };
  if (val === 'Wild') return { main: 'W', sub: '色変更' };
  if (val === 'DrawColor') return { main: '色引', sub: 'WILD' };
  if (val === '+2') return { main: '+2', sub: 'DRAW' };
  if (val === '+4') return { main: '+4', sub: 'WILD' };
  if (val === '+5') return { main: '+5', sub: 'DARK' };
  if (val === '+6') return { main: '+6', sub: 'WILD' };
  if (val === '+10') return { main: '+10', sub: '最強' };
  return { main: val };
}

function buildDeck(variant: UnoVariant): UnoCardData[] {
  const out: UnoCardData[] = [];
  if (variant === 'allwild') {
    const items: Array<[string, number]> = [
      ['Wild', 18],
      ['Skip', 10],
      ['Skip2', 8],
      ['Rev', 10],
      ['+2', 10],
      ['+4', 8],
      ['Swap', 6],
    ];
    for (const [val, count] of items) {
      for (let i = 0; i < count; i++) out.push({ id: nextId(), color: 'W', value: val });
    }
    return shuffle(out);
  }

  for (const c of LIGHT_COLORS) {
    out.push({ id: nextId(), color: c, value: '0' });
    for (let n = 1; n <= 9; n++) {
      out.push({ id: nextId(), color: c, value: String(n) });
      out.push({ id: nextId(), color: c, value: String(n) });
    }
    for (let i = 0; i < 2; i++) {
      out.push({ id: nextId(), color: c, value: 'Skip' });
      out.push({ id: nextId(), color: c, value: 'Rev' });
      out.push({ id: nextId(), color: c, value: '+2' });
    }
    if (variant === 'flip') {
      for (let i = 0; i < 2; i++) out.push({ id: nextId(), color: c, value: 'Flip' });
    }
    if (variant === 'nomercy') {
      out.push({ id: nextId(), color: c, value: '+4' });
      out.push({ id: nextId(), color: c, value: 'SkipAll' });
    }
    if (variant === 'flex') {
      const other = LIGHT_COLORS[(LIGHT_COLORS.indexOf(c) + 1) % 4];
      const fxList: Array<'all+1' | 'skipAll' | 'pick+2'> = ['all+1', 'skipAll', 'pick+2'];
      for (let i = 0; i < 3; i++) {
        out.push({
          id: nextId(),
          color: c,
          value: String((i * 3 + 2) % 9 + 1),
          flexColor: other,
          flexEffect: fxList[i],
        });
      }
      out.push({ id: nextId(), color: c, value: 'Skip', flexColor: other, flexEffect: 'skipAll' });
    }
  }

  for (let i = 0; i < 4; i++) {
    out.push({ id: nextId(), color: 'W', value: 'Wild' });
    out.push({ id: nextId(), color: 'W', value: '+4' });
  }
  if (variant === 'nomercy') {
    for (let i = 0; i < 4; i++) out.push({ id: nextId(), color: 'W', value: '+6' });
    for (let i = 0; i < 2; i++) out.push({ id: nextId(), color: 'W', value: '+10' });
    for (let i = 0; i < 3; i++) out.push({ id: nextId(), color: 'W', value: 'Rev+4' });
  }

  if (variant === 'flip') {
    // Attach rich Dark Side face to every card
    const darkVals = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '+5', 'SkipAll', 'Rev', 'Flip'];
    return shuffle(
      out.map((card, idx) => {
        if (card.color === 'W') {
          return {
            ...card,
            backColor: 'W' as const,
            backValue: idx % 2 === 0 ? 'DrawColor' : '+5',
          };
        }
        const dc = DARK_COLORS[idx % 4];
        const dv = card.value === 'Flip' ? 'Flip' : card.value === '+2' ? '+5' : card.value === 'Skip' ? 'SkipAll' : darkVals[idx % darkVals.length];
        return { ...card, backColor: dc, backValue: dv };
      })
    );
  }
  return shuffle(out);
}

function effectiveCard(card: UnoCardData, darkSide: boolean): { color: AnyColor; value: string } {
  if (darkSide && card.backColor && card.backValue) {
    return { color: card.backColor, value: card.backValue };
  }
  return { color: card.color, value: card.value };
}

/* ============================================================================
 * Classic Glossy UNO Box Card Visual (White Border + Slanted Oval + Ink Outline!)
 * ========================================================================== */
const UNO_WILD_OVAL_BG =
  'conic-gradient(from -15deg, #2563eb 0deg 90deg, #16a34a 90deg 180deg, #facc15 180deg 270deg, #ef4444 270deg 360deg)';

const UNO_TEXT_OUTLINE_LG =
  '-2.5px -2.5px 0 #111, 2.5px -2.5px 0 #111, -2.5px 2.5px 0 #111, 2.5px 2.5px 0 #111, 0 5px 0 rgba(0,0,0,0.45)';
const UNO_TEXT_OUTLINE_MD =
  '-2px -2px 0 #111, 2px -2px 0 #111, -2px 2px 0 #111, 2px 2px 0 #111, 0 3.5px 0 rgba(0,0,0,0.42)';
const UNO_TEXT_OUTLINE_SM =
  '-1.2px -1.2px 0 #111, 1.2px -1.2px 0 #111, -1.2px 1.2px 0 #111, 1.2px 1.2px 0 #111, 0 1.5px 0 rgba(0,0,0,0.45)';

const UnoCardFace: React.FC<{
  color: AnyColor;
  value: string;
  flexColor?: LightColor;
  flexEffect?: 'all+1' | 'skipAll' | 'pick+2';
  size?: 'sm' | 'md' | 'lg';
  playable?: boolean;
  dimmed?: boolean;
  hidden?: boolean;
  darkTheme?: boolean;
  onClick?: () => void;
  title?: string;
}> = ({
  color,
  value,
  flexColor,
  flexEffect,
  size = 'md',
  playable = false,
  dimmed = false,
  hidden = false,
  darkTheme = false,
  onClick,
  title,
}) => {
  const sizeCls =
    size === 'lg'
      ? 'w-[116px] h-[170px] rounded-[18px] p-[5px]'
      : size === 'sm'
      ? 'w-[58px] h-[86px] rounded-[10px] p-[3px]'
      : 'w-[88px] h-[130px] rounded-[14px] p-[4px]';

  if (hidden) {
    return (
      <button
        type="button"
        onClick={onClick}
        title={title}
        className={`${sizeCls} ${
          darkTheme
            ? 'bg-gradient-to-b from-fuchsia-100 to-fuchsia-200'
            : 'bg-gradient-to-b from-white to-slate-100'
        } shadow-[0_8px_18px_rgba(0,0,0,0.55),0_2px_0_rgba(0,0,0,0.28)] flex items-center justify-center relative shrink-0 transition-transform duration-150 ${
          onClick ? 'cursor-pointer hover:-translate-y-1.5 hover:scale-[1.03]' : ''
        }`}
      >
        <div
          className={`w-full h-full rounded-[inherit] overflow-hidden relative flex items-center justify-center ${
            darkTheme
              ? 'bg-gradient-to-br from-[#3b0764] via-[#1e1b4b] to-[#090d16]'
              : 'bg-gradient-to-br from-[#1f2937] via-[#0f172a] to-[#020617]'
          }`}
        >
          <div
            className={`w-[86%] h-[68%] rounded-[999px] -rotate-[22deg] flex items-center justify-center shadow-[inset_0_2px_8px_rgba(0,0,0,0.45)] border-2 ${
              darkTheme
                ? 'bg-gradient-to-br from-fuchsia-500 to-purple-800 border-fuchsia-200'
                : 'bg-gradient-to-br from-[#ef4444] via-[#dc2626] to-[#991b1b] border-[#fde047]'
            }`}
          >
            <span
              style={{
                textShadow:
                  size === 'lg' ? UNO_TEXT_OUTLINE_LG : size === 'sm' ? UNO_TEXT_OUTLINE_SM : UNO_TEXT_OUTLINE_MD,
              }}
              className={`${
                size === 'lg' ? 'text-3xl' : size === 'sm' ? 'text-sm' : 'text-xl'
              } font-black tracking-tighter italic text-[#fde047] rotate-[12deg]`}
            >
              {darkTheme ? 'FLIP' : 'UNO'}
            </span>
          </div>
          {/* Gloss sheen */}
          <div className="absolute inset-x-0 top-0 h-[40%] bg-gradient-to-b from-white/20 to-transparent pointer-events-none" />
        </div>
      </button>
    );
  }

  const st = COLOR_STYLE[color];
  const d = displayValue(value);
  const cornerText = d.main.length > 2 ? d.main.slice(0, 3) : d.main;
  const fxTag =
    flexEffect === 'all+1' ? '全員+1' : flexEffect === 'skipAll' ? '全Skip' : flexEffect === 'pick+2' ? '指名+2' : null;
  const isWild = color === 'W';

  const isClickable = Boolean(onClick);
  const Component = isClickable ? 'button' : 'div';
  const outlineStyle =
    size === 'lg' ? UNO_TEXT_OUTLINE_LG : size === 'sm' ? UNO_TEXT_OUTLINE_SM : UNO_TEXT_OUTLINE_MD;
  const centerColorCls = isWild
    ? 'text-white'
    : color === 'Y'
    ? 'text-[#facc15]'
    : color === 'R'
    ? 'text-[#ef4444]'
    : color === 'G'
    ? 'text-[#22c55e]'
    : color === 'B'
    ? 'text-[#2563eb]'
    : st.text;

  return (
    <Component
      type={isClickable ? 'button' : undefined}
      onClick={onClick}
      disabled={isClickable && dimmed && !playable}
      title={title}
      className={`${sizeCls} bg-gradient-to-b from-white via-[#fafafa] to-[#e5e7eb] relative shrink-0 select-none flex items-center justify-center transition-all duration-150 ${
        playable
          ? 'ring-[3px] ring-[#fde047] shadow-[0_14px_26px_rgba(0,0,0,0.6),0_0_22px_rgba(253,224,71,0.55)] cursor-pointer hover:-translate-y-4 hover:scale-[1.07] hover:z-30 z-10'
          : dimmed
          ? 'brightness-[0.76] saturate-[0.78] shadow-[0_6px_12px_rgba(0,0,0,0.4)] cursor-not-allowed'
          : 'shadow-[0_10px_22px_rgba(0,0,0,0.55),0_2px_0_rgba(0,0,0,0.25)]'
      }`}
    >
      {/* Inner colored card body */}
      <div
        className={`w-full h-full rounded-[inherit] overflow-hidden relative flex items-center justify-center ${
          isWild ? 'bg-gradient-to-br from-[#18181b] via-[#09090b] to-[#000000]' : `bg-gradient-to-br ${st.face}`
        }`}
      >
        {/* Dual-color corner stripe for FLEX cards */}
        {flexColor && (
          <div
            className={`absolute top-0 right-0 w-1/2 h-1/2 ${COLOR_STYLE[flexColor].bg} origin-top-right`}
            style={{ clipPath: 'polygon(100% 0, 0 0, 100% 100%)' }}
          />
        )}

        {/* Classic slanted oval inner ring */}
        {isWild ? (
          <div
            className="absolute w-[90%] h-[78%] rounded-[999px] -rotate-[22deg] border-[3px] border-white shadow-[0_4px_12px_rgba(0,0,0,0.6),inset_0_2px_6px_rgba(255,255,255,0.25)] flex items-center justify-center"
            style={{ background: UNO_WILD_OVAL_BG }}
          >
            {value !== 'Wild' && (
              <div className="rotate-[22deg] flex flex-col items-center justify-center leading-none">
                <span
                  style={{ textShadow: outlineStyle }}
                  className={`font-black italic text-white ${
                    size === 'lg'
                      ? d.main.length >= 3
                        ? 'text-2xl'
                        : 'text-5xl'
                      : size === 'sm'
                      ? 'text-xs'
                      : d.main.length >= 3
                      ? 'text-lg'
                      : 'text-3xl'
                  }`}
                >
                  {d.main}
                </span>
                {d.sub && size !== 'sm' && (
                  <span
                    style={{ textShadow: UNO_TEXT_OUTLINE_SM }}
                    className={`font-black tracking-wider mt-0.5 text-white ${
                      size === 'lg' ? 'text-xs' : 'text-[9px]'
                    }`}
                  >
                    {d.sub}
                  </span>
                )}
              </div>
            )}
          </div>
        ) : (
          <div className="absolute w-[90%] h-[76%] rounded-[999px] -rotate-[22deg] bg-white shadow-[inset_0_3px_8px_rgba(0,0,0,0.22),0_2px_6px_rgba(0,0,0,0.25)] flex items-center justify-center">
            <div className="rotate-[22deg] flex flex-col items-center justify-center leading-none">
              <span
                style={{ textShadow: outlineStyle }}
                className={`font-black italic tracking-tight ${centerColorCls} ${
                  size === 'lg'
                    ? d.main.length >= 3
                      ? 'text-3xl'
                      : 'text-6xl'
                    : size === 'sm'
                    ? d.main.length >= 3
                      ? 'text-xs'
                      : 'text-xl'
                    : d.main.length >= 3
                    ? 'text-xl'
                    : 'text-4xl'
                }`}
              >
                {d.main}
              </span>
              {d.sub && size !== 'sm' && (
                <span
                  className={`font-black tracking-wider mt-0.5 ${st.text} ${
                    size === 'lg' ? 'text-[11px]' : 'text-[9px]'
                  }`}
                >
                  {d.sub}
                </span>
              )}
            </div>
          </div>
        )}

        {/* Top-Left Corner (Mini 4-color oval for Wild just like the real Mattel card!) */}
        {isWild ? (
          <div
            className={`absolute top-1 left-1 rounded-[999px] -rotate-[22deg] border border-white shadow ${
              size === 'lg' ? 'w-5 h-7' : size === 'sm' ? 'w-3 h-4' : 'w-4 h-5'
            }`}
            style={{ background: UNO_WILD_OVAL_BG }}
          />
        ) : (
          <span
            style={{ textShadow: UNO_TEXT_OUTLINE_SM }}
            className={`absolute top-0.5 left-1.5 font-black italic leading-none text-white ${
              size === 'lg' ? 'text-lg' : size === 'sm' ? 'text-[10px]' : 'text-sm'
            }`}
          >
            {cornerText}
          </span>
        )}

        {/* Bottom-Right Corner */}
        {isWild ? (
          <div
            className={`absolute bottom-1 right-1 rounded-[999px] -rotate-[22deg] border border-white shadow ${
              size === 'lg' ? 'w-5 h-7' : size === 'sm' ? 'w-3 h-4' : 'w-4 h-5'
            }`}
            style={{ background: UNO_WILD_OVAL_BG }}
          />
        ) : (
          <span
            style={{ textShadow: UNO_TEXT_OUTLINE_SM }}
            className={`absolute bottom-0.5 right-1.5 font-black italic leading-none rotate-180 text-white ${
              size === 'lg' ? 'text-lg' : size === 'sm' ? 'text-[10px]' : 'text-sm'
            }`}
          >
            {cornerText}
          </span>
        )}

        {/* Subtle glossy highlight */}
        <div className="absolute inset-x-0 top-0 h-[38%] bg-gradient-to-b from-white/25 to-transparent pointer-events-none" />

        {/* FLEX power tag */}
        {fxTag && size !== 'sm' && (
          <span className="absolute bottom-1 left-1 px-1 rounded bg-black/80 text-emerald-300 text-[9px] font-black leading-tight z-10">
            {fxTag}
          </span>
        )}
      </div>
    </Component>
  );
};

/* ============================================================================
 * 8. UNO Stacko (ジェンガ風バランス積み上げタワー)
 * ========================================================================== */
interface StackoBlock {
  id: string;
  color: LightColor | 'W';
  value: string;
  removed: boolean;
}

function makeStackoTower(): StackoBlock[][] {
  const vals = ['1', '2', '3', '4', '5', 'Skip', 'Rev', '+2'];
  const layers: StackoBlock[][] = [];
  for (let l = 0; l < 11; l++) {
    const row: StackoBlock[] = [];
    for (let i = 0; i < 3; i++) {
      const isWild = Math.random() < 0.1;
      row.push({
        id: nextId(),
        color: isWild ? 'W' : LIGHT_COLORS[(l * 3 + i + Math.floor(Math.random() * 4)) % 4],
        value: isWild ? 'Wild' : vals[(l + i * 2) % vals.length],
        removed: false,
      });
    }
    layers.push(row);
  }
  return layers;
}

const UnoStackoGame: React.FC = () => {
  const [layers, setLayers] = useState<StackoBlock[][]>(makeStackoTower);
  const [turn, setTurn] = useState<'player' | 'bot'>('player');
  const [topColor, setTopColor] = useState<LightColor>('R');
  const [topValue, setTopValue] = useState<string>('1');
  const [instability, setInstability] = useState(0); // 0 - 100
  const [pendingWild, setPendingWild] = useState<boolean>(false);
  const [loser, setLoser] = useState<'player' | 'bot' | null>(null);
  const [msg, setMsg] = useState('同じ色か数字・記号のブロックをタワーから1本抜いて上に積もう！');
  const [topStack, setTopStack] = useState<StackoBlock[]>([]);

  const reset = () => {
    setLayers(makeStackoTower());
    setTopStack([]);
    setTurn('player');
    setTopColor('R');
    setTopValue('1');
    setInstability(0);
    setPendingWild(false);
    setLoser(null);
    setMsg('タワー開始！崩さないように同じ色・数字のブロックを抜こう！');
  };

  const canPull = (b: StackoBlock, li: number) => {
    if (b.removed || loser) return false;
    if (li === layers.length - 1) return false; // top layer cannot be pulled
    return b.color === 'W' || b.color === topColor || b.value === topValue;
  };

  const pullBlock = (who: 'player' | 'bot', li: number, bi: number, chosenColor?: LightColor) => {
    const b = layers[li][bi];
    const rowRemaining = layers[li].filter((x, idx) => idx !== bi && !x.removed).length;
    // Instability rises faster when leaving only 1 block or pulling near the base
    const baseRisk = (layers.length - li) * 0.9;
    const singleRisk = rowRemaining === 1 ? 14 : rowRemaining === 0 ? 100 : 5;
    const roll = Math.random() * 8;
    const nextInst = Math.min(100, Math.round(instability + baseRisk + singleRisk + roll));

    const nextLayers = layers.map((row, r) =>
      r === li ? row.map((item, c) => (c === bi ? { ...item, removed: true } : item)) : row
    );
    setLayers(nextLayers);
    setTopStack((prev) => [b, ...prev].slice(0, 6));
    setInstability(nextInst);

    if (rowRemaining === 0 || nextInst >= 100) {
      setLoser(who);
      playGameSound('boom');
      setMsg(
        who === 'player'
          ? '💥 タワー崩壊！あなたの負け…！'
          : '🎉 BOTがタワーを倒しました！あなたの勝利！'
      );
      return;
    }

    const nextCol = b.color === 'W' ? chosenColor || 'B' : b.color;
    setTopColor(nextCol);
    setTopValue(b.value);
    playGameSound('place');

    if (b.value === 'Skip' || b.value === 'Rev') {
      setMsg(`${who === 'player' ? 'あなた' : 'BOT'}が ${b.value}！もう一度手番！`);
      return;
    }
    if (b.value === '+2') {
      setInstability((v) => Math.min(99, v + 8));
      setMsg(`${who === 'player' ? 'あなた' : 'BOT'}が +2！タワーの揺れが急上昇！`);
    } else {
      setMsg(
        `${who === 'player' ? 'あなた' : 'BOT'}が ${COLOR_STYLE[nextCol].label}の${b.value} を積み上げました（不安定度 ${nextInst}%）`
      );
    }
    setTurn(who === 'player' ? 'bot' : 'player');
  };

  useEffect(() => {
    if (turn !== 'bot' || loser) return;
    const timer = window.setTimeout(() => {
      const candidates: Array<{ li: number; bi: number; risk: number }> = [];
      layers.forEach((row, li) => {
        if (li === layers.length - 1) return;
        const left = row.filter((x) => !x.removed).length;
        row.forEach((b, bi) => {
          if (canPull(b, li)) {
            candidates.push({ li, bi, risk: (left <= 2 ? 40 : 0) + (layers.length - li) });
          }
        });
      });
      if (candidates.length === 0) {
        setLoser('bot');
        setMsg('BOTが抜けるブロックなし！あなたの勝利！');
        return;
      }
      candidates.sort((a, b) => a.risk - b.risk);
      const pick = candidates[0];
      pullBlock('bot', pick.li, pick.bi, LIGHT_COLORS[Math.floor(Math.random() * 4)]);
    }, 650);
    return () => window.clearTimeout(timer);
  }, [turn, loser, layers, topColor, topValue]);

  return (
    <div className="w-full max-w-4xl space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-[#111927] border border-white/12 p-4">
        <div className="flex flex-wrap items-center gap-3 text-sm font-bold">
          <span
            className={`px-3 py-1.5 rounded-xl border ${
              turn === 'player' && !loser
                ? 'bg-sky-500/25 border-sky-400 text-sky-100'
                : 'bg-white/6 border-white/15 text-slate-300'
            }`}
          >
            {loser
              ? loser === 'player'
                ? '💥 敗北（崩壊）'
                : '🏆 あなたの勝利！'
              : turn === 'player'
              ? 'あなたの番'
              : 'BOT 思考中…'}
          </span>
          <span className="inline-flex items-center gap-2 text-slate-200">
            <span>対象:</span>
            <span className={`px-3 py-1 rounded-lg font-black text-white ${COLOR_STYLE[topColor].bg}`}>
              {COLOR_STYLE[topColor].label} / {topValue}
            </span>
          </span>
        </div>
        <button
          type="button"
          onClick={reset}
          className="h-9 px-3.5 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-bold text-white inline-flex items-center gap-1.5"
        >
          <RotateCcw className="w-3.5 h-3.5" /> タワーを組み直す
        </button>
      </div>

      {/* Sway / Instability gauge */}
      <div className="rounded-xl bg-[#0b1220] border border-white/10 p-3 space-y-1.5">
        <div className="flex items-center justify-between text-xs font-bold">
          <span className="text-amber-200 flex items-center gap-1.5">
            <AlertTriangle className="w-3.5 h-3.5" /> タワーの不安定度（100%で崩壊）
          </span>
          <span className={instability >= 70 ? 'text-rose-400' : 'text-emerald-300'}>{instability}%</span>
        </div>
        <div className="h-3 rounded-full bg-white/10 overflow-hidden">
          <div
            className={`h-full transition-all duration-300 ${
              instability >= 75
                ? 'bg-gradient-to-r from-orange-500 to-rose-600'
                : instability >= 45
                ? 'bg-gradient-to-r from-yellow-400 to-orange-500'
                : 'bg-gradient-to-r from-emerald-400 to-sky-400'
            }`}
            style={{ width: `${instability}%` }}
          />
        </div>
      </div>

      <div className="text-sm font-semibold text-amber-100 bg-white/5 border border-white/10 rounded-xl px-4 py-2.5 text-center">
        {msg}
      </div>

      {pendingWild && (
        <div className="flex flex-wrap items-center justify-center gap-2 p-3 rounded-xl bg-[#101829] border border-amber-400/50">
          <span className="text-sm font-bold text-white">次の色を選択:</span>
          {LIGHT_COLORS.map((col) => (
            <button
              key={col}
              type="button"
              onClick={() => {
                setTopColor(col);
                setPendingWild(false);
                setTurn('bot');
              }}
              className={`h-10 px-5 rounded-xl border-2 border-white font-black text-sm ${COLOR_STYLE[col].bg} ${
                col === 'Y' ? 'text-stone-900' : 'text-white'
              }`}
            >
              {COLOR_STYLE[col].label}
            </button>
          ))}
        </div>
      )}

      {/* Tower + Pulled top stack */}
      <div className="grid grid-cols-1 lg:grid-cols-[1fr_220px] gap-4 items-start">
        <div className="rounded-2xl bg-gradient-to-b from-[#172033] to-[#0b101b] border-2 border-white/12 p-5 flex flex-col-reverse items-center gap-1.5">
          {layers.map((row, li) => (
            <div key={li} className="flex items-center gap-2 w-full max-w-md justify-center">
              <span className="text-[11px] font-mono text-slate-400 w-6 text-right">{li + 1}</span>
              <div className="grid grid-cols-3 gap-1.5 flex-1">
                {row.map((block, bi) => {
                  if (block.removed) {
                    return <div key={block.id} className="h-10 rounded-lg border border-dashed border-white/15 bg-black/20" />;
                  }
                  const ok = turn === 'player' && !pendingWild && canPull(block, li);
                  const st = COLOR_STYLE[block.color];
                  return (
                    <button
                      key={block.id}
                      type="button"
                      disabled={!ok}
                      onClick={() => {
                        if (block.color === 'W') {
                          pullBlock('player', li, bi, 'B');
                          if (!loser) setPendingWild(true);
                        } else {
                          pullBlock('player', li, bi);
                        }
                      }}
                      className={`h-10 rounded-lg border-2 font-black text-sm tracking-tight transition-all shadow ${
                        st.bg
                      } ${
                        block.color === 'Y' ? 'text-stone-950' : 'text-white'
                      } ${
                        ok
                          ? 'border-amber-200 ring-2 ring-amber-300/70 hover:scale-105 hover:-translate-y-0.5 cursor-pointer'
                          : 'border-white/30 brightness-[0.72] cursor-not-allowed'
                      }`}
                    >
                      {block.value}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>

        <div className="rounded-2xl bg-[#101826] border border-white/12 p-4 space-y-2.5">
          <div className="text-xs font-bold text-slate-300 flex items-center gap-1.5">
            <Layers className="w-4 h-4 text-amber-300" /> 上に積んだブロック
          </div>
          {topStack.length === 0 ? (
            <div className="text-xs text-slate-500">まだありません</div>
          ) : (
            <div className="space-y-1.5">
              {topStack.map((b, i) => (
                <div
                  key={`${b.id}-${i}`}
                  className={`h-9 rounded-lg border border-white/40 flex items-center justify-center text-xs font-black ${
                    COLOR_STYLE[b.color].bg
                  } ${b.color === 'Y' ? 'text-stone-950' : 'text-white'}`}
                >
                  {COLOR_STYLE[b.color].label} · {b.value}
                </div>
              ))}
            </div>
          )}
          <p className="text-[11px] text-slate-400 pt-2 border-t border-white/10 leading-relaxed">
            光っているブロックが抜けます。下の段や残り1本の段から抜くと一気に不安定度が上がります。
          </p>
        </div>
      </div>
    </div>
  );
};

/* ============================================================================
 * Main UNO Suite Component (All 8 Variants)
 * ========================================================================== */
interface UnoSuiteGameProps {
  initialVariant?: UnoVariant;
  activeSkin?: SkinEntry | null;
  playerName?: string;
  mcTheme?: boolean;
}

export const UnoSuiteGame: React.FC<UnoSuiteGameProps> = ({
  initialVariant = 'classic',
  activeSkin,
  playerName,
  mcTheme = false,
}) => {
  const [variant, setVariant] = useState<UnoVariant>(initialVariant);
  const [playerCount, setPlayerCount] = useState<number>(4); // 2..6
  const [teamCount, setTeamCount] = useState<2 | 4>(2); // for teams mode
  const [deck, setDeck] = useState<UnoCardData[]>([]);
  const [seats, setSeats] = useState<UnoSeat[]>([]);
  const [topCard, setTopCard] = useState<UnoCardData | null>(null);
  const [activeColor, setActiveColor] = useState<AnyColor>('R');
  const [activeValue, setActiveValue] = useState<string>('1');
  const [turnIdx, setTurnIdx] = useState(0);
  const [direction, setDirection] = useState<1 | -1>(1);
  const [darkSide, setDarkSide] = useState(false);
  const [pendingDraw, setPendingDraw] = useState(0); // stackable draw for No Mercy
  const [pendingWild, setPendingWild] = useState<{
    card: UnoCardData;
    useFlex: boolean;
  } | null>(null);
  const [pendingFlexChoice, setPendingFlexChoice] = useState<UnoCardData | null>(null);
  const [pendingSwap, setPendingSwap] = useState<UnoCardData | null>(null);
  const [pendingLiarCard, setPendingLiarCard] = useState<UnoCardData | null>(null);
  const [liarClaim, setLiarClaim] = useState<{
    bySeat: number;
    card: UnoCardData;
    claimedColor: LightColor;
    claimedValue: string;
    canCall: boolean;
  } | null>(null);
  const [winnerText, setWinnerText] = useState<string | null>(null);
  const [msg, setMsg] = useState('');
  const [showRule, setShowRule] = useState(true);
  const [isShuffling, setIsShuffling] = useState(false);
  const [slamKey, setSlamKey] = useState(0);
  const [tilt3d, setTilt3d] = useState(false);
  const [skinMood, setSkinMood] = useState<SkinMood>('idle');

  const meta = useMemo(() => UNO_VARIANTS.find((v) => v.id === variant)!, [variant]);

  const effectiveTotalSeats = variant === 'teams' ? (teamCount === 4 ? 4 : 4) : playerCount;

  const dealNew = (nextVariant = variant, nextCount = playerCount, nextTeams = teamCount) => {
    const count = nextVariant === 'teams' ? 4 : Math.max(2, Math.min(6, nextCount));
    const d = buildDeck(nextVariant);
    const botNames = ['BOT アリス', 'BOT レン', 'BOT ミナ', 'BOT カイ', 'BOT ユイ'];
    const newSeats: UnoSeat[] = [];
    for (let i = 0; i < count; i++) {
      const team =
        nextVariant === 'teams'
          ? nextTeams === 2
            ? i % 2 // 0=Blue(you+BOT2), 1=Red(BOT1+BOT3)
            : i // 4-team indicator (solo-team slots for clarity)
          : i;
      newSeats.push({
        id: i,
        name: i === 0 ? 'あなた' : botNames[(i - 1) % botNames.length],
        isHuman: i === 0,
        team,
        hand: d.splice(0, 7),
        eliminated: false,
        finished: false,
        saidUno: false,
        flexReady: true,
      });
    }
    let firstIdx = d.findIndex((c) => c.color !== 'W' && ['0','1','2','3','4','5','6','7','8','9'].includes(c.value));
    if (firstIdx < 0) firstIdx = 0;
    const [first] = d.splice(firstIdx, 1);

    setDeck(d);
    setSeats(newSeats);
    setTopCard(first);
    setActiveColor(first.color === 'W' ? 'R' : first.color);
    setActiveValue(first.value);
    setTurnIdx(0);
    setDirection(1);
    setDarkSide(false);
    setPendingDraw(0);
    setPendingWild(null);
    setPendingFlexChoice(null);
    setPendingSwap(null);
    setPendingLiarCard(null);
    setLiarClaim(null);
    setWinnerText(null);
    setSkinMood('shuffle');
    setIsShuffling(true);
    playGameSound('shuffle');
    window.setTimeout(() => {
      setIsShuffling(false);
      setSkinMood('deal');
      window.setTimeout(() => setSkinMood('idle'), 480);
    }, 1050);
    setMsg(
      nextVariant === 'liar'
        ? 'カードを選んで伏せて「宣言」しよう！ウソだと思ったらコールできます。'
        : '場と同じ色か数字（またはワイルド）を出してください！'
    );
  };

  useEffect(() => {
    if (variant !== 'stacko') dealNew(variant, playerCount, teamCount);
  }, [variant, playerCount, teamCount]);

  const drawFromDeck = (curDeck: UnoCardData[], n: number): [UnoCardData[], UnoCardData[]] => {
    let d = curDeck;
    if (d.length < n) {
      d = [...d, ...buildDeck(variant)];
    }
    const taken = d.slice(0, n);
    return [taken, d.slice(n)];
  };

  const nextActiveIdx = (fromIdx: number, dir: 1 | -1, step: number, seatList: UnoSeat[]) => {
    let cur = fromIdx;
    let moved = 0;
    let guard = 0;
    while (moved < step && guard < 40) {
      cur = (cur + dir + seatList.length) % seatList.length;
      if (!seatList[cur].eliminated && !seatList[cur].finished) moved++;
      guard++;
    }
    return cur;
  };

  const isPlayable = (card: UnoCardData, seat?: UnoSeat): boolean => {
    if (!topCard || winnerText || liarClaim) return false;
    if (variant === 'liar') return true; // Any card can be bluffed face-down!
    const eff = effectiveCard(card, darkSide);
    if (pendingDraw > 0 && variant === 'nomercy') {
      return eff.value === '+2' || eff.value === '+4' || eff.value === '+6' || eff.value === '+10' || eff.value === 'Rev+4';
    }
    if (variant === 'allwild' || eff.color === 'W') return true;
    if (eff.color === activeColor || eff.value === activeValue) return true;
    if (variant === 'flex' && seat?.flexReady && card.flexColor === activeColor) return true;
    return false;
  };

  const checkEndConditions = (seatList: UnoSeat[], actorIdx: number): string | null => {
    const actor = seatList[actorIdx];
    const alive = seatList.filter((s) => !s.eliminated);
    if (variant === 'nomercy' && alive.length === 1) {
      return `${alive[0].name} が最後まで生き残り勝利！`;
    }
    if (actor.hand.length === 0) {
      if (variant === 'teams' && teamCount === 2) {
        return `🏆 ${TEAM_COLORS[actor.team].name}の勝利！（${actor.name}が上がり！）`;
      }
      return `🏆 ${actor.name} の勝利！`;
    }
    return null;
  };

  const applyPlay = (
    seatIdx: number,
    card: UnoCardData,
    opts?: {
      chosenColor?: AnyColor;
      useFlex?: boolean;
      swapTargetIdx?: number;
      claimedColor?: LightColor;
      claimedValue?: string;
    }
  ) => {
    let nextDeck = [...deck];
    const nextSeats = seats.map((s) => ({ ...s, hand: [...s.hand] }));
    const actor = nextSeats[seatIdx];
    actor.hand = actor.hand.filter((c) => c.id !== card.id);
    if (actor.hand.length > 1) actor.saidUno = false;

    const eff = effectiveCard(card, darkSide);

    // Liar UNO bluff flow
    if (variant === 'liar') {
      const cCol = opts?.claimedColor || (eff.color === 'W' ? 'R' : (eff.color as LightColor));
      const cVal = opts?.claimedValue || eff.value;
      setTopCard(card);
    setSlamKey((k) => k + 1);
    setSkinMood('deal');
    window.setTimeout(() => setSkinMood((m) => (m === 'win' || m === 'lose' ? m : 'idle')), 420);
      setSlamKey((k) => k + 1);
      setSkinMood('deal');
      window.setTimeout(() => setSkinMood((m) => (m === 'win' || m === 'lose' ? m : 'idle')), 420);
      setActiveColor(cCol);
      setActiveValue(cVal);
      setSeats(nextSeats);
      setPendingLiarCard(null);
      setLiarClaim({
        bySeat: seatIdx,
        card,
        claimedColor: cCol,
        claimedValue: cVal,
        canCall: seatIdx !== 0,
      });
      playGameSound('flip');
      setMsg(
        `${actor.name} がカードを伏せて「${COLOR_STYLE[cCol].label} の ${cVal}」と宣言！`
      );
      if (seatIdx === 0) {
        // Let a random BOT decide whether to challenge the human's play
        const isActuallyTrue =
          card.color === 'W' || (card.color === cCol && card.value === cVal);
        const challengeChance = isActuallyTrue ? 0.16 : 0.42;
        window.setTimeout(() => {
          if (Math.random() < challengeChance) {
            const challenger = nextActiveIdx(0, 1, 1, nextSeats);
            resolveLiarCall(challenger, 0, card, cCol, cVal, nextSeats, nextDeck);
          } else {
            setLiarClaim(null);
            const win = checkEndConditions(nextSeats, 0);
            if (win) {
              setWinnerText(win);
              playGameSound('win');
            } else {
              setTurnIdx(nextActiveIdx(0, direction, 1, nextSeats));
            }
          }
        }, 700);
      }
      return;
    }

    // Normal / Flip / AllWild / Flex / Teams / NoMercy
    let nextDark = darkSide;
    let nextDir = direction;
    let nextColor: AnyColor =
      eff.color === 'W' ? opts?.chosenColor || (darkSide ? 'P' : 'R') : eff.color;
    let nextVal = eff.value;
    let step = 1;
    let nextPendingDraw = pendingDraw;
    let note = `${actor.name} が ${COLOR_STYLE[nextColor].label} の ${displayValue(nextVal).main}`;

    if (eff.value === 'Rev' || eff.value === 'Rev+4') {
      nextDir = (direction === 1 ? -1 : 1) as 1 | -1;
      if (nextSeats.filter((s) => !s.eliminated).length === 2) step = 2;
      note = `${actor.name} がリバース！順番が反転`;
    }
    if (eff.value === 'Skip') {
      step = 2;
      note = `${actor.name} がスキップ！1人休み`;
    } else if (eff.value === 'Skip2') {
      step = 3;
      note = `${actor.name} がスキップ×2！2人休み`;
    } else if (eff.value === 'SkipAll') {
      step = 0; // play again!
      note = `${actor.name} が全員スキップ！もう1回手番！`;
    } else if (eff.value === 'Flip') {
      nextDark = !darkSide;
      const flippedFace = effectiveCard(card, nextDark);
      nextColor = flippedFace.color === 'W' ? (nextDark ? 'P' : 'R') : flippedFace.color;
      nextVal = flippedFace.value;
      playGameSound('flip');
      note = nextDark
        ? `⇅ フリップ！全員ダークサイドへ反転！(+5 / 全員Skip解禁)`
        : `⇅ フリップ！ライトサイドへ戻りました！`;
    } else if (eff.value === 'Swap') {
      const targetIdx =
        typeof opts?.swapTargetIdx === 'number'
          ? opts.swapTargetIdx
          : nextActiveIdx(seatIdx, nextDir, 1, nextSeats);
      const tmp = nextSeats[seatIdx].hand;
      nextSeats[seatIdx].hand = nextSeats[targetIdx].hand;
      nextSeats[targetIdx].hand = tmp;
      note = `⇆ ${actor.name} が ${nextSeats[targetIdx].name} と手札を丸ごと交換！`;
    }

    // Flex power card trigger
    if (variant === 'flex' && opts?.useFlex && card.flexEffect) {
      actor.flexReady = false;
      if (card.flexColor) nextColor = card.flexColor;
      if (card.flexEffect === 'all+1') {
        nextSeats.forEach((s, idx) => {
          if (idx !== seatIdx && !s.eliminated) {
            const [t, d] = drawFromDeck(nextDeck, 1);
            nextDeck = d;
            s.hand.push(...t);
          }
        });
        note = `⚡ フレックス発動！自分以外の全員に +1 ドロー！`;
      } else if (card.flexEffect === 'skipAll') {
        step = 0;
        note = `⚡ フレックス発動！全員スキップでもう1回！`;
      } else if (card.flexEffect === 'pick+2') {
        const tgt = nextActiveIdx(seatIdx, nextDir, 1, nextSeats);
        const [t, d] = drawFromDeck(nextDeck, 2);
        nextDeck = d;
        nextSeats[tgt].hand.push(...t);
        note = `⚡ フレックス発動！${nextSeats[tgt].name} に +2 ドロー！`;
      }
    } else if (variant === 'flex' && !actor.flexReady && eff.value === 'Flip') {
      actor.flexReady = true;
    }

    // Recharge flex slowly on non-flex plays
    if (variant === 'flex' && !opts?.useFlex && Math.random() < 0.45) {
      actor.flexReady = true;
    }

    // Draw cards
    const drawAmt =
      eff.value === '+2'
        ? 2
        : eff.value === '+4' || eff.value === 'Rev+4'
        ? 4
        : eff.value === '+5'
        ? 5
        : eff.value === '+6'
        ? 6
        : eff.value === '+10'
        ? 10
        : eff.value === 'DrawColor'
        ? 3
        : 0;

    if (drawAmt > 0) {
      if (variant === 'nomercy') {
        nextPendingDraw += drawAmt;
        note = `🔥 ${actor.name} が ${eff.value}！（累計 +${nextPendingDraw} 枚スタック中！）`;
        playGameSound('boom');
      } else {
        const targetIdx = nextActiveIdx(seatIdx, nextDir, 1, nextSeats);
        const [taken, d] = drawFromDeck(nextDeck, drawAmt);
        nextDeck = d;
        nextSeats[targetIdx].hand.push(...taken);
        note = `${actor.name} が ${nextSeats[targetIdx].name} に +${drawAmt} ドロー！`;
        playGameSound('capture');
      }
    } else {
      playGameSound('cardSnap');
    }

    // No Mercy special: 0 passes all hands, 7 swaps hands
    if (variant === 'nomercy') {
      if (eff.value === '0') {
        const aliveIdxs = nextSeats.map((s, i) => (s.eliminated ? -1 : i)).filter((i) => i >= 0);
        const snapshot = aliveIdxs.map((i) => nextSeats[i].hand);
        aliveIdxs.forEach((seatI, pos) => {
          const fromPos = (pos - nextDir + aliveIdxs.length) % aliveIdxs.length;
          nextSeats[seatI].hand = snapshot[fromPos];
        });
        note = `🌀 0パス発動！全員の手札が隣のプレイヤーへ回転！`;
      } else if (eff.value === '7') {
        const tgt =
          typeof opts?.swapTargetIdx === 'number'
            ? opts.swapTargetIdx
            : nextActiveIdx(seatIdx, nextDir, 1, nextSeats);
        const tmp = nextSeats[seatIdx].hand;
        nextSeats[seatIdx].hand = nextSeats[tgt].hand;
        nextSeats[tgt].hand = tmp;
        note = `⇆ 7スワップ！${actor.name} と ${nextSeats[tgt].name} の手札が交換！`;
      }
      // Eliminate anyone >= 25 cards
      nextSeats.forEach((s) => {
        if (!s.eliminated && s.hand.length >= 25) {
          s.eliminated = true;
          note += ` ｜ 💀 ${s.name} は25枚到達で脱落！`;
        }
      });
    }

    setDeck(nextDeck);
    setSeats(nextSeats);
    setTopCard(card);
    setActiveColor(nextColor);
    setActiveValue(nextVal);
    setDirection(nextDir);
    setDarkSide(nextDark);
    setPendingDraw(nextPendingDraw);

    if (actor.hand.length === 1 && actor.isHuman && !actor.saidUno) {
      note += ' ｜ UNO!（残り1枚！）';
    }
    setMsg(note);

    const win = checkEndConditions(nextSeats, seatIdx);
    if (win) {
      setWinnerText(win);
      playGameSound(actor.isHuman ? 'win' : 'lose');
      return;
    }

    const nxt = step === 0 ? seatIdx : nextActiveIdx(seatIdx, nextDir, step, nextSeats);
    setTurnIdx(nxt);
  };

  const resolveLiarCall = (
    challengerIdx: number,
    accusedIdx: number,
    card: UnoCardData,
    claimedColor: LightColor,
    claimedValue: string,
    curSeats = seats,
    curDeck = deck
  ) => {
    const nextSeats = curSeats.map((s) => ({ ...s, hand: [...s.hand] }));
    const honest = card.color === 'W' || (card.color === claimedColor && card.value === claimedValue);
    const victimIdx = honest ? challengerIdx : accusedIdx;
    const [taken, d] = drawFromDeck(curDeck, 2);
    nextSeats[victimIdx].hand.push(...taken);
    setDeck(d);
    setSeats(nextSeats);
    setLiarClaim(null);
    playGameSound(honest ? 'click' : 'boom');
    setMsg(
      honest
        ? `✅ 本当でした！（${COLOR_STYLE[card.color].label}の${card.value}）→ 疑った ${nextSeats[challengerIdx].name} が+2ペナルティ！`
        : `🚨 ウソ発見！（本当は ${COLOR_STYLE[card.color].label}の${card.value}）→ ${nextSeats[accusedIdx].name} が+2ペナルティ！`
    );
    const win = checkEndConditions(nextSeats, accusedIdx);
    if (win) {
      setWinnerText(win);
      playGameSound('win');
      return;
    }
    setTurnIdx(nextActiveIdx(accusedIdx, direction, 1, nextSeats));
  };

  const handleDrawTurn = (seatIdx: number) => {
    if (winnerText || liarClaim) return;
    let nextDeck = [...deck];
    const nextSeats = seats.map((s) => ({ ...s, hand: [...s.hand] }));
    const actor = nextSeats[seatIdx];

    if (variant === 'nomercy' && pendingDraw > 0) {
      const [taken, d] = drawFromDeck(nextDeck, pendingDraw);
      nextDeck = d;
      actor.hand.push(...taken);
      if (actor.hand.length >= 25) actor.eliminated = true;
      setDeck(nextDeck);
      setSeats(nextSeats);
      setPendingDraw(0);
      playGameSound('boom');
      setMsg(
        actor.eliminated
          ? `💀 ${actor.name} が累計 +${pendingDraw} 枚を引いて25枚超えで脱落！`
          : `${actor.name} が累計 +${pendingDraw} 枚ドローしました！`
      );
      const win = checkEndConditions(nextSeats, seatIdx);
      if (win) {
        setWinnerText(win);
        return;
      }
      setTurnIdx(nextActiveIdx(seatIdx, direction, 1, nextSeats));
      return;
    }

    // No Mercy: draw until playable!
    if (variant === 'nomercy') {
      let drawn = 0;
      while (drawn < 12) {
        const [taken, d] = drawFromDeck(nextDeck, 1);
        nextDeck = d;
        actor.hand.push(...taken);
        drawn++;
        if (isPlayable(taken[0], actor)) break;
        if (actor.hand.length >= 25) {
          actor.eliminated = true;
          break;
        }
      }
      setDeck(nextDeck);
      setSeats(nextSeats);
    playGameSound('deal');
      setMsg(`${actor.name} は出せるまで ${drawn} 枚引きました${actor.eliminated ? '（💀25枚脱落！）' : ''}`);
      const alive = nextSeats.filter((s) => !s.eliminated);
      if (alive.length === 1) {
        setWinnerText(`${alive[0].name} の勝利！`);
        return;
      }
      if (actor.eliminated) setTurnIdx(nextActiveIdx(seatIdx, direction, 1, nextSeats));
      return;
    }

    const [taken, d] = drawFromDeck(nextDeck, 1);
    nextDeck = d;
    actor.hand.push(...taken);
    setDeck(nextDeck);
    setSeats(nextSeats);
    playGameSound('move');
    setMsg(`${actor.name} が山札から1枚引いてパス`);
    setTurnIdx(nextActiveIdx(seatIdx, direction, 1, nextSeats));
  };

  // BOT AI turn handler
  useEffect(() => {
    if (variant === 'stacko' || winnerText || liarClaim) return;
    const cur = seats[turnIdx];
    if (!cur || cur.isHuman || cur.eliminated) return;

    const timer = window.setTimeout(() => {
      if (variant === 'liar') {
        const card = cur.hand[Math.floor(Math.random() * cur.hand.length)];
        if (!card) return;
        const doBluff = Math.random() < 0.45;
        const cCol = doBluff
          ? LIGHT_COLORS[Math.floor(Math.random() * 4)]
          : card.color === 'W'
          ? 'R'
          : (card.color as LightColor);
        const cVal = doBluff
          ? ['1', '3', '5', '7', '9', 'Skip', '+2'][Math.floor(Math.random() * 7)]
          : card.value;
        applyPlay(turnIdx, card, { claimedColor: cCol, claimedValue: cVal });
        return;
      }

      const playable = cur.hand.filter((c) => isPlayable(c, cur));
      if (playable.length === 0) {
        handleDrawTurn(turnIdx);
        return;
      }
      const chosen = playable.sort((a, b) => {
        const ea = effectiveCard(a, darkSide);
        const eb = effectiveCard(b, darkSide);
        const score = (v: string) => (v.startsWith('+') ? 3 : v === 'Flip' ? 2 : v === 'Skip' ? 1 : 0);
        return score(eb.value) - score(ea.value);
      })[0];
      const palette = darkSide ? DARK_COLORS : LIGHT_COLORS;
      const counts: Record<string, number> = {};
      cur.hand.forEach((c) => {
        const ec = effectiveCard(c, darkSide);
        if (ec.color !== 'W') counts[ec.color] = (counts[ec.color] || 0) + 1;
      });
      const bestColor = (palette.sort((a, b) => (counts[b] || 0) - (counts[a] || 0))[0] ||
        palette[0]) as AnyColor;
      const swapTarget = seats.findIndex((s, i) => i !== turnIdx && !s.eliminated);
      applyPlay(turnIdx, chosen, {
        chosenColor: bestColor,
        useFlex: variant === 'flex' && cur.flexReady && Boolean(chosen.flexEffect),
        swapTargetIdx: swapTarget >= 0 ? swapTarget : 0,
      });
    }, 720);
    return () => window.clearTimeout(timer);
  }, [turnIdx, seats, winnerText, liarClaim, variant, darkSide, activeColor, activeValue, pendingDraw]);

  const human = seats[0];
  const colorPalette = darkSide ? DARK_COLORS : LIGHT_COLORS;
  const activeSeat = seats[turnIdx];

  return (
    <div className="w-full max-w-5xl space-y-4">
      {/* Variant Switcher */}
      <div className="rounded-2xl bg-[#0e1624] border border-white/12 p-2.5">
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-1.5">
          {UNO_VARIANTS.map((v) => {
            const active = variant === v.id;
            return (
              <button
                key={v.id}
                type="button"
                onClick={() => setVariant(v.id)}
                className={`px-2 py-2 rounded-xl border text-center transition-all ${
                  active
                    ? 'bg-white text-slate-950 border-white font-black shadow-lg'
                    : 'bg-white/5 hover:bg-white/10 border-white/10 text-slate-200 font-bold'
                }`}
              >
                <div className="text-xs leading-tight whitespace-nowrap">{v.short}</div>
                <div className={`text-[10px] mt-0.5 ${active ? 'text-slate-600' : 'text-slate-400'}`}>
                  {v.badge}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Variant Header & Controls */}
      <div
        className={`rounded-2xl border p-4 flex flex-wrap items-center justify-between gap-3 ${
          darkSide
            ? 'bg-gradient-to-r from-[#2e1065] via-[#1e1b4b] to-[#0f172a] border-fuchsia-400/50'
            : 'bg-[#111927] border-white/12'
        }`}
      >
        <div className="space-y-0.5">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-lg font-black text-white">{meta.name}</h2>
            <span className="text-xs font-bold text-amber-300">{meta.badge}</span>
            {darkSide && (
              <span className="px-2 py-0.5 rounded bg-fuchsia-500 text-white text-xs font-black inline-flex items-center gap-1">
                <FlipHorizontal2 className="w-3 h-3" /> DARK SIDE
              </span>
            )}
          </div>
          {showRule && <p className="text-xs text-slate-300">{meta.summary}</p>}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {variant !== 'teams' && variant !== 'stacko' && (
            <select
              value={playerCount}
              onChange={(e) => setPlayerCount(Number(e.target.value))}
              className="h-9 px-3 rounded-xl bg-black/40 border border-white/20 text-xs font-bold text-white"
            >
              {[2, 3, 4, 5, 6].map((n) => (
                <option key={n} value={n}>
                  {n}人対戦
                </option>
              ))}
            </select>
          )}
          {variant === 'teams' && (
            <select
              value={teamCount}
              onChange={(e) => setTeamCount(Number(e.target.value) as 2 | 4)}
              className="h-9 px-3 rounded-xl bg-black/40 border border-white/20 text-xs font-bold text-white"
            >
              <option value={2}>2チーム戦 (2vs2)</option>
              <option value={4}>4チーム戦 (個人4枠)</option>
            </select>
          )}
          <button
            type="button"
            onClick={() => setShowRule((r) => !r)}
            className="h-9 px-3 rounded-xl bg-white/8 hover:bg-white/15 border border-white/15 text-xs font-bold text-slate-200"
          >
            {showRule ? 'ルール隠す' : 'ルール表示'}
          </button>
          {variant !== 'stacko' && (
            <button
              type="button"
              onClick={() => dealNew()}
              className="h-9 px-3.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-stone-950 text-xs font-black inline-flex items-center gap-1.5"
            >
              <RotateCcw className="w-3.5 h-3.5" /> 配り直す
            </button>
          )}
          <button
            type="button"
            onClick={() => setTilt3d((v) => !v)}
            className={`h-9 px-3 rounded-xl border text-xs font-bold inline-flex items-center gap-1 ${
              tilt3d
                ? 'bg-sky-500/20 border-sky-400/50 text-sky-100'
                : 'bg-white/8 border-white/15 text-slate-300'
            }`}
          >
            <Box className="w-3.5 h-3.5" />
            <span>{tilt3d ? '立体3D' : '平面'}</span>
          </button>
        </div>
      </div>

      {/* Stacko Mode renders its dedicated interactive tower */}
      {variant === 'stacko' ? (
        <UnoStackoGame />
      ) : (
        <div className="frost-3d-stage">
        <div
          className={`relative p-4 sm:p-6 space-y-5 transition-all duration-300 ${
            tilt3d ? 'frost-3d-board-tilt' : 'frost-3d-board-flat'
          } ${
            mcTheme
              ? 'rounded-none border-[6px] border-[#3d2511] shadow-[0_18px_0_#3d2511,0_28px_55px_rgba(0,0,0,0.7),inset_3px_3px_0_rgba(255,255,255,0.2),inset_-4px_-4px_0_rgba(0,0,0,0.45)]'
              : `rounded-[30px] border-[5px] shadow-[0_24px_55px_rgba(0,0,0,0.65),inset_0_2px_28px_rgba(255,255,255,0.12)] ${
                  darkSide ? 'border-[#581c87]' : 'border-[#5c3d24]'
                }`
          }`}
          style={{
            background: mcTheme
              ? darkSide
                ? 'repeating-linear-gradient(45deg, #2e1065 0px, #2e1065 24px, #3b0764 24px, #3b0764 48px)'
                : 'repeating-conic-gradient(#3f7b30 0% 25%, #376d29 0% 50%) 0 0 / 48px 48px'
              : darkSide
              ? 'radial-gradient(circle at 50% 42%, #4c1d95 0%, #2e1065 48%, #0f0720 100%)'
              : 'radial-gradient(circle at 50% 40%, #15803d 0%, #166534 45%, #0a3622 100%)',
          }}
        >
          {/* Floating Live Shuffle Animation Overlay */}
          {isShuffling && (
            <div className="absolute inset-0 z-40 rounded-[inherit] bg-black/45 backdrop-blur-[2px] flex flex-col items-center justify-center gap-4">
              <div className="relative flex items-center justify-center h-[130px] w-[240px]">
                {[0, 1, 2].map((i) => (
                  <div
                    key={`l-${i}`}
                    style={{ animationDelay: `${i * 0.08}s` }}
                    className="absolute w-[64px] h-[94px] rounded-xl border-[3px] border-white bg-gradient-to-br from-red-600 via-rose-700 to-slate-900 shadow-2xl anim-card-shuffle-l"
                  />
                ))}
                {[0, 1, 2].map((i) => (
                  <div
                    key={`r-${i}`}
                    style={{ animationDelay: `${i * 0.08}s` }}
                    className="absolute w-[64px] h-[94px] rounded-xl border-[3px] border-white bg-gradient-to-br from-blue-600 via-indigo-700 to-slate-900 shadow-2xl anim-card-shuffle-r"
                  />
                ))}
              </div>
              <span className="px-4 py-1.5 rounded-full bg-amber-400 text-stone-950 font-black text-sm shadow-lg animate-pulse">
                シャッフル中…
              </span>
            </div>
          )}
          {/* Seats bar (Opponents & Partner with fanned mini card backs!) */}
          <div className="flex flex-wrap items-center justify-center gap-3">
            {seats.slice(1).map((s) => {
              const isTurn = turnIdx === s.id && !winnerText;
              const fanCount = Math.min(5, Math.max(0, s.hand.length));
              return (
                <div
                  key={s.id}
                  className={`px-4 py-2.5 rounded-2xl border-2 flex items-center gap-3 transition-all duration-200 ${
                    s.eliminated
                      ? 'bg-black/45 border-white/10 text-slate-500 line-through'
                      : isTurn
                      ? 'bg-amber-400/25 border-[#fde047] text-white shadow-[0_0_22px_rgba(253,224,71,0.5)] scale-105'
                      : 'bg-black/30 border-white/20 text-white shadow-md'
                  }`}
                >
                  {/* Mini fanned card backs */}
                  {!s.eliminated && fanCount > 0 && (
                    <div className="flex items-center -space-x-3 shrink-0 pr-1">
                      {Array.from({ length: fanCount }).map((_, idx) => (
                        <div
                          key={idx}
                          style={{ transform: `rotate(${(idx - (fanCount - 1) / 2) * 8}deg)` }}
                          className={`w-4 h-6 rounded-[3px] border border-white shadow ${
                            darkSide ? 'bg-fuchsia-800' : 'bg-slate-900'
                          }`}
                        />
                      ))}
                    </div>
                  )}
                  <div>
                    <div className="flex items-center gap-1.5 text-xs font-black">
                      <span>{s.name}</span>
                      {variant === 'teams' && (
                        <span className={`px-1.5 py-0.2 rounded text-[10px] border ${TEAM_COLORS[s.team].badge}`}>
                          {TEAM_COLORS[s.team].name}
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] font-bold text-amber-100/90 mt-0.5">
                      {s.eliminated ? '💀 25枚脱落' : `残り ${s.hand.length} 枚`}
                      {s.hand.length === 1 && !s.eliminated && (
                        <span className="ml-1.5 px-1.5 py-0.5 rounded bg-red-600 text-[#fde047] text-[10px] font-black animate-bounce inline-block">
                          UNO!
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Status Message & Direction Ring */}
          <div className="flex flex-wrap items-center justify-center gap-3">
            <span className="px-4 py-1.5 rounded-full bg-black/40 border border-white/25 text-xs font-black text-amber-100 shadow-inner">
              {direction === 1 ? '↻ 時計回り' : '↺ 反時計回り'} ・{' '}
              {winnerText || (activeSeat ? `${activeSeat.name} のターン` : '')}
            </span>
            {pendingDraw > 0 && (
              <span className="px-4 py-1.5 rounded-full bg-rose-600 border-2 border-white text-white text-xs font-black animate-pulse inline-flex items-center gap-1 shadow-lg">
                <ShieldAlert className="w-3.5 h-3.5" /> 累計 +{pendingDraw} 枚スタック中！
              </span>
            )}
          </div>

          <div
            className={`text-sm font-black text-center px-4 py-2 rounded-2xl border shadow-inner max-w-2xl mx-auto ${
              winnerText
                ? 'bg-amber-400/25 border-[#fde047] text-amber-100'
                : 'bg-black/30 border-white/15 text-white'
            }`}
          >
            {msg}
          </div>

          {/* Center Table Oval: Stacked Draw Pile + Active Discard Card + Direction Halo */}
          <div className="relative flex flex-wrap items-center justify-center gap-10 py-4 px-6 rounded-[999px] bg-black/15 border-2 border-white/15 max-w-xl mx-auto shadow-[inset_0_4px_24px_rgba(0,0,0,0.35)]">
            {/* Draw pile with layered physical deck depth */}
            <div className="flex flex-col items-center gap-2.5">
              <div className="relative">
                <div className="absolute -bottom-1.5 -right-1.5 w-[116px] h-[170px] rounded-[18px] bg-white/85 shadow-lg pointer-events-none" />
                <div className="absolute -bottom-0.5 -right-0.5 w-[116px] h-[170px] rounded-[18px] bg-white/95 shadow-md pointer-events-none" />
                <UnoCardFace
                  color="W"
                  value="UNO"
                  size="lg"
                  hidden
                  darkTheme={darkSide}
                  title="山札から引く"
                  onClick={
                    turnIdx === 0 && !winnerText && !liarClaim && !pendingWild && !pendingFlexChoice && !pendingSwap && !pendingLiarCard
                      ? () => handleDrawTurn(0)
                      : undefined
                  }
                />
              </div>
              <button
                type="button"
                disabled={turnIdx !== 0 || Boolean(winnerText) || Boolean(liarClaim)}
                onClick={() => handleDrawTurn(0)}
                className="h-8 px-4 rounded-full bg-black/45 hover:bg-black/65 border border-white/25 disabled:opacity-40 text-xs font-black text-white shadow"
              >
                {variant === 'nomercy' && pendingDraw > 0
                  ? `+${pendingDraw}枚引く`
                  : variant === 'nomercy'
                  ? '出せるまで引く'
                  : `山札 (${deck.length}枚)`}
              </button>
            </div>

            {/* Active discard with 3D Slam Animation */}
            {topCard && (
              <div className="flex flex-col items-center gap-2">
                <div key={`slam-${slamKey}-${topCard.id}`} className="anim-card-slam">
                  {liarClaim ? (
                    <UnoCardFace color="W" value="?" size="lg" hidden darkTheme />
                  ) : (
                    (() => {
                      const eff = effectiveCard(topCard, darkSide);
                      return (
                        <UnoCardFace
                          color={eff.color}
                          value={eff.value}
                          flexColor={topCard.flexColor}
                          flexEffect={topCard.flexEffect}
                          size="lg"
                        />
                      );
                    })()
                  )}
                </div>
                <div className="flex items-center gap-2 px-3.5 py-1.5 rounded-xl bg-black/50 border border-white/20 text-xs font-black text-white">
                  <span className={`w-3.5 h-3.5 rounded-full border border-white ${COLOR_STYLE[activeColor].dot}`} />
                  <span>
                    {liarClaim
                      ? `宣言: ${COLOR_STYLE[liarClaim.claimedColor].label} の ${liarClaim.claimedValue}`
                      : `現在の色: ${COLOR_STYLE[activeColor].label}`}
                  </span>
                </div>
              </div>
            )}

            {/* Real Minecraft Skin Dealer right beside the table! */}
            <div className="hidden sm:flex flex-col items-center">
              <MinecraftSkinActor
                skin={activeSkin}
                username={playerName}
                mood={
                  isShuffling
                    ? 'shuffle'
                    : winnerText
                    ? winnerText.includes('あなた')
                      ? 'win'
                      : 'lose'
                    : skinMood
                }
                compact
              />
            </div>

            {/* Flex Power Card Indicator */}
            {variant === 'flex' && human && (
              <div className="flex flex-col items-center gap-2">
                <div
                  className={`w-[96px] h-[126px] rounded-2xl border-3 flex flex-col items-center justify-center p-2 text-center shadow-lg ${
                    human.flexReady
                      ? 'bg-emerald-600 border-emerald-200 text-white'
                      : 'bg-rose-900/80 border-rose-400/60 text-rose-100'
                  }`}
                >
                  <Zap className="w-7 h-7 mb-1" />
                  <div className="text-xs font-black">パワー</div>
                  <div className="text-sm font-black mt-0.5">{human.flexReady ? '緑: OK' : '赤: 待機'}</div>
                </div>
                <span className="text-[11px] font-bold text-slate-300">フレックス能力</span>
              </div>
            )}
          </div>

          {/* Liar UNO Call Decision Bar */}
          {liarClaim && liarClaim.canCall && !winnerText && (
            <div className="flex flex-wrap items-center justify-center gap-3 p-4 rounded-2xl bg-pink-950/70 border-2 border-pink-400">
              <span className="text-sm font-black text-white">
                {seats[liarClaim.bySeat].name} の宣言「{COLOR_STYLE[liarClaim.claimedColor].label} の {liarClaim.claimedValue}」
              </span>
              <button
                type="button"
                onClick={() =>
                  resolveLiarCall(0, liarClaim.bySeat, liarClaim.card, liarClaim.claimedColor, liarClaim.claimedValue)
                }
                className="h-10 px-5 rounded-xl bg-rose-500 hover:bg-rose-400 text-white text-sm font-black shadow-lg"
              >
                うそウノ！（疑う）
              </button>
              <button
                type="button"
                onClick={() => {
                  const by = liarClaim.bySeat;
                  setLiarClaim(null);
                  const win = checkEndConditions(seats, by);
                  if (win) setWinnerText(win);
                  else setTurnIdx(nextActiveIdx(by, direction, 1, seats));
                }}
                className="h-10 px-5 rounded-xl bg-white/15 hover:bg-white/25 text-white text-sm font-bold"
              >
                信じて次へ
              </button>
            </div>
          )}

          {/* Liar UNO: Player chooses what to claim */}
          {pendingLiarCard && (
            <LiarClaimPicker
              card={pendingLiarCard}
              onCancel={() => setPendingLiarCard(null)}
              onConfirm={(cCol, cVal) =>
                applyPlay(0, pendingLiarCard, { claimedColor: cCol, claimedValue: cVal })
              }
            />
          )}

          {/* Flex Choice Modal Bar */}
          {pendingFlexChoice && (
            <div className="flex flex-wrap items-center justify-center gap-3 p-4 rounded-2xl bg-emerald-950/80 border-2 border-emerald-400">
              <span className="text-sm font-black text-white">出し方を選択:</span>
              <button
                type="button"
                onClick={() => {
                  const c = pendingFlexChoice;
                  setPendingFlexChoice(null);
                  applyPlay(0, c, { useFlex: false });
                }}
                className="h-10 px-4 rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs font-bold"
              >
                通常（{COLOR_STYLE[pendingFlexChoice.color].label} の {pendingFlexChoice.value}）
              </button>
              <button
                type="button"
                onClick={() => {
                  const c = pendingFlexChoice;
                  setPendingFlexChoice(null);
                  applyPlay(0, c, { useFlex: true });
                }}
                className="h-10 px-5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-stone-950 text-xs font-black inline-flex items-center gap-1"
              >
                <Zap className="w-3.5 h-3.5" /> フレックス発動！（
                {pendingFlexChoice.flexEffect === 'all+1'
                  ? '全員+1'
                  : pendingFlexChoice.flexEffect === 'skipAll'
                  ? '全員Skip'
                  : '指名+2'}
                ）
              </button>
              <button
                type="button"
                onClick={() => setPendingFlexChoice(null)}
                className="h-10 px-3 rounded-xl text-slate-300 text-xs font-bold hover:text-white"
              >
                キャンセル
              </button>
            </div>
          )}

          {/* Wild Color Picker */}
          {pendingWild && (
            <div className="flex flex-wrap items-center justify-center gap-2.5 p-4 rounded-2xl bg-[#101829] border-2 border-amber-300">
              <span className="text-sm font-black text-white">色を選択:</span>
              {colorPalette.map((col) => (
                <button
                  key={col}
                  type="button"
                  onClick={() => {
                    const p = pendingWild;
                    setPendingWild(null);
                    applyPlay(0, p.card, { chosenColor: col, useFlex: p.useFlex });
                  }}
                  className={`h-11 px-6 rounded-xl border-2 border-white font-black text-sm shadow-lg transition-transform hover:scale-105 ${
                    COLOR_STYLE[col].bg
                  } ${col === 'Y' ? 'text-stone-950' : 'text-white'}`}
                >
                  {COLOR_STYLE[col].label}
                </button>
              ))}
            </div>
          )}

          {/* Hand Swap Target Picker (7-swap / AllWild Swap) */}
          {pendingSwap && (
            <div className="flex flex-wrap items-center justify-center gap-2.5 p-4 rounded-2xl bg-[#101829] border-2 border-sky-400">
              <span className="text-sm font-black text-white flex items-center gap-1.5">
                <ArrowLeftRight className="w-4 h-4 text-sky-300" /> 手札を交換する相手:
              </span>
              {seats
                .filter((s) => !s.isHuman && !s.eliminated)
                .map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => {
                      const c = pendingSwap;
                      setPendingSwap(null);
                      applyPlay(0, c, { swapTargetIdx: s.id });
                    }}
                    className="h-10 px-4 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-black"
                  >
                    {s.name} ({s.hand.length}枚)
                  </button>
                ))}
            </div>
          )}

          {/* Player Hand (Fanned classic tabletop hand with crisp lift & shadows!) */}
          {human && (
            <div className="rounded-3xl bg-black/28 border border-white/15 p-4 pt-5 space-y-3 shadow-[inset_0_4px_20px_rgba(0,0,0,0.4)]">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-bold">
                <div className="flex items-center gap-2 text-white">
                  <Sparkles className="w-4 h-4 text-[#fde047]" />
                  <span className="font-black">あなたの手札 ({human.hand.length}枚)</span>
                  {variant === 'teams' && (
                    <span className={`px-2 py-0.5 rounded border text-[11px] ${TEAM_COLORS[human.team].badge}`}>
                      <Users className="w-3 h-3 inline mr-1" />
                      {TEAM_COLORS[human.team].name}
                    </span>
                  )}
                  {variant === 'nomercy' && human.hand.length >= 18 && (
                    <span className="text-rose-300 font-black">⚠ 25枚で脱落！</span>
                  )}
                </div>
                {human.hand.length === 2 && turnIdx === 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setSeats((prev) => prev.map((s, i) => (i === 0 ? { ...s, saidUno: true } : s)));
                      setMsg('UNO! 宣言完了！あと1枚！');
                      playGameSound('uno');
                    }}
                    className="h-9 px-5 rounded-full bg-gradient-to-b from-[#fde047] to-[#f59e0b] hover:brightness-110 text-stone-950 font-black text-sm shadow-[0_4px_0_#b45309,0_8px_20px_rgba(245,158,11,0.5)] animate-bounce border-2 border-white cursor-pointer"
                  >
                    UNO! と宣言する
                  </button>
                )}
              </div>

              <div className="flex items-end justify-center overflow-x-auto pt-5 pb-3 px-4 -space-x-5 sm:-space-x-4 min-h-[168px]">
                {human.hand.map((card, idx) => {
                  const eff = effectiveCard(card, darkSide);
                  const total = human.hand.length;
                  const mid = (total - 1) / 2;
                  const angle = total <= 1 ? 0 : Math.max(-18, Math.min(18, (idx - mid) * (total > 10 ? 2 : 3.2)));
                  const liftY = Math.abs(idx - mid) * (total > 10 ? 1.5 : 2.5);
                  const ok =
                    turnIdx === 0 &&
                    !winnerText &&
                    !liarClaim &&
                    !pendingWild &&
                    !pendingFlexChoice &&
                    !pendingSwap &&
                    !pendingLiarCard &&
                    isPlayable(card, human);
                  return (
                    <div
                      key={card.id}
                      style={{
                        transform: `translateY(${liftY}px) rotate(${angle}deg)`,
                        zIndex: ok ? idx + 15 : idx + 1,
                      }}
                      className="transition-transform duration-150 hover:!z-40"
                    >
                      <UnoCardFace
                        color={eff.color}
                        value={eff.value}
                        flexColor={card.flexColor}
                        flexEffect={card.flexEffect}
                        size="md"
                        playable={ok}
                        dimmed={!ok}
                        title={`${COLOR_STYLE[eff.color].label} の ${eff.value}`}
                        onClick={() => {
                          if (!ok) return;
                          if (variant === 'liar') {
                            setPendingLiarCard(card);
                          } else if (variant === 'flex' && human.flexReady && card.flexEffect) {
                            setPendingFlexChoice(card);
                          } else if (eff.value === 'Swap' || (variant === 'nomercy' && eff.value === '7')) {
                            setPendingSwap(card);
                          } else if (eff.color === 'W') {
                            setPendingWild({ card, useFlex: false });
                          } else {
                            applyPlay(0, card);
                          }
                        }}
                      />
                    </div>
                  );
                })}
              </div>
              <div className="text-[11px] font-semibold text-emerald-100/85 text-center">
                {turnIdx === 0
                  ? '光っているカードをクリックで場に出せます（ホバーすると拡大・持ち上がります）'
                  : '相手の手番です…'}
              </div>
            </div>
          )}
        </div>
        </div>
      )}
    </div>
  );
};

/* Helper UI for Liar UNO Claim Picker */
const LiarClaimPicker: React.FC<{
  card: UnoCardData;
  onCancel: () => void;
  onConfirm: (color: LightColor, value: string) => void;
}> = ({ card, onCancel, onConfirm }) => {
  const [cCol, setCCol] = useState<LightColor>(card.color === 'W' ? 'R' : (card.color as LightColor));
  const [cVal, setCVal] = useState<string>(card.value);
  return (
    <div className="rounded-2xl bg-pink-950/75 border-2 border-pink-400 p-4 space-y-3">
      <div className="text-sm font-black text-white text-center">
        伏せて出すカードの宣言を選択（実際のカード: {COLOR_STYLE[card.color].label} の {card.value}）
      </div>
      <div className="flex flex-wrap items-center justify-center gap-2">
        {LIGHT_COLORS.map((col) => (
          <button
            key={col}
            type="button"
            onClick={() => setCCol(col)}
            className={`h-9 px-4 rounded-xl border-2 font-black text-xs ${COLOR_STYLE[col].bg} ${
              col === 'Y' ? 'text-stone-950' : 'text-white'
            } ${cCol === col ? 'border-white ring-2 ring-amber-300' : 'border-white/30 opacity-75'}`}
          >
            {COLOR_STYLE[col].label}
          </button>
        ))}
      </div>
      <div className="flex flex-wrap items-center justify-center gap-1.5">
        {['0', '1', '2', '3', '4', '5', '6', '7', '8', '9', 'Skip', 'Rev', '+2'].map((v) => (
          <button
            key={v}
            type="button"
            onClick={() => setCVal(v)}
            className={`h-8 px-2.5 rounded-lg text-xs font-black border ${
              cVal === v
                ? 'bg-white text-slate-950 border-white'
                : 'bg-white/10 text-white border-white/20 hover:bg-white/20'
            }`}
          >
            {v}
          </button>
        ))}
      </div>
      <div className="flex items-center justify-center gap-2">
        <button
          type="button"
          onClick={() => onConfirm(cCol, cVal)}
          className="h-10 px-6 rounded-xl bg-pink-500 hover:bg-pink-400 text-white text-sm font-black"
        >
          「{COLOR_STYLE[cCol].label}の{cVal}」と言って伏せる
        </button>
        <button
          type="button"
          onClick={onCancel}
          className="h-10 px-4 rounded-xl bg-white/10 hover:bg-white/20 text-slate-200 text-xs font-bold"
        >
          やめる
        </button>
      </div>
    </div>
  );
};
