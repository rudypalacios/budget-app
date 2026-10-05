import type { SymbolViewProps } from 'expo-symbols';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { ActionSheet } from '@/components/ui/action-sheet';
import { ActionSheetItem } from '@/components/ui/action-sheet-item';
import { Button } from '@/components/ui/button';
import { Divider } from '@/components/ui/divider';
import { Spacing } from '@/constants/theme';
import { formatCurrency } from '@/lib/format-currency';
import { formatDayMonth } from '@/lib/format-date';
import type { PaymentDetail } from '@/lib/payment-detail';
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
  defaultCurrency: string;
  // The main button: pay/receive a pending row, or undo a paid one. A skipped
  // row has none — "Reactivar este mes" is already among its actions.
  primary: { label: string; onPress: () => void } | null;
  items: PaymentRowMenuItem[];
  isOpen: boolean;
  onClose: () => void;
};

// A row's detail sheet (Panel redesign, v6 mockup): tapping a row opens a
// bottom sheet with what the list no longer shows — date, category, kind,
// group — the main pay/undo button, and the row's actions. The actions are the
// old ⋮ menu's, moved here unchanged: callers only say *which* apply and what
// each does — wording, icon and order live here so the Dashboard and the
// Expenses tab's "Una vez" rows can't drift apart.
const ICONS: Record<PaymentRowMenuAction, SymbolViewProps['name']> = {
  edit: { ios: 'pencil', android: 'edit', web: 'edit' },
  payOther: { ios: 'checkmark', android: 'check', web: 'check' },
  skip: { ios: 'forward.end', android: 'skip_next', web: 'skip_next' },
  unskip: { ios: 'arrow.uturn.backward', android: 'undo', web: 'undo' },
  group: { ios: 'folder.badge.plus', android: 'create_new_folder', web: 'create_new_folder' },
  ungroup: { ios: 'folder.badge.minus', android: 'folder_off', web: 'folder_off' },
  editRecurring: { ios: 'repeat', android: 'repeat', web: 'repeat' },
  archive: { ios: 'archivebox', android: 'archive', web: 'archive' },
  delete: { ios: 'trash', android: 'delete', web: 'delete' },
};

// Everyday actions first, then — after a separator — the ones that take the
// row out of the list.
const ACTION_ORDER: PaymentRowMenuAction[] = [
  'edit',
  'payOther',
  'skip',
  'unskip',
  'group',
  'ungroup',
];
const REMOVAL_ORDER: PaymentRowMenuAction[] = ['editRecurring', 'archive', 'delete'];

export function PaymentRowMenu({
  row,
  detail,
  amountLine,
  defaultCurrency,
  primary,
  items,
  isOpen,
  onClose,
}: PaymentRowMenuProps) {
  const { t, i18n } = useTranslation();

  const labels: Record<PaymentRowMenuAction, { label: string; description?: string }> = {
    edit: { label: t('common.edit') },
    payOther: {
      label: t('payments.menu.payOther'),
      description: t('payments.menu.payOtherDescription'),
    },
    skip: { label: t('payments.menu.skip'), description: t('payments.menu.skipDescription') },
    unskip: { label: t('payments.menu.unskip'), description: t('payments.menu.unskipDescription') },
    group: { label: t('recurringGroups.rowAction') },
    ungroup: {
      label: t('payments.menu.ungroup'),
      description: t('payments.menu.ungroupDescription'),
    },
    editRecurring: {
      label: t('payments.menu.editRecurring'),
      description: t(
        row.direction === 'income'
          ? 'payments.menu.editRecurringIncome'
          : 'payments.menu.editRecurringExpense',
      ),
    },
    archive: { label: t('common.archive'), description: t('payments.menu.archiveDescription') },
    delete: { label: t('common.delete'), description: t('payments.menu.deleteDescription') },
  };

  function renderItems(order: PaymentRowMenuAction[]) {
    return order.flatMap((action) => {
      const item = items.find((candidate) => candidate.action === action);
      if (!item) return [];
      return [
        <ActionSheetItem
          key={action}
          icon={ICONS[action]}
          label={labels[action].label}
          description={item.disabledReason ?? labels[action].description}
          disabled={item.disabledReason !== undefined}
          tone={action === 'delete' ? 'danger' : 'default'}
          onPress={() => {
            // Close first: the action may navigate away or open another
            // sheet, and this one must not linger underneath it.
            onClose();
            item.onPress();
          }}
        />,
      ];
    });
  }

  const everyday = renderItems(ACTION_ORDER);
  const removal = renderItems(REMOVAL_ORDER);

  const isIncome = row.direction === 'income';
  const dateLabel =
    detail.dateKind === 'paid'
      ? t(isIncome ? 'payments.detail.receivedOn' : 'payments.detail.paidOn')
      : t('payments.detail.dueOn');
  const dateText = detail.date
    ? formatDayMonth(detail.date, i18n.language)
    : t('payments.detail.noDate');
  // [label, value] pairs. The due-or-late wording stays on the row itself, so
  // the sheet only adds what the list leaves out.
  const facts: [string, string][] = [
    [dateLabel, dateText],
    [t('payments.detail.category'), detail.categoryName],
    [
      t('payments.detail.type'),
      [
        detail.isRecurring ? t('payments.detail.recurring') : t('payments.detail.oneTime'),
        detail.isEstimate ? t('payments.detail.variable') : null,
      ]
        .filter(Boolean)
        .join(' · '),
    ],
  ];
  if (detail.groupName) facts.push([t('payments.detail.group'), detail.groupName]);
  if (detail.convertedAmount !== null) {
    facts.push([
      t('payments.detail.converted'),
      formatCurrency(detail.convertedAmount, defaultCurrency),
    ]);
  }

  return (
    <ActionSheet isOpen={isOpen} onClose={onClose} title={row.name}>
      <ThemedText type="default" style={styles.amount}>
        {amountLine}
      </ThemedText>
      <View style={styles.facts}>
        {facts.map(([label, value]) => (
          <View key={label} style={styles.fact}>
            <ThemedText type="small" themeColor="textSecondary">
              {label}
            </ThemedText>
            <ThemedText type="small" style={styles.factValue}>
              {value}
            </ThemedText>
          </View>
        ))}
      </View>
      {primary && (
        <Button
          label={primary.label}
          variant={detail.state === 'paid' ? 'secondary' : 'primary'}
          onPress={() => {
            onClose();
            primary.onPress();
          }}
        />
      )}
      <Divider />
      {everyday}
      {everyday.length > 0 && removal.length > 0 && <Divider />}
      {removal}
    </ActionSheet>
  );
}

const styles = StyleSheet.create({
  amount: {
    fontWeight: 500,
  },
  facts: {
    gap: Spacing.two,
  },
  fact: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: Spacing.three,
  },
  factValue: {
    flexShrink: 1,
    textAlign: 'right',
  },
});
