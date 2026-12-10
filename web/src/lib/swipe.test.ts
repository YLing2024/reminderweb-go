import { describe, expect, it } from 'vitest';
import { resolveSwipeDirection, SWIPE_COMMIT_FRACTION } from './swipe';

describe('横滑切日方向判定', () => {
  it('超过阈值且横向占优才提交', () => {
    expect(resolveSwipeDirection(-100, 10, 320)).toBe(1);
    expect(resolveSwipeDirection(100, 10, 320)).toBe(-1);
  });

  it('位移不足或纵向占优时回弹', () => {
    expect(resolveSwipeDirection(-10, 0, 320)).toBe(0);
    expect(resolveSwipeDirection(-10, 100, 320)).toBe(0);
    expect(resolveSwipeDirection(0, 0, 0)).toBe(0);
  });

  it('阈值与页宽成比例', () => {
    const width = 400;
    const below = Math.floor(width * SWIPE_COMMIT_FRACTION) - 1;
    const above = Math.ceil(width * SWIPE_COMMIT_FRACTION) + 1;
    expect(resolveSwipeDirection(-below, 0, width)).toBe(0);
    expect(resolveSwipeDirection(-above, 0, width)).toBe(1);
  });
});
