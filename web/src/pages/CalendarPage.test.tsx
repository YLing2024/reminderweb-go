import { describe, expect, it } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import CalendarPage from './CalendarPage';
import EditPage from './EditPage';

function render(path: string, routePath: string, element: ReturnType<typeof createElement>): string {
  return renderToStaticMarkup(
    createElement(
      MemoryRouter,
      { initialEntries: [path] },
      createElement(Routes, null, createElement(Route, { path: routePath, element })),
    ),
  );
}

describe('日历页可静态渲染（首屏不崩、关键信息齐全）', () => {
  it('渲染月份标题、星期行、详情卡与添加提醒入口', () => {
    const html = render('/calendar', '/calendar', createElement(CalendarPage));
    expect(html).toContain('日历');
    expect(html).toContain('日');
    expect(html).toContain('六');
    expect(html).toContain('添加提醒');
    // 详情卡会渲染农历月日（当前选中今天，标题为「今」的时间基准）。
    expect(html).toContain('周');
  });

  it('月份切换有左右箭头，且「今」按钮常驻', () => {
    const html = render('/calendar', '/calendar', createElement(CalendarPage));
    expect(html).toContain('aria-label="上个月"');
    expect(html).toContain('aria-label="下个月"');
    expect(html).toContain('aria-label="回到今天"');
  });

  it('从日历进入新增页时按 ?date= 预填所选日期', () => {
    const html = render('/reminder/new?date=2026-11-07', '/reminder/new', createElement(EditPage));
    expect(html).toContain('2026-11-07');
  });

  it('黄历/择吉进入新增页时按 ?title= 预填标题', () => {
    const html = render(
      `/reminder/new?date=2026-11-07&title=${encodeURIComponent('宜·嫁娶')}`,
      '/reminder/new',
      createElement(EditPage),
    );
    expect(html).toContain('宜·嫁娶');
  });

  it('从黄历返回时按 ?date= 选中同一天', () => {
    const html = render('/calendar?date=2026-11-07', '/calendar', createElement(CalendarPage));
    expect(html).toContain('2026/11');
  });
});
