import React, { useMemo } from 'react';
import { FROST_LOGO_PATH } from '../data/initialInstances';
import type { DateOverrideConfig, LanguageCode } from '../types/launcher';

export type SeasonKind = 'none' | 'christmas' | 'halloween' | 'newyear' | 'sakura' | 'valentine';

export function getEffectiveDate(override?: DateOverrideConfig): Date {
  if (override?.enabled && override.isoDate) {
    const parsed = new Date(override.isoDate);
    if (!Number.isNaN(parsed.getTime())) return parsed;
  }
  return new Date();
}

export function detectSeason(date: Date): SeasonKind {
  const m = date.getMonth() + 1;
  const d = date.getDate();
  if ((m === 12 && d >= 1 && d <= 26)) return 'christmas';
  if ((m === 12 && d >= 27) || (m === 1 && d <= 10)) return 'newyear';
  if (m === 10 && d >= 18) return 'halloween';
  if (m === 11 && d === 1) return 'halloween';
  if (m === 2 && d >= 1 && d <= 15) return 'valentine';
  if ((m === 3 && d >= 20) || (m === 4 && d <= 20)) return 'sakura';
  return 'none';
}

export function getSeasonLabel(
  season: SeasonKind,
  lang: LanguageCode = 'ja'
): string {
  const map: Record<SeasonKind, Record<'ja' | 'en' | 'zh' | 'ko' | 'es', string>> = {
    none: { ja: '通常', en: 'Default', zh: '默认', ko: '기본', es: 'Normal' },
    christmas: { ja: 'クリスマス', en: 'Christmas', zh: '圣诞节', ko: '크리스마스', es: 'Navidad' },
    halloween: { ja: 'ハロウィン', en: 'Halloween', zh: '万圣节', ko: '할로윈', es: 'Halloween' },
    newyear: { ja: 'お正月', en: 'New Year', zh: '新年', ko: '새해', es: 'Año Nuevo' },
    sakura: { ja: '春・桜', en: 'Sakura', zh: '樱花', ko: '벚꽃', es: 'Sakura' },
    valentine: { ja: 'バレンタイン', en: 'Valentine', zh: '情人节', ko: '발렌타인', es: 'San Valentín' },
  };
  const key: 'ja' | 'en' | 'zh' | 'ko' | 'es' =
    lang === 'ja' || lang === 'ko' || lang === 'en'
      ? lang
      : lang.startsWith('zh')
      ? 'zh'
      : lang.startsWith('es')
      ? 'es'
      : 'en';
  return map[season][key] || map[season].en;
}

interface FrostLogoProps {
  size?: number;
  dateOverride?: DateOverrideConfig;
  className?: string;
  alt?: string;
}

export const FrostLogo: React.FC<FrostLogoProps> = ({
  size = 32,
  dateOverride,
  className = '',
  alt = 'Frostlauncher',
}) => {
  const season = useMemo(() => detectSeason(getEffectiveDate(dateOverride)), [dateOverride]);

  return (
    <div
      className={`relative inline-flex items-center justify-center shrink-0 select-none ${className}`}
      style={{ width: size, height: size }}
    >
      <img
        src={FROST_LOGO_PATH}
        alt={alt}
        referrerPolicy="no-referrer"
        className="w-full h-full object-contain drop-shadow-[0_2px_10px_rgba(56,189,248,0.35)]"
      />

      {season === 'christmas' && (
        <svg
          viewBox="0 0 64 64"
          className="absolute -top-[34%] -right-[22%] w-[78%] h-[78%] pointer-events-none drop-shadow-md rotate-[14deg]"
          aria-hidden="true"
        >
          <path d="M12 42 C16 18, 36 10, 50 28 C44 36, 30 44, 12 42 Z" fill="#dc2626" />
          <path d="M14 40 C22 26, 36 22, 46 30" stroke="#991b1b" strokeWidth="2.2" fill="none" opacity="0.45" />
          <rect x="8" y="38" width="38" height="10" rx="5" fill="#f8fafc" />
          <circle cx="51" cy="27" r="6" fill="#f8fafc" />
        </svg>
      )}

      {season === 'halloween' && (
        <svg
          viewBox="0 0 48 48"
          className="absolute -bottom-[14%] -right-[16%] w-[56%] h-[56%] pointer-events-none drop-shadow-md"
          aria-hidden="true"
        >
          <path d="M22 6 C22 3, 27 3, 28 11 L23 12 Z" fill="#15803d" />
          <ellipse cx="16" cy="26" rx="10" ry="12" fill="#ea580c" />
          <ellipse cx="32" cy="26" rx="10" ry="12" fill="#ea580c" />
          <ellipse cx="24" cy="26" rx="10" ry="13" fill="#f97316" />
          <polygon points="16,21 21,21 18,26" fill="#fef08a" />
          <polygon points="27,21 32,21 30,26" fill="#fef08a" />
          <path d="M16 31 L20 33 L24 30 L28 33 L32 31 L29 35 L19 35 Z" fill="#fef08a" />
        </svg>
      )}

      {season === 'newyear' && (
        <svg
          viewBox="0 0 48 48"
          className="absolute -top-[18%] -right-[18%] w-[56%] h-[56%] pointer-events-none drop-shadow-md"
          aria-hidden="true"
        >
          <circle cx="24" cy="24" r="14" fill="#dc2626" stroke="#fbbf24" strokeWidth="3" />
          <path d="M16 20 L24 14 L32 20 M16 28 L24 34 L32 28" stroke="#fef08a" strokeWidth="2.5" fill="none" strokeLinecap="round" />
          <circle cx="24" cy="24" r="3.5" fill="#fef08a" />
        </svg>
      )}

      {season === 'sakura' && (
        <svg
          viewBox="0 0 48 48"
          className="absolute -top-[12%] -right-[14%] w-[46%] h-[46%] pointer-events-none drop-shadow-sm"
          aria-hidden="true"
        >
          <g fill="#f9a8d4" stroke="#f472b6" strokeWidth="1">
            <ellipse cx="24" cy="12" rx="6" ry="9" />
            <ellipse cx="35" cy="20" rx="6" ry="9" transform="rotate(72 35 20)" />
            <ellipse cx="31" cy="34" rx="6" ry="9" transform="rotate(144 31 34)" />
            <ellipse cx="17" cy="34" rx="6" ry="9" transform="rotate(216 17 34)" />
            <ellipse cx="13" cy="20" rx="6" ry="9" transform="rotate(288 13 20)" />
          </g>
          <circle cx="24" cy="24" r="4" fill="#fde047" />
        </svg>
      )}

      {season === 'valentine' && (
        <svg
          viewBox="0 0 48 48"
          className="absolute -bottom-[10%] -right-[14%] w-[46%] h-[46%] pointer-events-none drop-shadow-sm"
          aria-hidden="true"
        >
          <path
            d="M24 39 C10 29, 6 20, 11 13 C15 8, 21 10, 24 15 C27 10, 33 8, 37 13 C42 20, 38 29, 24 39 Z"
            fill="#f43f5e"
            stroke="#fda4af"
            strokeWidth="2"
          />
        </svg>
      )}
    </div>
  );
};
