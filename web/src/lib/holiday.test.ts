import { afterEach, describe, expect, it } from 'vitest';
import {
  clearAllHolidays,
  getHolidayDays,
  holidayDateInRange,
  holidayDaysOfYear,
  isHolidayNetworkGranted,
  isHolidayPromptDone,
  loadHolidayFromDisk,
  markHolidayPromptDone,
  parseHolidayYear,
  saveHolidayNetworkGranted,
  syncHolidaysIfNeeded,
  type HolidayDay,
} from './holiday';
import { ld } from './local-date';

/** 最小内存 Storage，避免测试互相污染真实 localStorage。 */
class MemoryStorage {
  private readonly map = new Map<string, string>();

  get length(): number {
    return this.map.size;
  }

  key(index: number): string | null {
    return [...this.map.keys()][index] ?? null;
  }

  getItem(key: string): string | null {
    return this.map.get(key) ?? null;
  }

  setItem(key: string, value: string): void {
    this.map.set(key, value);
  }

  removeItem(key: string): void {
    this.map.delete(key);
  }

  clear(): void {
    this.map.clear();
  }
}

function storage(): Storage {
  return new MemoryStorage() as unknown as Storage;
}

function yearJson(year: number, days: HolidayDay[]): string {
  return JSON.stringify({ year, days });
}

function fakeFetch(handler: (url: string) => string | null): typeof fetch {
  return (async (input: RequestInfo | URL) => {
    const url = String(input);
    const text = handler(url);
    if (text === null) return { ok: false, text: async () => '' };
    return { ok: true, text: async () => text };
  }) as unknown as typeof fetch;
}

afterEach(() => {
  clearAllHolidays(storage());
});

describe('parseHolidayYear', () => {
  it('解析合法年度 JSON，并按日期字符串保留条目', () => {
    const parsed = parseHolidayYear(
      yearJson(2026, [
        { name: '春节', date: '2026-02-17', isOffDay: true },
        { name: '春节', date: '2026-02-14', isOffDay: false },
      ]),
    );
    expect(parsed?.year).toBe(2026);
    expect(parsed?.days).toEqual([
      { name: '春节', date: '2026-02-17', isOffDay: true },
      { name: '春节', date: '2026-02-14', isOffDay: false },
    ]);
  });

  it('丢弃非法日期条目，缺失 year 时从首条日期推断', () => {
    const parsed = parseHolidayYear(
      JSON.stringify({
        days: [
          { name: '元旦', date: '2026/01/01', isOffDay: true },
          { name: '元旦', date: '2026-01-01', isOffDay: true },
        ],
      }),
    );
    expect(parsed?.year).toBe(2026);
    expect(parsed?.days).toHaveLength(1);
  });

  it('非 JSON / 非对象返回 null', () => {
    expect(parseHolidayYear('not-json')).toBeNull();
    expect(parseHolidayYear('[]')).toBeNull();
  });
});

describe('权限与磁盘缓存', () => {
  it('授权状态与弹窗标记可写入并读回', () => {
    const disk = storage();
    expect(isHolidayNetworkGranted(disk)).toBeNull();
    expect(isHolidayPromptDone(disk)).toBe(false);
    saveHolidayNetworkGranted(true, disk);
    markHolidayPromptDone(disk);
    expect(isHolidayNetworkGranted(disk)).toBe(true);
    expect(isHolidayPromptDone(disk)).toBe(true);
  });

  it('撤销授权会清空缓存与内存映射', () => {
    const disk = storage();
    disk.setItem('reminderweb:holiday:year:2026', yearJson(2026, [{ name: '元旦', date: '2026-01-01', isOffDay: true }]));
    saveHolidayNetworkGranted(true, disk);
    loadHolidayFromDisk(disk);
    expect(getHolidayDays().size).toBe(1);
    saveHolidayNetworkGranted(false, disk);
    expect(getHolidayDays().size).toBe(0);
    expect(isHolidayNetworkGranted(disk)).toBe(false);
  });
});

describe('syncHolidaysIfNeeded', () => {
  it('未授权时不发起任何请求', async () => {
    const disk = storage();
    let calls = 0;
    const result = await syncHolidaysIfNeeded({
      storage: disk,
      now: ld(2026, 6, 1),
      fetchImpl: fakeFetch(() => {
        calls += 1;
        return null;
      }),
    });
    expect(result).toEqual({ attempted: false, updatedYears: [], failed: false });
    expect(calls).toBe(0);
  });

  it('本地无数据时回溯 2020 至今并写入缓存', async () => {
    const disk = storage();
    saveHolidayNetworkGranted(true, disk);
    const fetched: string[] = [];
    const result = await syncHolidaysIfNeeded({
      storage: disk,
      now: ld(2026, 6, 1),
      fetchImpl: fakeFetch((url) => {
        fetched.push(url);
        const match = /(\d{4})\.json$/.exec(url);
        const year = Number(match?.[1] ?? 0);
        return year === 0 ? null : yearJson(year, [{ name: '元旦', date: `${year}-01-01`, isOffDay: true }]);
      }),
    });
    expect(result.attempted).toBe(true);
    expect(result.failed).toBe(false);
    expect(result.updatedYears).toEqual([2020, 2021, 2022, 2023, 2024, 2025, 2026]);
    expect(fetched).toHaveLength(7);
    expect(getHolidayDays().size).toBe(7);
    expect(disk.getItem('reminderweb:holiday:year:2026')).not.toBeNull();
  });

  it('已有其他年份数据时只补当年', async () => {
    const disk = storage();
    disk.setItem('reminderweb:holiday:year:2025', yearJson(2025, [{ name: '元旦', date: '2025-01-01', isOffDay: true }]));
    saveHolidayNetworkGranted(true, disk);
    const fetched: string[] = [];
    const result = await syncHolidaysIfNeeded({
      storage: disk,
      now: ld(2026, 6, 1),
      fetchImpl: fakeFetch((url) => {
        fetched.push(url);
        return yearJson(2026, [{ name: '元旦', date: '2026-01-01', isOffDay: true }]);
      }),
    });
    expect(fetched).toHaveLength(1);
    expect(fetched[0]).toContain('2026.json');
    expect(result.updatedYears).toEqual([2026]);
    expect(getHolidayDays().size).toBe(2);
  });

  it('所有源失败时返回 failed=true 且不抛异常', async () => {
    const disk = storage();
    saveHolidayNetworkGranted(true, disk);
    const result = await syncHolidaysIfNeeded({
      storage: disk,
      now: ld(2026, 6, 1),
      fetchImpl: fakeFetch(() => null),
    });
    expect(result.attempted).toBe(true);
    expect(result.failed).toBe(true);
    expect(result.updatedYears).toEqual([]);
  });

  it('合法空文件不算失败，也不落盘', async () => {
    const disk = storage();
    disk.setItem('reminderweb:holiday:year:2025', yearJson(2025, [{ name: '元旦', date: '2025-01-01', isOffDay: true }]));
    saveHolidayNetworkGranted(true, disk);
    const result = await syncHolidaysIfNeeded({
      storage: disk,
      now: ld(2026, 6, 1),
      fetchImpl: fakeFetch(() => yearJson(2026, [])),
    });
    expect(result.failed).toBe(false);
    expect(result.updatedYears).toEqual([]);
    expect(disk.getItem('reminderweb:holiday:year:2026')).toBeNull();
  });
});

describe('节假日查询辅助', () => {
  it('holidayDaysOfYear 只返回指定年份并按日期升序', () => {
    const days = new Map<string, HolidayDay>([
      ['2026-02-17', { name: '春节', date: '2026-02-17', isOffDay: true }],
      ['2025-01-01', { name: '元旦', date: '2025-01-01', isOffDay: true }],
      ['2026-01-01', { name: '元旦', date: '2026-01-01', isOffDay: true }],
    ]);
    expect(holidayDaysOfYear(days, 2026).map((day) => day.date)).toEqual(['2026-01-01', '2026-02-17']);
  });

  it('holidayDateInRange 闭区间判断', () => {
    expect(holidayDateInRange(ld(2026, 2, 17), ld(2026, 2, 15), ld(2026, 2, 23))).toBe(true);
    expect(holidayDateInRange(ld(2026, 2, 14), ld(2026, 2, 15), ld(2026, 2, 23))).toBe(false);
  });
});
