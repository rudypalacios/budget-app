import { router, type Href } from 'expo-router';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';
import { useSharedValue } from 'react-native-reanimated';

import { ExpandChevron } from '@/components/category-budget-card';
import type { PaymentRowMenuItem } from '@/components/payment-row-menu';
import { PaymentRowItem } from '@/components/payment-row-item';
import { ScreenHeader } from '@/components/screen-header';
import { ScreenScroll } from '@/components/screen-scroll';
import { ThemedText } from '@/components/themed-text';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Divider } from '@/components/ui/divider';
import { Fab } from '@/components/ui/fab';
import { GroupPickerDialog } from '@/components/ui/group-picker-dialog';
import { SectionHeader } from '@/components/ui/section-header';
import { Spacing } from '@/constants/theme';
import { GroupModeBar } from '@/features/payments/group-mode-bar';
import { EditRowSheet } from '@/features/payments/edit-row-sheet';
import { BucketHeader } from '@/features/payments/bucket-header';
import { PaymentGroupCard } from '@/features/payments/payment-group-card';
import { PaymentGroupMenu } from '@/features/payments/payment-group-menu';
import { PaymentSummaryStrip } from '@/features/payments/payment-summary-strip';
import { usePaymentFlow, type Entry } from '@/features/payments/use-payment-flow';
import {
  GroupManagementSheets,
  type GroupSheet,
} from '@/features/settings/group-management-sheets';
import { usePaymentsDashboard } from '@/hooks/use-payments-dashboard';
import { usePullToRefresh } from '@/hooks/use-pull-to-refresh';
import { useTheme } from '@/hooks/use-theme';
import { formatCurrency } from '@/lib/format-currency';
import { isEstimatedAmount } from '@/lib/payment-confirmation';
import {
  completesEntry,
  entryTransition,
  summarizeDashboard,
  type SectionFigure,
} from '@/lib/payment-summary';
import {
  isSelectableForGrouping,
  validateGroupCreation,
  type GroupCreationError,
} from '@/lib/group-mode';
import type { RowEdit } from '@/lib/panel-edit';
import type { PaymentRow } from '@/lib/payments-dashboard';
import type { DashboardBucket, GroupSection } from '@/lib/recurring-groups';
import { useCategoriesStore } from '@/store/categories';
import {
  archiveExpense,
  editExpense,
  restoreExpense,
  setExpenseGroupId,
  setExpensePaid,
  setExpenseSkipped,
  trashExpense,
  unarchiveExpense,
} from '@/store/expenses';
import {
  archiveIncome,
  editIncome,
  restoreIncome,
  setIncomeReceived,
  setIncomeSkipped,
  trashIncome,
  unarchiveIncome,
} from '@/store/incomes';
import { updateRecurringExpense, useRecurringExpensesStore } from '@/store/recurring-expenses';
import { runRecurringGeneration } from '@/store/recurring-generation';
import {
  createRecurringGroup,
  deleteRecurringGroup,
  useRecurringGroupsStore,
} from '@/store/recurring-groups';
import { useSessionStore } from '@/store/session';
import { showToast } from '@/store/toast';
import { useUserSettingsStore } from '@/store/user-settings';

function definitionHref(row: PaymentRow): Href {
  return row.direction === 'expense'
    ? ({ pathname: '/recurring-expenses/[id]/edit', params: { id: row.definitionId } } as Href)
    : ({ pathname: '/recurring-incomes/[id]/edit', params: { id: row.definitionId } } as Href);
}

// Undoes a payment: the row goes back to pending. Skipped is left alone,
// as it always was. Paying lives in usePaymentFlow.
function undoPayment(row: PaymentRow) {
  if (row.direction === 'expense') {
    setExpensePaid(row.id, false);
  } else {
    setIncomeReceived(row.id, false);
  }
}

function toggleSkipped(row: PaymentRow) {
  if (row.direction === 'expense') {
    setExpenseSkipped(row.id, !row.skipped);
  } else {
    setIncomeSkipped(row.id, !row.skipped);
  }
}

// FR-4a/4b (data-model.md §7) — a generated instance can be archived/
// trashed independently of its parent recurring definition, same as a
// one-time record. Applies to both kind values shown on this dashboard.
// A grouped member is archived/trashed on its own too — the group it
// belongs to holds no state of its own to cascade (Stage 18 redo).
function archiveRow(row: PaymentRow) {
  if (row.direction === 'expense') {
    archiveExpense(row.id);
  } else {
    archiveIncome(row.id);
  }
}

function trashRow(row: PaymentRow) {
  if (row.direction === 'expense') {
    trashExpense(row.id);
  } else {
    trashIncome(row.id);
  }
}

// The Undo of the toasts above: archive comes back through unarchive, and
// Trash through restore (both give the record back as it was).
function unarchiveRow(row: PaymentRow) {
  if (row.direction === 'expense') {
    unarchiveExpense(row.id);
  } else {
    unarchiveIncome(row.id);
  }
}

function restoreRow(row: PaymentRow) {
  if (row.direction === 'expense') {
    restoreExpense(row.id);
  } else {
    restoreIncome(row.id);
  }
}

function looseEntry(row: PaymentRow): Entry {
  return { name: row.name, members: [row] };
}

export default function PaymentsScreen() {
  const { t } = useTranslation();
  const theme = useTheme();
  const dashboard = usePaymentsDashboard();
  const { overdue, upcoming, completed } = dashboard;
  const summary = useMemo(() => summarizeDashboard(dashboard, new Date()), [dashboard]);
  const categories = useCategoriesStore((state) => state.items);
  const groups = useRecurringGroupsStore((state) => state.items);
  const defaultCurrency = useUserSettingsStore((state) => state.data?.defaultCurrency ?? 'GTQ');
  const uid = useSessionStore((state) => state.uid);
  const { refreshing, onRefresh } = usePullToRefresh(() => uid && runRecurringGeneration(uid));
  const scrollY = useSharedValue(0);
  // Stage 18 redo (FR-21) — the "Grupo…" row action's picker.
  const [groupPickerRow, setGroupPickerRow] = useState<PaymentRow | null>(null);
  // Panel fase 4 — "Agrupar" mode: the picked rows, the new group's name and
  // the first thing that stops creating it.
  const [isGroupMode, setIsGroupMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [newGroupName, setNewGroupName] = useState('');
  const [groupError, setGroupError] = useState<GroupCreationError | null>(null);
  // Panel fase 3b — the row whose edit sheet is open.
  const [editRow, setEditRow] = useState<PaymentRow | null>(null);
  // The ⋮ menu of a group's card, and the rename sheet it leads to.
  const [groupMenuId, setGroupMenuId] = useState<string | null>(null);
  const [groupSheet, setGroupSheet] = useState<GroupSheet | null>(null);
  // Which group headers are expanded — collapsed by default so an open
  // group doesn't push the rest of the list down before the user asks for
  // it, same reasoning as category-budget-card.tsx's per-category accordion.
  const [expandedGroupIds, setExpandedGroupIds] = useState<Set<string>>(new Set());
  // Completados starts open (panel-v4), unlike the groups.
  const [isCompletedOpen, setIsCompletedOpen] = useState(true);
  // The line under the summary strip: replaced by each action's outcome and
  // cleared when a row's menu opens (RN-PAN §8).
  const [message, setMessage] = useState<string | null>(null);
  const flow = usePaymentFlow({ defaultCurrency, onPaid: handlePaid });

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

  // Tells the user when an action moved the whole entry into or out of
  // Completados — otherwise the row just vanishes from where they tapped.
  function announce(entry: Entry, row: PaymentRow, nextResolved: boolean) {
    const transition = entryTransition(entry.members, row.id, nextResolved);
    if (transition === 'completed') {
      setMessage(t('payments.movedToCompleted', { name: entry.name }));
    } else if (transition === 'reopened') {
      setMessage(t('payments.backToPending', { name: entry.name }));
    } else {
      setMessage(null);
    }
  }

  // What the message line says once a payment is stored: that the entry is
  // done, or how many payments went through.
  function handlePaid(entry: Entry, rows: PaymentRow[]) {
    if (completesEntry(entry.members, new Set(rows.map((row) => row.id)))) {
      setMessage(t('payments.movedToCompleted', { name: entry.name }));
    } else if (rows.length > 1) {
      setMessage(t('payments.groupPaidMessage', { name: entry.name, count: rows.length }));
    } else {
      const [row] = rows;
      setMessage(
        t(row.direction === 'income' ? 'payments.receivedMessage' : 'payments.paidMessage', {
          name: row.name,
        }),
      );
    }
  }

  function handleTogglePaid(row: PaymentRow, entry: Entry) {
    if (row.paid) {
      undoPayment(row);
      announce(entry, row, false);
      return;
    }
    flow.startPayment(row, entry);
  }

  function handleUnskip(row: PaymentRow, entry: Entry) {
    toggleSkipped(row);
    announce(entry, row, false);
  }

  function handleSkip(row: PaymentRow, entry: Entry) {
    toggleSkipped(row);
    announce(entry, row, true);
    showToast(t('payments.skippedToast', { name: row.name }), {
      actions: [{ label: t('common.undo'), onPress: () => toggleSkipped(row) }],
    });
  }

  function handleArchive(row: PaymentRow) {
    archiveRow(row);
    showToast(t('archive.movedToArchive', { name: row.name }), {
      actions: [{ label: t('common.undo'), onPress: () => unarchiveRow(row) }],
    });
  }

  function handleTrash(row: PaymentRow) {
    trashRow(row);
    showToast(t('archive.movedToTrash', { name: row.name }), {
      actions: [{ label: t('common.undo'), onPress: () => restoreRow(row) }],
    });
  }

  // Panel fase 3b: saves what the edit sheet worked out. The store write is
  // not awaited (offline-first); a real rejection shows the error toast.
  function handleSaveEdit(row: PaymentRow, edit: RowEdit) {
    const write =
      row.direction === 'expense' ? editExpense(row.id, edit) : editIncome(row.id, edit);
    write.catch(onWriteFailed);
    setEditRow(null);
    showToast(t('payments.edit.saved', { name: edit.name ?? row.name }));
  }

  function onWriteFailed() {
    showToast(t('recurringGroups.saveFailed'));
  }

  // RN-PAN-D6/D9: moving a row into a group, or taking it out (groupId null),
  // is for this month only — it changes this row's membership, never its
  // recurring definition's. A recurring row can then be made to stay in the
  // group in future months (RN-PAN-D7), which does write the definition.
  function handleMoveToGroup(row: PaymentRow, groupId: string | null) {
    const previous = row.recurringGroupId;
    if (groupId === previous) return;
    setExpenseGroupId(row.id, groupId).catch(onWriteFailed);
    const undo = {
      label: t('common.undo'),
      onPress: () => setExpenseGroupId(row.id, previous).catch(onWriteFailed),
    };
    if (groupId === null) {
      showToast(t('payments.ungroupedToast', { name: row.name }), { actions: [undo] });
      return;
    }
    const definitionId = row.definitionId;
    const keepInFuture =
      row.kind === 'recurringInstance' && definitionId !== null
        ? [
            {
              label: t('payments.groupKeepAction'),
              onPress: () => {
                updateRecurringExpense(definitionId, { recurringGroupId: groupId }).catch(
                  onWriteFailed,
                );
                showToast(t('payments.groupKept', { name: row.name }));
              },
            },
          ]
        : [];
    showToast(t('payments.groupMovedToast', { name: row.name }), {
      actions: [...keepInFuture, undo],
    });
  }

  // RN-PAN-D8: dissolving a group takes every member out of it for this month.
  // The group itself and the recurring definitions are untouched, so recurring
  // members come back next month if the group is still their default.
  function handleDissolve(section: GroupSection<PaymentRow>) {
    section.members.forEach((member) => setExpenseGroupId(member.id, null).catch(onWriteFailed));
    showToast(t('payments.dissolvedToast', { name: section.name }), {
      actions: [
        {
          label: t('common.undo'),
          onPress: () =>
            section.members.forEach((member) =>
              setExpenseGroupId(member.id, section.groupId).catch(onWriteFailed),
            ),
        },
      ],
    });
  }

  // RN-PAN-E2: archiving/deleting from the Panel is for one-time rows only —
  // a recurring instance is skipped instead, and stopping the recurring
  // itself is the definition's job (Gastos/Ingresos).
  function menuItemsFor(row: PaymentRow, entry: Entry, inGroup: boolean): PaymentRowMenuItem[] {
    const items: PaymentRowMenuItem[] = [{ action: 'edit', onPress: () => setEditRow(row) }];
    if (flow.canPayOther(row)) {
      items.push({ action: 'payOther', onPress: () => flow.startPayment(row, entry, true) });
    }
    // Skip only makes sense on an unpaid recurring instance — one-time
    // records have no skipped field (data-model.md §12), and skipping
    // something already paid isn't a meaningful action.
    if (row.kind === 'recurringInstance' && !row.paid) {
      items.push(
        row.skipped
          ? { action: 'unskip', onPress: () => handleUnskip(row, entry) }
          : { action: 'skip', onPress: () => handleSkip(row, entry) },
      );
    }
    // Stage 18 redo (FR-21) — grouping is expense-only.
    if (row.direction === 'expense') {
      // The statement remainder's amount follows its group, so its membership
      // is changed where the recurring lives, not one month at a time.
      const isRemainder = flow.isRemainder(row);
      const disabledReason = isRemainder ? t('payments.menu.remainderLocked') : undefined;
      items.push(
        inGroup
          ? { action: 'ungroup', onPress: () => handleMoveToGroup(row, null), disabledReason }
          : { action: 'group', onPress: () => setGroupPickerRow(row), disabledReason },
      );
    }
    // The recurring itself — what changes from now on — lives in Gastos/Ingresos.
    if (row.kind === 'recurringInstance' && row.definitionId !== null) {
      items.push({ action: 'editRecurring', onPress: () => router.push(definitionHref(row)) });
    }
    if (row.kind === 'oneTime') {
      items.push(
        { action: 'archive', onPress: () => handleArchive(row) },
        { action: 'delete', onPress: () => handleTrash(row) },
      );
    }
    return items;
  }

  // Panel fase 4 ("Agrupar", RN-PAN-D14): the rows that can be picked are the
  // loose pending expenses; the group is created and they join it for this
  // month only. Recurring ones can then be kept in it in future months.
  const looseRows = [...overdue.rows, ...upcoming.rows];

  function exitGroupMode() {
    setIsGroupMode(false);
    setSelectedIds(new Set());
    setNewGroupName('');
    setGroupError(null);
  }

  function toggleGroupMode() {
    setMessage(null);
    if (isGroupMode) exitGroupMode();
    else setIsGroupMode(true);
  }

  function toggleSelected(rowId: string, checked: boolean) {
    setSelectedIds((current) => {
      const next = new Set(current);
      if (checked) next.add(rowId);
      else next.delete(rowId);
      return next;
    });
    setGroupError(null);
  }

  function handleCreateGroup() {
    const chosen = looseRows.filter((row) => selectedIds.has(row.id));
    const error = validateGroupCreation(chosen.length, newGroupName);
    if (error !== null) {
      setGroupError(error);
      return;
    }
    const name = newGroupName.trim();
    const groupId = createRecurringGroup(name, onWriteFailed);
    chosen.forEach((row) => setExpenseGroupId(row.id, groupId).catch(onWriteFailed));
    exitGroupMode();

    const recurringDefinitionIds = chosen.flatMap((row) =>
      row.kind === 'recurringInstance' && row.definitionId !== null ? [row.definitionId] : [],
    );
    // What each definition's default group was, to put it back on Undo.
    let previousDefaults: [string, string | null][] | null = null;
    const keepInFuture =
      recurringDefinitionIds.length > 0
        ? [
            {
              label: t('payments.groupKeepAction'),
              onPress: () => {
                const definitions = useRecurringExpensesStore.getState().items;
                previousDefaults = recurringDefinitionIds.map((id) => [
                  id,
                  definitions.find((definition) => definition.id === id)?.recurringGroupId ?? null,
                ]);
                recurringDefinitionIds.forEach((id) =>
                  updateRecurringExpense(id, { recurringGroupId: groupId }).catch(onWriteFailed),
                );
                showToast(t('payments.groupMode.kept', { name }));
              },
            },
          ]
        : [];
    const undo = {
      label: t('common.undo'),
      onPress: () => {
        chosen.forEach((row) => setExpenseGroupId(row.id, null).catch(onWriteFailed));
        previousDefaults?.forEach(([id, previous]) =>
          updateRecurringExpense(id, { recurringGroupId: previous }).catch(onWriteFailed),
        );
        // The group was made by this action, so Undo takes it away too.
        deleteRecurringGroup(groupId).catch(onWriteFailed);
      },
    };
    showToast(t('payments.groupMode.created', { name, count: chosen.length }), {
      actions: [...keepInFuture, undo],
    });
  }

  function renderPaymentRow(
    row: PaymentRow,
    entry: Entry,
    inGroup = false,
    selection?: { checked: boolean; onChange: (checked: boolean) => void },
  ) {
    return (
      <PaymentRowItem
        key={row.id}
        row={row}
        groupName={groupNameOf(row)}
        isEstimate={isEstimatedAmount(row, flow.infoFor(row))}
        categories={categories}
        defaultCurrency={defaultCurrency}
        onTogglePaid={(target) => handleTogglePaid(target, entry)}
        onUnskip={(target) => handleUnskip(target, entry)}
        menuItems={menuItemsFor(row, entry, inGroup)}
        onMenuOpen={() => setMessage(null)}
        selection={selection}
      />
    );
  }

  function groupNameOf(row: PaymentRow): string | null {
    return groups.find((group) => group.id === row.recurringGroupId)?.name ?? null;
  }

  // Loose rows share one card per section, split by hairlines (v6 mockup) —
  // overdue is told by the row's own red wording, not a red outline.
  function renderLooseRow(row: PaymentRow) {
    return renderPaymentRow(
      row,
      looseEntry(row),
      false,
      isGroupMode && isSelectableForGrouping(row, flow.isRemainder(row))
        ? {
            checked: selectedIds.has(row.id),
            onChange: (checked) => toggleSelected(row.id, checked),
          }
        : undefined,
    );
  }

  function renderGroupSection(section: GroupSection<PaymentRow>) {
    const expanded = expandedGroupIds.has(section.groupId);
    const entry: Entry = { name: section.name, members: section.members };
    return (
      <PaymentGroupCard
        key={section.groupId}
        section={section}
        expanded={expanded}
        onToggle={toggleGroupExpanded}
        onOpenMenu={(groupId) => {
          setMessage(null);
          setGroupMenuId(groupId);
        }}
        defaultCurrency={defaultCurrency}
        onPayAll={() =>
          flow.requestPayment(
            section.members.filter((member) => !member.paid && !member.skipped),
            entry,
          )
        }
        renderMember={(member) => renderPaymentRow(member, entry, true)}
      />
    );
  }

  function figureText(key: 'overdue' | 'upcoming' | 'completed', figure: SectionFigure): string {
    return t(`payments.summary.${key}`, {
      count: figure.count,
      amount: formatCurrency(figure.total, defaultCurrency),
    });
  }

  function renderBucket(bucket: DashboardBucket, emptyLabel: string) {
    const isEmpty = bucket.rows.length === 0 && bucket.groups.length === 0;
    if (isEmpty) return <ThemedText type="caption">{emptyLabel}</ThemedText>;
    return (
      <>
        {bucket.rows.length > 0 && (
          <Card style={styles.looseCard}>
            {bucket.rows.map((row, index) => (
              <View key={row.id}>
                {index > 0 && <Divider />}
                {renderLooseRow(row)}
              </View>
            ))}
          </Card>
        )}
        {bucket.groups.map((section) => renderGroupSection(section))}
      </>
    );
  }

  const menuSection =
    groupMenuId === null
      ? null
      : ([...overdue.groups, ...upcoming.groups, ...completed.groups].find(
          (section) => section.groupId === groupMenuId,
        ) ?? null);
  const hasCompleted = completed.rows.length > 0 || completed.groups.length > 0;

  return (
    <>
      <ScreenScroll refreshing={refreshing} onRefresh={onRefresh} scrollOffset={scrollY}>
        <ScreenHeader title={t('payments.title')} />
        <View style={styles.groupToggle}>
          <Button
            label={isGroupMode ? t('payments.groupMode.cancel') : t('payments.groupMode.toggle')}
            variant="secondary"
            onPress={toggleGroupMode}
          />
        </View>
        {isGroupMode && (
          <GroupModeBar
            name={newGroupName}
            onNameChange={(name) => {
              setNewGroupName(name);
              setGroupError(null);
            }}
            selectedCount={selectedIds.size}
            error={groupError}
            onCreate={handleCreateGroup}
          />
        )}

        <PaymentSummaryStrip summary={summary} defaultCurrency={defaultCurrency} />
        {message !== null && (
          <ThemedText type="caption" themeColor="success" accessibilityLiveRegion="polite">
            {message}
          </ThemedText>
        )}

        {summary.overdue.count > 0 && (
          <View style={styles.section}>
            <BucketHeader
              title={t('payments.overdue')}
              total={formatCurrency(summary.overdue.total, defaultCurrency)}
              count={summary.overdue.count}
              tone="danger"
            />
            {renderBucket(overdue, t('payments.nothingOverdue'))}
          </View>
        )}

        <View style={styles.section}>
          <BucketHeader
            title={t('payments.upcoming')}
            total={formatCurrency(summary.upcoming.total, defaultCurrency)}
            count={summary.upcoming.count}
          />
          {renderBucket(upcoming, t('payments.nothingUpcoming'))}
        </View>

        {hasCompleted && (
          <View style={styles.section}>
            <Pressable
              onPress={() => setIsCompletedOpen((open) => !open)}
              accessibilityRole="button"
              accessibilityState={{ expanded: isCompletedOpen }}
              style={styles.completedHeader}
            >
              <View style={styles.completedHeaderText}>
                <SectionHeader
                  title={t('payments.completedThisCycle')}
                  trailingText={figureText('completed', summary.completed)}
                />
              </View>
              <ExpandChevron expanded={isCompletedOpen} color={theme.textSecondary} />
            </Pressable>
            {isCompletedOpen && renderBucket(completed, '')}
          </View>
        )}
      </ScreenScroll>
      <Fab
        label={t('payments.quickExpense')}
        icon={{ ios: 'bolt.fill', android: 'bolt', web: 'bolt' }}
        onPress={() => router.push('/payments/quick-expense')}
        scrollOffset={scrollY}
      />
      {flow.sheet}
      {editRow && (
        <EditRowSheet
          key={editRow.id}
          row={editRow}
          categories={categories}
          defaultCurrency={defaultCurrency}
          onSave={(edit) => handleSaveEdit(editRow, edit)}
          onEditRecurring={
            editRow.kind === 'recurringInstance' && editRow.definitionId !== null
              ? () => {
                  setEditRow(null);
                  router.push(definitionHref(editRow));
                }
              : undefined
          }
          onClose={() => setEditRow(null)}
        />
      )}
      {groupPickerRow && (
        <GroupPickerDialog
          isOpen
          onClose={() => setGroupPickerRow(null)}
          value={groupPickerRow.recurringGroupId}
          onSelect={(recurringGroupId) => handleMoveToGroup(groupPickerRow, recurringGroupId)}
        />
      )}
      {menuSection && (
        <PaymentGroupMenu
          groupName={menuSection.name}
          onClose={() => setGroupMenuId(null)}
          onRename={() => {
            setGroupMenuId(null);
            const group = groups.find((candidate) => candidate.id === menuSection.groupId);
            if (group) setGroupSheet({ kind: 'rename', group });
          }}
          onDissolve={() => {
            setGroupMenuId(null);
            handleDissolve(menuSection);
          }}
        />
      )}
      <GroupManagementSheets sheet={groupSheet} onSheetChange={setGroupSheet} />
    </>
  );
}

const styles = StyleSheet.create({
  groupToggle: {
    alignItems: 'flex-end',
  },
  section: {
    gap: Spacing.two,
  },
  looseCard: {
    paddingVertical: Spacing.one,
  },
  completedHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  completedHeaderText: {
    flex: 1,
  },
});
