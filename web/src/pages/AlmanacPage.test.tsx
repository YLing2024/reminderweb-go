// @vitest-environment jsdom
/**
 * 黄历详情页：静态结构 + 交互回归。
 *
 * 覆盖需求书的三条硬指标：切换日期不崩溃、术语点击出释义气泡、页面无「暂无释义」。
 * jsdom 没有布局，气泡位置由 `ExplanationBubble` 的夹取逻辑保证；这里断言气泡确实渲染、
 * 内容正确、Esc 可关闭。
 */
import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import AlmanacPage from './AlmanacPage';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

function ssr(path: string): string {
  return renderToStaticMarkup(
    createElement(
      MemoryRouter,
      { initialEntries: [path] },
      createElement(Routes, null, createElement(Route, { path: '/almanac', element: createElement(AlmanacPage) })),
    ),
  );
}

describe('黄历详情页（SSR）', () => {
  it('渲染日期卡、宜忌、黄历信息、时辰与添加入口', () => {
    const html = ssr('/almanac?date=2026-10-22');
    expect(html).toContain('2026/10/22');
    expect(html).toContain('九月十三');
    expect(html).toContain('丙午年 戊戌月 己巳日');
    expect(html).toContain('宜');
    expect(html).toContain('忌');
    expect(html).toContain('黄历信息');
    expect(html).toContain('值神');
    expect(html).toContain('明堂(黄道)');
    expect(html).toContain('星宿');
    expect(html).toContain('斗木獬(吉)');
    expect(html).toContain('建除');
    expect(html).toContain('危执位');
    expect(html).toContain('大林木');
    expect(html).toContain('吉神宜趋');
    expect(html).toContain('凶神宜忌');
    expect(html).toContain('冲猪(乙亥) 煞东');
    expect(html).toContain('占门床 外正南');
    expect(html).toContain('财神');
    expect(html).toContain('喜神');
    expect(html).toContain('福神');
    expect(html).toContain('阳贵');
    expect(html).toContain('阴贵');
    expect(html).toContain('彭祖百忌');
    expect(html).toContain('时辰');
    expect(html).toContain('择日');
    expect(html).toContain('添加提醒');
    expect(html).toContain('距霜降 1天');
    expect(html).not.toContain('暂无释义');
  });
});

describe('黄历详情页（交互）', () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
    act(() => {
      root.render(
        createElement(
          MemoryRouter,
          { initialEntries: ['/almanac?date=2026-10-22'] },
          createElement(Routes, null, createElement(Route, { path: '/almanac', element: createElement(AlmanacPage) })),
        ),
      );
    });
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
    document.querySelectorAll('[role="tooltip"]').forEach((node) => node.remove());
  });

  function click(element: Element | null) {
    expect(element).not.toBeNull();
    act(() => {
      element!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
  }

  it('点箭头切到下一天，标题与日期卡同步', () => {
    // 滑轨同时渲染上一天/当天/下一天三张卡；中间那张才是可交互的当前页。
    const centerButton = (label: string) => container.querySelectorAll(`[aria-label="${label}"]`)[1] ?? null;
    click(centerButton('后一天'));
    expect(container.textContent).toContain('2026/10/23');
    const title = container.querySelector('header')?.textContent ?? '';
    expect(title).toContain('2026/10/23');
    click(centerButton('前一天'));
    expect(container.querySelector('header')?.textContent ?? '').toContain('2026/10/22');
  });

  it('点宜忌词条弹出白话气泡，Esc 关闭', () => {
    const chip = [...container.querySelectorAll('button')].find((button) => button.textContent === '祭祀');
    click(chip ?? null);
    const tooltip = document.querySelector('[role="tooltip"]');
    expect(tooltip).not.toBeNull();
    expect(tooltip!.textContent).toContain('祠祭神祀');
    act(() => {
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    });
    expect(document.querySelector('[role="tooltip"]')).toBeNull();
  });

  it('点信息格弹出对应释义（值神 / 彭祖）', () => {
    const infoCell = [...container.querySelectorAll('button')].find((button) =>
      button.textContent?.includes('明堂(黄道)'),
    );
    click(infoCell ?? null);
    expect(document.querySelector('[role="tooltip"]')?.textContent).toContain('十二值神');

    const pengzu = [...container.querySelectorAll('button')].find((button) =>
      button.textContent?.includes('己不破券二比并亡'),
    );
    click(pengzu ?? null);
    expect(document.querySelector('[role="tooltip"]')?.textContent).toContain('契券');
  });
});
