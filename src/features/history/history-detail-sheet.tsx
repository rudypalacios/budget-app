import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { ActionSheet } from '@/components/ui/action-sheet';
import { getCurrencySymbol } from '@/constants/currencies';
import { useTheme } from '@/hooks/use-theme';
import { formatCurrency } from '@/lib/format-currency';
import { formatDayMonth } from '@/lib/format-date';
import type { PaymentRow } from '@/lib/payments-dashboard';

export type HistoryDetailSheetProps = {
  row: PaymentRow | null;
  onClose: () => void;
  categoryName: string;
  // Name of the row's recurring group, only when that group is still active.
  groupName: string | null;
  defaultCurrency: string;
};

// Read-only detail of one settled movement (Historial redesign §6.1).
// History is a record of what already happened, so — by owner decision —
// this sheet has no actions: no edit, undo or reactivate. Corrections
// happen from the screens that own the record.
export function HistoryDetailSheet({
  row,
  onClose,
  categoryName,
  groupName,
  defaultCurrency,
}: HistoryDetailSheetProps) {
  const { t, i18n } = useTranslation();

  if (!row) return null;

  const isIncome = row.direction === 'income';
  const isForeign = row.currency !== defaultCurrency;
  const typeLabel = `${t(isIncome ? 'history.detail.income' : 'history.detail.expense')} · ${t(
    row.kind === 'recurringInstance' ? 'history.detail.recurring' : 'history.detail.oneTime',
  )}`;
  const defaultSymbol = getCurrencySymbol(defaultCurrency);

  return (
    <ActionSheet isOpen onClose={onClose} title={row.name}>
      <View>
        <DetailRow label={t('history.detail.type')} value={typeLabel} isFirst />
        <DetailRow label={t('history.detail.category')} value={categoryName} />
        {groupName && <DetailRow label={t('history.detail.group')} value={groupName} />}
        <DetailRow
          label={t('history.detail.due')}
          value={formatDayMonth(row.date, i18n.language)}
        />
        {row.skipped ? (
          // Nothing was paid, so there's no payment date or amount to show.
          <DetailRow
            label={t('history.detail.status')}
            value={t('history.detail.skippedThisMonth')}
          />
        ) : (
          <>
            {row.paidDate && (
              <DetailRow
                label={t(isIncome ? 'history.detail.receivedOn' : 'history.detail.paidOn')}
                value={formatDayMonth(row.paidDate, i18n.language)}
              />
            )}
            <DetailRow
              label={t('history.detail.amount')}
              value={formatCurrency(row.amount, row.currency)}
            />
            {isForeign && (
              <>
                <DetailRow
                  label={t(isIncome ? 'history.detail.receivedIn' : 'history.detail.paidIn', {
                    currency: defaultSymbol,
                  })}
                  value={formatCurrency(row.amountInDefaultCurrency, defaultCurrency)}
                />
                {row.amount > 0 && (
                  // Derived from the two stored amounts rather than read
                  // from exchangeRateToDefault, which PaymentRow doesn't
                  // carry — the two agree, since amountInDefaultCurrency is
                  // always amount × that rate.
                  <DetailRow
                    label={t('history.detail.rate')}
                    value={(row.amountInDefaultCurrency / row.amount).toFixed(4)}
                  />
                )}
              </>
            )}
          </>
        )}
      </View>
    </ActionSheet>
  );
}

function DetailRow({
  label,
  value,
  isFirst = false,
}: {
  label: string;
  value: string;
  isFirst?: boolean;
}) {
  const theme = useTheme();
  return (
    <View
      style={[
        styles.row,
        !isFirst && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: theme.border },
      ]}
    >
      <ThemedText type="small" themeColor="textSecondary">
        {label}
      </ThemedText>
      <ThemedText type="smallBold" style={styles.value}>
        {value}
      </ThemedText>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 12,
    paddingVertical: 8,
  },
  value: {
    flexShrink: 1,
    textAlign: 'right',
  },
});
