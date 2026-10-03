import { useTranslation } from 'react-i18next';

import { ThemedText } from '@/components/themed-text';
import { ActionSheet } from '@/components/ui/action-sheet';
import { SheetButtons } from '@/components/ui/sheet-buttons';
import { GroupActionsSheet } from '@/features/settings/group-actions-sheet';
import { GroupNameSheet } from '@/features/settings/group-name-sheet';
import type { WithId } from '@/lib/firebase/firestore.types';
import { describeGroupUsage } from '@/lib/recurring-groups';
import { useExpensesStore } from '@/store/expenses';
import { useRecurringExpensesStore } from '@/store/recurring-expenses';
import {
  addRecurringGroup,
  archiveRecurringGroup,
  purgeRecurringGroup,
  renameRecurringGroup,
  trashRecurringGroup,
  unarchiveRecurringGroup,
} from '@/store/recurring-groups';
import { showToast } from '@/store/toast';
import type { RecurringGroup } from '@/types/firestore';

export type GroupSheet =
  | { kind: 'create' }
  | { kind: 'menu'; group: WithId<RecurringGroup> }
  | { kind: 'rename'; group: WithId<RecurringGroup> }
  | { kind: 'confirmDelete'; group: WithId<RecurringGroup> };

type GroupManagementSheetsProps = {
  sheet: GroupSheet | null;
  onSheetChange: (sheet: GroupSheet | null) => void;
};

// The sheets for managing a recurring group — create, the ⋮ menu, rename and
// delete — shared by the Recurring groups screen and the group headers on the
// Expenses tab, so both do the same thing the same way.
//
// Deleting is only possible while no expense, in any state, points at the
// group (see describeGroupUsage): a group with history can only be archived,
// so which expenses belonged to it is never lost. Archiving never touches the
// members: they keep their recurringGroupId, just render ungrouped while the
// group is archived, and are grouped again once it's reactivated.
//
// Writes aren't awaited (Firestore resolves them only on server ack, which
// never comes offline); a real rejection gets an error toast.
export function GroupManagementSheets({ sheet, onSheetChange }: GroupManagementSheetsProps) {
  const { t } = useTranslation();
  const expenses = useExpensesStore((state) => state.items);
  const recurringExpenses = useRecurringExpensesStore((state) => state.items);

  const close = () => onSheetChange(null);

  function onWriteFailed() {
    showToast(t('recurringGroups.saveFailed'));
  }

  function handleCreate(name: string) {
    addRecurringGroup(name).catch(() => showToast(t('recurringGroups.createFailed')));
    close();
    showToast(t('recurringGroups.created', { name: name.trim() }));
  }

  function handleRename(group: WithId<RecurringGroup>, name: string) {
    renameRecurringGroup(group.id, name).catch(onWriteFailed);
    close();
    showToast(t('recurringGroups.renamed', { name: name.trim() }));
  }

  function handleToggleActive(group: WithId<RecurringGroup>) {
    close();
    if (group.lifecycleState === 'active') {
      archiveRecurringGroup(group.id).catch(onWriteFailed);
      showToast(t('recurringGroups.nowArchived', { name: group.name }), {
        actions: [
          {
            label: t('common.undo'),
            onPress: () => unarchiveRecurringGroup(group.id).catch(onWriteFailed),
          },
        ],
      });
      return;
    }
    unarchiveRecurringGroup(group.id).catch(onWriteFailed);
    showToast(t('recurringGroups.nowActive', { name: group.name }));
  }

  // firestore.rules only allow deleting a group that's already 'trashed',
  // so this queues the trash update and then the delete. Both are queued
  // locally in order and reach the server in that order, so neither needs
  // awaiting — the delete sees the trashed state — and the pair survives
  // the app being closed while offline.
  function handleDelete(group: WithId<RecurringGroup>) {
    Promise.resolve()
      .then(() => {
        const trashed = trashRecurringGroup(group.id);
        const purged = purgeRecurringGroup(group.id);
        return Promise.all([trashed, purged]);
      })
      .catch(onWriteFailed);
    close();
    showToast(t('recurringGroups.deleted', { name: group.name }));
  }

  if (!sheet) return null;

  switch (sheet.kind) {
    case 'create':
      return (
        <GroupNameSheet
          title={t('recurringGroups.newGroupTitle')}
          initialName=""
          confirmLabel={t('common.create')}
          onConfirm={handleCreate}
          onClose={close}
        />
      );
    case 'rename':
      return (
        <GroupNameSheet
          key={sheet.group.id}
          title={t('recurringGroups.renameTitle')}
          initialName={sheet.group.name}
          confirmLabel={t('common.save')}
          onConfirm={(name) => handleRename(sheet.group, name)}
          onClose={close}
        />
      );
    case 'menu':
      return (
        <GroupActionsSheet
          key={sheet.group.id}
          group={sheet.group}
          referenceCount={
            describeGroupUsage(sheet.group.id, expenses, recurringExpenses).referenceCount
          }
          onRename={() => onSheetChange({ kind: 'rename', group: sheet.group })}
          onToggleActive={() => handleToggleActive(sheet.group)}
          onDelete={() => onSheetChange({ kind: 'confirmDelete', group: sheet.group })}
          onClose={close}
        />
      );
    case 'confirmDelete':
      return (
        <ActionSheet isOpen onClose={close} title={t('recurringGroups.confirmDeleteTitle')}>
          <ThemedText type="small" themeColor="textSecondary">
            {t('recurringGroups.confirmDeleteMessage', { name: sheet.group.name })}
          </ThemedText>
          <SheetButtons
            onCancel={close}
            confirmLabel={t('common.deletePermanently')}
            confirmVariant="danger"
            onConfirm={() => handleDelete(sheet.group)}
          />
        </ActionSheet>
      );
  }
}
