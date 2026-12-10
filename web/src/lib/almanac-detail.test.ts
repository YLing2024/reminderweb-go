import { describe, expect, it } from 'vitest';
import { fullAlmanac, currentHourIndex, type FullAlmanac } from './almanac-detail';
import { rawDayAlmanac, staticDayTabooUnions } from './lunar';
import { tabooExplanation, tabooCategory, META_TERMS } from './almanac-terms';
import { zejiDates, zejiTerms } from './zeji';
import { ld } from './local-date';

const BRANCH_NAMES = ['子', '丑', '寅', '卯', '辰', '巳', '午', '未', '申', '酉', '戌', '亥'];

function luckyBranches(a: FullAlmanac): string {
  return a.hours.filter((hour) => hour.lucky).map((hour) => BRANCH_NAMES[hour.branchIndex]).join('');
}

describe('黄历数据层（对齐上游 AlmanacDataTest）', () => {
  it('2026-10-22 全字段与独立推算一致', () => {
    const a = fullAlmanac(ld(2026, 10, 22));
    expect(a.dayGanzhi).toBe('己巳');
    expect(a.clashZodiac).toBe('冲猪');
    expect(a.clashGanzhi).toBe('乙亥');
    expect(a.caiShen).toBe('正北');
    expect(a.xiShen).toBe('东北');
    expect(a.fuShen).toBe('正北');
    expect(a.yangGui).toBe('正北');
    expect(a.yinGui).toBe('西南');
    expect(a.xiuStar).toBe('斗木獬');
    expect(a.xiuLuck).toBe('吉');
    expect(a.sound).toBe('大林木');
    expect(a.duty).toBe('危');
    expect(a.dayGod).toBe('明堂');
    expect(a.ecliptic).toBe('黄道');
    expect(a.pengZuStem).toBe('己不破券二比并亡');
    expect(a.pengZuBranch).toBe('巳不远行财物伏藏');
    expect(a.fetus).toBe('占门床 外正南');
    expect(a.hours[0]!.ganZhi).toBe('甲子');
    expect(a.hours[2]!.ganZhi).toBe('丙寅');
    expect(a.hours[0]!.timeRange).toBe('23:00-00:59');
    expect(a.hours[11]!.timeRange).toBe('21:00-22:59');
    expect(a.hours[0]!.recommends.length).toBeGreaterThan(0);
    // 十二值时：口诀「巳亥在午不须论」→ 巳日青龙起午时，子时为白虎（黑道）
    expect(a.hours[6]!.god).toBe('青龙');
    expect(a.hours[6]!.lucky).toBe(true);
    expect(a.hours[0]!.god).toBe('白虎');
    expect(a.hours[0]!.lucky).toBe(false);
    expect(a.daysToNextTerm).toBe(1);
    expect(a.nextTermName).toBe('霜降');
  });

  it('庚午 / 乙丑 两个锚点日的方位、建除、星宿、吉时与线上黄历一致', () => {
    const geng = fullAlmanac(ld(2026, 10, 23));
    expect(geng.dayGanzhi).toBe('庚午');
    expect(geng.duty).toBe('成');
    expect(geng.xiuStar).toBe('牛金牛');
    expect(geng.xiuLuck).toBe('凶');
    expect(geng.caiShen).toBe('正东');
    expect(geng.xiShen).toBe('西北');
    expect(geng.fuShen).toBe('西南');
    expect(geng.yangGui).toBe('东北');
    expect(geng.yinGui).toBe('西南');
    expect(luckyBranches(geng)).toBe('子丑卯午申酉');

    const yi = fullAlmanac(ld(2026, 10, 18));
    expect(yi.dayGanzhi).toBe('乙丑');
    expect(yi.duty).toBe('平');
    expect(yi.xiuStar).toBe('房日兔');
    expect(yi.xiuLuck).toBe('吉');
    expect(yi.caiShen).toBe('东北');
    expect(yi.xiShen).toBe('西北');
    expect(yi.fuShen).toBe('西南');
    expect(yi.yangGui).toBe('西南');
    expect(yi.yinGui).toBe('正北');
    expect(luckyBranches(yi)).toBe('寅卯巳申戌亥');
  });

  it('青龙起时严格循口诀，且每日吉时恰为六辰', () => {
    const startByBranch: Record<string, number> = {
      子: 8, 午: 8, 丑: 10, 未: 10, 寅: 0, 申: 0, 卯: 2, 酉: 2, 辰: 4, 戌: 4, 巳: 6, 亥: 6,
    };
    let stamp = Date.UTC(2026, 0, 1);
    for (let i = 0; i < 400; i += 1) {
      const probe = new Date(stamp);
      const date = { year: probe.getUTCFullYear(), month: probe.getUTCMonth() + 1, day: probe.getUTCDate() };
      const a = fullAlmanac(date);
      const branch = a.dayGanzhi.slice(-1);
      expect(a.hours.findIndex((hour) => hour.god === '青龙'), `${date.year}-${date.month}-${date.day} ${a.dayGanzhi}`).toBe(
        startByBranch[branch],
      );
      expect(a.hours.filter((hour) => hour.lucky)).toHaveLength(6);
      stamp += 86_400_000;
    }
  });

  it('术语释义表覆盖三年内日级与时辰级宜忌全集', () => {
    const union = new Set<string>();
    // 日级术语用静态全集（60×60 组合，覆盖所有可能出现项）；
    // 时辰级术语实际扫一年即可覆盖（求财/见贵/订婚等高频出现）。
    const staticUnions = staticDayTabooUnions();
    for (const term of [...staticUnions.recommends, ...staticUnions.avoids]) union.add(term);
    const start = new Date(Date.UTC(2026, 0, 1));
    for (let i = 0; i < 366; i += 1) {
      const date = new Date(start.getTime() + i * 86_400_000);
      const raw = rawDayAlmanac({
        year: date.getUTCFullYear(),
        month: date.getUTCMonth() + 1,
        day: date.getUTCDate(),
      });
      for (const hour of raw.hours) {
        for (const term of [...hour.yi, ...hour.ji]) union.add(term);
      }
    }
    // 「无」是结构化占位，不要求释义；其余术语必须全部可解释。
    const missing = [...union].filter((term) => term !== '无' && tabooExplanation(term) === null);
    expect(missing).toEqual([]);

    const zejiMissing = [...new Set([...zejiTerms(true), ...zejiTerms(false)])].filter(
      (term) => tabooExplanation(term) === null,
    );
    expect(zejiMissing).toEqual([]);

    // 除元规则项外，所有择吉术语都已归类。
    const uncategorized = [...new Set([...zejiTerms(true), ...zejiTerms(false)])].filter(
      (term) => tabooCategory(term) === 'OTHER',
    );
    expect(uncategorized).toEqual([]);
  });

  it('当前时辰索引边界（23 点归子时）', () => {
    expect(currentHourIndex(23)).toBe(0);
    expect(currentHourIndex(0)).toBe(0);
    expect(currentHourIndex(1)).toBe(1);
    expect(currentHourIndex(2)).toBe(1);
    expect(currentHourIndex(22)).toBe(11);
  });

  it('择日扫描命中的日期，其宜/忌列表必含该术语', () => {
    const dates = zejiDates('祭祀', true, ld(2026, 10, 1), ld(2026, 10, 31));
    expect(dates.length).toBeGreaterThan(0);
    for (const date of dates) {
      expect(fullAlmanac(date).recommends).toContain('祭祀');
    }
    const avoidDates = zejiDates('安葬', false, ld(2026, 10, 1), ld(2026, 12, 31));
    for (const date of avoidDates) {
      expect(fullAlmanac(date).avoids).toContain('安葬');
    }
  });

  it('择吉术语两区非空，元规则项不进网格且有分类与白话', () => {
    const recommended = zejiTerms(true);
    const avoided = zejiTerms(false);
    expect(recommended.length).toBeGreaterThan(0);
    expect(avoided.length).toBeGreaterThan(0);
    for (const term of [...new Set([...recommended, ...avoided])]) {
      expect(META_TERMS.has(term)).toBe(false);
      expect(term).not.toBe('无');
      expect(tabooExplanation(term)).not.toBeNull();
    }
  });
});
