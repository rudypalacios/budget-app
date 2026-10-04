import { useTranslation } from 'react-i18next';

import { ActionSheet } from '@/components/ui/action-sheet';
import { ActionSheetItem } from '@/components/ui/action-sheet-item';
import { Divider } from '@/components/ui/divider';

export type PaymentGroupMenuProps = {
  groupName: string;
  onRename: () => void;
  onDissolve: () => void;
  onClose: () => void;
};

// Panel redesign (fase 2, panel-v4 §9.2): a group's ⋮ menu has only what
// belongs to this month's view — rename it, or dissolve it for this month.
// Archiving/deleting the group itself lives in Gastos (RN-PAN-D10).
export function PaymentGroupMenu({
  groupName,
  onRename,
  onDissolve,
  onClose,
}: PaymentGroupMenuProps) {
  const { t } = useTranslation();

  return (
    <ActionSheet isOpen onClose={onClose} title={groupName}>
      <ActionSheetItem
        icon={{ ios: 'pencil', android: 'edit', web: 'edit' }}
        label={t('payments.menu.rename')}
        description={t('payments.menu.renameDescription')}
        onPress={onRename}
      />
      <Divider />
      <ActionSheetItem
        icon={{ ios: 'folder.badge.minus', android: 'folder_off', web: 'folder_off' }}
        label={t('payments.menu.dissolve')}
        description={t('payments.menu.dissolveDescription')}
        onPress={onDissolve}
      />
    </ActionSheet>
  );
}
