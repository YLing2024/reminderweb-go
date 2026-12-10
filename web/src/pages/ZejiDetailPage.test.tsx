// @vitest-environment jsdom
/**
 * 择吉详情页：默认近三个月、只看周末筛选、白话解释与添加按钮。
 *
 * 断言口径按上游 ZejiDetailScreen：标题「宜/忌 · 事件」、结果数文案「共 N 个吉日」、
 * 周末筛后数量不增且卡片全部落在周六/周日。
 */
import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import ZejiDetailPage from './ZejiDetailPage';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

function render(path: string): string {
  return renderToStaticMarkup(
    createElement(
      MemoryRouter,
      { initialEntries: [path] },
      createElement(Routes, null, createElement(Route, { path: '/zeji/:term', element: createElement(ZejiDetailPage) })),
    ),
  );
}

describe('择吉详情页（SSR）', () => {
  it('宜事详情展示范围、白话与结果数', () => {
    const html = render('/zeji/%E5%AB%81%E5%A8%B6?recommended=1');
    expect(html).toContain('宜 · 嫁娶');
    expect(html).toContain('日期范围');
    expect(html).toContain('开始');
    expect(html).toContain('结束');
    expect(html).toContain('只看周末');
    expect(html).toContain('个吉日');
    expect(html).toContain('男女结为夫妻');
    expect(html).toContain('添加提醒');
  });

  it('忌事详情展示「忌 · 事件」与忌日摘要', () => {
    const html = render('/zeji/%E5%AE%89%E8%91%AC?recommended=0');
    expect(html).toContain('忌 · 安葬');
    expect(html).toContain('个忌日');
    expect(html).toContain('埋葬亡者');
  });
});

describe('择吉详情页（交互）', () => {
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
          { initialEntries: ['/zeji/%E5%AB%81%E5%A8%B6?recommended=1'] },
          createElement(Routes, null, createElement(Route, { path: '/zeji/:term', element: createElement(ZejiDetailPage) })),
        ),
      );
    });
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
  });

  it('打开只看周末后结果数不增，且卡片日期都落在周末', () => {
    const countText = () =>
      [...container.querySelectorAll('span')].map((node) => node.textContent ?? '').find((text) => /^共 \d+ 个/.test(text)) ?? '';
    const before = Number(/共 (\d+) 个/.exec(countText())?.[1] ?? '0');
    expect(before).toBeGreaterThan(0);

    const toggle = container.querySelector('[role="switch"]');
    act(() => {
      toggle!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    const afterText = countText();
    const after = Number(/共 (\d+) 个/.exec(afterText)?.[1] ?? '0');
    expect(afterText).toContain('周末吉日');
    expect(after).toBeLessThanOrEqual(before);
    const metaTexts = [...container.querySelectorAll('p')].map((node) => node.textContent ?? '');
    const dayCards = metaTexts.filter((text) => /^周[一二三四五六日] · \d{4}年/.test(text));
    expect(dayCards.length).toBe(after);
    for (const text of dayCards) expect(/^周(六|日)/.test(text)).toBe(true);
  });
});
