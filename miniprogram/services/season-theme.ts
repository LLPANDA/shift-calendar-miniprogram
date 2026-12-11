import type { ResolvedSeasonTheme, SeasonThemeMode } from '../models/types';

export interface SeasonThemeOption {
  id: SeasonThemeMode;
  name: string;
  shortName: string;
  emoji: string;
  desc: string;
  swatchBg: string;
  swatchAccent: string;
}

export interface SeasonPalette {
  id: ResolvedSeasonTheme;
  name: string;
  emoji: string;
  bannerSrc: string;
  navBgColor: string;
  pageBg: string;
  cardBg: string;
  borderColor: string;
  shadowColor: string;
  brandBg: string;
  brandDark: string;
  brandSoft: string;
  weekendPillBg: string;
  selectedBg: string;
  selectedBorder: string;
  skyBands: [string, string, string, string, string];
  treeStyle: 'sakura' | 'pine' | 'maple' | 'snow_pine';
  journalDeskBg: string;
  journalTapeBg: string;
  journalStickyBg: string;
}

export const SEASON_THEME_OPTIONS: SeasonThemeOption[] = [
  {
    id: 'auto',
    name: '随季节自动',
    shortName: '自动',
    emoji: '✨',
    desc: '按当前月份自动切换四季像素风',
    swatchBg: '#F6EFE3',
    swatchAccent: '#67B458',
  },
  {
    id: 'spring',
    name: '春樱牧场',
    shortName: '春樱',
    emoji: '🌸',
    desc: '3–5月 · 樱粉天空与飘落花瓣',
    swatchBg: '#FCE2EA',
    swatchAccent: '#E87C99',
  },
  {
    id: 'summer',
    name: '夏牧晴空',
    shortName: '夏牧',
    emoji: '🌲',
    desc: '6–8月 · 经典星露谷绿草松林',
    swatchBg: '#CFE8EE',
    swatchAccent: '#67B458',
  },
  {
    id: 'autumn',
    name: '秋枫丰收',
    shortName: '秋枫',
    emoji: '🍁',
    desc: '9–11月 · 琥珀夕阳与金秋红枫',
    swatchBg: '#F4D4B0',
    swatchAccent: '#DF7B3C',
  },
  {
    id: 'winter',
    name: '冬雪松林',
    shortName: '冬雪',
    emoji: '❄️',
    desc: '12–2月 · 霜蓝冬空与积雪青松',
    swatchBg: '#CFE2F2',
    swatchAccent: '#5A9AC8',
  },
];

export const SEASON_PALETTES: Record<ResolvedSeasonTheme, SeasonPalette> = {
  spring: {
    id: 'spring',
    name: '春樱牧场',
    emoji: '🌸',
    bannerSrc: '/assets/pixel-meadow-spring.png',
    navBgColor: '#FADCE7',
    pageBg: '#FDF5F7',
    cardBg: '#FFFDFB',
    borderColor: '#6B4552',
    shadowColor: '#E8CFD7',
    brandBg: '#E87C99',
    brandDark: '#C95B7A',
    brandSoft: '#FDECF1',
    weekendPillBg: '#E86F8A',
    selectedBg: '#FDEEF3',
    selectedBorder: '#E06C88',
    skyBands: ['#FADCE7', '#FCE7EE', '#FDF2F4', '#B5DE94', '#85BD68'],
    treeStyle: 'sakura',
    journalDeskBg: '#F7E7EC',
    journalTapeBg: '#FFD7E4',
    journalStickyBg: '#EEF8E8',
  },
  summer: {
    id: 'summer',
    name: '夏牧晴空',
    emoji: '🌲',
    bannerSrc: '/assets/pixel-meadow.png',
    navBgColor: '#CFE8EE',
    pageBg: '#FDF7EB',
    cardBg: '#FFFDF8',
    borderColor: '#5B4636',
    shadowColor: '#DFCEB4',
    brandBg: '#67B458',
    brandDark: '#4C9140',
    brandSoft: '#E9F6E4',
    weekendPillBg: '#EE8567',
    selectedBg: '#EAF6E4',
    selectedBorder: '#4EA354',
    skyBands: ['#CFE8EE', '#DCEEEB', '#E8F2E6', '#A8D08D', '#7BB063'],
    treeStyle: 'pine',
    journalDeskBg: '#F6ECDA',
    journalTapeBg: '#FFE6D8',
    journalStickyBg: '#E9F6E4',
  },
  autumn: {
    id: 'autumn',
    name: '秋枫丰收',
    emoji: '🍁',
    bannerSrc: '/assets/pixel-meadow-autumn.png',
    navBgColor: '#F4D4B0',
    pageBg: '#FCF4E6',
    cardBg: '#FFFDF7',
    borderColor: '#5E3C26',
    shadowColor: '#E2C8A8',
    brandBg: '#DF7B3C',
    brandDark: '#B85A22',
    brandSoft: '#FCEEE2',
    weekendPillBg: '#D95F38',
    selectedBg: '#FDF1E4',
    selectedBorder: '#D97132',
    skyBands: ['#F4D4B0', '#F8E1C4', '#FBEED8', '#D8A258', '#BC7E3B'],
    treeStyle: 'maple',
    journalDeskBg: '#F4E4CE',
    journalTapeBg: '#FFDCC2',
    journalStickyBg: '#FDF2DC',
  },
  winter: {
    id: 'winter',
    name: '冬雪松林',
    emoji: '❄️',
    bannerSrc: '/assets/pixel-meadow-winter.png',
    navBgColor: '#C8DFEF',
    pageBg: '#F2F7FB',
    cardBg: '#FCFDFE',
    borderColor: '#3D5266',
    shadowColor: '#CAD9E6',
    brandBg: '#5A9AC8',
    brandDark: '#3F7BA8',
    brandSoft: '#E6F2FA',
    weekendPillBg: '#6C8EC2',
    selectedBg: '#E8F3FB',
    selectedBorder: '#4B8EC2',
    skyBands: ['#C8DFEF', '#D9EAF5', '#EBF4FA', '#DDECF6', '#C6DCEB'],
    treeStyle: 'snow_pine',
    journalDeskBg: '#E4EEF6',
    journalTapeBg: '#D8EAF8',
    journalStickyBg: '#EAF4FB',
  },
};

export function getSeasonByMonth(month: number): ResolvedSeasonTheme {
  if (month >= 3 && month <= 5) return 'spring';
  if (month >= 6 && month <= 8) return 'summer';
  if (month >= 9 && month <= 11) return 'autumn';
  return 'winter';
}

export function resolveSeasonTheme(
  mode?: SeasonThemeMode,
  month: number = new Date().getMonth() + 1
): ResolvedSeasonTheme {
  if (mode === 'spring' || mode === 'summer' || mode === 'autumn' || mode === 'winter') {
    return mode;
  }
  return getSeasonByMonth(month);
}

export function getSeasonPalette(
  mode?: SeasonThemeMode,
  month: number = new Date().getMonth() + 1
): SeasonPalette {
  const resolved = resolveSeasonTheme(mode, month);
  return SEASON_PALETTES[resolved];
}
