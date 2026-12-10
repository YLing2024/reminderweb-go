declare module 'lunar-javascript' {
  export interface Solar {
    getYear(): number;
    getMonth(): number;
    getDay(): number;
    getWeek(): number;
    getWeekInChinese(): string;
    /** 公历固定/周期节日（如「国庆节」「母亲节」），可能为空数组。 */
    getFestivals(): string[];
    getLunar(): Lunar;
    toYmd(): string;
  }

  export interface Lunar {
    getYear(): number;
    getMonth(): number;
    getDay(): number;
    getYearInGanZhi(): string;
    getYearInChinese(): string;
    getYearShengXiao(): string;
    getMonthInGanZhi(): string;
    getDayInGanZhi(): string;
    getMonthInChinese(): string;
    getDayInChinese(): string;
    /** 农历节日（如「春节」「除夕」），可能为空数组。 */
    getFestivals(): string[];
    /** 当天为交节日时返回节气名（如「立冬」），否则返回空字符串。 */
    getJieQi(): string;
    /** 当天宜事项（黄历口径）。 */
    getDayYi(): string[];
    /** 当天忌事项（黄历口径）。 */
    getDayJi(): string[];
    /** 日干支（如「己巳」）。 */
    getDayInGanZhi(): string;
    /** 月干支（节气分界）。 */
    getMonthInGanZhi(): string;
    /** 年干支（立春分界）。 */
    getYearInGanZhi(): string;
    /** 日纳音五行（如「大林木」）。 */
    getDayNaYin(): string;
    /** 建除十二神（如「危」）。 */
    getZhiXing(): string;
    /** 二十八宿宿名（如「斗」）。 */
    getXiu(): string;
    /** 二十八宿当日吉凶（吉 / 凶）。 */
    getXiuLuck(): string;
    /** 日值神（十二值神，如「明堂」）。 */
    getDayTianShen(): string;
    /** 值神黄黑道（黄道 / 黑道）。 */
    getDayTianShenType(): string;
    /** 吉神宜趋（可能含占位「无」）。 */
    getDayJiShen(): string[];
    /** 凶煞宜忌（可能含占位「无」）。 */
    getDayXiongSha(): string[];
    /** 彭祖百忌·干句（如「己不破券二比并亡」）。 */
    getPengZuGan(): string;
    /** 彭祖百忌·支句（如「巳不远行财物伏藏」）。 */
    getPengZuZhi(): string;
    /** 胎神方位（如「占门床 外正南」）。 */
    getDayPositionTai(): string;
    /** 冲的生肖（如「猪」，不含「冲」字）。 */
    getDayChongShengXiao(): string;
    /** 煞方（如「东」，不含「煞」字）。 */
    getDaySha(): string;
    /** 当日十二时辰（含末尾晚子时，共 13 项；前 12 项对应子…亥）。 */
    getTimes(): LunarTime[];
    /**
     * 下一个节气（24 节气全量）。
     * `wholeDay=true` 时若当天交节则跳过当天、返回下一个节气（上游「距下一节气」口径）。
     */
    getNextJieQi(wholeDay?: boolean): JieQi;
    getSolar(): Solar;
  }

  /** 节气对象：名称 + 交节公历日。 */
  export interface JieQi {
    /** 节气名，如「霜降」。 */
    getName(): string;
    /** 交节公历日。 */
    getSolar(): Solar;
  }

  /** 单个时辰的黄历字段（仅声明本项目用到的部分）。 */
  export interface LunarTime {
    /** 时干支（如「甲子」）。 */
    getGanZhi(): string;
    /** 时辰地支索引：0=子 … 11=亥。 */
    getZhiIndex(): number;
    /** 时辰值神（十二值神）。 */
    getTianShen(): string;
    /** 时辰吉凶（吉 / 凶）。 */
    getTianShenLuck(): string;
    /** 时辰宜事项（可能含占位「无」）。 */
    getYi(): string[];
    /** 时辰忌事项（可能含占位「无」）。 */
    getJi(): string[];
  }

  export interface LunarMonth {
    getYear(): number;
    getMonth(): number;
    getDayCount(): number;
    isLeap(): boolean;
    next(amount: number): LunarMonth;
  }

  export interface LunarYear {
    getYear(): number;
    getGanZhi(): string;
    getMonthsInYear(): LunarMonth[];
  }

  export const Solar: {
    fromYmd(year: number, month: number, day: number): Solar;
    fromDate(date: Date): Solar;
  };

  export const Lunar: {
    fromYmd(year: number, month: number, day: number): Lunar;
  };

  export const LunarMonth: {
    fromYm(year: number, month: number): LunarMonth;
  };

  export const LunarYear: {
    fromYear(year: number): LunarYear;
  };

  /**
   * 静态黄历工具集：不依赖具体日期即可按「月干支 × 日干支」查表。
   * 本项目只用它枚举宜忌术语全集（择吉页分类网格）。
   */
  export interface LunarUtilApi {
    /** 六十甲子名称，index 0=甲子 … 59=癸亥。 */
    readonly JIA_ZI: readonly string[];
    /** 某「月干支 × 日干支」的宜列表。 */
    getDayYi(monthGanZhi: string, dayGanZhi: string): string[];
    /** 某「月干支 × 日干支」的忌列表。 */
    getDayJi(monthGanZhi: string, dayGanZhi: string): string[];
  }

  export const LunarUtil: LunarUtilApi;
}
