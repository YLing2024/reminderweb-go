// @vitest-environment jsdom
/**
 * 择吉页：静态结构 + 搜索/分类跳转交互。
 *
 * 覆盖需求书「关键词搜索并高亮匹配」「按分类快速跳转」「推荐 / 避忌两组」。
 * 术语全集来自静态查表（模块内缓存），断言只依赖稳定数据（嫁娶、安葬必然存在）。
 */
import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import ZejiPage from './ZejiPage';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

function ssr(): string {
  return renderToStaticMarkup(
    createElement(MemoryRouter, { initialEntries: ['/zeji'] }, createElement(Routes, null, createElement(Route, { path: '/zeji', element: createElement(ZejiPage) }))),
  );
}

describe('择吉页（SSR）', () => {
  it('渲染推荐/避忌两组、分类标题与提示行', () => {
    const html = ssr();
    expect(html).toContain('择日');
    expect(html).toContain('适合操办的事情');
    expect(html).toContain('不宜操办的事情');
    expect(html).toContain('婚嫁喜事');
    expect(html).toContain('营造修造');
    expect(html).toContain('宜·婚嫁喜事');
    expect(html).toContain('忌·婚嫁喜事');
    expect(html).toContain('嫁娶');
    expect(html).toContain('安葬');
    expect(html).toContain('项宜忌事件');
    expect(html).toContain('长按查看释义');
  });
});

describe('择吉页（交互）', () => {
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
          { initialEntries: ['/zeji'] },
          createElement(Routes, null, createElement(Route, { path: '/zeji', element: createElement(ZejiPage) })),
        ),
      );
    });
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
  });

  it('搜索「嫁娶」只展示命中项并高亮关键词', () => {
    const searchButton = container.querySelector('[aria-label="搜索"]');
    act(() => {
      searchButton!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    const input = container.querySelector<HTMLInputElement>('input[aria-label="搜索宜忌事项"]');
    expect(input).not.toBeNull();
    act(() => {
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
      setter?.call(input, '嫁娶');
      input!.dispatchEvent(new Event('input', { bubbles: true }));
    });
    const marks = [...container.querySelectorAll('mark')];
    expect(marks.length).toBeGreaterThan(0);
    expect(marks.every((mark) => mark.textContent === '嫁娶')).toBe(true);
    // 搜索态不渲染分类网格。
    expect(container.textContent).not.toContain('适合操办的事情');
  });

  it('分类快捷跳转按钮指向对应分组锚点', () => {
    const jump = [...container.querySelectorAll('button')].find((button) => button.textContent === '宜·婚嫁喜事');
    expect(jump).toBeDefined();
    act(() => {
      jump!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    const section = document.getElementById('zeji-r-MARRIAGE');
    expect(section).not.toBeNull();
    expect(section!.getAttribute('aria-label')).toBe('宜·婚嫁喜事');
  });
});
