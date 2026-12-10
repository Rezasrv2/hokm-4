import type { ThemeColor } from '../game/types';

export interface ThemePalette {
  id: ThemeColor;
  label: string;
  isNew?: boolean;
  description?: string;
  swatchHex: string;
  swatchGradient: string;
  stageRadial: string;
  frameBorder: string;
  frameGlow: string;
  headerGradient: string;
  headerBorder: string;
  accentText: string;
  badgeBg: string;
  badgeBorder: string;
  wordmarkGradient: string;
  sparkleColor: string;
  sparkleGlow: string;
  crownStop1: string;
  crownStop2: string;
  crownStop3: string;
  primaryBtnGradient: string;
  primaryBtnBorder: string;
  secondaryBtnGradient: string;
  secondaryBtnBorder: string;
  secondaryBtnText: string;
}

export const THEME_PALETTES: Record<ThemeColor, ThemePalette> = {
  gold: {
    id: 'gold',
    label: 'طلایی سلطنتی',
    swatchHex: '#f59e0b',
    swatchGradient: 'linear-gradient(135deg, #fef08a 0%, #f59e0b 55%, #b45309 100%)',
    stageRadial:
      'radial-gradient(circle at 50% 38%, rgba(161,98,7,0.38) 0%, rgba(28,18,7,0.82) 55%, rgba(8,7,5,0.95) 100%)',
    frameBorder: 'border-amber-400/85',
    frameGlow: 'shadow-[0_14px_38px_rgba(0,0,0,0.85),0_0_28px_rgba(245,158,11,0.3)]',
    headerGradient: 'from-[#2d2010] via-[#171108] to-[#261a0b]',
    headerBorder: 'border-amber-400/85',
    accentText: 'text-amber-300',
    badgeBg: 'from-[#362712] via-[#1f160a] to-[#2e1f0d]',
    badgeBorder: 'border-amber-300/75',
    wordmarkGradient: 'from-[#ffffff] via-[#fef08a] to-[#f59e0b]',
    sparkleColor: '#fde68a',
    sparkleGlow: 'rgba(251, 191, 36, 0.75)',
    crownStop1: '#fef08a',
    crownStop2: '#f59e0b',
    crownStop3: '#b45309',
    primaryBtnGradient: 'from-[#dc2626] via-[#a31414] to-[#680b0b]',
    primaryBtnBorder: 'border-amber-300/85',
    secondaryBtnGradient: 'from-[#fde047] via-[#f59e0b] to-[#b45309]',
    secondaryBtnBorder: 'border-amber-200/90',
    secondaryBtnText: 'text-[#241203]',
  },
  red: {
    id: 'red',
    label: 'قرمز یاقوتی',
    swatchHex: '#ef4444',
    swatchGradient: 'linear-gradient(135deg, #fda4af 0%, #ef4444 55%, #881337 100%)',
    stageRadial:
      'radial-gradient(circle at 50% 38%, rgba(153,27,27,0.48) 0%, rgba(45,10,14,0.84) 55%, rgba(12,4,6,0.95) 100%)',
    frameBorder: 'border-rose-400/85',
    frameGlow: 'shadow-[0_14px_38px_rgba(0,0,0,0.85),0_0_30px_rgba(244,63,94,0.34)]',
    headerGradient: 'from-[#361015] via-[#1b080b] to-[#2d0c12]',
    headerBorder: 'border-rose-400/85',
    accentText: 'text-rose-300',
    badgeBg: 'from-[#411218] via-[#22090d] to-[#380e14]',
    badgeBorder: 'border-rose-300/75',
    wordmarkGradient: 'from-[#ffffff] via-[#fecdd3] to-[#f43f5e]',
    sparkleColor: '#fda4af',
    sparkleGlow: 'rgba(244, 63, 94, 0.78)',
    crownStop1: '#fecdd3',
    crownStop2: '#f43f5e',
    crownStop3: '#9f1239',
    primaryBtnGradient: 'from-[#ef4444] via-[#b91c1c] to-[#7f1d1d]',
    primaryBtnBorder: 'border-rose-200/85',
    secondaryBtnGradient: 'from-[#fb7185] via-[#e11d48] to-[#881337]',
    secondaryBtnBorder: 'border-rose-200/90',
    secondaryBtnText: 'text-white',
  },
  blue: {
    id: 'blue',
    label: 'آبی لاجوردی',
    swatchHex: '#3b82f6',
    swatchGradient: 'linear-gradient(135deg, #bae6fd 0%, #3b82f6 55%, #1e3a8a 100%)',
    stageRadial:
      'radial-gradient(circle at 50% 38%, rgba(29,78,216,0.46) 0%, rgba(11,22,58,0.84) 55%, rgba(5,9,24,0.95) 100%)',
    frameBorder: 'border-sky-400/85',
    frameGlow: 'shadow-[0_14px_38px_rgba(0,0,0,0.85),0_0_30px_rgba(56,189,248,0.34)]',
    headerGradient: 'from-[#0f2447] via-[#081329] to-[#0d1f3d]',
    headerBorder: 'border-sky-400/85',
    accentText: 'text-sky-300',
    badgeBg: 'from-[#122b54] via-[#091833] to-[#0f2447]',
    badgeBorder: 'border-sky-300/75',
    wordmarkGradient: 'from-[#ffffff] via-[#bae6fd] to-[#38bdf8]',
    sparkleColor: '#bae6fd',
    sparkleGlow: 'rgba(56, 189, 248, 0.78)',
    crownStop1: '#e0f2fe',
    crownStop2: '#38bdf8',
    crownStop3: '#1d4ed8',
    primaryBtnGradient: 'from-[#2563eb] via-[#1d4ed8] to-[#1e3a8a]',
    primaryBtnBorder: 'border-sky-200/85',
    secondaryBtnGradient: 'from-[#7dd3fc] via-[#0ea5e9] to-[#0369a1]',
    secondaryBtnBorder: 'border-sky-100/90',
    secondaryBtnText: 'text-[#061829]',
  },
  green: {
    id: 'green',
    label: 'سبز زمردین',
    swatchHex: '#10b981',
    swatchGradient: 'linear-gradient(135deg, #a7f3d0 0%, #10b981 55%, #065f46 100%)',
    stageRadial:
      'radial-gradient(circle at 50% 38%, rgba(5,150,105,0.45) 0%, rgba(6,38,26,0.84) 55%, rgba(4,14,10,0.95) 100%)',
    frameBorder: 'border-emerald-400/85',
    frameGlow: 'shadow-[0_14px_38px_rgba(0,0,0,0.85),0_0_30px_rgba(16,185,129,0.34)]',
    headerGradient: 'from-[#0d3325] via-[#061c14] to-[#0b2b1f]',
    headerBorder: 'border-emerald-400/85',
    accentText: 'text-emerald-300',
    badgeBg: 'from-[#103d2c] via-[#082218] to-[#0d3325]',
    badgeBorder: 'border-emerald-300/75',
    wordmarkGradient: 'from-[#ffffff] via-[#a7f3d0] to-[#10b981]',
    sparkleColor: '#a7f3d0',
    sparkleGlow: 'rgba(16, 185, 129, 0.78)',
    crownStop1: '#d1fae5',
    crownStop2: '#10b981',
    crownStop3: '#065f46',
    primaryBtnGradient: 'from-[#10b981] via-[#059669] to-[#065f46]',
    primaryBtnBorder: 'border-emerald-200/85',
    secondaryBtnGradient: 'from-[#6ee7b7] via-[#10b981] to-[#047857]',
    secondaryBtnBorder: 'border-emerald-100/90',
    secondaryBtnText: 'text-[#032016]',
  },
  turquoise: {
    id: 'turquoise',
    label: 'فیروزه‌ای نیشابور',
    isNew: true,
    description: 'قالب جدید فیروزه‌ای با درخشش طلایی کاشی‌های نیشابور',
    swatchHex: '#06b6d4',
    swatchGradient: 'linear-gradient(135deg, #a5f3fc 0%, #06b6d4 52%, #0e7490 100%)',
    stageRadial:
      'radial-gradient(circle at 50% 38%, rgba(8,145,178,0.48) 0%, rgba(10,36,48,0.86) 56%, rgba(4,14,20,0.96) 100%)',
    frameBorder: 'border-cyan-300/85',
    frameGlow: 'shadow-[0_14px_38px_rgba(0,0,0,0.85),0_0_32px_rgba(34,211,238,0.36)]',
    headerGradient: 'from-[#0d3847] via-[#071e29] to-[#0a2d3a]',
    headerBorder: 'border-cyan-300/85',
    accentText: 'text-cyan-200',
    badgeBg: 'from-[#114454] via-[#092430] to-[#0e3645]',
    badgeBorder: 'border-cyan-300/75',
    wordmarkGradient: 'from-[#ffffff] via-[#a5f3fc] to-[#fbbf24]',
    sparkleColor: '#67e8f9',
    sparkleGlow: 'rgba(34, 211, 238, 0.8)',
    crownStop1: '#cffafe',
    crownStop2: '#22d3ee',
    crownStop3: '#0e7490',
    primaryBtnGradient: 'from-[#06b6d4] via-[#0891b2] to-[#155e75]',
    primaryBtnBorder: 'border-cyan-200/85',
    secondaryBtnGradient: 'from-[#a5f3fc] via-[#22d3ee] to-[#0891b2]',
    secondaryBtnBorder: 'border-cyan-100/90',
    secondaryBtnText: 'text-[#04232d]',
  },
};

export const THEME_LIST: ThemePalette[] = [
  THEME_PALETTES.gold,
  THEME_PALETTES.red,
  THEME_PALETTES.blue,
  THEME_PALETTES.green,
  THEME_PALETTES.turquoise,
];

export function getThemePalette(themeColor?: ThemeColor): ThemePalette {
  if (themeColor && THEME_PALETTES[themeColor]) {
    return THEME_PALETTES[themeColor];
  }
  return THEME_PALETTES.gold;
}
