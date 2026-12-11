import type {
  CalendarCell,
  CycleRule,
  DateKey,
  DayEntry,
  DecodedShareSchedule,
  MonthlyStats,
  MutualRestDay,
  MutualRestSummary,
  PartnerProfile,
  ResolvedDayShift,
  ShiftStatItem,
  ShiftType,
  UserSettings,
} from '../models/types';
import { getCalendarMeta } from './calendar-meta';
import { getColorById } from './palette';

const WEEKDAY_NAMES = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];

export function pad2(n: number): string {
  return n < 10 ? `0${n}` : `${n}`;
}

export function formatDateKey(year: number, month: number, day: number): DateKey {
  return `${year}-${pad2(month)}-${pad2(day)}`;
}

export function getTodayKey(now: Date = new Date()): DateKey {
  return formatDateKey(now.getFullYear(), now.getMonth() + 1, now.getDate());
}

export function parseDateKey(dateKey: DateKey): { year: number; month: number; day: number } {
  const [y, m, d] = dateKey.split('-').map((n) => parseInt(n, 10));
  return { year: y, month: m, day: d };
}

export function toUtcDayIndex(dateKey: DateKey): number {
  const { year, month, day } = parseDateKey(dateKey);
  return Math.floor(Date.UTC(year, month - 1, day) / 86400000);
}

export function diffDays(startKey: DateKey, endKey: DateKey): number {
  return toUtcDayIndex(endKey) - toUtcDayIndex(startKey);
}

export function addDays(dateKey: DateKey, delta: number): DateKey {
  const { year, month, day } = parseDateKey(dateKey);
  const dt = new Date(Date.UTC(year, month - 1, day + delta));
  return formatDateKey(dt.getUTCFullYear(), dt.getUTCMonth() + 1, dt.getUTCDate());
}

export function getDaysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

export function getWeekdayIndex(dateKey: DateKey): number {
  const { year, month, day } = parseDateKey(dateKey);
  return new Date(Date.UTC(year, month - 1, day)).getUTCDay();
}

export function getWeekdayLabel(dateKey: DateKey): string {
  return WEEKDAY_NAMES[getWeekdayIndex(dateKey)];
}

/**
 * 根据起止时间计算单班工时（自动处理跨夜班如 22:00 -> 08:00）
 */
export function calculateShiftHours(startTime: string, endTime: string, isRest: boolean): number {
  if (isRest || !startTime || !endTime) {
    return 0;
  }
  const [sh, sm] = startTime.split(':').map((n) => parseInt(n, 10));
  const [eh, em] = endTime.split(':').map((n) => parseInt(n, 10));
  if (Number.isNaN(sh) || Number.isNaN(sm) || Number.isNaN(eh) || Number.isNaN(em)) {
    return 0;
  }
  const startMin = sh * 60 + sm;
  let endMin = eh * 60 + em;
  if (endMin <= startMin) {
    endMin += 24 * 60; // 跨夜班次
  }
  return Math.round(((endMin - startMin) / 60) * 10) / 10;
}

/**
 * 解析某一天的最终生效班次
 * 优先级：单日手动覆盖 (override) > 最新创建的生效周期规则 (cycleRule) > 未排班
 */
export function resolveShiftForDate(
  dateKey: DateKey,
  shifts: ShiftType[],
  cycleRules: CycleRule[],
  overrides: Record<DateKey, string | null | undefined>,
  notes?: Record<DateKey, string | undefined>
): ResolvedDayShift {
  const shiftMap = new Map<string, ShiftType>();
  for (const s of shifts) {
    shiftMap.set(s.id, s);
  }

  const note = notes && notes[dateKey] ? notes[dateKey] || '' : '';

  if (Object.prototype.hasOwnProperty.call(overrides, dateKey)) {
    const overrideShiftId = overrides[dateKey];
    if (overrideShiftId === null) {
      return { date: dateKey, shift: null, source: 'override', note };
    }
    if (typeof overrideShiftId === 'string' && overrideShiftId.length > 0) {
      const found = shiftMap.get(overrideShiftId) || null;
      return { date: dateKey, shift: found, source: 'override', note };
    }
  }

  // 按创建时间倒序匹配最新生效的周期规则
  const sortedRules = [...cycleRules].sort((a, b) => b.createdAt - a.createdAt);
  for (const rule of sortedRules) {
    if (!rule.pattern || rule.pattern.length === 0) continue;
    if (dateKey < rule.startDate) continue;
    if (rule.endDate && dateKey > rule.endDate) continue;

    const delta = diffDays(rule.startDate, dateKey);
    const idx = ((delta % rule.pattern.length) + rule.pattern.length) % rule.pattern.length;
    const shiftId = rule.pattern[idx];
    if (!shiftId) {
      return { date: dateKey, shift: null, source: 'cycle', note };
    }
    const shift = shiftMap.get(shiftId) || null;
    if (shift) {
      return { date: dateKey, shift, source: 'cycle', note };
    }
  }

  return { date: dateKey, shift: null, source: 'none', note };
}

/**
 * 将 DayEntry 映射拆分为 overrides 与 notes 供通用解析器使用
 */
export function extractOverridesAndNotes(dayEntries: Record<DateKey, DayEntry>): {
  overrides: Record<DateKey, string | null | undefined>;
  notes: Record<DateKey, string | undefined>;
} {
  const overrides: Record<DateKey, string | null | undefined> = {};
  const notes: Record<DateKey, string | undefined> = {};
  for (const key of Object.keys(dayEntries)) {
    const entry = dayEntries[key];
    if (!entry) continue;
    if (entry.shiftId !== undefined) {
      overrides[key] = entry.shiftId;
    }
    if (entry.note) {
      notes[key] = entry.note;
    }
  }
  return { overrides, notes };
}

/**
 * 构建单月日历网格（动态 35 或 42 格，保持日系简洁紧凑留白）
 */
export function buildMonthGrid(
  year: number,
  month: number,
  shifts: ShiftType[],
  cycleRules: CycleRule[],
  dayEntries: Record<DateKey, DayEntry>,
  settings: UserSettings,
  todayKey: DateKey = getTodayKey()
): CalendarCell[] {
  const { overrides, notes } = extractOverridesAndNotes(dayEntries);
  const firstDateKey = formatDateKey(year, month, 1);
  const firstWeekday = getWeekdayIndex(firstDateKey); // 0=周日..6=周六
  const leadingDays = settings.weekStartsOn === 1
    ? (firstWeekday + 6) % 7
    : firstWeekday;

  const daysInMonth = getDaysInMonth(year, month);
  const totalCells = leadingDays + daysInMonth > 35 ? 42 : 35;
  const gridStartKey = addDays(firstDateKey, -leadingDays);

  const cells: CalendarCell[] = [];
  for (let i = 0; i < totalCells; i++) {
    const dateKey = addDays(gridStartKey, i);
    const { year: y, month: m, day: d } = parseDateKey(dateKey);
    const weekday = getWeekdayIndex(dateKey);
    const meta = getCalendarMeta(y, m, d);
    const resolved = resolveShiftForDate(dateKey, shifts, cycleRules, overrides, notes);

    const cleanLunar = (meta.shortText || '').replace(/^闰/, '');
    cells.push({
      date: dateKey,
      year: y,
      month: m,
      day: d,
      dayStr: pad2(d),
      isCurrentMonth: y === year && m === month,
      isToday: dateKey === todayKey,
      isWeekend: weekday === 0 || weekday === 6,
      lunarText: meta.shortText,
      lunarTop: cleanLunar.slice(0, 1),
      lunarBottom: cleanLunar.slice(1, 2),
      isSpecialLunar: meta.festivalName.length > 0,
      lunarFull: meta.fullText,
      festivalName: meta.festivalName,
      holidayTag: settings.showHolidayTag ? meta.holidayTag : '',
      shift: resolved.shift,
      shiftColor: resolved.shift ? getColorById(resolved.shift.colorId) : null,
      source: resolved.source,
      hasNote: resolved.note.trim().length > 0,
      note: resolved.note,
    });
  }

  return cells;
}

/**
 * 计算月度出勤、休息与工时统计
 */
export function computeMonthlyStats(
  year: number,
  month: number,
  shifts: ShiftType[],
  cycleRules: CycleRule[],
  dayEntries: Record<DateKey, DayEntry>
): MonthlyStats {
  const { overrides } = extractOverridesAndNotes(dayEntries);
  const totalDays = getDaysInMonth(year, month);
  const countMap = new Map<string, number>();

  let scheduledDays = 0;
  let workDays = 0;
  let restDays = 0;
  let totalHours = 0;

  for (let day = 1; day <= totalDays; day++) {
    const dateKey = formatDateKey(year, month, day);
    const resolved = resolveShiftForDate(dateKey, shifts, cycleRules, overrides);
    if (resolved.shift) {
      scheduledDays++;
      const s = resolved.shift;
      countMap.set(s.id, (countMap.get(s.id) || 0) + 1);
      if (s.isRest) {
        restDays++;
      } else {
        workDays++;
        totalHours += s.workHours;
      }
    }
  }

  totalHours = Math.round(totalHours * 10) / 10;

  const breakdown: ShiftStatItem[] = [...shifts]
    .sort((a, b) => a.sortOrder - b.sortOrder)
    .map((shift) => {
      const days = countMap.get(shift.id) || 0;
      const hours = shift.isRest ? 0 : Math.round(days * shift.workHours * 10) / 10;
      const percentage = scheduledDays > 0 ? Math.round((days / scheduledDays) * 100) : 0;
      return {
        shiftId: shift.id,
        shift,
        color: getColorById(shift.colorId),
        days,
        hours,
        percentage,
      };
    })
    .filter((item) => item.days > 0);

  return {
    year,
    month,
    totalDays,
    scheduledDays,
    workDays,
    restDays,
    totalHours,
    breakdown,
  };
}

/**
 * 计算我与亲友的共同休息日（指定月份 + 未来60天倒计时）
 */
export function computeMutualRestSummary(
  year: number,
  month: number,
  myShifts: ShiftType[],
  myCycleRules: CycleRule[],
  myDayEntries: Record<DateKey, DayEntry>,
  partner: PartnerProfile,
  todayKey: DateKey = getTodayKey()
): MutualRestSummary {
  const { overrides: myOverrides } = extractOverridesAndNotes(myDayEntries);

  const checkMutualRest = (dateKey: DateKey): MutualRestDay | null => {
    const mine = resolveShiftForDate(dateKey, myShifts, myCycleRules, myOverrides);
    const theirs = resolveShiftForDate(
      dateKey,
      partner.shifts,
      partner.cycleRules,
      partner.overrides
    );
    if (!mine.shift || !theirs.shift) return null;
    if (!mine.shift.isRest || !theirs.shift.isRest) return null;

    const { year: y, month: m, day: d } = parseDateKey(dateKey);
    const meta = getCalendarMeta(y, m, d);
    return {
      date: dateKey,
      monthDayText: `${m}月${d}日`,
      weekdayText: getWeekdayLabel(dateKey),
      lunarText: meta.shortText || meta.fullText,
      holidayTag: meta.holidayTag,
      daysFromToday: diffDays(todayKey, dateKey),
      myShiftName: mine.shift.name,
      partnerShiftName: theirs.shift.name,
    };
  };

  // 1. 当前所选月份的全部共休日
  const daysInMonth = getDaysInMonth(year, month);
  const monthRestDays: MutualRestDay[] = [];
  for (let d = 1; d <= daysInMonth; d++) {
    const item = checkMutualRest(formatDateKey(year, month, d));
    if (item) {
      monthRestDays.push(item);
    }
  }

  // 2. 从今天起未来 60 天内的即将到来的共休日
  const upcomingRestDays: MutualRestDay[] = [];
  for (let offset = 0; offset <= 60; offset++) {
    const item = checkMutualRest(addDays(todayKey, offset));
    if (item) {
      upcomingRestDays.push(item);
    }
  }

  return {
    partnerId: partner.id,
    partnerName: partner.name,
    monthCount: monthRestDays.length,
    upcomingCount: upcomingRestDays.length,
    nextRestDay: upcomingRestDays.length > 0 ? upcomingRestDays[0] : null,
    monthRestDays,
    upcomingRestDays,
  };
}

/**
 * 紧凑型轻量分享编码（用于微信转发卡片 path 参数，零后端即可传递月度班表 + 周期规则）
 * 格式：JSON 压缩结构 -> URI 编码
 */
export function encodeShareSchedule(
  ownerName: string,
  year: number,
  month: number,
  shifts: ShiftType[],
  cycleRules: CycleRule[],
  dayEntries: Record<DateKey, DayEntry>
): string {
  const { overrides } = extractOverridesAndNotes(dayEntries);
  const daysInMonth = getDaysInMonth(year, month);

  // 导出紧凑班次字典：[id, name, shortName, colorId, startTime, endTime, isRest(1/0)]
  const compactShifts = shifts.map((s) => [
    s.id,
    s.name,
    s.shortName,
    s.colorId,
    s.startTime,
    s.endTime,
    s.isRest ? 1 : 0,
  ]);

  // 导出当月每日最终班次索引（-1 表示未排），保证对方打开 100% 精准还原当月排班
  const shiftIndexMap = new Map<string, number>();
  shifts.forEach((s, idx) => shiftIndexMap.set(s.id, idx));

  const monthIndices: number[] = [];
  for (let d = 1; d <= daysInMonth; d++) {
    const dateKey = formatDateKey(year, month, d);
    const resolved = resolveShiftForDate(dateKey, shifts, cycleRules, overrides);
    if (resolved.shift && shiftIndexMap.has(resolved.shift.id)) {
      monthIndices.push(shiftIndexMap.get(resolved.shift.id)!);
    } else {
      monthIndices.push(-1);
    }
  }

  // 同时附带最近一条周期规则，方便跨月继续推算共休
  const latestRule = [...cycleRules].sort((a, b) => b.createdAt - a.createdAt)[0];
  const compactRule = latestRule
    ? [
        latestRule.name,
        latestRule.startDate,
        latestRule.endDate,
        latestRule.pattern.map((sid) => (shiftIndexMap.has(sid) ? shiftIndexMap.get(sid)! : -1)),
      ]
    : null;

  const payload = {
    v: 1,
    n: ownerName || '好友',
    y: year,
    m: month,
    s: compactShifts,
    d: monthIndices,
    r: compactRule,
  };

  return encodeURIComponent(JSON.stringify(payload));
}

/**
 * 解码微信分享卡片传来的轻量班表快照
 */
export function decodeShareSchedule(encoded: string): DecodedShareSchedule | null {
  try {
    const rawStr = encoded.trim().startsWith('{') ? encoded.trim() : decodeURIComponent(encoded.trim());
    const data = JSON.parse(rawStr);
    if (!data || data.v !== 1 || !Array.isArray(data.s) || !Array.isArray(data.d)) {
      return null;
    }

    const shifts: ShiftType[] = data.s.map((row: any[], idx: number) => {
      const startTime = typeof row[4] === 'string' ? row[4] : '';
      const endTime = typeof row[5] === 'string' ? row[5] : '';
      const isRest = row[6] === 1;
      return {
        id: String(row[0] || `shared_${idx}`),
        name: String(row[1] || '班次'),
        shortName: String(row[2] || '班'),
        colorId: String(row[3] || 'sky'),
        startTime,
        endTime,
        workHours: calculateShiftHours(startTime, endTime, isRest),
        isRest,
        sortOrder: idx,
      };
    });

    const year = Number(data.y);
    const month = Number(data.m);
    const overrides: Record<DateKey, string | null> = {};
    data.d.forEach((shiftIdx: number, idx: number) => {
      const dateKey = formatDateKey(year, month, idx + 1);
      if (shiftIdx >= 0 && shifts[shiftIdx]) {
        overrides[dateKey] = shifts[shiftIdx].id;
      } else {
        overrides[dateKey] = null;
      }
    });

    const cycleRules: CycleRule[] = [];
    if (Array.isArray(data.r) && Array.isArray(data.r[3])) {
      cycleRules.push({
        id: `shared_rule_${Date.now()}`,
        name: String(data.r[0] || '共享周期'),
        startDate: String(data.r[1] || formatDateKey(year, month, 1)),
        endDate: String(data.r[2] || ''),
        pattern: data.r[3].map((idx: number) => (idx >= 0 && shifts[idx] ? shifts[idx].id : '')),
        createdAt: Date.now(),
      });
    }

    return {
      version: 1,
      ownerName: String(data.n || '好友'),
      year,
      month,
      shifts,
      cycleRules,
      overrides,
    };
  } catch {
    return null;
  }
}
