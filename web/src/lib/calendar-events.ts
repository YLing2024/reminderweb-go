/**
 * 提醒条目 → 月历日期映射（对齐上游 `ui/calendar/CalendarEvents.kt`）。
 *
 * 纯函数、无 React 依赖，可单测。出现规则：
 * - 事件当天（重复事件=周期内每次发生日；区间事件=持续时间内每一天）；
 * - 按 `notificationConfig.notificationTimes` 派生的提醒日。
 *
 * 提醒日方向口径与上游 `ReminderScheduler.scheduleReminder` 逐字一致：
 * COUNT_UP = 发生日 plusDays（includeStartDay 且 daysBefore>0 时减 1），其余类型 = 发生日 minusDays。
 */
import type { ReminderItem } from '../types/reminder';
import { advancePeriodStart, calculateNextTargetDate } from './calendar';
import {
  compareLocalDate,
  daysBetween,
  isAfter,
  isBefore,
  ld,
  plusDays,
  toISODate,
  tryParseLocalDate,
  type LocalDate,
} from './local-date';

/** 事件在月历上出现的种类。 */
export type OccurrenceKind = 'EVENT' | 'REMINDER';

/**
 * 单个事件在月历某一天的一次出现。
 *
 * - `eventDate`：该出现所对应的事件发生日（事件卡「事件时间」显示它；REMINDER 时为提醒锚定的发生日）；
 * - `calendarDate`：在月历上归属的日期（灰点 / 当日列表用）；
 * - `daysBefore`：提醒相对天数，仅 REMINDER 非空；
 * - `intervalDay`：区间事件持续日序号「第 x 天」（含起始日=第 1 天，否则起始日=第 0 天起），
 *   仅区间事件的 EVENT 出现非空。
 */
export interface CalendarOccurrence {
  item: ReminderItem;
  eventDate: LocalDate;
  calendarDate: LocalDate;
  kind: OccurrenceKind;
  daysBefore: number | null;
  intervalDay: number | null;
}

/** 迭代发生日的数量上限（防 interval<=0 等脏数据死循环）。 */
const MAX_OCCURRENCES = 400;

/** 缺失/非法日期的安全回落（与 lib/calendar 同一常量语义，纯计算不读时钟）。 */
const FALLBACK_LOCAL_DATE = ld(1970, 1, 1);

function itemDate(item: ReminderItem): LocalDate {
  return tryParseLocalDate(item.date) ?? FALLBACK_LOCAL_DATE;
}

/** 区间事件（ANNUAL + endDate）的结束日-开始日偏移；非区间返回 0。 */
function intervalOffsetDays(item: ReminderItem): number {
  if (item.type !== 'ANNUAL' || item.endDate === null) return 0;
  const start = itemDate(item);
  const end = tryParseLocalDate(item.endDate);
  if (end === null || isBefore(end, start)) return 0;
  return daysBetween(start, end);
}

/** 枚举 [from, to] 内所有周期开始日（无重复=原始日期本身）。 */
function collectStartDates(item: ReminderItem, from: LocalDate, to: LocalDate): LocalDate[] {
  const start = itemDate(item);
  const repeat = item.repeatInfo;
  if (repeat === null) {
    return !isBefore(start, from) && !isAfter(start, to) ? [start] : [];
  }
  const out: LocalDate[] = [];
  let date = calculateNextTargetDate(item, from);
  let guard = 0;
  while (date !== null && !isAfter(date, to) && guard < MAX_OCCURRENCES) {
    out.push(date);
    date = advancePeriodStart(date, repeat, item.isLunar);
    guard += 1;
  }
  return out;
}

/** 提醒日推算，口径复刻 ReminderScheduler（COUNT_UP 向后、其余向前）。 */
function remindDateFor(item: ReminderItem, eventDate: LocalDate, daysBefore: number): LocalDate {
  if (item.type === 'COUNT_UP') {
    const offset =
      item.notificationConfig.includeStartDay && daysBefore > 0 ? daysBefore - 1 : daysBefore;
    return plusDays(eventDate, offset);
  }
  return plusDays(eventDate, -daysBefore);
}

/** 同一天 EVENT 优先于 REMINDER（如 daysBefore=0 时提醒日=事件日）。 */
function putPreferEvent(
  map: Map<string, CalendarOccurrence>,
  occurrence: CalendarOccurrence,
): void {
  const key = toISODate(occurrence.calendarDate);
  const existing = map.get(key);
  if (existing === undefined || existing.kind === 'REMINDER') {
    map.set(key, occurrence);
  }
}

/**
 * 某条提醒在 [from, to] 内的全部月历出现（按 calendarDate 升序）。
 * 对应上游 `CalendarEvents.occurrencesInRange`。
 */
export function occurrencesInRange(
  item: ReminderItem,
  from: LocalDate,
  to: LocalDate,
): CalendarOccurrence[] {
  if (isAfter(from, to)) return [];
  const offset = intervalOffsetDays(item);
  // 区间事件的结束日可能落在窗口内而开始日在窗口之前，向前扩窗枚举开始日。
  const windowFrom = offset > 0 ? plusDays(from, -offset) : from;
  const starts = collectStartDates(item, windowFrom, to);
  const remindersEnabled = item.notificationConfig.isEnabled;
  const includeStartDay = item.notificationConfig.includeStartDay;

  const byDate = new Map<string, CalendarOccurrence>();
  for (const start of starts) {
    if (offset > 0) {
      const fillTo = isBefore(plusDays(start, offset), to) ? plusDays(start, offset) : to;
      let day = isAfter(start, from) ? start : from;
      while (!isAfter(day, fillTo)) {
        putPreferEvent(byDate, {
          item,
          eventDate: day,
          calendarDate: day,
          kind: 'EVENT',
          daysBefore: null,
          intervalDay: daysBetween(start, day) + (includeStartDay ? 1 : 0),
        });
        day = plusDays(day, 1);
      }
    } else if (!isBefore(start, from)) {
      putPreferEvent(byDate, {
        item,
        eventDate: start,
        calendarDate: start,
        kind: 'EVENT',
        daysBefore: null,
        intervalDay: null,
      });
    }

    if (remindersEnabled) {
      for (const notification of item.notificationConfig.notificationTimes) {
        const remindDate = remindDateFor(item, start, notification.daysBefore);
        if (!isBefore(remindDate, from) && !isAfter(remindDate, to)) {
          putPreferEvent(byDate, {
            item,
            eventDate: start,
            calendarDate: remindDate,
            kind: 'REMINDER',
            daysBefore: notification.daysBefore,
            intervalDay: null,
          });
        }
      }
    }
  }
  return [...byDate.values()].sort((a, b) => compareLocalDate(a.calendarDate, b.calendarDate));
}

/**
 * 聚合所有提醒在 [from, to] 内的出现，键为 ISO 日期、升序。
 * 对应上游 `CalendarEvents.dayMap`。
 */
export function dayMap(
  items: readonly ReminderItem[],
  from: LocalDate,
  to: LocalDate,
): Map<string, CalendarOccurrence[]> {
  const map = new Map<string, CalendarOccurrence[]>();
  for (const item of items) {
    for (const occurrence of occurrencesInRange(item, from, to)) {
      const key = toISODate(occurrence.calendarDate);
      const list = map.get(key);
      if (list === undefined) map.set(key, [occurrence]);
      else list.push(occurrence);
    }
  }
  const sortedKeys = [...map.keys()].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
  return new Map(sortedKeys.map((key) => [key, map.get(key)!]));
}

/**
 * 选中日的出现排序（对应 CalendarScreen 的 `dayOccurrences`）：
 * EVENT 在前，同类型按 `item.id` 升序。
 */
export function sortOccurrencesForDay(list: readonly CalendarOccurrence[]): CalendarOccurrence[] {
  return [...list].sort((a, b) => {
    if (a.kind !== b.kind) return a.kind === 'EVENT' ? -1 : 1;
    return a.item.id - b.item.id;
  });
}
