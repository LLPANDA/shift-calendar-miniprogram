import type { ColorTheme, ShiftType } from '../models/types';

/**
 * 星露谷治愈复古 16-bit 像素色卡（温暖手账感 + 饱满白字高区分度 + 底部立体斜边色）
 */
export const MACARON_PALETTE: ColorTheme[] = [
  {
    id: 'sakura',
    name: '草莓粉',
    bg: '#E3637A',
    text: '#FFFFFF',
    border: '#C4475F',
    dot: '#E3637A',
    softBg: '#FDECEF',
    softText: '#B84158',
  },
  {
    id: 'matcha',
    name: '青草绿',
    bg: '#74B552',
    text: '#FFFFFF',
    border: '#579638',
    dot: '#74B552',
    softBg: '#EEF8E8',
    softText: '#49822D',
  },
  {
    id: 'lavender',
    name: '星夜紫',
    bg: '#7371C9',
    text: '#FFFFFF',
    border: '#5654AE',
    dot: '#7371C9',
    softBg: '#EFEFFD',
    softText: '#4E4CA3',
  },
  {
    id: 'mint',
    name: '湖水青',
    bg: '#3CA2A8',
    text: '#FFFFFF',
    border: '#298389',
    dot: '#3CA2A8',
    softBg: '#E7F6F7',
    softText: '#23757B',
  },
  {
    id: 'sky',
    name: '晴空蓝',
    bg: '#5196DF',
    text: '#FFFFFF',
    border: '#377AC2',
    dot: '#5196DF',
    softBg: '#EAF3FD',
    softText: '#2B6CB0',
  },
  {
    id: 'apricot',
    name: '南瓜橙',
    bg: '#EB9242',
    text: '#FFFFFF',
    border: '#CB7528',
    dot: '#EB9242',
    softBg: '#FEF2E6',
    softText: '#B5631B',
  },
  {
    id: 'lemon',
    name: '向日黄',
    bg: '#DBA72A',
    text: '#FFFFFF',
    border: '#B98816',
    dot: '#DBA72A',
    softBg: '#FDF6E2',
    softText: '#9B700D',
  },
  {
    id: 'coral',
    name: '蜜桃红',
    bg: '#E26D5A',
    text: '#FFFFFF',
    border: '#C3513E',
    dot: '#E26D5A',
    softBg: '#FDEEEB',
    softText: '#B24331',
  },
  {
    id: 'teal',
    name: '丁香紫',
    bg: '#9D6FD4',
    text: '#FFFFFF',
    border: '#8052B8',
    dot: '#9D6FD4',
    softBg: '#F4EDFC',
    softText: '#7246A6',
  },
  {
    id: 'cloud',
    name: '松果棕',
    bg: '#8F7865',
    text: '#FFFFFF',
    border: '#725D4C',
    dot: '#8F7865',
    softBg: '#F4EFEA',
    softText: '#655141',
  },
];

export const PARTNER_EMOJIS = ['🧸', '🌷', '🐱', '🐰', '🍑', '🌙', '🍀', '☁️'];

export function getColorById(colorId: string): ColorTheme {
  return MACARON_PALETTE.find((item) => item.id === colorId) || MACARON_PALETTE[0];
}

export function createDefaultShifts(): ShiftType[] {
  return [
    {
      id: 'shift_day',
      name: '白班',
      shortName: '白班',
      colorId: 'sakura',
      startTime: '08:00',
      endTime: '17:00',
      workHours: 8,
      isRest: false,
      sortOrder: 0,
    },
    {
      id: 'shift_mid',
      name: '中班',
      shortName: '中班',
      colorId: 'matcha',
      startTime: '14:00',
      endTime: '22:00',
      workHours: 8,
      isRest: false,
      sortOrder: 1,
    },
    {
      id: 'shift_night',
      name: '夜班',
      shortName: '夜班',
      colorId: 'lavender',
      startTime: '22:00',
      endTime: '08:00',
      workHours: 10,
      isRest: false,
      sortOrder: 2,
    },
    {
      id: 'shift_rest',
      name: '休息',
      shortName: '休息',
      colorId: 'mint',
      startTime: '',
      endTime: '',
      workHours: 0,
      isRest: true,
      sortOrder: 3,
    },
  ];
}

export interface CyclePresetTemplate {
  id: string;
  name: string;
  desc: string;
  patternLabels: string[];
}

export const CYCLE_PRESETS: CyclePresetTemplate[] = [
  {
    id: 'preset_2_2',
    name: '做二休二',
    desc: '白班 · 白班 · 休息 · 休息',
    patternLabels: ['白班', '白班', '休息', '休息'],
  },
  {
    id: 'preset_dnrr',
    name: '白夜休休',
    desc: '白班 · 夜班 · 休息 · 休息',
    patternLabels: ['白班', '夜班', '休息', '休息'],
  },
  {
    id: 'preset_dmnr',
    name: '早中晚休',
    desc: '白班 · 中班 · 夜班 · 休息',
    patternLabels: ['白班', '中班', '夜班', '休息'],
  },
  {
    id: 'preset_4_3',
    name: '四班三倒',
    desc: '白·白·中·中·夜·夜·休·休',
    patternLabels: ['白班', '白班', '中班', '中班', '夜班', '夜班', '休息', '休息'],
  },
];
