import { describe, expect, it } from 'vitest';
import {
  dayMap,
  occurrencesInRange,
  sortOccurrencesForDay,
  type CalendarOccurrence,
} from './calendar-events';
import { getLunarBirthdayInYear } from './birthday';
import { ld, toISODate } from './local-date';
import type { NotificationTime, ReminderNotificationConfig, ReminderType, RepeatInfo } from '../types/reminder';
import { makeItem } from '../test/factories';

/** 对齐上游 CalendarEventsTest 的测试夹具。 */
function item(
  overrides: {
    id?: number;
    date: string;
    type?: ReminderType;
    isLunar?: boolean;
    repeatInfo?: RepeatInfo | null;
    endDate?: string | null;
    notificationConfig?: ReminderNotificationConfig;
  },
): ReturnType<typeof makeItem> {
  const base = {
    id: overrides.id ?? 1,
    title: 't',
    date: overrides.date,
    type: overrides.type ?? 'ANNUAL',
    isLunar: overrides.isLunar ?? false,
    repeatInfo: overrides.repeatInfo ?? null,
    endDate: overrides.endDate ?? null,
  };
  // 未显式传入时不要写 `notificationConfig: undefined`，否则会覆盖默认配置。
  return makeItem(
    overrides.notificationConfig === undefined
      ? base
      : { ...base, notificationConfig: overrides.notificationConfig },
  );
}

function notifyConfig(
  daysBefore: number[],
  includeStartDay = true,
  enabled = true,
): ReminderNotificationConfig {
  const notificationTimes: NotificationTime[] = daysBefore.map((days) => ({
    daysBefore: days,
    time: '09:00:00',
  }));
  return {
    isEnabled: enabled,
    useAppNotification: true,
    useSystemCalendar: false,
    isContinuous: false,
    includeStartDay,
    notificationTimes,
  };
}

const novFrom = ld(2026, 11, 1);
const novTo = ld(2026, 11, 30);

describe('CalendarEvents 事件日期映射', () => {
  it('无重复年度事件只在事件当天出现', () => {
    const occ = occurrencesInRange(item({ date: '2026-11-07' }), novFrom, novTo);
    expect(occ).toHaveLength(1);
    expect(occ[0]!.calendarDate).toEqual(ld(2026, 11, 7));
    expect(occ[0]!.kind).toBe('EVENT');
  });

  it('过去且不重复的事件不出现在当月', () => {
    expect(occurrencesInRange(item({ date: '2020-05-04' }), novFrom, novTo)).toEqual([]);
  });

  it('年度提醒按 daysBefore 向前派生提醒日', () => {
    const occ = occurrencesInRange(
      item({ date: '2026-11-07', notificationConfig: notifyConfig([3]) }),
      novFrom,
      novTo,
    );
    expect(occ).toHaveLength(2);
    const reminder = occ.find((entry) => toISODate(entry.calendarDate) === '2026-11-04');
    expect(reminder?.kind).toBe('REMINDER');
    expect(reminder?.eventDate).toEqual(ld(2026, 11, 7));
    expect(reminder?.daysBefore).toBe(3);
  });

  it('COUNT_UP 提醒向后派生，并处理 includeStartDay', () => {
    const withStartDay = item({
      date: '2026-11-07',
      type: 'COUNT_UP',
      notificationConfig: notifyConfig([5], true),
    });
    // COUNT_UP: 7 + (5-1) = 11 月 11 日
    expect(
      occurrencesInRange(withStartDay, novFrom, novTo).some(
        (entry) => toISODate(entry.calendarDate) === '2026-11-11' && entry.kind === 'REMINDER',
      ),
    ).toBe(true);

    const withoutStartDay = item({
      date: '2026-11-07',
      type: 'COUNT_UP',
      notificationConfig: notifyConfig([5], false),
    });
    // COUNT_UP: 7 + 5 = 11 月 12 日
    expect(
      occurrencesInRange(withoutStartDay, novFrom, novTo).some(
        (entry) => toISODate(entry.calendarDate) === '2026-11-12' && entry.kind === 'REMINDER',
      ),
    ).toBe(true);
  });

  it('关闭提醒时不产生提醒日', () => {
    const occ = occurrencesInRange(
      item({ date: '2026-11-07', notificationConfig: notifyConfig([3], true, false) }),
      novFrom,
      novTo,
    );
    expect(occ).toHaveLength(1);
    expect(occ[0]!.kind).toBe('EVENT');
  });

  it('daysBefore=0 与事件日重合时去重为单个 EVENT', () => {
    const occ = occurrencesInRange(
      item({ date: '2026-11-07', notificationConfig: notifyConfig([0]) }),
      novFrom,
      novTo,
    );
    expect(occ).toHaveLength(1);
    expect(occ[0]!.kind).toBe('EVENT');
  });

  it('每年重复只出现一次', () => {
    const yearly = item({
      date: '2024-03-15',
      repeatInfo: { interval: 1, unit: 'YEAR', endDate: null },
    });
    expect(occurrencesInRange(yearly, novFrom, novTo)).toEqual([]);
    const march = occurrencesInRange(yearly, ld(2026, 3, 1), ld(2026, 3, 31));
    expect(march).toHaveLength(1);
    expect(march[0]!.calendarDate).toEqual(ld(2026, 3, 15));
  });

  it('每 2 个月重复命中当月的匹配日', () => {
    const occ = occurrencesInRange(
      item({ date: '2026-09-10', repeatInfo: { interval: 2, unit: 'MONTH', endDate: null } }),
      novFrom,
      novTo,
    );
    expect(occ).toHaveLength(1);
    expect(occ[0]!.calendarDate).toEqual(ld(2026, 11, 10));
  });

  it('每周重复命中当月所有同星期日期', () => {
    const occ = occurrencesInRange(
      item({ date: '2026-10-31', repeatInfo: { interval: 1, unit: 'WEEK', endDate: null } }),
      novFrom,
      novTo,
    );
    expect(occ.map((entry) => toISODate(entry.calendarDate))).toEqual([
      '2026-11-07',
      '2026-11-14',
      '2026-11-21',
      '2026-11-28',
    ]);
  });

  it('每 3 天重复在当月逐日枚举', () => {
    const occ = occurrencesInRange(
      item({ date: '2026-11-01', repeatInfo: { interval: 3, unit: 'DAY', endDate: null } }),
      novFrom,
      novTo,
    );
    expect(occ.map((entry) => entry.calendarDate.day)).toEqual([1, 4, 7, 10, 13, 16, 19, 22, 25, 28]);
  });

  it('农历生日按农历月日逐年滚动', () => {
    const birth = ld(2000, 2, 5);
    const occ = occurrencesInRange(
      item({
        date: '2000-02-05',
        type: 'BIRTHDAY',
        isLunar: true,
        repeatInfo: { interval: 1, unit: 'YEAR', endDate: null },
      }),
      ld(2026, 1, 1),
      ld(2026, 12, 31),
    );
    const events = occ.filter((entry) => entry.kind === 'EVENT');
    expect(events).toHaveLength(1);
    expect(events[0]!.calendarDate).toEqual(getLunarBirthdayInYear(birth, 26));
  });

  it('区间事件逐日出现并标记第 x 天', () => {
    const occ = occurrencesInRange(
      item({ date: '2026-11-01', endDate: '2026-11-10' }),
      novFrom,
      novTo,
    );
    expect(occ.map((entry) => entry.calendarDate.day)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    expect(occ.every((entry) => entry.kind === 'EVENT')).toBe(true);
    expect(occ.map((entry) => entry.intervalDay)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  });

  it('不包含起始日时区间日序号从 0 开始', () => {
    const occ = occurrencesInRange(
      item({
        date: '2026-11-01',
        endDate: '2026-11-10',
        notificationConfig: notifyConfig([], false),
      }),
      novFrom,
      novTo,
    );
    expect(occ.map((entry) => entry.intervalDay)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
  });

  it('跨月区间在两个窗口内都完整出现', () => {
    const spanning = item({ date: '2026-11-25', endDate: '2026-12-05' });
    const inNov = occurrencesInRange(spanning, novFrom, novTo);
    expect(inNov.map((entry) => entry.calendarDate.day)).toEqual([25, 26, 27, 28, 29, 30]);
    expect(inNov.map((entry) => entry.intervalDay)).toEqual([1, 2, 3, 4, 5, 6]);

    const inDec = occurrencesInRange(spanning, ld(2026, 12, 1), ld(2026, 12, 31));
    expect(inDec.map((entry) => entry.calendarDate.day)).toEqual([1, 2, 3, 4, 5]);
    expect(inDec.map((entry) => entry.intervalDay)).toEqual([7, 8, 9, 10, 11]);
  });

  it('dayMap 按日期聚合多条提醒', () => {
    const a = item({ id: 1, date: '2026-11-07' });
    const b = item({ id: 2, date: '2026-11-07' });
    const map = dayMap([a, b], novFrom, novTo);
    expect(map.size).toBe(1);
    expect(map.get('2026-11-07')).toHaveLength(2);
  });

  it('选中日排序：EVENT 在前，同类型按 id 升序', () => {
    const event = item({ id: 9, date: '2026-11-07' });
    const reminder = item({
      id: 2,
      date: '2026-11-07',
      notificationConfig: notifyConfig([0]),
    });
    const list: CalendarOccurrence[] = [
      { item: reminder, eventDate: ld(2026, 11, 7), calendarDate: ld(2026, 11, 4), kind: 'REMINDER', daysBefore: 3, intervalDay: null },
      { item: event, eventDate: ld(2026, 11, 7), calendarDate: ld(2026, 11, 7), kind: 'EVENT', daysBefore: null, intervalDay: null },
    ];
    expect(sortOccurrencesForDay(list)[0]!.kind).toBe('EVENT');
  });
});
