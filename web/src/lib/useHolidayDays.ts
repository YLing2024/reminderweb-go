/**
 * 订阅节假日内存映射的 React Hook。
 *
 * 与 `useLunarReady` 同一模式：数据由 `lib/holiday` 的模块级单例持有，
 * 组件只读快照；同步流程完成后由 holiday 模块触发重渲染。
 * 对应上游 `HolidayManager.holidayDays: StateFlow` 的 `collectAsState()` 用法。
 */
import { useSyncExternalStore } from 'react';
import { getHolidayDays, subscribeHoliday, type HolidayMap } from './holiday';

/** 订阅当前节假日映射；数据变化时触发组件重渲染。 */
export function useHolidayDays(): HolidayMap {
  return useSyncExternalStore(subscribeHoliday, getHolidayDays, getHolidayDays);
}
