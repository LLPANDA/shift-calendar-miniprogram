import type {
  ColorTheme,
  CycleRule,
  DateKey,
  PartnerProfile,
  ResolvedSeasonTheme,
  SeasonThemeMode,
  ShiftType,
  UserSettings,
} from '../../models/types';
import { getHolidayCoverageSummary } from '../../services/calendar-meta';
import { getCloudSyncService } from '../../services/cloud-sync';
import type { CloudSyncState } from '../../services/cloud-sync';
import { getColorById, MACARON_PALETTE } from '../../services/palette';
import { calculateShiftHours, getTodayKey, pad2 } from '../../services/schedule-engine';
import { getScheduleRepository } from '../../services/schedule-repository';
import {
  getSeasonPalette,
  SEASON_THEME_OPTIONS,
} from '../../services/season-theme';

interface EnrichedShift extends ShiftType {
  color: ColorTheme;
}

interface EnrichedRule extends CycleRule {
  patternText: string;
  rangeText: string;
}

const repo = getScheduleRepository();
const cloudSync = getCloudSyncService();

function formatSyncBadge(state: CloudSyncState, enabled: boolean, envId: string): { text: string; tone: string } {
  if (!enabled) return { text: '仅本地存储', tone: 'muted' };
  if (!envId) return { text: '待填环境ID', tone: 'warn' };
  if (state.status === 'syncing') return { text: '同步中...', tone: 'info' };
  if (state.status === 'error') return { text: '同步异常', tone: 'err' };
  if (state.lastSyncedAt > 0) {
    const dt = new Date(state.lastSyncedAt);
    return { text: `已同步 ${pad2(dt.getHours())}:${pad2(dt.getMinutes())}`, tone: 'ok' };
  }
  return { text: '云同步就绪', tone: 'ok' };
}

Page({
  data: {
    settings: {
      userName: '我',
      weekStartsOn: 1,
      showLunarInCell: true,
      showHolidayTag: true,
      themeMode: 'auto',
      cloudSyncEnabled: false,
      cloudEnvId: '',
      cloudShareCode: '',
    } as UserSettings,
    driverName: 'local',
    seasonTheme: 'summer' as ResolvedSeasonTheme,
    seasonStatusDesc: '',
    themeOptions: SEASON_THEME_OPTIONS,

    // 云开发同步状态
    cloudEnvDisplay: '',
    cloudBadgeText: '仅本地存储',
    cloudBadgeTone: 'muted',
    cloudLastError: '',
    holidayCoverageDesc: '内置 2025–2027 · 支持云端免发版热更新',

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

  unsubCloud: null as (() => void) | null,

  onLoad() {
    this.unsubCloud = cloudSync.subscribe((state) => {
      this.applyCloudState(state);
    });
  },

  onUnload() {
    if (this.unsubCloud) {
      this.unsubCloud();
      this.unsubCloud = null;
    }
  },

  applyCloudState(state: CloudSyncState) {
    const settings = repo.getSettings();
    const envId = cloudSync.resolveEnvId(repo);
    const badge = formatSyncBadge(state, Boolean(settings.cloudSyncEnabled), envId);
    this.setData({
      cloudEnvDisplay: envId || '未配置（点此填写）',
      cloudBadgeText: badge.text,
      cloudBadgeTone: badge.tone,
      cloudLastError: state.lastError || '',
    });
  },

  syncTabBarVisibility(forceVisible = false, themeOverride?: ResolvedSeasonTheme) {
    const hidden = forceVisible
      ? false
      : !!(this.data.showShiftModal || this.data.showCycleModal);
    const theme = themeOverride || this.data.seasonTheme;
    if (typeof this.getTabBar === 'function') {
      const tabBar = this.getTabBar();
      if (tabBar) {
        tabBar.setData({ selected: 2, hidden, theme });
      }
    }
  },

  onShow() {
    this.refreshAll();
  },

  onHide() {
    this.syncTabBarVisibility(true);
  },

  refreshAll() {
    const settings = repo.getSettings();
    const curMonth = new Date().getMonth() + 1;
    const activePalette = getSeasonPalette(settings.themeMode, curMonth);
    const themeMode: SeasonThemeMode = settings.themeMode || 'auto';
    const seasonStatusDesc = themeMode === 'auto'
      ? `随季节自动 · 当前匹配 ${activePalette.emoji} ${activePalette.name}（${curMonth}月）`
      : `已固定主题 · ${activePalette.emoji} ${activePalette.name}`;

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
    const envId = cloudSync.resolveEnvId(repo);
    const badge = formatSyncBadge(cloudSync.getState(), Boolean(settings.cloudSyncEnabled), envId);
    const holidayInfo = getHolidayCoverageSummary();
    const holidayCoverageDesc = holidayInfo.extraYears.length > 0
      ? `内置 ${holidayInfo.builtInRange} · 云端已扩展 ${holidayInfo.extraYears.join('、')} 年`
      : `内置 ${holidayInfo.builtInRange} · 支持云端免发版热更新 2028+`;

    this.setData(
      {
        settings,
        driverName: repo.getDriverName(),
        seasonTheme: activePalette.id,
        seasonStatusDesc,
        cloudEnvDisplay: envId || '未配置（点此填写）',
        cloudBadgeText: badge.text,
        cloudBadgeTone: badge.tone,
        cloudLastError: cloudSync.getState().lastError || '',
        holidayCoverageDesc,
        shifts,
        cycleRules,
        partners,
        todayKey: getTodayKey(),
      },
      () => this.syncTabBarVisibility(false, activePalette.id)
    );
  },

  noop() {},

  /* ==================== 四季像素主题皮肤 ==================== */

  onSelectThemeMode(e: WechatMiniprogram.CustomEvent<{}, {}, { mode: SeasonThemeMode }>) {
    const mode = e.currentTarget.dataset.mode;
    if (!mode) return;
    repo.updateSettings({ themeMode: mode });
    this.refreshAll();
    const p = getSeasonPalette(mode);
    wx.showToast({
      title: mode === 'auto' ? `已切换为随季节自动（${p.name}）` : `已切换「${p.name}」`,
      icon: 'none',
      duration: 1400,
    });
  },

  /* ==================== 微信云开发（CloudBase）自动同步 ==================== */

  onToggleCloudSync() {
    const current = Boolean(this.data.settings.cloudSyncEnabled);
    if (!current) {
      const envId = cloudSync.resolveEnvId(repo);
      if (!envId) {
        this.onEditCloudEnvId(true);
        return;
      }
      repo.updateSettings({ cloudSyncEnabled: true });
      this.refreshAll();
      this.onSyncCloudNow();
    } else {
      repo.updateSettings({ cloudSyncEnabled: false });
      this.refreshAll();
      wx.showToast({ title: '已暂停自动云同步（仍保留本地数据）', icon: 'none' });
    }
  },

  onEditCloudEnvId(autoEnableAfter = false) {
    const currentEnv = cloudSync.resolveEnvId(repo);
    wx.showModal({
      title: '配置微信云开发环境 ID',
      editable: true,
      placeholderText: '例如：cloud1-3gxxxxxxxx',
      content: currentEnv,
      confirmText: '保存',
      confirmColor: '#52A786',
      success: (res) => {
        if (!res.confirm || res.content === undefined) return;
        const envId = res.content.trim();
        if (!envId) {
          repo.updateSettings({ cloudEnvId: '', cloudSyncEnabled: false });
          this.refreshAll();
          wx.showToast({ title: '已清空环境 ID', icon: 'none' });
          return;
        }
        repo.updateSettings({
          cloudEnvId: envId,
          cloudSyncEnabled: autoEnableAfter ? true : Boolean(this.data.settings.cloudSyncEnabled),
        });
        this.refreshAll();
        if (autoEnableAfter || this.data.settings.cloudSyncEnabled) {
          this.onSyncCloudNow();
        } else {
          wx.showToast({ title: '环境 ID 已保存', icon: 'success' });
        }
      },
    });
  },

  async onSyncCloudNow() {
    const envId = cloudSync.resolveEnvId(repo);
    if (!envId) {
      this.onEditCloudEnvId(true);
      return;
    }
    wx.showLoading({ title: '正在云端同步...' });
    const result = await cloudSync.syncNow(repo);
    wx.hideLoading();
    this.refreshAll();
    wx.showToast({
      title: result.message,
      icon: result.ok ? 'success' : 'none',
      duration: 2000,
    });
  },

  async onShareMyCloudCode() {
    const envId = cloudSync.resolveEnvId(repo);
    if (!envId) {
      wx.showModal({
        title: '需先配置云开发环境',
        content: '配置你的云开发环境 ID 并开启云同步后，即可生成 6 位亲友云同步码，让伴侣/家人实时同步你的最新排班。',
        confirmText: '去配置',
        success: (res) => {
          if (res.confirm) this.onEditCloudEnvId(true);
        },
      });
      return;
    }

    wx.showLoading({ title: '正在发布同步码...' });
    const res = await cloudSync.ensureMyShareCode(repo);
    wx.hideLoading();
    this.refreshAll();

    if (!res.ok || !res.shareCode) {
      wx.showToast({ title: res.message, icon: 'none', duration: 2200 });
      return;
    }

    wx.setClipboardData({
      data: res.shareCode,
      success: () => {
        wx.showModal({
          title: `我的云同步码：${res.shareCode}`,
          content: '已自动复制到剪贴板！发给亲友在「共休与统计 → 绑定云同步码」输入即可实时同步你的排班（仅共享班次，不共享个人备注）。',
          showCancel: false,
          confirmText: '好的',
        });
      },
    });
  },

  onShowCloudGuide() {
    wx.showModal({
      title: '3 步开通微信云同步',
      content:
        '1. 在微信开发者工具点顶部「云开发」开通环境并复制环境 ID；\n' +
        '2. 在「数据库 → 文档型数据库」新建集合：\n' +
        '   · user_schedules（读取和修改本人数据[PRIVATE]）\n' +
        '   · shared_schedules（读取全部，修改本人[READONLY]）\n' +
        '   · holiday_configs（可选，读取全部不可修改[ADMINWRITE]，用于免发版更新 2028+ 节假日）\n' +
        '3. 在本页填入环境 ID 并打开开关即可！',
      showCancel: false,
      confirmText: '我知道了',
    });
  },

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
