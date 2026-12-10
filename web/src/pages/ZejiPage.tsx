/**
 * 择吉页（对齐上游 `ui/calendar/ZejiScreen.kt`）。
 *
 * 结构：提示行 → 「宜」「忌」两区，各按术语分类分组（chip 流式排布）→ 顶部分类快捷跳转；
 * 右上角搜索按术语名/白话释义过滤并高亮关键词。
 * 交互：点 chip 进择吉详情；长按 chip 弹释义（Web 端用 450ms 长按模拟上游长按气泡）。
 *
 * 依赖：术语全集来自 `zejiTerms`（历法库静态查表并集，首次约几十毫秒，模块内缓存）。
 */
import { useMemo, useRef, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowBackIcon, CloseIcon, SearchIcon } from '../components/icons';
import { IconButton } from '../components/ui';
import { ExplanationBubble } from '../components/ExplanationBubble';
import { TERM_CATEGORY_ORDER, tabooCategory, tabooExplanation, type TermCategory } from '../lib/almanac-terms';
import { zejiGroups, zejiTerms } from '../lib/zeji';
import styles from './ZejiPage.module.css';

interface SearchEntry {
  term: string;
  recommended: boolean;
}

/** 分类快捷跳转锚点 id。 */
function anchorId(recommended: boolean, category: TermCategory): string {
  return `zeji-${recommended ? 'r' : 'a'}-${category}`;
}

/** 择吉页入口；术语全集一次计算后由模块缓存。 */
export default function ZejiPage() {
  const navigate = useNavigate();
  const recommendedTerms = useMemo(() => zejiTerms(true), []);
  const avoidedTerms = useMemo(() => zejiTerms(false), []);
  const groups = useMemo(
    () => [...zejiGroups(true), ...zejiGroups(false)],
    [],
  );
  const [query, setQuery] = useState('');
  const [searchActive, setSearchActive] = useState(false);
  const [held, setHeld] = useState<string | null>(null);

  const normalized = query.trim();
  const results = useMemo(() => {
    if (normalized === '') return [];
    const entries: SearchEntry[] = [
      ...recommendedTerms.map((term) => ({ term, recommended: true })),
      ...avoidedTerms.map((term) => ({ term, recommended: false })),
    ];
    return entries
      .filter((entry) => {
        const explanation = tabooExplanation(entry.term) ?? '';
        return entry.term.includes(normalized) || explanation.includes(normalized);
      })
      .sort((a, b) => {
        // 名称命中的排在释义命中之前；同组按分类顺序，再按词典序（与上游一致）。
        const aByTerm = a.term.includes(normalized) ? 0 : 1;
        const bByTerm = b.term.includes(normalized) ? 0 : 1;
        if (aByTerm !== bByTerm) return aByTerm - bByTerm;
        const aCategory = TERM_CATEGORY_ORDER.indexOf(tabooCategory(a.term));
        const bCategory = TERM_CATEGORY_ORDER.indexOf(tabooCategory(b.term));
        if (aCategory !== bCategory) return aCategory - bCategory;
        return a.term < b.term ? -1 : a.term > b.term ? 1 : 0;
      });
  }, [normalized, recommendedTerms, avoidedTerms]);

  const openDetail = (term: string, recommended: boolean) => {
    navigate(`/zeji/${encodeURIComponent(term)}?recommended=${recommended ? 1 : 0}`);
  };

  const jumpToGroup = (recommended: boolean, category: TermCategory) => {
    const element = document.getElementById(anchorId(recommended, category));
    // jsdom 没有 scrollIntoView；真实浏览器正常滚动。
    if (typeof element?.scrollIntoView === 'function') {
      element.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const hint = `共 ${recommendedTerms.length + avoidedTerms.length} 项宜忌事件，点按事件查看可选日子，长按查看释义`;

  return (
    <div className={styles.page}>
      <div className={styles.content}>
        <header className={styles.topBar}>
          <IconButton label="返回黄历" onClick={() => navigate('/almanac')}>
            <ArrowBackIcon />
          </IconButton>
          <h1 className={styles.title}>择日</h1>
          <div className={styles.actions}>
            <IconButton
              label={searchActive ? '关闭搜索' : '搜索'}
              onClick={() => {
                setHeld(null);
                setSearchActive((value) => !value);
                if (searchActive) setQuery('');
              }}
            >
              {searchActive ? <CloseIcon /> : <SearchIcon />}
            </IconButton>
          </div>
        </header>

        {searchActive && (
          <div className={styles.searchField}>
            <SearchIcon width={18} height={18} />
            <input
              className={styles.searchInput}
              value={query}
              placeholder="搜索名称或白话解释…"
              aria-label="搜索宜忌事项"
              autoFocus
              onChange={(event) => setQuery(event.target.value)}
            />
            {query !== '' && (
              <button type="button" className={styles.clearButton} aria-label="清空搜索" onClick={() => setQuery('')}>
                <CloseIcon width={16} height={16} />
              </button>
            )}
          </div>
        )}

        {normalized !== '' ? (
          <section className={styles.searchResults} aria-label="搜索结果">
            {results.length === 0 ? (
              <p className={styles.empty}>未找到匹配「{normalized}」的事项</p>
            ) : (
              results.map((entry) => (
                <SearchResultCard
                  key={`${entry.term}_${entry.recommended}`}
                  term={entry.term}
                  recommended={entry.recommended}
                  query={normalized}
                  onClick={() => openDetail(entry.term, entry.recommended)}
                />
              ))
            )}
          </section>
        ) : (
          <>
            <p className={styles.hint}>{hint}</p>

            <nav className={styles.categoryNav} aria-label="分类快捷跳转">
              {groups.map((group) => (
                <button
                  key={`${group.recommended ? 'r' : 'a'}_${group.category}`}
                  type="button"
                  className={styles.categoryJump}
                  onClick={() => jumpToGroup(group.recommended, group.category)}
                >
                  {`${group.recommended ? '宜' : '忌'}·${group.categoryLabel}`}
                </button>
              ))}
            </nav>

            <SectionHeader recommended label="宜" summary="适合操办的事情" />
            {groups
              .filter((group) => group.recommended)
              .map((group) => (
                <CategoryGroup
                  key={anchorId(true, group.category)}
                  id={anchorId(true, group.category)}
                  recommended
                  label={group.categoryLabel}
                  terms={group.terms}
                  held={held}
                  onHeldChange={setHeld}
                  onOpenDetail={openDetail}
                />
              ))}

            <SectionHeader recommended={false} label="忌" summary="不宜操办的事情" />
            {groups
              .filter((group) => !group.recommended)
              .map((group) => (
                <CategoryGroup
                  key={anchorId(false, group.category)}
                  id={anchorId(false, group.category)}
                  recommended={false}
                  label={group.categoryLabel}
                  terms={group.terms}
                  held={held}
                  onHeldChange={setHeld}
                  onOpenDetail={openDetail}
                />
              ))}
          </>
        )}
      </div>
    </div>
  );
}

function SectionHeader({ recommended, label, summary }: { recommended: boolean; label: string; summary: string }) {
  return (
    <div className={`${styles.sectionHeader} ${recommended ? '' : styles.sectionSpacing}`}>
      <span className={`${styles.sectionBadge} ${recommended ? styles.sectionBadgeRecommend : styles.sectionBadgeAvoid}`}>
        {label}
      </span>
      <span className={styles.sectionSummary}>{summary}</span>
    </div>
  );
}

function CategoryGroup({
  id,
  recommended,
  label,
  terms,
  held,
  onHeldChange,
  onOpenDetail,
}: {
  id: string;
  recommended: boolean;
  label: string;
  terms: string[];
  held: string | null;
  onHeldChange: (key: string | null) => void;
  onOpenDetail: (term: string, recommended: boolean) => void;
}) {
  return (
    <section id={id} className={styles.group} aria-label={`${recommended ? '宜' : '忌'}·${label}`}>
      <div className={styles.groupHeader}>
        <span className={`${styles.groupDot} ${recommended ? styles.dotRecommend : styles.dotAvoid}`} />
        <span className={styles.groupTitle}>{label}</span>
        <span className={styles.groupCount}>{`${terms.length} 项`}</span>
      </div>
      <div className={styles.chipFlow}>
        {terms.map((term) => (
          <ZejiTermChip
            key={term}
            term={term}
            recommended={recommended}
            held={held === `${recommended ? 'r' : 'a'}_${term}`}
            onHoldChange={(active) => onHeldChange(active ? `${recommended ? 'r' : 'a'}_${term}` : null)}
            onClick={() => onOpenDetail(term, recommended)}
          />
        ))}
      </div>
    </section>
  );
}

const LONG_PRESS_MS = 450;

function ZejiTermChip({
  term,
  recommended,
  held,
  onHoldChange,
  onClick,
}: {
  term: string;
  recommended: boolean;
  held: boolean;
  onHoldChange: (active: boolean) => void;
  onClick: () => void;
}) {
  const anchorRef = useRef<HTMLButtonElement>(null);
  const timerRef = useRef<number | null>(null);
  const longPressedRef = useRef(false);
  const explanation = tabooExplanation(term);

  const clearTimer = () => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  };

  return (
    <>
      <button
        ref={anchorRef}
        type="button"
        className={`${styles.chip} ${held ? styles.chipHeld : ''}`}
        title={explanation ?? undefined}
        onPointerDown={() => {
          if (explanation === null) return;
          longPressedRef.current = false;
          clearTimer();
          timerRef.current = window.setTimeout(() => {
            longPressedRef.current = true;
            onHoldChange(true);
          }, LONG_PRESS_MS);
        }}
        onPointerUp={clearTimer}
        onPointerLeave={() => {
          clearTimer();
          onHoldChange(false);
        }}
        onPointerCancel={() => {
          clearTimer();
          onHoldChange(false);
        }}
        onClick={() => {
          // 长按已弹出释义时，抬手不再进详情（与上游松手收起气泡一致）。
          if (longPressedRef.current) {
            longPressedRef.current = false;
            return;
          }
          onHoldChange(false);
          onClick();
        }}
        aria-label={`${recommended ? '宜' : '忌'} ${term}`}
      >
        {term}
      </button>
      {explanation !== null && (
        <ExplanationBubble
          open={held}
          anchor={anchorRef.current}
          title={term}
          text={explanation}
          onClose={() => onHoldChange(false)}
        />
      )}
    </>
  );
}

function SearchResultCard({
  term,
  recommended,
  query,
  onClick,
}: {
  term: string;
  recommended: boolean;
  query: string;
  onClick: () => void;
}) {
  const explanation = tabooExplanation(term);
  return (
    <button type="button" className={styles.resultCard} onClick={onClick}>
      <span className={styles.resultHead}>
        <span className={`${styles.resultBadge} ${recommended ? styles.resultRecommend : styles.resultAvoid}`}>
          {recommended ? '宜' : '忌'}
        </span>
        <span className={styles.resultTerm}>{highlight(term, query)}</span>
      </span>
      {explanation !== null && <span className={styles.resultExplain}>{highlight(explanation, query)}</span>}
    </button>
  );
}

/** 把命中关键词的片段包成 `<mark>`（大小写不敏感，空查询原样返回）。 */
function highlight(text: string, query: string): ReactNode {
  if (query === '') return text;
  const lowerText = text.toLowerCase();
  const lowerQuery = query.toLowerCase();
  const parts: React.ReactNode[] = [];
  let cursor = 0;
  let index = lowerText.indexOf(lowerQuery, cursor);
  while (index >= 0) {
    if (index > cursor) parts.push(text.slice(cursor, index));
    parts.push(
      <mark key={`${index}_${parts.length}`} className={styles.mark}>
        {text.slice(index, index + query.length)}
      </mark>,
    );
    cursor = index + query.length;
    index = lowerText.indexOf(lowerQuery, cursor);
  }
  if (cursor < text.length) parts.push(text.slice(cursor));
  return parts;
}
