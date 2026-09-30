import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet } from 'react-native';

import { ScreenHeader } from '@/components/screen-header';
import { ScreenScroll } from '@/components/screen-scroll';
import { ThemedText } from '@/components/themed-text';
import { HistoryChartCard } from '@/features/history/history-chart-card';
import { HistoryDetailSheet } from '@/features/history/history-detail-sheet';
import { HistoryFilterSheet } from '@/features/history/history-filter-sheet';
import { HistoryMonthGroup } from '@/features/history/history-month-group';
import { HistoryToolbar } from '@/features/history/history-toolbar';
import { usePullToRefresh } from '@/hooks/use-pull-to-refresh';
import { categoryDisplayName } from '@/lib/category-display';
import { computeBudgetLine, computeMonthlySeries } from '@/lib/history-chart';
import { filterHistoryRows, type HistoryTypeFilter } from '@/lib/history-filters';
import { buildHistoryRows, groupHistoryByMonth } from '@/lib/history-ledger';
import { buildPaymentRows } from '@/lib/payments-dashboard';
import { useCategoriesStore } from '@/store/categories';
import { useExpensesStore } from '@/store/expenses';
import { useIncomesStore } from '@/store/incomes';
import { useRecurringGroupsStore } from '@/store/recurring-groups';
import { runRecurringGeneration } from '@/store/recurring-generation';
import { useSessionStore } from '@/store/session';
import { useUserSettingsStore } from '@/store/user-settings';

// History tab (Historial redesign, .claude/design/pages/03-historial.md +
// prototypes/historial-v2.html): a read-only ledger of everything already
// paid, received or skipped. Chart of the last 6 months, search + type
// filter, month accordion, and a detail sheet per row. Nothing here writes
// data — by owner decision, History only shows what happened.
export default function HistoryScreen() {
  const { t } = useTranslation();
  const expenses = useExpensesStore((state) => state.items);
  const incomes = useIncomesStore((state) => state.items);
  const categories = useCategoriesStore((state) => state.items);
  const groups = useRecurringGroupsStore((state) => state.items);
  const defaultCurrency = useUserSettingsStore((state) => state.data?.defaultCurrency ?? 'GTQ');
  const uid = useSessionStore((state) => state.uid);
  const { refreshing, onRefresh } = usePullToRefresh(() => uid && runRecurringGeneration(uid));

  const [type, setType] = useState<HistoryTypeFilter>('all');
  const [query, setQuery] = useState('');
  const [isFilterOpen, setIsFilterOpen] = useState(false);
  const [openRowId, setOpenRowId] = useState<string | null>(null);
  // Only the months the user toggled; the rest follow the default below.
  const [expandedOverrides, setExpandedOverrides] = useState<Record<number, boolean>>({});

  const historyRows = useMemo(
    () => buildHistoryRows(buildPaymentRows(expenses, incomes)),
    [expenses, incomes],
  );
  const categoryNameById = useMemo(
    () =>
      Object.fromEntries(
        categories.map((category) => [category.id, categoryDisplayName(category)]),
      ),
    [categories],
  );
  const series = useMemo(() => computeMonthlySeries(historyRows), [historyRows]);
  const budget = useMemo(() => computeBudgetLine(categories), [categories]);

  const trimmedQuery = query.trim();
  const isFiltering = type !== 'all' || trimmedQuery !== '';
  const visibleRows = filterHistoryRows(historyRows, { type, query }, categoryNameById);
  const months = groupHistoryByMonth(visibleRows);

  const openRow = historyRows.find((row) => row.id === openRowId) ?? null;
  const openRowGroup = openRow?.recurringGroupId
    ? groups.find(
        (group) => group.id === openRow.recurringGroupId && group.lifecycleState === 'active',
      )
    : undefined;

  function isExpanded(monthStart: Date, index: number): boolean {
    const override = expandedOverrides[monthStart.getTime()];
    if (override !== undefined) return override;
    // While searching/filtering every month opens, so matches aren't hidden
    // in collapsed months. Otherwise only the most recent one starts open,
    // so the list doesn't grow into one long scroll (fix/ux-polish-round-4).
    return isFiltering || index === 0;
  }

  function emptyMessage(): string | null {
    if (historyRows.length === 0) return t('history.empty.none');
    if (visibleRows.length > 0) return null;
    return trimmedQuery !== ''
      ? t('history.empty.noResults', { query: trimmedQuery })
      : t('history.empty.noType');
  }
  const empty = emptyMessage();

  return (
    <ScreenScroll refreshing={refreshing} onRefresh={onRefresh}>
      <ScreenHeader title={t('history.title')} />

      <HistoryChartCard series={series} budget={budget} defaultCurrency={defaultCurrency} />

      <HistoryToolbar
        query={query}
        onQueryChange={setQuery}
        type={type}
        onOpenFilter={() => setIsFilterOpen(true)}
        onClearType={() => setType('all')}
      />

      {/* A live region, so clearing the filter chip or typing a query tells
          a screen reader what's now shown (§8). Only rendered when there's
          something to say, as in the prototype, so it adds no blank gap. */}
      {(empty !== null || isFiltering) && (
        <ThemedText
          type="caption"
          accessibilityLiveRegion="polite"
          aria-live="polite"
          style={styles.status}
        >
          {empty ?? t('history.results', { count: visibleRows.length })}
        </ThemedText>
      )}

      {months.map((month, index) => {
        const key = month.monthStart.getTime();
        const expanded = isExpanded(month.monthStart, index);
        return (
          <HistoryMonthGroup
            key={key}
            month={month}
            expanded={expanded}
            onToggle={() => setExpandedOverrides((current) => ({ ...current, [key]: !expanded }))}
            categoryNameById={categoryNameById}
            defaultCurrency={defaultCurrency}
            onOpenRow={(row) => setOpenRowId(row.id)}
          />
        );
      })}

      <HistoryFilterSheet
        isOpen={isFilterOpen}
        onClose={() => setIsFilterOpen(false)}
        selected={type}
        onSelect={setType}
      />

      <HistoryDetailSheet
        row={openRow}
        onClose={() => setOpenRowId(null)}
        categoryName={openRow ? (categoryNameById[openRow.categoryId] ?? '') : ''}
        groupName={openRowGroup?.name ?? null}
        defaultCurrency={defaultCurrency}
      />
    </ScreenScroll>
  );
}

const styles = StyleSheet.create({
  status: {
    marginHorizontal: 2,
  },
});
