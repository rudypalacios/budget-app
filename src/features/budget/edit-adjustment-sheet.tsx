import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { ActionSheet } from '@/components/ui/action-sheet';
import { Button } from '@/components/ui/button';
import { TextField } from '@/components/ui/text-field';
import { getCurrencySymbol } from '@/constants/currencies';
import { Spacing } from '@/constants/theme';
import { balanceAfterEdit, type LastAdjustment } from '@/lib/balance-adjustment';
import { parseAmountInput, sanitizeAmountInput } from '@/lib/currency-input';
import { formatDayMonth } from '@/lib/format-date';
import { formatSignedCurrency } from '@/lib/format-currency';
import {
  deleteBalanceAdjustment,
  editBalanceAdjustment,
  undoDeleteBalanceAdjustment,
} from '@/store/balance-adjustment';
import { showToast } from '@/store/toast';
import type { CurrencyCode } from '@/types/firestore';

export type EditAdjustmentSheetProps = {
  isOpen: boolean;
  onClose: () => void;
  last: LastAdjustment;
  // The current balance the app shows today (BudgetSummary.overall).
  appBalance: number;
  defaultCurrency: CurrencyCode;
};

// Edits or deletes the most recent balance adjustment. Only the amount can
// change — see editBalanceAdjustment for why the direction can't.
export function EditAdjustmentSheet({ isOpen, onClose, ...formProps }: EditAdjustmentSheetProps) {
  const { t } = useTranslation();

  return (
    <ActionSheet isOpen={isOpen} onClose={onClose} title={t('budget.adjustment.edit.title')}>
      {isOpen && <EditAdjustmentForm onClose={onClose} {...formProps} />}
    </ActionSheet>
  );
}

function EditAdjustmentForm({
  onClose,
  last,
  appBalance,
  defaultCurrency,
}: Omit<EditAdjustmentSheetProps, 'isOpen'>) {
  const { t, i18n } = useTranslation();
  // An adjustment is always saved in the default currency with rate 1, so its
  // stored amount is already the figure the Overall balance moved by.
  const previousAmount = last.record.amountInDefaultCurrency;
  const [value, setValue] = useState(String(previousAmount));
  const [error, setError] = useState<string | undefined>(undefined);

  const nextAmount = parseAmountInput(value);
  const isValid = value.trim() !== '' && Number.isFinite(nextAmount) && nextAmount > 0;
  const date = formatDayMonth(last.record.paidDate?.toDate() ?? new Date(), i18n.language);

  function handleSave() {
    if (!isValid) {
      setError(t('budget.adjustment.edit.invalid'));
      return;
    }
    // Not awaited, same reason as saveBalanceAdjustment: offline-first.
    editBalanceAdjustment(last, nextAmount).catch(() => {
      showToast(t('budget.adjustment.edit.updateFailed'));
    });
    onClose();
    showToast(
      t('budget.adjustment.edit.updated', {
        amount: formatSignedCurrency(
          last.kind === 'expense' ? -nextAmount : nextAmount,
          defaultCurrency,
          { showPlus: true },
        ),
      }),
    );
  }

  function handleDelete() {
    deleteBalanceAdjustment(last).catch(() => {
      showToast(t('budget.adjustment.edit.deleteFailed'));
    });
    onClose();
    showToast(t('budget.adjustment.edit.deleted'), {
      actions: [
        {
          label: t('common.undo'),
          onPress: () => {
            undoDeleteBalanceAdjustment(last).catch(() => {
              showToast(t('budget.adjustment.edit.undoFailed'));
            });
          },
        },
      ],
    });
  }

  return (
    <>
      <ThemedText type="caption">
        {t(
          last.kind === 'expense'
            ? 'budget.adjustment.edit.subtitleExpense'
            : 'budget.adjustment.edit.subtitleIncome',
          { date },
        )}
      </ThemedText>

      <TextField
        label={t('budget.adjustment.edit.field', { currency: getCurrencySymbol(defaultCurrency) })}
        value={value}
        onChangeText={(text) => {
          setValue(sanitizeAmountInput(text));
          setError(undefined);
        }}
        keyboardType="decimal-pad"
        autoFocus
        error={error}
      />

      {/* One tight group: the two lines belong together, so they sit closer
          than the sheet's usual spacing between separate blocks, and flush
          with the title and field (no inset box). */}
      <View style={styles.notes}>
        {isValid && (
          <ThemedText type="small" themeColor="textSecondary">
            {t('budget.adjustment.edit.newBalance', {
              amount: formatSignedCurrency(
                balanceAfterEdit(
                  appBalance,
                  last.kind,
                  previousAmount,
                  nextAmount,
                  defaultCurrency,
                ),
                defaultCurrency,
              ),
            })}
          </ThemedText>
        )}
        <ThemedText type="caption" themeColor="textSecondary">
          {t('budget.adjustment.edit.directionHint')}
        </ThemedText>
      </View>

      <View style={styles.buttons}>
        <Button
          label={t('budget.adjustment.edit.delete')}
          variant="danger"
          onPress={handleDelete}
          style={styles.button}
        />
        <Button
          label={t('budget.adjustment.edit.save')}
          onPress={handleSave}
          style={styles.button}
        />
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  notes: {
    gap: Spacing.one,
  },
  buttons: {
    flexDirection: 'row',
    gap: Spacing.two,
  },
  button: {
    flex: 1,
  },
});
