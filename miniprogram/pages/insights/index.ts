import type { AppGlobalData } from '../../app';
import type {
  ColorTheme,
  CycleRule,
  DateKey,
  MonthlyStats,
  MutualRestDay,
  MutualRestSummary,
  PartnerProfile,
  ResolvedSeasonTheme,
  ShiftType,
} from '../../models/types';
import { getCloudSyncService } from '../../services/cloud-sync';
import { getColorById, PARTNER_EMOJIS } from '../../services/palette';
import type { PosterPayload } from '../../services/poster-renderer';
import {
  addDays,
  buildMonthGrid,
  computeMonthlyStats,
  computeMutualRestSummary,
  encodeShareSchedule,
  formatDateKey,
  getDaysInMonth,
  getTodayKey,
  getWeekdayIndex,
  pad2,
  parseDateKey,
  resolveShiftForDate,
} from '../../services/schedule-engine';
import { getScheduleRepository } from '../../services/schedule-repository';
import { getSeasonPalette } from '../../services/season-theme';

const repo = getScheduleRepository();
const cloudSync = getCloudSyncService();

interface PartnerPresetOption {
  id: string;
  name: string;
  desc: string;
}

interface EnrichedPartnerShift extends ShiftType {
  color: ColorTheme;
}

interface PartnerPatternStep {
  stepKey: string;
  shiftId: string;
  shortName: string;
  bg: string;
  text: string;
  border: string;
}

interface PartnerMiniCell {
  date: DateKey;
  dayStr: string;
  isCurrentMonth: boolean;
  isToday: boolean;
  isWeekend: boolean;
  isOverride: boolean;
  shortName: string;
  bg: string;
  text: string;
  border: string;
}

const PARTNER_PRESETS: PartnerPresetOption[] = [
  { id: 'weekend_2', name: '周末双休', desc: '周六、周日休息' },
  { id: 'weekend_1', name: '周日单休', desc: '每周日休息' },
  { id: 'cycle_2_2', name: '做二休二', desc: '白·白·休·休循环' },
  { id: 'cycle_dnrr', name: '白夜休休', desc: '白·夜·休·休循环' },
  { id: 'cycle_dmnr', name: '早中晚休', desc: '白·中·夜·休循环' },
];

function buildPresetPattern(presetId: string, shifts: ShiftType[]): { pattern: string[]; startDate?: DateKey; name: string } {
  const restShift = shifts.find((s) => s.isRest) || shifts[shifts.length - 1];
  const workShifts = shifts.filter((s) => !s.isRest);
  const dayId = (workShifts[0] || shifts[0]).id;
  const midId = (workShifts[1] || workShifts[0] || shifts[0]).id;
  const nightId = (workShifts[2] || workShifts[1] || workShifts[0] || shifts[0]).id;
  const restId = restShift.id;

  if (presetId === 'weekend_2') {
    return {
      pattern: [dayId, dayId, dayId, dayId, dayId, restId, restId],
      startDate: '2024-01-01', // 2024-01-01 为周一，精准对齐周一~周日
      name: '周末双休',
    };
  }
  if (presetId === 'weekend_1') {
    return {
      pattern: [dayId, dayId, dayId, dayId, dayId, dayId, restId],
      startDate: '2024-01-01',
      name: '周日单休',
    };
  }
  if (presetId === 'cycle_2_2') {
    return { pattern: [dayId, dayId, restId, restId], name: '做二休二' };
  }
  if (presetId === 'cycle_dnrr') {
    return { pattern: [dayId, nightId, restId, restId], name: '白夜休休' };
  }
  if (presetId === 'cycle_dmnr') {
    return { pattern: [dayId, midId, nightId, restId], name: '早中晚休' };
  }
  return { pattern: [dayId, dayId, restId, restId], name: '自定义周期' };
}

function detectPresetId(pattern: string[], startDate: DateKey, shifts: ShiftType[]): string {
  for (const preset of PARTNER_PRESETS) {
    const expected = buildPresetPattern(preset.id, shifts);
    const samePattern =
      expected.pattern.length === pattern.length &&
      expected.pattern.every((id, idx) => id === pattern[idx]);
    if (!samePattern) continue;
    if ((preset.id === 'weekend_2' || preset.id === 'weekend_1') && startDate !== '2024-01-01') {
      continue;
    }
    return preset.id;
  }
  return 'custom';
}

function buildPatternSteps(pattern: string[], shifts: EnrichedPartnerShift[]): PartnerPatternStep[] {
  const shiftMap = new Map<string, EnrichedPartnerShift>();
  for (const s of shifts) shiftMap.set(s.id, s);

  return pattern.map((shiftId, idx) => {
    const found = shiftMap.get(shiftId);
    if (!found) {
      return {
        stepKey: `pstep_${idx}_empty`,
        shiftId: '',
        shortName: '空',
        bg: '#F3EEE4',
        text: '#7E6A58',
        border: '#DECDB5',
      };
    }
    return {
      stepKey: `pstep_${idx}_${shiftId}`,
      shiftId,
      shortName: found.shortName,
      bg: found.color.bg,
      text: found.color.text,
      border: found.color.border,
    };
  });
}

function buildPartnerMiniGrid(
  year: number,
  month: number,
  shifts: EnrichedPartnerShift[],
  pattern: string[],
  startDate: DateKey,
  overrides: Record<DateKey, string | null>
): PartnerMiniCell[] {
  const todayKey = getTodayKey();
  const firstDateKey = formatDateKey(year, month, 1);
  const firstWeekday = getWeekdayIndex(firstDateKey);
  const leadingDays = (firstWeekday + 6) % 7; // 周一起始
  const daysInMonth = getDaysInMonth(year, month);
  const totalCells = leadingDays + daysInMonth > 35 ? 42 : 35;
  const gridStartKey = addDays(firstDateKey, -leadingDays);

  const draftRules: CycleRule[] = pattern.length > 0
    ? [
        {
          id: 'draft_rule',
          name: 'draft',
          startDate: startDate || '2024-01-01',
          endDate: '',
          pattern,
          createdAt: Date.now(),
        },
      ]
    : [];

  const cells: PartnerMiniCell[] = [];
  for (let i = 0; i < totalCells; i++) {
    const dateKey = addDays(gridStartKey, i);
    const { year: y, month: m, day: d } = parseDateKey(dateKey);
    const weekday = getWeekdayIndex(dateKey);
    const resolved = resolveShiftForDate(dateKey, shifts, draftRules, overrides);
    const color = resolved.shift ? getColorById(resolved.shift.colorId) : null;
    const isOverride = Object.prototype.hasOwnProperty.call(overrides, dateKey);

    cells.push({
      date: dateKey,
      dayStr: pad2(d),
      isCurrentMonth: y === year && m === month,
      isToday: dateKey === todayKey,
      isWeekend: weekday === 0 || weekday === 6,
      isOverride,
      shortName: resolved.shift ? resolved.shift.shortName : '',
      bg: color ? color.bg : '',
      text: color ? color.text : '',
      border: color ? color.border : '',
    });
  }
  return cells;
}

Page({
  data: {
    activeSegment: 'stats' as 'stats' | 'mutual',
    year: 2026,
    month: 12,
    userName: '我',
    seasonTheme: 'summer' as ResolvedSeasonTheme,

    // 月度统计数据
    stats: null as MonthlyStats | null,
    coveragePercent: 0,

    // 亲友共休数据
    partners: [] as PartnerProfile[],
    selectedPartnerId: '',
    selectedPartner: null as PartnerProfile | null,
    selectedPartnerRuleSummary: '',
    mutualSummary: null as MutualRestSummary | null,
    mutualListMode: 'month' as 'month' | 'upcoming',
    displayMutualList: [] as MutualRestDay[],

    // 添加 / 编辑亲友排班弹窗
    showAddPartnerModal: false,
    editingPartnerId: '',
    partnerModalTab: 'cycle' as 'cycle' | 'daily',
    partnerEmojis: PARTNER_EMOJIS,
    partnerPresets: PARTNER_PRESETS,
    partnerFormName: '',
    partnerFormEmoji: '🧸',
    partnerFormPresetId: 'weekend_2',
    partnerFormStartDate: '2024-01-01',
    partnerFormShifts: [] as EnrichedPartnerShift[],
    partnerFormPattern: [] as string[],
    partnerFormSteps: [] as PartnerPatternStep[],
    partnerFormOverrides: {} as Record<DateKey, string | null>,
    partnerOverrideCount: 0,
    partnerCalYear: 2026,
    partnerCalMonth: 12,
    partnerCalWeekdays: ['一', '二', '三', '四', '五', '六', '日'],
    partnerBrushId: '',
    partnerCalCells: [] as PartnerMiniCell[],

    // 海报导出与年月选择弹窗
    showPosterModal: false,
    showYearMonthModal: false,
    posterPayload: null as PosterPayload | null,
  },

  onLoad() {
    const today = getTodayKey();
    const { year, month } = parseDateKey(today);
    this.setData({ year, month, partnerCalYear: year, partnerCalMonth: month });
    try {
      wx.showShareMenu({ menus: ['shareAppMessage'] });
    } catch {
      // Ignore
    }
  },

  syncTabBarVisibility(forceVisible = false, themeOverride?: ResolvedSeasonTheme) {
    const hidden = forceVisible
      ? false
      : !!(
          this.data.showAddPartnerModal ||
          this.data.showYearMonthModal ||
          this.data.showPosterModal
        );
    const theme = themeOverride || this.data.seasonTheme;
    if (typeof this.getTabBar === 'function') {
      const tabBar = this.getTabBar();
      if (tabBar) {
        tabBar.setData({ selected: 1, hidden, theme });
      }
    }
  },

  onShow() {
    this.refreshData();

    // 若存在绑定云同步码的亲友且云开发已配置，静默拉取对方最新排班
    if (cloudSync.isReadyToSync(repo)) {
      cloudSync.refreshCloudPartners(repo).then((res) => {
        if (res.updatedCount > 0) {
          this.refreshData();
        }
      }).catch(() => {});
    }

    const app = getApp<{ globalData: AppGlobalData }>();
    if (app && app.globalData && app.globalData.pendingEditPartnerId) {
      const targetId = app.globalData.pendingEditPartnerId;
      app.globalData.pendingEditPartnerId = null;
      const target = repo.getPartners().find((p) => p.id === targetId);
      if (target) {
        this.setData(
          { activeSegment: 'mutual', selectedPartnerId: target.id },
          () => {
            this.refreshData();
            this.openPartnerEditor(target);
          }
        );
      }
    }
  },

  onHide() {
    this.syncTabBarVisibility(true);
  },

  buildRuleSummary(partner: PartnerProfile | null): string {
    if (!partner) return '';
    const rule = partner.cycleRules && partner.cycleRules.length > 0
      ? [...partner.cycleRules].sort((a, b) => b.createdAt - a.createdAt)[0]
      : null;
    const overrideCnt = Object.keys(partner.overrides || {}).length;
    const parts: string[] = [];
    if (partner.cloudShareCode) {
      parts.push(`☁️ 云码 ${partner.cloudShareCode}`);
    }
    if (rule && rule.pattern.length > 0) {
      const shiftMap = new Map<string, ShiftType>();
      for (const s of partner.shifts || []) shiftMap.set(s.id, s);
      const seq = rule.pattern.map((id) => shiftMap.get(id)?.shortName || '空').join('·');
      parts.push(rule.name ? `${rule.name}（${seq}）` : `${rule.pattern.length}天循环（${seq}）`);
    }
    if (overrideCnt > 0) {
      parts.push(`已微调 ${overrideCnt} 天`);
    }
    return parts.join(' · ') || '尚未设置周期，点右侧编辑排班';
  },

  refreshData() {
    const db = repo.getDatabase();
    const palette = getSeasonPalette(db.settings.themeMode);
    const shifts = repo.getShifts();
    const { year, month } = this.data;

    const stats = computeMonthlyStats(year, month, shifts, db.cycleRules, db.dayEntries);
    const coveragePercent = stats.totalDays > 0
      ? Math.round((stats.scheduledDays / stats.totalDays) * 100)
      : 0;

    const partners = repo.getPartners();
    let selectedPartnerId = this.data.selectedPartnerId;
    if (!partners.some((p) => p.id === selectedPartnerId)) {
      selectedPartnerId = partners.length > 0 ? partners[0].id : '';
    }
    const selectedPartner = partners.find((p) => p.id === selectedPartnerId) || null;
    const selectedPartnerRuleSummary = this.buildRuleSummary(selectedPartner);

    let mutualSummary: MutualRestSummary | null = null;
    let displayMutualList: MutualRestDay[] = [];
    if (selectedPartner) {
      mutualSummary = computeMutualRestSummary(
        year,
        month,
        shifts,
        db.cycleRules,
        db.dayEntries,
        selectedPartner,
        getTodayKey()
      );
      displayMutualList = this.data.mutualListMode === 'month'
        ? mutualSummary.monthRestDays
        : mutualSummary.upcomingRestDays;
    }

    this.setData(
      {
        userName: db.settings.userName || '我',
        seasonTheme: palette.id,
        stats,
        coveragePercent,
        partners,
        selectedPartnerId,
        selectedPartner,
        selectedPartnerRuleSummary,
        mutualSummary,
        displayMutualList,
      },
      () => this.syncTabBarVisibility(false, palette.id)
    );
  },

  onSwitchSegment(e: WechatMiniprogram.CustomEvent<{}, {}, { seg: 'stats' | 'mutual' }>) {
    this.setData({ activeSegment: e.currentTarget.dataset.seg });
  },

  switchMonth(delta: number) {
    let year = this.data.year;
    let month = this.data.month + delta;
    if (month < 1) {
      month = 12;
      year -= 1;
    } else if (month > 12) {
      month = 1;
      year += 1;
    }
    this.setData({ year, month }, () => this.refreshData());
  },

  onPrevMonth() {
    this.switchMonth(-1);
  },

  onNextMonth() {
    this.switchMonth(1);
  },

  onOpenYearMonthModal() {
    this.setData({ showYearMonthModal: true }, () => this.syncTabBarVisibility());
  },

  onCloseYearMonthModal() {
    this.setData({ showYearMonthModal: false }, () => this.syncTabBarVisibility());
  },

  onSelectYearMonth(e: WechatMiniprogram.CustomEvent<{ year: number; month: number }>) {
    const { year, month } = e.detail;
    this.setData({ year, month, showYearMonthModal: false }, () => {
      this.syncTabBarVisibility();
      this.refreshData();
    });
  },

  /* ==================== 亲友切换与列表模式 ==================== */

  onSelectPartner(e: WechatMiniprogram.CustomEvent<{}, {}, { id: string }>) {
    this.setData({ selectedPartnerId: e.currentTarget.dataset.id }, () => this.refreshData());
  },

  onSwitchMutualListMode(e: WechatMiniprogram.CustomEvent<{}, {}, { mode: 'month' | 'upcoming' }>) {
    const mode = e.currentTarget.dataset.mode;
    const summary = this.data.mutualSummary;
    const displayMutualList = summary
      ? (mode === 'month' ? summary.monthRestDays : summary.upcomingRestDays)
      : [];
    this.setData({ mutualListMode: mode, displayMutualList });
  },

  /* ==================== 添加 / 编辑亲友班表（支持自定义周期 + 按日微调） ==================== */

  getPartnerShiftTemplate(partner: PartnerProfile | null = null): EnrichedPartnerShift[] {
    return repo.getPartnerEditableShifts(partner).map((s) => ({
      ...s,
      color: getColorById(s.colorId),
    }));
  },

  openPartnerEditor(partner: PartnerProfile | null, initialTab: 'cycle' | 'daily' = 'cycle') {
    const today = getTodayKey();
    const enrichedShifts: EnrichedPartnerShift[] = this.getPartnerShiftTemplate(partner);

    let pattern: string[] = [];
    let startDate: DateKey = today;
    let presetId = 'weekend_2';
    let overrides: Record<DateKey, string | null> = {};

    if (partner) {
      const latestRule = partner.cycleRules && partner.cycleRules.length > 0
        ? [...partner.cycleRules].sort((a, b) => b.createdAt - a.createdAt)[0]
        : null;
      pattern = latestRule ? [...latestRule.pattern] : [];
      startDate = latestRule ? latestRule.startDate : today;
      presetId = pattern.length > 0 ? detectPresetId(pattern, startDate, enrichedShifts) : 'custom';
      overrides = { ...(partner.overrides || {}) };
    } else {
      const preset = buildPresetPattern('weekend_2', enrichedShifts);
      pattern = preset.pattern;
      startDate = preset.startDate || today;
      presetId = 'weekend_2';
    }

    const restShift = enrichedShifts.find((s) => s.isRest) || enrichedShifts[0];
    const calYear = this.data.year;
    const calMonth = this.data.month;
    const steps = buildPatternSteps(pattern, enrichedShifts);
    const cells = buildPartnerMiniGrid(calYear, calMonth, enrichedShifts, pattern, startDate, overrides);

    this.setData(
      {
        showAddPartnerModal: true,
        editingPartnerId: partner ? partner.id : '',
        partnerModalTab: initialTab,
        partnerFormName: partner ? partner.name : '',
        partnerFormEmoji: partner
          ? partner.avatarEmoji
          : PARTNER_EMOJIS[this.data.partners.length % PARTNER_EMOJIS.length],
        partnerFormPresetId: presetId,
        partnerFormStartDate: startDate,
        partnerFormShifts: enrichedShifts,
        partnerFormPattern: pattern,
        partnerFormSteps: steps,
        partnerFormOverrides: overrides,
        partnerOverrideCount: Object.keys(overrides).length,
        partnerCalYear: calYear,
        partnerCalMonth: calMonth,
        partnerBrushId: restShift ? restShift.id : '__clear__',
        partnerCalCells: cells,
      },
      () => this.syncTabBarVisibility()
    );
  },

  onOpenAddPartner() {
    this.openPartnerEditor(null, 'cycle');
  },

  onOpenEditPartner() {
    const current = this.data.selectedPartner;
    if (!current) return;
    this.openPartnerEditor(current, 'cycle');
  },

  onOpenEditPartnerDaily() {
    const current = this.data.selectedPartner;
    if (!current) return;
    this.openPartnerEditor(current, 'daily');
  },

  onCloseAddPartner() {
    this.setData({ showAddPartnerModal: false }, () => this.syncTabBarVisibility());
  },

  noop() {},

  onSwitchPartnerModalTab(e: WechatMiniprogram.CustomEvent<{}, {}, { tab: 'cycle' | 'daily' }>) {
    const tab = e.currentTarget.dataset.tab;
    if (tab === 'daily') {
      this.refreshPartnerMiniGrid();
    }
    this.setData({ partnerModalTab: tab });
  },

  refreshPartnerMiniGrid(
    nextYear?: number,
    nextMonth?: number,
    nextPattern?: string[],
    nextStartDate?: DateKey,
    nextOverrides?: Record<DateKey, string | null>
  ) {
    const year = nextYear ?? this.data.partnerCalYear;
    const month = nextMonth ?? this.data.partnerCalMonth;
    const pattern = nextPattern ?? this.data.partnerFormPattern;
    const startDate = nextStartDate ?? this.data.partnerFormStartDate;
    const overrides = nextOverrides ?? this.data.partnerFormOverrides;
    const cells = buildPartnerMiniGrid(
      year,
      month,
      this.data.partnerFormShifts,
      pattern,
      startDate,
      overrides
    );
    this.setData({
      partnerCalYear: year,
      partnerCalMonth: month,
      partnerCalCells: cells,
      partnerOverrideCount: Object.keys(overrides).length,
    });
  },

  onPartnerNameInput(e: WechatMiniprogram.CustomEvent<{ value: string }>) {
    this.setData({ partnerFormName: e.detail.value });
  },

  onSelectPartnerEmoji(e: WechatMiniprogram.CustomEvent<{}, {}, { emoji: string }>) {
    this.setData({ partnerFormEmoji: e.currentTarget.dataset.emoji });
  },

  onSelectPartnerPreset(e: WechatMiniprogram.CustomEvent<{}, {}, { id: string }>) {
    const id = e.currentTarget.dataset.id;
    const shifts = this.data.partnerFormShifts;
    const preset = buildPresetPattern(id, shifts);
    const nextStartDate = preset.startDate
      ? preset.startDate
      : (this.data.partnerFormStartDate === '2024-01-01' ? getTodayKey() : this.data.partnerFormStartDate);
    const steps = buildPatternSteps(preset.pattern, shifts);
    const cells = buildPartnerMiniGrid(
      this.data.partnerCalYear,
      this.data.partnerCalMonth,
      shifts,
      preset.pattern,
      nextStartDate,
      this.data.partnerFormOverrides
    );

    this.setData({
      partnerFormPresetId: id,
      partnerFormPattern: preset.pattern,
      partnerFormSteps: steps,
      partnerFormStartDate: nextStartDate,
      partnerCalCells: cells,
    });
  },

  onAppendPartnerStep(e: WechatMiniprogram.CustomEvent<{}, {}, { id: string }>) {
    const shiftId = e.currentTarget.dataset.id;
    if (this.data.partnerFormPattern.length >= 28) {
      wx.showToast({ title: '单次循环最多 28 天', icon: 'none' });
      return;
    }
    const nextPattern = [...this.data.partnerFormPattern, shiftId];
    const nextStartDate = this.data.partnerFormStartDate === '2024-01-01'
      ? getTodayKey()
      : this.data.partnerFormStartDate;
    const steps = buildPatternSteps(nextPattern, this.data.partnerFormShifts);
    const cells = buildPartnerMiniGrid(
      this.data.partnerCalYear,
      this.data.partnerCalMonth,
      this.data.partnerFormShifts,
      nextPattern,
      nextStartDate,
      this.data.partnerFormOverrides
    );
    this.setData({
      partnerFormPresetId: 'custom',
      partnerFormPattern: nextPattern,
      partnerFormSteps: steps,
      partnerFormStartDate: nextStartDate,
      partnerCalCells: cells,
    });
  },

  onRemovePartnerStep(e: WechatMiniprogram.CustomEvent<{}, {}, { index: number }>) {
    const idx = Number(e.currentTarget.dataset.index);
    const nextPattern = this.data.partnerFormPattern.filter((_, i) => i !== idx);
    const steps = buildPatternSteps(nextPattern, this.data.partnerFormShifts);
    const cells = buildPartnerMiniGrid(
      this.data.partnerCalYear,
      this.data.partnerCalMonth,
      this.data.partnerFormShifts,
      nextPattern,
      this.data.partnerFormStartDate,
      this.data.partnerFormOverrides
    );
    this.setData({
      partnerFormPresetId: 'custom',
      partnerFormPattern: nextPattern,
      partnerFormSteps: steps,
      partnerCalCells: cells,
    });
  },

  onClearPartnerSteps() {
    const cells = buildPartnerMiniGrid(
      this.data.partnerCalYear,
      this.data.partnerCalMonth,
      this.data.partnerFormShifts,
      [],
      this.data.partnerFormStartDate,
      this.data.partnerFormOverrides
    );
    this.setData({
      partnerFormPresetId: 'custom',
      partnerFormPattern: [],
      partnerFormSteps: [],
      partnerCalCells: cells,
    });
  },

  onPartnerStartDateChange(e: WechatMiniprogram.CustomEvent<{ value: DateKey }>) {
    const nextStartDate = e.detail.value;
    const nextPresetId = detectPresetId(
      this.data.partnerFormPattern,
      nextStartDate,
      this.data.partnerFormShifts
    );
    const cells = buildPartnerMiniGrid(
      this.data.partnerCalYear,
      this.data.partnerCalMonth,
      this.data.partnerFormShifts,
      this.data.partnerFormPattern,
      nextStartDate,
      this.data.partnerFormOverrides
    );
    this.setData({
      partnerFormStartDate: nextStartDate,
      partnerFormPresetId: nextPresetId,
      partnerCalCells: cells,
    });
  },

  /* ---- 亲友单日微调小月历 ---- */

  onPartnerCalPrevMonth() {
    let year = this.data.partnerCalYear;
    let month = this.data.partnerCalMonth - 1;
    if (month < 1) {
      month = 12;
      year -= 1;
    }
    this.refreshPartnerMiniGrid(year, month);
  },

  onPartnerCalNextMonth() {
    let year = this.data.partnerCalYear;
    let month = this.data.partnerCalMonth + 1;
    if (month > 12) {
      month = 1;
      year += 1;
    }
    this.refreshPartnerMiniGrid(year, month);
  },

  onSelectPartnerBrush(e: WechatMiniprogram.CustomEvent<{}, {}, { id: string }>) {
    this.setData({ partnerBrushId: e.currentTarget.dataset.id });
  },

  onTapPartnerCalCell(e: WechatMiniprogram.CustomEvent<{}, {}, { date: DateKey; current: boolean }>) {
    const { date, current } = e.currentTarget.dataset;
    if (!date) return;
    if (!current) {
      const { year, month } = parseDateKey(date);
      this.refreshPartnerMiniGrid(year, month);
      return;
    }

    const nextOverrides = { ...this.data.partnerFormOverrides };
    const brush = this.data.partnerBrushId;
    if (brush === '__auto__') {
      delete nextOverrides[date];
    } else if (brush === '__clear__') {
      nextOverrides[date] = null;
    } else {
      nextOverrides[date] = brush;
    }

    this.setData({ partnerFormOverrides: nextOverrides }, () => {
      this.refreshPartnerMiniGrid(undefined, undefined, undefined, undefined, nextOverrides);
    });
  },

  onClearPartnerOverrides() {
    const nextOverrides: Record<DateKey, string | null> = {};
    this.setData({ partnerFormOverrides: nextOverrides }, () => {
      this.refreshPartnerMiniGrid(undefined, undefined, undefined, undefined, nextOverrides);
      wx.showToast({ title: '已清空全部单日微调', icon: 'none' });
    });
  },

  onSavePartner() {
    const name = this.data.partnerFormName.trim();
    if (!name) {
      wx.showToast({ title: '请填写亲友称呼', icon: 'none' });
      return;
    }

    const pattern = this.data.partnerFormPattern;
    const overrides = this.data.partnerFormOverrides;
    if (pattern.length === 0 && Object.keys(overrides).length === 0) {
      wx.showToast({ title: '请至少设置排班周期或按日点选班次', icon: 'none' });
      return;
    }

    const cleanShifts: ShiftType[] = this.data.partnerFormShifts.map(
      ({ color: _color, ...shift }) => shift
    );

    const presetObj = PARTNER_PRESETS.find((p) => p.id === this.data.partnerFormPresetId);
    const ruleName = presetObj ? presetObj.name : `${pattern.length}天自定义周期`;

    const cycleRules: CycleRule[] = pattern.length > 0
      ? [
          {
            id: `prule_${Date.now()}`,
            name: ruleName,
            startDate: this.data.partnerFormStartDate || getTodayKey(),
            endDate: '',
            pattern,
            createdAt: Date.now(),
          },
        ]
      : [];

    const existing = this.data.editingPartnerId
      ? this.data.partners.find((p) => p.id === this.data.editingPartnerId) || null
      : null;

    const saved = repo.upsertPartner({
      id: existing ? existing.id : undefined,
      name,
      avatarEmoji: this.data.partnerFormEmoji,
      colorId: existing ? existing.colorId : 'sakura',
      shifts: cleanShifts,
      cycleRules,
      overrides,
      source: existing ? existing.source : 'manual',
    });

    this.setData(
      {
        showAddPartnerModal: false,
        editingPartnerId: '',
        selectedPartnerId: saved.id,
        activeSegment: 'mutual',
      },
      () => {
        this.syncTabBarVisibility();
        this.refreshData();
      }
    );
    wx.showToast({ title: existing ? `已更新「${name}」排班` : `已添加「${name}」`, icon: 'success' });
  },

  onDeleteEditingPartner() {
    const id = this.data.editingPartnerId;
    if (!id) return;
    const name = this.data.partnerFormName.trim() || '该亲友';
    wx.showModal({
      title: `移除「${name}」？`,
      content: '仅从你的本地列表移除，不影响对方数据。',
      confirmColor: '#D6644B',
      success: (res) => {
        if (res.confirm) {
          repo.deletePartner(id);
          this.setData(
            { showAddPartnerModal: false, editingPartnerId: '' },
            () => {
              this.syncTabBarVisibility();
              this.refreshData();
            }
          );
          wx.showToast({ title: '已移除亲友', icon: 'success' });
        }
      },
    });
  },

  /* ==================== 微信云端亲友绑定与刷新 ==================== */

  onBindCloudPartner() {
    wx.showModal({
      title: '输入亲友 6 位云同步码',
      editable: true,
      placeholderText: '例如：A7K9M2（让TA在「我的」页生成）',
      confirmText: '绑定同步',
      confirmColor: '#52A786',
      success: async (res) => {
        if (!res.confirm || !res.content) return;
        wx.showLoading({ title: '正在拉取TA的班表...' });
        const result = await cloudSync.bindPartnerByShareCode(repo, res.content);
        wx.hideLoading();
        if (result.ok && result.partner) {
          this.setData(
            {
              selectedPartnerId: result.partner.id,
              activeSegment: 'mutual',
            },
            () => this.refreshData()
          );
          wx.showToast({ title: result.message, icon: 'success' });
        } else {
          wx.showToast({ title: result.message, icon: 'none', duration: 2200 });
        }
      },
    });
  },

  async onRefreshCloudPartners() {
    wx.showLoading({ title: '同步云端班表...' });
    const res = await cloudSync.refreshCloudPartners(repo);
    wx.hideLoading();
    this.refreshData();
    wx.showToast({
      title: res.updatedCount > 0 ? `已更新 ${res.updatedCount} 位亲友最新排班` : '已是最新云端排班',
      icon: res.updatedCount > 0 ? 'success' : 'none',
    });
  },

  /* ==================== 海报导出 ==================== */

  onExportMonthlyPoster() {
    const db = repo.getDatabase();
    const shifts = repo.getShifts();
    const { year, month, stats } = this.data;
    if (!stats) return;

    const cells = buildMonthGrid(
      year,
      month,
      shifts,
      db.cycleRules,
      db.dayEntries,
      db.settings,
      getTodayKey()
    );

    const payload: PosterPayload = {
      kind: 'monthly',
      ownerName: db.settings.userName || '我',
      year,
      month,
      weekStartsOn: db.settings.weekStartsOn,
      cells,
      shifts,
      stats,
      seasonTheme: this.data.seasonTheme,
    };

    this.setData({ posterPayload: payload, showPosterModal: true }, () => this.syncTabBarVisibility());
  },

  onExportMutualPoster() {
    const { selectedPartner, mutualSummary, year, month, userName } = this.data;
    if (!selectedPartner || !mutualSummary) return;
    const settings = repo.getSettings();

    const payload: PosterPayload = {
      kind: 'mutual',
      ownerName: userName,
      partnerName: selectedPartner.name,
      partnerEmoji: selectedPartner.avatarEmoji,
      year,
      month,
      weekStartsOn: settings.weekStartsOn,
      todayKey: getTodayKey(),
      summary: mutualSummary,
      seasonTheme: this.data.seasonTheme,
    };

    this.setData({ posterPayload: payload, showPosterModal: true }, () => this.syncTabBarVisibility());
  },

  onClosePosterModal() {
    this.setData({ showPosterModal: false }, () => this.syncTabBarVisibility());
  },

  onShareAppMessage() {
    const db = repo.getDatabase();
    const { year, month } = this.data;
    const payload = encodeShareSchedule(
      db.settings.userName || '好友',
      year,
      month,
      repo.getShifts(),
      db.cycleRules,
      db.dayEntries
    );
    return {
      title: `${db.settings.userName || '我'}的 ${year}年${month}月 排班表，点开自动对比共同休息日`,
      path: `/pages/calendar/index?share=${payload}`,
    };
  },
});
