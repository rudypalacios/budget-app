import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { useTheme } from '@/hooks/use-theme';
import { formatCurrency, formatSignedCurrency } from '@/lib/format-currency';
import { formatDayMonth } from '@/lib/format-date';
import { historyDate } from '@/lib/history-ledger';
import type { PaymentRow } from '@/lib/payments-dashboard';

export type HistoryRowProps = {
  row: PaymentRow;
  categoryName: string;
  defaultCurrency: string;
  onPress: () => void;
  showDivider: boolean;
};

// One settled movement (historial-v2's `.hrow`): name, "19 sep · Category"
// (or "Omitido · Category"), and the signed amount in its own currency —
// plus the default-currency equivalent underneath when they differ. The
// whole row is one button opening the read-only detail sheet.
export function HistoryRow({
  row,
  categoryName,
  defaultCurrency,
  onPress,
  showDivider,
}: HistoryRowProps) {
  const { t, i18n } = useTranslation();
  const theme = useTheme();

  const isIncome = row.direction === 'income';
  const isForeign = row.currency !== defaultCurrency;
  const date = formatDayMonth(historyDate(row), i18n.language);
  const amount = formatSignedCurrency(isIncome ? row.amount : -row.amount, row.currency, {
    showPlus: isIncome,
  });

  const status = row.skipped
    ? t('history.row.statusSkipped')
    : t(isIncome ? 'history.row.statusReceived' : 'history.row.statusPaid', { date });
  const subtitle = [row.skipped ? t('history.row.skipped') : date, categoryName]
    .filter(Boolean)
    .join(' · ');

  // Money that came in reads green; paid expenses stay in the plain text
  // color and skipped rows are muted — nothing moved (historial-v2).
  const amountColor = row.skipped ? 'textSecondary' : isIncome ? 'success' : 'text';

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={t('history.row.a11y', {
        name: row.name,
        status,
        category: categoryName,
        amount,
      })}
      style={({ pressed }) => [
        styles.row,
        showDivider && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: theme.border },
        pressed && { backgroundColor: theme.backgroundSelected },
      ]}
    >
      {/* Name and amount on the first row, pinned to the top so they line up;
          the date and category under them span the full width. */}
      <View style={styles.topLine}>
        <ThemedText type="smallBold" style={styles.name}>
          {row.name}
        </ThemedText>
        <View style={styles.amount}>
          <ThemedText type="smallBold" themeColor={amountColor} style={styles.amountText}>
            {amount}
          </ThemedText>
          {isForeign && (
            <ThemedText type="caption">
              {formatCurrency(row.amountInDefaultCurrency, defaultCurrency)}
            </ThemedText>
          )}
        </View>
      </View>
      <ThemedText type="caption">{subtitle}</ThemedText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    gap: 2,
    justifyContent: 'center',
    minHeight: 64,
    paddingVertical: 12,
    paddingHorizontal: 14,
  },
  topLine: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
  },
  name: {
    flex: 1,
    minWidth: 0,
    fontSize: 15,
  },
  amount: {
    alignItems: 'flex-end',
  },
  amountText: {
    fontSize: 15,
  },
});
