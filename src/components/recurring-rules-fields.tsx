import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { DatePicker } from '@/components/ui/date-picker';
import { Select } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { TextField } from '@/components/ui/text-field';
import { Spacing } from '@/constants/theme';
import type { RecurrenceEndKind } from '@/lib/income-form';
import type { RecurringRulesError, RecurringRulesValues } from '@/lib/recurring-expense-rules';

const END_KINDS: readonly RecurrenceEndKind[] = ['never', 'count', 'lastMonth'];

export type RecurringRulesFieldsProps = {
  values: RecurringRulesValues;
  onChange: (patch: Partial<RecurringRulesValues>) => void;
  isForeignCurrency: boolean;
  // The remainder only exists inside a group.
  hasGroup: boolean;
  // Name of the group's current remainder when it is another expense — a
  // group has only one, so this one can't also be it.
  takenBy: string | null;
  error: RecurringRulesError | null;
};

// "Fixed amount", "is what's left of the statement" and "ends" — the rules
// part of a recurring expense, rendered the same by the create form
// (ExpenseForm) and the edit form (RecurringExpenseForm). Validation and
// what gets stored live in src/lib/recurring-expense-rules.ts.
export function RecurringRulesFields({
  values,
  onChange,
  isForeignCurrency,
  hasGroup,
  takenBy,
  error,
}: RecurringRulesFieldsProps) {
  const { t } = useTranslation();

  return (
    <View style={styles.fields}>
      {/* The remainder has no amount to confirm, so "fixed" doesn't apply. */}
      {!values.isStatementRemainder && (
        <SwitchRow
          label={t('recurringRules.fixedAmount')}
          hint={t(
            isForeignCurrency
              ? 'recurringRules.fixedAmountHintForeign'
              : 'recurringRules.fixedAmountHint',
          )}
          value={values.fixedAmount}
          onValueChange={(fixedAmount) => onChange({ fixedAmount })}
        />
      )}

      {hasGroup && (
        <SwitchRow
          label={t('recurringRules.statementRemainder')}
          hint={
            takenBy && !values.isStatementRemainder
              ? t('recurringRules.statementRemainderTaken', { name: takenBy })
              : t('recurringRules.statementRemainderHint')
          }
          value={values.isStatementRemainder}
          disabled={!!takenBy && !values.isStatementRemainder}
          onValueChange={(isStatementRemainder) => onChange({ isStatementRemainder })}
        />
      )}

      <Select
        label={t('recurringRules.end.label')}
        value={values.endType}
        options={END_KINDS.map((kind) => ({ value: kind, label: t(`recurringRules.end.${kind}`) }))}
        onChange={(endType) => onChange({ endType })}
      />
      {values.endType === 'count' && (
        <TextField
          label={t('recurringRules.end.countLabel')}
          value={values.endCount}
          onChangeText={(endCount) => onChange({ endCount })}
          keyboardType="number-pad"
          inputMode="numeric"
        />
      )}
      {values.endType === 'lastMonth' && (
        <DatePicker
          label={t('recurringRules.end.monthLabel')}
          value={values.endMonth}
          onChange={(endMonth) => onChange({ endMonth })}
        />
      )}
      <ThemedText type="caption" themeColor="textSecondary">
        {t('recurringRules.end.hint')}
      </ThemedText>

      {error && (
        <ThemedText type="small" themeColor="danger" accessibilityRole="alert">
          {t(`recurringRules.errors.${error}`, { name: takenBy ?? '' })}
        </ThemedText>
      )}
    </View>
  );
}

type SwitchRowProps = {
  label: string;
  hint: string;
  value: boolean;
  disabled?: boolean;
  onValueChange: (value: boolean) => void;
};

function SwitchRow({ label, hint, value, disabled, onValueChange }: SwitchRowProps) {
  return (
    <View style={styles.switchRow}>
      <View style={styles.switchText}>
        <ThemedText type="smallBold">{label}</ThemedText>
        <ThemedText type="caption" themeColor="textSecondary">
          {hint}
        </ThemedText>
      </View>
      <Switch
        value={value}
        onValueChange={onValueChange}
        disabled={disabled}
        accessibilityLabel={label}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  fields: {
    gap: Spacing.two,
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
