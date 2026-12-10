/**
 * 黄历详情页（对齐上游 `ui/calendar/AlmanacDetailScreen.kt`）。
 *
 * 结构：顶栏（日期标题可点选日 / 今天 / 添加提醒）→ 日期卡滑轨 → 宜忌卡 →
 * 黄历信息卡 → 十二时辰卡 → 当日事件 → 添加提醒卡。
 * 数据由 `fullAlmanac` 聚合（历法库 + 本地口诀表），全程离线。
 *
 * 交互约定：切日只改 URL query 的 `date`（replace），返回日历页时由日历页按同一日期展示；
 * 横滑与箭头都由 `AlmanacDateRail` 承载，气泡由 `ExplanationBubble` 以 fixed + Portal 渲染。
 */
import { useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowBackIcon, PlusIcon } from '../components/icons';
import { IconButton } from '../components/ui';
import { AlmanacDateRail } from '../components/AlmanacDateCard';
import { AlmanacInfoCard, AlmanacTabooCard, HourLuckCard } from '../components/AlmanacCards';
import { CalendarEventCard } from '../components/CalendarEventCard';
import { almanacReminderTitle, currentHourIndex, fullAlmanac } from '../lib/almanac-detail';
import { dayAlmanac } from '../lib/almanac';
import { dayMap as buildDayMap, sortOccurrencesForDay } from '../lib/calendar-events';
import {
  isEqual,
  plusDays,
  toISODate,
  todayLocalDate,
  tryParseLocalDate,
  type LocalDate,
} from '../lib/local-date';
import { useReminderStore } from '../store/useReminderStore';
import styles from './AlmanacPage.module.css';

/** 顶栏标题：当前查看的公历日期，如「2026/10/22」。 */
function topBarDateText(date: LocalDate): string {
  return `${date.year}/${String(date.month).padStart(2, '0')}/${String(date.day).padStart(2, '0')}`;
}

/** 黄历详情页入口；日期来自 URL query，切日写回 query。 */
export default function AlmanacPage() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const reminders = useReminderStore((state) => state.reminders);
  const [today] = useState<LocalDate>(() => todayLocalDate());
  const [date, setDate] = useState<LocalDate>(() => tryParseLocalDate(searchParams.get('date')) ?? today);

  const almanac = useMemo(() => fullAlmanac(date), [date]);
  const dayInfo = useMemo(() => dayAlmanac(date, today), [date, today]);
  const previousDate = useMemo(() => plusDays(date, -1), [date]);
  const nextDate = useMemo(() => plusDays(date, 1), [date]);
  const previous = useMemo(() => ({ almanac: fullAlmanac(previousDate), dayInfo: dayAlmanac(previousDate, today) }), [previousDate, today]);
  const next = useMemo(() => ({ almanac: fullAlmanac(nextDate), dayInfo: dayAlmanac(nextDate, today) }), [nextDate, today]);

  const occurrences = useMemo(() => {
    const map = buildDayMap(reminders, date, date);
    return sortOccurrencesForDay(map.get(toISODate(date)) ?? []);
  }, [reminders, date]);

  const shiftDay = (direction: -1 | 1) => {
    const nextDateValue = plusDays(date, direction);
    setDate(nextDateValue);
    setSearchParams({ date: toISODate(nextDateValue) }, { replace: true });
  };

  const jumpTo = (target: LocalDate) => {
    if (isEqual(target, date)) return;
    setDate(target);
    setSearchParams({ date: toISODate(target) }, { replace: true });
  };

  const addReminder = () => {
    // 标题自动预填「10月22日 九月十三」，避免空白标题直接入库。
    const title = almanacReminderTitle(date, almanac);
    navigate(`/reminder/new?date=${toISODate(date)}&title=${encodeURIComponent(title)}`);
  };

  return (
    <div className={styles.page}>
      <div className={styles.content}>
        <header className={styles.topBar}>
          <IconButton label="返回日历" onClick={() => navigate(`/calendar?date=${toISODate(date)}`)}>
            <ArrowBackIcon />
          </IconButton>
          <label className={styles.dateTitle}>
            <span>{topBarDateText(date)}</span>
            <input
              className={styles.dateInput}
              type="date"
              aria-label="选择日期"
              value={toISODate(date)}
              onChange={(event) => {
                const picked = tryParseLocalDate(event.target.value);
                if (picked !== null) jumpTo(picked);
              }}
            />
          </label>
          <div className={styles.actions}>
            {!isEqual(date, today) && (
              <button type="button" className={styles.todayButton} aria-label="回到今天" onClick={() => jumpTo(today)}>
                今
              </button>
            )}
            <button type="button" className={styles.addButton} aria-label="添加提醒" onClick={addReminder}>
              <PlusIcon width={22} height={22} />
            </button>
          </div>
        </header>

        <AlmanacDateRail
          date={date}
          today={today}
          almanac={almanac}
          dayInfo={dayInfo}
          previous={previous}
          next={next}
          onShiftDay={shiftDay}
        />

        {/* 换日整组重建：气泡/展开态与旧日期绑定，切日后不得残留。 */}
        <AlmanacTabooCard
          key={`taboo-${toISODate(date)}`}
          recommends={almanac.recommends}
          avoids={almanac.avoids}
          onZejiClick={() => navigate('/zeji')}
        />

        <AlmanacInfoCard key={`info-${toISODate(date)}`} almanac={almanac} />

        <HourLuckCard
          key={`hour-${toISODate(date)}`}
          hours={almanac.hours}
          highlightIndex={isEqual(date, today) ? currentHourIndex(new Date().getHours()) : -1}
        />

        {occurrences.map((occurrence) => (
          <CalendarEventCard
            key={`${occurrence.item.id}_${occurrence.kind}`}
            occurrence={occurrence}
            today={today}
            onOpen={() => navigate(`/reminder/${occurrence.item.id}`)}
          />
        ))}

        <button type="button" className={styles.addEvent} onClick={addReminder}>
          <PlusIcon width={28} height={28} />
          <span>添加提醒</span>
        </button>

        <p className={styles.footer}>黄历数据来源：lunar-javascript 及传统择日典籍</p>
      </div>
    </div>
  );
}
