/**
 * 移动端「首页 ⇄ 日历」横滑切换（对齐上游主页 pager 的左右翻页手感）。
 *
 * 只在窄屏（≤599px）生效；触点在 `[data-no-swipe]`（月历网格）或表单控件上时忽略，
 * 保证月历内部的横滑切月/切周不会被页面级导航抢走。
 */
import { useEffect } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';

/** 与首页/日历页窄屏断点一致。 */
const MOBILE_MAX_WIDTH = 599;
/** 横向位移提交阈值（px）；过小会与点击/滚动误触。 */
const SWIPE_COMMIT_PX = 70;

function isMobileViewport(): boolean {
  if (typeof window === 'undefined') return false;
  if (typeof window.matchMedia === 'function') {
    return window.matchMedia(`(max-width: ${MOBILE_MAX_WIDTH}px)`).matches;
  }
  return window.innerWidth <= MOBILE_MAX_WIDTH;
}

function isIgnoredTarget(target: EventTarget | null): boolean {
  if (!(target instanceof Element)) return false;
  return target.closest('[data-no-swipe], input, textarea, select') !== null;
}

/** 在应用根部挂载一次：窄屏下左右滑动在首页与 `/calendar` 之间切换。 */
export function useMobileSwipeNavigation(): void {
  const location = useLocation();
  const navigate = useNavigate();
  const pathname = location.pathname;

  useEffect(() => {
    if (typeof window === 'undefined') return;
    let start: { x: number; y: number } | null = null;

    const onTouchStart = (event: TouchEvent) => {
      if (event.touches.length !== 1 || !isMobileViewport() || isIgnoredTarget(event.target)) {
        start = null;
        return;
      }
      const touch = event.touches[0];
      start = touch === undefined ? null : { x: touch.clientX, y: touch.clientY };
    };

    const onTouchEnd = (event: TouchEvent) => {
      if (start === null) return;
      const touch = event.changedTouches[0];
      const from = start;
      start = null;
      if (touch === undefined) return;
      const dx = touch.clientX - from.x;
      const dy = touch.clientY - from.y;
      if (Math.abs(dx) < SWIPE_COMMIT_PX || Math.abs(dx) <= Math.abs(dy) * 1.3) return;
      if (pathname === '/' && dx < 0) {
        navigate('/calendar');
      } else if (pathname === '/calendar' && dx > 0) {
        navigate('/');
      }
    };

    window.addEventListener('touchstart', onTouchStart, { passive: true });
    window.addEventListener('touchend', onTouchEnd, { passive: true });
    return () => {
      window.removeEventListener('touchstart', onTouchStart);
      window.removeEventListener('touchend', onTouchEnd);
    };
  }, [pathname, navigate]);
}
