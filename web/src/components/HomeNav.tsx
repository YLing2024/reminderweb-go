import type { ReactNode } from 'react';
import { ArrowDownIcon, ArrowUpIcon, CakeIcon, CalendarIcon } from './icons';
import styles from './HomeNav.module.css';

export type HomeCategory = 'COUNTDOWN' | 'COUNTUP' | 'BIRTHDAY';

const ITEMS: Array<{ key: HomeCategory; label: string; icon: ReactNode }> = [
  { key: 'COUNTDOWN', label: '倒数日', icon: <ArrowDownIcon width={22} height={22} /> },
  { key: 'COUNTUP', label: '正数日', icon: <ArrowUpIcon width={22} height={22} /> },
  { key: 'BIRTHDAY', label: '生日', icon: <CakeIcon width={22} height={22} /> },
];

export function HomeNav({
  category,
  onChange,
  hidden = false,
  onOpenCalendar,
}: {
  category: HomeCategory;
  onChange: (next: HomeCategory) => void;
  hidden?: boolean;
  /**
   * 可选：提供后追加「日历」入口（对齐上游首页 pager 的日历页）。
   * 日历不是首页分类，因此独立成项、不参与 category 选中态。
   */
  onOpenCalendar?: () => void;
}) {
  return (
    <nav className={`${styles.nav} ${hidden ? styles.navHidden : ''}`} aria-label="首页分类">
      {ITEMS.map((item) => {
        const active = item.key === category;
        return (
          <button
            key={item.key}
            type="button"
            className={`${styles.item} ${active ? styles.itemActive : ''}`}
            aria-current={active ? 'page' : undefined}
            onClick={() => onChange(item.key)}
          >
            <span className={styles.icon}>{item.icon}</span>
            <span className={styles.label}>{item.label}</span>
          </button>
        );
      })}
      {onOpenCalendar !== undefined && (
        <button type="button" className={styles.item} onClick={onOpenCalendar}>
          <span className={styles.icon}>
            <CalendarIcon width={22} height={22} />
          </span>
          <span className={styles.label}>日历</span>
        </button>
      )}
    </nav>
  );
}
