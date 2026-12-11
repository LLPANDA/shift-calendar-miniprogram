import { getTodayKey, parseDateKey } from '../../services/schedule-engine';

const MONTHS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];

Component({
  options: {
    styleIsolation: 'apply-shared',
  },

  properties: {
    visible: {
      type: Boolean,
      value: false,
    },
    year: {
      type: Number,
      value: 2026,
    },
    month: {
      type: Number,
      value: 12,
    },
  },

  data: {
    draftYear: 2026,
    months: MONTHS,
    quickYears: [2025, 2026, 2027, 2028],
    todayYear: 2026,
    todayMonth: 12,
  },

  observers: {
    'visible, year'(visible: boolean, year: number) {
      if (!visible) return;
      const today = parseDateKey(getTodayKey());
      const base = year || today.year;
      this.setData({
        draftYear: base,
        quickYears: [base - 1, base, base + 1, base + 2],
        todayYear: today.year,
        todayMonth: today.month,
      });
    },
  },

  methods: {
    onClose() {
      this.triggerEvent('close');
    },

    noop() {},

    onStepYear(e: WechatMiniprogram.CustomEvent<{}, {}, { delta: number }>) {
      const delta = Number(e.currentTarget.dataset.delta) || 0;
      const next = Math.min(2099, Math.max(1901, this.data.draftYear + delta));
      this.setData({ draftYear: next });
    },

    onPickQuickYear(e: WechatMiniprogram.CustomEvent<{}, {}, { year: number }>) {
      this.setData({ draftYear: Number(e.currentTarget.dataset.year) });
    },

    onPickMonth(e: WechatMiniprogram.CustomEvent<{}, {}, { month: number }>) {
      const month = Number(e.currentTarget.dataset.month);
      this.triggerEvent('select', { year: this.data.draftYear, month });
    },

    onJumpToday() {
      this.triggerEvent('select', {
        year: this.data.todayYear,
        month: this.data.todayMonth,
        isToday: true,
      });
    },
  },
});
