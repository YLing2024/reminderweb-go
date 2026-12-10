/**
 * 选中日期详情卡（对齐上游 `ui/calendar/CalendarDetailCard.kt`）。
 *
 * 展示：大字农历月日、交节节气、节日、干支三柱与距今天数、ISO 周数/星座行、
 * 底部宜忌预览（横向单排，两侧各最多 3 条，文字超出省略）。
 *
 * 交互与上游一致：**整张卡可点**进入黄历详情页（上游 `onClick = onClick`，无箭头无文字提示）。
 * 未传入 `onOpenAlmanac` 时退化为只读预览。
 */
import { useMemo, type KeyboardEvent } from 'react';
import { dayAlmanac, dayTaboos, weekConstellationLine } from '../lib/almanac';
import type { HolidayMap } from '../lib/holiday';
import type { LocalDate } from '../lib/local-date';
import styles from './CalendarDetailCard.module.css';

export interface CalendarDetailCardProps {
  date: LocalDate;
  today: LocalDate;
  holidays: HolidayMap;
  /** 整卡点击进入黄历详情页；省略时卡片不可点（保持只读预览）。 */
  onOpenAlmanac?: () => void;
}

export function CalendarDetailCard({ date, today, holidays, onOpenAlmanac }: CalendarDetailCardProps) {
  const almanac = useMemo(() => dayAlmanac(date, today, holidays), [date, today, holidays]);
  const [recommends, avoids] = useMemo(() => dayTaboos(date), [date]);

  const clickable = onOpenAlmanac !== undefined;

  return (
    <div
      className={`${styles.card} ${clickable ? styles.clickable : ''}`}
      {...(clickable
        ? {
            role: 'button',
            tabIndex: 0,
            'aria-label': `${almanac.lunarMonthDay} 黄历详情`,
            onClick: onOpenAlmanac,
            onKeyDown: (e: KeyboardEvent<HTMLDivElement>) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onOpenAlmanac();
              }
            },
          }
        : {})}
    >
      <p className={styles.lunar}>{almanac.lunarMonthDay}</p>
      {almanac.termName !== null && <p className={styles.name}>{almanac.termName}</p>}
      {almanac.festivalName !== null && <p className={styles.name}>{almanac.festivalName}</p>}
      <div className={styles.ganzhiRow}>
        <span className={styles.ganzhi}>{almanac.ganzhiLine}</span>
        {almanac.daysFromTodayText !== null && (
          <span className={styles.distance}>{almanac.daysFromTodayText}</span>
        )}
      </div>
      <p className={styles.weekLine}>{weekConstellationLine(date)}</p>
      <TabooPreview recommends={recommends} avoids={avoids} />
    </div>
  );
}

/** 宜/忌横向单排；每侧最多 3 条，窄屏靠省略号兜底，不产生横向溢出。 */
function TabooPreview({ recommends, avoids }: { recommends: string[]; avoids: string[] }) {
  if (recommends.length === 0 && avoids.length === 0) return null;
  return (
    <div className={styles.tabooRow}>
      <TabooBlock label="宜" tone="recommend" items={recommends.slice(0, 3)} />
      <TabooBlock label="忌" tone="avoid" items={avoids.slice(0, 3)} />
    </div>
  );
}

function TabooBlock({
  label,
  tone,
  items,
}: {
  label: string;
  tone: 'recommend' | 'avoid';
  items: string[];
}) {
  if (items.length === 0) return null;
  return (
    <div className={styles.tabooBlock}>
      <span className={`${styles.tabooBadge} ${tone === 'recommend' ? styles.recommend : styles.avoid}`}>
        {label}
      </span>
      <span className={`${styles.tabooText} ${tone === 'recommend' ? styles.recommendText : styles.avoidText}`}>
        {items.join(' ')}
      </span>
    </div>
  );
}
