import { ColorTheme, DateKey, ShiftType } from '../../models/types';
import { CYCLE_PRESETS, getColorById } from '../../services/palette';
import { addDays, getTodayKey } from '../../services/schedule-engine';

interface EnrichedShift extends ShiftType {
  color: ColorTheme;
}

interface PatternStep {
  stepKey: string;
  shiftId: string;
  shortName: string;
  name: string;
  bg: string;
  text: string;
  border: string;
}

let stepSeq = 0;

Component({
  options: {
    styleIsolation: 'apply-shared',
  },

  properties: {
    visible: {
      type: Boolean,
      value: false,
    },
    shifts: {
      type: Array,
      value: [] as ShiftType[],
    },
    initialStartDate: {
      type: String,
      value: '',
    },
  },

  data: {
    presets: CYCLE_PRESETS,
    activePresetId: '',
    ruleName: '周期排班',
    startDate: getTodayKey(),
    durationMode: '3m' as '1m' | '3m' | '6m' | 'forever',
    clearOverrides: true,
    enrichedShifts: [] as EnrichedShift[],
    patternSteps: [] as PatternStep[],
  },

  observers: {
    'visible, shifts, initialStartDate'(visible: boolean, shifts: ShiftType[], initialStartDate: string) {
      if (!visible) return;
      const enriched: EnrichedShift[] = (shifts || []).map((s) => ({
        ...s,
        color: getColorById(s.colorId),
      }));
      const startDate = initialStartDate || getTodayKey();
      const hasSteps = this.data.patternSteps.length > 0;
      this.setData({
        enrichedShifts: enriched,
        startDate,
      });
      if (!hasSteps && enriched.length > 0) {
        this.applyPresetById('preset_dnrr', enriched);
      }
    },
  },

  methods: {
    onClose() {
      this.triggerEvent('close');
    },

    noop() {
      // Prevent mask tap propagation
    },

    applyPresetById(presetId: string, shiftList?: EnrichedShift[]) {
      const list = shiftList || this.data.enrichedShifts;
      const preset = CYCLE_PRESETS.find((p) => p.id === presetId);
      if (!preset || list.length === 0) return;

      const steps: PatternStep[] = [];
      for (const label of preset.patternLabels) {
        const matched =
          list.find((s) => s.name === label) ||
          list.find((s) => s.shortName === label.slice(0, 1)) ||
          (label === '休息' ? list.find((s) => s.isRest) : list.find((s) => !s.isRest)) ||
          list[0];
        if (matched) {
          steps.push({
            stepKey: `st_${++stepSeq}`,
            shiftId: matched.id,
            shortName: matched.shortName,
            name: matched.name,
            bg: matched.color.bg,
            text: matched.color.text,
            border: matched.color.border,
          });
        }
      }

      this.setData({
        activePresetId: preset.id,
        ruleName: preset.name,
        patternSteps: steps,
      });
    },

    onSelectPreset(e: WechatMiniprogram.CustomEvent<{}, {}, { id: string }>) {
      this.applyPresetById(e.currentTarget.dataset.id);
    },

    onNameInput(e: WechatMiniprogram.CustomEvent<{ value: string }>) {
      this.setData({ ruleName: e.detail.value });
    },

    onAppendShift(e: WechatMiniprogram.CustomEvent<{}, {}, { id: string }>) {
      const shiftId = e.currentTarget.dataset.id;
      const found = this.data.enrichedShifts.find((s) => s.id === shiftId);
      if (!found) return;
      if (this.data.patternSteps.length >= 28) {
        wx.showToast({ title: '单周期最多28天', icon: 'none' });
        return;
      }
      const next = [
        ...this.data.patternSteps,
        {
          stepKey: `st_${++stepSeq}`,
          shiftId: found.id,
          shortName: found.shortName,
          name: found.name,
          bg: found.color.bg,
          text: found.color.text,
          border: found.color.border,
        },
      ];
      this.setData({
        patternSteps: next,
        activePresetId: '',
      });
    },

    onRemoveStep(e: WechatMiniprogram.CustomEvent<{}, {}, { index: number }>) {
      const idx = e.currentTarget.dataset.index;
      const next = this.data.patternSteps.filter((_, i) => i !== idx);
      this.setData({
        patternSteps: next,
        activePresetId: '',
      });
    },

    onClearSteps() {
      this.setData({ patternSteps: [], activePresetId: '' });
    },

    onStartDateChange(e: WechatMiniprogram.CustomEvent<{ value: DateKey }>) {
      this.setData({ startDate: e.detail.value });
    },

    onSelectDuration(e: WechatMiniprogram.CustomEvent<{}, {}, { mode: '1m' | '3m' | '6m' | 'forever' }>) {
      this.setData({ durationMode: e.currentTarget.dataset.mode });
    },

    onToggleClearOverrides() {
      this.setData({ clearOverrides: !this.data.clearOverrides });
    },

    onConfirm() {
      if (this.data.patternSteps.length === 0) {
        wx.showToast({ title: '请先编排周期班次', icon: 'none' });
        return;
      }

      let endDate = '';
      if (this.data.durationMode === '1m') {
        endDate = addDays(this.data.startDate, 30);
      } else if (this.data.durationMode === '3m') {
        endDate = addDays(this.data.startDate, 90);
      } else if (this.data.durationMode === '6m') {
        endDate = addDays(this.data.startDate, 180);
      }

      this.triggerEvent('confirm', {
        name: this.data.ruleName.trim() || `${this.data.patternSteps.length}天循环`,
        startDate: this.data.startDate,
        endDate,
        pattern: this.data.patternSteps.map((s) => s.shiftId),
        clearOverrides: this.data.clearOverrides,
      });
    },
  },
});
