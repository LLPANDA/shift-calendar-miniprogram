import type { AppGlobalData } from '../../app';
import type { ResolvedSeasonTheme } from '../../models/types';
import { SEASON_PALETTES } from '../../services/season-theme';

Component({
  options: {
    multipleSlots: true,
  },

  properties: {
    title: {
      type: String,
      value: '排班日历',
    },
    subtitle: {
      type: String,
      value: '',
    },
    theme: {
      type: String,
      value: 'summer',
    },
  },

  data: {
    statusBarHeight: 44,
    navBarHeight: 44,
    rightSpace: 96,
    bannerSrc: '/assets/pixel-meadow.png',
    navBgColor: '#CFE8EE',
    borderColor: '#5B4636',
  },

  observers: {
    theme(val: string) {
      const key: ResolvedSeasonTheme =
        val === 'spring' || val === 'summer' || val === 'autumn' || val === 'winter'
          ? val
          : 'summer';
      const p = SEASON_PALETTES[key];
      this.setData({
        bannerSrc: p.bannerSrc,
        navBgColor: p.navBgColor,
        borderColor: p.borderColor,
      });
    },
  },

  lifetimes: {
    attached() {
      const app = getApp<{ globalData: AppGlobalData }>();
      if (app && app.globalData) {
        this.setData({
          statusBarHeight: app.globalData.statusBarHeight,
          navBarHeight: app.globalData.navBarHeight,
          rightSpace: app.globalData.menuButtonRightSpace,
        });
      }
    },
  },
});
