/**
 * lunar-javascript（6tail，与安卓端 tyme4kt 同源生态）的最小封装。
 *
 * 农历数据表体积较大（约 300KB），为把首屏 gzip 压回 §9 的 200KB 目标，
 * 这里改为**按需加载**：模块自身不静态引入 lunar-javascript，而是由
 * `ensureLunar()` 在真正需要农历计算时动态 import。调用方在触发计算前
 * 需保证 `isLunarReady()` 为真（界面用 `LunarGate` / `useLunarReady` 兜底）。
 *
 * 农历月用负数表示闰月（与 lunar-javascript / tyme 一致）：
 * 例如 2023 年闰二月 → month = -2。
 */
import type * as LunarJs from 'lunar-javascript';
import { daysBetween, ld, toISODate, type LocalDate } from './local-date';

type LunarModule = typeof LunarJs;

let lunarModule: LunarModule | null = null;
let loadingPromise: Promise<void> | null = null;
const readyListeners = new Set<() => void>();

/** 农历模块是否已载入（已可同步调用下方函数）。 */
export function isLunarReady(): boolean {
  return lunarModule !== null;
}

/** 动态载入 lunar-javascript；重复调用返回同一个 Promise。 */
export function ensureLunar(): Promise<void> {
  if (lunarModule !== null) return Promise.resolve();
  if (loadingPromise === null) {
    loadingPromise = import('lunar-javascript').then((mod) => {
      lunarModule = mod;
      for (const listener of readyListeners) listener();
    });
  }
  return loadingPromise;
}

/** 订阅农历模块载入完成事件（供 useSyncExternalStore 使用）。 */
export function subscribeLunar(listener: () => void): () => void {
  readyListeners.add(listener);
  return () => {
    readyListeners.delete(listener);
  };
}

function lj(): LunarModule {
  if (lunarModule === null) {
    throw new Error('农历模块尚未载入，请先 await ensureLunar()');
  }
  return lunarModule;
}

export interface LunarDate {
  readonly year: number;
  readonly month: number; // 负数表示闰月
  readonly day: number;
}

export function solarToLunar(date: LocalDate): LunarDate {
  const lunar = lj().Solar.fromYmd(date.year, date.month, date.day).getLunar();
  return { year: lunar.getYear(), month: lunar.getMonth(), day: lunar.getDay() };
}

export function lunarToSolar(value: LunarDate): LocalDate {
  const solar = lj().Lunar.fromYmd(value.year, value.month, value.day).getSolar();
  return ld(solar.getYear(), solar.getMonth(), solar.getDay());
}

/** 目标农历月是否在给定年份存在（用于闰月「无闰过前」逻辑）。 */
export function lunarMonthExists(year: number, month: number): boolean {
  try {
    lj().LunarMonth.fromYm(year, month);
    return true;
  } catch {
    return false;
  }
}

/** 农历日是否存在（日号超出该月天数时返回 false）。 */
export function lunarDayExists(year: number, month: number, day: number): boolean {
  try {
    lj().Lunar.fromYmd(year, month, day);
    return true;
  } catch {
    return false;
  }
}

/** 农历月前进 amount 个月（可能跨越闰月），返回 {year, month}。 */
export function nextLunarMonth(year: number, month: number, amount: number): { year: number; month: number } {
  const next = lj().LunarMonth.fromYm(year, month).next(amount);
  return { year: next.getYear(), month: next.getMonth() };
}

export function lunarYearGanZhi(year: number): string {
  // 以该农历年正月初一为代表日取干支纪年。
  return lj().Lunar.fromYmd(year, 1, 1).getYearInGanZhi();
}

export function lunarYearChinese(year: number): string {
  return lj().Lunar.fromYmd(year, 1, 1).getYearInChinese();
}

/** 农历月名（已做「冬月 / 腊月 / 闰冬月 / 闰腊月」映射），如「七月」「闰二月」「冬月」。 */
export function lunarMonthLabel(lunarYear: number, month: number): string {
  const raw = `${lj().Lunar.fromYmd(lunarYear, month, 1).getMonthInChinese()}月`;
  return mapMonthLabel(raw);
}

function mapMonthLabel(raw: string): string {
  switch (raw) {
    case '十一月':
      return '冬月';
    case '十二月':
      return '腊月';
    case '闰十一月':
      return '闰冬月';
    case '闰十二月':
      return '闰腊月';
    default:
      return raw;
  }
}

export function lunarDayLabel(year: number, month: number, day: number): string {
  return lj().Lunar.fromYmd(year, month, day).getDayInChinese();
}

export interface LunarDisplay {
  year: number;
  month: number;
  day: number;
  ganZhi: string;
  yearChinese: string;
  monthLabel: string;
  dayLabel: string;
}

/** 一次取齐某个公历日对应的农历展示字段（干支纪年、月名、日名）。 */
export function lunarDisplay(date: LocalDate): LunarDisplay {
  const lunar = lj().Solar.fromYmd(date.year, date.month, date.day).getLunar();
  return {
    year: lunar.getYear(),
    month: lunar.getMonth(),
    day: lunar.getDay(),
    ganZhi: lunar.getYearInGanZhi(),
    yearChinese: lunar.getYearInChinese(),
    monthLabel: mapMonthLabel(`${lunar.getMonthInChinese()}月`),
    dayLabel: lunar.getDayInChinese(),
  };
}

/*
 * 以下查询对齐上游 tyme4kt 的 `SolarDay` / `LunarDay` 能力：
 * - `jieQiOfDay` 等价 `solar.getTerm()` 的交节当天判定（tyme 返回「所在节气」，
 *   MonthCalendar 用 `term.getSolarDay() == solar` 过滤，这里 lunar-javascript
 *   的 `getJieQi()` 只在交节当天返回名称，语义一致）；
 * - `solarFestivals` / `lunarFestivals` 对应 `solar.getFestival()` /
 *   `lunarDay.getFestival()`，lunar-javascript 以数组返回，调用方取首个；
 * - `dayYiJi` 对应 `SixtyCycleDay.getRecommends()/getAvoids()`；
 * - `ganZhiTriple` 对应年/月/日三柱与生肖（立春分界由库内部保证）。
 * 这些函数都要求 `isLunarReady()` 为真，调用方由 `LunarGate` 兜底。
 */

/** 当天交节名（如「立冬」）；非交节日为空字符串。 */
export function jieQiOfDay(date: LocalDate): string {
  return lj().Solar.fromYmd(date.year, date.month, date.day).getLunar().getJieQi();
}

/** 公历节日列表；无节日为空数组。 */
export function solarFestivals(date: LocalDate): string[] {
  return lj().Solar.fromYmd(date.year, date.month, date.day).getFestivals();
}

/** 农历节日列表；无节日为空数组。 */
export function lunarFestivals(date: LocalDate): string[] {
  return lj().Solar.fromYmd(date.year, date.month, date.day).getLunar().getFestivals();
}

/** 黄历宜忌：返回 [宜, 忌] 两组词。 */
export function dayYiJi(date: LocalDate): [string[], string[]] {
  const lunar = lj().Solar.fromYmd(date.year, date.month, date.day).getLunar();
  return [lunar.getDayYi(), lunar.getDayJi()];
}

/** 年/月/日干支与生肖（年柱按立春分界，供日历详情卡「干支三柱」行使用）。 */
export function ganZhiTriple(date: LocalDate): { year: string; month: string; day: string; zodiac: string } {
  const lunar = lj().Solar.fromYmd(date.year, date.month, date.day).getLunar();
  return {
    year: lunar.getYearInGanZhi(),
    month: lunar.getMonthInGanZhi(),
    day: lunar.getDayInGanZhi(),
    zodiac: lunar.getYearShengXiao(),
  };
}

/** 单个时辰的原始黄历字段（黄历详情页「十二时辰吉凶」用）。 */
export interface RawHourAlmanac {
  /** 时干支，如「甲子」。 */
  ganZhi: string;
  /** 地支索引 0=子 … 11=亥。 */
  branchIndex: number;
  /** 时值神，如「青龙」。 */
  tianShen: string;
  /** 是否黄道吉时。 */
  lucky: boolean;
  /** 该时辰宜事；空列表统一为 ["无"]。 */
  yi: string[];
  /** 该时辰忌事；空列表统一为 ["无"]。 */
  ji: string[];
}

/**
 * 某日黄历详情页所需的原始字段（仅做语言层映射，不解民俗、不排版）。
 *
 * 与上游 `AlmanacData.fullAlmanac` 的取数边界一致：值神、星宿、建除、纳音、彭祖、
 * 胎神、冲煞、宜忌、吉神凶煞全部来自历法库；五方位神与时辰吉凶的差异处理在
 * `almanac-detail.ts` 完成。`getTimes()` 返回 13 项（末尾是次日早子时），这里只取前 12 项。
 */
export interface RawDayAlmanac {
  yearGanZhi: string;
  monthGanZhi: string;
  dayGanZhi: string;
  /** 农历月名（已映射冬月/腊月），如「九月」。 */
  lunarMonthName: string;
  /** 农历日名，如「十三」。 */
  lunarDayName: string;
  /** 日宜；空列表统一为 ["无"]。 */
  yi: string[];
  /** 日忌；空列表统一为 ["无"]。 */
  ji: string[];
  /** 吉神宜趋；占位「无」已剔除。 */
  jiShen: string[];
  /** 凶煞宜忌；占位「无」已剔除。 */
  xiongSha: string[];
  naYin: string;
  zhiXing: string;
  xiu: string;
  xiuLuck: string;
  tianShen: string;
  tianShenType: string;
  pengZuGan: string;
  pengZuZhi: string;
  tai: string;
  /** 冲的生肖（不含「冲」字）。 */
  chongShengXiao: string;
  /** 煞方（不含「煞」字）。 */
  sha: string;
  /** 前 12 个时辰（子…亥）。 */
  hours: RawHourAlmanac[];
}

/**
 * 空宜忌列表统一显示为「无」。
 *
 * 上游 tyme4kt 对个别日子返回空数组，而安卓页在空列表时直接不渲染该行；本 Web 端
 * 按任务口径统一成「无」，保证 118/120 一致之外的 2 天也有一致文案。
 */
function withNoneFallback(terms: string[]): string[] {
  return terms.length === 0 ? ['无'] : terms;
}

/** 取某日黄历全部原始字段；需要 `isLunarReady()` 为真。 */
export function rawDayAlmanac(date: LocalDate): RawDayAlmanac {
  const lunar = lj().Solar.fromYmd(date.year, date.month, date.day).getLunar();
  const times = lunar.getTimes().slice(0, 12);
  return {
    yearGanZhi: lunar.getYearInGanZhi(),
    monthGanZhi: lunar.getMonthInGanZhi(),
    dayGanZhi: lunar.getDayInGanZhi(),
    lunarMonthName: mapMonthLabel(`${lunar.getMonthInChinese()}月`),
    lunarDayName: lunar.getDayInChinese(),
    yi: withNoneFallback(lunar.getDayYi()),
    ji: withNoneFallback(lunar.getDayJi()),
    // 库在无吉神/无凶煞时返回占位「无」，与空列表同义；界面用空列表显示「—」。
    jiShen: lunar.getDayJiShen().filter((name) => name !== '无'),
    xiongSha: lunar.getDayXiongSha().filter((name) => name !== '无'),
    naYin: lunar.getDayNaYin(),
    zhiXing: lunar.getZhiXing(),
    xiu: lunar.getXiu(),
    xiuLuck: lunar.getXiuLuck(),
    tianShen: lunar.getDayTianShen(),
    tianShenType: lunar.getDayTianShenType(),
    pengZuGan: lunar.getPengZuGan(),
    pengZuZhi: lunar.getPengZuZhi(),
    tai: lunar.getDayPositionTai(),
    chongShengXiao: lunar.getDayChongShengXiao(),
    sha: lunar.getDaySha(),
    hours: times.map((time) => ({
      ganZhi: time.getGanZhi(),
      branchIndex: time.getZhiIndex(),
      tianShen: time.getTianShen(),
      lucky: time.getTianShenLuck() === '吉',
      yi: withNoneFallback(time.getYi()),
      ji: withNoneFallback(time.getJi()),
    })),
  };
}

/**
 * 六十甲子名称（index 0=甲子 … 59=癸亥）。冲干支需按六十循环 +6 计算，
 * 与上游 `SixtyCycle.fromIndex(sixtyIndex(...))` 同口径。
 */
export function sixtyCycleName(index: number): string {
  const list = lj().LunarUtil.JIA_ZI;
  return list[((index % 60) + 60) % 60] ?? '甲子';
}

/**
 * 距下一个节气的天数与节气名（上游口径：自次日起算，当天交节则取下一个节气）。
 * 返回的 `days` 恒 ≥1。
 */
export function nextTermInfo(date: LocalDate): { name: string; days: number } {
  const next = lj().Solar.fromYmd(date.year, date.month, date.day).getLunar().getNextJieQi(true);
  const solar = next.getSolar();
  const target = ld(solar.getYear(), solar.getMonth(), solar.getDay());
  return { name: next.getName(), days: daysBetween(date, target) };
}

/**
 * 静态宜忌术语全集：遍历 60 月干支 × 60 日干支（3600 组合）求并集。
 *
 * 上游 `AlmanacData.zejiTerms` 用 tyme4kt 静态 API 求并集，避免手维护术语清单；
 * lunar-javascript 的 `LunarUtil.getDayYi/getDayJi` 是同一类静态查表，故口径一致。
 * 结果含占位「无」与元规则项（诸事不宜/馀事勿取），由调用方过滤。
 * 首次调用约几十毫秒，调用方需缓存（见 `zeji.ts`）。
 */
export function staticDayTabooUnions(): { recommends: string[]; avoids: string[] } {
  const jiaZi = lj().LunarUtil.JIA_ZI;
  const recommends = new Set<string>();
  const avoids = new Set<string>();
  for (const month of jiaZi) {
    for (const day of jiaZi) {
      for (const term of lj().LunarUtil.getDayYi(month, day)) recommends.add(term);
      for (const term of lj().LunarUtil.getDayJi(month, day)) avoids.add(term);
    }
  }
  // 词典序排序，保证择吉页分组内顺序稳定（与 Kotlin TreeSet 的自然序一致）。
  const sort = (set: Set<string>): string[] =>
    [...set].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
  return { recommends: sort(recommends), avoids: sort(avoids) };
}

export interface LunarMonthOption {

  /** 负数表示闰月。 */
  month: number;
  label: string;
  dayCount: number;
}

/** 某农历年的全部月份（含闰月）。 */
export function lunarMonthsOfYear(lunarYear: number): LunarMonthOption[] {
  return lj()
    .LunarYear.fromYear(lunarYear)
    .getMonthsInYear()
    .map((month) => ({
      month: month.getMonth(),
      label: lunarMonthLabel(month.getYear(), month.getMonth()),
      dayCount: month.getDayCount(),
    }));
}

/** 公立年份对应的农历年（取该年春节所在农历年）。 */
export function lunarYearForSolarYear(solarYear: number): number {
  return solarToLunar(ld(solarYear, 7, 1)).year;
}

export { toISODate };
