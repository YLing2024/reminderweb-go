/**
 * 黄历日期卡（对齐上游 `AlmanacDetailScreen.AlmanacDateCard` / `AlmanacDateCardRail`）。
 *
 * 职责：展示大字号公历日、农历月日、干支三柱、距今天数与周/星座/节气行；
 * 左右箭头与横滑切日由滑轨承载（相邻两天各占一页，拖拽整层横移）。
 * 不变量：滑轨只渲染固定三页，拖拽过程不重算黄历（相邻日由父组件传入）；
 * 切日后整层归零，内容即新日期，避免落位跳变。
 */
import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { ChevronLeftIcon, ChevronRightIcon } from './icons';
import type { FullAlmanac } from '../lib/almanac-detail';
import type { DayAlmanac } from '../lib/almanac';
import { daysBetween, weekdayIndex, type LocalDate } from '../lib/local-date';
import { isoWeekOfYear, weekdayCn } from '../lib/almanac';
import { getZodiacSign } from '../lib/birthday';
import { resolveSwipeDirection } from '../lib/swipe';
import styles from './AlmanacDateCard.module.css';

/** 单张日期卡 props。 */
export interface AlmanacDateCardProps {
  date: LocalDate;
  today: LocalDate;
  almanac: FullAlmanac;
  dayInfo: DayAlmanac;
  /** 箭头切日；两侧预览卡传入空实现。 */
  onShiftDay: (direction: -1 | 1) => void;
}

/** 单张日期卡。 */
export function AlmanacDateCard({ date, today, almanac, dayInfo, onShiftDay }: AlmanacDateCardProps) {
  const weekend = weekdayIndex(date) === 0 || weekdayIndex(date) === 6;
  const distance = daysBetween(today, date);
  const distanceText = distance === 0 ? '今天' : distance > 0 ? `${distance}天后` : `${-distance}天前`;
  const lunarLine =
    dayInfo.lunarMonthDay +
    (dayInfo.termName === null ? '' : ` · ${dayInfo.termName}`) +
    (dayInfo.festivalName === null ? '' : ` · ${dayInfo.festivalName}`);

  return (
    <section className={styles.card} aria-label="黄历日期">
      <div className={styles.header}>
        <ShiftButton direction={-1} onClick={() => onShiftDay(-1)} />
        <div className={styles.center}>
          <span className={styles.yearMonth}>{`${date.year}年${date.month}月`}</span>
          <span className={`${styles.dayNumber} ${weekend ? styles.weekend : ''}`}>{date.day}</span>
          <span className={styles.weekday}>{weekdayCn(date)}</span>
        </div>
        <ShiftButton direction={1} onClick={() => onShiftDay(1)} />
      </div>

      <div className={styles.divider} />

      <div className={styles.bottomRow}>
        <div className={styles.lunarBlock}>
          <p className={styles.lunarLine}>{lunarLine}</p>
          <p className={styles.ganzhiLine}>{almanac.ganzhiLine}</p>
        </div>
        <span className={styles.distance}>{distanceText}</span>
      </div>

      <p className={styles.metaLine}>
        {`第${isoWeekOfYear(date)}周 · ${getZodiacSign(date.month, date.day)} · 距${almanac.nextTermName} ${almanac.daysToNextTerm}天`}
      </p>
    </section>
  );
}

function ShiftButton({ direction, onClick }: { direction: -1 | 1; onClick: () => void }) {
  return (
    <button
      type="button"
      className={styles.shiftButton}
      aria-label={direction < 0 ? '前一天' : '后一天'}
      onClick={onClick}
    >
      {direction < 0 ? <ChevronLeftIcon width={22} height={22} /> : <ChevronRightIcon width={22} height={22} />}
    </button>
  );
}

/** 三页滑轨 props。 */
export interface AlmanacDateRailProps {
  date: LocalDate;
  today: LocalDate;
  almanac: FullAlmanac;
  dayInfo: DayAlmanac;
  /** 相邻两天（父组件按当前日期预计算，拖拽时不重算）。 */
  previous: { almanac: FullAlmanac; dayInfo: DayAlmanac };
  next: { almanac: FullAlmanac; dayInfo: DayAlmanac };
  onShiftDay: (direction: -1 | 1) => void;
}

const SETTLE_MS = 160;
const FALLBACK_WIDTH = 320;

/** 三页滑轨：跟手横移，松手补满一页后切日；箭头直接切日。 */
export function AlmanacDateRail({
  date,
  today,
  almanac,
  dayInfo,
  previous,
  next,
  onShiftDay,
}: AlmanacDateRailProps) {
  const railRef = useRef<HTMLDivElement>(null);
  const gesture = useRef<{ id: number; startX: number; startY: number; horizontal: boolean | null } | null>(null);
  const [drag, setDrag] = useState(0);
  const [transition, setTransition] = useState(false);
  const [settling, setSettling] = useState<-1 | 0 | 1>(0);

  // 提交切日后：先让父组件换日期，再把滑轨瞬时归零并恢复过渡。
  useEffect(() => {
    if (settling === 0) return;
    const timer = window.setTimeout(() => {
      onShiftDay(settling);
      setTransition(false);
      setDrag(0);
      setSettling(0);
      window.requestAnimationFrame(() => window.requestAnimationFrame(() => setTransition(true)));
    }, SETTLE_MS);
    return () => window.clearTimeout(timer);
  }, [settling, onShiftDay]);

  const widthOf = () => railRef.current?.getBoundingClientRect().width ?? 0;

  const handlePointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (settling !== 0) return;
    gesture.current = { id: event.pointerId, startX: event.clientX, startY: event.clientY, horizontal: null };
    setTransition(false);
  };

  const handlePointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    const active = gesture.current;
    if (active === null || active.id !== event.pointerId) return;
    const dx = event.clientX - active.startX;
    const dy = event.clientY - active.startY;
    if (active.horizontal === null) {
      if (Math.hypot(dx, dy) < 6) return;
      active.horizontal = Math.abs(dx) > Math.abs(dy);
      if (!active.horizontal) {
        gesture.current = null;
        return;
      }
      event.currentTarget.setPointerCapture(event.pointerId);
    }
    const width = widthOf() > 0 ? widthOf() : FALLBACK_WIDTH;
    setDrag(Math.max(-1, Math.min(1, dx / width)));
  };

  const finish = (event: ReactPointerEvent<HTMLDivElement>) => {
    const active = gesture.current;
    if (active === null || active.id !== event.pointerId) return;
    gesture.current = null;
    if (active.horizontal !== true) {
      setTransition(true);
      setDrag(0);
      return;
    }
    const dx = event.clientX - active.startX;
    const dy = event.clientY - active.startY;
    const width = widthOf() > 0 ? widthOf() : FALLBACK_WIDTH;
    const direction = resolveSwipeDirection(dx, dy, width);
    setTransition(true);
    if (direction === 0) {
      setDrag(0);
      return;
    }
    setDrag(direction);
    setSettling(direction);
  };

  return (
    <div
      ref={railRef}
      className={styles.rail}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={finish}
      onPointerCancel={finish}
    >
      <div
        className={styles.track}
        style={{
          transform: `translateX(${((-1 + drag) / 3) * 100}%)`,
          transition: transition ? `transform ${SETTLE_MS}ms ease` : 'none',
        }}
      >
        <div className={styles.panel} inert={drag <= 0}>
          <AlmanacDateCard
            date={shiftDate(date, -1)}
            today={today}
            almanac={previous.almanac}
            dayInfo={previous.dayInfo}
            onShiftDay={() => undefined}
          />
        </div>
        <div className={styles.panel}>
          <AlmanacDateCard date={date} today={today} almanac={almanac} dayInfo={dayInfo} onShiftDay={onShiftDay} />
        </div>
        <div className={styles.panel} inert={drag >= 0}>
          <AlmanacDateCard
            date={shiftDate(date, 1)}
            today={today}
            almanac={next.almanac}
            dayInfo={next.dayInfo}
            onShiftDay={() => undefined}
          />
        </div>
      </div>
    </div>
  );
}

function shiftDate(date: LocalDate, amount: number): LocalDate {
  const next = new Date(Date.UTC(date.year, date.month - 1, date.day + amount));
  return { year: next.getUTCFullYear(), month: next.getUTCMonth() + 1, day: next.getUTCDate() };
}
