import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { ActionSheet } from '@/components/ui/action-sheet';
import { useTheme } from '@/hooks/use-theme';
import { formatCurrency, formatSignedCurrency } from '@/lib/format-currency';
import { formatMonthAbbreviation } from '@/lib/format-date';
import type { HistoryChart } from '@/lib/history-chart';

export type ChartInfoSheetProps = {
  isOpen: boolean;
  onClose: () => void;
  chart: HistoryChart;
  defaultCurrency: string;
};

const COLUMNS = ['month', 'income', 'expenses', 'budget', 'difference'] as const;

// The chart's notes and its textual alternative: every value as a table,
// with real table/row/header roles (aria roles on web) rather than bold
// text, so a screen reader can move through it by column.
export function ChartInfoSheet({ isOpen, onClose, chart, defaultCurrency }: ChartInfoSheetProps) {
  const { t, i18n } = useTranslation();
  const theme = useTheme();
  const bodyCell = [styles.cell, styles.bodyCell, { borderTopColor: theme.border }];
  const numberCell = [...bodyCell, styles.numberCell];
  const hasOutlier = chart.months.some((month) => month.isOutlier);
  const { amount, monthsUsed, monthsConsidered } = chart.suggested;

  return (
    <ActionSheet isOpen={isOpen} onClose={onClose} title={t('history.chartInfo.title')}>
      <ThemedText type="caption">{t('history.chartInfo.body')}</ThemedText>
      <ThemedText type="caption">{t('history.chartInfo.budgetNote')}</ThemedText>

      <View role="table" aria-label={t('history.chartInfo.tableCaption')}>
        <View role="row" style={styles.row}>
          {COLUMNS.map((column, index) => (
            <ThemedText
              key={column}
              role="columnheader"
              type="caption"
              style={[styles.cell, index > 0 && styles.numberCell]}
            >
              {t(`history.chartInfo.${column}`)}
            </ThemedText>
          ))}
        </View>
        {chart.months.map((month) => {
          const difference = month.expenseTotal - month.budget;
          // The current month is still in progress and a month without a
          // budget has nothing to compare against — no difference for either.
          const showDifference = !month.isCurrent && month.budget > 0;
          return (
            <View key={month.monthStart.getTime()} role="row" style={styles.row}>
              <ThemedText role="rowheader" type="small" style={bodyCell}>
                {formatMonthAbbreviation(month.monthStart, i18n.language)}
                {month.isCurrent ? '*' : ''}
                {month.isOutlier ? ' †' : ''}
              </ThemedText>
              <ThemedText role="cell" type="small" style={numberCell}>
                {formatCurrency(month.incomeTotal, defaultCurrency)}
              </ThemedText>
              <ThemedText role="cell" type="small" style={numberCell}>
                {formatCurrency(month.expenseTotal, defaultCurrency)}
              </ThemedText>
              <ThemedText role="cell" type="small" style={numberCell}>
                {formatCurrency(month.budget, defaultCurrency)}
              </ThemedText>
              <ThemedText
                role="cell"
                type="small"
                themeColor={!showDifference ? 'text' : difference > 0 ? 'danger' : 'success'}
                style={numberCell}
              >
                {showDifference
                  ? formatSignedCurrency(difference, defaultCurrency, { showPlus: true })
                  : '—'}
              </ThemedText>
            </View>
          );
        })}
      </View>

      <ThemedText type="caption">
        {amount === null
          ? t('history.chartInfo.noSuggestion')
          : t('history.chartInfo.suggested', {
              amount: formatCurrency(amount, defaultCurrency),
              used: monthsUsed,
              count: monthsConsidered,
            })}
      </ThemedText>
      {hasOutlier && <ThemedText type="caption">{t('history.chartInfo.outlierNote')}</ThemedText>}
    </ActionSheet>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
  },
  cell: {
    flex: 1,
    paddingVertical: 4,
    paddingHorizontal: 3,
    fontSize: 12,
  },
  bodyCell: {
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  numberCell: {
    flex: 1.5,
    textAlign: 'right',
    fontVariant: ['tabular-nums'],
  },
});
