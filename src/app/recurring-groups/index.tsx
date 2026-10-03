import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { ScreenHeader } from '@/components/screen-header';
import { ScreenScroll } from '@/components/screen-scroll';
import { ThemedText } from '@/components/themed-text';
import { Button } from '@/components/ui/button';
import { IconButton } from '@/components/ui/icon-button';
import { Spacing } from '@/constants/theme';
import {
  GroupManagementSheets,
  type GroupSheet,
} from '@/features/settings/group-management-sheets';
import { SettingsCard } from '@/features/settings/settings-card';
import { SettingsRow } from '@/features/settings/settings-row';
import { SettingsSectionTitle } from '@/features/settings/settings-section-title';
import type { WithId } from '@/lib/firebase/firestore.types';
import { goBack } from '@/lib/navigation';
import { describeGroupUsage } from '@/lib/recurring-groups';
import { useExpensesStore } from '@/store/expenses';
import { useRecurringExpensesStore } from '@/store/recurring-expenses';
import { useRecurringGroupsStore } from '@/store/recurring-groups';
import type { RecurringGroup } from '@/types/firestore';

const SECTIONS = [
  { state: 'active', titleKey: 'recurringGroups.activeSection' },
  { state: 'archived', titleKey: 'recurringGroups.archivedSection' },
] as const;

// Recurring groups admin (Stage 18 redo, FR-21, data-model.md §11), laid out
// per the ajustes-v2 prototype: each group with its expense count and member
// names, and a ⋮ menu for Rename / Archive / Delete.
//
// Deleting is only possible while no expense, in any state, points at the
// group (see describeGroupUsage) — a group with history can only be
// archived, so which expenses belonged to it is never lost. Archiving never
// touches the members: they keep their recurringGroupId, just render
// ungrouped while the group is archived (buildDashboardSections only groups
// by active groups), and are grouped again once it's reactivated.
//
// Its sheets (create, menu, rename, delete) live in GroupManagementSheets,
// shared with the group headers on the Expenses tab.
export default function RecurringGroupsScreen() {
  const { t } = useTranslation();
  const groups = useRecurringGroupsStore((state) => state.items).filter(
    (group) => group.lifecycleState !== 'trashed',
  );
  const expenses = useExpensesStore((state) => state.items);
  const recurringExpenses = useRecurringExpensesStore((state) => state.items);

  const [sheet, setSheet] = useState<GroupSheet | null>(null);

  function renderRow(group: WithId<RecurringGroup>) {
    const usage = describeGroupUsage(group.id, expenses, recurringExpenses);
    return (
      <SettingsRow
        key={group.id}
        icon={{ ios: 'folder', android: 'folder', web: 'folder' }}
        title={group.name}
        subtitle={
          <View>
            <ThemedText type="caption">
              {t('recurringGroups.expenseCount', { count: usage.memberNames.length })}
            </ThemedText>
            {usage.memberNames.length > 0 && (
              <ThemedText type="caption">{usage.memberNames.join(', ')}</ThemedText>
            )}
          </View>
        }
        trailing={
          <IconButton
            name={{ ios: 'ellipsis', android: 'more_vert', web: 'more_vert' }}
            onPress={() => setSheet({ kind: 'menu', group })}
            accessibilityLabel={t('recurringGroups.actionsFor', { name: group.name })}
          />
        }
      />
    );
  }

  return (
    <ScreenScroll>
      <ScreenHeader title={t('recurringGroups.manageTitle')} onBack={() => goBack('/settings')} />

      <ThemedText type="small" themeColor="textSecondary">
        {t('recurringGroups.intro')}
      </ThemedText>
      <Button
        label={t('recurringGroups.newGroupAction')}
        onPress={() => setSheet({ kind: 'create' })}
        style={styles.addButton}
      />

      {groups.length === 0 ? (
        <ThemedText type="caption">{t('recurringGroups.empty')}</ThemedText>
      ) : (
        SECTIONS.map(({ state, titleKey }) => {
          const inSection = groups.filter((group) => group.lifecycleState === state);
          if (inSection.length === 0) return null;
          return (
            <View key={state} style={styles.section}>
              <SettingsSectionTitle title={t(titleKey)} />
              <SettingsCard>{inSection.map(renderRow)}</SettingsCard>
            </View>
          );
        })
      )}

      <GroupManagementSheets sheet={sheet} onSheetChange={setSheet} />
    </ScreenScroll>
  );
}

const styles = StyleSheet.create({
  addButton: {
    alignSelf: 'flex-start',
  },
  section: {
    gap: Spacing.one + 2,
  },
});
