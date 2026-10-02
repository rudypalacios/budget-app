import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { AmountCurrencyField } from '@/components/amount-currency-field';
import { CategoryCombobox } from '@/components/category-combobox';
import { ThemedText } from '@/components/themed-text';
import { Card } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { DatePicker } from '@/components/ui/date-picker';
import { DiscardChangesSheet } from '@/components/ui/discard-changes-sheet';
import { Select } from '@/components/ui/select';
import { SegmentedControl } from '@/components/ui/segmented-control';
import { SheetButtons } from '@/components/ui/sheet-buttons';
import { Switch } from '@/components/ui/switch';
import { TextField } from '@/components/ui/text-field';
import { Spacing } from '@/constants/theme';
import {
  validateRecurringIncomeForm,
  type IncomeStart,
  type RecurrenceEndKind,
  type RecurringIncomeFormError,
  type RecurringIncomeFormInput,
} from '@/lib/income-form';
import type { CurrentMonthState } from '@/lib/income-list';
import { useCategoriesStore } from '@/store/categories';
import type { CurrencyCode, RecurringIncomeFrequency } from '@/types/firestore';

const FREQUENCIES: readonly RecurringIncomeFrequency[] = ['monthly', 'biweekly', 'weekly'];
const FREQUENCY_LABEL_KEY: Record<RecurringIncomeFrequency, string> = {
  monthly: 'income.form.frequencyOption.monthly',
  biweekly: 'income.form.frequencyOption.biweekly',
  weekly: 'income.form.frequencyOption.weekly',
};
const END_KINDS: readonly RecurrenceEndKind[] = ['never', 'count', 'lastMonth'];
const END_LABEL_KEY: Record<RecurrenceEndKind, string> = {
  never: 'income.form.end.never',
  count: 'income.form.end.count',
  lastMonth: 'income.form.end.lastMonth',
};
const START_OPTIONS: readonly IncomeStart[] = ['thisMonth', 'nextMonth'];
const ERROR_KEY: Record<RecurringIncomeFormError, string> = {
  nameRequired: 'income.form.errors.nameRequired',
  categoryRequired: 'income.form.errors.categoryRequired',
  amountInvalid: 'income.form.errors.amountInvalid',
  dayInvalid: 'income.form.errors.dayInvalid',
  anchorInvalid: 'income.form.errors.anchorInvalid',
  countInvalid: 'income.form.errors.countInvalid',
  endMonthInvalid: 'income.form.errors.endMonthInvalid',
  endBeforeStart: 'income.form.errors.endBeforeStart',
};

export type RecurringIncomeFormValues = RecurringIncomeFormInput & {
  currency: CurrencyCode;
  // Fixed amount: received with one tap, no amount confirmation.
  fixed: boolean;
  // Edit only: also apply the change to this month's pending payments.
  applyToCurrentMonth: boolean;
};

export type RecurringIncomeFormProps = {
  mode: 'create' | 'edit';
  initialValues?: RecurringIncomeFormValues;
  submitLabel: string;
  onSubmit: (values: RecurringIncomeFormValues) => void | Promise<void>;
  onCancel: () => void;
  // A recurring definition's currency/rate stay genuinely editable here
  // (data-model.md §5: a "live template", re-editable), unlike the
  // one-time/instance forms.
  defaultCurrency: CurrencyCode;
  // Edit only: what this month holds for the definition, which decides
  // whether to offer "apply to this month too" or explain why not.
  currentMonth?: CurrentMonthState;
};

function blankValues(defaultCurrency: CurrencyCode): RecurringIncomeFormValues {
  return {
    name: '',
    categoryId: '',
    amount: '',
    currency: defaultCurrency,
    frequency: 'monthly',
    dayOfMonth: '',
    anchorDate: null,
    fixed: false,
    endType: 'never',
    endCount: '',
    endMonth: null,
    start: 'thisMonth',
    applyToCurrentMonth: false,
  };
}

// The recurring-income form of the Ingresos redesign (ingresos-v1
// prototype), shared by "new recurring income" and "edit recurring income".
// What's offered differs a little: a new one asks when it starts; an edit
// says what happens to this month's payment.
export function RecurringIncomeForm({
  mode,
  initialValues,
  submitLabel,
  onSubmit,
  onCancel,
  defaultCurrency,
  currentMonth = 'none',
}: RecurringIncomeFormProps) {
  const { t } = useTranslation();
  const categories = useCategoriesStore((state) => state.items);
  const incomeCategories = categories.filter(
    (category) =>
      category.lifecycleState === 'active' &&
      (category.type === 'income' || category.type === 'both'),
  );

  const startingValues = initialValues ?? blankValues(defaultCurrency);
  const [values, setValues] = useState<RecurringIncomeFormValues>(startingValues);
  const [error, setError] = useState<RecurringIncomeFormError | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [isDiscardOpen, setIsDiscardOpen] = useState(false);

  const isDirty = JSON.stringify(values) !== JSON.stringify(startingValues);
  const isNew = mode === 'create';
  const isForeign = values.currency !== defaultCurrency;

  function update(patch: Partial<RecurringIncomeFormValues>) {
    setValues((current) => ({ ...current, ...patch }));
    setError(null);
  }

  async function handleSave() {
    const validationError = validateRecurringIncomeForm(values, {
      isNew,
      now: new Date(),
      initialEndCount: initialValues?.endCount,
    });
    if (validationError) {
      setError(validationError);
      return;
    }
    setIsSaving(true);
    try {
      await onSubmit(values);
    } finally {
      setIsSaving(false);
    }
  }

  function handleCancel() {
    if (isDirty) {
      setIsDiscardOpen(true);
      return;
    }
    onCancel();
  }

  return (
    <View style={styles.form}>
      <Card style={[styles.card, styles.cardWithPicker]}>
        <TextField
          label={t('common.name')}
          value={values.name}
          onChangeText={(name) => update({ name })}
          placeholder={t('recurringIncome.form.namePlaceholder')}
        />
        <CategoryCombobox
          label={t('common.category')}
          value={values.categoryId}
          options={incomeCategories}
          allCategories={categories}
          createTypes={['income', 'both']}
          onChange={(categoryId) => update({ categoryId })}
        />
        <AmountCurrencyField
          amount={values.amount}
          onAmountChange={(amount) => update({ amount })}
          amountPlaceholder={t('recurringIncome.form.amountPlaceholder')}
          currency={values.currency}
          onCurrencyChange={(currency) => update({ currency })}
          defaultCurrency={defaultCurrency}
        />
      </Card>

      <Card style={styles.card}>
        <View style={styles.field}>
          <ThemedText type="smallBold" themeColor="textSecondary">
            {t('income.form.frequency')}
          </ThemedText>
          <SegmentedControl
            options={FREQUENCIES.map((option) => ({
              value: option,
              label: t(FREQUENCY_LABEL_KEY[option]),
            }))}
            value={values.frequency}
            onChange={(frequency) => update({ frequency })}
          />
        </View>
        {values.frequency === 'monthly' ? (
          <View style={styles.field}>
            <TextField
              label={t('income.form.dayOfMonth')}
              value={values.dayOfMonth}
              onChangeText={(dayOfMonth) => update({ dayOfMonth })}
              keyboardType="number-pad"
              inputMode="numeric"
            />
            <ThemedText type="caption" themeColor="textSecondary">
              {t('income.form.dayOfMonthHint')}
            </ThemedText>
          </View>
        ) : (
          <View style={styles.field}>
            <DatePicker
              label={t('income.form.anchorDate')}
              value={values.anchorDate}
              onChange={(anchorDate) => update({ anchorDate })}
            />
            <ThemedText type="caption" themeColor="textSecondary">
              {t('income.form.anchorDateHint')}
            </ThemedText>
          </View>
        )}
      </Card>

      <Card style={styles.card}>
        <View style={styles.switchRow}>
          <View style={styles.switchText}>
            <ThemedText type="smallBold">{t('income.form.fixedAmount')}</ThemedText>
            <ThemedText type="caption" themeColor="textSecondary">
              {t(isForeign ? 'income.form.fixedAmountHintForeign' : 'income.form.fixedAmountHint')}
            </ThemedText>
          </View>
          <Switch
            value={values.fixed}
            onValueChange={(fixed) => update({ fixed })}
            accessibilityLabel={t('income.form.fixedAmount')}
          />
        </View>
      </Card>

      <Card style={styles.card}>
        <Select
          label={t('income.form.end.label')}
          value={values.endType}
          options={END_KINDS.map((option) => ({ value: option, label: t(END_LABEL_KEY[option]) }))}
          onChange={(endType) => update({ endType })}
        />
        {values.endType === 'count' && (
          <TextField
            label={t('income.form.end.countLabel')}
            value={values.endCount}
            onChangeText={(endCount) => update({ endCount })}
            keyboardType="number-pad"
            inputMode="numeric"
          />
        )}
        {values.endType === 'lastMonth' && (
          <DatePicker
            label={t('income.form.end.monthLabel')}
            value={values.endMonth}
            onChange={(endMonth) => update({ endMonth })}
          />
        )}
        <ThemedText type="caption" themeColor="textSecondary">
          {t('income.form.end.hint')}
        </ThemedText>
      </Card>

      {isNew && (
        <Card style={styles.card}>
          <View style={styles.field}>
            <ThemedText type="smallBold" themeColor="textSecondary">
              {t('income.form.start.label')}
            </ThemedText>
            <SegmentedControl
              options={START_OPTIONS.map((option) => ({
                value: option,
                label: t(`income.form.start.${option}`),
              }))}
              value={values.start}
              onChange={(start) => update({ start })}
            />
          </View>
        </Card>
      )}

      {!isNew && currentMonth === 'open' && (
        <Card style={styles.card}>
          <View style={styles.switchRow}>
            <View style={styles.switchText}>
              <ThemedText type="smallBold">{t('income.form.applyToCurrent')}</ThemedText>
              <ThemedText type="caption" themeColor="textSecondary">
                {t('income.form.applyToCurrentHint')}
              </ThemedText>
            </View>
            <Checkbox
              checked={values.applyToCurrentMonth}
              onValueChange={(applyToCurrentMonth) => update({ applyToCurrentMonth })}
              accessibilityLabel={t('income.form.applyToCurrent')}
            />
          </View>
        </Card>
      )}
      {!isNew && currentMonth === 'received' && (
        <ThemedText type="caption" themeColor="textSecondary">
          {t('income.form.currentReceivedNote')}
        </ThemedText>
      )}
      {!isNew && currentMonth === 'skipped' && (
        <ThemedText type="caption" themeColor="textSecondary">
          {t('income.form.currentSkippedNote')}
        </ThemedText>
      )}

      {error && (
        <ThemedText type="small" themeColor="danger" accessibilityRole="alert">
          {t(ERROR_KEY[error])}
        </ThemedText>
      )}

      <SheetButtons
        onCancel={handleCancel}
        confirmLabel={submitLabel}
        onConfirm={handleSave}
        confirmDisabled={isSaving}
      />

      <DiscardChangesSheet
        isOpen={isDiscardOpen}
        onKeepEditing={() => setIsDiscardOpen(false)}
        onDiscard={() => {
          setIsDiscardOpen(false);
          onCancel();
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  form: {
    gap: Spacing.three,
  },
  card: {
    gap: Spacing.three,
  },
  // Holds the category picker, whose list floats over the cards below.
  cardWithPicker: {
    zIndex: 1,
  },
  field: {
    gap: Spacing.one,
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: Spacing.three,
  },
  switchText: {
    flex: 1,
    gap: Spacing.half,
  },
});
