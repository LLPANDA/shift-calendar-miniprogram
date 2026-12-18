import type { DateKey } from '../models/types';

/**
 * 离线农历与法定节假日引擎（1900 - 2100 农历 + 2025 - 2027 中国法定节假日及调休）
 * 纯算法实现，零外部依赖、零网络请求
 */

// 1900 - 2100 农历压缩数据表（每项 20 bit：bit19..16 闰月大小，bit15..4 12个月大小，bit3..0 闰月月份）
const LUNAR_INFO: number[] = [
  0x04bd8, 0x04ae0, 0x0a570, 0x054d5, 0x0d260, 0x0d950, 0x16554, 0x056a0, 0x09ad0, 0x055d2,
  0x04ae0, 0x0a5b6, 0x0a4d0, 0x0d250, 0x1d255, 0x0b540, 0x0d6a0, 0x0ada2, 0x095b0, 0x14977,
  0x04970, 0x0a4b0, 0x0b4b5, 0x06a50, 0x06d40, 0x1ab54, 0x02b60, 0x09570, 0x052f2, 0x04970,
  0x06566, 0x0d4a0, 0x0ea50, 0x06e95, 0x05ad0, 0x02b60, 0x186e3, 0x092e0, 0x1c8d7, 0x0c950,
  0x0d4a0, 0x1d8a6, 0x0b550, 0x056a0, 0x1a5b4, 0x025d0, 0x092d0, 0x0d2b2, 0x0a950, 0x0b557,
  0x06ca0, 0x0b550, 0x15355, 0x04da0, 0x0a5b0, 0x14573, 0x052b0, 0x0a9a8, 0x0e950, 0x06aa0,
  0x0aea6, 0x0ab50, 0x04b60, 0x0aae4, 0x0a570, 0x05260, 0x0f263, 0x0d950, 0x05b57, 0x056a0,
  0x096d0, 0x04dd5, 0x04ad0, 0x0a4d0, 0x0d4d4, 0x0d250, 0x0d558, 0x0b540, 0x0b6a0, 0x195a6,
  0x095b0, 0x049b0, 0x0a974, 0x0a4b0, 0x0b27a, 0x06a50, 0x06d40, 0x0af46, 0x0ab60, 0x09570,
  0x04af5, 0x04970, 0x064b0, 0x074a3, 0x0ea50, 0x06b58, 0x05ac0, 0x0ab60, 0x096d5, 0x092e0,
  0x0c960, 0x0d954, 0x0d4a0, 0x0da50, 0x07552, 0x056a0, 0x0abb7, 0x025d0, 0x092d0, 0x0cab5,
  0x0a950, 0x0b4a0, 0x0baa4, 0x0ad50, 0x055d9, 0x04ba0, 0x0a5b0, 0x15176, 0x052b0, 0x0a930,
  0x07954, 0x06aa0, 0x0ad50, 0x05b52, 0x04b60, 0x0a6e6, 0x0a4e0, 0x0d260, 0x0ea65, 0x0d530,
  0x05aa0, 0x076a3, 0x096d0, 0x04afb, 0x04ad0, 0x0a4d0, 0x1d0b6, 0x0d250, 0x0d520, 0x0dd45,
  0x0b5a0, 0x056d0, 0x055b2, 0x049b0, 0x0a577, 0x0a4b0, 0x0aa50, 0x1b255, 0x06d20, 0x0ada0,
  0x14b63, 0x09370, 0x049f8, 0x04970, 0x064b0, 0x168a6, 0x0ea50, 0x06b20, 0x1a6c4, 0x0aae0,
  0x092e0, 0x0d2e3, 0x0c960, 0x0d557, 0x0d4a0, 0x0da50, 0x05d55, 0x056a0, 0x0a6d0, 0x055d4,
  0x052d0, 0x0a9b8, 0x0a950, 0x0b4a0, 0x0b6a6, 0x0ad50, 0x055a0, 0x0aba4, 0x0a5b0, 0x052b0,
  0x0b273, 0x06930, 0x07337, 0x06aa0, 0x0ad50, 0x14b55, 0x04b60, 0x0a570, 0x054e4, 0x0d160,
  0x0e968, 0x0d520, 0x0daa0, 0x16aa6, 0x056d0, 0x04ae0, 0x0a9d4, 0x0a2d0, 0x0d150, 0x0f252,
  0x0d520,
];

const LUNAR_MONTH_NAMES = ['正', '二', '三', '四', '五', '六', '七', '八', '九', '十', '冬', '腊'];
const LUNAR_DAY_PREFIX = ['初', '十', '廿', '三'];
const LUNAR_DAY_NUMS = ['日', '一', '二', '三', '四', '五', '六', '七', '八', '九', '十'];

const LUNAR_FESTIVALS: Record<string, string> = {
  '1-1': '春节',
  '1-15': '元宵',
  '5-5': '端午',
  '7-7': '七夕',
  '8-15': '中秋',
  '9-9': '重阳',
  '12-8': '腊八',
};

const SOLAR_TERM_NAMES = [
  '小寒', '大寒', '立春', '雨水', '惊蛰', '春分',
  '清明', '谷雨', '立夏', '小满', '芒种', '夏至',
  '小暑', '大暑', '立秋', '处暑', '白露', '秋分',
  '寒露', '霜降', '立冬', '小雪', '大雪', '冬至',
];

const SOLAR_TERM_INFO = [
  0, 21208, 42467, 63836, 85337, 107014,
  128867, 150921, 173149, 195551, 218072, 240693,
  263343, 285989, 308563, 331033, 353350, 375494,
  397447, 419210, 440795, 462224, 483532, 504758,
];

function getSolarTerm(year: number, month: number, day: number): string {
  const baseUtc = Date.UTC(1900, 0, 6, 2, 5);
  const idx1 = (month - 1) * 2;
  const idx2 = idx1 + 1;
  for (const idx of [idx1, idx2]) {
    const dt = new Date(31556925974.7 * (year - 1900) + SOLAR_TERM_INFO[idx] * 60000 + baseUtc);
    if (dt.getUTCMonth() + 1 === month && dt.getUTCDate() === day) {
      return SOLAR_TERM_NAMES[idx];
    }
  }
  return '';
}

const SOLAR_FESTIVALS: Record<string, string> = {
  '01-01': '元旦',
  '02-14': '情人',
  '03-08': '妇女',
  '05-01': '劳动',
  '06-01': '儿童',
  '10-01': '国庆',
  '12-24': '平安',
  '12-25': '圣诞',
};

/**
 * 2025 - 2027 中国法定节假日及调休安排（'休' / '班'）
 */
const HOLIDAY_MAP: Record<DateKey, '休' | '班'> = {
  // 2025
  '2025-01-01': '休',
  '2025-01-26': '班',
  '2025-01-28': '休', '2025-01-29': '休', '2025-01-30': '休', '2025-01-31': '休',
  '2025-02-01': '休', '2025-02-02': '休', '2025-02-03': '休', '2025-02-04': '休',
  '2025-02-08': '班',
  '2025-04-04': '休', '2025-04-05': '休', '2025-04-06': '休',
  '2025-04-27': '班',
  '2025-05-01': '休', '2025-05-02': '休', '2025-05-03': '休', '2025-05-04': '休', '2025-05-05': '休',
  '2025-05-31': '休', '2025-06-01': '休', '2025-06-02': '休',
  '2025-09-28': '班',
  '2025-10-01': '休', '2025-10-02': '休', '2025-10-03': '休', '2025-10-04': '休',
  '2025-10-05': '休', '2025-10-06': '休', '2025-10-07': '休', '2025-10-08': '休',
  '2025-10-11': '班',

  // 2026
  '2026-01-01': '休', '2026-01-02': '休', '2026-01-03': '休',
  '2026-01-04': '班',
  '2026-02-14': '班',
  '2026-02-15': '休', '2026-02-16': '休', '2026-02-17': '休', '2026-02-18': '休',
  '2026-02-19': '休', '2026-02-20': '休', '2026-02-21': '休', '2026-02-22': '休', '2026-02-23': '休',
  '2026-02-28': '班',
  '2026-04-04': '休', '2026-04-05': '休', '2026-04-06': '休',
  '2026-05-01': '休', '2026-05-02': '休', '2026-05-03': '休', '2026-05-04': '休', '2026-05-05': '休',
  '2026-05-09': '班',
  '2026-06-19': '休', '2026-06-20': '休', '2026-06-21': '休',
  '2026-09-20': '班',
  '2026-09-25': '休', '2026-09-26': '休', '2026-09-27': '休',
  '2026-10-01': '休', '2026-10-02': '休', '2026-10-03': '休', '2026-10-04': '休',
  '2026-10-05': '休', '2026-10-06': '休', '2026-10-07': '休',
  '2026-10-10': '班',

  // 2027（依据国务院办公厅《关于2027年部分节假日安排的通知》国办发明电〔2026〕10号）
  '2027-01-01': '休', '2027-01-02': '休', '2027-01-03': '休',
  '2027-01-31': '班',
  '2027-02-05': '休', '2027-02-06': '休', '2027-02-07': '休', '2027-02-08': '休',
  '2027-02-09': '休', '2027-02-10': '休', '2027-02-11': '休', '2027-02-12': '休', '2027-02-13': '休',
  '2027-02-14': '班',
  '2027-04-03': '休', '2027-04-04': '休', '2027-04-05': '休',
  '2027-05-01': '休', '2027-05-02': '休', '2027-05-03': '休', '2027-05-04': '休', '2027-05-05': '休',
  '2027-05-08': '班',
  '2027-06-09': '休',
  '2027-09-15': '休',
  '2027-09-26': '班',
  '2027-10-01': '休', '2027-10-02': '休', '2027-10-03': '休', '2027-10-04': '休',
  '2027-10-05': '休', '2027-10-06': '休', '2027-10-07': '休',
  '2027-10-09': '班',
};

function getLeapMonth(year: number): number {
  return LUNAR_INFO[year - 1900] & 0xf;
}

function getLeapDays(year: number): number {
  if (getLeapMonth(year)) {
    return (LUNAR_INFO[year - 1900] & 0x10000) ? 30 : 29;
  }
  return 0;
}

function getMonthDays(year: number, month: number): number {
  return (LUNAR_INFO[year - 1900] & (0x10000 >> month)) ? 30 : 29;
}

function getLunarYearDays(year: number): number {
  let sum = 348;
  for (let mask = 0x8000; mask > 0x8; mask >>= 1) {
    sum += (LUNAR_INFO[year - 1900] & mask) ? 1 : 0;
  }
  return sum + getLeapDays(year);
}

function formatLunarDay(day: number): string {
  if (day === 10) return '初十';
  if (day === 20) return '二十';
  if (day === 30) return '三十';
  const prefix = LUNAR_DAY_PREFIX[Math.floor(day / 10)];
  const suffix = LUNAR_DAY_NUMS[day % 10];
  return `${prefix}${suffix}`;
}

const REMOTE_HOLIDAY_STORAGE_KEY = 'shift_calendar_remote_holidays_v1';
const DATE_KEY_RE = /^\d{4}-\d{2}-\d{2}$/;
let remoteHolidayMap: Record<DateKey, '休' | '班'> = {};

export function hydrateCachedRemoteHolidays(): number {
  try {
    if (typeof wx !== 'undefined' && typeof wx.getStorageSync === 'function') {
      const cached = wx.getStorageSync(REMOTE_HOLIDAY_STORAGE_KEY);
      if (cached && typeof cached === 'object') {
        return setRemoteHolidays(cached as Record<DateKey, '休' | '班'>, false);
      }
    }
  } catch {
    // Ignore storage errors
  }
  return Object.keys(remoteHolidayMap).length;
}

export function setRemoteHolidays(
  entries: Record<string, string>,
  persist = true
): number {
  const cleaned: Record<DateKey, '休' | '班'> = {};
  for (const key of Object.keys(entries || {})) {
    const val = entries[key];
    if (DATE_KEY_RE.test(key) && (val === '休' || val === '班')) {
      cleaned[key] = val;
    }
  }
  remoteHolidayMap = cleaned;
  if (persist) {
    try {
      if (typeof wx !== 'undefined' && typeof wx.setStorageSync === 'function') {
        wx.setStorageSync(REMOTE_HOLIDAY_STORAGE_KEY, cleaned);
      }
    } catch {
      // Ignore storage errors
    }
  }
  return Object.keys(cleaned).length;
}

export function getHolidayCoverageSummary(): {
  builtInRange: string;
  extraYears: number[];
  totalExtraDays: number;
} {
  const yearSet = new Set<number>();
  const keys = Object.keys(remoteHolidayMap);
  for (const k of keys) {
    const y = parseInt(k.slice(0, 4), 10);
    if (!Number.isNaN(y) && y > 2027) {
      yearSet.add(y);
    }
  }
  return {
    builtInRange: '2025–2027',
    extraYears: Array.from(yearSet).sort((a, b) => a - b),
    totalExtraDays: keys.length,
  };
}

export interface LunarDateInfo {
  lunarYear: number;
  lunarMonth: number;
  lunarDay: number;
  isLeap: boolean;
  monthText: string;  // 如 "冬月" / "闰六月"
  dayText: string;    // 如 "初二"
  fullText: string;   // 如 "冬月初二"
  shortText: string;  // 用于日历格：节日 > 初一月名 > 日期名
  festivalName: string;
  holidayTag: '休' | '班' | '';
}

function pad2(n: number): string {
  return n < 10 ? `0${n}` : `${n}`;
}

export function getCalendarMeta(year: number, month: number, day: number): LunarDateInfo {
  const dateKey: DateKey = `${year}-${pad2(month)}-${pad2(day)}`;
  const holidayTag = remoteHolidayMap[dateKey] || HOLIDAY_MAP[dateKey] || '';
  const solarKey = `${pad2(month)}-${pad2(day)}`;

  // 基准日：1900-01-31 为农历 1900 年正月初一
  const baseUtc = Date.UTC(1900, 0, 31);
  const targetUtc = Date.UTC(year, month - 1, day);
  let offset = Math.floor((targetUtc - baseUtc) / 86400000);

  if (offset < 0 || year < 1900 || year > 2100) {
    return {
      lunarYear: year,
      lunarMonth: month,
      lunarDay: day,
      isLeap: false,
      monthText: '',
      dayText: '',
      fullText: '',
      shortText: '',
      festivalName: SOLAR_FESTIVALS[solarKey] || '',
      holidayTag,
    };
  }

  let lunarYear = 1900;
  let daysInYear = 0;
  while (lunarYear < 2101 && offset > 0) {
    daysInYear = getLunarYearDays(lunarYear);
    if (offset < daysInYear) {
      break;
    }
    offset -= daysInYear;
    lunarYear++;
  }

  const leapMonth = getLeapMonth(lunarYear);
  let isLeap = false;
  let lunarMonth = 1;
  let daysInMonth = 0;

  while (lunarMonth <= 12 && offset >= 0) {
    if (leapMonth > 0 && lunarMonth === leapMonth + 1 && !isLeap) {
      --lunarMonth;
      isLeap = true;
      daysInMonth = getLeapDays(lunarYear);
    } else {
      daysInMonth = getMonthDays(lunarYear, lunarMonth);
    }

    if (offset < daysInMonth) {
      break;
    }
    offset -= daysInMonth;

    if (isLeap && lunarMonth === leapMonth) {
      isLeap = false;
    }
    lunarMonth++;
  }

  const lunarDay = offset + 1;
  const monthText = `${isLeap ? '闰' : ''}${LUNAR_MONTH_NAMES[lunarMonth - 1]}月`;
  const dayText = formatLunarDay(lunarDay);
  const fullText = `${monthText}${dayText}`;

  // 检查除夕、农历传统节日、公历节日及 24 节气
  let festivalName = '';
  const solarTerm = getSolarTerm(year, month, day);
  if (!isLeap && lunarMonth === 12 && lunarDay === getMonthDays(lunarYear, 12)) {
    festivalName = '除夕';
  } else if (!isLeap && LUNAR_FESTIVALS[`${lunarMonth}-${lunarDay}`]) {
    festivalName = LUNAR_FESTIVALS[`${lunarMonth}-${lunarDay}`];
  } else if (SOLAR_FESTIVALS[solarKey]) {
    festivalName = SOLAR_FESTIVALS[solarKey];
  } else if (solarTerm) {
    festivalName = solarTerm;
  }

  const shortText = festivalName || (lunarDay === 1 ? monthText : dayText);

  return {
    lunarYear,
    lunarMonth,
    lunarDay,
    isLeap,
    monthText,
    dayText,
    fullText,
    shortText,
    festivalName,
    holidayTag,
  };
}
