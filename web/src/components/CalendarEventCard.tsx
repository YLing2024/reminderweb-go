/**
 * 日历页事件卡（对齐上游 `ui/calendar/CalendarEventCard.kt`）。
 *
 * 类型颜色竖条 + 事件名称 + 发生日期 + 备注，右侧距今标签（「今」/「N 天」）
 * 或区间事件「第 N 天」。卡面与详情卡一致：surfaceVariant 半透明、24px 圆角。
 */
import { formatLunarDateShort } from '../lib/calendar';
import type { CalendarOccurrence } from '../lib/calendar-events';
import { daysBetween, type LocalDate } from '../lib/local-date';
import type { ReminderType } from '../types/reminder';
import styles from './CalendarEventCard.module.css';

const TYPE_CLASS: Record<ReminderType, string> = {
  ANNUAL: styles.annual ?? '',
  COUNT_UP: styles.countUp ?? '',
  BIRTHDAY: styles.birthday ?? '',
};

export interface CalendarEventCardProps {
  occurrence: CalendarOccurrence;
  today: LocalDate;
  onOpen: () => void;
}

export function CalendarEventCard({ occurrence, today, onOpen }: CalendarEventCardProps) {
  const item = occurrence.item;
  const eventDateText = item.isLunar
    ? formatLunarDateShort(occurrence.eventDate)
    : `${occurrence.eventDate.year}年${occurrence.eventDate.month}月${occurrence.eventDate.day}日`;

  return (
    <button type="button" className={styles.card} onClick={onOpen}>
      <span className={`${styles.bar} ${TYPE_CLASS[item.type]}`} aria-hidden="true" />
      <span className={styles.content}>
        <span className={styles.title}>{item.title}</span>
        <span className={styles.eventDate}>{eventDateText}</span>
        {item.notes.trim() !== '' && <span className={styles.notes}>{item.notes}</span>}
      </span>
      {occurrence.intervalDay !== null ? (
        <IntervalDayLabel day={occurrence.intervalDay} tone={TYPE_CLASS[item.type]} />
      ) : (
        <DayDistanceLabel daysFromToday={daysBetween(today, occurrence.eventDate)} tone={TYPE_CLASS[item.type]} />
      )}
    </button>
  );
}

/** 距今标签：大号「今」/数字用事件类型色，小号「天」用次要色。 */
function DayDistanceLabel({ daysFromToday, tone }: { daysFromToday: number; tone: string }) {
  return (
    <span className={styles.distance} aria-label={daysFromToday === 0 ? '今天' : `${Math.abs(daysFromToday)}天`}>
      <span className={`${styles.distanceNumber} ${tone}`}>{daysFromToday === 0 ? '今' : Math.abs(daysFromToday)}</span>
      <span className={styles.distanceUnit}>天</span>
    </span>
  );
}

/** 区间事件持续日标签：「第 N 天」。 */
function IntervalDayLabel({ day, tone }: { day: number; tone: string }) {
  return (
    <span className={styles.distance} aria-label={`第${day}天`}>
      <span className={styles.distanceUnit}>第</span>
      <span className={`${styles.distanceNumber} ${tone}`}>{day}</span>
      <span className={styles.distanceUnit}>天</span>
    </span>
  );
}
