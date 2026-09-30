import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Card } from '@/components/ui/card';
import { IconButton } from '@/components/ui/icon-button';
import { MinTouchTarget } from '@/constants/theme';
import type { HistoryChart } from '@/lib/history-chart';

import { ChartInfoSheet } from './chart-info-sheet';
import { ChartMonthDetail } from './chart-month-detail';
import { IncomeExpenseChart } from './income-expense-chart';
import { SuggestedBudgetTiles } from './suggested-budget-tiles';

export type HistoryChartCardProps = {
  chart: HistoryChart;
  defaultCurrency: string;
};

// "Últimos 6 meses" (historial-v3 mockup): what a month really costs next to
// the current budget, the income/expense/budget chart, and the detail of the
// month picked on it. The ⓘ opens the notes and the same data as a table.
export function HistoryChartCard({ chart, defaultCurrency }: HistoryChartCardProps) {
  const { t } = useTranslation();
  const [isInfoOpen, setIsInfoOpen] = useState(false);
  // Starts on the last closed month — the current one is still in progress,
  // so it's the least telling one to show first.
  const [selectedIndex, setSelectedIndex] = useState(Math.max(chart.months.length - 2, 0));
  const selectedMonth = chart.months[selectedIndex];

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

      <SuggestedBudgetTiles
        suggested={chart.suggested.amount}
        currentBudget={chart.currentBudget}
        defaultCurrency={defaultCurrency}
      />

      <IncomeExpenseChart
        months={chart.months}
        suggested={chart.suggested.amount}
        defaultCurrency={defaultCurrency}
        selectedIndex={selectedIndex}
        onSelect={setSelectedIndex}
      />

      {selectedMonth && (
        <ChartMonthDetail month={selectedMonth} defaultCurrency={defaultCurrency} />
      )}

      <ChartInfoSheet
        isOpen={isInfoOpen}
        onClose={() => setIsInfoOpen(false)}
        chart={chart}
        defaultCurrency={defaultCurrency}
      />
    </Card>
  );
}

const styles = StyleSheet.create({
  card: {
    paddingBottom: 10,
    paddingHorizontal: 12,
    gap: 10,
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
  // tab's ⓘ so it doesn't push the content down.
  infoButton: {
    marginVertical: -(MinTouchTarget - 28) / 2,
    marginRight: -10,
    backgroundColor: 'transparent',
  },
});
