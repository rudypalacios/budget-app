import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View, type ViewStyle } from 'react-native';
import type { ReactNode } from 'react';

import { ThemedText } from '@/components/themed-text';
import { ActionSheet } from '@/components/ui/action-sheet';
import { Button } from '@/components/ui/button';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { formatCurrency } from '@/lib/format-currency';
import { formatDayMonth } from '@/lib/format-date';
import { dueStatusText, type PaymentDetail } from '@/lib/payment-detail';
import type { PaymentRow } from '@/lib/payments-dashboard';

export type PaymentRowMenuAction =
  | 'edit'
  | 'payOther'
  | 'skip'
  | 'unskip'
  | 'group'
  | 'ungroup'
  | 'editRecurring'
  | 'archive'
  | 'delete';

export type PaymentRowMenuItem = {
  action: PaymentRowMenuAction;
  onPress: () => void;
  // Keeps the action visible but unavailable, saying why in its description
  // (e.g. the statement remainder can't leave its group from the Panel).
  disabledReason?: string;
};

export type PaymentRowMenuProps = {
  row: PaymentRow;
  detail: PaymentDetail;
  // The amount as the row shows it ("≈ −Q 324.80").
  amountLine: string;
  // The category icon, shown beside the name in the sheet's header.
  leading: ReactNode;
  defaultCurrency: string;
  // The main button: pay/receive a pending row, or undo a paid one. A skipped
  // row has none — "Reactivar este mes" is already among its actions.
  primary: { label: string; onPress: () => void } | null;
  items: PaymentRowMenuItem[];
  isOpen: boolean;
  onClose: () => void;
};

// A row's detail sheet (Panel redesign, panel-v6 mockup): tapping a row opens
// a bottom sheet with what the list no longer shows — date, status, category,
// kind, group — the main pay/undo button, and the row's actions as a plain
// list. The actions are the old ⋮ menu's, moved here unchanged: callers only
// say *which* apply — wording and order live here so the Dashboard and the
// Expenses tab's "Una vez" rows can't drift apart.

// The mockup's order: pay differently, edit, regroup, skip, then the ones that
// take the row out of the list.
const ACTION_ORDER: PaymentRowMenuAction[] = [
  'payOther',
  'edit',
  'group',
  'ungroup',
  'skip',
  'unskip',
  'editRecurring',
  'archive',
  'delete',
];
// Both take the row out of the list, so both read as destructive (mockup).
const DESTRUCTIVE: PaymentRowMenuAction[] = ['archive', 'delete'];

export function PaymentRowMenu({
  row,
  detail,
  amountLine,
  leading,
  defaultCurrency,
  primary,
  items,
  isOpen,
  onClose,
}: PaymentRowMenuProps) {
  const { t, i18n } = useTranslation();
  const theme = useTheme();

  const labels: Record<PaymentRowMenuAction, string> = {
    edit: t('common.edit'),
    payOther: t('payments.menu.payOther'),
    skip: t('payments.menu.skip'),
    unskip: t('payments.menu.unskip'),
    group: t('payments.menu.moveToGroup'),
    ungroup: t('payments.menu.ungroup'),
    editRecurring: t('payments.menu.editRecurring'),
    archive: t('common.archive'),
    delete: t('common.delete'),
  };

  const isIncome = row.direction === 'income';
  const dateLabel =
    detail.dateKind === 'paid'
      ? t(isIncome ? 'payments.detail.receivedOn' : 'payments.detail.paidOn')
      : t('payments.detail.dueOn');
  const dateText = detail.date
    ? formatDayMonth(detail.date, i18n.language)
    : t('payments.detail.noDate');

  // The status only says something for a row still open; a paid one already
  // says so through its date line.
  const statusText =
    detail.state === 'skipped'
      ? t('payments.status.skipped')
      : detail.state === 'paid'
        ? null
        : detail.state === 'upcoming'
          ? null // the "Vence" line above already says it
          : dueStatusText(detail.due, t, detail.date ?? new Date(), i18n.language);
  const statusColor =
    detail.state === 'overdue'
      ? theme.danger
      : detail.state === 'today'
        ? theme.warning
        : undefined;

  const kindText = [
    detail.isRecurring ? t('payments.detail.recurring') : t('payments.detail.oneTime'),
    detail.frequency === 'monthly' ? t('payments.detail.monthly') : null,
    detail.isEstimate ? t('payments.detail.variable') : null,
  ]
    .filter(Boolean)
    .join(' · ');

  type Fact = { label: string; value: string; color?: string };
  // Grouping only exists for expenses, so an income has no "Grupo" line.
  const facts: Fact[] = [
    { label: dateLabel, value: dateText },
    ...(statusText !== null
      ? [{ label: t('payments.detail.state'), value: statusText, color: statusColor }]
      : []),
    { label: t('payments.detail.category'), value: detail.categoryName },
    { label: t('payments.detail.type'), value: kindText },
    ...(isIncome ? [] : [{ label: t('payments.detail.group'), value: detail.groupName ?? '—' }]),
    ...(detail.convertedAmount !== null
      ? [
          {
            label: t('payments.detail.converted'),
            value: formatCurrency(detail.convertedAmount, defaultCurrency),
          },
        ]
      : []),
  ];

  const actions = ACTION_ORDER.flatMap((action) => {
    const item = items.find((candidate) => candidate.action === action);
    return item ? [{ action, item }] : [];
  });

  const header = (
    <View style={styles.top}>
      {leading}
      <ThemedText type="default" style={styles.name}>
        {row.name}
      </ThemedText>
      <ThemedText type="default" style={styles.amount}>
        {amountLine}
      </ThemedText>
    </View>
  );

  return (
    <ActionSheet isOpen={isOpen} onClose={onClose} title={row.name} header={header}>
      {/* One block, so the sheet's own spacing between children doesn't open
          gaps between the facts, the button and the actions. */}
      <View>
        <View style={styles.facts}>
          {facts.map((fact, index) => (
            <View
              key={fact.label}
              style={[
                styles.fact,
                index > 0 && {
                  borderTopColor: theme.border,
                  borderTopWidth: StyleSheet.hairlineWidth,
                },
              ]}
            >
              <ThemedText type="small" themeColor="textSecondary">
                {fact.label}
              </ThemedText>
              <ThemedText
                type="small"
                style={[styles.factValue, fact.color ? { color: fact.color } : undefined]}
              >
                {fact.value}
              </ThemedText>
            </View>
          ))}
        </View>

        {primary && (
          <Button
            label={row.paid ? primary.label : `✓ ${primary.label}`}
            variant={detail.state === 'paid' ? 'secondary' : 'primary'}
            onPress={() => {
              onClose();
              primary.onPress();
            }}
            style={styles.primary}
          />
        )}

        <View style={styles.actions}>
          {actions.map(({ action, item }) => {
            const isDisabled = item.disabledReason !== undefined;
            return (
              <Pressable
                key={action}
                onPress={() => {
                  // Close first: the action may navigate away or open another
                  // sheet, and this one must not linger underneath it.
                  onClose();
                  item.onPress();
                }}
                disabled={isDisabled}
                accessibilityRole="button"
                accessibilityLabel={
                  item.disabledReason ? `${labels[action]}, ${item.disabledReason}` : labels[action]
                }
                accessibilityState={{ disabled: isDisabled }}
                style={({ pressed }) => [
                  styles.action,
                  { borderTopColor: theme.border },
                  pressed && { backgroundColor: theme.backgroundSelected },
                  isDisabled && styles.disabled,
                ]}
              >
                <View style={styles.actionText}>
                  <ThemedText
                    type="small"
                    style={DESTRUCTIVE.includes(action) ? { color: theme.danger } : undefined}
                  >
                    {labels[action]}
                  </ThemedText>
                  {item.disabledReason && (
                    <ThemedText type="caption">{item.disabledReason}</ThemedText>
                  )}
                </View>
                <ThemedText
                  type="small"
                  style={DESTRUCTIVE.includes(action) ? { color: theme.danger } : undefined}
                  themeColor={DESTRUCTIVE.includes(action) ? undefined : 'textSecondary'}
                >
                  ›
                </ThemedText>
              </Pressable>
            );
          })}
        </View>
      </View>
    </ActionSheet>
  );
}

const styles = StyleSheet.create({
  top: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two + Spacing.one,
  },
  name: {
    flex: 1,
    fontWeight: 500,
  },
  amount: {
    fontWeight: 500,
    fontVariant: ['tabular-nums'],
  },
  facts: {
    marginBottom: Spacing.two,
  },
  fact: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'baseline',
    gap: Spacing.three,
    paddingVertical: Spacing.two + 1,
  },
  factValue: {
    flexShrink: 1,
    textAlign: 'right',
  },
  primary: {
    marginTop: Spacing.two,
  },
  actions: {
    marginTop: Spacing.two,
  },
  action: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: Spacing.two + Spacing.one,
    paddingHorizontal: Spacing.half,
    borderTopWidth: StyleSheet.hairlineWidth,
  } satisfies ViewStyle,
  actionText: {
    flex: 1,
    gap: Spacing.half,
  },
  disabled: {
    opacity: 0.45,
  },
});
