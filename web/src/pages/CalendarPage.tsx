/**
 * 日历视图页（对齐上游 `ui/calendar/CalendarScreen.kt`）。
 *
 * 结构：顶栏（「今」、添加）→ 月份切换行（左右箭头 + 日期选择）→ 月历网格 →
 * 农历详情卡 → 当日事件列表 → 「添加提醒」卡。节假日数据在进入页面时按授权同步，
 * 失败只在页内提示重试/忽略，不阻塞日历。
 *
 * 数据来源：提醒来自 zustand store；日历/节假日均为纯客户端能力，静态托管可用。
 */
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowBackIcon, ChevronLeftIcon, ChevronRightIcon, PlusIcon } from '../components/icons';
import { ConfirmDialog, IconButton } from '../components/ui';
import { MonthCalendar } from '../components/MonthCalendar';
import { CalendarDetailCard } from '../components/CalendarDetailCard';
import { CalendarEventCard } from '../components/CalendarEventCard';
import { dayMap as buildDayMap, sortOccurrencesForDay } from '../lib/calendar-events';
import {
  datePreservingDayOfMonth,
  yearMonthAdd,
  yearMonthFirstDay,
  yearMonthLastDay,
  yearMonthOf,
  type YearMonth,
} from '../lib/month-grid';
import {
  HOLIDAY_REPO_URL,
  isHolidayNetworkGranted,
  isHolidayPromptDone,
  loadHolidayFromDisk,
  markHolidayPromptDone,
  saveHolidayNetworkGranted,
  syncHolidaysIfNeeded,
} from '../lib/holiday';
import { isEqual, toISODate, todayLocalDate, tryParseLocalDate, type LocalDate } from '../lib/local-date';
import { useHolidayDays } from '../lib/useHolidayDays';
import { useReminderStore } from '../store/useReminderStore';
import styles from './CalendarPage.module.css';

function monthIndex(month: YearMonth): number {
  return month.year * 12 + month.month;
}

/** 日历视图页；负责选中日/显示月状态、事件窗口与节假日同步。 */
export default function CalendarPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const reminders = useReminderStore((state) => state.reminders);
  const holidays = useHolidayDays();

  // 今天只在首次渲染取一次，避免跨零点时整页事件重算。
  const [today] = useState<LocalDate>(() => todayLocalDate());
  // 从黄历页返回时带 `?date=`，首次进入按该日选中；非法/缺失回落到今天。
  const initialDate = tryParseLocalDate(searchParams.get('date')) ?? today;
  const [selectedDate, setSelectedDate] = useState<LocalDate>(initialDate);
  const [displayMonth, setDisplayMonth] = useState<YearMonth>(() => yearMonthOf(initialDate));
  const [collapsed, setCollapsed] = useState(false);
  const [syncFailed, setSyncFailed] = useState(false);
  const [alertDismissed, setAlertDismissed] = useState(false);
  const [promptOpen, setPromptOpen] = useState(() => !isHolidayPromptDone());

  const runSync = useCallback(async () => {
    const result = await syncHolidaysIfNeeded();
    if (!result.attempted) return;
    if (result.failed) {
      setSyncFailed(true);
      setAlertDismissed(false);
    } else {
      setSyncFailed(false);
    }
  }, []);

  useEffect(() => {
    loadHolidayFromDisk();
    // 进入日历页即检查同步；未授权时 syncHolidaysIfNeeded 内部会直接返回，不发请求。
    if (isHolidayNetworkGranted() === true) void runSync();
  }, [runSync]);

  // 桌面端不提供折叠（需求 3.4）：窗口跨回桌面断点时强制展开，避免窄屏折叠态残留。
  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const query = window.matchMedia('(min-width: 600px)');
    const apply = () => {
      if (query.matches) setCollapsed(false);
    };
    apply();
    query.addEventListener('change', apply);
    return () => query.removeEventListener('change', apply);
  }, []);

  // 事件窗口：显示月与选中日所在月的并集前后各扩一个月，
  // 保证滑到远离选中日的月份时，选中日的事件卡仍完整。
  const selectedMonth = useMemo(() => yearMonthOf(selectedDate), [selectedDate]);
  const dayMap = useMemo(() => {
    const first = monthIndex(displayMonth) <= monthIndex(selectedMonth) ? displayMonth : selectedMonth;
    const last = monthIndex(displayMonth) >= monthIndex(selectedMonth) ? displayMonth : selectedMonth;
    return buildDayMap(
      reminders,
      yearMonthFirstDay(yearMonthAdd(first, -1)),
      yearMonthLastDay(yearMonthAdd(last, 1)),
    );
  }, [reminders, displayMonth, selectedMonth]);

  const selectedOccurrences = useMemo(() => {
    const list = dayMap.get(toISODate(selectedDate)) ?? [];
    return sortOccurrencesForDay(list);
  }, [dayMap, selectedDate]);

  const handleDateSelected = (date: LocalDate) => {
    setSelectedDate(date);
    setDisplayMonth(yearMonthOf(date));
  };

  const handleMonthChange = (month: YearMonth) => {
    setDisplayMonth(month);
    if (yearMonthOf(selectedDate).year !== month.year || yearMonthOf(selectedDate).month !== month.month) {
      setSelectedDate(datePreservingDayOfMonth(month, selectedDate.day));
    }
  };

  const handleAdd = () => {
    // 预填所选日期：EditPage 读取 query 参数初始化草稿。
    navigate(`/reminder/new?date=${toISODate(selectedDate)}`);
  };

  return (
    <div className={styles.page}>
      <div className={styles.content}>
        <header className={styles.topBar}>
          <IconButton label="返回首页" onClick={() => navigate('/')}>
            <ArrowBackIcon />
          </IconButton>
          <h1 className={styles.title}>日历</h1>
          <div className={styles.actions}>
            <button
              type="button"
              className={styles.todayButton}
              aria-label="回到今天"
              aria-current={isEqual(selectedDate, today) ? 'date' : undefined}
              onClick={() => handleDateSelected(today)}
            >
              今
            </button>
            <button type="button" className={styles.addButton} aria-label="添加提醒" onClick={handleAdd}>
              <PlusIcon width={22} height={22} />
            </button>
          </div>
        </header>

        <div className={styles.monthSwitch}>
          <button
            type="button"
            className={styles.arrowButton}
            aria-label="上个月"
            onClick={() => handleMonthChange(yearMonthAdd(displayMonth, -1))}
          >
            <ChevronLeftIcon />
          </button>
          <label className={styles.monthTitle}>
            <span>{`${displayMonth.year}/${String(displayMonth.month).padStart(2, '0')}`}</span>
            <input
              className={styles.monthInput}
              type="date"
              aria-label="选择日期"
              value={toISODate(selectedDate)}
              onChange={(event) => {
                const next = tryParseLocalDate(event.target.value);
                if (next !== null) handleDateSelected(next);
              }}
            />
          </label>
          <button
            type="button"
            className={styles.arrowButton}
            aria-label="下个月"
            onClick={() => handleMonthChange(yearMonthAdd(displayMonth, 1))}
          >
            <ChevronRightIcon />
          </button>
        </div>

        {syncFailed && !alertDismissed && (
          <div className={styles.alert} role="status">
            <span className={styles.alertText}>节假日数据更新失败</span>
            <button type="button" className={styles.alertAction} onClick={() => void runSync()}>
              重试
            </button>
            <button type="button" className={styles.alertAction} onClick={() => setAlertDismissed(true)}>
              忽略
            </button>
          </div>
        )}

        <MonthCalendar
          displayMonth={displayMonth}
          today={today}
          selectedDate={selectedDate}
          dayMap={dayMap}
          holidays={holidays}
          collapsed={collapsed}
          onCollapseChange={setCollapsed}
          onDateSelected={handleDateSelected}
          onMonthChange={handleMonthChange}
        />

        <div className={styles.details}>
          <CalendarDetailCard
            date={selectedDate}
            today={today}
            holidays={holidays}
            onOpenAlmanac={() => navigate(`/almanac?date=${toISODate(selectedDate)}`)}
          />
          {selectedOccurrences.map((occurrence) => (
            <CalendarEventCard
              key={`${occurrence.item.id}_${toISODate(occurrence.calendarDate)}_${occurrence.kind}`}
              occurrence={occurrence}
              today={today}
              onOpen={() => navigate(`/reminder/${occurrence.item.id}`)}
            />
          ))}
          <button type="button" className={styles.addEvent} onClick={handleAdd}>
            <PlusIcon width={28} height={28} />
            <span>添加提醒</span>
          </button>
        </div>
      </div>

      <ConfirmDialog
        open={promptOpen}
        title="允许获取节假日数据？"
        message={`开启后将自动联网获取中国节假日数据，用于在日历上标记放假与补班。数据来源：${HOLIDAY_REPO_URL}`}
        confirmText="允许"
        cancelText="不允许"
        onConfirm={() => {
          saveHolidayNetworkGranted(true);
          markHolidayPromptDone();
          setPromptOpen(false);
          void runSync();
        }}
        onCancel={() => {
          saveHolidayNetworkGranted(false);
          markHolidayPromptDone();
          setPromptOpen(false);
        }}
      />
    </div>
  );
}
