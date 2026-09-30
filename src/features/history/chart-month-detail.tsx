import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { useTheme } from '@/hooks/use-theme';
import { formatCurrency, formatSignedCurrency } from '@/lib/format-currency';
import { formatMonthYear } from '@/lib/format-date';
import type { ChartMonth } from '@/lib/history-chart';

export type ChartMonthDetailProps = {
  month: ChartMonth;
  defaultCurrency: string;
};

// The month picked on the chart (historial-v3): its three figures and how
// spending compared to the budget. Announced when it changes, since picking
// a month on the chart updates it without moving focus.
export function ChartMonthDetail({ month, defaultCurrency }: ChartMonthDetailProps) {
  const { t, i18n } = useTranslation();
  const theme = useTheme();

  const label = capitalize(formatMonthYear(month.monthStart, i18n.language));

  return (
    <View
      style={[styles.detail, { borderTopColor: theme.border }]}
      accessibilityLiveRegion="polite"
      aria-live="polite"
    >
      <ThemedText type="smallBold">
        {month.isCurrent ? t('history.chart.detail.inProgress', { month: label }) : label}
      </ThemedText>
      <Figure
        label={t('history.chart.detail.income')}
        value={formatSignedCurrency(month.incomeTotal, defaultCurrency, { showPlus: true })}
        color="success"
      />
      <Figure
        label={t('history.chart.detail.expenses')}
        value={formatSignedCurrency(-month.expenseTotal, defaultCurrency)}
      />
      <Figure
        label={t('history.chart.detail.budgeted')}
        value={formatCurrency(month.budget, defaultCurrency)}
      />
      <View style={styles.notes}>
        <ComparisonNote month={month} defaultCurrency={defaultCurrency} />
        {month.isOutlier && <Note label={t('history.chart.detail.outlierNote')} tone="warning" />}
      </View>
    </View>
  );
}

function ComparisonNote({ month, defaultCurrency }: ChartMonthDetailProps) {
  const { t } = useTranslation();

  if (month.isCurrent) {
    return <Note label={t('history.chart.detail.inProgressNote')} tone="warning" />;
  }
  if (month.budget <= 0) {
    return <Note label={t('history.chart.detail.noBudget')} tone="neutral" />;
  }
  const difference = month.expenseTotal - month.budget;
  if (difference === 0) {
    return <Note label={t('history.chart.detail.exact')} tone="success" />;
  }
  const amount = formatCurrency(Math.abs(difference), defaultCurrency);
  const percent = String(Math.round((Math.abs(difference) / month.budget) * 1000) / 10);
  return difference > 0 ? (
    <Note label={t('history.chart.detail.over', { amount, percent })} tone="danger" />
  ) : (
    <Note label={t('history.chart.detail.under', { amount, percent })} tone="success" />
  );
}

// A tinted note under the figures. Not the shared Chip: its label stays on
// one line, and these sentences ("You spent Q 2,196.79 less than budgeted
// (22.4%)") need to wrap on a narrow phone.
const NOTE_SURFACE = {
  neutral: 'backgroundSelected',
  success: 'successSurface',
  warning: 'warningSurface',
  danger: 'dangerSurface',
} as const;

function Note({ label, tone }: { label: string; tone: keyof typeof NOTE_SURFACE }) {
  const theme = useTheme();
  return (
    <View style={[styles.note, { backgroundColor: theme[NOTE_SURFACE[tone]] }]}>
      <ThemedText type="caption" themeColor={tone === 'neutral' ? 'text' : tone}>
        {label}
      </ThemedText>
    </View>
  );
}

function Figure({
  label,
  value,
  color = 'text',
}: {
  label: string;
  value: string;
  color?: 'text' | 'success';
}) {
  return (
    <View style={styles.figure}>
      <ThemedText type="small" themeColor="textSecondary">
        {label}
      </ThemedText>
      <ThemedText type="smallBold" themeColor={color} style={styles.amount}>
        {value}
      </ThemedText>
    </View>
  );
}

function capitalize(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

const styles = StyleSheet.create({
  detail: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: 8,
    gap: 2,
  },
  figure: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 12,
  },
  amount: {
    fontVariant: ['tabular-nums'],
  },
  notes: {
    alignItems: 'flex-start',
    gap: 6,
    marginTop: 6,
  },
  note: {
    maxWidth: '100%',
    borderRadius: 12,
    paddingVertical: 3,
    paddingHorizontal: 10,
  },
});
