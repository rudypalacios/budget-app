import { router } from 'expo-router';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { useSharedValue } from 'react-native-reanimated';

import { GroupHeaderRow } from '@/components/group-header-row';
import type { PaymentRowMenuItem } from '@/components/payment-row-menu';
import { PaymentRowItem } from '@/components/payment-row-item';
import {
  RecurringDefinitionRowItem,
  toGroupableRecurringExpense,
  type GroupableRecurringExpense,
} from '@/components/recurring-definition-row-item';
import { ScreenHeader } from '@/components/screen-header';
import { ScreenScroll } from '@/components/screen-scroll';
import { ThemedText } from '@/components/themed-text';
import { Card } from '@/components/ui/card';
import { Divider } from '@/components/ui/divider';
import { Fab } from '@/components/ui/fab';
import { GroupPickerDialog } from '@/components/ui/group-picker-dialog';
import type { OverflowMenuItem } from '@/components/ui/overflow-menu';
import { SectionHeader } from '@/components/ui/section-header';
import { Spacing } from '@/constants/theme';
import { StopExpenseSheet } from '@/features/expenses/stop-expense-sheet';
import {
  GroupManagementSheets,
  type GroupSheet,
} from '@/features/settings/group-management-sheets';
import { usePullToRefresh } from '@/hooks/use-pull-to-refresh';
import { openInstanceThisMonth } from '@/lib/expense-instances';
import { formatCurrency } from '@/lib/format-currency';
import type { WithId } from '@/lib/firebase/firestore.types';
import { expenseToPaymentRow, type PaymentRow } from '@/lib/payments-dashboard';
import {
  groupRowsIntoSections,
  type GroupableItem,
  type GroupSection,
} from '@/lib/recurring-groups';
import {
  findGroupRemainder,
  isStatementRemainder,
  resolveDefinitionAmount,
} from '@/lib/statement-remainder';
import { useCategoriesStore } from '@/store/categories';
import {
  applyChangeToOpenInstance,
  setExpenseGroupId,
  setExpensePaid,
  useExpensesStore,
} from '@/store/expenses';
import { runRecurringGeneration } from '@/store/recurring-generation';
import {
  recomputeStaleBudgetRecommendations,
  updateRecurringExpense,
  useRecurringExpensesStore,
} from '@/store/recurring-expenses';
import { useRecurringGroupsStore } from '@/store/recurring-groups';
import { useSessionStore } from '@/store/session';
import { syncOpenRemainderInstances } from '@/store/statement-remainder-sync';
import { stopOneTimeExpense, stopRecurringExpense, type StopOperation } from '@/store/stop-expense';
import { showToast } from '@/store/toast';
import { useUserSettingsStore } from '@/store/user-settings';
import type { RecurringExpense } from '@/types/firestore';

// Primarily for planning/config (creating/editing one-time expenses and
// recurring templates), with a quick paid toggle on one-time rows below —
// full paid/unpaid/skipped triage across both expenses and income, plus the
// overdue tag, still lives on the Dashboard tab (src/app/(tabs)/index.tsx,
// Stage 8), which unifies both kinds in one prioritized view.
//
// Expenses-grouping follow-up — both sections below support the same
// "Grupo…" grouping action as the Dashboard: "Una vez" reuses PaymentRowItem
// directly (its rows are the same PaymentRow shape, via expenseToPaymentRow);
// "Recurrentes" reuses the shared group core over a definition's own
// GroupableRecurringExpense shape (no paid/date/skipped — a definition is
// never itself "paid"). The two sections' groups are entirely independent —
// a definition's own recurringGroupId (set here) is what a newly-generated
// instance inherits each cycle (recurring-generation.ts); an instance's own
// recurringGroupId (set via the Dashboard's or this screen's "Una vez"
// "Grupo…" picker) is a separate, ad hoc override that never writes back to
// the definition.
export default function ExpensesScreen() {
  const { t } = useTranslation();
  const expenses = useExpensesStore((state) => state.items);
  const categories = useCategoriesStore((state) => state.items);
  const recurringDefinitions = useRecurringExpensesStore((state) => state.items);
  const recurringGroups = useRecurringGroupsStore((state) => state.items);
  const defaultCurrency = useUserSettingsStore((state) => state.data?.defaultCurrency ?? 'GTQ');

  const activeGroups = useMemo(
    () => recurringGroups.filter((group) => group.lifecycleState === 'active'),
    [recurringGroups],
  );

  const activeRecurring = recurringDefinitions.filter(
    (definition) => definition.lifecycleState === 'active',
  );
  const uid = useSessionStore((state) => state.uid);
  const { refreshing, onRefresh } = usePullToRefresh(() => uid && runRecurringGeneration(uid));
  const scrollY = useSharedValue(0);

  // data-model.md §9: catches drift missed by a stale cache — e.g. a bulk
  // 'stale' write from another device's defaultCurrency change (Stage 11)
  // finally gets a real recompute once this tab is viewed again.
  useEffect(() => {
    recomputeStaleBudgetRecommendations();
  }, []);

  // Once a one-time expense is paid it's settled history, not a plan
  // anymore — it stays visible via Payments' "Completed this cycle" and
  // the History tab, but drops off this planning list. Archived/trashed
  // expenses drop off every normal view, per FR-4a.
  const plannedOneTime = [
    ...expenses.filter(
      (expense) =>
        expense.kind === 'oneTime' && !expense.paid && expense.lifecycleState === 'active',
    ),
  ].sort((a, b) => b.date.toMillis() - a.date.toMillis());

  const oneTimeRows = useMemo(() => plannedOneTime.map(expenseToPaymentRow), [plannedOneTime]);
  const oneTimeSections = useMemo(
    () => groupRowsIntoSections(oneTimeRows, activeGroups),
    [oneTimeRows, activeGroups],
  );

  const recurringRows = useMemo(
    () =>
      activeRecurring.map((definition) =>
        toGroupableRecurringExpense(definition, activeRecurring, defaultCurrency),
      ),
    [activeRecurring, defaultCurrency],
  );
  // What the active recurring expenses add up to in a month, in the default
  // currency — a remainder counts the amount derived from its group.
  const recurringMonthlyTotal = recurringRows.reduce(
    (total, definition) => total + definition.amountInDefaultCurrency,
    0,
  );
  const recurringSections = useMemo(
    () => groupRowsIntoSections(recurringRows, activeGroups),
    [recurringRows, activeGroups],
  );

  // Which group headers are expanded — collapsed by default, same
  // reasoning as the Dashboard's own accordion. One shared set works for
  // both sections since their group ids never collide with each other
  // (both come from the one recurringGroups collection).
  const [expandedGroupIds, setExpandedGroupIds] = useState<Set<string>>(new Set());
  function toggleGroupExpanded(groupId: string) {
    setExpandedGroupIds((current) => {
      const next = new Set(current);
      if (next.has(groupId)) {
        next.delete(groupId);
      } else {
        next.add(groupId);
      }
      return next;
    });
  }

  // The "Grupo…" row action's picker: one instance shared by both sections
  // (only one can ever be open at a time).
  const [groupPickerTarget, setGroupPickerTarget] = useState<
    | { kind: 'oneTime'; row: PaymentRow }
    | { kind: 'recurring'; definition: WithId<RecurringExpense> }
    | null
  >(null);

  // The ⋮ menu of a group header (rename / archive / delete).
  const [groupSheet, setGroupSheet] = useState<GroupSheet | null>(null);

  function openGroupMenu(groupId: string) {
    const group = recurringGroups.find((candidate) => candidate.id === groupId);
    if (group) setGroupSheet({ kind: 'menu', group });
  }

  // Archive/Delete of a recurring expense whose instance this month is still
  // open asks what to do with that instance first.
  const [pendingStop, setPendingStop] = useState<{
    definition: WithId<RecurringExpense>;
    operation: StopOperation;
    openInstanceId: string;
  } | null>(null);

  function reportFailure(error: unknown) {
    showToast(t('expenses.stop.failed'));
    console.warn('[expenses] write failed:', error);
  }

  function undoToast(message: string, undo: () => void) {
    showToast(message, { actions: [{ label: t('common.undo'), onPress: undo }] });
  }

  function confirmStopDefinition(
    definition: WithId<RecurringExpense>,
    operation: StopOperation,
    openInstanceId: string | null,
    hadOpenInstance: boolean,
  ) {
    if (!uid) return;
    const stopUndo = stopRecurringExpense(
      { definitionId: definition.id, operation, openInstanceId, uid },
      reportFailure,
    );
    // A member that leaves the group together with this month's instance
    // changes what its remainder's open instance has to be.
    const groupId = definition.recurringGroupId ?? null;
    const syncRemainder = (lifecycleState: 'active' | 'archived' | 'trashed') => {
      if (openInstanceId && groupId) {
        syncOpenRemainderInstances([groupId], new Date(), {
          [definition.id]: { lifecycleState },
        }).catch(reportFailure);
      }
    };
    syncRemainder(operation === 'archive' ? 'archived' : 'trashed');
    const undo = () => {
      stopUndo();
      syncRemainder('active');
    };
    const stopped = t(
      operation === 'archive' ? 'expenses.stop.archived' : 'expenses.stop.trashed',
      { name: definition.name },
    );
    const currentNote = hadOpenInstance
      ? ` ${t(openInstanceId ? 'expenses.stop.removedCurrent' : 'expenses.stop.keptCurrent')}`
      : '';
    undoToast(`${stopped}${currentNote}`, undo);
  }

  function handleStopDefinition(definition: WithId<RecurringExpense>, operation: StopOperation) {
    const open = openInstanceThisMonth(definition.id, expenses, new Date());
    if (open) {
      setPendingStop({ definition, operation, openInstanceId: open.id });
      return;
    }
    confirmStopDefinition(definition, operation, null, false);
  }

  function handleStopOneTime(id: string, name: string, operation: StopOperation) {
    if (!uid) return;
    const undo = stopOneTimeExpense({ id, operation, uid }, reportFailure);
    undoToast(
      t(operation === 'archive' ? 'archive.movedToArchive' : 'archive.movedToTrash', { name }),
      undo,
    );
  }

  // Puts a recurring expense in a group (or takes it out). The group becomes
  // the default for the instances it generates from now on; with
  // `applyToCurrentMonth`, this month's open instance moves too. A remainder
  // that leaves its group, or joins one that already has a remainder, stops
  // being one — said in the message, since it changes what the row means.
  function assignRecurringGroup(
    definition: WithId<RecurringExpense>,
    groupId: string | null,
    applyToCurrentMonth: boolean,
  ) {
    const now = new Date();
    const before = definition.recurringGroupId ?? null;
    if (groupId === before) return;

    const losesRemainder =
      isStatementRemainder(definition) &&
      (!groupId || !!findGroupRemainder(groupId, recurringDefinitions, definition.id));
    const open = openInstanceThisMonth(definition.id, expenses, now);
    const applyNow = applyToCurrentMonth && !!open;

    updateRecurringExpense(definition.id, { recurringGroupId: groupId }).catch(reportFailure);
    if (applyNow && open) {
      applyChangeToOpenInstance(open.id, open.date.toDate(), { recurringGroupId: groupId }).catch(
        reportFailure,
      );
      // What the expense now stands for in the new group: a remainder that
      // lost its role keeps the amount it was last derived to.
      syncOpenRemainderInstances([before, groupId], now, {
        [definition.id]: {
          recurringGroupId: groupId,
          ...(losesRemainder
            ? {
                isStatementRemainder: false,
                statementTotal: null,
                amount: resolveDefinitionAmount(definition, recurringDefinitions, defaultCurrency)
                  .amount,
              }
            : {}),
        },
      }).catch(reportFailure);
    }

    const groupName = activeGroups.find((group) => group.id === groupId)?.name ?? '';
    const placed = groupId
      ? t('recurringGroups.assigned.inGroup', { name: definition.name, group: groupName })
      : t('recurringGroups.assigned.noGroup', { name: definition.name });
    const timing = t(
      applyNow
        ? 'recurringGroups.assigned.alsoThisMonth'
        : 'recurringGroups.assigned.startsNextMonth',
    );
    const remainderNote = losesRemainder
      ? ` ${t('recurringGroups.assigned.noLongerRemainder')}`
      : '';

    // Puts back the group — and the remainder role, if it was lost — on the
    // definition and, when it was applied, on this month's instance.
    function undo() {
      const savedTotal = definition.statementTotal ?? 0;
      updateRecurringExpense(
        definition.id,
        losesRemainder
          ? { recurringGroupId: before, isStatementRemainder: true, amount: savedTotal }
          : { recurringGroupId: before },
      ).catch(reportFailure);
      if (applyNow && open) {
        applyChangeToOpenInstance(open.id, open.date.toDate(), {
          recurringGroupId: before,
        }).catch(reportFailure);
        syncOpenRemainderInstances([groupId, before], new Date(), {
          [definition.id]: {
            recurringGroupId: before,
            ...(losesRemainder
              ? { isStatementRemainder: true, statementTotal: savedTotal, amount: 0 }
              : {}),
          },
        }).catch(reportFailure);
      }
    }
    undoToast(`${placed}${timing}${remainderNote}`, undo);
  }

  // A one-time expense's group is only a visual grouping, so moving it is a
  // plain write with an Undo.
  function assignOneTimeGroup(row: PaymentRow, groupId: string | null) {
    const before = row.recurringGroupId;
    if (groupId === before) return;
    setExpenseGroupId(row.id, groupId).catch(reportFailure);
    const groupName = activeGroups.find((group) => group.id === groupId)?.name ?? '';
    const placed = groupId
      ? t('recurringGroups.assigned.inGroup', { name: row.name, group: groupName })
      : t('recurringGroups.assigned.noGroup', { name: row.name });
    undoToast(`${placed}.`, () => {
      setExpenseGroupId(row.id, before).catch(reportFailure);
    });
  }

  // A row shown in the One-time section is always currently unpaid (see
  // plannedOneTime's filter above) — marking it paid here just removes it
  // from this list on the next render, same reasoning as the Payments
  // dashboard's own toggle, which this calls directly.
  function handleMarkExpensePaid(row: PaymentRow) {
    setExpensePaid(row.id, true).catch(reportFailure);
    undoToast(t('expenses.markedPaid', { name: row.name }), () => {
      setExpensePaid(row.id, false).catch(reportFailure);
    });
  }

  function groupNameOf(groupId: string | null): string | null {
    return recurringGroups.find((group) => group.id === groupId)?.name ?? null;
  }

  function oneTimeMenuItems(row: PaymentRow): PaymentRowMenuItem[] {
    return [
      {
        action: 'edit',
        onPress: () => router.push({ pathname: '/expenses/[id]/edit', params: { id: row.id } }),
      },
      { action: 'group', onPress: () => setGroupPickerTarget({ kind: 'oneTime', row }) },
      { action: 'archive', onPress: () => handleStopOneTime(row.id, row.name, 'archive') },
      { action: 'delete', onPress: () => handleStopOneTime(row.id, row.name, 'trash') },
    ];
  }

  function recurringOverflowItems(definition: WithId<RecurringExpense>): OverflowMenuItem[] {
    return [
      {
        label: t('common.edit'),
        onPress: () =>
          router.push({ pathname: '/recurring-expenses/[id]/edit', params: { id: definition.id } }),
      },
      {
        label: t('recurringGroups.rowAction'),
        onPress: () => setGroupPickerTarget({ kind: 'recurring', definition }),
      },
      {
        label: t('common.archive'),
        onPress: () => handleStopDefinition(definition, 'archive'),
      },
      {
        label: t('common.delete'),
        onPress: () => handleStopDefinition(definition, 'trash'),
      },
    ];
  }

  // Both sections' grouped rows render identically (Card → GroupHeaderRow →
  // expand-conditional member list), differing only in which row component
  // is plugged in — extracted once so the two sections don't duplicate this
  // JSX, mirroring how (tabs)/index.tsx already solved the same problem for
  // its own single section.
  function renderRecurringRow(definition: GroupableRecurringExpense) {
    return (
      <RecurringDefinitionRowItem
        definition={definition}
        category={categories.find((category) => category.id === definition.categoryId)}
        defaultCurrency={defaultCurrency}
        onEdit={() =>
          router.push({ pathname: '/recurring-expenses/[id]/edit', params: { id: definition.id } })
        }
        overflowItems={recurringOverflowItems(definition)}
      />
    );
  }

  // A group total is only an estimate when it holds a statement remainder,
  // whose amount is worked out from the statement total.
  function isGroupEstimate(item: GroupableItem) {
    return isStatementRemainder(item as { isStatementRemainder?: boolean });
  }

  function renderGroupSections<T extends GroupableItem>(
    groups: GroupSection<T>[],
    renderRow: (item: T) => ReactNode,
  ) {
    return groups.map((section) => {
      const expanded = expandedGroupIds.has(section.groupId);
      return (
        <Card key={section.groupId} style={styles.card}>
          <GroupHeaderRow
            section={section}
            expanded={expanded}
            onToggleExpanded={toggleGroupExpanded}
            defaultCurrency={defaultCurrency}
            isEstimate={section.members.some(isGroupEstimate)}
            onOpenMenu={openGroupMenu}
          />
          {expanded &&
            section.members.map((item) => (
              <View key={item.id}>
                <Divider style={styles.divider} />
                {renderRow(item)}
              </View>
            ))}
        </Card>
      );
    });
  }

  return (
    <>
      <ScreenScroll refreshing={refreshing} onRefresh={onRefresh} scrollOffset={scrollY}>
        <ScreenHeader title={t('expenses.title')} />

        <View style={styles.section}>
          <SectionHeader
            title={t('expenses.recurringSection')}
            trailingText={t('expenses.recurringSectionTotal', {
              count: recurringRows.length,
              amount: formatCurrency(recurringMonthlyTotal, defaultCurrency),
            })}
          />
          {recurringRows.length === 0 ? (
            <ThemedText type="caption">{t('expenses.noRecurring')}</ThemedText>
          ) : (
            <>
              {recurringSections.rows.length > 0 && (
                <Card style={styles.card}>
                  {recurringSections.rows.map((definition, index) => (
                    <View key={definition.id}>
                      {renderRecurringRow(definition)}
                      {index < recurringSections.rows.length - 1 && (
                        <Divider style={styles.divider} />
                      )}
                    </View>
                  ))}
                </Card>
              )}
              {renderGroupSections(recurringSections.groups, renderRecurringRow)}
            </>
          )}
        </View>

        <View style={styles.section}>
          <SectionHeader
            title={t('expenses.oneTimeSection')}
            trailingText={String(oneTimeRows.length)}
          />
          {oneTimeRows.length === 0 ? (
            <ThemedText type="caption">{t('expenses.noOneTime')}</ThemedText>
          ) : (
            <>
              {oneTimeSections.rows.length > 0 && (
                <Card style={styles.card}>
                  {oneTimeSections.rows.map((row, index) => (
                    <View key={row.id}>
                      <PaymentRowItem
                        row={row}
                        categories={categories}
                        defaultCurrency={defaultCurrency}
                        onTogglePaid={handleMarkExpensePaid}
                        menuItems={oneTimeMenuItems(row)}
                        groupName={groupNameOf(row.recurringGroupId)}
                      />
                      {index < oneTimeSections.rows.length - 1 && (
                        <Divider style={styles.divider} />
                      )}
                    </View>
                  ))}
                </Card>
              )}
              {renderGroupSections(oneTimeSections.groups, (row) => (
                <PaymentRowItem
                  row={row}
                  categories={categories}
                  defaultCurrency={defaultCurrency}
                  onTogglePaid={handleMarkExpensePaid}
                  menuItems={oneTimeMenuItems(row)}
                  groupName={groupNameOf(row.recurringGroupId)}
                />
              ))}
            </>
          )}
        </View>

        {groupPickerTarget && (
          <GroupPickerDialog
            isOpen
            onClose={() => setGroupPickerTarget(null)}
            value={
              groupPickerTarget.kind === 'oneTime'
                ? groupPickerTarget.row.recurringGroupId
                : (groupPickerTarget.definition.recurringGroupId ?? null)
            }
            offerApplyToCurrentMonth={
              groupPickerTarget.kind === 'recurring' &&
              !!openInstanceThisMonth(groupPickerTarget.definition.id, expenses, new Date())
            }
            onSelect={(recurringGroupId, applyToCurrentMonth) => {
              if (groupPickerTarget.kind === 'oneTime') {
                assignOneTimeGroup(groupPickerTarget.row, recurringGroupId);
              } else {
                assignRecurringGroup(
                  groupPickerTarget.definition,
                  recurringGroupId,
                  applyToCurrentMonth,
                );
              }
            }}
          />
        )}

        <GroupManagementSheets sheet={groupSheet} onSheetChange={setGroupSheet} />

        <StopExpenseSheet
          isOpen={pendingStop !== null}
          onClose={() => setPendingStop(null)}
          name={pendingStop?.definition.name ?? ''}
          operation={pendingStop?.operation ?? 'archive'}
          onConfirm={(removeCurrent) => {
            if (!pendingStop) return;
            const { definition, operation, openInstanceId } = pendingStop;
            setPendingStop(null);
            confirmStopDefinition(
              definition,
              operation,
              removeCurrent ? openInstanceId : null,
              true,
            );
          }}
        />
      </ScreenScroll>
      <Fab
        label={t('expenses.addExpense')}
        icon={{ ios: 'plus', android: 'add', web: 'add' }}
        onPress={() => router.push('/expenses/new')}
        scrollOffset={scrollY}
      />
    </>
  );
}

const styles = StyleSheet.create({
  section: {
    gap: Spacing.two,
  },
  card: {
    gap: Spacing.two,
  },
  divider: {
    marginVertical: Spacing.one,
  },
});
