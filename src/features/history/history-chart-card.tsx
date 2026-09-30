import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { ActionSheet } from '@/components/ui/action-sheet';
import { Card } from '@/components/ui/card';
import { IconButton } from '@/components/ui/icon-button';
import { MinTouchTarget } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { formatCurrency, formatSignedCurrency } from '@/lib/format-currency';
import { formatMonthAbbreviation } from '@/lib/format-date';
import type { MonthlyPoint } from '@/lib/history-chart';

import { ExpenseBarChart } from './expense-bar-chart';

export type HistoryChartCardProps = {
  series: MonthlyPoint[];
  budget: number;
  defaultCurrency: string;
};

// "Últimos 6 meses" card (historial-v2): the bar chart plus an ⓘ button
// opening the notes and the chart's data as a table (Historial redesign §4.2).
export function HistoryChartCard({ series, budget, defaultCurrency }: HistoryChartCardProps) {
  const { t } = useTranslation();
  const [isInfoOpen, setIsInfoOpen] = useState(false);

  return (
    <Card style={styles.card}>
      <View style={styles.header}>
        <ThemedText type="smallBold" style={styles.title} accessibilityRole="header">
          {t('history.chart.title')}
        </ThemedText>
        <IconButton
          name={{ ios: 'info.circle', android: 'info', web: 'info' }}
          onPress={() => setIsInfoOpen(true)}
          accessibilityLabel={t('history.chart.infoLabel')}
          size={20}
          style={styles.infoButton}
        />
      </View>

      <ExpenseBarChart series={series} budget={budget} defaultCurrency={defaultCurrency} />

      <ChartInfoSheet
        isOpen={isInfoOpen}
        onClose={() => setIsInfoOpen(false)}
        series={series}
        budget={budget}
        defaultCurrency={defaultCurrency}
      />
    </Card>
  );
}

type ChartInfoSheetProps = HistoryChartCardProps & {
  isOpen: boolean;
  onClose: () => void;
};

// The textual alternative to the SVG chart: the same numbers as a table,
// with real table/row/header roles (aria roles on web) rather than bold
// text, so a screen reader can move through it by column.
function ChartInfoSheet({ isOpen, onClose, series, budget, defaultCurrency }: ChartInfoSheetProps) {
  const { t, i18n } = useTranslation();
  const theme = useTheme();
  const cellBorder = { borderTopColor: theme.border };

  return (
    <ActionSheet isOpen={isOpen} onClose={onClose} title={t('history.chartInfo.title')}>
      <ThemedText type="caption">{t('history.chartInfo.body')}</ThemedText>

      <View role="table" aria-label={t('history.chartInfo.tableCaption')}>
        <View role="row" style={styles.tableRow}>
          {(['month', 'expenses', 'income', 'net'] as const).map((column, index) => (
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
        {series.map((point) => (
          <View key={point.monthStart.getTime()} role="row" style={styles.tableRow}>
            <ThemedText
              role="rowheader"
              type="small"
              style={[styles.cell, styles.bodyCell, cellBorder]}
            >
              {formatMonthAbbreviation(point.monthStart, i18n.language)}
              {point.isCurrent ? '*' : ''}
            </ThemedText>
            <ThemedText
              role="cell"
              type="small"
              style={[styles.cell, styles.bodyCell, styles.numberCell, cellBorder]}
            >
              {formatCurrency(point.expenseTotal, defaultCurrency)}
            </ThemedText>
            <ThemedText
              role="cell"
              type="small"
              style={[styles.cell, styles.bodyCell, styles.numberCell, cellBorder]}
            >
              {formatCurrency(point.incomeTotal, defaultCurrency)}
            </ThemedText>
            <ThemedText
              role="cell"
              type="small"
              style={[styles.cell, styles.bodyCell, styles.numberCell, cellBorder]}
            >
              {formatSignedCurrency(point.net, defaultCurrency)}
            </ThemedText>
          </View>
        ))}
      </View>

      <ThemedText type="caption">
        {t('history.chartInfo.budgeted', { amount: formatCurrency(budget, defaultCurrency) })}
      </ThemedText>
    </ActionSheet>
  );
}

const styles = StyleSheet.create({
  card: {
    paddingBottom: 8,
    paddingHorizontal: 12,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 28,
  },
  title: {
    fontSize: 16,
  },
  // Full 44px target, pulled into the header's 28px row like the Budget
  // tab's ⓘ so it doesn't push the chart down.
  infoButton: {
    marginVertical: -(MinTouchTarget - 28) / 2,
    marginRight: -10,
    backgroundColor: 'transparent',
  },
  tableRow: {
    flexDirection: 'row',
  },
  cell: {
    flex: 1,
    paddingVertical: 4,
    paddingHorizontal: 4,
    fontSize: 12,
  },
  bodyCell: {
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  numberCell: {
    flex: 1.4,
    textAlign: 'right',
    fontVariant: ['tabular-nums'],
  },
});
