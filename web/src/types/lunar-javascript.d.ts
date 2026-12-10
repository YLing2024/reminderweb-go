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
    getSolar(): Solar;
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
}
