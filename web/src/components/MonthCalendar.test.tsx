import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { MonthCalendar } from './MonthCalendar';
import type { CalendarOccurrence } from '../lib/calendar-events';
import { ld } from '../lib/local-date';
import { ym } from '../lib/month-grid';
import { makeItem } from '../test/factories';

/** 构造一个最小事件映射，只用于让日期格出现提醒圆点。 */
function dayMapOf(date = ld(2026, 2, 17)): Map<string, CalendarOccurrence[]> {
  const item = makeItem({ id: 1, title: '春节聚餐', date: '2026-02-17' });
  return new Map([
    [
      '2026-02-17',
      [
        {
          item,
          eventDate: date,
          calendarDate: date,
          kind: 'EVENT',
          daysBefore: null,
          intervalDay: null,
        },
      ],
    ],
  ]);
}

function renderMonth(month: ReturnType<typeof ym>, selectedDate = ld(month.year, month.month, 1)): string {
  return renderToStaticMarkup(
    createElement(MonthCalendar, {
      displayMonth: month,
      today: ld(2026, 2, 17),
      selectedDate,
      dayMap: dayMapOf(),
      holidays: new Map(),
      collapsed: false,
      onCollapseChange: () => {},
      onDateSelected: () => {},
      onMonthChange: () => {},
    }),
  );
}

describe('MonthCalendar 四层信息与动态行高', () => {
  it('春节格同时渲染农历「正月」、节日「春节」与事件可访问提示', () => {
    const html = renderMonth(ym(2026, 2), ld(2026, 2, 17));
    expect(html).toContain('正月');
    expect(html).toContain('春节');
    expect(html).toContain('有提醒');
  });

  it('清明格同时渲染农历「十八」与节气「清明」', () => {
    const html = renderMonth(ym(2026, 4), ld(2026, 4, 5));
    expect(html).toContain('十八');
    expect(html).toContain('清明');
  });

  it('4 行月按实际周数取高（4×72+20=308px），不套用 6 行高度', () => {
    const html = renderMonth(ym(2026, 2), ld(2026, 2, 17));
    expect(html).toContain('height:308px');
    expect(html).not.toContain('height:452px');
  });

  it('横滑轨道预渲染上/下月，便于跟手预览', () => {
    const html = renderMonth(ym(2026, 2), ld(2026, 2, 17));
    // 上月 1 月与下月 3 月的日期格同时存在。
    expect(html).toContain('2026年1月1日');
    expect(html).toContain('2026年3月31日');
  });

  it('折叠态只渲染三周条，视口高度为 92px', () => {
    const html = renderToStaticMarkup(
      createElement(MonthCalendar, {
        displayMonth: ym(2026, 2),
        today: ld(2026, 2, 17),
        selectedDate: ld(2026, 2, 17),
        dayMap: new Map(),
        holidays: new Map(),
        collapsed: true,
        onCollapseChange: () => {},
        onDateSelected: () => {},
        onMonthChange: () => {},
      }),
    );
    expect(html).toContain('height:92px');
    expect(html).toContain('2026年2月15日');
  });
});
