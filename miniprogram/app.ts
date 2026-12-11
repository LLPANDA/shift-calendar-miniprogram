import { hydrateCachedRemoteHolidays } from './services/calendar-meta';
import { getCloudSyncService } from './services/cloud-sync';
import { getScheduleRepository } from './services/schedule-repository';

export interface AppGlobalData {
  statusBarHeight: number;
  navBarHeight: number;
  menuButtonRightSpace: number;
  pendingSharePayload: string | null;
  pendingEditPartnerId: string | null;
}

App<{ globalData: AppGlobalData }>({
  globalData: {
    statusBarHeight: 44,
    navBarHeight: 44,
    menuButtonRightSpace: 96,
    pendingSharePayload: null,
    pendingEditPartnerId: null,
  },

  onLaunch(options?: { query?: Record<string, string | undefined> }) {
    this.initNavigationMetrics();
    hydrateCachedRemoteHolidays();
    const repo = getScheduleRepository();
    const cloudSync = getCloudSyncService();
    repo.bootstrap();
    repo.setAfterSaveListener(() => {
      cloudSync.scheduleAutoPush(repo);
    });

    if (cloudSync.resolveEnvId(repo)) {
      cloudSync.syncHolidayConfigs(repo).catch(() => {});
    }

    if (cloudSync.isReadyToSync(repo)) {
      cloudSync.syncNow(repo).catch(() => {});
    }

    if (options && options.query && options.query.share) {
      this.globalData.pendingSharePayload = decodeURIComponent(options.query.share);
    }
  },

  initNavigationMetrics() {
    try {
      const windowInfo = typeof wx.getWindowInfo === 'function'
        ? wx.getWindowInfo()
        : wx.getSystemInfoSync();
      const menuRect = wx.getMenuButtonBoundingClientRect();
      const statusBarHeight = windowInfo.statusBarHeight || 44;
      const gap = Math.max(4, menuRect.top - statusBarHeight);
      const navBarHeight = menuRect.height + gap * 2;
      const menuButtonRightSpace = windowInfo.windowWidth - menuRect.left + 8;

      this.globalData.statusBarHeight = statusBarHeight;
      this.globalData.navBarHeight = navBarHeight;
      this.globalData.menuButtonRightSpace = menuButtonRightSpace;
    } catch {
      // Fallback metrics for non-standard runtimes
      this.globalData.statusBarHeight = 44;
      this.globalData.navBarHeight = 44;
      this.globalData.menuButtonRightSpace = 96;
    }
  },
});
