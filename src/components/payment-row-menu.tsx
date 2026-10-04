import type { SymbolViewProps } from 'expo-symbols';
import { useTranslation } from 'react-i18next';

import { ActionSheet } from '@/components/ui/action-sheet';
import { ActionSheetItem } from '@/components/ui/action-sheet-item';
import { Divider } from '@/components/ui/divider';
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
  items: PaymentRowMenuItem[];
  isOpen: boolean;
  onClose: () => void;
};

// Panel redesign (fase 1, panel-v4 prototype §9.2): a row's ⋮ menu is a
// bottom sheet whose rows carry an icon, a label and a one-line description.
// Callers only say *which* actions apply and what each does — wording, icon
// and order live here so the Dashboard and the Expenses tab's "Una vez" rows
// can't drift apart.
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

export function PaymentRowMenu({ row, items, isOpen, onClose }: PaymentRowMenuProps) {
  const { t } = useTranslation();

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

  return (
    <ActionSheet isOpen={isOpen} onClose={onClose} title={row.name}>
      {everyday}
      {everyday.length > 0 && removal.length > 0 && <Divider />}
      {removal}
    </ActionSheet>
  );
}
