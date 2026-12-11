interface TabItem {
  pagePath: string;
  text: string;
  key: 'calendar' | 'insights' | 'profile';
}

Component({
  data: {
    selected: 0,
    list: [
      { pagePath: '/pages/calendar/index', text: '日历', key: 'calendar' },
      { pagePath: '/pages/insights/index', text: '共休与统计', key: 'insights' },
      { pagePath: '/pages/profile/index', text: '我的', key: 'profile' },
    ] as TabItem[],
  },

  methods: {
    onSwitchTab(e: WechatMiniprogram.CustomEvent<{}, {}, { path: string; index: number }>) {
      const { path, index } = e.currentTarget.dataset;
      if (index === this.data.selected) return;
      try {
        wx.vibrateShort({ type: 'light' });
      } catch {
        // Ignore on unsupported simulators
      }
      wx.switchTab({ url: path });
    },
  },
});
