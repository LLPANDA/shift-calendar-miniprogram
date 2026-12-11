import type {
  CalendarCell,
  DateKey,
  MonthlyStats,
  MutualRestSummary,
  ResolvedSeasonTheme,
  ShiftType,
} from '../models/types';
import {
  addDays,
  formatDateKey,
  getDaysInMonth,
  getTodayKey,
  getWeekdayIndex,
  pad2,
  parseDateKey,
} from './schedule-engine';
import { SEASON_PALETTES } from './season-theme';

export type MutualPosterTheme = 'meadow_calendar' | 'pixel_journal';

export interface MonthlyPosterPayload {
  kind: 'monthly';
  ownerName: string;
  year: number;
  month: number;
  weekStartsOn: 0 | 1;
  cells: CalendarCell[];
  shifts: ShiftType[];
  stats: MonthlyStats;
  seasonTheme?: ResolvedSeasonTheme;
}

export interface MutualRestPosterPayload {
  kind: 'mutual';
  theme?: MutualPosterTheme;
  ownerName: string;
  partnerName: string;
  partnerEmoji: string;
  year: number;
  month: number;
  weekStartsOn?: 0 | 1;
  todayKey?: DateKey;
  summary: MutualRestSummary;
  seasonTheme?: ResolvedSeasonTheme;
}

export type PosterPayload = MonthlyPosterPayload | MutualRestPosterPayload;

function drawRoundRect(
  ctx: WechatMiniprogram.CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function fillRoundRect(
  ctx: WechatMiniprogram.CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
  fill: string,
  stroke?: string,
  lineWidth = 1.5
) {
  drawRoundRect(ctx, x, y, w, h, r);
  ctx.fillStyle = fill;
  ctx.fill();
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = lineWidth;
    ctx.stroke();
  }
}

function drawSeasonalMeadowSky(
  ctx: WechatMiniprogram.CanvasRenderingContext2D,
  width: number,
  season: ResolvedSeasonTheme
): void {
  const p = SEASON_PALETTES[season];
  const [s0, s1, s2, s3, s4] = p.skyBands;
  ctx.fillStyle = s0; ctx.fillRect(0, 0, width, 56);
  ctx.fillStyle = s1; ctx.fillRect(0, 56, width, 46);
  ctx.fillStyle = s2; ctx.fillRect(0, 102, width, 42);
  ctx.fillStyle = s3; ctx.fillRect(0, 136, width, 22);
  ctx.fillStyle = s4; ctx.fillRect(0, 154, width, 18);
  ctx.fillStyle = p.borderColor; ctx.fillRect(0, 170, width, 5);

  const cloudShade = season === 'spring' ? '#F7DCE6' : season === 'autumn' ? '#F0D7B9' : season === 'winter' ? '#D8E8F4' : '#EAF5F2';
  const drawPxCloud = (x: number, y: number, w: number) => {
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(x + 12, y, w - 24, 10);
    ctx.fillRect(x + 4, y + 10, w - 8, 12);
    ctx.fillStyle = cloudShade;
    ctx.fillRect(x, y + 22, w, 8);
  };
  drawPxCloud(54, 20, 94);
  drawPxCloud(320, 28, 80);
  drawPxCloud(556, 18, 104);

  const drawSeasonalTree = (tx: number, ty: number) => {
    if (p.treeStyle === 'sakura' || p.treeStyle === 'maple') {
      const c1 = p.treeStyle === 'sakura' ? '#E07494' : '#B83F2B';
      const c2 = p.treeStyle === 'sakura' ? '#F5A3BC' : '#E0623A';
      const c3 = p.treeStyle === 'sakura' ? '#FFD4E2' : '#F49D52';
      ctx.fillStyle = '#6E4A3A';
      ctx.fillRect(tx - 6, ty + 48, 12, 22);
      ctx.fillStyle = c1;
      ctx.fillRect(tx - 28, ty + 16, 56, 34);
      ctx.fillRect(tx - 34, ty + 24, 68, 20);
      ctx.fillStyle = c2;
      ctx.fillRect(tx - 20, ty + 6, 40, 20);
      ctx.fillStyle = c3;
      ctx.fillRect(tx - 12, ty + 10, 20, 10);
    } else if (p.treeStyle === 'snow_pine') {
      const tiers = [12, 24, 36, 28, 42, 54];
      tiers.forEach((w, idx) => {
        ctx.fillStyle = idx % 2 === 0 ? '#619288' : '#4D7B73';
        ctx.fillRect(tx - w / 2, ty + idx * 10, w, 10);
        if (idx % 2 === 0) {
          ctx.fillStyle = '#FFFFFF';
          ctx.fillRect(tx - w / 2, ty + idx * 10, w, 5);
        }
      });
      ctx.fillStyle = '#6C5447';
      ctx.fillRect(tx - 6, ty + 60, 12, 16);
    } else {
      const tiers = [12, 24, 36, 28, 42, 54];
      tiers.forEach((w, idx) => {
        ctx.fillStyle = idx % 2 === 0 ? '#5F965A' : '#4E824B';
        ctx.fillRect(tx - w / 2, ty + idx * 10, w, 10);
      });
      ctx.fillStyle = '#7A543E';
      ctx.fillRect(tx - 6, ty + 60, 12, 16);
    }
  };
  drawSeasonalTree(44, 96);
  drawSeasonalTree(704, 94);

  // Seasonal floating particles (petals / leaves / snowflakes)
  if (season === 'spring' || season === 'autumn' || season === 'winter') {
    const particleColor = season === 'spring' ? '#F5A3BC' : season === 'autumn' ? '#E0623A' : '#FFFFFF';
    const coords = [[164, 52], [248, 36], [420, 56], [492, 34], [612, 62]];
    ctx.fillStyle = particleColor;
    coords.forEach(([px, py]) => ctx.fillRect(px, py, 7, 7));
  }
}

function getMutualCalendarRowCount(year: number, month: number, weekStartsOn: 0 | 1): number {
  const firstWeekday = getWeekdayIndex(formatDateKey(year, month, 1));
  const leadingDays = weekStartsOn === 1 ? (firstWeekday + 6) % 7 : firstWeekday;
  const daysInMonth = getDaysInMonth(year, month);
  return leadingDays + daysInMonth > 35 ? 6 : 5;
}

export function getPosterLogicalSize(payload: PosterPayload): { width: number; height: number } {
  if (payload.kind === 'monthly') {
    const rows = Math.ceil(payload.cells.length / 7);
    const height = rows > 5 ? 1120 : 1020;
    return { width: 750, height };
  }

  const theme: MutualPosterTheme = payload.theme || 'meadow_calendar';
  if (theme === 'pixel_journal') {
    const list = payload.summary.monthRestDays.length > 0
      ? payload.summary.monthRestDays.slice(0, 8)
      : payload.summary.upcomingRestDays.slice(0, 8);
    const cardRows = list.length > 0 ? Math.ceil(list.length / 2) : 1;
    const height = 430 + cardRows * 168 + 64;
    return { width: 750, height: Math.max(680, height) };
  }

  // 方案 A：星露谷牧场月历 + 共休印章
  const weekStartsOn: 0 | 1 = payload.weekStartsOn === 0 ? 0 : 1;
  const calRows = getMutualCalendarRowCount(payload.year, payload.month, weekStartsOn);
  const displayCount = Math.min(9, payload.summary.monthRestDays.length);
  const chipRows = displayCount > 0 ? Math.ceil(displayCount / 3) : 1;
  const listCardH = 66 + chipRows * 38 + 18;
  const calCardH = 50 + calRows * 82 + 24;
  const height = 316 + calCardH + 22 + listCardH + 64;
  return { width: 750, height };
}

/**
 * 绘制高颜值星露谷四季像素排班海报
 */
export function renderPosterToCanvas(
  ctx: WechatMiniprogram.CanvasRenderingContext2D,
  payload: PosterPayload
): void {
  if (payload.kind === 'monthly') {
    drawMonthlyPoster(ctx, payload);
  } else {
    drawMutualRestPoster(ctx, payload);
  }
}

function drawMonthlyPoster(
  ctx: WechatMiniprogram.CanvasRenderingContext2D,
  data: MonthlyPosterPayload
): void {
  const { width, height } = getPosterLogicalSize(data);
  const season: ResolvedSeasonTheme = data.seasonTheme || 'summer';
  const sp = SEASON_PALETTES[season];

  // 1. 对应季节羊皮纸底色 + 顶部 16-bit 像素四季天幕
  ctx.fillStyle = sp.pageBg;
  ctx.fillRect(0, 0, width, height);
  drawSeasonalMeadowSky(ctx, width, season);

  // 2. 顶部像素白框标题胶囊
  fillRoundRect(ctx, 40, 74, 240, 58, 12, '#FFFDF8', '#5B4636', 3.5);
  ctx.fillStyle = '#3D2E24';
  ctx.font = 'bold 34px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(`${data.year}年${data.month}月`, 160, 104);

  fillRoundRect(ctx, 496, 78, 214, 52, 12, '#FFFDF8', '#5B4636', 3.5);
  ctx.fillStyle = '#3D2E24';
  ctx.font = 'bold 23px -apple-system, "PingFang SC", sans-serif';
  ctx.fillText(`${data.ownerName || '我'}的排班表`, 603, 105);

  // 3. 复古暖白像素主日历卡（带硬边偏移阴影）
  const cardX = 32;
  const cardY = 200;
  const cardW = width - 64;
  const rows = Math.ceil(data.cells.length / 7);
  const cellH = 112;
  const headerH = 58;
  const cardH = headerH + rows * cellH + 22;

  fillRoundRect(ctx, cardX + 7, cardY + 7, cardW, cardH, 16, '#DFCEB4');
  fillRoundRect(ctx, cardX, cardY, cardW, cardH, 16, '#FFFDF8', '#5B4636', 4);

  // 星期表头（暖小麦底 + 周六/周日珊瑚实心胶囊）
  const weekdays = data.weekStartsOn === 1
    ? ['周一', '周二', '周三', '周四', '周五', '周六', '周日']
    : ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];
  const gridX = cardX + 14;
  const colW = (cardW - 28) / 7;

  fillRoundRect(ctx, cardX + 10, cardY + 10, cardW - 20, headerH - 8, 10, '#FAF1E2');
  ctx.font = 'bold 21px -apple-system, "PingFang SC", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  weekdays.forEach((wd, idx) => {
    const isWeekendCol = data.weekStartsOn === 1 ? idx >= 5 : idx === 0 || idx === 6;
    const bx = gridX + idx * colW;
    if (isWeekendCol) {
      fillRoundRect(ctx, bx + 8, cardY + 18, colW - 16, 34, 17, '#EE8567');
    }
    ctx.fillStyle = isWeekendCol ? '#FFFFFF' : '#5B4636';
    ctx.fillText(wd, bx + colW / 2, cardY + 35);
  });

  // 日历格子
  data.cells.forEach((cell, i) => {
    const row = Math.floor(i / 7);
    const col = i % 7;
    const cx = gridX + col * colW;
    const cy = cardY + headerH + 8 + row * cellH;
    const centerX = cx + colW / 2;

    ctx.save();
    if (!cell.isCurrentMonth) {
      ctx.globalAlpha = 0.34;
    }

    // 格子浅底与细网格线
    ctx.fillStyle = cell.isToday ? '#EAF6E4' : cell.isWeekend ? '#FFF8F1' : '#FFFDF9';
    ctx.fillRect(cx + 1, cy + 1, colW - 2, cellH - 2);
    ctx.strokeStyle = '#EFE4D3';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(cx + 1, cy + 1, colW - 2, cellH - 2);

    // 今天 RPG 绿色四角框
    if (cell.isToday) {
      ctx.strokeStyle = '#4EA354';
      ctx.lineWidth = 4;
      const b = 12;
      ctx.beginPath();
      ctx.moveTo(cx + 4, cy + 4 + b); ctx.lineTo(cx + 4, cy + 4); ctx.lineTo(cx + 4 + b, cy + 4);
      ctx.moveTo(cx + colW - 4 - b, cy + 4); ctx.lineTo(cx + colW - 4, cy + 4); ctx.lineTo(cx + colW - 4, cy + 4 + b);
      ctx.moveTo(cx + 4, cy + cellH - 4 - b); ctx.lineTo(cx + 4, cy + cellH - 4); ctx.lineTo(cx + 4 + b, cy + cellH - 4);
      ctx.moveTo(cx + colW - 4 - b, cy + cellH - 4); ctx.lineTo(cx + colW - 4, cy + cellH - 4); ctx.lineTo(cx + colW - 4, cy + cellH - 4 - b);
      ctx.stroke();
    }

    // 国家法定休（绯红）/ 调休班（石板灰）像素角标
    if (cell.holidayTag) {
      fillRoundRect(ctx, cx + colW - 24, cy + 2, 22, 22, 4, cell.holidayTag === '休' ? '#DE4C42' : '#626E78');
      ctx.fillStyle = '#FFFFFF';
      ctx.font = 'bold 13px -apple-system, "PingFang SC", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(cell.holidayTag, cx + colW - 13, cy + 13.5);
    }

    // 左两位公历数字 + 右竖排农历/24节气
    ctx.fillStyle = cell.isToday ? '#468F3B' : cell.isWeekend ? '#D96244' : '#3D2E24';
    ctx.font = 'bold 28px -apple-system, "PingFang SC", sans-serif';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    ctx.fillText(cell.dayStr, centerX + 10, cy + 31);

    ctx.fillStyle = cell.isSpecialLunar ? '#D64538' : '#9A8876';
    ctx.font = cell.isSpecialLunar
      ? 'bold 14px -apple-system, "PingFang SC", sans-serif'
      : '14px -apple-system, "PingFang SC", sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(cell.lunarTop, centerX + 14, cy + 22);
    ctx.fillText(cell.lunarBottom, centerX + 14, cy + 38);

    // 16-bit 立体实心班次色块
    const pillX = cx + 6;
    const pillY = cy + 60;
    const pillW = colW - 12;
    const pillH = 38;
    if (cell.shift && cell.shiftColor) {
      fillRoundRect(ctx, pillX, pillY, pillW, pillH, 7, cell.shiftColor.bg);
      ctx.fillStyle = cell.shiftColor.border;
      ctx.fillRect(pillX + 2, pillY + pillH - 4, pillW - 4, 4);
      ctx.fillStyle = '#FFFFFF';
      ctx.font = 'bold 20px -apple-system, "PingFang SC", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(cell.shift.shortName, centerX, pillY + pillH / 2 - 1);
    } else if (cell.isWeekend && cell.isCurrentMonth) {
      fillRoundRect(ctx, pillX, pillY, pillW, pillH, 7, '#FFEBE2');
      ctx.fillStyle = '#D96244';
      ctx.font = 'bold 18px -apple-system, "PingFang SC", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('周末', centerX, pillY + pillH / 2);
    }

    ctx.restore();
  });

  // 4. 底部像素统计汇总栏
  const sumY = cardY + cardH + 22;
  fillRoundRect(ctx, cardX + 5, sumY + 5, cardW, 60, 12, '#DFCEB4');
  fillRoundRect(ctx, cardX, sumY, cardW, 60, 12, '#FFFDF8', '#5B4636', 3.5);

  let sx = cardX + 22;
  ctx.fillStyle = '#5B4636';
  ctx.font = 'bold 22px -apple-system, "PingFang SC", sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('本月统计:', sx, sumY + 31);
  sx += 108;

  data.stats.breakdown.slice(0, 4).forEach((item) => {
    fillRoundRect(ctx, sx, sumY + 15, 56, 30, 6, item.color.bg);
    ctx.fillStyle = '#FFFFFF';
    ctx.font = 'bold 18px -apple-system, "PingFang SC", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(item.shift.shortName, sx + 28, sumY + 31);
    sx += 62;
    ctx.fillStyle = '#3D2E24';
    ctx.font = 'bold 20px -apple-system, "PingFang SC", sans-serif';
    ctx.textAlign = 'left';
    const cntText = `${item.days}天`;
    ctx.fillText(cntText, sx, sumY + 31);
    sx += ctx.measureText(cntText).width + 20;
  });

  // 5. 底部署名
  ctx.fillStyle = '#9A8876';
  ctx.font = '20px -apple-system, "PingFang SC", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'bottom';
  ctx.fillText(`排班日历 · 出勤 ${data.stats.workDays} 天 · 休息 ${data.stats.restDays} 天 · 预计 ${data.stats.totalHours}h`, width / 2, height - 22);
}

function drawPixelHeart(
  ctx: WechatMiniprogram.CanvasRenderingContext2D,
  cx: number,
  cy: number,
  px: number,
  fill: string
): void {
  const pattern = [
    '0110110',
    '1111111',
    '1111111',
    '0111110',
    '0011100',
    '0001000',
  ];
  const ox = cx - (7 * px) / 2;
  const oy = cy - (6 * px) / 2;
  pattern.forEach((row, r) => {
    for (let c = 0; c < row.length; c++) {
      if (row[c] === '1') {
        ctx.fillStyle = fill;
        ctx.fillRect(ox + c * px, oy + r * px, px, px);
      }
    }
  });
  ctx.fillStyle = '#FFD3C8';
  ctx.fillRect(ox + px, oy + px, px, px);
}

/**
 * 绘制「亲友共同休息日」约定卡片海报（支持方案 A 牧场月历 / 方案 C 像素手账）
 */
function drawMutualRestPoster(
  ctx: WechatMiniprogram.CanvasRenderingContext2D,
  data: MutualRestPosterPayload
): void {
  const theme: MutualPosterTheme = data.theme || 'meadow_calendar';
  if (theme === 'pixel_journal') {
    drawMutualPixelJournalPoster(ctx, data);
  } else {
    drawMutualMeadowCalendarPoster(ctx, data);
  }
}

/**
 * 方案 A：星露谷牧场月历 + 共休印章
 */
function drawMutualMeadowCalendarPoster(
  ctx: WechatMiniprogram.CanvasRenderingContext2D,
  data: MutualRestPosterPayload
): void {
  const { width, height } = getPosterLogicalSize({ ...data, theme: 'meadow_calendar' });
  const fontFamily = '-apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
  const weekStartsOn: 0 | 1 = data.weekStartsOn === 0 ? 0 : 1;
  const todayKey = data.todayKey || getTodayKey();
  const season: ResolvedSeasonTheme = data.seasonTheme || 'summer';
  const sp = SEASON_PALETTES[season];

  // 1. 季节羊皮纸底色 + 顶部 16-bit 像素四季天幕
  ctx.fillStyle = sp.pageBg;
  ctx.fillRect(0, 0, width, height);
  drawSeasonalMeadowSky(ctx, width, season);

  // 2. 顶部双人像素铭牌
  fillRoundRect(ctx, 132 + 5, 58 + 5, 486, 84, 16, 'rgba(91, 70, 54, 0.22)');
  fillRoundRect(ctx, 132, 58, 486, 84, 16, sp.cardBg, sp.borderColor, 4);
  ctx.fillStyle = '#3D2E24';
  ctx.font = `bold 31px ${fontFamily}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(
    `${data.ownerName || '我'}  ♡  ${data.partnerEmoji ? data.partnerEmoji + ' ' : ''}${data.partnerName}`,
    width / 2,
    92
  );
  ctx.fillStyle = '#7E6A58';
  ctx.font = `bold 19px ${fontFamily}`;
  ctx.fillText(`${data.year}年${data.month}月 · 共同休息约定`, width / 2, 124);

  // 3. 倒计时横幅卡片
  const banY = 200;
  fillRoundRect(ctx, 36 + 6, banY + 6, width - 72, 92, 16, '#DFCEB4');
  fillRoundRect(ctx, 36, banY, width - 72, 92, 16, '#FFF2EC', '#5B4636', 4);
  drawPixelHeart(ctx, 82, banY + 46, 5, '#EE6E59');

  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  const next = data.summary.nextRestDay;
  if (next && next.daysFromToday === 0) {
    ctx.fillStyle = '#C74936';
    ctx.font = `bold 29px ${fontFamily}`;
    ctx.fillText('今天就是共同休息日！', 120, banY + 35);
    ctx.fillStyle = '#7E6A58';
    ctx.font = `20px ${fontFamily}`;
    ctx.fillText(`本月共休 ${data.summary.monthCount} 天 · 未来60天共休 ${data.summary.upcomingCount} 天`, 120, banY + 68);
  } else if (next) {
    ctx.fillStyle = '#3D2E24';
    ctx.font = `bold 26px ${fontFamily}`;
    ctx.fillText('距离下次共休还有', 120, banY + 35);
    ctx.fillStyle = '#DE5540';
    ctx.font = `bold 38px ${fontFamily}`;
    const numStr = `${next.daysFromToday}`;
    ctx.fillText(numStr, 336, banY + 34);
    const numW = ctx.measureText(numStr).width;
    ctx.fillStyle = '#3D2E24';
    ctx.font = `bold 26px ${fontFamily}`;
    ctx.fillText('天', 342 + numW, banY + 35);
    ctx.fillStyle = '#7E6A58';
    ctx.font = `20px ${fontFamily}`;
    ctx.fillText(`下一次：${next.monthDayText} ${next.weekdayText}（${next.lunarText}）`, 120, banY + 68);
  } else {
    ctx.fillStyle = '#5B4636';
    ctx.font = `bold 26px ${fontFamily}`;
    ctx.fillText('近期暂无重合的休息日', 120, banY + 35);
    ctx.fillStyle = '#7E6A58';
    ctx.font = `20px ${fontFamily}`;
    ctx.fillText('调整彼此排班后会自动标出共同假期', 120, banY + 68);
  }

  fillRoundRect(ctx, width - 184, banY + 20, 128, 52, 12, '#67B458', '#5B4636', 3);
  ctx.fillStyle = '#FFFFFF';
  ctx.font = `bold 22px ${fontFamily}`;
  ctx.textAlign = 'center';
  ctx.fillText(`共休 ${data.summary.monthCount} 天`, width - 120, banY + 47);

  // 4. 浓缩 7 列像素月历卡（共休日直接盖珊瑚粉「共休♡」红印章）
  const calRows = getMutualCalendarRowCount(data.year, data.month, weekStartsOn);
  const cardX = 36;
  const cardY = 316;
  const cardW = width - 72;
  const headerH = 50;
  const cellH = 82;
  const cardH = headerH + calRows * cellH + 24;

  fillRoundRect(ctx, cardX + 6, cardY + 6, cardW, cardH, 16, '#DFCEB4');
  fillRoundRect(ctx, cardX, cardY, cardW, cardH, 16, '#FFFDF8', '#5B4636', 4);

  const gridX = cardX + 14;
  const colW = (cardW - 28) / 7;
  const weekdays = weekStartsOn === 1
    ? ['周一', '周二', '周三', '周四', '周五', '周六', '周日']
    : ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];

  fillRoundRect(ctx, cardX + 10, cardY + 10, cardW - 20, headerH - 8, 10, '#FAF1E2');
  ctx.font = `bold 20px ${fontFamily}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  weekdays.forEach((wd, idx) => {
    const isWk = weekStartsOn === 1 ? idx >= 5 : idx === 0 || idx === 6;
    const bx = gridX + idx * colW;
    if (isWk) {
      fillRoundRect(ctx, bx + 8, cardY + 15, colW - 16, 30, 15, '#EE8567');
    }
    ctx.fillStyle = isWk ? '#FFFFFF' : '#5B4636';
    ctx.fillText(wd, bx + colW / 2, cardY + 30);
  });

  const mutualDateSet = new Set<string>(data.summary.monthRestDays.map((d) => d.date));
  const firstDateKey = formatDateKey(data.year, data.month, 1);
  const firstWeekday = getWeekdayIndex(firstDateKey);
  const leadingDays = weekStartsOn === 1 ? (firstWeekday + 6) % 7 : firstWeekday;
  const gridStartKey = addDays(firstDateKey, -leadingDays);
  const totalCells = calRows * 7;

  for (let i = 0; i < totalCells; i++) {
    const dateKey = addDays(gridStartKey, i);
    const { year: y, month: m, day: d } = parseDateKey(dateKey);
    const inMonth = y === data.year && m === data.month;
    const weekday = getWeekdayIndex(dateKey);
    const isWk = weekday === 0 || weekday === 6;
    const isMutual = inMonth && mutualDateSet.has(dateKey);
    const isToday = dateKey === todayKey;

    const row = Math.floor(i / 7);
    const col = i % 7;
    const cx = gridX + col * colW;
    const cy = cardY + headerH + 8 + row * cellH;

    ctx.save();
    if (!inMonth) ctx.globalAlpha = 0.28;

    ctx.fillStyle = isMutual ? '#FFF0EB' : isToday ? '#EAF6E4' : isWk ? '#FFF9F3' : '#FFFDF9';
    ctx.fillRect(cx + 1, cy + 1, colW - 2, cellH - 2);
    ctx.strokeStyle = isMutual ? '#EE6E59' : '#EFE4D3';
    ctx.lineWidth = isMutual ? 3 : 1.5;
    ctx.strokeRect(cx + 2, cy + 2, colW - 4, cellH - 4);

    ctx.fillStyle = isMutual ? '#C94433' : isToday ? '#468F3B' : isWk ? '#D96244' : '#3D2E24';
    ctx.font = `bold 24px ${fontFamily}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(pad2(d), cx + colW / 2, cy + 24);

    if (isMutual) {
      fillRoundRect(ctx, cx + 8, cy + 44, colW - 16, 30, 7, '#EE6E59');
      ctx.fillStyle = '#C94A38';
      ctx.fillRect(cx + 10, cy + 70, colW - 20, 4);
      ctx.fillStyle = '#FFFFFF';
      ctx.font = `bold 17px ${fontFamily}`;
      ctx.fillText('共休♡', cx + colW / 2, cy + 59);
    } else if (inMonth) {
      ctx.fillStyle = isToday ? '#468F3B' : '#B8A895';
      ctx.font = `bold 16px ${fontFamily}`;
      ctx.fillText(isToday ? '今天' : isWk ? '周末' : '·', cx + colW / 2, cy + 58);
    }
    ctx.restore();
  }

  // 5. 底部精选共休日期清单卡片
  const listY = cardY + cardH + 22;
  const monthList = data.summary.monthRestDays.slice(0, 9);
  const chipRows = monthList.length > 0 ? Math.ceil(monthList.length / 3) : 1;
  const listCardH = 66 + chipRows * 38 + 18;

  fillRoundRect(ctx, 36 + 5, listY + 5, width - 72, listCardH, 16, '#DFCEB4');
  fillRoundRect(ctx, 36, listY, width - 72, listCardH, 16, '#FFFDF8', '#5B4636', 4);

  ctx.fillStyle = '#5B4636';
  ctx.font = `bold 22px ${fontFamily}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  const moreHint = data.summary.monthRestDays.length > 9 ? `（展示前9天）` : '';
  ctx.fillText(`本月共休日清单（${data.summary.monthCount}天）${moreHint}`, 58, listY + 18);

  if (monthList.length === 0) {
    ctx.fillStyle = '#9A8876';
    ctx.font = `21px ${fontFamily}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`${data.month}月暂未匹配到共同休息日，可切换月份或微调排班`, width / 2, listY + 78);
  } else {
    monthList.forEach((d, idx) => {
      const c = idx % 3;
      const r = Math.floor(idx / 3);
      const px = 58 + c * 214;
      const py = listY + 56 + r * 38;
      fillRoundRect(ctx, px, py, 200, 30, 8, '#FAF1E2', '#DECDB5', 1.5);
      ctx.fillStyle = '#EE6E59';
      ctx.fillRect(px + 9, py + 10, 10, 10);
      ctx.fillStyle = '#3D2E24';
      ctx.font = `bold 17px ${fontFamily}`;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(`${d.monthDayText} ${d.weekdayText}`, px + 26, py + 16);
    });
  }

  // 6. 底部署名
  ctx.fillStyle = '#9A8876';
  ctx.font = `20px ${fontFamily}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'bottom';
  ctx.fillText('排班日历 · 把共同的假期留给重要的人', width / 2, height - 22);
}

/**
 * 方案 C：治愈像素手账 · 日历撕页墙
 */
function drawMutualPixelJournalPoster(
  ctx: WechatMiniprogram.CanvasRenderingContext2D,
  data: MutualRestPosterPayload
): void {
  const { width, height } = getPosterLogicalSize({ ...data, theme: 'pixel_journal' });
  const fontFamily = '-apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
  const season: ResolvedSeasonTheme = data.seasonTheme || 'summer';
  const sp = SEASON_PALETTES[season];

  // 1. 季节手账桌面底色 + 活页手账本主体
  ctx.fillStyle = sp.journalDeskBg;
  ctx.fillRect(0, 0, width, height);

  const bx = 36;
  const by = 52;
  const bw = width - 72;
  const bh = height - 108;

  fillRoundRect(ctx, bx + 7, by + 7, bw, bh, 20, sp.shadowColor);
  fillRoundRect(ctx, bx, by, bw, bh, 20, sp.cardBg, sp.borderColor, 4.5);

  // 方格手账底纹
  ctx.strokeStyle = 'rgba(200, 185, 165, 0.34)';
  ctx.lineWidth = 1;
  for (let gx = bx + 28; gx < bx + bw; gx += 28) {
    ctx.beginPath();
    ctx.moveTo(gx, by + 32);
    ctx.lineTo(gx, by + bh - 12);
    ctx.stroke();
  }
  for (let gy = by + 36; gy < by + bh; gy += 28) {
    ctx.beginPath();
    ctx.moveTo(bx + 12, gy);
    ctx.lineTo(bx + bw - 12, gy);
    ctx.stroke();
  }

  // 顶部 8 枚金色活页环
  for (let i = 0; i < 8; i++) {
    const rx = bx + 60 + i * 80;
    ctx.fillStyle = sp.shadowColor;
    ctx.beginPath();
    ctx.arc(rx, by + 26, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = sp.borderColor;
    ctx.lineWidth = 2.5;
    ctx.stroke();
    fillRoundRect(ctx, rx - 6, by - 22, 12, 48, 6, '#F5BA54', sp.borderColor, 3);
  }

  // 2. 季节和纸胶带标题栏
  fillRoundRect(ctx, 92, by + 64, width - 184, 62, 12, sp.journalTapeBg, sp.borderColor, 3.5);
  ctx.fillStyle = '#3D2E24';
  ctx.font = `bold 30px ${fontFamily}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(
    `${data.ownerName || '我'} ♡ ${data.partnerEmoji ? data.partnerEmoji + ' ' : ''}${data.partnerName} 的共休手账`,
    width / 2,
    by + 95
  );

  // 3. 季节便签倒计时条
  fillRoundRect(ctx, bx + 30, by + 148, bw - 60, 100, 16, sp.journalStickyBg, sp.borderColor, 3.5);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  const next = data.summary.nextRestDay;
  if (next && next.daysFromToday === 0) {
    ctx.fillStyle = '#3D7B32';
    ctx.font = `bold 30px ${fontFamily}`;
    ctx.fillText('✨ 今天一起休！快出发吧', bx + 52, by + 184);
    ctx.fillStyle = '#5B4636';
    ctx.font = `bold 19px ${fontFamily}`;
    ctx.fillText(`${data.year}年${data.month}月共休 ${data.summary.monthCount} 天 · 未来60天共休 ${data.summary.upcomingCount} 天`, bx + 52, by + 222);
  } else if (next) {
    ctx.fillStyle = '#3D2E24';
    ctx.font = `bold 27px ${fontFamily}`;
    ctx.fillText(`距下次共休还有 ${next.daysFromToday} 天`, bx + 52, by + 184);
    ctx.fillStyle = '#5E7A56';
    ctx.font = `bold 19px ${fontFamily}`;
    ctx.fillText(`约定日：${next.monthDayText} ${next.weekdayText} · 未来60天共休 ${data.summary.upcomingCount} 天`, bx + 52, by + 222);
  } else {
    ctx.fillStyle = '#5B4636';
    ctx.font = `bold 26px ${fontFamily}`;
    ctx.fillText('近期暂无共同休息日', bx + 52, by + 184);
    ctx.fillStyle = '#7E6A58';
    ctx.font = `19px ${fontFamily}`;
    ctx.fillText('完善双方排班后，系统会自动贴满共休便签', bx + 52, by + 222);
  }

  // 右侧天数小方块
  fillRoundRect(ctx, bx + bw - 172, by + 170, 120, 56, 12, '#FFFDF8', '#5B4636', 3);
  ctx.fillStyle = '#DE5540';
  ctx.font = `bold 27px ${fontFamily}`;
  ctx.textAlign = 'center';
  ctx.fillText(`${data.summary.monthCount} 天`, bx + bw - 112, by + 191);
  ctx.fillStyle = '#7E6A58';
  ctx.font = `bold 15px ${fontFamily}`;
  ctx.fillText(`${data.month}月共休`, bx + bw - 112, by + 215);

  // 4. 2 列彩色撕页日历便签墙
  const useMonthList = data.summary.monthRestDays.length > 0;
  const displayList = useMonthList
    ? data.summary.monthRestDays.slice(0, 8)
    : data.summary.upcomingRestDays.slice(0, 8);
  const gridTop = by + 272;
  const cardW = (bw - 84) / 2;
  const cardH = 148;
  const headerColors = ['#EE8567', '#67B458', '#5AA3D0', '#E8A848', '#A280D8', '#E5798E'];

  if (displayList.length === 0) {
    fillRoundRect(ctx, bx + 30, gridTop, bw - 60, 148, 16, '#FFFDF8', '#DECDB5', 3);
    ctx.fillStyle = '#8C7764';
    ctx.font = `24px ${fontFamily}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('暂未匹配到共同休息日，快去完善排班吧', width / 2, gridTop + 74);
  } else {
    displayList.forEach((item, idx) => {
      const col = idx % 2;
      const row = Math.floor(idx / 2);
      const cx = bx + 30 + col * (cardW + 24);
      const cy = gridTop + row * (cardH + 20);
      const hdrColor = headerColors[idx % headerColors.length];
      const { month: itemMonth, day: itemDay } = parseDateKey(item.date);

      fillRoundRect(ctx, cx + 5, cy + 5, cardW, cardH, 14, '#E2D2B8');
      fillRoundRect(ctx, cx, cy, cardW, cardH, 14, '#FFFDF8', '#5B4636', 3.5);

      ctx.save();
      drawRoundRect(ctx, cx + 1.5, cy + 1.5, cardW - 3, 40, 11);
      ctx.clip();
      ctx.fillStyle = hdrColor;
      ctx.fillRect(cx, cy, cardW, 42);
      ctx.restore();
      ctx.fillStyle = '#5B4636';
      ctx.fillRect(cx, cy + 40, cardW, 3);

      ctx.fillStyle = '#FFFFFF';
      ctx.font = `bold 19px ${fontFamily}`;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(`${itemMonth}月 · ${item.weekdayText}`, cx + 16, cy + 21);

      const tagTxt = item.daysFromToday === 0
        ? '今天'
        : item.daysFromToday > 0
          ? `${item.daysFromToday}天后`
          : '已过';
      fillRoundRect(ctx, cx + cardW - 82, cy + 8, 70, 24, 6, 'rgba(255, 255, 255, 0.28)');
      ctx.fillStyle = '#FFFFFF';
      ctx.font = `bold 15px ${fontFamily}`;
      ctx.textAlign = 'center';
      ctx.fillText(tagTxt, cx + cardW - 47, cy + 20);

      // 大号日期数字
      ctx.fillStyle = '#3D2E24';
      ctx.font = `bold 48px ${fontFamily}`;
      ctx.textAlign = 'left';
      ctx.fillText(pad2(itemDay), cx + 20, cy + 94);

      ctx.fillStyle = '#7E6A58';
      ctx.font = `bold 20px ${fontFamily}`;
      ctx.fillText(`农历 ${item.lunarText}`, cx + 98, cy + 82);
      ctx.fillStyle = item.holidayTag === '休' ? '#D64538' : '#9A8876';
      ctx.font = `bold 17px ${fontFamily}`;
      ctx.fillText(item.holidayTag === '休' ? '法定节假日 · 休' : '双方共同休息日', cx + 98, cy + 112);
    });
  }

  // 5. 底部署名
  ctx.fillStyle = '#7E6A58';
  ctx.font = `bold 19px ${fontFamily}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'bottom';
  ctx.fillText('✎ 记下每一个重合的假期，见面永远是最好的礼物 · 排班日历', width / 2, height - 22);
}
