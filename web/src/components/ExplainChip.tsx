/**
 * 可点开的术语词条（对齐上游 `AlmanacDetailScreen.ExplainChip`）。
 *
 * 职责：描边胶囊 + 点击切换释义气泡；`explanation` 为空时保持同样外观但不可点
 * （上游口径：查无权威出处宁可不弹解释，也不编造）。
 * 气泡由 `ExplanationBubble` 以 fixed + Portal 渲染，词条本身不做定位计算。
 */
import { useRef } from 'react';
import { ExplanationBubble } from './ExplanationBubble';
import styles from './ExplainChip.module.css';

/** 术语词条 props。 */
export interface ExplainChipProps {
  /** 词条文本，如「嫁娶」。 */
  text: string;
  /** 白话释义；null 表示不可点。 */
  explanation: string | null;
  /** 当前是否展开（同一容器内应只允许一个展开）。 */
  expanded: boolean;
  /** 点击切换。 */
  onToggle: () => void;
  /** 关闭气泡。 */
  onDismiss: () => void;
  /** 气泡标题，默认使用词条文本。 */
  bubbleTitle?: string;
}

export function ExplainChip({ text, explanation, expanded, onToggle, onDismiss, bubbleTitle }: ExplainChipProps) {
  const anchorRef = useRef<HTMLButtonElement>(null);
  return (
    <>
      <button
        ref={anchorRef}
        type="button"
        className={`${styles.chip} ${expanded ? styles.active : ''}`}
        disabled={explanation === null}
        aria-expanded={explanation === null ? undefined : expanded}
        onClick={onToggle}
      >
        {text}
      </button>
      {explanation !== null && (
        <ExplanationBubble
          open={expanded}
          anchor={anchorRef.current}
          title={bubbleTitle ?? text}
          text={explanation}
          onClose={onDismiss}
        />
      )}
    </>
  );
}
