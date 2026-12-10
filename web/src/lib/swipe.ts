/**
 * 横滑切日的方向判定（黄历详情页日期卡用）。
 *
 * 设计：位移超过页宽 22% 且横向分量大于纵向才提交；否则回弹。
 * 22% 取上游 `SWIPE_COMMIT_FRACTION` 的同一量级（0.25），略低以便小屏短滑也能切日。
 * 纯函数，便于在 jsdom 无布局环境下做回归测试。
 */

/** 提交阈值：横向位移占卡片宽度的比例。 */
export const SWIPE_COMMIT_FRACTION = 0.22;

/**
 * 返回切日方向：1=下一天（向左滑），-1=上一天（向右滑），0=回弹。
 *
 * @param dx 水平位移（向右为正，单位 px）
 * @param dy 垂直位移（向下为正，单位 px）
 * @param width 卡片可视宽度（px）；非正数视为无效手势
 */
export function resolveSwipeDirection(dx: number, dy: number, width: number): -1 | 0 | 1 {
  if (width <= 0) return 0;
  if (Math.abs(dx) <= Math.abs(dy)) return 0;
  if (Math.abs(dx) < width * SWIPE_COMMIT_FRACTION) return 0;
  return dx < 0 ? 1 : -1;
}
