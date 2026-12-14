import { describe, expect, it } from 'vitest';
import {
  buildMonthCells,
  buildWeekCells,
  datePreservingDayOfMonth,
  EXPANDED_GRID_HEIGHT_DP,
  gridHeightForRows,
  intrinsicLabel,
  subLabel,
  weekCountFor,
  weekIndexFor,
  weekStartOf,
  yearMonthAdd,
  ym,
  type CalendarDayCell,
} from './month-grid';
import type { HolidayDay } from './holiday';
import { ld, toISODate, type LocalDate } from './local-date';
import type { CalendarOccurrence } from './calendar-events';
import { solarToLunar } from './lunar';
import { makeItem } from '../test/factories';

/** 构造联网节假日表（键为 ISO 日期），对应上游 `holidaysOf`。 */
function holidaysOf(...days: HolidayDay[]): Map<string, HolidayDay> {
  return new Map(days.map((day) => [day.date, day]));
}

function cellOf(cells: CalendarDayCell[], date: LocalDate): CalendarDayCell {
  const found = cells.find((cell) => toISODate(cell.date) === toISODate(date));
  if (found === undefined) throw new Error(`未找到日期格：${toISODate(date)}`);
  return found;
}

describe('buildMonthCells 网格覆盖（对齐 MonthCalendarTest）', () => {
  it('2026-11：1 日为周日、30 天 → 5 周（11-01 ~ 12-05），无前置补位', () => {
    const cells = buildMonthCells(ym(2026, 11));
    expect(cells).toHaveLength(35);
    expect(cells[0]!.date).toEqual(ld(2026, 11, 1));
    expect(cells[0]!.inMonth).toBe(true);
    expect(cells.at(-1)!.date).toEqual(ld(2026, 12, 5));
    expect(cells.at(-1)!.inMonth).toBe(false);
  });

  it('2026-09：1 日周二、30 日周三 → 8-30(日) ~ 10-3(六) 共 5 周', () => {
    const cells = buildMonthCells(ym(2026, 9));
    expect(cells).toHaveLength(35);
    expect(cells[0]!.date).toEqual(ld(2026, 8, 30));
    expect(cells.at(-1)!.date).toEqual(ld(2026, 10, 3));
  });

  it('2026-10：月末恰为周六 → 9-27 起 5 周，不展示次月日期', () => {
    const cells = buildMonthCells(ym(2026, 10));
    expect(cells).toHaveLength(35);
    expect(cells[0]!.date).toEqual(ld(2026, 9, 27));
    expect(cells.at(-1)!.date).toEqual(ld(2026, 10, 31));
    expect(cells.at(-1)!.inMonth).toBe(true);
  });

  it('2027-02：1 日周一、28 天 → 1-31(日) ~ 3-6(六) 共 5 周', () => {
    const cells = buildMonthCells(ym(2027, 2));
    expect(cells).toHaveLength(35);
    expect(cells[0]!.date).toEqual(ld(2027, 1, 31));
    expect(cells.at(-1)!.date).toEqual(ld(2027, 3, 6));
  });

  it('2026-08：1 日周六、31 天 → 7-26(日) ~ 9-5(六) 共 6 周', () => {
    const cells = buildMonthCells(ym(2026, 8));
    expect(cells).toHaveLength(42);
    expect(cells[0]!.date).toEqual(ld(2026, 7, 26));
    expect(cells.at(-1)!.date).toEqual(ld(2026, 9, 5));
  });

  it('2026-12：1 日周二 → 首格为周日 11-29', () => {
    const cells = buildMonthCells(ym(2026, 12));
    expect(cells[0]!.date).toEqual(ld(2026, 11, 29));
    expect(cells[0]!.inMonth).toBe(false);
  });
});

describe('副标签优先级（节气 > 公历节日 > 农历节日 > 农历日）', () => {
  it('2026-11-07 立冬为节气层', () => {
    expect(subLabel(ld(2026, 11, 7))).toEqual(['立冬', 'TERM']);
  });

  it('2026-10-01 国庆节为公历节日层', () => {
    expect(subLabel(ld(2026, 10, 1))).toEqual(['国庆节', 'FESTIVAL']);
  });

  it('2026-11-02 为普通农历日', () => {
    const [label, kind] = subLabel(ld(2026, 11, 2));
    expect(kind).toBe('LUNAR');
    expect(label.length).toBeGreaterThan(0);
  });

  it('农历初一显示月名', () => {
    const cells = buildMonthCells(ym(2026, 12));
    const firstDays = cells.filter((cell) => cell.inMonth && dateLabelDay(cell.date) === 1);
    expect(firstDays.length).toBeGreaterThan(0);
    for (const cell of firstDays) expect(cell.subLabel).toContain('月');
  });

  it('2026-02-16 除夕、2026-02-17 春节均为节日本体日', () => {
    expect(subLabel(ld(2026, 2, 16))).toEqual(['除夕', 'FESTIVAL']);
    expect(subLabel(ld(2026, 2, 17))).toEqual(['春节', 'FESTIVAL']);
  });
});

describe('月历格四层信息（公历日 / 农历 / 节气 / 节日）', () => {
  it('2026-02-17 春节：农历正月 + 节日春节，节气为空', () => {
    const cell = cellOf(buildMonthCells(ym(2026, 2)), ld(2026, 2, 17));
    expect(cell.date.day).toBe(17);
    expect(cell.lunarLabel).toBe('正月');
    expect(cell.term).toBeNull();
    expect(cell.festival).toBe('春节');
  });

  it('2026-04-05 清明：节气清明独立成层，不与农历文本混用', () => {
    const cell = cellOf(buildMonthCells(ym(2026, 4)), ld(2026, 4, 5));
    expect(cell.lunarLabel).toBe('十八');
    expect(cell.term).toBe('清明');
    expect(cell.festival).toBeNull();
    expect(cell.subLabel).toBe('清明');
  });

  it('2026-09-25 中秋：农历十五 + 节日中秋节', () => {
    const cell = cellOf(buildMonthCells(ym(2026, 9)), ld(2026, 9, 25));
    expect(cell.lunarLabel).toBe('十五');
    expect(cell.term).toBeNull();
    expect(cell.festival).toBe('中秋节');
  });

  it('普通日仍保留农历日名，且三层文本都不为空字符串', () => {
    const cell = cellOf(buildMonthCells(ym(2026, 11)), ld(2026, 11, 2));
    expect(cell.lunarLabel.length).toBeGreaterThan(0);
    expect(cell.term).toBeNull();
    expect(cell.festival).toBeNull();
  });
});

/** 取农历日号，仅用于测试断言。 */
function dateLabelDay(date: LocalDate): number {
  return solarToLunar(date).day;
}

describe('法定节假日连休区间锚定', () => {
  it('10/1 为公历节日；10/3 处于连休内但非节日当天 → 不应重复显示国庆节', () => {
    expect(subLabel(ld(2026, 10, 1))).toEqual(['国庆节', 'FESTIVAL']);
    const [label, kind] = subLabel(ld(2026, 10, 3));
    expect(kind).not.toBe('HOLIDAY');
    expect(label).not.toBe('国庆节');
    expect(label.length).toBeGreaterThan(0);
  });

  it('离线无节假日数据时，2026 春节只落在正月初一（2/17）', () => {
    assertSpringFestivalAnchoring(new Map());
  });

  it('联网数据（holiday-cn 2026 实录）同样只在 2/17 显示春节', () => {
    const offDays = Array.from({ length: 9 }, (_, index) => {
      const day = 15 + index;
      return { name: '春节', date: `2026-02-${String(day).padStart(2, '0')}`, isOffDay: true };
    });
    const network = holidaysOf(
      { name: '春节', date: '2026-02-14', isOffDay: false },
      { name: '春节', date: '2026-02-28', isOffDay: false },
      ...offDays,
    );
    assertSpringFestivalAnchoring(network);
  });

  it('清明：节气「清明」不被联网假日名「清明节」重复显示', () => {
    const network = holidaysOf(
      { name: '清明节', date: '2026-04-04', isOffDay: true },
      { name: '清明节', date: '2026-04-05', isOffDay: true },
      { name: '清明节', date: '2026-04-06', isOffDay: true },
    );
    for (const holidays of [new Map<string, HolidayDay>(), network]) {
      const cells = buildMonthCells(ym(2026, 4), new Map(), holidays);
      expect(cells.some((cell) => cell.subLabel === '清明节')).toBe(false);
      expect(cellOf(cells, ld(2026, 4, 5)).subKind).toBe('TERM');
      expect(cellOf(cells, ld(2026, 4, 5)).subLabel).toBe('清明');
      expect(cellOf(cells, ld(2026, 4, 4)).subKind).toBe('LUNAR');
      expect(cellOf(cells, ld(2026, 4, 4)).subLabel).toBe('十七');
    }
  });

  it('区间内没有任何节日本体日时，仍把假日名落在区间首日', () => {
    const network = holidaysOf(
      { name: '纪念假日', date: '2026-03-21', isOffDay: true },
      { name: '纪念假日', date: '2026-03-22', isOffDay: true },
      { name: '纪念假日', date: '2026-03-23', isOffDay: true },
    );
    expect(subLabel(ld(2026, 3, 21), network)).toEqual(['纪念假日', 'HOLIDAY']);
    expect(subLabel(ld(2026, 3, 22), network)[1]).toBe('LUNAR');
  });

  it('节假日徽标：休=true、班=false、无数据=null', () => {
    const network = holidaysOf(
      { name: '国庆节', date: '2026-10-01', isOffDay: true },
      { name: '国庆节', date: '2026-10-10', isOffDay: false },
    );
    const cells = buildMonthCells(ym(2026, 10), new Map(), network);
    expect(cellOf(cells, ld(2026, 10, 1)).holidayMark).toBe(true);
    expect(cellOf(cells, ld(2026, 10, 10)).holidayMark).toBe(false);
    expect(cellOf(cells, ld(2026, 10, 2)).holidayMark).toBeNull();
  });
});

function assertSpringFestivalAnchoring(holidays: Map<string, HolidayDay>): void {
  const cells = buildMonthCells(ym(2026, 2), new Map(), holidays);
  const springFestivalCells = cells.filter((cell) => cell.subLabel === '春节');
  expect(springFestivalCells.map((cell) => toISODate(cell.date))).toEqual(['2026-02-17']);
  expect(springFestivalCells[0]!.subKind).toBe('FESTIVAL');
  // 2/15 假期首日：不再有第二个春节，回退农历廿八（休/班圆标由 holidayMark 单独承载）。
  const firstOffDay = cellOf(cells, ld(2026, 2, 15));
  expect(firstOffDay.subKind).toBe('LUNAR');
  expect(firstOffDay.subLabel).toBe('廿八');
  // 2/16 除夕、2/17 春节均为节日本体日。
  expect(cellOf(cells, ld(2026, 2, 16)).subLabel).toBe('除夕');
}

describe('整月无重复标签（回归防线）', () => {
  it('2025~2027 每月非农历标签均不重复', () => {
    for (let year = 2025; year <= 2027; year += 1) {
      for (let month = 1; month <= 12; month += 1) {
        const labels = buildMonthCells(ym(year, month))
          .filter((cell) => cell.subKind !== 'LUNAR')
          .map((cell) => cell.subLabel);
        expect(new Set(labels).size, `${year}-${month} 重复：${labels.join(',')}`).toBe(labels.length);
      }
    }
  });
});

describe('周数与行号', () => {
  it('weekCountFor 与网格实际行数一致', () => {
    expect(weekCountFor(ym(2026, 7))).toBe(5);
    expect(weekCountFor(ym(2026, 8))).toBe(6);
    expect(weekCountFor(ym(2026, 9))).toBe(5);
    expect(weekCountFor(ym(2026, 10))).toBe(5);
    expect(weekCountFor(ym(2026, 11))).toBe(5);
    for (let month = 1; month <= 12; month += 1) {
      expect(weekCountFor(ym(2026, month))).toBe(buildMonthCells(ym(2026, month)).length / 7);
    }
  });

  it('weekIndexFor 与网格行摆放一致', () => {
    expect(weekIndexFor(ld(2026, 11, 7))).toBe(0);
    expect(weekIndexFor(ld(2026, 11, 8))).toBe(1);
    expect(weekIndexFor(ld(2026, 11, 30))).toBe(4);
    expect(weekIndexFor(ld(2026, 9, 1))).toBe(0);
    expect(weekIndexFor(ld(2026, 9, 30))).toBe(4);
    const rows = chunk(buildMonthCells(ym(2026, 9)), 7);
    const date = ld(2026, 9, 17);
    expect(weekIndexFor(date)).toBe(rows.findIndex((row) => row.some((cell) => toISODate(cell.date) === toISODate(date))));
  });

  it('展开按当月实际周数取高，5 行月不再套用 6 行高度', () => {
    // 6 行仍是上限；5 行月必须比它矮一行（72px），不能留下多余空白行。
    expect(EXPANDED_GRID_HEIGHT_DP).toBe(6 * 72 + 2 * 10);
    expect(gridHeightForRows(5)).toBe(5 * 72 + 2 * 10);
    expect(gridHeightForRows(4)).toBe(4 * 72 + 2 * 10);
    expect(gridHeightForRows(5)).toBeLessThan(EXPANDED_GRID_HEIGHT_DP);
    for (let year = 2025; year <= 2027; year += 1) {
      for (let month = 1; month <= 12; month += 1) {
        const rows = weekCountFor(ym(year, month));
        expect(gridHeightForRows(rows)).toBe(rows * 72 + 20);
      }
    }
  });

  it('2026-02 恰为 4 个完整周时不补空白行', () => {
    const cells = buildMonthCells(ym(2026, 2));
    expect(weekCountFor(ym(2026, 2))).toBe(4);
    expect(cells).toHaveLength(28);
    expect(gridHeightForRows(4)).toBe(4 * 72 + 20);
  });

  it('折叠周条固定 7 天，跨月仍从周日连续取数', () => {
    // 2026-12-01 为周二，所在周从 11-29(日) 开始；周条应跨月连续，不补齐位空格。
    const start = weekStartOf(ld(2026, 12, 1));
    expect(start).toEqual(ld(2026, 11, 29));
    const cells = buildWeekCells(start);
    expect(cells).toHaveLength(7);
    expect(cells[0]!.date).toEqual(ld(2026, 11, 29));
    expect(cells[6]!.date).toEqual(ld(2026, 12, 5));
    expect(cells.every((cell) => cell.inMonth)).toBe(true);
  });

  it('月份切换跨年边界正确（1 月向前、12 月向后）', () => {
    expect(yearMonthAdd(ym(2026, 1), -1)).toEqual(ym(2025, 12));
    expect(yearMonthAdd(ym(2026, 12), 1)).toEqual(ym(2027, 1));
  });

  it('datePreservingDayOfMonth 保留日号并在月末收敛', () => {
    expect(datePreservingDayOfMonth(ym(2026, 11), 14)).toEqual(ld(2026, 11, 14));
    expect(datePreservingDayOfMonth(ym(2026, 2), 31)).toEqual(ld(2026, 2, 28));
    expect(datePreservingDayOfMonth(ym(2026, 1), 28)).toEqual(ld(2026, 1, 28));
    expect(datePreservingDayOfMonth(ym(2028, 2), 31)).toEqual(ld(2028, 2, 29));
  });
});

describe('事件点只由 dayMap 成员决定', () => {
  it('有事件的日期 hasEvent=true，相邻日期为 false', () => {
    const item = makeItem({ id: 1, title: 't', date: '2026-11-07' });
    const occurrence: CalendarOccurrence = {
      item,
      eventDate: ld(2026, 11, 7),
      calendarDate: ld(2026, 11, 7),
      kind: 'EVENT',
      daysBefore: null,
      intervalDay: null,
    };
    const dayMap = new Map([['2026-11-07', [occurrence]]]);
    const cells = buildMonthCells(ym(2026, 11), dayMap);
    expect(cellOf(cells, ld(2026, 11, 7)).hasEvent).toBe(true);
    expect(cellOf(cells, ld(2026, 11, 8)).hasEvent).toBe(false);
  });
});

describe('intrinsicLabel 只返回节日本体层', () => {
  it('普通农历日返回 null', () => {
    expect(intrinsicLabel(ld(2026, 11, 2))).toBeNull();
  });
});

function chunk<T>(list: T[], size: number): T[][] {
  const rows: T[][] = [];
  for (let index = 0; index < list.length; index += size) rows.push(list.slice(index, index + size));
  return rows;
}
