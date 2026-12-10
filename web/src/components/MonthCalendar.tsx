/**
 * 月历网格组件（对齐上游 `ui/calendar/MonthCalendar.kt`）。
 *
 * 负责：星期标题行、5/6 行日期网格、今天/选中/事件点/节假日休班徽标、
 * 横向拖动切月（展开态）或切周（收缩态）、纵向拖动/点击手柄折叠为单周。
 *
 * 与上游的差异：上游用 Compose `HorizontalPager` 预组合相邻月；Web 端用
 * 指针手势在抬手时按位移方向提交切月，不做跟手相邻月预览（无第三方 pager 依赖）。
 * 网格与行高常量仍沿用上游口径（展开 356dp / 收缩 76dp / 单行 56dp）。
 */
import { useMemo, useRef, type PointerEvent as ReactPointerEvent } from 'react';
import {
  buildMonthCells,
  weekIndexFor,
  yearMonthAdd,
  yearMonthOf,
  type CalendarDayCell,
  type YearMonth,
} from '../lib/month-grid';
import type { HolidayMap } from '../lib/holiday';
import type { CalendarOccurrence } from '../lib/calendar-events';
import { isEqual, plusDays, toISODate, type LocalDate } from '../lib/local-date';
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
  /** 横向拖动切月（仅展开态）。 */
  onMonthChange: (month: YearMonth) => void;
}

/** 横向滑动提交阈值（px）；对应上游页宽 30% 的位移阈值，窄屏约 103px，取 40px 兼顾轻扫。 */
const SWIPE_COMMIT_PX = 40;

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
  // 逐格农历/节日计算较贵：仅随月份、事件映射、节假日数据变化重算。
  const cells = useMemo(
    () => buildMonthCells(displayMonth, dayMap, holidays),
    [displayMonth, dayMap, holidays],
  );
  const rows = useMemo(() => chunk(cells, 7), [cells]);
  const selectedWeek = yearMonthOf(selectedDate).year === displayMonth.year
    && yearMonthOf(selectedDate).month === displayMonth.month
    ? weekIndexFor(selectedDate)
    : 0;
  const visibleCells = collapsed ? (rows[selectedWeek] ?? rows[0] ?? []) : cells;

  const dragRef = useRef<{ x: number; y: number } | null>(null);
  // 滑动提交后紧跟的 click 不应再选中某个日期格（否则会误改选中日）。
  const suppressClickRef = useRef(false);
  const skipHandleClickRef = useRef(false);
  const handleDragRef = useRef<{ y: number; handled: boolean } | null>(null);

  const suppressNextClick = () => {
    suppressClickRef.current = true;
    window.setTimeout(() => {
      suppressClickRef.current = false;
    }, 0);
  };

  const handlePointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    dragRef.current = { x: event.clientX, y: event.clientY };
  };

  const handlePointerUp = (event: ReactPointerEvent<HTMLDivElement>) => {
    const start = dragRef.current;
    dragRef.current = null;
    if (start === null) return;
    const dx = event.clientX - start.x;
    const dy = event.clientY - start.y;
    const horizontal = Math.abs(dx) >= SWIPE_COMMIT_PX && Math.abs(dx) > Math.abs(dy) * 1.2;
    const vertical = Math.abs(dy) >= SWIPE_COMMIT_PX && Math.abs(dy) > Math.abs(dx) * 1.2;
    if (horizontal) {
      suppressNextClick();
      if (collapsed) {
        // 收缩态横滑切周：左滑看下一周（+7 天），右滑看上一周。
        onDateSelected(plusDays(selectedDate, dx < 0 ? 7 : -7));
      } else {
        onMonthChange(yearMonthAdd(displayMonth, dx < 0 ? 1 : -1));
      }
    } else if (vertical) {
      if (dy < 0 && !collapsed) onCollapseChange(true);
      if (dy > 0 && collapsed) onCollapseChange(false);
    }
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
    handleDragRef.current = { y: event.clientY, handled: false };
  };

  const handleHandlePointerMove = (event: ReactPointerEvent<HTMLButtonElement>) => {
    const state = handleDragRef.current;
    if (state === null || state.handled) return;
    const dy = event.clientY - state.y;
    if (Math.abs(dy) < 24) return;
    state.handled = true;
    skipHandleClickRef.current = true;
    onCollapseChange(dy < 0);
  };

  const handleHandleClick = () => {
    if (skipHandleClickRef.current) {
      skipHandleClickRef.current = false;
      return;
    }
    onCollapseChange(!collapsed);
  };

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
        className={`${styles.grid} ${collapsed ? styles.gridCollapsed : ''}`}
        onPointerDown={handlePointerDown}
        onPointerUp={handlePointerUp}
        onPointerCancel={() => {
          dragRef.current = null;
        }}
      >
        {visibleCells.map((cell) => (
          <DayCell
            key={toISODate(cell.date)}
            cell={cell}
            isSelected={isEqual(cell.date, selectedDate)}
            isToday={isEqual(cell.date, today)}
            onClick={() => handleCellClick(cell.date)}
          />
        ))}
      </div>
      <button
        type="button"
        className={styles.handle}
        aria-label={collapsed ? '展开月历' : '折叠为单周'}
        aria-expanded={!collapsed}
        onClick={handleHandleClick}
        onPointerDown={handleHandlePointerDown}
        onPointerMove={handleHandlePointerMove}
        onPointerUp={() => {
          handleDragRef.current = null;
        }}
        onPointerCancel={() => {
          handleDragRef.current = null;
        }}
      >
        <span className={styles.handleBar} aria-hidden="true" />
      </button>
    </section>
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
  const subClasses = [styles.subLabel];
  if (cell.subKind !== 'LUNAR') subClasses.push(styles.subEmphasis);
  return (
    <button
      type="button"
      className={classes.join(' ')}
      aria-label={`${cell.date.year}年${cell.date.month}月${cell.date.day}日 ${cell.subLabel}`}
      aria-pressed={isSelected}
      onClick={onClick}
    >
      <span className={styles.dayNumber}>{cell.date.day}</span>
      <span className={subClasses.join(' ')}>{cell.subLabel}</span>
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

function chunk<T>(list: readonly T[], size: number): T[][] {
  const rows: T[][] = [];
  for (let index = 0; index < list.length; index += size) rows.push(list.slice(index, index + size));
  return rows;
}
