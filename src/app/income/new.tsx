import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { IncomeForm, type IncomeFormValues } from '@/components/income-form';
import { ModalHeader } from '@/components/modal-header';
import {
  RecurringIncomeForm,
  type RecurringIncomeFormValues,
} from '@/components/recurring-income-form';
import { ScreenScroll } from '@/components/screen-scroll';
import { SegmentedControl } from '@/components/ui/segmented-control';
import { useNetworkStatus } from '@/hooks/use-network-status';
import { parseAmountInput } from '@/lib/currency-input';
import { goBack } from '@/lib/navigation';
import { buildRecurrenceEnd, newDefinitionCountStart, startDateFor } from '@/lib/income-form';
import { getConfiguredRate } from '@/store/currencies';
import { addIncome } from '@/store/incomes';
import { generateIncomeInstancesForDefinition } from '@/store/recurring-generation';
import { addRecurringIncome } from '@/store/recurring-incomes';
import { useSessionStore } from '@/store/session';
import { showToast } from '@/store/toast';
import { useUserSettingsStore } from '@/store/user-settings';

type IncomeKind = 'recurring' | 'oneTime';

export default function NewIncomeScreen() {
  const { t } = useTranslation();
  const uid = useSessionStore((state) => state.uid);
  const defaultCurrency = useUserSettingsStore((state) => state.data?.defaultCurrency ?? 'GTQ');
  const isOnline = useNetworkStatus();
  const [kind, setKind] = useState<IncomeKind>('recurring');

  async function handleSubmitRecurring(values: RecurringIncomeFormValues) {
    if (!uid) return;
    const now = new Date();
    const { exchangeRateToDefault } = getConfiguredRate(values.currency, defaultCurrency);
    const isMonthly = values.frequency === 'monthly';
    const startDate = startDateFor(values.start, now);
    const definition = {
      name: values.name,
      categoryId: values.categoryId,
      amount: parseAmountInput(values.amount),
      currency: values.currency,
      exchangeRateToDefault,
      startDate,
      frequency: values.frequency,
      dayOfMonth: isMonthly ? Number(values.dayOfMonth) : null,
      anchorDate: isMonthly ? null : values.anchorDate,
      fixedAmount: values.fixed,
      recurrenceEnd: buildRecurrenceEnd(
        values,
        newDefinitionCountStart(values.frequency, values.start, now),
      ),
    };

    const id = addRecurringIncome(definition, (error) => {
      showToast(t('income.stop.failed'));
      console.warn('[income] creating the recurring income failed:', error);
    });
    // Generate this period's payment immediately rather than waiting for the
    // next catch-up scan (src/app/_layout.tsx runs one on launch,
    // foreground-resume, and reconnect) — but only while online: this call
    // reads via getDocs(), which never resolves offline (no cached
    // fallback for a one-shot query), so awaiting it here would hang the
    // Save button indefinitely. Skipping it offline is safe — the
    // definition write above is already queued locally either way, and
    // the next resume/reconnect catch-up scan generates the missing
    // payment once back online.
    if (isOnline) {
      await generateIncomeInstancesForDefinition(uid, { id, ...definition }, now);
    }

    showToast(
      t(
        values.start === 'thisMonth'
          ? 'income.saved.createdThisMonth'
          : 'income.saved.createdNextMonth',
        {
          name: values.name.trim(),
        },
      ),
    );
    goBack('/income');
  }

  function handleSubmitOneTime(values: IncomeFormValues) {
    const { exchangeRateToDefault, rateSource } = getConfiguredRate(
      values.currency,
      defaultCurrency,
    );
    addIncome({
      name: values.name,
      categoryId: values.categoryId,
      amount: parseAmountInput(values.amount),
      currency: values.currency,
      exchangeRateToDefault,
      rateSource,
      // isValid requires values.date to be set — the fallback here only
      // guards the type, it's never actually hit.
      date: values.date ?? new Date(),
      paid: values.paid,
    });
    showToast(t('income.saved.created', { name: values.name.trim() }));
    goBack('/income');
  }

  return (
    <ScreenScroll>
      <ModalHeader title={t('income.addTitle')} />
      <SegmentedControl
        options={[
          { value: 'recurring', label: t('income.kind.recurring') },
          { value: 'oneTime', label: t('income.kind.oneTime') },
        ]}
        value={kind}
        onChange={setKind}
      />
      {kind === 'recurring' ? (
        <RecurringIncomeForm
          mode="create"
          defaultCurrency={defaultCurrency}
          submitLabel={t('common.create')}
          onSubmit={handleSubmitRecurring}
          onCancel={() => goBack('/income')}
        />
      ) : (
        <IncomeForm
          defaultCurrency={defaultCurrency}
          submitLabel={t('common.create')}
          onSubmit={handleSubmitOneTime}
          onCancel={() => goBack('/income')}
        />
      )}
    </ScreenScroll>
  );
}
