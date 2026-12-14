/**
 * 月历网格组件（对齐上游 `ui/calendar/MonthCalendar.kt`）。
 *
 * 负责：星期标题行、按当月实际周数（4/5/6）渲染的日期网格、公历日 + 农历 +
 * 节气 + 节日四层信息、今天/选中/事件点/节假日休班徽标，以及移动端手势：
 * - 展开态横滑跟随手指并实时预览相邻月份，松手按位移提交切月；
 * - 折叠态横滑切周（整周平移 7 天）；
 * - 纵向拖动或点击手柄折叠/展开为单周。
 *
 * 与上游的差异：上游用 Compose `HorizontalPager` 预组合相邻月；Web 端不引第三方
 * pager，改用三页 flex 轨道 + transform 实现同等跟手预览。桌面端隐藏折叠手柄，
 * 由页面保证不进入折叠态（平台差异记录在 docs/ACCEPTANCE.md）。
 */
import { useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import {
  buildMonthCells,
  buildWeekCells,
  COLLAPSED_GRID_HEIGHT_DP,
  gridHeightForRows,
  weekCountFor,
  weekStartOf,
  WEEK_ROW_HEIGHT_DP,
  yearMonthAdd,
  type CalendarDayCell,
  type YearMonth,
} from '../lib/month-grid';
import type { HolidayMap } from '../lib/holiday';
import type { CalendarOccurrence } from '../lib/calendar-events';
import { isEqual, plusDays, toISODate, type LocalDate } from '../lib/local-date';
import { resolveSwipeDirection } from '../lib/swipe';
import styles from './MonthCalendar.module.css';

const WEEKDAY_LABELS = ['日', '一', '二', '三', '四', '五', '六'] as const;

export interface MonthCalendarProps {
  /** 当前显示月份。 */
  displayMonth: YearMonth;
  /** 今天（由页面注入，组件不读时钟）。 */
  today: LocalDate;
  /** 选中日期。 */
  selectedDate: LocalDate;
  /** 事件出现映射，键为 ISO 日期。 */
  dayMap: ReadonlyMap<string, CalendarOccurrence[]>;
  /** 节假日映射，键为 ISO 日期。 */
  holidays: HolidayMap;
  /** 是否已折叠为单周条。 */
  collapsed: boolean;
  /** 折叠状态变化（手柄点击 / 纵向拖动）。 */
  onCollapseChange: (collapsed: boolean) => void;
  /** 点击日期格。 */
  onDateSelected: (date: LocalDate) => void;
  /** 横向滑动提交切月（仅展开态）。 */
  onMonthChange: (month: YearMonth) => void;
}

/** 允许开始横向拖动的抖动阈值（px）。 */
const DRAG_START_PX = 6;

/**
 * 月历网格。纯展示 + 手势，不持有选中/显示月状态（由页面提升，便于与详情卡同步）。
 */
export function MonthCalendar({
  displayMonth,
  today,
  selectedDate,
  dayMap,
  holidays,
  collapsed,
  onCollapseChange,
  onDateSelected,
  onMonthChange,
}: MonthCalendarProps) {
  const viewportRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<{
    x: number;
    y: number;
    width: number;
    pointerId: number;
    active: boolean;
  } | null>(null);
  const [dragX, setDragX] = useState(0);
  const [dragging, setDragging] = useState(false);
  // 滑动提交后紧跟的 click 不应再选中某个日期格（否则会误改选中日）。
  const suppressClickRef = useRef(false);
  const suppressClickTimerRef = useRef<number | null>(null);

  const expandedHeight = gridHeightForRows(weekCountFor(displayMonth));
  const currentHeight = collapsed ? COLLAPSED_GRID_HEIGHT_DP : expandedHeight;

  const [foldPreviewHeight, setFoldPreviewHeight] = useState<number | null>(null);
  const foldDragRef = useRef<{ startY: number; startHeight: number; active: boolean } | null>(null);
  const skipHandleClickRef = useRef(false);

  const suppressNextClick = () => {
    suppressClickRef.current = true;
    if (suppressClickTimerRef.current !== null) window.clearTimeout(suppressClickTimerRef.current);
    // 点击事件在 pointerup 之后立即派发；350ms 仅用于兜底「拖到空白处没有 click」的情况。
    suppressClickTimerRef.current = window.setTimeout(() => {
      suppressClickRef.current = false;
      suppressClickTimerRef.current = null;
    }, 350);
  };

  const handlePointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    const width = viewportRef.current?.getBoundingClientRect().width ?? 1;
    dragRef.current = {
      x: event.clientX,
      y: event.clientY,
      width,
      pointerId: event.pointerId,
      active: false,
    };
    // 不调用 setPointerCapture：捕获会把后续 click 重定向到视口，导致日期格点选失效。
  };

  const handlePointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    const state = dragRef.current;
    if (state === null || state.pointerId !== event.pointerId) return;
    const dx = event.clientX - state.x;
    const dy = event.clientY - state.y;
    if (!state.active) {
      // 横向位移明确占优才进入拖拽，避免与页面纵向滚动抢手势。
      if (Math.abs(dx) > DRAG_START_PX && Math.abs(dx) > Math.abs(dy)) {
        state.active = true;
        setDragging(true);
      } else {
        return;
      }
    }
    setDragX(dx);
    if (event.cancelable) event.preventDefault();
  };

  const finishDrag = (event: ReactPointerEvent<HTMLDivElement>) => {
    const state = dragRef.current;
    dragRef.current = null;
    if (state === null || state.pointerId !== event.pointerId) return;

    if (state.active) {
      suppressNextClick();
      const dx = event.clientX - state.x;
      const dy = event.clientY - state.y;
      const direction = resolveSwipeDirection(dx, dy, state.width);
      if (direction === 1) {
        if (collapsed) onDateSelected(plusDays(selectedDate, 7));
        else onMonthChange(yearMonthAdd(displayMonth, 1));
      } else if (direction === -1) {
        if (collapsed) onDateSelected(plusDays(selectedDate, -7));
        else onMonthChange(yearMonthAdd(displayMonth, -1));
      }
    }
    setDragX(0);
    setDragging(false);
  };

  const cancelDrag = () => {
    dragRef.current = null;
    setDragX(0);
    setDragging(false);
  };

  const handleCellClick = (date: LocalDate) => {
    if (suppressClickRef.current) {
      suppressClickRef.current = false;
      return;
    }
    onDateSelected(date);
  };

  const handleHandlePointerDown = (event: ReactPointerEvent<HTMLButtonElement>) => {
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    foldDragRef.current = { startY: event.clientY, startHeight: currentHeight, active: false };
    event.currentTarget.setPointerCapture?.(event.pointerId);
  };

  const handleHandlePointerMove = (event: ReactPointerEvent<HTMLButtonElement>) => {
    const state = foldDragRef.current;
    if (state === null) return;
    const dy = event.clientY - state.startY;
    if (!state.active && Math.abs(dy) < DRAG_START_PX) return;
    state.active = true;
    skipHandleClickRef.current = true;
    // 跟手改变视口高度：夹在单周与当月完整高度之间，松手再按方向提交。
    const next = Math.min(expandedHeight, Math.max(COLLAPSED_GRID_HEIGHT_DP, state.startHeight + dy));
    setFoldPreviewHeight(next);
    if (event.cancelable) event.preventDefault();
  };

  const finishHandleDrag = (event: ReactPointerEvent<HTMLButtonElement>) => {
    const state = foldDragRef.current;
    foldDragRef.current = null;
    if (state === null || !state.active) return;
    const dy = event.clientY - state.startY;
    const finalHeight = Math.min(expandedHeight, Math.max(COLLAPSED_GRID_HEIGHT_DP, state.startHeight + dy));
    const midpoint = (COLLAPSED_GRID_HEIGHT_DP + expandedHeight) / 2;
    onCollapseChange(finalHeight < midpoint);
    setFoldPreviewHeight(null);
  };

  const handleHandleClick = () => {
    if (skipHandleClickRef.current) {
      skipHandleClickRef.current = false;
      return;
    }
    onCollapseChange(!collapsed);
  };

  const weekPanels = useMemo(() => {
    const currentWeek = weekStartOf(selectedDate);
    return [-7, 0, 7].map((offset) => plusDays(currentWeek, offset));
  }, [selectedDate]);
  const monthPanels = useMemo(
    () => [yearMonthAdd(displayMonth, -1), displayMonth, yearMonthAdd(displayMonth, 1)],
    [displayMonth],
  );

  const viewportHeight = foldPreviewHeight ?? currentHeight;

  return (
    <section
      className={styles.surface}
      aria-label="月历"
      // 交给 App 层：月历内部横滑用于切月/切周，不触发页面级左右切换。
      data-no-swipe
    >
      <div className={styles.weekdayRow}>
        {WEEKDAY_LABELS.map((label) => (
          <span key={label} className={styles.weekday}>
            {label}
          </span>
        ))}
      </div>
      <div
        ref={viewportRef}
        className={`${styles.viewport} ${dragging ? styles.viewportDragging : ''}`}
        style={{ height: viewportHeight }}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={finishDrag}
        onPointerCancel={cancelDrag}
      >
        <div className={styles.track} style={dragging ? { transform: `translate3d(calc(-33.3333% + ${dragX}px), 0, 0)` } : undefined}>
          {collapsed
            ? weekPanels.map((weekStart) => (
                <MonthPanel
                  key={`week-${toISODate(weekStart)}`}
                  collapsed
                  month={null}
                  weekStart={weekStart}
                  selectedDate={selectedDate}
                  today={today}
                  dayMap={dayMap}
                  holidays={holidays}
                  onSelect={handleCellClick}
                />
              ))
            : monthPanels.map((month) => (
                <MonthPanel
                  key={`month-${month.year}-${month.month}`}
                  collapsed={false}
                  month={month}
                  weekStart={null}
                  selectedDate={selectedDate}
                  today={today}
                  dayMap={dayMap}
                  holidays={holidays}
                  onSelect={handleCellClick}
                />
              ))}
        </div>
      </div>
      <button
        type="button"
        className={styles.handle}
        aria-label={collapsed ? '展开月历' : '折叠为单周'}
        aria-expanded={!collapsed}
        onClick={handleHandleClick}
        onPointerDown={handleHandlePointerDown}
        onPointerMove={handleHandlePointerMove}
        onPointerUp={finishHandleDrag}
        onPointerCancel={() => {
          foldDragRef.current = null;
          setFoldPreviewHeight(null);
        }}
      >
        <span className={styles.handleBar} aria-hidden="true" />
      </button>
    </section>
  );
}

function MonthPanel({
  collapsed,
  month,
  weekStart,
  selectedDate,
  today,
  dayMap,
  holidays,
  onSelect,
}: {
  collapsed: boolean;
  month: YearMonth | null;
  weekStart: LocalDate | null;
  selectedDate: LocalDate;
  today: LocalDate;
  dayMap: ReadonlyMap<string, CalendarOccurrence[]>;
  holidays: HolidayMap;
  onSelect: (date: LocalDate) => void;
}) {
  const cells = useMemo(() => {
    if (collapsed) {
      return buildWeekCells(weekStart ?? weekStartOf(selectedDate), dayMap, holidays);
    }
    return buildMonthCells(month ?? { year: selectedDate.year, month: selectedDate.month }, dayMap, holidays);
  }, [collapsed, weekStart, month, selectedDate, dayMap, holidays]);
  const rows = collapsed ? 1 : Math.ceil(cells.length / 7);
  const height = collapsed ? COLLAPSED_GRID_HEIGHT_DP : gridHeightForRows(rows);

  return (
    <div className={styles.panel} style={{ height }}>
      <div
        className={styles.grid}
        style={{
          height,
          gridTemplateRows: `repeat(${rows}, ${WEEK_ROW_HEIGHT_DP}px)`,
        }}
      >
        {cells.map((cell) => (
          <DayCell
            key={toISODate(cell.date)}
            cell={cell}
            isSelected={isEqual(cell.date, selectedDate)}
            isToday={isEqual(cell.date, today)}
            onClick={() => onSelect(cell.date)}
          />
        ))}
      </div>
    </div>
  );
}

function DayCell({
  cell,
  isSelected,
  isToday,
  onClick,
}: {
  cell: CalendarDayCell;
  isSelected: boolean;
  isToday: boolean;
  onClick: () => void;
}) {
  const classes = [styles.cell];
  if (!cell.inMonth) classes.push(styles.outside);
  if (cell.isWeekend && cell.inMonth) classes.push(styles.weekend);
  if (isToday) classes.push(styles.today);
  if (isSelected) classes.push(styles.selected);

  const layerText = [cell.lunarLabel, cell.term, cell.festival].filter((part): part is string => part !== null);
  return (
    <button
      type="button"
      className={classes.join(' ')}
      aria-label={`${cell.date.year}年${cell.date.month}月${cell.date.day}日 ${layerText.join(' ')}${cell.hasEvent ? ' 有提醒' : ''}`}
      aria-pressed={isSelected}
      onClick={onClick}
    >
      <span className={styles.dayNumber}>{cell.date.day}</span>
      <span className={styles.lunarLabel}>{cell.lunarLabel}</span>
      {cell.term !== null && <span className={styles.termLabel}>{cell.term}</span>}
      {cell.festival !== null && <span className={styles.festivalLabel}>{cell.festival}</span>}
      {cell.hasEvent && <span className={styles.dot} aria-hidden="true" />}
      {cell.holidayMark !== null && (
        <span
          className={`${styles.badge} ${cell.holidayMark ? styles.badgeOff : styles.badgeWork}`}
          title={cell.holidayMark ? '放假' : '调休补班'}
        >
          {cell.holidayMark ? '休' : '班'}
        </span>
      )}
    </button>
  );
}
