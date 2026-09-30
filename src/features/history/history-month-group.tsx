import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import { ExpandChevron } from '@/components/category-budget-card';
import { ThemedText } from '@/components/themed-text';
import { Card } from '@/components/ui/card';
import { MinTouchTarget } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { formatSignedCurrency } from '@/lib/format-currency';
import type { HistoryMonth } from '@/lib/history-ledger';
import type { PaymentRow } from '@/lib/payments-dashboard';

import { HistoryRow } from './history-row';

export type HistoryMonthGroupProps = {
  month: HistoryMonth;
  expanded: boolean;
  onToggle: () => void;
  categoryNameById: Record<string, string>;
  defaultCurrency: string;
  onOpenRow: (row: PaymentRow) => void;
};

// "septiembre de 2026" / "September 2026". Intl's long Spanish form is
// exactly the prototype's label, unlike the Budget tab's subtitle.
function formatMonthLabel(date: Date, language: string): string {
  const locale = language === 'es' ? 'es' : 'en';
  return new Intl.DateTimeFormat(locale, { month: 'long', year: 'numeric' }).format(date);
}

// One month of the ledger (historial-v2): a header button with the month's
// net and a chevron, and — when expanded — a card opening with the month's
// received/paid totals and count, followed by its rows. Totals cover the
// rows shown, so they follow the active filter/search.
export function HistoryMonthGroup({
  month,
  expanded,
  onToggle,
  categoryNameById,
  defaultCurrency,
  onOpenRow,
}: HistoryMonthGroupProps) {
  const { t, i18n } = useTranslation();
  const theme = useTheme();

  const label = formatMonthLabel(month.monthStart, i18n.language);
  const net = formatSignedCurrency(month.net, defaultCurrency, { showPlus: true });

  return (
    <View style={styles.group}>
      <Pressable
        onPress={onToggle}
        accessibilityRole="button"
        accessibilityState={{ expanded }}
        accessibilityLabel={t(expanded ? 'history.month.collapse' : 'history.month.expand', {
          month: label,
          net,
        })}
        style={styles.header}
      >
        <ThemedText type="smallBold" style={styles.monthLabel}>
          {label}
        </ThemedText>
        <View style={styles.headerEnd}>
          <ThemedText
            type="smallBold"
            themeColor={month.net < 0 ? 'danger' : 'success'}
            style={styles.net}
          >
            {net}
          </ThemedText>
          <ExpandChevron expanded={expanded} color={theme.textSecondary} />
        </View>
      </Pressable>

      {expanded && (
        <Card style={styles.card}>
          <ThemedText type="caption" style={[styles.totals, { borderBottomColor: theme.border }]}>
            {t('history.month.received')}{' '}
            <ThemedText type="caption" themeColor="success">
              {formatSignedCurrency(month.received, defaultCurrency, { showPlus: true })}
            </ThemedText>
            {' · '}
            {t('history.month.paid')}{' '}
            <ThemedText type="caption" themeColor="danger">
              {formatSignedCurrency(-month.paid, defaultCurrency)}
            </ThemedText>
            {' · '}
            {t('history.month.movements', { count: month.rows.length })}
          </ThemedText>
          {month.rows.map((row, index) => (
            <HistoryRow
              key={row.id}
              row={row}
              categoryName={categoryNameById[row.categoryId] ?? ''}
              defaultCurrency={defaultCurrency}
              onPress={() => onOpenRow(row)}
              showDivider={index > 0}
            />
          ))}
        </Card>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  group: {
    gap: 6,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    minHeight: MinTouchTarget,
    paddingHorizontal: 2,
  },
  monthLabel: {
    flex: 1,
    fontSize: 16,
  },
  headerEnd: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  net: {
    fontSize: 15,
    fontVariant: ['tabular-nums'],
  },
  // Rows run edge to edge with their own padding, like the prototype.
  card: {
    paddingVertical: 0,
    paddingHorizontal: 0,
    overflow: 'hidden',
  },
  totals: {
    fontSize: 12,
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
});
