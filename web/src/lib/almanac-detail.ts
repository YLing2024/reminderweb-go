/**
 * 黄历详情页数据聚合（对齐上游 `ui/calendar/AlmanacData.kt` 的 `fullAlmanac`）。
 *
 * 职责：把历法库零散字段聚合成一个页面可直接消费的 `FullAlmanac`；
 * 补齐库缺失的两块——财神五方位（按日干查《玉匣记》等口诀表）与星宿的七曜/禽名/四象方。
 * 依赖：`./lunar`（历法边界，调用前需 `isLunarReady()`）。
 *
 * 不变量：五方位表逐字照搬上游（lunar-javascript 的阳贵/阴贵口径与上游不同，
 * 不能改用库值）；冲干支按六十甲子 +6 计算（上游断言 己巳 → 乙亥）。
 */
import {
  nextTermInfo,
  rawDayAlmanac,
  sixtyCycleName,
  type RawHourAlmanac,
} from './lunar';
import type { LocalDate } from './local-date';

/** 黄历详情页单个时辰的吉凶。 */
export interface HourLuck {
  /** 时柱干支，如「丙子」。 */
  ganZhi: string;
  /** 地支序 0=子 … 11=亥（自夜半子时起排）。 */
  branchIndex: number;
  /** 钟点段文本，如「23:00-00:59」。 */
  timeRange: string;
  /** 值神名，如「青龙」。 */
  god: string;
  /** 吉=黄道值神，凶=黑道值神。 */
  lucky: boolean;
  /** 该时辰宜事；空列表统一为 ["无"]。 */
  recommends: string[];
  /** 该时辰忌事；空列表统一为 ["无"]。 */
  avoids: string[];
}

/** 某日黄历完整信息（黄历详情页数据聚合，纯函数可测）。 */
export interface FullAlmanac {
  date: LocalDate;
  /** 大字农历日，如「十三」。 */
  lunarDayName: string;
  /** 农历月，如「九月」。 */
  lunarMonthName: string;
  /** 干支三柱（立春分界），如「丙午年 戊戌月 丙午日」。 */
  ganzhiLine: string;
  /** 日干支，如「丙午」。 */
  dayGanzhi: string;
  recommends: string[];
  avoids: string[];
  /** 吉神宜趋。 */
  auspiciousGods: string[];
  /** 凶神宜忌。 */
  inauspiciousGods: string[];
  /** 纳音五行，如「天河水」。 */
  sound: string;
  /** 十二值位（建除十二神），如「成」。 */
  duty: string;
  /** 二十八宿：宿名，如「斗」。 */
  xiuName: string;
  /** 二十八宿：七曜，如「木」。 */
  xiuSevenStar: string;
  /** 二十八宿：禽名，如「獬」。 */
  xiuAnimal: string;
  /** 二十八宿：四象方，如「北」。 */
  xiuZone: string;
  /** 星宿吉凶，如「吉」。 */
  xiuLuck: string;
  /** 日值神，如「白虎」。 */
  dayGod: string;
  /** 黄道/黑道。 */
  ecliptic: string;
  /** 彭祖百忌·干，如「丙不修灶」。 */
  pengZuStem: string;
  /** 彭祖百忌·支，如「午不苫盖」。 */
  pengZuBranch: string;
  /** 胎神，如「厨灶碓外西南」。 */
  fetus: string;
  /** 冲（生肖），如「冲鼠」。 */
  clashZodiac: string;
  /** 冲的干支，如「庚子」。 */
  clashGanzhi: string;
  /** 煞方，如「煞北」。 */
  shaDirection: string;
  caiShen: string;
  xiShen: string;
  fuShen: string;
  yangGui: string;
  yinGui: string;
  /** 十二时辰吉凶（自夜半子时起排）。 */
  hours: HourLuck[];
  /** 距下一个节气天数（≥1，自次日起算）。 */
  daysToNextTerm: number;
  /** 下一个节气名。 */
  nextTermName: string;
  /** 二十八宿禽名展示（宿+七曜+禽），如「斗木獬」。 */
  xiuStar: string;
}

const HEAVEN_STEMS = '甲乙丙丁戊己庚辛壬癸';
const EARTH_BRANCHES = '子丑寅卯辰巳午未申酉戌亥';

/**
 * 财神/喜神/福神/阳贵/阴贵方位（按日干序 0=甲…9=癸查）。五列各用各自口诀，不可互推：
 * 财神（《玉匣记》）：甲乙东北是财神，丙丁向在西南寻；戊己正北坐方位，庚辛正东去安身；壬癸原来正南坐。
 * 喜神：甲己在艮乙庚乾，丙辛坤位喜神安；丁壬只在离中坐，戊癸原在巽中间。
 * 福神：甲己正北是福神，丙辛西北乾宫存；乙庚坤位戊癸艮，丁壬巽上妙追寻。
 * 阳贵（昼贵）：甲未乙申丙酉丁亥，戊丑己子庚丑辛寅，壬卯癸巳；
 * 阴贵（夜贵）：甲丑乙子丙亥丁酉，戊未己申庚未辛午，壬巳癸卯（《协纪辨方书》曹震圭）。
 * lunar-javascript 的阳贵/阴贵与上表不一致，故此处以本表为准（上游单测逐日对表）。
 */
const GOD_DIRECTIONS: ReadonlyArray<readonly [string, string, string, string, string]> = [
  ['东北', '东北', '正北', '西南', '东北'], // 甲
  ['东北', '西北', '西南', '西南', '正北'], // 乙
  ['西南', '西南', '西北', '正西', '西北'], // 丙
  ['西南', '正南', '东南', '西北', '正西'], // 丁
  ['正北', '东南', '东北', '东北', '西南'], // 戊
  ['正北', '东北', '正北', '正北', '西南'], // 己
  ['正东', '西北', '西南', '东北', '西南'], // 庚
  ['正东', '西南', '西北', '东北', '正南'], // 辛
  ['正南', '正南', '东南', '正东', '东南'], // 壬
  ['正南', '东南', '东北', '东南', '正东'], // 癸
];

/**
 * 二十八宿的七曜、禽名与四象方。宿名顺序固定（东方青龙七宿 → 北方玄武 → 西方白虎 →
 * 南方朱雀），与「角木蛟…轸水蚓」传世序列一致；lunar-javascript 只给宿名，这三项在此补齐。
 */
const XIU_DETAIL: ReadonlyArray<readonly [string, string, string, string]> = [
  ['角', '木', '蛟', '东'],
  ['亢', '金', '龙', '东'],
  ['氐', '土', '貉', '东'],
  ['房', '日', '兔', '东'],
  ['心', '月', '狐', '东'],
  ['尾', '火', '虎', '东'],
  ['箕', '水', '豹', '东'],
  ['斗', '木', '獬', '北'],
  ['牛', '金', '牛', '北'],
  ['女', '土', '蝠', '北'],
  ['虚', '日', '鼠', '北'],
  ['危', '月', '燕', '北'],
  ['室', '火', '猪', '北'],
  ['壁', '水', '貐', '北'],
  ['奎', '木', '狼', '西'],
  ['娄', '金', '狗', '西'],
  ['胃', '土', '雉', '西'],
  ['昴', '日', '鸡', '西'],
  ['毕', '月', '乌', '西'],
  ['觜', '火', '猴', '西'],
  ['参', '水', '猿', '西'],
  ['井', '木', '犴', '南'],
  ['鬼', '金', '羊', '南'],
  ['柳', '土', '獐', '南'],
  ['星', '日', '马', '南'],
  ['张', '月', '鹿', '南'],
  ['翼', '火', '蛇', '南'],
  ['轸', '水', '蚓', '南'],
];

/** 时辰钟点区间（自夜半子时起排）：子=23:00-00:59、丑=01:00-02:59… */
const HOUR_TIME_RANGES: readonly string[] = Array.from({ length: 12 }, (_, index) => {
  const start = (23 + 2 * index) % 24;
  const end = (start + 1) % 24;
  return `${String(start).padStart(2, '0')}:00-${String(end).padStart(2, '0')}:59`;
});

/** 干支序+地支序 → 六十甲子索引（同奇偶才相配，配对唯一）。 */
function sixtyIndex(stemIndex: number, branchIndex: number): number {
  for (let index = 0; index < 60; index += 1) {
    if (index % 10 === stemIndex && index % 12 === branchIndex) return index;
  }
  throw new Error(`干支不配: stem=${stemIndex} branch=${branchIndex}`);
}

/** 二十八宿补齐：宿名未收录时退回「宿名 + 空七曜 + 空禽 + 东」的保守值（不应发生）。 */
function xiuDetail(xiu: string): readonly [string, string, string, string] {
  return XIU_DETAIL.find((entry) => entry[0] === xiu) ?? [xiu, '', '', '东'];
}

/**
 * 某日完整黄历。调用前必须 `await ensureLunar()`（页面由 `LunarGate` 兜底）。
 *
 * 副作用：只读历法库；不写任何全局状态。复杂度 O(1)（下一节气最多向后找 40 天）。
 */
export function fullAlmanac(date: LocalDate): FullAlmanac {
  const raw = rawDayAlmanac(date);
  const dayGanzhi = raw.dayGanZhi;
  const stemIndex = HEAVEN_STEMS.indexOf(dayGanzhi.charAt(0));
  const branchIndex = EARTH_BRANCHES.indexOf(dayGanzhi.charAt(1));
  if (stemIndex < 0 || branchIndex < 0) {
    throw new Error(`非法日干支: ${dayGanzhi}`);
  }

  // 冲干支：支取对冲（+6），干随六十循环同位数（+6）——与上游 SixtyCycle 口径一致。
  const clashGanzhi = sixtyCycleName(sixtyIndex(stemIndex, branchIndex) + 6);
  const directions = GOD_DIRECTIONS[stemIndex] ?? GOD_DIRECTIONS[0]!;
  const xiu = xiuDetail(raw.xiu);

  // 下一节气：库按 wholeDay=true 跳过当天交节，口径为「自次日起算」。
  const nextTerm = nextTermInfo(date);

  return {
    date,
    lunarDayName: raw.lunarDayName,
    lunarMonthName: raw.lunarMonthName,
    ganzhiLine: `${raw.yearGanZhi}年 ${raw.monthGanZhi}月 ${dayGanzhi}日`,
    dayGanzhi,
    recommends: raw.yi,
    avoids: raw.ji,
    auspiciousGods: raw.jiShen,
    inauspiciousGods: raw.xiongSha,
    sound: raw.naYin,
    duty: raw.zhiXing,
    xiuName: xiu[0],
    xiuSevenStar: xiu[1],
    xiuAnimal: xiu[2],
    xiuZone: xiu[3],
    xiuLuck: raw.xiuLuck,
    dayGod: raw.tianShen,
    ecliptic: raw.tianShenType,
    pengZuStem: raw.pengZuGan,
    pengZuBranch: raw.pengZuZhi,
    fetus: raw.tai,
    clashZodiac: `冲${raw.chongShengXiao}`,
    clashGanzhi,
    shaDirection: `煞${raw.sha}`,
    caiShen: directions[0],
    xiShen: directions[1],
    fuShen: directions[2],
    yangGui: directions[3],
    yinGui: directions[4],
    hours: raw.hours.map(toHourLuck),
    daysToNextTerm: nextTerm.days,
    nextTermName: nextTerm.name,
    xiuStar: `${xiu[0]}${xiu[1]}${xiu[2]}`,
  };
}

function toHourLuck(hour: RawHourAlmanac, index: number): HourLuck {
  return {
    ganZhi: hour.ganZhi,
    branchIndex: hour.branchIndex,
    timeRange: HOUR_TIME_RANGES[index] ?? '',
    god: hour.tianShen,
    lucky: hour.lucky,
    recommends: hour.yi,
    avoids: hour.ji,
  };
}

/** 当前时刻在当日十二时辰列中的索引（23 点后归夜半子时段）。 */
export function currentHourIndex(hour: number): number {
  return Math.floor((hour + 1) / 2) % 12;
}

/** 「添加提醒」自动预填的标题，如「10月22日 九月十三」。 */
export function almanacReminderTitle(date: LocalDate, almanac: FullAlmanac): string {
  return `${date.month}月${date.day}日 ${almanac.lunarMonthName}${almanac.lunarDayName}`;
}
