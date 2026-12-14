/**
 * 月历网格与日期格副标签（对齐上游 `ui/calendar/MonthCalendar.kt`）。
 *
 * 纯函数、无 React 依赖，便于把上游 `MonthCalendarTest.kt` 的断言逐条搬到 TS。
 * 依赖按需载入的 lunar-javascript（`lib/lunar`），调用前必须保证 `ensureLunar()` 完成。
 *
 * 关键口径：
 * - 网格周日为首列，行数 = 覆盖当月全部日期的完整周数（通常 5/6 行，2 月可能 4 行）；
 * - 月历格同时保留「农历 / 节气 / 节日」三层，供 UI 分色显示；副标签保持旧优先级：
 *   交节节气 > 公历节日 > 农历节日 > 法定节假日连休区间 > 农历日；
 * - 法定节假日只在「区间首日且区间内没有节日本体日」时挂名，避免春节/清明重复显示。
 */
import type { HolidayDay, HolidayMap } from './holiday';
import {
  daysInMonth,
  isAfter,
  ld,
  plusDays,
  toISODate,
  weekdayIndex,
  type LocalDate,
} from './local-date';
import { jieQiOfDay, lunarDisplay, lunarFestivals, solarFestivals } from './lunar';

/** 月历格子副标签类型（决定颜色语义）。 */
export type DayCellLabelKind = 'TERM' | 'FESTIVAL' | 'HOLIDAY' | 'LUNAR';

/** 月历单格数据（纯函数预计算，避免逐帧调用日历库）。 */
export interface CalendarDayCell {
  date: LocalDate;
  inMonth: boolean;
  /** 农历单行文本：初一显示月名（含闰月），其余显示日名。 */
  lunarLabel: string;
  /** 当天交节节气名；非交节日为 null。 */
  term: string | null;
  /** 当天节日名（公历节日优先、农历节日次之）；无节日为 null。 */
  festival: string | null;
  /** 兼容旧详情卡/黄历的「优先级副标签」。 */
  subLabel: string;
  subKind: DayCellLabelKind;
  isWeekend: boolean;
  hasEvent: boolean;
  /** 右上角圆标：true=休（放假），false=班（调休补班），null=无节假日数据。 */
  holidayMark: boolean | null;
}

/** 年月（1-12 月）；与 Java `YearMonth` 对应。 */
export interface YearMonth {
  readonly year: number;
  readonly month: number;
}

/** 构造年月并规范化越界的 month（如 2026 年 13 月 → 2027 年 1 月）。 */
export function ym(year: number, month: number): YearMonth {
  // 允许 month 越界，统一折算到合法年月（与 YearMonth.of 的规范化结果一致）。
  const total = year * 12 + (month - 1);
  const normalizedYear = Math.floor(total / 12);
  const normalizedMonth = ((total % 12) + 12) % 12 + 1;
  return { year: normalizedYear, month: normalizedMonth };
}

/** 取日期所在的年月。 */
export function yearMonthOf(date: LocalDate): YearMonth {
  return { year: date.year, month: date.month };
}

/** 年月加减 amount 个月（自动跨年并规范化）。 */
export function yearMonthAdd(month: YearMonth, amount: number): YearMonth {
  return ym(month.year, month.month + amount);
}

/** 该月的天数（含闰年 2 月）。 */
export function yearMonthDays(month: YearMonth): number {
  return daysInMonth(month.year, month.month);
}

/** 该月第一天。 */
export function yearMonthFirstDay(month: YearMonth): LocalDate {
  return ld(month.year, month.month, 1);
}

/** 该月最后一天。 */
export function yearMonthLastDay(month: YearMonth): LocalDate {
  return ld(month.year, month.month, yearMonthDays(month));
}

/** 已下载联网节假日数据的年份集合（该年内法定节假日层完全联网优先）。 */
export function coveredYearsOf(holidays: HolidayMap): Set<number> {
  const years = new Set<number>();
  for (const key of holidays.keys()) years.add(Number(key.slice(0, 4)));
  return years;
}

/**
 * 节日本体层（交节节气 > 公历节日 > 农历节日）命中结果；普通日为 null。
 * 对应上游 `DayCellFormatter.intrinsicLabel`。
 */
export function intrinsicLabel(date: LocalDate): [string, DayCellLabelKind] | null {
  const term = jieQiOfDay(date);
  if (term !== '') return [term, 'TERM'];
  const solar = solarFestivals(date);
  if (solar.length > 0) return [solar[0]!, 'FESTIVAL'];
  const lunar = lunarFestivals(date);
  if (lunar.length > 0) return [lunar[0]!, 'FESTIVAL'];
  return null;
}

interface HolidayRun {
  start: LocalDate;
  end: LocalDate;
  name: string;
}

/**
 * 法定节假日「连休区间 → 副标签」锚定（对应上游 `HolidayRunLabels`）。
 *
 * 仅在年份已有联网数据时工作；未覆盖年份上游会回退 tyme4kt 离线口径，Web 端没有
 * 内置离线法定假日表，因此按「无数据」处理——节气/节日/农历层不受影响，只是不显示
 * 连休名称。联网数据下载后行为与上游一致。
 */
function legalHolidayOf(
  date: LocalDate,
  holidays: HolidayMap,
  coveredYears: Set<number>,
): { name: string; isOffDay: boolean } | null {
  if (!coveredYears.has(date.year)) return null;
  const day = holidays.get(toISODate(date));
  return day === undefined ? null : { name: day.name, isOffDay: day.isOffDay };
}

function runOf(date: LocalDate, holidays: HolidayMap, coveredYears: Set<number>): HolidayRun | null {
  const at = legalHolidayOf(date, holidays, coveredYears);
  if (at === null || !at.isOffDay) return null;
  let start = date;
  // 上限防止脏数据造成跨年死循环（正常连休远小于 400 天）。
  for (let guard = 0; guard < 400; guard += 1) {
    const prev = legalHolidayOf(plusDays(start, -1), holidays, coveredYears);
    if (prev === null || !prev.isOffDay || prev.name !== at.name) break;
    start = plusDays(start, -1);
  }
  let end = date;
  for (let guard = 0; guard < 400; guard += 1) {
    const next = legalHolidayOf(plusDays(end, 1), holidays, coveredYears);
    if (next === null || !next.isOffDay || next.name !== at.name) break;
    end = plusDays(end, 1);
  }
  return { start, end, name: at.name };
}

function containsIntrinsicDay(run: HolidayRun): boolean {
  let date = run.start;
  for (let guard = 0; guard < 400; guard += 1) {
    if (intrinsicLabel(date) !== null) return true;
    if (!isAfter(run.end, date)) break;
    date = plusDays(date, 1);
  }
  return false;
}

/**
 * 某日法定节假日层应显示的假日名；区间已含本体日、或本日不是区间首日时返回 null。
 * 对应上游 `HolidayRunLabels.labelOf`。
 */
export function holidayRunLabelOf(
  date: LocalDate,
  holidays: HolidayMap,
  coveredYears: Set<number> = coveredYearsOf(holidays),
): string | null {
  const run = runOf(date, holidays, coveredYears);
  if (run === null) return null;
  if (toISODate(date) !== toISODate(run.start)) return null;
  return containsIntrinsicDay(run) ? null : run.name;
}

/**
 * 日期格副标签（对应上游 `DayCellFormatter.subLabel`）。
 * `coveredYears` 可由调用方按网格预计算，避免逐日扫描年份。
 */
export function subLabel(
  date: LocalDate,
  holidays: HolidayMap = new Map<string, HolidayDay>(),
  coveredYears: Set<number> = coveredYearsOf(holidays),
): [string, DayCellLabelKind] {
  const intrinsic = intrinsicLabel(date);
  if (intrinsic !== null) return intrinsic;
  const holiday = holidayRunLabelOf(date, holidays, coveredYears);
  if (holiday !== null) return [holiday, 'HOLIDAY'];
  const display = lunarDisplay(date);
  if (display.day === 1) {
    return [display.monthLabel, 'LUNAR'];
  }
  return [display.dayLabel, 'LUNAR'];
}

/**
 * 单格聚合：一次取齐农历、节气、节日与旧副标签，避免同一日重复调用日历库。
 * `inMonth=false` 的补位格仍保留完整信息，只是 UI 降低不透明度。
 */
function buildDayCell(
  date: LocalDate,
  inMonth: boolean,
  dayMap: ReadonlyMap<string, unknown>,
  holidays: HolidayMap,
  coveredYears: Set<number>,
): CalendarDayCell {
  const display = lunarDisplay(date);
  const lunarLabel = display.day === 1 ? display.monthLabel : display.dayLabel;
  const rawTerm = jieQiOfDay(date);
  const term = rawTerm === '' ? null : rawTerm;
  const festival = solarFestivals(date)[0] ?? lunarFestivals(date)[0] ?? null;

  // 旧副标签优先级保持不变：节气 > 公历/农历节日 > 法定连休名 > 农历日。
  let label = lunarLabel;
  let kind: DayCellLabelKind = 'LUNAR';
  if (term !== null) {
    label = term;
    kind = 'TERM';
  } else if (festival !== null) {
    label = festival;
    kind = 'FESTIVAL';
  } else {
    const holiday = holidayRunLabelOf(date, holidays, coveredYears);
    if (holiday !== null) {
      label = holiday;
      kind = 'HOLIDAY';
    }
  }

  const holiday = holidays.get(toISODate(date));
  return {
    date,
    inMonth,
    lunarLabel,
    term,
    festival,
    subLabel: label,
    subKind: kind,
    isWeekend: weekdayIndex(date) === 0 || weekdayIndex(date) === 6,
    hasEvent: dayMap.has(toISODate(date)),
    holidayMark: holiday === undefined ? null : holiday.isOffDay,
  };
}

/**
 * 构建 month 的网格（周日首列、周六收尾，行数=覆盖当月所有日期的完整周数）。
 * 例：2026-09（1 日周二 / 30 日周三）→ 8/30(日)~10/3(六) 共 5 周；
 * 2026-10（31 日恰为周六）→ 9/27(日)~10/31(六) 共 5 周，不补次月日期。
 */
export function buildMonthCells(
  month: YearMonth,
  dayMap: ReadonlyMap<string, unknown> = new Map(),
  holidays: HolidayMap = new Map<string, HolidayDay>(),
): CalendarDayCell[] {
  const firstDay = yearMonthFirstDay(month);
  const lead = weekdayIndex(firstDay);
  const start = plusDays(firstDay, -lead);
  const totalCells = Math.ceil((lead + yearMonthDays(month)) / 7) * 7;
  const coveredYears = coveredYearsOf(holidays);
  const cells: CalendarDayCell[] = [];
  for (let index = 0; index < totalCells; index += 1) {
    const date = plusDays(start, index);
    cells.push(
      buildDayCell(
        date,
        date.year === month.year && date.month === month.month,
        dayMap,
        holidays,
        coveredYears,
      ),
    );
  }
  return cells;
}

/** 某日所在周的周日（折叠周条与横滑切周的统一起点）。 */
export function weekStartOf(date: LocalDate): LocalDate {
  return plusDays(date, -weekdayIndex(date));
}

/**
 * 构建以 weekStart（周日）开始的 7 天单周条。
 * 折叠态跨月时直接按连续 7 天取数，不依赖某个月的网格补位，切周不会跳日。
 */
export function buildWeekCells(
  weekStart: LocalDate,
  dayMap: ReadonlyMap<string, unknown> = new Map(),
  holidays: HolidayMap = new Map<string, HolidayDay>(),
): CalendarDayCell[] {
  const coveredYears = coveredYearsOf(holidays);
  const cells: CalendarDayCell[] = [];
  for (let index = 0; index < 7; index += 1) {
    const date = plusDays(weekStart, index);
    cells.push(buildDayCell(date, true, dayMap, holidays, coveredYears));
  }
  return cells;
}

/** 覆盖 month 全部日期的完整周数（5 或 6），与 buildMonthCells 行数口径一致。 */
export function weekCountFor(month: YearMonth): number {
  const lead = weekdayIndex(yearMonthFirstDay(month));
  return Math.ceil((lead + yearMonthDays(month)) / 7);
}

/** 选中日在当月网格中的周序号（周日首列，纯算术无需日历库）。 */
export function weekIndexFor(date: LocalDate): number {
  const month = yearMonthOf(date);
  const lead = weekdayIndex(yearMonthFirstDay(month));
  return Math.floor((lead + date.day - 1) / 7);
}

/**
 * 目标月保留「日」：把既定日号落到 month 的同号日期；
 * 超出该月天数时回落到月末（如 1/31 切到 2 月取 2/28，闰年 2 月取 2/29）。
 */
export function datePreservingDayOfMonth(month: YearMonth, dayOfMonth: number): LocalDate {
  const safeDay = Math.min(Math.max(dayOfMonth, 1), yearMonthDays(month));
  return ld(month.year, month.month, safeDay);
}

/**
 * 单周行高。72px 而非上游 56dp：月历格要同时容纳公历日、农历、节气、节日四层，
 * 且 12px 字号下限下三行副文本约占 39px，56px 会与事件圆点/休班徽标挤在一起。
 */
export const WEEK_ROW_HEIGHT_DP = 72;
/** 网格上下内边距（与 MonthCalendar.module.css 的 padding: 10px 8px 对齐）。 */
export const GRID_VERTICAL_PADDING_DP = 10;
/** 展开态最大高度（6 行 + 上下内边距），仅作上限参考，实际高度按当月周数取。 */
export const EXPANDED_GRID_HEIGHT_DP = WEEK_ROW_HEIGHT_DP * 6 + GRID_VERTICAL_PADDING_DP * 2;
/** 折叠态高度（单周行 + 上下内边距）。 */
export const COLLAPSED_GRID_HEIGHT_DP = WEEK_ROW_HEIGHT_DP + GRID_VERTICAL_PADDING_DP * 2;

/**
 * 按月实际周数计算网格高度：4/5/6 行分别取对应高度，避免 5 行月被固定 6 行高度
 * 摊出多余空白（需求 3.4）。行数先夹到 1~6，防止脏数据产生负高度。
 */
export function gridHeightForRows(rows: number): number {
  const safeRows = Math.min(6, Math.max(1, Math.trunc(rows)));
  return safeRows * WEEK_ROW_HEIGHT_DP + GRID_VERTICAL_PADDING_DP * 2;
}
