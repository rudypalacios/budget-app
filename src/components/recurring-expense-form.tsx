import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { CategoryPicker } from '@/components/category-picker';
import { AmountCurrencyField } from '@/components/amount-currency-field';
import { RecurringGroupField } from '@/components/recurring-group-field';
import { RecurringRulesFields } from '@/components/recurring-rules-fields';
import { ThemedText } from '@/components/themed-text';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { DiscardChangesSheet } from '@/components/ui/discard-changes-sheet';
import { TextField } from '@/components/ui/text-field';
import { Spacing } from '@/constants/theme';
import { useDiscardGuard } from '@/hooks/use-discard-guard';
import { groupHasOtherRemainder, useRecurringRules } from '@/hooks/use-recurring-rules';
import { parseAmountInput } from '@/lib/currency-input';
import type { CurrentMonthState } from '@/lib/expense-instances';
import { BLANK_RECURRING_RULES, type RecurringRulesValues } from '@/lib/recurring-expense-rules';
import { useCategoriesStore } from '@/store/categories';
import type { CurrencyCode } from '@/types/firestore';

export type RecurringExpenseFormValues = {
  name: string;
  amount: string;
  categoryId: string;
  dueDay: string;
  currency: CurrencyCode;
  recurringGroupId: string | null;
  rules: RecurringRulesValues;
  // Edit only: also apply the change to this month's open instance.
  applyToCurrentMonth: boolean;
};

export type RecurringExpenseFormProps = {
  initialValues?: RecurringExpenseFormValues;
  // Set on Edit so the expense doesn't count as "another" remainder against
  // itself.
  editingId?: string;
  // Edit only: what this month holds for the expense, which decides whether
  // to offer "apply to this month too" or explain why not.
  currentMonth?: CurrentMonthState;
  submitLabel: string;
  onSubmit: (values: RecurringExpenseFormValues) => void | Promise<void>;
  onCancel: () => void;
  // The app's current default-currency setting — a recurring definition's
  // currency/rate stay genuinely editable here (data-model.md §5: a "live
  // template", re-editable), unlike the one-time/instance forms.
  defaultCurrency: CurrencyCode;
};

export function RecurringExpenseForm({
  initialValues,
  editingId,
  currentMonth = 'none',
  submitLabel,
  onSubmit,
  onCancel,
  defaultCurrency,
}: RecurringExpenseFormProps) {
  const { t } = useTranslation();
  const categories = useCategoriesStore((state) => state.items);
  const expenseCategories = categories.filter(
    (category) =>
      category.lifecycleState === 'active' &&
      (category.type === 'expense' || category.type === 'both'),
  );

  const [startingValues] = useState<RecurringExpenseFormValues>(
    () =>
      initialValues ?? {
        name: '',
        amount: '',
        categoryId: expenseCategories[0]?.id ?? '',
        dueDay: '1',
        currency: defaultCurrency,
        recurringGroupId: null,
        rules: BLANK_RECURRING_RULES,
        applyToCurrentMonth: false,
      },
  );
  const [values, setValues] = useState<RecurringExpenseFormValues>(startingValues);
  const isDirty = JSON.stringify(values) !== JSON.stringify(startingValues);
  const { requestCancel, sheetProps } = useDiscardGuard(isDirty, onCancel);
  const { takenBy, error: rulesError } = useRecurringRules(
    values.rules,
    values.recurringGroupId,
    editingId,
  );

  // The remainder only exists inside a group, and a group has only one:
  // moving to no group, or to one that already has it, drops the flag.
  function handleGroupChange(recurringGroupId: string | null) {
    setValues((current) => ({
      ...current,
      recurringGroupId,
      rules:
        !recurringGroupId || groupHasOtherRemainder(recurringGroupId, editingId)
          ? { ...current.rules, isStatementRemainder: false }
          : current.rules,
    }));
  }

  const parsedAmount = parseAmountInput(values.amount);
  const parsedDueDay = Number(values.dueDay);
  const isValid =
    !!values.name.trim() &&
    !!values.categoryId &&
    Number.isFinite(parsedAmount) &&
    parsedAmount > 0 &&
    Number.isInteger(parsedDueDay) &&
    parsedDueDay >= 1 &&
    parsedDueDay <= 31 &&
    rulesError === null;

  const [isSaving, setIsSaving] = useState(false);

  async function handleSave() {
    setIsSaving(true);
    try {
      await onSubmit(values);
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <View style={styles.form}>
      <TextField
        label={t('common.name')}
        value={values.name}
        onChangeText={(name) => setValues((current) => ({ ...current, name }))}
        placeholder={t('recurringExpense.form.namePlaceholder')}
      />

      <AmountCurrencyField
        amount={values.amount}
        onAmountChange={(amount) => setValues((current) => ({ ...current, amount }))}
        amountPlaceholder={t('recurringExpense.form.amountPlaceholder')}
        amountLabel={
          values.rules.isStatementRemainder ? t('recurringRules.statementTotal') : undefined
        }
        currency={values.currency}
        onCurrencyChange={(currency) => setValues((current) => ({ ...current, currency }))}
        defaultCurrency={defaultCurrency}
      />

      <CategoryPicker
        label={t('common.category')}
        value={values.categoryId}
        options={expenseCategories}
        allCategories={categories}
        createTypes={['expense', 'both']}
        onChange={(categoryId) => setValues((current) => ({ ...current, categoryId }))}
      />

      <TextField
        label={t('recurringExpense.form.dueDayOfMonth')}
        value={values.dueDay}
        onChangeText={(dueDay) => setValues((current) => ({ ...current, dueDay }))}
        keyboardType="number-pad"
      />

      <RecurringGroupField value={values.recurringGroupId} onChange={handleGroupChange} />

      <RecurringRulesFields
        values={values.rules}
        onChange={(patch) =>
          setValues((current) => ({ ...current, rules: { ...current.rules, ...patch } }))
        }
        isForeignCurrency={values.currency !== defaultCurrency}
        hasGroup={!!values.recurringGroupId}
        takenBy={takenBy}
        error={rulesError}
      />

      {currentMonth === 'open' && (
        <View style={styles.checkRow}>
          <View style={styles.checkText}>
            <ThemedText type="smallBold">{t('recurringExpense.form.applyToCurrent')}</ThemedText>
            <ThemedText type="caption" themeColor="textSecondary">
              {t('recurringExpense.form.applyToCurrentHint')}
            </ThemedText>
          </View>
          <Checkbox
            checked={values.applyToCurrentMonth}
            onValueChange={(applyToCurrentMonth) =>
              setValues((current) => ({ ...current, applyToCurrentMonth }))
            }
            accessibilityLabel={t('recurringExpense.form.applyToCurrent')}
          />
        </View>
      )}
      {currentMonth === 'paid' && (
        <ThemedText type="caption" themeColor="textSecondary">
          {t('recurringExpense.form.currentPaidNote')}
        </ThemedText>
      )}
      {currentMonth === 'skipped' && (
        <ThemedText type="caption" themeColor="textSecondary">
          {t('recurringExpense.form.currentSkippedNote')}
        </ThemedText>
      )}

      <View style={styles.actionRow}>
        <Button
          label={submitLabel}
          onPress={handleSave}
          disabled={!isValid}
          style={styles.actionButton}
        />
        <Button
          label={t('common.cancel')}
          variant="secondary"
          onPress={requestCancel}
          disabled={isSaving}
          style={styles.actionButton}
        />
      </View>

      <DiscardChangesSheet {...sheetProps} />
    </View>
  );
}

const styles = StyleSheet.create({
  form: {
    gap: Spacing.two,
  },
  checkRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: Spacing.three,
  },
  checkText: {
    flex: 1,
    gap: Spacing.half,
  },
  actionRow: {
    flexDirection: 'row',
    gap: Spacing.two,
  },
  actionButton: {
    flex: 1,
  },
});
