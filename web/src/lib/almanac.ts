/**
 * 日历详情卡聚合计算（对齐上游 `ui/calendar/CalendarDetailCard.kt`）。
 *
 * 纯函数：输入日期 / 今天 / 节假日映射，输出详情卡所需的农历月日、节气、节日、
 * 干支三柱、距今天数与 ISO 周数/星座行。依赖按需载入的 lunar-javascript。
 */
import type { HolidayMap } from './holiday';
import { dayYiJi, ganZhiTriple, jieQiOfDay, lunarDisplay } from './lunar';
import { getZodiacSign } from './birthday';
import { subLabel } from './month-grid';
import { daysBetween, weekdayIndex, type LocalDate } from './local-date';

/** 星期中文短文本，如「周二」；与上游 `weekdayCn` 一致（周一为一周首日）。 */
export function weekdayCn(date: LocalDate): string {
  // weekdayIndex：0=周日；上游数组以周一开头，所以整体后移一位。
  const index = (weekdayIndex(date) + 6) % 7;
  return ['周一', '周二', '周三', '周四', '周五', '周六', '周日'][index]!;
}

/** 卡片标题日期，如「2026年10月22日」。 */
export function cardDateText(date: LocalDate): string {
  return `${date.year}年${date.month}月${date.day}日`;
}

/**
 * ISO 8601 周数：周一为一周开始，第 1 周=含当年首个周四的周。
 * 与 Java `WeekFields.ISO.weekOfWeekBasedYear()` 同口径。
 */
export function isoWeekOfYear(date: LocalDate): number {
  const current = new Date(Date.UTC(date.year, date.month - 1, date.day));
  const dayNumber = current.getUTCDay() === 0 ? 7 : current.getUTCDay();
  current.setUTCDate(current.getUTCDate() + 4 - dayNumber);
  const yearStart = new Date(Date.UTC(current.getUTCFullYear(), 0, 1));
  return Math.ceil(((current.getTime() - yearStart.getTime()) / 86_400_000 + 1) / 7);
}

/** 「第 xx 周 xx座」行文本（周数 ISO 8601 口径；星座与详情页生日卡同口径）。 */
export function weekConstellationLine(date: LocalDate): string {
  return `第${isoWeekOfYear(date)}周 ${getZodiacSign(date.month, date.day)}`;
}

/** 某日宜忌（黄历）；返回 [宜, 忌] 两组词。 */
export function dayTaboos(date: LocalDate): [string[], string[]] {
  return dayYiJi(date);
}

/** 某日的黄历详情聚合（纯函数结果，避免重组时重复计算日历库）。 */
export interface DayAlmanac {
  /** 大字农历月日，如「九月廿九」。 */
  lunarMonthDay: string;
  /** 交节当天的节气名，如「立冬」；非交节日为 null。 */
  termName: string | null;
  /** 节日名（节日本体日 / 无本体日连休的区间首日），与日历格 subLabel 同口径。 */
  festivalName: string | null;
  /** 干支三柱（立春分界口径），如「丙午马年 己亥月 乙酉日」。 */
  ganzhiLine: string;
  /** 距今天数文本（主题色显示）；今天为 null 不显示。 */
  daysFromTodayText: string | null;
}

/**
 * 计算某日黄历详情。年柱取农历库的年干支（立春分界，黄历惯例），
 * 与详情页 `formatLunarDate` 的春节分界口径有意不同（对齐上游注释）。
 */
export function dayAlmanac(
  date: LocalDate,
  today: LocalDate,
  holidays: HolidayMap = new Map(),
): DayAlmanac {
  const display = lunarDisplay(date);
  const lunarMonthDay = display.monthLabel + display.dayLabel;

  const term = jieQiOfDay(date);
  const termName = term === '' ? null : term;

  // 节日口径复用日历格 subLabel；交节日返回节气名，此处自然得 null，两行互斥不重复。
  const [label, kind] = subLabel(date, holidays);
  const festivalName: string | null = kind === 'FESTIVAL' || kind === 'HOLIDAY' ? label : null;

  const ganzhi = ganZhiTriple(date);
  const ganzhiLine = `${ganzhi.year}${ganzhi.zodiac}年 ${ganzhi.month}月 ${ganzhi.day}日`;

  const days = daysBetween(today, date);
  const daysFromTodayText = days === 0 ? null : days > 0 ? `${days}天后` : `${-days}天前`;

  return { lunarMonthDay, termName, festivalName, ganzhiLine, daysFromTodayText };
}
