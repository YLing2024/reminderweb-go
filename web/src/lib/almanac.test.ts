import { describe, expect, it } from 'vitest';
import { dayAlmanac, dayTaboos, isoWeekOfYear, weekConstellationLine } from './almanac';
import { ld } from './local-date';

describe('dayAlmanac 详情卡（对齐 CalendarDetailCardTest）', () => {
  it('2026-11-07 与参考截图一致', () => {
    const almanac = dayAlmanac(ld(2026, 11, 7), ld(2026, 10, 15));
    expect(almanac.lunarMonthDay).toBe('九月廿九');
    expect(almanac.termName).toBe('立冬');
    expect(almanac.ganzhiLine).toBe('丙午马年 己亥月 乙酉日');
    expect(almanac.daysFromTodayText).toBe('23天后');
  });

  it('今天不显示距今天数', () => {
    const date = ld(2026, 10, 15);
    expect(dayAlmanac(date, date).daysFromTodayText).toBeNull();
  });

  it('过去日期显示 X 天前', () => {
    expect(dayAlmanac(ld(2026, 10, 5), ld(2026, 10, 15)).daysFromTodayText).toBe('10天前');
  });

  it('非交节日没有节气名', () => {
    const date = ld(2026, 11, 8);
    expect(dayAlmanac(date, date).termName).toBeNull();
  });

  it('dayTaboos 返回有效宜忌（二者不同时为空）', () => {
    const [recommends, avoids] = dayTaboos(ld(2026, 11, 7));
    expect(recommends.length > 0 || avoids.length > 0).toBe(true);
    expect(recommends.every((word) => word.trim() !== '')).toBe(true);
    expect(avoids.every((word) => word.trim() !== '')).toBe(true);
  });
});

describe('ISO 周数与星座行', () => {
  it('isoWeekOfYear 按周所属年计算', () => {
    expect(isoWeekOfYear(ld(2026, 1, 1))).toBe(1);
    expect(isoWeekOfYear(ld(2026, 10, 20))).toBe(43);
    expect(isoWeekOfYear(ld(2026, 11, 7))).toBe(45);
    expect(isoWeekOfYear(ld(2026, 12, 31))).toBe(53);
    expect(isoWeekOfYear(ld(2027, 1, 1))).toBe(53);
    expect(isoWeekOfYear(ld(2027, 1, 4))).toBe(1);
  });

  it('weekConstellationLine 组合 ISO 周与星座', () => {
    expect(weekConstellationLine(ld(2026, 10, 20))).toBe('第43周 天秤座');
    expect(weekConstellationLine(ld(2026, 11, 7))).toBe('第45周 天蝎座');
  });
});
