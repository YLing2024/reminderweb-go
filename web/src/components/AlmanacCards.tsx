/**
 * 黄历详情页的信息卡片组（对齐上游 `AlmanacDetailScreen.kt` 的三个卡片）。
 *
 * - `AlmanacTabooCard`：宜/忌词条 + 进择日按钮（上游 AlmanacTabooCard）。
 * - `AlmanacInfoCard`：值神/星宿/建除/五行、吉神凶煞、冲煞胎神、五方位、彭祖百忌
 *   （上游 AlmanacInfoCard + InfoCell/DirectionCell/InfoChipSection）。
 * - `HourLuckCard`：十二时辰吉凶（上游 HourLuckCard）。
 *
 * 不变量：所有可解释项点击后只弹一个气泡（由父级 `expandedKey` 控制），
 * 未收录释义的项保持不可点，不出现「暂无释义」。
 */
import { useRef, useState } from 'react';
import { ExplainChip } from './ExplainChip';
import { ExplanationBubble } from './ExplanationBubble';
import type { FullAlmanac, HourLuck } from '../lib/almanac-detail';
import {
  clashExplanation,
  dayGodExplanation,
  directionGodExplanation,
  dutyExplanation,
  fetusExplanation,
  godExplanation,
  pengZuExplanation,
  soundExplanation,
  xiuExplanation,
} from '../lib/almanac-explain';
import { tabooExplanation } from '../lib/almanac-terms';
import styles from './AlmanacCards.module.css';

/** 宜忌卡 props。 */
export interface AlmanacTabooCardProps {
  recommends: string[];
  avoids: string[];
  /** 点击「择日」进入择吉页。 */
  onZejiClick: () => void;
}

/** 宜忌卡：词条点击弹白话气泡，底部进择日。 */
export function AlmanacTabooCard({ recommends, avoids, onZejiClick }: AlmanacTabooCardProps) {
  const [expanded, setExpanded] = useState<string | null>(null);
  const toggle = (key: string) => setExpanded((current) => (current === key ? null : key));
  return (
    <section className={styles.card} aria-label="宜忌">
      <TabooRow label="宜" tone="recommend" terms={recommends} expanded={expanded} onToggle={toggle} onDismiss={() => setExpanded(null)} />
      <TabooRow label="忌" tone="avoid" terms={avoids} expanded={expanded} onToggle={toggle} onDismiss={() => setExpanded(null)} />
      <button type="button" className={styles.zejiButton} onClick={onZejiClick}>
        择日
      </button>
    </section>
  );
}

function TabooRow({
  label,
  tone,
  terms,
  expanded,
  onToggle,
  onDismiss,
}: {
  label: '宜' | '忌';
  tone: 'recommend' | 'avoid';
  terms: string[];
  expanded: string | null;
  onToggle: (key: string) => void;
  onDismiss: () => void;
}) {
  if (terms.length === 0) return null;
  return (
    <div className={styles.tabooRow}>
      <span className={`${styles.badge} ${tone === 'recommend' ? styles.badgeRecommend : styles.badgeAvoid}`}>{label}</span>
      <div className={styles.chipFlow}>
        {terms.map((term) => {
          const key = `taboo:${label}:${term}`;
          return (
            <ExplainChip
              key={key}
              text={term}
              explanation={tabooExplanation(term)}
              expanded={expanded === key}
              onToggle={() => onToggle(key)}
              onDismiss={onDismiss}
            />
          );
        })}
      </div>
    </div>
  );
}

/** 黄历信息卡 props。 */
export interface AlmanacInfoCardProps {
  almanac: FullAlmanac;
}

/** 黄历信息卡：单值格整格可点，吉神/凶神与彭祖逐词条点击。 */
export function AlmanacInfoCard({ almanac }: AlmanacInfoCardProps) {
  const [expanded, setExpanded] = useState<string | null>(null);
  const toggle = (key: string) => setExpanded((current) => (current === key ? null : key));
  const dismiss = () => setExpanded(null);

  return (
    <section className={styles.card} aria-label="黄历信息">
      <div className={styles.cardHeader}>
        <h2 className={styles.cardTitle}>黄历信息</h2>
        <span className={styles.cardHint}>点击查看释义</span>
      </div>

      <div className={styles.cellGrid}>
        <InfoCell
          label="值神"
          value={`${almanac.dayGod}(${almanac.ecliptic})`}
          explanation={dayGodExplanation(almanac.dayGod, almanac.ecliptic)}
          expanded={expanded === 'day_god'}
          onToggle={() => toggle('day_god')}
          onDismiss={dismiss}
        />
        <InfoCell
          label="星宿"
          value={`${almanac.xiuStar}(${almanac.xiuLuck})`}
          explanation={xiuExplanation(almanac.xiuName, almanac.xiuSevenStar, almanac.xiuAnimal, almanac.xiuZone, almanac.xiuLuck)}
          expanded={expanded === 'xiu'}
          onToggle={() => toggle('xiu')}
          onDismiss={dismiss}
          bubbleTitle="星宿"
        />
        <InfoCell
          label="建除"
          value={`${almanac.duty}执位`}
          explanation={dutyExplanation(almanac.duty)}
          expanded={expanded === 'duty'}
          onToggle={() => toggle('duty')}
          onDismiss={dismiss}
        />
        <InfoCell
          label="五行"
          value={almanac.sound}
          explanation={soundExplanation(almanac.sound, almanac.dayGanzhi)}
          expanded={expanded === 'sound'}
          onToggle={() => toggle('sound')}
          onDismiss={dismiss}
        />
      </div>

      <InfoChipSection
        label="吉神宜趋"
        entries={almanac.auspiciousGods}
        prefix="god"
        explanation={godExplanation}
        expanded={expanded}
        onToggle={toggle}
        onDismiss={dismiss}
      />
      <InfoChipSection
        label="凶神宜忌"
        entries={almanac.inauspiciousGods}
        prefix="god"
        explanation={godExplanation}
        expanded={expanded}
        onToggle={toggle}
        onDismiss={dismiss}
      />

      <div className={styles.cellGrid}>
        <InfoCell
          label="冲煞"
          value={`${almanac.clashZodiac}(${almanac.clashGanzhi}) ${almanac.shaDirection}`}
          explanation={clashExplanation(almanac.dayGanzhi, almanac.clashZodiac, almanac.clashGanzhi, almanac.shaDirection)}
          expanded={expanded === 'clash'}
          onToggle={() => toggle('clash')}
          onDismiss={dismiss}
        />
        <InfoCell
          label="胎神"
          value={almanac.fetus}
          explanation={fetusExplanation(almanac.fetus)}
          expanded={expanded === 'fetus'}
          onToggle={() => toggle('fetus')}
          onDismiss={dismiss}
        />
      </div>

      <div className={styles.directionRow}>
        <DirectionCell label="财神" direction={almanac.caiShen} expanded={expanded === 'cai'} onToggle={() => toggle('cai')} onDismiss={dismiss} />
        <DirectionCell label="喜神" direction={almanac.xiShen} expanded={expanded === 'xi'} onToggle={() => toggle('xi')} onDismiss={dismiss} />
        <DirectionCell label="福神" direction={almanac.fuShen} expanded={expanded === 'fu'} onToggle={() => toggle('fu')} onDismiss={dismiss} />
        <DirectionCell label="阳贵" direction={almanac.yangGui} expanded={expanded === 'yang_gui'} onToggle={() => toggle('yang_gui')} onDismiss={dismiss} />
        <DirectionCell label="阴贵" direction={almanac.yinGui} expanded={expanded === 'yin_gui'} onToggle={() => toggle('yin_gui')} onDismiss={dismiss} />
      </div>

      <InfoChipSection
        label="彭祖百忌"
        entries={[almanac.pengZuStem, almanac.pengZuBranch]}
        prefix="pengzu"
        explanation={pengZuExplanation}
        expanded={expanded}
        onToggle={toggle}
        onDismiss={dismiss}
      />
    </section>
  );
}

function InfoCell({
  label,
  value,
  explanation,
  expanded,
  onToggle,
  onDismiss,
  bubbleTitle,
}: {
  label: string;
  value: string;
  explanation: string;
  expanded: boolean;
  onToggle: () => void;
  onDismiss: () => void;
  bubbleTitle?: string;
}) {
  const anchorRef = useRef<HTMLButtonElement>(null);
  return (
    <>
      <button
        ref={anchorRef}
        type="button"
        className={`${styles.infoCell} ${expanded ? styles.infoCellActive : ''}`}
        aria-expanded={expanded}
        onClick={onToggle}
      >
        <span className={styles.cellLabel}>{label}</span>
        <span className={styles.cellValue}>{value.trim() === '' ? '—' : value}</span>
      </button>
      <ExplanationBubble
        open={expanded}
        anchor={anchorRef.current}
        title={bubbleTitle ?? label}
        text={explanation}
        onClose={onDismiss}
      />
    </>
  );
}

function DirectionCell({
  label,
  direction,
  expanded,
  onToggle,
  onDismiss,
}: {
  label: string;
  direction: string;
  expanded: boolean;
  onToggle: () => void;
  onDismiss: () => void;
}) {
  const anchorRef = useRef<HTMLButtonElement>(null);
  return (
    <>
      <button
        ref={anchorRef}
        type="button"
        className={`${styles.directionCell} ${expanded ? styles.infoCellActive : ''}`}
        aria-expanded={expanded}
        onClick={onToggle}
      >
        <span className={styles.cellLabel}>{label}</span>
        <span className={styles.directionValue}>{direction}</span>
      </button>
      <ExplanationBubble
        open={expanded}
        anchor={anchorRef.current}
        title={label}
        text={directionGodExplanation(label)}
        onClose={onDismiss}
      />
    </>
  );
}

function InfoChipSection({
  label,
  entries,
  prefix,
  explanation,
  expanded,
  onToggle,
  onDismiss,
}: {
  label: string;
  entries: string[];
  prefix: string;
  explanation: (name: string) => string | null;
  expanded: string | null;
  onToggle: (key: string) => void;
  onDismiss: () => void;
}) {
  return (
    <div className={styles.chipSection}>
      <span className={styles.sectionLabel}>{label}</span>
      <div className={styles.chipFlow}>
        {entries.length === 0 ? (
          <ExplainChip text="—" explanation={null} expanded={false} onToggle={() => undefined} onDismiss={() => undefined} />
        ) : (
          entries.map((name) => {
            const key = `${prefix}:${name}`;
            return (
              <ExplainChip
                key={key}
                text={name}
                explanation={explanation(name)}
                expanded={expanded === key}
                onToggle={() => onToggle(key)}
                onDismiss={onDismiss}
              />
            );
          })
        )}
      </div>
    </div>
  );
}

/** 时辰吉凶卡 props。 */
export interface HourLuckCardProps {
  hours: HourLuck[];
  /** 当前时辰索引；非今天传 -1。 */
  highlightIndex: number;
}

/** 时辰吉凶卡：十二列竖排「干支 + 吉凶」，当前时辰高亮，点列看钟点与宜忌。 */
export function HourLuckCard({ hours, highlightIndex }: HourLuckCardProps) {
  const [expanded, setExpanded] = useState<number | null>(null);
  return (
    <section className={styles.card} aria-label="十二时辰">
      <div className={styles.cardHeader}>
        <h2 className={styles.cardTitle}>时辰</h2>
        <span className={styles.legend}>
          <span className={styles.dotLucky} />
          吉
          <span className={styles.dotUnlucky} />
          凶
        </span>
      </div>
      <div className={styles.hourGrid}>
        {hours.map((hour, index) => (
          <HourColumn
            key={hour.branchIndex}
            hour={hour}
            highlighted={index === highlightIndex}
            expanded={expanded === index}
            onToggle={() => setExpanded((current) => (current === index ? null : index))}
            onDismiss={() => setExpanded(null)}
          />
        ))}
      </div>
    </section>
  );
}

function HourColumn({
  hour,
  highlighted,
  expanded,
  onToggle,
  onDismiss,
}: {
  hour: HourLuck;
  highlighted: boolean;
  expanded: boolean;
  onToggle: () => void;
  onDismiss: () => void;
}) {
  const anchorRef = useRef<HTMLButtonElement>(null);
  const lines = [hour.timeRange, `宜：${hour.recommends.join(' ')}`, `忌：${hour.avoids.join(' ')}`];
  return (
    <>
      <button
        ref={anchorRef}
        type="button"
        className={`${styles.hourColumn} ${highlighted ? styles.hourHighlighted : ''} ${expanded ? styles.hourExpanded : ''}`}
        aria-label={`${hour.ganZhi}时 ${hour.lucky ? '吉' : '凶'}`}
        aria-expanded={expanded}
        onClick={onToggle}
      >
        <span className={styles.hourGan}>{hour.ganZhi.charAt(0)}</span>
        <span className={styles.hourZhi}>{hour.ganZhi.charAt(1)}</span>
        <span className={`${styles.hourLuck} ${hour.lucky ? styles.lucky : styles.unlucky} ${highlighted ? styles.hourLuckOnPrimary : ''}`}>
          {hour.lucky ? '吉' : '凶'}
        </span>
      </button>
      <ExplanationBubble
        open={expanded}
        anchor={anchorRef.current}
        title={hour.ganZhi}
        text={lines.join('\n')}
        onClose={onDismiss}
      />
    </>
  );
}
