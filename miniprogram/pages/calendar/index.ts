import type { AppGlobalData } from '../../app';
import type {
  CalendarCell,
  ColorTheme,
  DateKey,
  ResolvedSeasonTheme,
  ShiftStatItem,
  ShiftType,
} from '../../models/types';
import { getColorById } from '../../services/palette';
import type { PosterPayload } from '../../services/poster-renderer';
import {
  buildMonthGrid,
  computeMonthlyStats,
  decodeShareSchedule,
  encodeShareSchedule,
  formatDateKey,
  getTodayKey,
  getWeekdayLabel,
  parseDateKey,
} from '../../services/schedule-engine';
import { getScheduleRepository } from '../../services/schedule-repository';
import { getSeasonPalette } from '../../services/season-theme';

interface EnrichedShift extends ShiftType {
  color: ColorTheme;
}

interface SelectedDayView {
  date: DateKey;
  titleText: string;
  weekdayText: string;
  lunarFull: string;
  festivalName: string;
  holidayTag: '休' | '班' | '';
  isToday: boolean;
  shift: ShiftType | null;
  shiftColor: ColorTheme | null;
  sourceLabel: string;
  note: string;
}

const repo = getScheduleRepository();

Page({
  data: {
    year: 2026,
    month: 12,
    monthPickerValue: '2026-12',
    weekdays: ['周一', '周二', '周三', '周四', '周五', '周六', '周日'],
    weekStartsOn: 1 as 0 | 1,
    showLunarInCell: true,
    seasonTheme: 'summer' as ResolvedSeasonTheme,
    seasonBanner: '/assets/pixel-meadow.png',
    cells: [] as CalendarCell[],
    shifts: [] as EnrichedShift[],
    monthlyBreakdown: [] as ShiftStatItem[],
    selectedDate: '' as DateKey,
    selectedDay: null as SelectedDayView | null,
    noteDraft: '',
    isTodayVisible: true,

    // 快捷涂抹排班模式
    paintMode: false,
    activeBrushShiftId: '' as string, // '__clear__' 表示橡皮擦

    // 弹窗状态
    showCycleModal: false,
    showPosterModal: false,
    showYearMonthModal: false,
    showDetailModal: false,
    posterPayload: null as PosterPayload | null,

    // 顶部天幕对齐胶囊尺寸
    statusBarHeight: 44,
    navBarHeight: 44,
    rightSpace: 96,

    // 滑动切换月份坐标
    touchStartX: 0,
    touchStartY: 0,
  },

  onLoad(query: Record<string, string | undefined>) {
    const app = getApp<{ globalData: AppGlobalData }>();
    const navPatch = app && app.globalData
      ? {
          statusBarHeight: app.globalData.statusBarHeight,
          navBarHeight: app.globalData.navBarHeight,
          rightSpace: app.globalData.menuButtonRightSpace,
        }
      : {};
    const today = getTodayKey();
    const { year, month } = parseDateKey(today);
    this.setData({
      ...navPatch,
      year,
      month,
      monthPickerValue: `${year}-${month < 10 ? '0' + month : month}`,
      selectedDate: today,
    });

    if (query && query.share) {
      this.handleIncomingShare(decodeURIComponent(query.share));
    }

    try {
      wx.showShareMenu({ menus: ['shareAppMessage'] });
    } catch {
      // Ignore in simulator if unsupported
    }
  },

  syncTabBarVisibility(forceVisible = false, themeOverride?: ResolvedSeasonTheme) {
    const hidden = forceVisible
      ? false
      : !!(
          this.data.showDetailModal ||
          this.data.showCycleModal ||
          this.data.showYearMonthModal ||
          this.data.showPosterModal
        );
    const theme = themeOverride || this.data.seasonTheme;
    if (typeof this.getTabBar === 'function') {
      const tabBar = this.getTabBar();
      if (tabBar) {
        tabBar.setData({ selected: 0, hidden, theme });
      }
    }
  },

  onShow() {
    const app = getApp<{ globalData: AppGlobalData }>();
    if (app && app.globalData && app.globalData.pendingSharePayload) {
      const pending = app.globalData.pendingSharePayload;
      app.globalData.pendingSharePayload = null;
      this.handleIncomingShare(pending);
    }

    this.refreshCalendar();
  },

  onHide() {
    this.syncTabBarVisibility(true);
  },

  refreshCalendar() {
    const db = repo.getDatabase();
    const settings = db.settings;
    const palette = getSeasonPalette(settings.themeMode);
    const shifts = repo.getShifts();
    const enrichedShifts: EnrichedShift[] = shifts.map((s) => ({
      ...s,
      color: getColorById(s.colorId),
    }));

    const todayKey = getTodayKey();
    const { year, month } = this.data;
    const cells = buildMonthGrid(
      year,
      month,
      shifts,
      db.cycleRules,
      db.dayEntries,
      settings,
      todayKey
    );

    const weekdays = settings.weekStartsOn === 1
      ? ['周一', '周二', '周三', '周四', '周五', '周六', '周日']
      : ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];

    const selectedDate = this.data.selectedDate || todayKey;
    const selectedCell = cells.find((c) => c.date === selectedDate) || cells.find((c) => c.isToday) || cells[0];
    const selectedDay = this.buildSelectedDayView(selectedCell);

    const todayParsed = parseDateKey(todayKey);
    const isTodayVisible = todayParsed.year === year && todayParsed.month === month && selectedDate === todayKey;

    let activeBrushShiftId = this.data.activeBrushShiftId;
    if (!activeBrushShiftId && enrichedShifts.length > 0) {
      activeBrushShiftId = enrichedShifts[0].id;
    }

    const stats = computeMonthlyStats(year, month, shifts, db.cycleRules, db.dayEntries);

    this.setData(
      {
        weekdays,
        weekStartsOn: settings.weekStartsOn,
        showLunarInCell: settings.showLunarInCell,
        seasonTheme: palette.id,
        seasonBanner: palette.bannerSrc,
        shifts: enrichedShifts,
        monthlyBreakdown: stats.breakdown,
        cells,
        selectedDate: selectedDay.date,
        selectedDay,
        noteDraft: selectedDay.note,
        isTodayVisible,
        activeBrushShiftId,
      },
      () => this.syncTabBarVisibility(false, palette.id)
    );
  },

  buildSelectedDayView(cell: CalendarCell): SelectedDayView {
    let sourceLabel = '';
    if (cell.source === 'cycle') sourceLabel = '周期排班';
    else if (cell.source === 'override' && cell.shift) sourceLabel = '手动调整';

    return {
      date: cell.date,
      titleText: `${cell.month}月${cell.day}日`,
      weekdayText: getWeekdayLabel(cell.date),
      lunarFull: cell.lunarFull,
      festivalName: cell.festivalName,
      holidayTag: cell.holidayTag,
      isToday: cell.isToday,
      shift: cell.shift,
      shiftColor: cell.shiftColor,
      sourceLabel,
      note: cell.note,
    };
  },

  /* ==================== 月份切换 ==================== */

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
    const today = getTodayKey();
    const todayParsed = parseDateKey(today);
    const nextSelected = todayParsed.year === year && todayParsed.month === month
      ? today
      : formatDateKey(year, month, 1);

    this.setData(
      {
        year,
        month,
        monthPickerValue: `${year}-${month < 10 ? '0' + month : month}`,
        selectedDate: nextSelected,
      },
      () => this.refreshCalendar()
    );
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

  onSelectYearMonth(e: WechatMiniprogram.CustomEvent<{ year: number; month: number; isToday?: boolean }>) {
    const { year, month, isToday } = e.detail;
    const nextSelected = isToday ? getTodayKey() : formatDateKey(year, month, 1);
    this.setData(
      {
        year,
        month,
        monthPickerValue: `${year}-${month < 10 ? '0' + month : month}`,
        selectedDate: nextSelected,
        showYearMonthModal: false,
      },
      () => {
        this.syncTabBarVisibility();
        this.refreshCalendar();
      }
    );
  },

  onMonthPickerChange(e: WechatMiniprogram.CustomEvent<{ value: string }>) {
    const [yStr, mStr] = e.detail.value.split('-');
    const year = parseInt(yStr, 10);
    const month = parseInt(mStr, 10);
    if (!year || !month) return;
    this.setData(
      {
        year,
        month,
        monthPickerValue: e.detail.value,
        selectedDate: formatDateKey(year, month, 1),
      },
      () => this.refreshCalendar()
    );
  },

  onBackToToday() {
    const today = getTodayKey();
    const { year, month } = parseDateKey(today);
    this.setData(
      {
        year,
        month,
        monthPickerValue: `${year}-${month < 10 ? '0' + month : month}`,
        selectedDate: today,
      },
      () => this.refreshCalendar()
    );
  },

  onGridTouchStart(e: WechatMiniprogram.CustomEvent<any>) {
    const touch = (e as any).changedTouches && (e as any).changedTouches[0];
    if (!touch) return;
    this.setData({ touchStartX: touch.clientX, touchStartY: touch.clientY });
  },

  onGridTouchEnd(e: WechatMiniprogram.CustomEvent<any>) {
    const touch = (e as any).changedTouches && (e as any).changedTouches[0];
    if (!touch) return;
    const dx = touch.clientX - this.data.touchStartX;
    const dy = touch.clientY - this.data.touchStartY;
    if (Math.abs(dx) > 55 && Math.abs(dx) > Math.abs(dy) * 1.4) {
      this.switchMonth(dx < 0 ? 1 : -1);
    }
  },

  /* ==================== 选日与快捷填班 ==================== */

  onTapCell(e: WechatMiniprogram.CustomEvent<{}, {}, { date: DateKey; current: boolean }>) {
    const { date, current } = e.currentTarget.dataset;
    if (!date) return;

    // 若点到上月/下月补齐格，在查看模式下顺滑切到对应月份
    if (!current && !this.data.paintMode) {
      const { year, month } = parseDateKey(date);
      this.setData(
        {
          year,
          month,
          monthPickerValue: `${year}-${month < 10 ? '0' + month : month}`,
          selectedDate: date,
        },
        () => this.refreshCalendar()
      );
      return;
    }

    if (this.data.paintMode) {
      const brush = this.data.activeBrushShiftId;
      repo.setDayShift(date, brush === '__clear__' ? null : brush);
      this.setData({ selectedDate: date }, () => this.refreshCalendar());
      return;
    }

    if (date === this.data.selectedDate) {
      this.setData({ showDetailModal: true }, () => this.syncTabBarVisibility());
      return;
    }

    this.setData({ selectedDate: date }, () => this.refreshCalendar());
  },

  onOpenDetailModal() {
    this.setData({ showDetailModal: true }, () => this.syncTabBarVisibility());
  },

  onCloseDetailModal() {
    this.setData({ showDetailModal: false }, () => this.syncTabBarVisibility());
  },

  noop() {},

  onTogglePaintMode() {
    const next = !this.data.paintMode;
    this.setData({ paintMode: next });
    if (next) {
      wx.showToast({ title: '已开启快捷填班，点日期即可排班', icon: 'none', duration: 1500 });
    }
  },

  onSelectBrush(e: WechatMiniprogram.CustomEvent<{}, {}, { id: string }>) {
    this.setData({ activeBrushShiftId: e.currentTarget.dataset.id });
  },

  onQuickAssignShift(e: WechatMiniprogram.CustomEvent<{}, {}, { id: string }>) {
    const shiftId = e.currentTarget.dataset.id;
    const date = this.data.selectedDate;
    if (!date) return;
    repo.setDayShift(date, shiftId === '__clear__' ? null : shiftId);
    this.refreshCalendar();
  },

  /* ==================== 单日备注 ==================== */

  onNoteInput(e: WechatMiniprogram.CustomEvent<{ value: string }>) {
    this.setData({ noteDraft: e.detail.value });
  },

  onSaveNote() {
    const date = this.data.selectedDate;
    if (!date) return;
    repo.setDayNote(date, this.data.noteDraft);
    this.refreshCalendar();
    wx.showToast({ title: '备注已保存', icon: 'success', duration: 1200 });
  },

  /* ==================== 写入手机系统日历 ==================== */

  onAddToPhoneCalendar() {
    const day = this.data.selectedDay;
    if (!day || !day.shift) {
      wx.showToast({ title: '当天尚未排班', icon: 'none' });
      return;
    }

    const { year, month, day: d } = parseDateKey(day.date);
    const shift = day.shift;
    let startTimeSec: number;
    let endTimeSec: number;
    let allDay = false;

    if (shift.isRest || !shift.startTime || !shift.endTime) {
      allDay = true;
      startTimeSec = Math.floor(new Date(year, month - 1, d, 9, 0, 0).getTime() / 1000);
      endTimeSec = Math.floor(new Date(year, month - 1, d, 18, 0, 0).getTime() / 1000);
    } else {
      const [sh, sm] = shift.startTime.split(':').map((n) => parseInt(n, 10));
      const [eh, em] = shift.endTime.split(':').map((n) => parseInt(n, 10));
      const startDt = new Date(year, month - 1, d, sh || 8, sm || 0, 0);
      const endDt = new Date(year, month - 1, d, eh || 17, em || 0, 0);
      if (endDt.getTime() <= startDt.getTime()) {
        endDt.setDate(endDt.getDate() + 1); // 跨夜班次
      }
      startTimeSec = Math.floor(startDt.getTime() / 1000);
      endTimeSec = Math.floor(endDt.getTime() / 1000);
    }

    if (typeof wx.addPhoneCalendar !== 'function') {
      wx.showToast({ title: '当前版本暂不支持系统日历写入', icon: 'none' });
      return;
    }

    wx.addPhoneCalendar({
      title: `排班：${shift.name}`,
      startTime: startTimeSec,
      endTime: endTimeSec,
      allDay,
      description: day.note ? `备注：${day.note}（来自排班日历）` : '来自排班日历小程序',
      alarm: true,
      alarmOffset: 1800, // 提前 30 分钟提醒
      success: () => {
        wx.showToast({ title: '已写入手机日历提醒', icon: 'success' });
      },
      fail: (err) => {
        if (err && err.errMsg && err.errMsg.includes('cancel')) return;
        wx.showToast({ title: '请在手机设置中允许访问日历', icon: 'none' });
      },
    });
  },

  /* ==================== 周期排班弹窗 ==================== */

  onOpenCycleModal() {
    this.setData({ showCycleModal: true }, () => this.syncTabBarVisibility());
  },

  onCloseCycleModal() {
    this.setData({ showCycleModal: false }, () => this.syncTabBarVisibility());
  },

  onConfirmCycle(
    e: WechatMiniprogram.CustomEvent<{
      name: string;
      startDate: DateKey;
      endDate: DateKey;
      pattern: string[];
      clearOverrides: boolean;
    }>
  ) {
    const { name, startDate, endDate, pattern, clearOverrides } = e.detail;
    repo.addCycleRule({ name, startDate, endDate, pattern }, clearOverrides);
    this.setData({ showCycleModal: false }, () => this.syncTabBarVisibility());
    this.refreshCalendar();
    wx.showToast({ title: '周期班表已生成', icon: 'success' });
  },

  /* ==================== 导出精美月度班表图 ==================== */

  onOpenMonthlyPoster() {
    const db = repo.getDatabase();
    const shifts = repo.getShifts();
    const { year, month, cells } = this.data;
    const stats = computeMonthlyStats(year, month, shifts, db.cycleRules, db.dayEntries);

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
    this.setData(
      {
        posterPayload: payload,
        showPosterModal: true,
      },
      () => this.syncTabBarVisibility()
    );
  },

  onClosePosterModal() {
    this.setData({ showPosterModal: false }, () => this.syncTabBarVisibility());
  },

  /* ==================== 亲友卡片分享与导入 ==================== */

  handleIncomingShare(encoded: string) {
    const decoded = decodeShareSchedule(encoded);
    if (!decoded) return;

    wx.showModal({
      title: `收到「${decoded.ownerName}」的排班表`,
      content: `包含 ${decoded.year}年${decoded.month}月 的班次安排，是否导入为亲友班表以查看共同休息日？`,
      confirmText: '导入对比',
      confirmColor: '#52A786',
      success: (res) => {
        if (res.confirm) {
          repo.importPartnerFromShare(decoded);
          wx.showToast({ title: '已导入亲友班表', icon: 'success' });
          setTimeout(() => {
            wx.switchTab({ url: '/pages/insights/index' });
          }, 600);
        }
      },
    });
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
      title: `${db.settings.userName || '我'}的 ${year}年${month}月 排班表，点开看看我们哪天一起休息吧`,
      path: `/pages/calendar/index?share=${payload}`,
    };
  },
});
