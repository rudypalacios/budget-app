import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Card } from '@/components/ui/card';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { formatCurrency } from '@/lib/format-currency';
import type { DashboardSummary } from '@/lib/payment-summary';

export type PaymentSummaryStripProps = {
  summary: DashboardSummary;
  defaultCurrency: string;
};

// Panel redesign (fase 1, RN-PAN-F7, panel-v4 prototype): one compact line
// under the title — what is still to pay, and what income is still to come
// and when. Both figures come from summarizeDashboard.
export function PaymentSummaryStrip({ summary, defaultCurrency }: PaymentSummaryStripProps) {
  const { t } = useTranslation();
  const theme = useTheme();
  const next = summary.income.next;

  // An overdue income reads as overdue, never as a negative countdown.
  const nextText =
    next === null
      ? null
      : next.kind === 'overdue'
        ? t('payments.strip.incomeOverdue', { count: next.days })
        : next.kind === 'today'
          ? t('payments.strip.incomeToday')
          : t('payments.strip.incomeInDays', { count: next.days });

  return (
    <Card style={styles.strip}>
      <ThemedText type="caption">
        {t('payments.strip.toPay')}{' '}
        <ThemedText type="small" style={styles.figure}>
          {formatCurrency(summary.toPay, defaultCurrency)}
        </ThemedText>
      </ThemedText>
      <View style={styles.income}>
        <ThemedText type="caption">
          {t('payments.strip.income')}{' '}
          <ThemedText type="small" themeColor="success" style={styles.figure}>
            {`+${formatCurrency(summary.income.total, defaultCurrency)}`}
          </ThemedText>
        </ThemedText>
        {nextText !== null && (
          <ThemedText
            type="caption"
            style={next?.kind === 'overdue' ? { color: theme.danger } : undefined}
          >
            {nextText}
          </ThemedText>
        )}
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  strip: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    alignItems: 'center',
    columnGap: Spacing.three,
    rowGap: Spacing.one,
    paddingVertical: 10,
  },
  income: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.one,
  },
  figure: {
    fontWeight: 500,
  },
});
