/**
 * 择吉详情页（对齐上游 `ui/calendar/ZejiDetailScreen.kt`）。
 *
 * 结构：标题「宜/忌·事件」→ 日期范围卡（起止日可点、只看周末、结果数）→ 白话解释 →
 * 命中日期卡片（日历卡口径，右下角添加按钮）。
 * 默认区间为今天起三个月；「添加提醒」标题预填成「宜·嫁娶」这类事项名。
 */
import { useMemo, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { ArrowBackIcon, PlusIcon } from '../components/icons';
import { IconButton, Toggle } from '../components/ui';
import { fullAlmanac } from '../lib/almanac-detail';
import { cardDateText, weekConstellationLine, weekdayCn } from '../lib/almanac';
import { lunarDisplay } from '../lib/lunar';
import { tabooExplanation } from '../lib/almanac-terms';
import { zejiDates } from '../lib/zeji';
import {
  compareLocalDate,
  daysBetween,
  plusMonths,
  toISODate,
  todayLocalDate,
  tryParseLocalDate,
  weekdayIndex,
  type LocalDate,
} from '../lib/local-date';
import styles from './ZejiDetailPage.module.css';

function formatNavDate(date: LocalDate): string {
  return `${date.year}/${date.month}/${date.day}`;
}

/** 择吉详情页入口；术语与宜/忌来自 URL 路径与 query。 */
export default function ZejiDetailPage() {
  const navigate = useNavigate();
  const { term: rawTerm } = useParams<{ term: string }>();
  const [searchParams] = useSearchParams();
  const term = decodeTerm(rawTerm);
  const recommended = searchParams.get('recommended') !== '0';
  const [today] = useState<LocalDate>(() => todayLocalDate());
  const [start, setStart] = useState<LocalDate>(today);
  const [end, setEnd] = useState<LocalDate>(() => plusMonths(today, 3));
  const [weekendOnly, setWeekendOnly] = useState(false);

  const allDates = useMemo(() => zejiDates(term, recommended, start, end), [term, recommended, start, end]);
  const dates = useMemo(
    () => (weekendOnly ? allDates.filter((date) => weekdayIndex(date) === 0 || weekdayIndex(date) === 6) : allDates),
    [allDates, weekendOnly],
  );
  const explanation = tabooExplanation(term);
  const title = `${recommended ? '宜' : '忌'} · ${term}`;

  const pickStart = (value: string) => {
    const picked = tryParseLocalDate(value);
    if (picked === null) return;
    setStart(picked);
    if (compareLocalDate(end, picked) < 0) setEnd(plusMonths(picked, 3));
  };
  const pickEnd = (value: string) => {
    const picked = tryParseLocalDate(value);
    if (picked === null) return;
    if (compareLocalDate(picked, start) < 0) setStart(picked);
    setEnd(picked);
  };

  return (
    <div className={styles.page}>
      <div className={styles.content}>
        <header className={styles.topBar}>
          <IconButton label="返回择日" onClick={() => navigate('/zeji')}>
            <ArrowBackIcon />
          </IconButton>
          <h1 className={styles.title}>{title}</h1>
        </header>

        <section className={styles.rangeCard} aria-label="日期范围">
          <span className={styles.rangeLabel}>日期范围</span>
          <div className={styles.rangeRow}>
            <label className={styles.endpoint}>
              <span className={styles.endpointLabel}>开始</span>
              <span className={styles.endpointDate}>{formatNavDate(start)}</span>
              <span className={styles.endpointMeta}>{`${weekdayCn(start)} · ${lunarText(start)}`}</span>
              <input
                className={styles.endpointInput}
                type="date"
                aria-label="开始日期"
                value={toISODate(start)}
                onChange={(event) => pickStart(event.target.value)}
              />
            </label>
            <span className={styles.arrow} aria-hidden="true">
              →
            </span>
            <label className={styles.endpoint}>
              <span className={styles.endpointLabel}>结束</span>
              <span className={styles.endpointDate}>{formatNavDate(end)}</span>
              <span className={styles.endpointMeta}>{`${weekdayCn(end)} · ${lunarText(end)}`}</span>
              <input
                className={styles.endpointInput}
                type="date"
                aria-label="结束日期"
                value={toISODate(end)}
                onChange={(event) => pickEnd(event.target.value)}
              />
            </label>
          </div>
          <div className={styles.rangeDivider} />
          <div className={styles.filterRow}>
            <Toggle checked={weekendOnly} onChange={setWeekendOnly} label="只看周末" />
            <span className={styles.filterLabel}>只看周末</span>
            <span className={styles.resultCount}>
              {`共 ${dates.length} 个${weekendOnly ? '周末' : ''}${recommended ? '吉日' : '忌日'}`}
            </span>
          </div>
        </section>

        {explanation !== null && (
          <section className={styles.explainCard}>
            <h2 className={styles.explainTitle}>{term}</h2>
            <p className={styles.explainText}>{explanation}</p>
          </section>
        )}

        {dates.length === 0 ? (
          <p className={styles.empty}>该区间内没有符合条件的日期，可放宽日期范围再试</p>
        ) : (
          <ul className={styles.dateList}>
            {dates.map((date) => (
              <li key={toISODate(date)}>
                <ZejiDateCard
                  date={date}
                  today={today}
                  onAdd={() =>
                    navigate(
                      `/reminder/new?date=${toISODate(date)}&title=${encodeURIComponent(title)}`,
                    )
                  }
                />
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

/** URL 段解码；非法转义（如孤立的 %）退回原始文本，避免整页崩溃。 */
function decodeTerm(raw: string | undefined): string {
  if (raw === undefined) return '';
  try {
    return decodeURIComponent(raw);
  } catch {
    return raw;
  }
}

function lunarText(date: LocalDate): string {
  const display = lunarDisplay(date);
  return `${display.monthLabel}${display.dayLabel}`;
}

function ZejiDateCard({ date, today, onAdd }: { date: LocalDate; today: LocalDate; onAdd: () => void }) {
  const almanac = useMemo(() => fullAlmanac(date), [date]);
  const distance = daysBetween(today, date);
  const distanceText = distance === 0 ? '' : distance > 0 ? ` · ${distance}天后` : ` · ${-distance}天前`;

  return (
    <div className={styles.dateCard}>
      <div className={styles.dayBadge}>
        <span className={styles.dayNumber}>{date.day}</span>
        <span className={styles.dayMonth}>{`${date.month}月`}</span>
      </div>
      <div className={styles.dateMain}>
        <p className={styles.dateTitle}>{`${almanac.ganzhiLine.split(' ')[0] ?? ''} · ${almanac.lunarMonthName}${almanac.lunarDayName}`}</p>
        <p className={styles.dateMeta}>{`${weekdayCn(date)} · ${cardDateText(date)}`}</p>
        <p className={styles.dateSub}>{`${weekConstellationLine(date)}${distanceText}`}</p>
      </div>
      <button type="button" className={styles.addButton} aria-label="添加提醒" onClick={onAdd}>
        <PlusIcon width={20} height={20} />
      </button>
    </div>
  );
}
