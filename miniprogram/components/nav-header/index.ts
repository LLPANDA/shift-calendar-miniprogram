import { AppGlobalData } from '../../app';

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
  },

  data: {
    statusBarHeight: 44,
    navBarHeight: 44,
    rightSpace: 96,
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
