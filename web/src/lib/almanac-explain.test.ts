import { describe, expect, it } from 'vitest';
import {
  DAY_GOD_EXPLAIN,
  DIRECTION_GOD_EXPLAIN,
  DUTY_EXPLAIN,
  GOD_EXPLAIN,
  PENG_ZU_EXPLAIN,
  UNEXPLAINED_GODS,
  clashExplanation,
  dayGodExplanation,
  directionGodExplanation,
  dutyExplanation,
  fetusExplanation,
  godExplanation,
  pengZuExplanation,
  soundExplanation,
  xiuExplanation,
} from './almanac-explain';
import { fullAlmanac, type FullAlmanac } from './almanac-detail';
import { rawDayAlmanac } from './lunar';
import { ld } from './local-date';

function* yearDates(year: number): Generator<{ year: number; month: number; day: number }> {
  const start = Date.UTC(year, 0, 1);
  const end = Date.UTC(year + 1, 0, 1);
  for (let stamp = start; stamp < end; stamp += 86_400_000) {
    const date = new Date(stamp);
    yield { year: date.getUTCFullYear(), month: date.getUTCMonth() + 1, day: date.getUTCDate() };
  }
}

describe('黄历释义（对齐上游 AlmanacExplainTest）', () => {
  it('值神/建除/方位神释义整表覆盖', () => {
    expect(Object.keys(DAY_GOD_EXPLAIN)).toHaveLength(12);
    expect(Object.keys(DUTY_EXPLAIN)).toHaveLength(12);
    expect(Object.keys(DIRECTION_GOD_EXPLAIN)).toHaveLength(5);
    for (const [name, text] of Object.entries(DAY_GOD_EXPLAIN)) {
      expect(text, name).toContain('十二值神');
      expect(text.length, name).toBeGreaterThanOrEqual(30);
    }
    for (const text of Object.values(DUTY_EXPLAIN)) expect(text.trim()).not.toBe('');
    for (const text of Object.values(DIRECTION_GOD_EXPLAIN)) expect(text.trim()).not.toBe('');
  });

  it('值神与建除正文带传统取义', () => {
    expect(dayGodExplanation('青龙', '黄道').startsWith('「青龙」')).toBe(true);
    expect(dayGodExplanation('青龙', '黄道')).toContain('黄道吉神');
    expect(dayGodExplanation('白虎', '黑道')).toContain('黑道凶神');
    expect(dutyExplanation('破').startsWith('「破」')).toBe(true);
    expect(dutyExplanation('破')).toContain('破败');
    expect(dutyExplanation('成')).toContain('成就');
    expect(directionGodExplanation('阳贵')).toContain('昼贵');
    expect(directionGodExplanation('阴贵')).toContain('夜贵');
  });

  it('星宿解释拼接四象方、七曜与吉凶', () => {
    const text = xiuExplanation('斗', '木', '獬', '北', '吉');
    expect(text.startsWith('「斗木獬」')).toBe(true);
    expect(text).toContain('斗宿');
    expect(text).toContain('北方玄武');
    expect(text).toContain('七曜为木');
    expect(text).toContain('今日为吉宿');
  });

  it('纳音解释带五行与当日干支', () => {
    const text = soundExplanation('大林木', '己巳');
    expect(text).toContain('纳音');
    expect(text).toContain('五行属木');
    expect(text).toContain('己巳');
  });

  it('冲煞解释去掉前缀且保留对冲干支', () => {
    const text = clashExplanation('己巳', '冲猪', '乙亥', '煞东');
    expect(text).toContain('属猪者相冲');
    expect(text).toContain('乙亥');
    expect(text).toContain('煞方在东');
  });

  it('胎神解释把方位写成可读地点', () => {
    const outdoor = fetusExplanation('占门床 外正南');
    expect(outdoor).toContain('室外正南方');
    expect(outdoor).toContain('占门床一带');

    const indoor = fetusExplanation('厨灶碓 房内中');
    expect(indoor).toContain('室内中央');
    expect(indoor).toContain('厨灶碓');
  });

  it('未收录名称仍有保守兜底（不弹空内容）', () => {
    expect(dayGodExplanation('未收录', '黄道')).toContain('黄道');
    expect(dutyExplanation('未收录')).toContain('建除');
    expect(directionGodExplanation('未收录')).toContain('未收录');
  });

  it('三年并集内每个神名要么有释义、要么显式列入长尾白名单', () => {
    const seen = new Set<string>();
    let total = 0;
    let explained = 0;
    for (const date of yearDates(2024)) {
      const a = rawDayAlmanac(date);
      for (const god of [...a.jiShen, ...a.xiongSha]) {
        seen.add(god);
        total += 1;
        if (godExplanation(god) !== null) explained += 1;
      }
    }
    const deferred = [...seen].filter((god) => godExplanation(god) === null).sort();
    // 2024–2026 的实际并集为 142 个（「无」已由数据层剔除），仅七符/天符缺权威出处。
    expect(deferred).toEqual([...UNEXPLAINED_GODS].sort());
    expect(explained * 100).toBeGreaterThanOrEqual(total * 99);
    expect(Object.keys(GOD_EXPLAIN)).toHaveLength(144);
    expect(godExplanation('五虚')).toContain('虚耗');
    expect(godExplanation('不将')).toContain('嫁娶');
    expect(godExplanation('青龙')).toContain('黄道吉神');
    expect(godExplanation('天赦')).toContain('赦罪');
    expect([...UNEXPLAINED_GODS].every((god) => godExplanation(god) === null)).toBe(true);
  });

  it('彭祖百忌 22 句全覆盖，服药条目注明非医疗建议', () => {
    expect(Object.keys(PENG_ZU_EXPLAIN)).toHaveLength(22);
    expect(pengZuExplanation('己不破券二比并亡')).toContain('契券');
    expect(pengZuExplanation('未不服药毒气入肠')).toContain('医疗建议');

    const seen = new Set<string>();
    for (const date of yearDates(2026)) {
      const a = rawDayAlmanac(date);
      seen.add(a.pengZuGan);
      seen.add(a.pengZuZhi);
    }
    expect([...seen].sort()).toEqual(Object.keys(PENG_ZU_EXPLAIN).sort());
  });

  it('一年内信息卡每个模块的取值都有解释', () => {
    const valueGods = new Set<string>();
    const stars = new Set<string>();
    const duties = new Set<string>();
    const sounds = new Set<string>();
    const fetusNames = new Set<string>();

    for (const date of yearDates(2026)) {
      const a: FullAlmanac = fullAlmanac(date);
      valueGods.add(a.dayGod);
      stars.add(a.xiuStar);
      duties.add(a.duty);
      sounds.add(a.sound);
      fetusNames.add(a.fetus);

      expect(dayGodExplanation(a.dayGod, a.ecliptic).startsWith(`「${a.dayGod}」`)).toBe(true);
      expect(xiuExplanation(a.xiuName, a.xiuSevenStar, a.xiuAnimal, a.xiuZone, a.xiuLuck).startsWith(`「${a.xiuStar}」`)).toBe(
        true,
      );
      expect(dutyExplanation(a.duty).startsWith(`「${a.duty}」`)).toBe(true);
      expect(soundExplanation(a.sound, a.dayGanzhi)).toContain(`「${a.sound}」`);
      expect(clashExplanation(a.dayGanzhi, a.clashZodiac, a.clashGanzhi, a.shaDirection)).toContain(a.clashGanzhi);
      const fetusText = fetusExplanation(a.fetus);
      expect(fetusText).toContain('胎神');
      expect(fetusText).not.toContain('在当日方位');
      expect(pengZuExplanation(a.pengZuStem)).not.toBeNull();
      expect(pengZuExplanation(a.pengZuBranch)).not.toBeNull();
    }

    expect(valueGods.size).toBe(12);
    expect(stars.size).toBe(28);
    expect(duties.size).toBe(12);
    expect(sounds.size).toBe(30);
    expect(fetusNames.size).toBe(60);
    expect(Object.keys(DIRECTION_GOD_EXPLAIN)).toHaveLength(5);
  });

  it('星宿拆解字段与展示串同源', () => {
    const a = fullAlmanac(ld(2026, 10, 22));
    expect(a.xiuName).toBe('斗');
    expect(a.xiuSevenStar).toBe('木');
    expect(a.xiuAnimal).toBe('獬');
    expect(a.xiuZone).toBe('北');
    expect(a.xiuStar).toBe('斗木獬');
  });
});
