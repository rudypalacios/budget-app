import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { ActionSheet } from '@/components/ui/action-sheet';
import { SheetButtons } from '@/components/ui/sheet-buttons';
import { TextField } from '@/components/ui/text-field';
import { getCurrencySymbol } from '@/constants/currencies';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { computeAdjustment } from '@/lib/balance-adjustment';
import { parseAmountInput, sanitizeAmountInput } from '@/lib/currency-input';
import { formatSignedCurrency } from '@/lib/format-currency';
import { saveBalanceAdjustment } from '@/store/balance-adjustment';
import { showToast } from '@/store/toast';
import type { CurrencyCode } from '@/types/firestore';

export type BalanceAdjustmentSheetProps = {
  isOpen: boolean;
  onClose: () => void;
  // The Overall balance the app shows today (BudgetSummary.overall).
  appBalance: number;
  defaultCurrency: CurrencyCode;
};

// Lets the user say what is really in their account; the difference with the
// app's Overall balance is saved as an adjustment (src/store/balance-adjustment.ts).
// The Overall balance has no opening balance (see the budget.info.overall help
// text), so unrecorded spending makes it drift — this is the way to re-anchor it.
export function BalanceAdjustmentSheet({
  isOpen,
  onClose,
  ...formProps
}: BalanceAdjustmentSheetProps) {
  const { t } = useTranslation();

  // The form only mounts while open, so every opening starts empty.
  return (
    <ActionSheet isOpen={isOpen} onClose={onClose} title={t('budget.adjustment.sheet.title')}>
      {isOpen && <BalanceAdjustmentForm onClose={onClose} {...formProps} />}
    </ActionSheet>
  );
}

function BalanceAdjustmentForm({
  onClose,
  appBalance,
  defaultCurrency,
}: Omit<BalanceAdjustmentSheetProps, 'isOpen'>) {
  const { t } = useTranslation();
  const theme = useTheme();
  const [value, setValue] = useState('');
  const [error, setError] = useState<string | undefined>(undefined);

  // Only a typed, valid amount produces a preview; an empty field shows none.
  const real = value.trim() === '' ? null : parseAmountInput(value);
  const isValid = real !== null && Number.isFinite(real);
  const adjustment = isValid ? computeAdjustment(real, appBalance, defaultCurrency) : null;

  function handleSave() {
    if (!adjustment) {
      setError(t('budget.adjustment.sheet.invalid'));
      return;
    }
    if (adjustment.direction === 'none') {
      onClose();
      return;
    }
    saveBalanceAdjustment({
      adjustment,
      categoryName: t('budget.adjustment.categoryName'),
      recordName: t('budget.adjustment.recordName'),
      onError: () => showToast(t('budget.adjustment.sheet.saveFailed')),
    });
    onClose();
    const signed = adjustment.direction === 'expense' ? -adjustment.amount : adjustment.amount;
    showToast(
      t('budget.adjustment.sheet.saved', {
        amount: formatSignedCurrency(signed, defaultCurrency, { showPlus: true }),
      }),
    );
  }

  const notice = adjustment && noticeFor(adjustment.direction);

  return (
    <>
      <ThemedText type="caption">
        {t('budget.adjustment.sheet.appBalance', {
          amount: formatSignedCurrency(appBalance, defaultCurrency),
        })}
      </ThemedText>

      <TextField
        label={t('budget.adjustment.sheet.field', { currency: getCurrencySymbol(defaultCurrency) })}
        value={value}
        onChangeText={(text) => {
          setValue(sanitizeAmountInput(text));
          setError(undefined);
        }}
        keyboardType="decimal-pad"
        autoFocus
        error={error}
      />

      {adjustment && notice && (
        <View style={[styles.notice, { backgroundColor: theme[notice.surface] }]}>
          <ThemedText type="smallBold" themeColor={notice.color}>
            {adjustment.direction === 'none'
              ? t('budget.adjustment.sheet.differenceNone')
              : t(`budget.adjustment.sheet.${notice.key}`, {
                  amount: formatSignedCurrency(
                    adjustment.direction === 'expense' ? -adjustment.amount : adjustment.amount,
                    defaultCurrency,
                    { showPlus: true },
                  ),
                })}
          </ThemedText>
          {adjustment.direction !== 'none' && (
            <ThemedText type="caption" themeColor={notice.color}>
              {t(`budget.adjustment.sheet.${notice.key}Hint`)}
            </ThemedText>
          )}
        </View>
      )}

      <ThemedText type="caption" themeColor="textSecondary">
        {t(
          adjustment?.direction === 'income'
            ? 'budget.adjustment.sheet.explainIncome'
            : 'budget.adjustment.sheet.explain',
        )}
      </ThemedText>

      <SheetButtons
        onCancel={onClose}
        confirmLabel={t('budget.adjustment.sheet.save')}
        onConfirm={handleSave}
        confirmDisabled={adjustment?.direction === 'none'}
      />
    </>
  );
}

// Colors and copy keys per outcome. The 'none' case reuses the neutral
// surface so "everything matches" doesn't read as a warning.
function noticeFor(direction: 'expense' | 'income' | 'none') {
  if (direction === 'expense') {
    return { key: 'differenceExpense', surface: 'dangerSurface', color: 'danger' } as const;
  }
  if (direction === 'income') {
    return { key: 'differenceIncome', surface: 'successSurface', color: 'success' } as const;
  }
  return { key: 'differenceNone', surface: 'backgroundElement', color: 'textSecondary' } as const;
}

const styles = StyleSheet.create({
  notice: {
    gap: Spacing.half,
    padding: Spacing.three,
    borderRadius: 8,
  },
});
