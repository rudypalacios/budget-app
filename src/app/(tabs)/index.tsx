import { router, type Href } from 'expo-router';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';
import { useSharedValue } from 'react-native-reanimated';

import { ExpandChevron } from '@/components/category-budget-card';
import { ConfirmAmountModal } from '@/components/confirm-amount-modal';
import type { PaymentRowMenuItem } from '@/components/payment-row-menu';
import { PaymentRowItem } from '@/components/payment-row-item';
import { ScreenHeader } from '@/components/screen-header';
import { ScreenScroll } from '@/components/screen-scroll';
import { ThemedText } from '@/components/themed-text';
import { Card } from '@/components/ui/card';
import { Fab } from '@/components/ui/fab';
import { GroupPickerDialog } from '@/components/ui/group-picker-dialog';
import { SectionHeader } from '@/components/ui/section-header';
import { Spacing } from '@/constants/theme';
import { PaymentGroupCard } from '@/features/payments/payment-group-card';
import { PaymentGroupMenu } from '@/features/payments/payment-group-menu';
import { PaymentSummaryStrip } from '@/features/payments/payment-summary-strip';
import {
  GroupManagementSheets,
  type GroupSheet,
} from '@/features/settings/group-management-sheets';
import { usePaymentsDashboard } from '@/hooks/use-payments-dashboard';
import { usePullToRefresh } from '@/hooks/use-pull-to-refresh';
import { useTheme } from '@/hooks/use-theme';
import { formatCurrency } from '@/lib/format-currency';
import { entryTransition, summarizeDashboard, type SectionFigure } from '@/lib/payment-summary';
import type { PaymentRow } from '@/lib/payments-dashboard';
import type { DashboardBucket, GroupSection } from '@/lib/recurring-groups';
import { isStatementRemainder } from '@/lib/statement-remainder';
import { useCategoriesStore } from '@/store/categories';
import {
  archiveExpense,
  restoreExpense,
  setExpenseGroupId,
  setExpensePaid,
  setExpenseSkipped,
  trashExpense,
  unarchiveExpense,
} from '@/store/expenses';
import {
  archiveIncome,
  restoreIncome,
  setIncomeReceived,
  setIncomeSkipped,
  trashIncome,
  unarchiveIncome,
} from '@/store/incomes';
import { updateRecurringExpense, useRecurringExpensesStore } from '@/store/recurring-expenses';
import { runRecurringGeneration } from '@/store/recurring-generation';
import { useRecurringGroupsStore } from '@/store/recurring-groups';
import { useSessionStore } from '@/store/session';
import { showToast } from '@/store/toast';
import { useUserSettingsStore } from '@/store/user-settings';

function editHref(row: PaymentRow): Href {
  return row.direction === 'expense'
    ? ({ pathname: '/expenses/[id]/edit', params: { id: row.id } } as Href)
    : ({ pathname: '/income/[id]/edit', params: { id: row.id } } as Href);
}

function definitionHref(row: PaymentRow): Href {
  return row.direction === 'expense'
    ? ({ pathname: '/recurring-expenses/[id]/edit', params: { id: row.definitionId } } as Href)
    : ({ pathname: '/recurring-incomes/[id]/edit', params: { id: row.definitionId } } as Href);
}

// Paying a row also clears any skipped state — an occurrence you just paid
// is, by definition, no longer one you're choosing not to pay this period
// (data-model.md §12). Un-paying deliberately leaves skipped untouched.
function togglePaid(row: PaymentRow) {
  const nextPaid = !row.paid;
  if (row.direction === 'expense') {
    setExpensePaid(row.id, nextPaid);
    if (nextPaid && row.skipped) setExpenseSkipped(row.id, false);
  } else {
    setIncomeReceived(row.id, nextPaid);
    if (nextPaid && row.skipped) setIncomeSkipped(row.id, false);
  }
}

// Same as togglePaid, but with a user-confirmed amount from
// ConfirmAmountModal (recurring instances only — see handleTogglePaid).
function confirmMarkPaid(row: PaymentRow, amount: number) {
  if (row.direction === 'expense') {
    setExpensePaid(row.id, true, amount);
    if (row.skipped) setExpenseSkipped(row.id, false);
  } else {
    setIncomeReceived(row.id, true, amount);
    if (row.skipped) setIncomeSkipped(row.id, false);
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

// What an entry is for the "moved to Completed" message: a loose row on its
// own, or a group and all of its members (whose state decides whether the
// group as a whole moved).
type Entry = { name: string; members: PaymentRow[] };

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
  const recurringDefinitions = useRecurringExpensesStore((state) => state.items);
  const defaultCurrency = useUserSettingsStore((state) => state.data?.defaultCurrency ?? 'GTQ');
  const uid = useSessionStore((state) => state.uid);
  const { refreshing, onRefresh } = usePullToRefresh(() => uid && runRecurringGeneration(uid));
  const scrollY = useSharedValue(0);
  // Only recurring instances go through the confirm-amount modal — a
  // one-time row's amount is already exact and not in question, so it keeps
  // the instant one-tap toggle (see togglePaid). The entry travels with the
  // row so the "moved to Completed" message can be worked out after confirming.
  const [confirmTarget, setConfirmTarget] = useState<{ row: PaymentRow; entry: Entry } | null>(
    null,
  );
  // Stage 18 redo (FR-21) — the "Grupo…" row action's picker.
  const [groupPickerRow, setGroupPickerRow] = useState<PaymentRow | null>(null);
  // Definitions whose amount is the statement remainder (derived from their
  // group), found by id from a row's `definitionId`.
  const remainderIds = useMemo(
    () => new Set(recurringDefinitions.filter(isStatementRemainder).map((item) => item.id)),
    [recurringDefinitions],
  );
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

  function handleTogglePaid(row: PaymentRow, entry: Entry) {
    const nextPaid = !row.paid;
    if (nextPaid && row.kind === 'recurringInstance') {
      setConfirmTarget({ row, entry });
      return;
    }
    togglePaid(row);
    announce(entry, row, nextPaid);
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
    const items: PaymentRowMenuItem[] = [
      { action: 'edit', onPress: () => router.push(editHref(row)) },
    ];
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
      const isRemainder = row.definitionId !== null && remainderIds.has(row.definitionId);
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

  function renderPaymentRow(row: PaymentRow, entry: Entry, inGroup = false) {
    return (
      <PaymentRowItem
        key={row.id}
        row={row}
        variant={inGroup ? 'member' : 'card'}
        categories={categories}
        defaultCurrency={defaultCurrency}
        onTogglePaid={(target) => handleTogglePaid(target, entry)}
        onUnskip={(target) => handleUnskip(target, entry)}
        menuItems={menuItemsFor(row, entry, inGroup)}
        onMenuOpen={() => setMessage(null)}
      />
    );
  }

  // Each loose row is its own card (panel-v4): outlined in danger when
  // overdue, see-through once settled.
  function renderLooseRow(row: PaymentRow, isOverdue: boolean) {
    const isSettled = row.paid || row.skipped;
    return (
      <Card
        key={row.id}
        style={[
          styles.rowCard,
          isOverdue && { borderColor: theme.dangerBorder },
          isSettled && styles.settledCard,
        ]}
      >
        {renderPaymentRow(row, looseEntry(row))}
      </Card>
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

  function renderBucket(bucket: DashboardBucket, emptyLabel: string, isOverdue = false) {
    const isEmpty = bucket.rows.length === 0 && bucket.groups.length === 0;
    if (isEmpty) return <ThemedText type="caption">{emptyLabel}</ThemedText>;
    return (
      <>
        {bucket.rows.map((row) => renderLooseRow(row, isOverdue))}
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

        <PaymentSummaryStrip summary={summary} defaultCurrency={defaultCurrency} />
        {message !== null && (
          <ThemedText type="caption" themeColor="success" accessibilityLiveRegion="polite">
            {message}
          </ThemedText>
        )}

        {summary.overdue.count > 0 && (
          <View style={styles.section}>
            <SectionHeader
              title={t('payments.overdue')}
              trailingText={figureText('overdue', summary.overdue)}
            />
            {renderBucket(overdue, t('payments.nothingOverdue'), true)}
          </View>
        )}

        <View style={styles.section}>
          <SectionHeader
            title={t('payments.upcoming')}
            trailingText={figureText('upcoming', summary.upcoming)}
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
      {confirmTarget && (
        <ConfirmAmountModal
          key={confirmTarget.row.id}
          isOpen
          title={t('payments.confirmAmount.title', { name: confirmTarget.row.name })}
          currency={confirmTarget.row.currency}
          initialAmount={confirmTarget.row.amount}
          onSave={(amount) => {
            confirmMarkPaid(confirmTarget.row, amount);
            announce(confirmTarget.entry, confirmTarget.row, true);
            setConfirmTarget(null);
          }}
          onDiscard={() => setConfirmTarget(null)}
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
  section: {
    gap: Spacing.two,
  },
  rowCard: {
    paddingVertical: Spacing.three - Spacing.half * 2,
  },
  settledCard: {
    backgroundColor: 'transparent',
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
