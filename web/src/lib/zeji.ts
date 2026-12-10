/**
 * 择吉页数据层（对齐上游 `ui/calendar/AlmanacData.kt` 的 zejiTerms / zejiDates）。
 *
 * 职责：给出「宜」「忌」两区可展示的日级术语全集（已剔除元规则项与占位「无」）、
 * 按分类分组，以及某术语在日期区间内的命中日。
 * 不变量：术语全集由历法库静态查表求并集（60 月干支 × 60 日干支），不手维护清单；
 * 结果按「分类顺序 → 术语词典序」稳定排序，保证界面分组与上游一致。
 */
import { dayYiJi, staticDayTabooUnions } from './lunar';
import { META_TERMS, TERM_CATEGORY_LABEL, TERM_CATEGORY_ORDER, tabooCategory, type TermCategory } from './almanac-terms';
import { compareLocalDate, plusDays, type LocalDate } from './local-date';

/** 择吉页一个分类分组。 */
export interface ZejiGroup {
  recommended: boolean;
  category: TermCategory;
  categoryLabel: string;
  terms: string[];
}

let cachedRecommends: string[] | null = null;
let cachedAvoids: string[] | null = null;

function displayable(terms: readonly string[]): string[] {
  return terms.filter((term) => term !== '无' && !META_TERMS.has(term));
}

function categoriesOf(term: string): number {
  const index = TERM_CATEGORY_ORDER.indexOf(tabooCategory(term));
  return index < 0 ? TERM_CATEGORY_ORDER.length : index;
}

function sortTerms(terms: readonly string[]): string[] {
  return [...terms].sort((a, b) => {
    const byCategory = categoriesOf(a) - categoriesOf(b);
    if (byCategory !== 0) return byCategory;
    return a < b ? -1 : a > b ? 1 : 0;
  });
}

/**
 * 择吉页某区（宜/忌）的术语列表；首次调用会做 3600 次静态查表（约几十毫秒），此后取缓存。
 * 元规则项（诸事不宜/馀事勿取）与占位「无」不进网格。
 */
export function zejiTerms(recommended: boolean): string[] {
  if (cachedRecommends === null || cachedAvoids === null) {
    const unions = staticDayTabooUnions();
    cachedRecommends = sortTerms(displayable(unions.recommends));
    cachedAvoids = sortTerms(displayable(unions.avoids));
  }
  return recommended ? cachedRecommends : cachedAvoids;
}

/** 某区术语按分类分组（空分类不产生分组；组与组顺序同 `TERM_CATEGORY_ORDER`）。 */
export function zejiGroups(recommended: boolean): ZejiGroup[] {
  const terms = zejiTerms(recommended);
  const groups: ZejiGroup[] = [];
  for (const category of TERM_CATEGORY_ORDER) {
    const list = terms.filter((term) => tabooCategory(term) === category);
    if (list.length === 0) continue;
    groups.push({
      recommended,
      category,
      categoryLabel: TERM_CATEGORY_LABEL[category],
      terms: list,
    });
  }
  return groups;
}

/**
 * 择日扫描：[from, to] 内命中指定术语（宜=出现在该日宜列表）的日期。
 * 纯查询，无副作用；区间过大时调用方需自行限制（页面默认三个月）。
 */
export function zejiDates(
  term: string,
  recommended: boolean,
  from: LocalDate,
  to: LocalDate,
): LocalDate[] {
  const out: LocalDate[] = [];
  if (compareLocalDate(from, to) > 0) return out;
  let cursor = from;
  while (compareLocalDate(cursor, to) <= 0) {
    const [yi, ji] = dayYiJi(cursor);
    if ((recommended ? yi : ji).includes(term)) out.push(cursor);
    cursor = plusDays(cursor, 1);
  }
  return out;
}
