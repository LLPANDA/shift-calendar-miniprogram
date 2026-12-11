/**
 * 排班日历核心领域模型
 * 面向本地优先 + 未来可无缝平滑迁移至微信云开发（CloudBase）设计
 */

export type DateKey = string; // 'YYYY-MM-DD'

export interface ColorTheme {
  id: string;
  name: string;
  bg: string;       // 实心饱满主色块（高辨识度，白字）
  text: string;     // 实心色块上的高对比文字（纯白 #FFFFFF）
  border: string;   // 同色系深一阶边框
  dot: string;      // 统计条/圆点色
  softBg: string;   // 浅底色（用于标签/选中微底）
  softText: string; // 浅底上的深色文字
}

export interface ShiftType {
  id: string;
  name: string;        // 完整名称，如 "白班"
  shortName: string;   // 1-2字简称，如 "白"
  colorId: string;     // 对应 MACARON_PALETTE 的 id
  startTime: string;   // 'HH:mm'，休息日可为空 ''
  endTime: string;     // 'HH:mm'，支持跨夜如 '22:00' -> '08:00'
  workHours: number;   // 预计工时（小时），休息日为 0
  isRest: boolean;     // 是否计为休息日（用于出勤统计与亲友共同休息日匹配）
  sortOrder: number;
}

export interface CycleRule {
  id: string;
  name: string;          // 规则名称，如 "白夜休休"
  startDate: DateKey;    // 生效开始日期（含）
  endDate: DateKey;      // 生效结束日期（含），为空表示持续生效
  pattern: string[];     // 按天循环的 ShiftType.id 列表（允许 '' 表示未排）
  createdAt: number;
}

export interface DayEntry {
  date: DateKey;
  shiftId?: string | null; // null 表示显式清空周期排班；undefined 表示未覆盖班次
  note?: string;           // 单日备注
  updatedAt: number;
}

export type SeasonThemeMode = 'auto' | 'spring' | 'summer' | 'autumn' | 'winter';
export type ResolvedSeasonTheme = 'spring' | 'summer' | 'autumn' | 'winter';

export interface PartnerProfile {
  id: string;
  name: string;                         // 称呼，如 "伴侣"、"小夏"
  avatarEmoji: string;                  // 治愈系头像贴纸
  colorId: string;                      // 主题色
  shifts: ShiftType[];                  // 对方的班次定义快照
  cycleRules: CycleRule[];              // 对方的周期规则
  overrides: Record<DateKey, string | null>; // 对方的单日覆盖班次
  updatedAt: number;
  source: 'manual' | 'shared';          // 手动维护或通过微信卡片/云端同步导入
  cloudShareCode?: string;              // 若绑定了对方 6 位云同步码，可自动拉取最新班表
}

export interface UserSettings {
  userName: string;           // 我的称呼（用于分享和共休卡片）
  weekStartsOn: 0 | 1;        // 1 = 周一（默认），0 = 周日
  showLunarInCell: boolean;   // 是否在日历格子内直接显示农历
  showHolidayTag: boolean;    // 是否显示法定节假日/休班角标（默认 true）
  themeMode?: SeasonThemeMode; // 星露谷四季主题皮肤（auto / spring / summer / autumn / winter）
  cloudSyncEnabled?: boolean; // 是否开启微信云开发自动同步
  cloudEnvId?: string;        // 微信云开发环境 ID（留空时回退至 config/cloud.ts 默认值）
  cloudShareCode?: string;    // 我的 6 位亲友云同步码（仅共享班次不含私密备注）
}

export interface ScheduleDatabase {
  version: number;
  shifts: ShiftType[];
  cycleRules: CycleRule[];
  dayEntries: Record<DateKey, DayEntry>;
  partners: PartnerProfile[];
  settings: UserSettings;
  updatedAt: number;
}

export interface ResolvedDayShift {
  date: DateKey;
  shift: ShiftType | null;
  source: 'override' | 'cycle' | 'none';
  note: string;
}

export interface CalendarCell {
  date: DateKey;
  year: number;
  month: number;
  day: number;
  dayStr: string;          // 两位补零公历日，如 "01".."31"
  isCurrentMonth: boolean;
  isToday: boolean;
  isWeekend: boolean;
  lunarText: string;       // 简洁农历或节气/传统节日
  lunarTop: string;        // 竖排农历第1字（如 "初" / "冬" / "圣"）
  lunarBottom: string;     // 竖排农历第2字（如 "三" / "至" / "诞"）
  isSpecialLunar: boolean; // 节气或节日（珊瑚红高亮）
  lunarFull: string;       // 完整农历，如 "冬月初二"
  festivalName: string;    // 节日或节气名称（如有）
  holidayTag: '休' | '班' | '';
  shift: ShiftType | null;
  shiftColor: ColorTheme | null;
  source: 'override' | 'cycle' | 'none';
  hasNote: boolean;
  note: string;
  isMutualRest?: boolean;
}

export interface ShiftStatItem {
  shiftId: string;
  shift: ShiftType;
  color: ColorTheme;
  days: number;
  hours: number;
  percentage: number;
}

export interface MonthlyStats {
  year: number;
  month: number;
  totalDays: number;
  scheduledDays: number;
  workDays: number;
  restDays: number;
  totalHours: number;
  breakdown: ShiftStatItem[];
}

export interface MutualRestDay {
  date: DateKey;
  monthDayText: string;   // 如 "12月12日"
  weekdayText: string;    // 如 "周六"
  lunarText: string;
  holidayTag: '休' | '班' | '';
  daysFromToday: number;  // 0 表示今天，>0 表示未来天数
  myShiftName: string;
  partnerShiftName: string;
}

export interface MutualRestSummary {
  partnerId: string;
  partnerName: string;
  monthCount: number;           // 选定月份共同休息天数
  upcomingCount: number;        // 未来60天内共休天数
  nextRestDay: MutualRestDay | null;
  monthRestDays: MutualRestDay[];
  upcomingRestDays: MutualRestDay[];
}

export interface DecodedShareSchedule {
  version: number;
  ownerName: string;
  year: number;
  month: number;
  shifts: ShiftType[];
  cycleRules: CycleRule[];
  overrides: Record<DateKey, string | null>;
}
