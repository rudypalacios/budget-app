import { router } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { useSharedValue } from 'react-native-reanimated';

import { ScreenHeader } from '@/components/screen-header';
import { ScreenScroll } from '@/components/screen-scroll';
import { ThemedText } from '@/components/themed-text';
import { Card } from '@/components/ui/card';
import { Divider } from '@/components/ui/divider';
import { Fab } from '@/components/ui/fab';
import { SectionHeader } from '@/components/ui/section-header';
import { Spacing } from '@/constants/theme';
import { OneTimeIncomeRow, RecurringIncomeRow } from '@/features/income/income-rows';
import { StopIncomeSheet } from '@/features/income/stop-income-sheet';
import { usePullToRefresh } from '@/hooks/use-pull-to-refresh';
import type { WithId } from '@/lib/firebase/firestore.types';
import { formatCurrency } from '@/lib/format-currency';
import { expectedRecurringIncome, openInstanceThisMonth } from '@/lib/income-list';
import { useCategoriesStore } from '@/store/categories';
import { setIncomeReceived, useIncomesStore } from '@/store/incomes';
import { runRecurringGeneration } from '@/store/recurring-generation';
import { useRecurringIncomesStore } from '@/store/recurring-incomes';
import { useSessionStore } from '@/store/session';
import { stopOneTimeIncome, stopRecurringIncome, type StopOperation } from '@/store/stop-income';
import { showToast } from '@/store/toast';
import { useUserSettingsStore } from '@/store/user-settings';
import type { OneTimeIncome, RecurringIncome } from '@/types/firestore';

// A recurring income waiting for the "what about this month's payment?"
// answer before it is archived/deleted.
type PendingStop = {
  definition: WithId<RecurringIncome>;
  operation: StopOperation;
  openInstanceId: string;
};

// Primarily for planning/config (creating/editing one-time income and
// recurring templates), with a quick received toggle on one-time rows
// below — full received/expected/skipped triage across both income and
// expenses, plus the overdue tag, still lives on the Dashboard tab
// (src/app/(tabs)/index.tsx, Stage 8), which unifies both kinds in one
// prioritized view.
export default function IncomeScreen() {
  const { t } = useTranslation();
  const incomes = useIncomesStore((state) => state.items);
  const categories = useCategoriesStore((state) => state.items);
  const recurringDefinitions = useRecurringIncomesStore((state) => state.items);
  const defaultCurrency = useUserSettingsStore((state) => state.data?.defaultCurrency ?? 'GTQ');
  const [pendingStop, setPendingStop] = useState<PendingStop | null>(null);

  const activeRecurring = recurringDefinitions.filter(
    (definition) => definition.lifecycleState === 'active',
  );
  const uid = useSessionStore((state) => state.uid);
  const { refreshing, onRefresh } = usePullToRefresh(() => uid && runRecurringGeneration(uid));
  const scrollY = useSharedValue(0);

  // Once a one-time income is received it's settled history, not a plan
  // anymore — it stays visible via Payments' "Completed this cycle" and
  // the History tab, but drops off this planning list. Archived/trashed
  // income drops off every normal view, per FR-4a.
  const plannedOneTime = [
    ...incomes.filter(
      (income): income is WithId<OneTimeIncome> =>
        income.kind === 'oneTime' && !income.paid && income.lifecycleState === 'active',
    ),
  ].sort((a, b) => b.date.toMillis() - a.date.toMillis());

  const expectedThisMonth = expectedRecurringIncome(activeRecurring, new Date());
  // Any income whose amount isn't fixed makes the total an estimate.
  const hasVariable = activeRecurring.some((definition) => !(definition.fixedAmount ?? false));

  function reportFailure(error: unknown) {
    showToast(t('income.stop.failed'));
    console.warn('[income] archive/delete failed:', error);
  }

  function undoToast(message: string, undo: () => void) {
    showToast(message, { actions: [{ label: t('common.undo'), onPress: undo }] });
  }

  function confirmStopDefinition(
    definition: WithId<RecurringIncome>,
    operation: StopOperation,
    openInstanceId: string | null,
  ) {
    if (!uid) return;
    const undo = stopRecurringIncome(
      { definitionId: definition.id, operation, openInstanceId, uid },
      reportFailure,
    );
    const stopped = t(operation === 'archive' ? 'income.stop.archived' : 'income.stop.trashed', {
      name: definition.name,
    });
    const openInstanceExists = openInstanceThisMonth(definition.id, incomes, new Date());
    const currentNote = openInstanceExists
      ? ` ${t(openInstanceId ? 'income.stop.removedCurrent' : 'income.stop.keptCurrent')}`
      : '';
    undoToast(`${stopped}${currentNote}`, undo);
  }

  // With this month's payment still pending, ask what to do with it first;
  // otherwise there is nothing to ask.
  function handleStopDefinition(definition: WithId<RecurringIncome>, operation: StopOperation) {
    const open = openInstanceThisMonth(definition.id, incomes, new Date());
    if (open) {
      setPendingStop({ definition, operation, openInstanceId: open.id });
      return;
    }
    confirmStopDefinition(definition, operation, null);
  }

  function handleStopOneTime(id: string, name: string, operation: StopOperation) {
    if (!uid) return;
    const undo = stopOneTimeIncome({ id, operation, uid }, reportFailure);
    undoToast(
      t(operation === 'archive' ? 'archive.movedToArchive' : 'archive.movedToTrash', { name }),
      undo,
    );
  }

  // A row shown in the One-time section is always currently unreceived (see
  // plannedOneTime's filter above) — marking it received here just removes
  // it from this list on the next render, same reasoning as the Dashboard's
  // own toggle, which this calls directly.
  function handleMarkIncomeReceived(id: string) {
    setIncomeReceived(id, true);
  }

  return (
    <>
      <ScreenScroll refreshing={refreshing} onRefresh={onRefresh} scrollOffset={scrollY}>
        <ScreenHeader title={t('income.title')} />

        <View style={styles.section}>
          <SectionHeader
            title={t('income.recurringSection')}
            trailingText={t('income.recurringTotal', {
              count: activeRecurring.length,
              amount: `${hasVariable ? '≈ ' : ''}${formatCurrency(expectedThisMonth, defaultCurrency)}`,
            })}
          />
          {activeRecurring.length === 0 ? (
            <ThemedText type="caption">{t('income.noRecurring')}</ThemedText>
          ) : (
            <Card style={styles.card}>
              {[...activeRecurring]
                .sort((a, b) => scheduleDay(a) - scheduleDay(b))
                .map((definition, index) => (
                  <View key={definition.id}>
                    <RecurringIncomeRow
                      definition={definition}
                      category={categories.find((c) => c.id === definition.categoryId)}
                      defaultCurrency={defaultCurrency}
                      onEdit={() =>
                        router.push({
                          pathname: '/recurring-incomes/[id]/edit',
                          params: { id: definition.id },
                        })
                      }
                      menuItems={[
                        {
                          label: t('common.edit'),
                          onPress: () =>
                            router.push({
                              pathname: '/recurring-incomes/[id]/edit',
                              params: { id: definition.id },
                            }),
                        },
                        {
                          label: t('common.archive'),
                          onPress: () => handleStopDefinition(definition, 'archive'),
                        },
                        {
                          label: t('common.delete'),
                          onPress: () => handleStopDefinition(definition, 'trash'),
                        },
                      ]}
                    />
                    {index < activeRecurring.length - 1 && <Divider style={styles.divider} />}
                  </View>
                ))}
            </Card>
          )}
        </View>

        <View style={styles.section}>
          <SectionHeader
            title={t('income.oneTimeSection')}
            trailingText={String(plannedOneTime.length)}
          />
          {plannedOneTime.length === 0 ? (
            <ThemedText type="caption">{t('income.noOneTime')}</ThemedText>
          ) : (
            <Card style={styles.card}>
              {plannedOneTime.map((income, index) => (
                <View key={income.id}>
                  <OneTimeIncomeRow
                    income={income}
                    category={categories.find((c) => c.id === income.categoryId)}
                    defaultCurrency={defaultCurrency}
                    onEdit={() =>
                      router.push({ pathname: '/income/[id]/edit', params: { id: income.id } })
                    }
                    onMarkReceived={() => handleMarkIncomeReceived(income.id)}
                    menuItems={[
                      {
                        label: t('common.edit'),
                        onPress: () =>
                          router.push({
                            pathname: '/income/[id]/edit',
                            params: { id: income.id },
                          }),
                      },
                      {
                        label: t('common.archive'),
                        onPress: () => handleStopOneTime(income.id, income.name, 'archive'),
                      },
                      {
                        label: t('common.delete'),
                        onPress: () => handleStopOneTime(income.id, income.name, 'trash'),
                      },
                    ]}
                  />
                  {index < plannedOneTime.length - 1 && <Divider style={styles.divider} />}
                </View>
              ))}
            </Card>
          )}
        </View>
      </ScreenScroll>
      <Fab
        label={t('income.addIncome')}
        icon={{ ios: 'plus', android: 'add', web: 'add' }}
        onPress={() => router.push('/income/new')}
        scrollOffset={scrollY}
      />
      <StopIncomeSheet
        isOpen={pendingStop !== null}
        onClose={() => setPendingStop(null)}
        name={pendingStop?.definition.name ?? ''}
        operation={pendingStop?.operation ?? 'archive'}
        onConfirm={(removeCurrent) => {
          if (!pendingStop) return;
          const { definition, operation, openInstanceId } = pendingStop;
          setPendingStop(null);
          confirmStopDefinition(definition, operation, removeCurrent ? openInstanceId : null);
        }}
      />
    </>
  );
}

// Order recurring incomes by when in the month they pay: the day of month,
// or for weekly/biweekly the anchor's day of month.
function scheduleDay(definition: RecurringIncome): number {
  return (
    definition.dayOfMonth ?? (definition.anchorDate ?? definition.startDate).toDate().getDate()
  );
}

const styles = StyleSheet.create({
  section: {
    gap: Spacing.two,
  },
  card: {
    gap: Spacing.one,
  },
  divider: {
    marginVertical: Spacing.half,
  },
});
