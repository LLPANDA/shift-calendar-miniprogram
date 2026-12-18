import assert from 'node:assert/strict';
import test from 'node:test';

import {
  getCalendarMeta,
  getHolidayCoverageSummary,
  setRemoteHolidays,
} from '../miniprogram/services/calendar-meta.ts';
import { createDefaultShifts } from '../miniprogram/services/palette.ts';
import {
  buildMonthGrid,
  calculateShiftHours,
  computeMonthlyStats,
  computeMutualRestSummary,
  decodeShareSchedule,
  encodeShareSchedule,
  resolveShiftForDate,
} from '../miniprogram/services/schedule-engine.ts';
import {
  buildPublicShareSnapshot,
  extractHolidayMapFromCloudDocs,
  generateShareCode,
  normalizeShareCode,
} from '../miniprogram/services/cloud-sync.ts';
import { ScheduleRepository } from '../miniprogram/services/schedule-repository.ts';
import {
  getSeasonByMonth,
  getSeasonPalette,
  resolveSeasonTheme,
} from '../miniprogram/services/season-theme.ts';
import { MemoryStorageAdapter } from '../miniprogram/services/storage-adapter.ts';

test('离线农历与法定节假日准确性校验（2025-2027）', () => {
  const cny2025 = getCalendarMeta(2025, 1, 29);
  assert.equal(cny2025.fullText, '正月初一');
  assert.equal(cny2025.festivalName, '春节');
  assert.equal(cny2025.holidayTag, '休');

  const cny2026 = getCalendarMeta(2026, 2, 17);
  assert.equal(cny2026.fullText, '正月初一');
  assert.equal(cny2026.festivalName, '春节');
  assert.equal(cny2026.holidayTag, '休');

  const midAutumn2026 = getCalendarMeta(2026, 9, 25);
  assert.equal(midAutumn2026.fullText, '八月十五');
  assert.equal(midAutumn2026.festivalName, '中秋');
  assert.equal(midAutumn2026.holidayTag, '休');

  const adjustedWork2026 = getCalendarMeta(2026, 10, 10);
  assert.equal(adjustedWork2026.holidayTag, '班');

  // 2027 国务院官方放假调休校验（国办发明电〔2026〕10号）
  const cny2027 = getCalendarMeta(2027, 2, 6);
  assert.equal(cny2027.fullText, '正月初一');
  assert.equal(cny2027.festivalName, '春节');
  assert.equal(cny2027.holidayTag, '休');
  assert.equal(getCalendarMeta(2027, 1, 31).holidayTag, '班');
  assert.equal(getCalendarMeta(2027, 2, 5).holidayTag, '休');
  assert.equal(getCalendarMeta(2027, 2, 12).holidayTag, '休');
  assert.equal(getCalendarMeta(2027, 2, 13).holidayTag, '休');
  assert.equal(getCalendarMeta(2027, 2, 14).holidayTag, '班');
  assert.equal(getCalendarMeta(2027, 5, 8).holidayTag, '班');
  assert.equal(getCalendarMeta(2027, 6, 9).holidayTag, '休');
  assert.equal(getCalendarMeta(2027, 6, 10).holidayTag, '');
  assert.equal(getCalendarMeta(2027, 9, 15).holidayTag, '休');
  assert.equal(getCalendarMeta(2027, 9, 16).holidayTag, '');
  assert.equal(getCalendarMeta(2027, 9, 26).holidayTag, '班');
  assert.equal(getCalendarMeta(2027, 10, 9).holidayTag, '班');
});

test('单班工时计算（含跨夜班与休息日）', () => {
  assert.equal(calculateShiftHours('08:00', '17:00', false), 9);
  assert.equal(calculateShiftHours('22:00', '08:00', false), 10);
  assert.equal(calculateShiftHours('08:30', '17:00', false), 8.5);
  assert.equal(calculateShiftHours('08:00', '17:00', true), 0);
  assert.equal(calculateShiftHours('', '', false), 0);
});

test('周期排班展开与单日覆盖优先级', () => {
  const shifts = createDefaultShifts();
  const [day, , night, rest] = shifts;
  const rules = [
    {
      id: 'r1',
      name: '白夜休休',
      startDate: '2026-12-01',
      endDate: '2026-12-31',
      pattern: [day.id, night.id, rest.id, rest.id],
      createdAt: 1000,
    },
  ];
  const overrides = {
    '2026-12-02': rest.id, // 手动将原本的夜班改为休息
    '2026-12-05': null,    // 手动显式清空
  };

  assert.equal(resolveShiftForDate('2026-12-01', shifts, rules, overrides).shift?.id, day.id);
  assert.equal(resolveShiftForDate('2026-12-02', shifts, rules, overrides).shift?.id, rest.id);
  assert.equal(resolveShiftForDate('2026-12-02', shifts, rules, overrides).source, 'override');
  assert.equal(resolveShiftForDate('2026-12-03', shifts, rules, overrides).shift?.id, rest.id);
  assert.equal(resolveShiftForDate('2026-12-04', shifts, rules, overrides).shift?.id, rest.id);
  assert.equal(resolveShiftForDate('2026-12-05', shifts, rules, overrides).shift, null);
  assert.equal(resolveShiftForDate('2026-12-06', shifts, rules, overrides).shift?.id, night.id);
});

test('月度日历网格与月度统计计算', () => {
  const repo = new ScheduleRepository(new MemoryStorageAdapter());
  repo.bootstrap();
  const shifts = repo.getShifts();
  const [day, , night, rest] = shifts;

  repo.addCycleRule({
    name: '白夜休休',
    startDate: '2026-12-01',
    endDate: '2026-12-31',
    pattern: [day.id, night.id, rest.id, rest.id],
  });
  repo.setDayNote('2026-12-10', '晚上聚餐');

  const db = repo.getDatabase();
  const gridMon = buildMonthGrid(2026, 12, shifts, db.cycleRules, db.dayEntries, db.settings, '2026-12-10');
  // 2026-12-01 为周二，周一为起始日时前面补 1 天，1+31=32 <= 35 格
  assert.equal(gridMon.length, 35);
  assert.equal(gridMon[0].date, '2026-11-30');
  assert.equal(gridMon[1].date, '2026-12-01');
  const todayCell = gridMon.find((c) => c.date === '2026-12-10');
  assert.equal(todayCell?.isToday, true);
  assert.equal(todayCell?.hasNote, true);

  const stats = computeMonthlyStats(2026, 12, shifts, db.cycleRules, db.dayEntries);
  assert.equal(stats.totalDays, 31);
  assert.equal(stats.scheduledDays, 31);
  // 31天按 白(8h)/夜(10h)/休/休：7组完整 + 白/夜/休 => 8白(64h) + 8夜(80h) + 15休
  assert.equal(stats.workDays, 16);
  assert.equal(stats.restDays, 15);
  assert.equal(stats.totalHours, 144);
});

test('亲友共同休息日匹配与倒计时计算', () => {
  const repo = new ScheduleRepository(new MemoryStorageAdapter());
  repo.bootstrap();
  const shifts = repo.getShifts();
  const [day, , night, rest] = shifts;

  // 我的班表：2026-12-01 起 白夜休休（休息日含 12-03, 04, 07, 08, 11, 12, 15, 16...）
  repo.addCycleRule({
    name: '白夜休休',
    startDate: '2026-12-01',
    endDate: '',
    pattern: [day.id, night.id, rest.id, rest.id],
  });

  // 伴侣班表：周末双休（2026-12-05/06, 12-12/13, 12-19/20, 12-26/27 休息）
  const partner = repo.upsertPartner({
    name: '小夏',
    avatarEmoji: '🌷',
    colorId: 'sakura',
    shifts,
    cycleRules: [
      {
        id: 'pr1',
        name: '周末双休',
        startDate: '2024-01-01',
        endDate: '',
        pattern: [day.id, day.id, day.id, day.id, day.id, rest.id, rest.id],
        createdAt: 1000,
      },
    ],
    overrides: {},
    source: 'manual',
  });

  const db = repo.getDatabase();
  const summary = computeMutualRestSummary(
    2026,
    12,
    shifts,
    db.cycleRules,
    db.dayEntries,
    partner,
    '2026-12-10'
  );

  // 12月重合的休息日：12-12(周六)、12-19(周六)、12-20(周日)、12-27(周日)
  const monthDates = summary.monthRestDays.map((d) => d.date);
  assert.ok(monthDates.includes('2026-12-12'));
  assert.equal(summary.nextRestDay?.date, '2026-12-12');
  assert.equal(summary.nextRestDay?.daysFromToday, 2);
});

test('微信轻分享编码与解码往返测试及链接长度校验', () => {
  const repo = new ScheduleRepository(new MemoryStorageAdapter());
  repo.bootstrap();
  const shifts = repo.getShifts();
  const [day, , night, rest] = shifts;

  repo.addCycleRule({
    name: '白夜休休',
    startDate: '2026-12-01',
    endDate: '',
    pattern: [day.id, night.id, rest.id, rest.id],
  });
  repo.setDayShift('2026-12-15', rest.id);

  const db = repo.getDatabase();
  const encoded = encodeShareSchedule('林溪', 2026, 12, shifts, db.cycleRules, db.dayEntries);
  assert.ok(encoded.length < 1500, `分享参数长度应足够轻量，实际为 ${encoded.length}`);

  const decoded = decodeShareSchedule(encoded);
  assert.ok(decoded);
  assert.equal(decoded!.ownerName, '林溪');
  assert.equal(decoded!.year, 2026);
  assert.equal(decoded!.month, 12);
  assert.equal(decoded!.overrides['2026-12-15'], rest.id);
  assert.equal(decoded!.cycleRules.length, 1);

  // 验证导入到另一个仓库后保留备注与支持 JSON 备份恢复
  const friendRepo = new ScheduleRepository(new MemoryStorageAdapter());
  friendRepo.bootstrap();
  const imported = friendRepo.importPartnerFromShare(decoded!);
  assert.equal(imported.name, '林溪');
  assert.equal(imported.source, 'shared');

  const backup = friendRepo.exportBackupJson();
  friendRepo.resetAll();
  assert.equal(friendRepo.getPartners().length, 0);
  assert.equal(friendRepo.importBackupJson(backup), true);
  assert.equal(friendRepo.getPartners().length, 1);
});

test('星露谷四季主题自动切换与调色板校验', () => {
  assert.equal(getSeasonByMonth(3), 'spring');
  assert.equal(getSeasonByMonth(5), 'spring');
  assert.equal(getSeasonByMonth(7), 'summer');
  assert.equal(getSeasonByMonth(10), 'autumn');
  assert.equal(getSeasonByMonth(12), 'winter');
  assert.equal(getSeasonByMonth(1), 'winter');

  assert.equal(resolveSeasonTheme('auto', 4), 'spring');
  assert.equal(resolveSeasonTheme('autumn', 4), 'autumn');

  const winterPalette = getSeasonPalette('auto', 12);
  assert.equal(winterPalette.id, 'winter');
  assert.equal(winterPalette.bannerSrc, '/assets/pixel-meadow-winter.png');
  assert.equal(winterPalette.treeStyle, 'snow_pine');
});

test('CloudBase 云同步快照脱敏、回放不循环触发与亲友班次同步', () => {
  const repo = new ScheduleRepository(new MemoryStorageAdapter());
  repo.bootstrap();
  repo.updateSettings({
    userName: '星露',
    cloudSyncEnabled: true,
    cloudEnvId: 'cloud1-demo-env',
  });

  const shifts = repo.getShifts();
  repo.setDayShift('2026-12-20', shifts[3].id);
  repo.setDayNote('2026-12-20', '私密约会备注不应泄露');

  const code = generateShareCode(6);
  assert.equal(code.length, 6);
  assert.equal(normalizeShareCode(' a7-k9m2 '), 'A7K9M2');

  const publicSnap = buildPublicShareSnapshot(repo.getDatabase(), code);
  assert.equal(publicSnap.ownerName, '星露');
  assert.equal(publicSnap.overrides['2026-12-20'], shifts[3].id);
  assert.equal('dayEntries' in publicSnap, false);
  assert.equal(JSON.stringify(publicSnap).includes('私密约会备注'), false);

  // 验证应用云端快照时不会触发 onAfterSave 循环，且保留本机云环境配置
  let saveEvents = 0;
  repo.setAfterSaveListener(() => { saveEvents++; });
  const remoteDb = JSON.parse(JSON.stringify(repo.getDatabase()));
  remoteDb.settings.userName = '云端更新称呼';
  remoteDb.settings.cloudEnvId = '';
  repo.applyCloudSnapshot(remoteDb);

  assert.equal(saveEvents, 0);
  assert.equal(repo.getSettings().userName, '云端更新称呼');
  assert.equal(repo.getSettings().cloudEnvId, 'cloud1-demo-env');
});

test('云端节假日免发版热更新（2028+ 扩展与格式兼容校验）', () => {
  const parsed = extractHolidayMapFromCloudDocs([
    {
      year: 2028,
      holidays: {
        '2028-01-01': '休',
        '2028-01-02': '休',
        '2028-01-22': '班',
        'invalid-key': '休',
        '2028-01-03': '其他',
      },
    },
    {
      '2028-10-01': '休',
    },
  ]);

  assert.equal(Object.keys(parsed).length, 4);
  assert.equal(setRemoteHolidays(parsed, false), 4);
  assert.equal(getCalendarMeta(2028, 1, 1).holidayTag, '休');
  assert.equal(getCalendarMeta(2028, 1, 22).holidayTag, '班');
  assert.equal(getCalendarMeta(2028, 10, 1).holidayTag, '休');

  const summary = getHolidayCoverageSummary();
  assert.deepEqual(summary.extraYears, [2028]);
  assert.equal(summary.totalExtraDays, 4);

  // 清理测试态远程覆盖
  setRemoteHolidays({}, false);
});
