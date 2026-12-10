/**
 * 中国节假日数据（对齐上游 `util/HolidayManager.kt`）。
 *
 * 数据源：NateScarlet/holiday-cn 的年度 JSON（`{ year, days: [{name,date,isOffDay}] }`）。
 * 上游按年缓存到 `filesDir/holidays/{year}.json`；Web 端是纯静态应用，改为缓存到
 * localStorage（`reminderweb:holiday:year:{year}`，原样保存源 JSON），并保留同样的
 * 三源回退、失败不计入缓存、空文件每日限次等行为。
 *
 * 不变量：
 * - 只有用户明确授权联网后才发起请求；拒绝或未授权时同步函数直接返回 attempted=false。
 * - 网络失败只返回 `failed=true`，不抛异常、不阻塞日历渲染（调用方可重试或忽略）。
 * - 内存映射以 ISO 日期字符串为键（Web 端不需要 LocalDate 对象键）。
 */
import { isAfter, isBefore, toISODate, todayLocalDate, type LocalDate } from './local-date';

/** 单个节假日条目；`isOffDay=true` 为休（放假），false 为班（调休补班）。 */
export interface HolidayDay {
  name: string;
  date: string; // YYYY-MM-DD
  isOffDay: boolean;
}

/** 日期 → 节假日条目。键为 `YYYY-MM-DD`。 */
export type HolidayMap = ReadonlyMap<string, HolidayDay>;

/** 一次同步的结果，字段语义对齐上游 `HolidaySyncResult`。 */
export interface HolidaySyncResult {
  /** 是否真的发起过网络请求（未授权 / 被预检跳过时为 false）。 */
  attempted: boolean;
  /** 有新增条目的年份（升序）。 */
  updatedYears: number[];
  /** 是否有年份的下载源全部失败。 */
  failed: boolean;
}

/** 数据源仓库地址（权限弹窗展示用）。 */
export const HOLIDAY_REPO_URL = 'https://github.com/NateScarlet/holiday-cn';

/** 本地无数据时的回溯起始年（与上游一致）。 */
const MIN_BACKFILL_YEAR = 2020;

/** 目标年文件存在但 days 为空时，每天最多重复下载次数（对齐上游）。 */
const MAX_EMPTY_ATTEMPTS_PER_DAY = 3;

/** 单次请求超时（毫秒）；对齐上游 15s readTimeout，避免源站无响应时同步悬挂。 */
const REQUEST_TIMEOUT_MS = 15_000;

/** 三个 CDN 源按优先级依次尝试；`%d` 替换为年份。 */
const YEAR_URL_TEMPLATES = [
  'https://gh-proxy.com/https://raw.githubusercontent.com/NateScarlet/holiday-cn/master/%d.json',
  'https://cdn.jsdelivr.net/gh/NateScarlet/holiday-cn@master/%d.json',
  'https://raw.githubusercontent.com/NateScarlet/holiday-cn/master/%d.json',
] as const;

const STORAGE_ROOT = 'reminderweb:holiday';
const GRANTED_KEY = `${STORAGE_ROOT}:networkGranted`;
const PROMPT_DONE_KEY = `${STORAGE_ROOT}:promptDone`;
const TRIGGERED_KEY = `${STORAGE_ROOT}:triggered`;
const EMPTY_ATTEMPTS_KEY = `${STORAGE_ROOT}:emptyAttempts`;
const YEAR_KEY_PREFIX = `${STORAGE_ROOT}:year:`;

const EMPTY_HOLIDAYS: HolidayMap = new Map<string, HolidayDay>();

let holidayDays: HolidayMap = EMPTY_HOLIDAYS;
const listeners = new Set<() => void>();

function notify(): void {
  for (const listener of listeners) listener();
}

/** 订阅内存映射变化；供 `useSyncExternalStore` 使用。 */
export function subscribeHoliday(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/**
 * 当前内存中的节假日映射。
 * 引用只在数据真正变化时替换，保证 `useSyncExternalStore` 的快照稳定。
 */
export function getHolidayDays(): HolidayMap {
  return holidayDays;
}

/** 读取浏览器 localStorage；SSR / 隐私模式等不可用时返回 null（绝不抛错）。 */
export function getHolidayStorage(): Storage | null {
  try {
    if (typeof window === 'undefined' || window.localStorage === undefined) return null;
    return window.localStorage;
  } catch {
    return null;
  }
}

function readString(storage: Storage | null, key: string): string | null {
  if (storage === null) return null;
  try {
    return storage.getItem(key);
  } catch {
    return null;
  }
}

function writeString(storage: Storage | null, key: string, value: string): void {
  if (storage === null) return;
  try {
    storage.setItem(key, value);
  } catch {
    // 容量不足 / 隐私模式：只影响缓存，不影响本次会话内存数据。
  }
}

function removeString(storage: Storage | null, key: string): void {
  if (storage === null) return;
  try {
    storage.removeItem(key);
  } catch {
    // 同上：缓存删除失败不阻塞调用方。
  }
}

function listKeys(storage: Storage | null): string[] {
  if (storage === null) return [];
  const keys: string[] = [];
  try {
    for (let index = 0; index < storage.length; index += 1) {
      const key = storage.key(index);
      if (key !== null) keys.push(key);
    }
  } catch {
    return [];
  }
  return keys;
}

/** 是否已征得联网授权；未写入过返回 null。 */
export function isHolidayNetworkGranted(storage: Storage | null = getHolidayStorage()): boolean | null {
  const raw = readString(storage, GRANTED_KEY);
  if (raw === 'true') return true;
  if (raw === 'false') return false;
  return null;
}

/** 权限弹窗是否已处理过（同意或拒绝均算）。 */
export function isHolidayPromptDone(storage: Storage | null = getHolidayStorage()): boolean {
  return readString(storage, PROMPT_DONE_KEY) === 'true';
}

/** 记录联网授权；撤销授权时清空全部缓存（对齐上游 `clearAll`）。 */
export function saveHolidayNetworkGranted(
  granted: boolean,
  storage: Storage | null = getHolidayStorage(),
): void {
  writeString(storage, GRANTED_KEY, granted ? 'true' : 'false');
  if (!granted) clearAllHolidays(storage);
}

/** 记录权限弹窗已处理，避免每次进入日历都弹。 */
export function markHolidayPromptDone(storage: Storage | null = getHolidayStorage()): void {
  writeString(storage, PROMPT_DONE_KEY, 'true');
}

/**
 * 解析年度 JSON。解析失败返回 null；`days` 缺失按空数组。
 * 单条日期非法时丢弃该条（与上游 `runCatching { LocalDate.parse }` 一致）。
 */
export function parseHolidayYear(raw: string): { year: number; days: HolidayDay[] } | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) return null;
  const record = parsed as Record<string, unknown>;
  const rawDays = Array.isArray(record.days) ? record.days : [];
  const days: HolidayDay[] = [];
  for (const entry of rawDays) {
    if (typeof entry !== 'object' || entry === null || Array.isArray(entry)) continue;
    const day = entry as Record<string, unknown>;
    const date = typeof day.date === 'string' ? day.date : '';
    const name = typeof day.name === 'string' ? day.name : '';
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || name === '') continue;
    const year = Number(date.slice(0, 4));
    if (!Number.isInteger(year)) continue;
    days.push({ name, date, isOffDay: day.isOffDay === true });
  }
  const declaredYear = typeof record.year === 'number' && Number.isInteger(record.year) ? record.year : 0;
  const year = declaredYear > 0 ? declaredYear : Number(days[0]?.date.slice(0, 4) ?? 0);
  return { year, days };
}

/**
 * 从 localStorage 重建内存映射（幂等；每次调用都按磁盘现状重建）。
 * 供 UI 离线渲染，不发任何网络请求。
 */
export function loadHolidayFromDisk(storage: Storage | null = getHolidayStorage()): HolidayMap {
  const next = new Map<string, HolidayDay>();
  for (const key of listKeys(storage)) {
    if (!key.startsWith(YEAR_KEY_PREFIX)) continue;
    const raw = readString(storage, key);
    if (raw === null) continue;
    const dto = parseHolidayYear(raw);
    if (dto === null) continue;
    for (const day of dto.days) next.set(day.date, day);
  }
  holidayDays = next;
  notify();
  return holidayDays;
}

/**
 * 清空已下载的年度数据与内存映射（撤销授权时调用）。
 * 只删 `year:` 缓存：授权标记、弹窗标记、触发键与空尝试计数保持不动，
 * 与上游 `clearAll` 只删 `holidays/` 目录、不动 SharedPreferences 的语义一致。
 */
export function clearAllHolidays(storage: Storage | null = getHolidayStorage()): void {
  for (const key of listKeys(storage)) {
    if (key.startsWith(YEAR_KEY_PREFIX)) removeString(storage, key);
  }
  holidayDays = EMPTY_HOLIDAYS;
  notify();
}

interface YearFetchFetched {
  kind: 'fetched';
  raw: string;
  dto: { year: number; days: HolidayDay[] };
}
interface YearFetchEmpty {
  kind: 'empty';
}
interface YearFetchFailed {
  kind: 'failed';
}
type YearFetchResult = YearFetchFetched | YearFetchEmpty | YearFetchFailed;

function readJsonRecord(storage: Storage | null, key: string): Record<string, unknown> {
  const raw = readString(storage, key);
  if (raw === null) return {};
  try {
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>;
    }
  } catch {
    // 脏数据按空处理，后续写入会覆盖。
  }
  return {};
}

function emptyAttemptsOf(storage: Storage | null, year: number, today: LocalDate): number {
  const record = readJsonRecord(storage, EMPTY_ATTEMPTS_KEY);
  const value = record[`${year}@${toISODate(today)}`];
  return typeof value === 'number' && Number.isFinite(value) ? value : 0;
}

function increaseEmptyAttempts(storage: Storage | null, year: number, today: LocalDate): void {
  const record = readJsonRecord(storage, EMPTY_ATTEMPTS_KEY);
  const key = `${year}@${toISODate(today)}`;
  const current = typeof record[key] === 'number' ? record[key] : 0;
  record[key] = current + 1;
  writeString(storage, EMPTY_ATTEMPTS_KEY, JSON.stringify(record));
}

function triggeredKeysOf(storage: Storage | null): Set<string> {
  const record = readJsonRecord(storage, TRIGGERED_KEY);
  return new Set(Object.keys(record).filter((key) => record[key] === true));
}

function markTriggered(storage: Storage | null, key: string): void {
  const record = readJsonRecord(storage, TRIGGERED_KEY);
  record[key] = true;
  writeString(storage, TRIGGERED_KEY, JSON.stringify(record));
}

/** 依次尝试三源；任一源返回可解析但 days 为空 → 继续试其余源。 */
async function fetchYear(year: number, fetchImpl: typeof fetch): Promise<YearFetchResult> {
  let sawEmpty = false;
  for (const template of YEAR_URL_TEMPLATES) {
    const url = template.replace('%d', String(year));
    let text: string;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
    try {
      const response = await fetchImpl(url, { signal: controller.signal });
      if (!response.ok) continue;
      text = await response.text();
    } catch {
      continue;
    } finally {
      clearTimeout(timer);
    }
    const dto = parseHolidayYear(text);
    if (dto === null) continue;
    if (dto.days.length === 0) {
      sawEmpty = true;
      continue;
    }
    return { kind: 'fetched', raw: text, dto };
  }
  return sawEmpty ? { kind: 'empty' } : { kind: 'failed' };
}

/**
 * 年度数据落盘 + 合入内存映射（整年替换，避免旧条目残留）。
 * 返回新增条数（远端日期中本地原先不存在的部分）。
 */
function applyYearDto(
  storage: Storage | null,
  target: Map<string, HolidayDay>,
  dto: { year: number; days: HolidayDay[] },
  raw: string,
): number {
  const dates = dto.days.map((day) => day.date);
  const newEntryCount = dates.filter((date) => !target.has(date)).length;
  const yearValue = dto.year > 0 ? dto.year : Number(dates[0]?.slice(0, 4) ?? 0);
  for (const key of target.keys()) {
    if (Number(key.slice(0, 4)) === yearValue) target.delete(key);
  }
  for (const day of dto.days) target.set(day.date, day);
  writeString(storage, `${YEAR_KEY_PREFIX}${yearValue}`, raw);
  return newEntryCount;
}

/** 下载单年；返回新增条数（0=空/相同），null=网络失败。 */
async function downloadYear(
  storage: Storage | null,
  year: number,
  today: LocalDate,
  target: Map<string, HolidayDay>,
  fetchImpl: typeof fetch,
): Promise<number | null> {
  if (emptyAttemptsOf(storage, year, today) >= MAX_EMPTY_ATTEMPTS_PER_DAY) return 0;
  const result = await fetchYear(year, fetchImpl);
  if (result.kind === 'failed') return null;
  if (result.kind === 'empty') {
    increaseEmptyAttempts(storage, year, today);
    return 0;
  }
  // 代理/CDN 异常返回邻年文件时不落错缓存，按失败处理。
  if (result.dto.year !== year && result.dto.year > 0) return null;
  return applyYearDto(storage, target, result.dto, result.raw);
}

export interface HolidaySyncOptions {
  /** 注入「今天」，测试用；缺省读系统时钟。 */
  now?: LocalDate;
  /** 注入 fetch，测试用。 */
  fetchImpl?: typeof fetch;
  /** 注入存储，测试用。 */
  storage?: Storage | null;
}

/**
 * 按触发时机同步（进入日历页时调用），规则与上游 `syncIfNeeded` 一致：
 * ① 本地完全无数据 → 回溯下载 2020 至今全部年份；
 * ② 有数据但缺当年 → 补下当年；
 * ③ 每年 1/1、11/15、12/15 → 拉取（下一）当年数据，成功后记录触发键防同日重复。
 * 未授权联网时绝不发起请求。
 */
export async function syncHolidaysIfNeeded(options: HolidaySyncOptions = {}): Promise<HolidaySyncResult> {
  const storage = options.storage === undefined ? getHolidayStorage() : options.storage;
  const fetchImpl = options.fetchImpl ?? fetch;
  if (isHolidayNetworkGranted(storage) !== true) {
    return { attempted: false, updatedYears: [], failed: false };
  }

  loadHolidayFromDisk(storage);
  const today = options.now ?? todayLocalDate();
  const year = today.year;
  const triggeredKeys = triggeredKeysOf(storage);
  const current = new Map(holidayDays);
  const updatedYears: number[] = [];
  let failed = false;
  let changed = false;

  if (current.size === 0) {
    for (let backfill = MIN_BACKFILL_YEAR; backfill <= year; backfill += 1) {
      const added = await downloadYear(storage, backfill, today, current, fetchImpl);
      if (added === null) failed = true;
      else {
        if (added > 0) updatedYears.push(backfill);
        changed = true;
      }
    }
  } else if (![...current.keys()].some((key) => Number(key.slice(0, 4)) === year)) {
    const added = await downloadYear(storage, year, today, current, fetchImpl);
    if (added === null) failed = true;
    else {
      if (added > 0) updatedYears.push(year);
      changed = true;
    }
  }

  const trigger: { key: string; target: number } | null =
    today.month === 1 && today.day === 1
      ? { key: `${year}@01-01`, target: year }
      : today.month === 11 && today.day === 15
        ? { key: `${year + 1}@11-15`, target: year + 1 }
        : today.month === 12 && today.day === 15
          ? { key: `${year + 1}@12-15`, target: year + 1 }
          : null;
  if (trigger !== null && !triggeredKeys.has(trigger.key)) {
    const added = await downloadYear(storage, trigger.target, today, current, fetchImpl);
    if (added === null) failed = true;
    else {
      if (added > 0) updatedYears.push(trigger.target);
      changed = true;
      // 只有成功拿到有效数据才记触发键；空数据视为「该年未下载」，次日仍可再试。
      markTriggered(storage, trigger.key);
    }
  }

  if (changed) {
    holidayDays = current;
    notify();
  }
  return {
    attempted: true,
    updatedYears: [...new Set(updatedYears)].sort((a, b) => a - b),
    failed,
  };
}

/** 判断 date 是否落在 [from, to] 内（供测试与调用方复用，避免重复实现）。 */
export function holidayDateInRange(date: LocalDate, from: LocalDate, to: LocalDate): boolean {
  return !isBefore(date, from) && !isAfter(date, to);
}

/** 取某年的节假日条目（按日期升序）；无数据返回空数组。 */
export function holidayDaysOfYear(days: HolidayMap, year: number): HolidayDay[] {
  const result: HolidayDay[] = [];
  for (const day of days.values()) {
    if (Number(day.date.slice(0, 4)) === year) result.push(day);
  }
  return result.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
}
