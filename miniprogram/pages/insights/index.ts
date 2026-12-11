import {
  CycleRule,
  DateKey,
  MonthlyStats,
  MutualRestDay,
  MutualRestSummary,
  PartnerProfile,
} from '../../models/types';
import { createDefaultShifts, PARTNER_EMOJIS } from '../../services/palette';
import { PosterPayload } from '../../services/poster-renderer';
import {
  buildMonthGrid,
  computeMonthlyStats,
  computeMutualRestSummary,
  encodeShareSchedule,
  getTodayKey,
  parseDateKey,
} from '../../services/schedule-engine';
import { getScheduleRepository } from '../../services/schedule-repository';

const repo = getScheduleRepository();

interface PartnerPresetOption {
  id: string;
  name: string;
  desc: string;
}

const PARTNER_PRESETS: PartnerPresetOption[] = [
  { id: 'weekend_2', name: '周末双休', desc: '周六、周日休息' },
  { id: 'weekend_1', name: '周日单休', desc: '每周日休息' },
  { id: 'cycle_2_2', name: '做二休二', desc: '白·白·休·休循环' },
  { id: 'cycle_dnrr', name: '白夜休休', desc: '白·夜·休·休循环' },
  { id: 'cycle_dmnr', name: '早中晚休', desc: '白·中·夜·休循环' },
];

Page({
  data: {
    activeSegment: 'stats' as 'stats' | 'mutual',
    year: 2026,
    month: 12,
    userName: '我',

    // 月度统计数据
    stats: null as MonthlyStats | null,
    coveragePercent: 0,

    // 亲友共休数据
    partners: [] as PartnerProfile[],
    selectedPartnerId: '',
    selectedPartner: null as PartnerProfile | null,
    mutualSummary: null as MutualRestSummary | null,
    mutualListMode: 'month' as 'month' | 'upcoming',
    displayMutualList: [] as MutualRestDay[],

    // 添加亲友弹窗
    showAddPartnerModal: false,
    partnerEmojis: PARTNER_EMOJIS,
    partnerPresets: PARTNER_PRESETS,
    partnerFormName: '',
    partnerFormEmoji: '🧸',
    partnerFormPresetId: 'weekend_2',
    partnerFormStartDate: getTodayKey(),

    // 海报导出与年月选择弹窗
    showPosterModal: false,
    showYearMonthModal: false,
    posterPayload: null as PosterPayload | null,
  },

  onLoad() {
    const today = getTodayKey();
    const { year, month } = parseDateKey(today);
    this.setData({ year, month, partnerFormStartDate: today });
    try {
      wx.showShareMenu({ menus: ['shareAppMessage'] });
    } catch {
      // Ignore
    }
  },

  syncTabBarVisibility(forceVisible = false) {
    const hidden = forceVisible
      ? false
      : !!(
          this.data.showAddPartnerModal ||
          this.data.showYearMonthModal ||
          this.data.showPosterModal
        );
    if (typeof this.getTabBar === 'function') {
      const tabBar = this.getTabBar();
      if (tabBar) {
        tabBar.setData({ selected: 1, hidden });
      }
    }
    if (hidden) {
      wx.hideTabBar({ animation: false, fail() {} });
    } else {
      wx.showTabBar({ animation: false, fail() {} });
    }
  },

  onShow() {
    this.syncTabBarVisibility();
    this.refreshData();
  },

  onHide() {
    this.syncTabBarVisibility(true);
  },

  refreshData() {
    const db = repo.getDatabase();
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

    this.setData({
      userName: db.settings.userName || '我',
      stats,
      coveragePercent,
      partners,
      selectedPartnerId,
      selectedPartner,
      mutualSummary,
      displayMutualList,
    });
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

  /* ==================== 手动添加亲友班表 ==================== */

  onOpenAddPartner() {
    this.setData(
      {
        showAddPartnerModal: true,
        partnerFormName: '',
        partnerFormEmoji: PARTNER_EMOJIS[this.data.partners.length % PARTNER_EMOJIS.length],
        partnerFormPresetId: 'weekend_2',
        partnerFormStartDate: getTodayKey(),
      },
      () => this.syncTabBarVisibility()
    );
  },

  onCloseAddPartner() {
    this.setData({ showAddPartnerModal: false }, () => this.syncTabBarVisibility());
  },

  noop() {},

  onPartnerNameInput(e: WechatMiniprogram.CustomEvent<{ value: string }>) {
    this.setData({ partnerFormName: e.detail.value });
  },

  onSelectPartnerEmoji(e: WechatMiniprogram.CustomEvent<{}, {}, { emoji: string }>) {
    this.setData({ partnerFormEmoji: e.currentTarget.dataset.emoji });
  },

  onSelectPartnerPreset(e: WechatMiniprogram.CustomEvent<{}, {}, { id: string }>) {
    this.setData({ partnerFormPresetId: e.currentTarget.dataset.id });
  },

  onPartnerStartDateChange(e: WechatMiniprogram.CustomEvent<{ value: DateKey }>) {
    this.setData({ partnerFormStartDate: e.detail.value });
  },

  onSavePartner() {
    const name = this.data.partnerFormName.trim();
    if (!name) {
      wx.showToast({ title: '请填写亲友称呼', icon: 'none' });
      return;
    }

    const baseShifts = createDefaultShifts();
    const dayId = baseShifts[0].id;
    const midId = baseShifts[1].id;
    const nightId = baseShifts[2].id;
    const restId = baseShifts[3].id;

    let pattern: string[] = [dayId, dayId, dayId, dayId, dayId, restId, restId];
    let startDate: DateKey = this.data.partnerFormStartDate;
    let ruleName = '周末双休';

    // 2024-01-01 为周一，作为标准周循环基准日，可精准对齐任意一周的周一到周日
    if (this.data.partnerFormPresetId === 'weekend_2') {
      startDate = '2024-01-01';
      pattern = [dayId, dayId, dayId, dayId, dayId, restId, restId];
      ruleName = '周末双休';
    } else if (this.data.partnerFormPresetId === 'weekend_1') {
      startDate = '2024-01-01';
      pattern = [dayId, dayId, dayId, dayId, dayId, dayId, restId];
      ruleName = '周日单休';
    } else if (this.data.partnerFormPresetId === 'cycle_2_2') {
      pattern = [dayId, dayId, restId, restId];
      ruleName = '做二休二';
    } else if (this.data.partnerFormPresetId === 'cycle_dnrr') {
      pattern = [dayId, nightId, restId, restId];
      ruleName = '白夜休休';
    } else if (this.data.partnerFormPresetId === 'cycle_dmnr') {
      pattern = [dayId, midId, nightId, restId];
      ruleName = '早中晚休';
    }

    const rule: CycleRule = {
      id: `prule_${Date.now()}`,
      name: ruleName,
      startDate,
      endDate: '',
      pattern,
      createdAt: Date.now(),
    };

    const created = repo.upsertPartner({
      name,
      avatarEmoji: this.data.partnerFormEmoji,
      colorId: 'sakura',
      shifts: baseShifts,
      cycleRules: [rule],
      overrides: {},
      source: 'manual',
    });

    this.setData(
      {
        showAddPartnerModal: false,
        selectedPartnerId: created.id,
        activeSegment: 'mutual',
      },
      () => {
        this.syncTabBarVisibility();
        this.refreshData();
      }
    );
    wx.showToast({ title: `已添加「${name}」`, icon: 'success' });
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
    };

    this.setData({ posterPayload: payload, showPosterModal: true }, () => this.syncTabBarVisibility());
  },

  onExportMutualPoster() {
    const { selectedPartner, mutualSummary, year, month, userName } = this.data;
    if (!selectedPartner || !mutualSummary) return;

    const payload: PosterPayload = {
      kind: 'mutual',
      ownerName: userName,
      partnerName: selectedPartner.name,
      partnerEmoji: selectedPartner.avatarEmoji,
      year,
      month,
      summary: mutualSummary,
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
