/**
 * 术语释义气泡（对齐上游 `ui/common/AnchorBubble` + `ExplanationBubbleBody`）。
 *
 * 职责：把一段白话释义以浮层显示在锚点元素附近；默认在上方，空间不足翻到下方，
 * 水平方向夹在视口内，避免窄屏被裁切。
 * 实现：React Portal 挂到 `document.body` + `position: fixed`，因此不会被卡片的
 * `overflow: hidden` 裁切，也不会撑高页面布局。点击外部 / 按 Esc / 页面滚动即关闭。
 *
 * 副作用：仅 open 时监听 document 事件；卸载时全部移除。
 * 可访问性：`role="tooltip"`；触发按钮由调用方维护 `aria-expanded`。
 */
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import styles from './ExplanationBubble.module.css';

/** 释义气泡 props。 */
export interface ExplanationBubbleProps {
  /** 是否显示。 */
  open: boolean;
  /** 锚点元素；滚动/尺寸变化时重新定位。 */
  anchor: HTMLElement | null;
  /** 可选标题，如「值神」。 */
  title?: string;
  /** 释义正文（保留换行）。 */
  text: string;
  /** 关闭回调（点外部、Esc、滚动时触发）。 */
  onClose: () => void;
}

interface Position {
  left: number;
  top: number;
}

const VIEWPORT_MARGIN = 8;

export function ExplanationBubble({ open, anchor, title, text, onClose }: ExplanationBubbleProps) {
  const bubbleRef = useRef<HTMLDivElement>(null);
  const [position, setPosition] = useState<Position | null>(null);

  // 两遍定位：先以 visibility:hidden 渲染测出真实宽高，再夹进视口。
  useLayoutEffect(() => {
    if (!open || anchor === null || bubbleRef.current === null) {
      setPosition(null);
      return;
    }
    const place = () => {
      const bubble = bubbleRef.current;
      if (bubble === null) return;
      const rect = anchor.getBoundingClientRect();
      const width = bubble.offsetWidth;
      const height = bubble.offsetHeight;
      const viewportWidth = window.innerWidth;
      const viewportHeight = window.innerHeight;
      const maxLeft = Math.max(VIEWPORT_MARGIN, viewportWidth - width - VIEWPORT_MARGIN);
      const left = Math.min(Math.max(VIEWPORT_MARGIN, rect.left + rect.width / 2 - width / 2), maxLeft);
      const above = rect.top - height - VIEWPORT_MARGIN;
      // 上方放不下就翻到下方，并夹住底边，避免溢出视口。
      const top =
        above >= VIEWPORT_MARGIN
          ? above
          : Math.min(rect.bottom + VIEWPORT_MARGIN, viewportHeight - height - VIEWPORT_MARGIN);
      setPosition({ left, top: Math.max(VIEWPORT_MARGIN, top) });
    };
    place();
    window.addEventListener('resize', place);
    // 滚动时跟随锚点重新定位（而不是关闭）：避免「滚动惯性未停就点开」被立刻收掉。
    window.addEventListener('scroll', place, true);
    return () => {
      window.removeEventListener('resize', place);
      window.removeEventListener('scroll', place, true);
    };
  }, [open, anchor, text]);

  useEffect(() => {
    if (!open) return;
    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target;
      if (!(target instanceof Node)) return;
      if (bubbleRef.current?.contains(target) === true) return;
      // 点锚点本身交给按钮的切换逻辑，避免「关掉又立刻打开」。
      if (anchor?.contains(target) === true) return;
      onClose();
    };
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKey);
    };
  }, [open, anchor, onClose]);

  if (!open || typeof document === 'undefined') return null;

  return createPortal(
    <div
      ref={bubbleRef}
      className={styles.bubble}
      role="tooltip"
      style={{
        left: position?.left ?? 0,
        top: position?.top ?? 0,
        visibility: position === null ? 'hidden' : 'visible',
      }}
    >
      {title !== undefined && title !== '' && <p className={styles.title}>{title}</p>}
      <p className={styles.text}>{text}</p>
    </div>,
    document.body,
  );
}
