import {
  CalendarCell,
  MonthlyStats,
  MutualRestSummary,
  ShiftType,
} from '../models/types';
import { getColorById } from './palette';

export interface MonthlyPosterPayload {
  kind: 'monthly';
  ownerName: string;
  year: number;
  month: number;
  weekStartsOn: 0 | 1;
  cells: CalendarCell[];
  shifts: ShiftType[];
  stats: MonthlyStats;
}

export interface MutualRestPosterPayload {
  kind: 'mutual';
  ownerName: string;
  partnerName: string;
  partnerEmoji: string;
  year: number;
  month: number;
  summary: MutualRestSummary;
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

export function getPosterLogicalSize(payload: PosterPayload): { width: number; height: number } {
  if (payload.kind === 'monthly') {
    const rows = Math.ceil(payload.cells.length / 7);
    const height = rows > 5 ? 1120 : 1020;
    return { width: 750, height };
  }
  const listCount = Math.min(
    8,
    Math.max(3, payload.summary.monthRestDays.length || payload.summary.upcomingRestDays.length)
  );
  return { width: 750, height: 500 + listCount * 76 };
}

/**
 * 绘制高颜值日系清新月度班表海报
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

  // 1. 星露谷暖羊皮纸底色 + 顶部 16-bit 像素晴空草地松林背景
  ctx.fillStyle = '#FDF7EB';
  ctx.fillRect(0, 0, width, height);

  // 分层像素天空带
  ctx.fillStyle = '#CFE8EE';
  ctx.fillRect(0, 0, width, 54);
  ctx.fillStyle = '#DCEEEB';
  ctx.fillRect(0, 54, width, 46);
  ctx.fillStyle = '#E8F2E6';
  ctx.fillRect(0, 100, width, 42);
  ctx.fillStyle = '#A8D08D';
  ctx.fillRect(0, 134, width, 24);
  ctx.fillStyle = '#7BB063';
  ctx.fillRect(0, 152, width, 18);
  ctx.fillStyle = '#5B4636';
  ctx.fillRect(0, 170, width, 5);

  // 像素白云
  const drawPxCloud = (x: number, y: number, w: number) => {
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(x + 12, y, w - 24, 10);
    ctx.fillRect(x + 4, y + 10, w - 8, 12);
    ctx.fillStyle = '#EAF5F2';
    ctx.fillRect(x, y + 22, w, 8);
  };
  drawPxCloud(60, 22, 92);
  drawPxCloud(310, 32, 76);
  drawPxCloud(540, 20, 104);

  // 像素松树
  const drawPxPine = (tx: number, ty: number) => {
    const tiers = [12, 24, 36, 28, 42, 54];
    tiers.forEach((w, idx) => {
      ctx.fillStyle = idx % 2 === 0 ? '#5F965A' : '#4E824B';
      ctx.fillRect(tx - w / 2, ty + idx * 10, w, 10);
    });
    ctx.fillStyle = '#7A543E';
    ctx.fillRect(tx - 6, ty + 60, 12, 16);
  };
  drawPxPine(44, 96);
  drawPxPine(704, 94);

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

/**
 * 绘制高颜值「亲友共同休息日」约定卡片海报
 */
function drawMutualRestPoster(
  ctx: WechatMiniprogram.CanvasRenderingContext2D,
  data: MutualRestPosterPayload
): void {
  const { width, height } = getPosterLogicalSize(data);

  // 1. 温柔杏奶底色
  ctx.fillStyle = '#FAF8F4';
  ctx.fillRect(0, 0, width, height);

  // 装饰柔和光晕
  ctx.save();
  ctx.globalAlpha = 0.55;
  ctx.fillStyle = '#FFEBF1';
  ctx.beginPath();
  ctx.arc(640, 110, 150, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#E4F7EE';
  ctx.beginPath();
  ctx.arc(100, height - 90, 140, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // 2. 顶部主题头卡片
  fillRoundRect(ctx, 40, 44, width - 80, 210, 36, '#FFFFFF', '#F3E3DC', 1.5);

  ctx.fillStyle = '#EE8F78';
  ctx.font = 'bold 24px -apple-system, "PingFang SC", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.fillText('MUTUAL REST DAYS · 共同休息约定', width / 2, 74);

  ctx.fillStyle = '#2F353B';
  ctx.font = 'bold 42px -apple-system, "PingFang SC", sans-serif';
  ctx.fillText(
    `${data.ownerName || '我'}  ♡  ${data.partnerName}`,
    width / 2,
    114
  );

  // 倒计时或汇总胶囊
  let badgeText = `${data.year}年${data.month}月共休 ${data.summary.monthCount} 天`;
  if (data.summary.nextRestDay) {
    badgeText = data.summary.nextRestDay.daysFromToday === 0
      ? '✨ 今天就是共同休息日，好好享受吧！'
      : `距下次共休 ${data.summary.nextRestDay.monthDayText} 还有 ${data.summary.nextRestDay.daysFromToday} 天`;
  }
  fillRoundRect(ctx, 115, 180, width - 230, 50, 25, '#FFF0EC', '#FDD5CA', 1.5);
  ctx.fillStyle = '#C75E45';
  ctx.font = 'bold 23px -apple-system, "PingFang SC", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(badgeText, width / 2, 205);

  // 3. 共休日期列表卡片
  const listTitleY = 286;
  const displayList = data.summary.monthRestDays.length > 0
    ? data.summary.monthRestDays.slice(0, 8)
    : data.summary.upcomingRestDays.slice(0, 8);
  const titleLabel = data.summary.monthRestDays.length > 0
    ? `${data.year}年${data.month}月 共同休息日（共 ${data.summary.monthCount} 天）`
    : `近期共同休息日（共 ${data.summary.upcomingCount} 天）`;

  ctx.fillStyle = '#5D6670';
  ctx.font = 'bold 26px -apple-system, "PingFang SC", sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillText(titleLabel, 50, listTitleY);

  let rowY = listTitleY + 48;
  if (displayList.length === 0) {
    fillRoundRect(ctx, 40, rowY, width - 80, 140, 28, '#FFFFFF', '#EBE4DA', 1.5);
    ctx.fillStyle = '#8C959E';
    ctx.font = '26px -apple-system, "PingFang SC", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('暂未匹配到共同休息日，快去完善排班吧', width / 2, rowY + 70);
  } else {
    displayList.forEach((item) => {
      fillRoundRect(ctx, 40, rowY, width - 80, 64, 20, '#FFFFFF', '#ECE5DA', 1.2);

      // 左侧薄荷绿小圆点
      ctx.fillStyle = '#5EC29A';
      ctx.beginPath();
      ctx.arc(74, rowY + 32, 8, 0, Math.PI * 2);
      ctx.fill();

      // 日期与星期
      ctx.fillStyle = '#2F353B';
      ctx.font = 'bold 26px -apple-system, "PingFang SC", sans-serif';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(`${item.monthDayText}  ${item.weekdayText}`, 98, rowY + 33);

      // 农历小标签
      ctx.fillStyle = '#8C959E';
      ctx.font = '22px -apple-system, "PingFang SC", sans-serif';
      ctx.fillText(item.lunarText, 330, rowY + 33);

      // 右侧距离徽标
      const rightTag = item.daysFromToday === 0
        ? '今天'
        : item.daysFromToday > 0
          ? `${item.daysFromToday}天后`
          : '已过';
      const tagBg = item.daysFromToday === 0 ? '#FFEBF1' : '#E4F7EE';
      const tagText = item.daysFromToday === 0 ? '#C65678' : '#378B6B';
      fillRoundRect(ctx, width - 178, rowY + 14, 118, 36, 18, tagBg);
      ctx.fillStyle = tagText;
      ctx.font = 'bold 21px -apple-system, "PingFang SC", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(rightTag, width - 119, rowY + 33);

      rowY += 76;
    });
  }

  // 4. 底部署名
  ctx.fillStyle = '#A6AEB6';
  ctx.font = '21px -apple-system, "PingFang SC", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'bottom';
  ctx.fillText('排班日历 · 把共同的假期留给重要的人', width / 2, height - 28);
}
