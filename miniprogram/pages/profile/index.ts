import {
  ColorTheme,
  CycleRule,
  DateKey,
  PartnerProfile,
  ShiftType,
  UserSettings,
} from '../../models/types';
import { getColorById, MACARON_PALETTE } from '../../services/palette';
import { calculateShiftHours, getTodayKey } from '../../services/schedule-engine';
import { getScheduleRepository } from '../../services/schedule-repository';

interface EnrichedShift extends ShiftType {
  color: ColorTheme;
}

interface EnrichedRule extends CycleRule {
  patternText: string;
  rangeText: string;
}

const repo = getScheduleRepository();

Page({
  data: {
    settings: {
      userName: '我',
      weekStartsOn: 1,
      showLunarInCell: false,
      showHolidayTag: true,
    } as UserSettings,
    driverName: 'local',
    shifts: [] as EnrichedShift[],
    cycleRules: [] as EnrichedRule[],
    partners: [] as PartnerProfile[],
    palette: MACARON_PALETTE,
    todayKey: getTodayKey(),

    // 班次编辑弹窗
    showShiftModal: false,
    editingShiftId: '',
    shiftFormName: '',
    shiftFormShort: '',
    shiftFormColorId: 'sky',
    shiftFormIsRest: false,
    shiftFormStart: '08:00',
    shiftFormEnd: '17:00',
    shiftFormHours: 8,

    // 周期弹窗
    showCycleModal: false,
  },

  syncTabBarVisibility(forceVisible = false) {
    const hidden = forceVisible
      ? false
      : !!(this.data.showShiftModal || this.data.showCycleModal);
    if (typeof this.getTabBar === 'function') {
      const tabBar = this.getTabBar();
      if (tabBar) {
        tabBar.setData({ selected: 2, hidden });
      }
    }
  },

  onShow() {
    this.syncTabBarVisibility();
    this.refreshAll();
  },

  onHide() {
    this.syncTabBarVisibility(true);
  },

  refreshAll() {
    const settings = repo.getSettings();
    const rawShifts = repo.getShifts();
    const shiftMap = new Map<string, ShiftType>();
    const shifts: EnrichedShift[] = rawShifts.map((s) => {
      shiftMap.set(s.id, s);
      return { ...s, color: getColorById(s.colorId) };
    });

    const cycleRules: EnrichedRule[] = repo.getCycleRules().map((r) => {
      const patternText = r.pattern
        .map((id) => {
          const s = shiftMap.get(id);
          return s ? s.shortName : '空';
        })
        .join(' · ');
      const rangeText = r.endDate ? `${r.startDate} 至 ${r.endDate}` : `${r.startDate} 起长期`;
      return { ...r, patternText, rangeText };
    });

    const partners = repo.getPartners();

    this.setData({
      settings,
      driverName: repo.getDriverName(),
      shifts,
      cycleRules,
      partners,
      todayKey: getTodayKey(),
    });
  },

  noop() {},

  /* ==================== 个人称呼 ==================== */

  onEditUserName() {
    wx.showModal({
      title: '修改我的称呼',
      editable: true,
      placeholderText: '用于班表图与分享卡片显示',
      content: this.data.settings.userName,
      confirmColor: '#52A786',
      success: (res) => {
        if (res.confirm && res.content !== undefined) {
          const name = res.content.trim() || '我';
          repo.updateSettings({ userName: name.slice(0, 10) });
          this.refreshAll();
        }
      },
    });
  },

  /* ==================== 班次增删改 ==================== */

  onOpenNewShift() {
    this.setData(
      {
        showShiftModal: true,
        editingShiftId: '',
        shiftFormName: '',
        shiftFormShort: '',
        shiftFormColorId: MACARON_PALETTE[this.data.shifts.length % MACARON_PALETTE.length].id,
        shiftFormIsRest: false,
        shiftFormStart: '09:00',
        shiftFormEnd: '18:00',
        shiftFormHours: 9,
      },
      () => this.syncTabBarVisibility()
    );
  },

  onOpenEditShift(e: WechatMiniprogram.CustomEvent<{}, {}, { id: string }>) {
    const target = this.data.shifts.find((s) => s.id === e.currentTarget.dataset.id);
    if (!target) return;
    this.setData(
      {
        showShiftModal: true,
        editingShiftId: target.id,
        shiftFormName: target.name,
        shiftFormShort: target.shortName,
        shiftFormColorId: target.colorId,
        shiftFormIsRest: target.isRest,
        shiftFormStart: target.startTime || '08:00',
        shiftFormEnd: target.endTime || '17:00',
        shiftFormHours: target.workHours,
      },
      () => this.syncTabBarVisibility()
    );
  },

  onCloseShiftModal() {
    this.setData({ showShiftModal: false }, () => this.syncTabBarVisibility());
  },

  onShiftNameInput(e: WechatMiniprogram.CustomEvent<{ value: string }>) {
    const name = e.detail.value;
    const autoShort = this.data.shiftFormShort || name.slice(0, 1);
    this.setData({ shiftFormName: name, shiftFormShort: this.data.editingShiftId ? this.data.shiftFormShort : autoShort });
  },

  onShiftShortInput(e: WechatMiniprogram.CustomEvent<{ value: string }>) {
    this.setData({ shiftFormShort: e.detail.value });
  },

  onPickShiftColor(e: WechatMiniprogram.CustomEvent<{}, {}, { id: string }>) {
    this.setData({ shiftFormColorId: e.currentTarget.dataset.id });
  },

  onToggleShiftIsRest() {
    const nextIsRest = !this.data.shiftFormIsRest;
    const hours = calculateShiftHours(this.data.shiftFormStart, this.data.shiftFormEnd, nextIsRest);
    this.setData({ shiftFormIsRest: nextIsRest, shiftFormHours: hours });
  },

  onShiftStartChange(e: WechatMiniprogram.CustomEvent<{ value: string }>) {
    const start = e.detail.value;
    const hours = calculateShiftHours(start, this.data.shiftFormEnd, this.data.shiftFormIsRest);
    this.setData({ shiftFormStart: start, shiftFormHours: hours });
  },

  onShiftEndChange(e: WechatMiniprogram.CustomEvent<{ value: string }>) {
    const end = e.detail.value;
    const hours = calculateShiftHours(this.data.shiftFormStart, end, this.data.shiftFormIsRest);
    this.setData({ shiftFormEnd: end, shiftFormHours: hours });
  },

  onSaveShift() {
    const name = this.data.shiftFormName.trim();
    if (!name) {
      wx.showToast({ title: '请输入班次名称', icon: 'none' });
      return;
    }
    const shortName = (this.data.shiftFormShort.trim() || name).slice(0, 2);
    repo.upsertShift({
      id: this.data.editingShiftId || undefined,
      name,
      shortName,
      colorId: this.data.shiftFormColorId,
      isRest: this.data.shiftFormIsRest,
      startTime: this.data.shiftFormIsRest ? '' : this.data.shiftFormStart,
      endTime: this.data.shiftFormIsRest ? '' : this.data.shiftFormEnd,
      workHours: this.data.shiftFormIsRest ? 0 : this.data.shiftFormHours,
    });
    this.setData({ showShiftModal: false }, () => this.syncTabBarVisibility());
    this.refreshAll();
    wx.showToast({ title: '班次已保存', icon: 'success' });
  },

  onDeleteShift() {
    const id = this.data.editingShiftId;
    if (!id) return;
    if (this.data.shifts.length <= 1) {
      wx.showToast({ title: '至少需保留一个班次', icon: 'none' });
      return;
    }
    wx.showModal({
      title: '删除该班次？',
      content: '删除后，已使用该班次的日期会变回未排班状态。',
      confirmColor: '#D6644B',
      success: (res) => {
        if (res.confirm) {
          repo.deleteShift(id);
          this.setData({ showShiftModal: false }, () => this.syncTabBarVisibility());
          this.refreshAll();
          wx.showToast({ title: '已删除班次', icon: 'success' });
        }
      },
    });
  },

  /* ==================== 周期规则管理 ==================== */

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
    this.refreshAll();
    wx.showToast({ title: '已应用周期规则', icon: 'success' });
  },

  onDeleteCycleRule(e: WechatMiniprogram.CustomEvent<{}, {}, { id: string }>) {
    const id = e.currentTarget.dataset.id;
    wx.showModal({
      title: '移除此周期规则？',
      content: '移除后该周期自动生成的班次将取消，单日手动调整的班次与备注不受影响。',
      confirmColor: '#D6644B',
      success: (res) => {
        if (res.confirm) {
          repo.deleteCycleRule(id);
          this.refreshAll();
          wx.showToast({ title: '已移除周期', icon: 'success' });
        }
      },
    });
  },

  /* ==================== 亲友管理 ==================== */

  onEditPartner(e: WechatMiniprogram.CustomEvent<{}, {}, { id: string }>) {
    const id = e.currentTarget.dataset.id;
    if (!id) return;
    const app = getApp<{ globalData: { pendingEditPartnerId?: string | null } }>();
    if (app && app.globalData) {
      app.globalData.pendingEditPartnerId = id;
    }
    wx.switchTab({ url: '/pages/insights/index' });
  },

  onDeletePartner(e: WechatMiniprogram.CustomEvent<{}, {}, { id: string; name: string }>) {
    const { id, name } = e.currentTarget.dataset;
    wx.showModal({
      title: `移除「${name}」的班表？`,
      content: '仅从你的本地列表移除，不影响对方数据。',
      confirmColor: '#D6644B',
      success: (res) => {
        if (res.confirm) {
          repo.deletePartner(id);
          this.refreshAll();
          wx.showToast({ title: '已移除', icon: 'success' });
        }
      },
    });
  },

  /* ==================== 偏好设置 ==================== */

  onSelectWeekStart(e: WechatMiniprogram.CustomEvent<{}, {}, { start: number }>) {
    const weekStartsOn = Number(e.currentTarget.dataset.start) === 0 ? 0 : 1;
    repo.updateSettings({ weekStartsOn });
    this.refreshAll();
  },

  onToggleLunarInCell() {
    repo.updateSettings({ showLunarInCell: !this.data.settings.showLunarInCell });
    this.refreshAll();
  },

  onToggleHolidayTag() {
    repo.updateSettings({ showHolidayTag: !this.data.settings.showHolidayTag });
    this.refreshAll();
  },

  /* ==================== 数据备份与重置 ==================== */

  onCopyBackup() {
    const json = repo.exportBackupJson();
    wx.setClipboardData({
      data: json,
      success: () => {
        wx.showToast({ title: '备份内容已复制，可粘贴到备忘录保存', icon: 'none', duration: 2200 });
      },
    });
  },

  onRestoreBackup() {
    wx.getClipboardData({
      success: (res) => {
        const raw = res.data || '';
        if (!raw.trim().startsWith('{')) {
          wx.showToast({ title: '剪贴板中未检测到有效备份数据', icon: 'none' });
          return;
        }
        wx.showModal({
          title: '确认从剪贴板恢复？',
          content: '恢复后将覆盖当前本地排班、班次及亲友数据。',
          confirmColor: '#52A786',
          success: (modalRes) => {
            if (modalRes.confirm) {
              const ok = repo.importBackupJson(raw);
              if (ok) {
                this.refreshAll();
                wx.showToast({ title: '数据恢复成功', icon: 'success' });
              } else {
                wx.showToast({ title: '备份格式校验失败', icon: 'none' });
              }
            }
          },
        });
      },
      fail: () => {
        wx.showToast({ title: '无法读取剪贴板', icon: 'none' });
      },
    });
  },

  onResetAll() {
    wx.showModal({
      title: '重置所有排班数据？',
      content: '将清空全部排班记录、周期模板和亲友班表，并恢复默认4个基础班次。',
      confirmColor: '#D6644B',
      success: (res) => {
        if (res.confirm) {
          repo.resetAll();
          this.refreshAll();
          wx.showToast({ title: '已恢复默认状态', icon: 'success' });
        }
      },
    });
  },
});
