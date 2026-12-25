import type {
  AccentThemeId,
  LayoutConfig,
  SurfaceThemeId,
  ThemeConfig,
} from '../types/launcher';

export const DEFAULT_THEME_CONFIG: ThemeConfig = {
  mode: 'dark',
  accent: 'frost',
  surface: 'obsidian',
  customAccentHex: '#2f8cff',
  customBgHex: '#0d0f14',
  customSurfaceHex: '#151922',
};

export const DEFAULT_LAYOUT_CONFIG: LayoutConfig = {
  navPosition: 'top',
  cardDensity: 'normal',
  gridColumns: 4,
  showHeroBanner: true,
  roundedStyle: 'rounded',
};

export interface AccentThemeMeta {
  id: AccentThemeId;
  label: string;
  labelEn: string;
  primary: string;
  light: string;
}

export interface SurfaceThemeMeta {
  id: SurfaceThemeId;
  label: string;
  labelEn: string;
  mode: 'dark' | 'light';
  bg: string;
  surface: string;
}

export const ACCENT_THEMES: AccentThemeMeta[] = [
  { id: 'frost', label: '氷青', labelEn: 'Frost Blue', primary: '#2F8CFF', light: '#38BDF8' },
  { id: 'aurora', label: 'オーロラ', labelEn: 'Aurora', primary: '#10B981', light: '#34D399' },
  { id: 'amethyst', label: 'アメジスト', labelEn: 'Amethyst', primary: '#8B5CF6', light: '#A78BFA' },
  { id: 'crimson', label: 'クリムゾン', labelEn: 'Crimson', primary: '#EF4444', light: '#FB7185' },
  { id: 'amber', label: 'アンバー', labelEn: 'Amber', primary: '#F59E0B', light: '#FBBF24' },
  { id: 'rose', label: 'サクラ', labelEn: 'Sakura', primary: '#EC4899', light: '#F472B6' },
  { id: 'mono', label: 'モノクロ', labelEn: 'Mono', primary: '#64748B', light: '#CBD5E1' },
];

export const SURFACE_THEMES: SurfaceThemeMeta[] = [
  { id: 'obsidian', label: 'オブシディアン', labelEn: 'Obsidian', mode: 'dark', bg: '#0D0F14', surface: '#151922' },
  { id: 'midnight', label: 'ミッドナイト', labelEn: 'Midnight', mode: 'dark', bg: '#090D16', surface: '#111827' },
  { id: 'pitch', label: 'ピッチブラック', labelEn: 'Pitch Black', mode: 'dark', bg: '#050608', surface: '#0E1014' },
  { id: 'slate', label: 'スレート', labelEn: 'Slate', mode: 'dark', bg: '#111418', surface: '#1A1F26' },
  { id: 'snow', label: 'スノーホワイト', labelEn: 'Snow White', mode: 'light', bg: '#F1F5F9', surface: '#FFFFFF' },
  { id: 'ice-paper', label: 'アイスペーパー', labelEn: 'Ice Paper', mode: 'light', bg: '#E8F1FB', surface: '#FFFFFF' },
];

function hexToRgb(hex: string): [number, number, number] | null {
  const m = hex.trim().replace('#', '');
  if (!/^[0-9a-fA-F]{6}$/.test(m)) return null;
  return [
    parseInt(m.slice(0, 2), 16),
    parseInt(m.slice(2, 4), 16),
    parseInt(m.slice(4, 6), 16),
  ];
}

function adjustBrightness(hex: string, factor: number): string {
  const rgb = hexToRgb(hex);
  if (!rgb) return hex;
  const [r, g, b] = rgb.map((c) => Math.max(0, Math.min(255, Math.round(c * factor))));
  return `#${[r, g, b].map((x) => x.toString(16).padStart(2, '0')).join('')}`;
}

export function applyThemeConfig(theme: ThemeConfig): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  const mode = theme.mode || (theme.surface === 'snow' || theme.surface === 'ice-paper' ? 'light' : 'dark');
  root.dataset.mode = mode;
  root.classList.toggle('dark', mode === 'dark');
  root.dataset.accent = theme.accent || 'frost';
  root.dataset.surface = theme.surface || (mode === 'light' ? 'snow' : 'obsidian');

  // Clear any prior inline custom vars first
  const customProps = [
    '--frost-blue',
    '--frost-blue-hover',
    '--frost-ice',
    '--frost-ice-light',
    '--frost-btn-from',
    '--frost-btn-to',
    '--frost-btn-text',
    '--frost-blue-soft',
    '--frost-bg',
    '--frost-rail',
    '--frost-surface',
    '--frost-surface-hover',
    '--frost-surface-elevated',
    '--frost-input',
  ];
  for (const p of customProps) root.style.removeProperty(p);

  if (theme.accent === 'custom' && theme.customAccentHex && hexToRgb(theme.customAccentHex)) {
    const base = theme.customAccentHex;
    const rgb = hexToRgb(base)!;
    const luminance = (0.299 * rgb[0] + 0.587 * rgb[1] + 0.114 * rgb[2]) / 255;
    root.style.setProperty('--frost-blue', base);
    root.style.setProperty('--frost-blue-hover', adjustBrightness(base, 0.86));
    root.style.setProperty('--frost-ice', adjustBrightness(base, 1.15));
    root.style.setProperty('--frost-ice-light', adjustBrightness(base, 1.32));
    root.style.setProperty('--frost-btn-from', adjustBrightness(base, 1.08));
    root.style.setProperty('--frost-btn-to', adjustBrightness(base, 0.85));
    root.style.setProperty('--frost-btn-text', luminance > 0.68 ? '#0f172a' : '#ffffff');
    root.style.setProperty('--frost-blue-soft', `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, 0.14)`);
  }

  if (theme.customBgHex && hexToRgb(theme.customBgHex) && theme.accent === 'custom') {
    const bg = theme.customBgHex;
    const surf = theme.customSurfaceHex && hexToRgb(theme.customSurfaceHex) ? theme.customSurfaceHex : bg;
    root.style.setProperty('--frost-bg', bg);
    root.style.setProperty('--frost-rail', surf);
    root.style.setProperty('--frost-surface', surf);
    root.style.setProperty(
      '--frost-surface-hover',
      adjustBrightness(surf, mode === 'dark' ? 1.16 : 0.96)
    );
    root.style.setProperty(
      '--frost-surface-elevated',
      adjustBrightness(surf, mode === 'dark' ? 1.3 : 0.92)
    );
    root.style.setProperty('--frost-input', adjustBrightness(bg, mode === 'dark' ? 0.92 : 0.98));
  }
}
