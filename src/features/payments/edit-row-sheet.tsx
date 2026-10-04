import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { CategoryPicker } from '@/components/category-picker';
import { ThemedText } from '@/components/themed-text';
import { ActionSheet } from '@/components/ui/action-sheet';
import { Button } from '@/components/ui/button';
import { DatePicker } from '@/components/ui/date-picker';
import { SheetButtons } from '@/components/ui/sheet-buttons';
import { TextField } from '@/components/ui/text-field';
import { Spacing } from '@/constants/theme';
import { parseAmountInput, sanitizeAmountInput } from '@/lib/currency-input';
import { buildRowEdit, editableFields, type RowEdit } from '@/lib/panel-edit';
import { deriveRate, estimateCharged } from '@/lib/payment-confirmation';
import type { PaymentRow } from '@/lib/payments-dashboard';
import type { Category } from '@/types/firestore';
import type { WithId } from '@/lib/firebase/firestore.types';

export type EditRowSheetProps = {
  row: PaymentRow;
  categories: readonly WithId<Category>[];
  defaultCurrency: string;
  onSave: (edit: RowEdit) => void;
  // Only for a recurring instance: jumps to its definition (RN-PAN §9.3).
  onEditRecurring?: () => void;
  onClose: () => void;
};

// Panel redesign (fase 3b, panel-v4 §9.3) — "Editar" on a row. Which fields
// show, and what a valid save is, come from src/lib/panel-edit.ts. Mount it
// per row (key it) so it starts from that row's values.
export function EditRowSheet({
  row,
  categories,
  defaultCurrency,
  onSave,
  onEditRecurring,
  onClose,
}: EditRowSheetProps) {
  const { t } = useTranslation();
  const fields = editableFields(row, defaultCurrency);
  const isInstance = row.kind === 'recurringInstance';
  const isIncome = row.direction === 'income';

  const [name, setName] = useState(row.name);
  const [categoryId, setCategoryId] = useState(row.categoryId);
  const [native, setNative] = useState(String(row.amount));
  const [charged, setCharged] = useState(String(row.amountInDefaultCurrency));
  const [chargedTouched, setChargedTouched] = useState(false);
  const [date, setDate] = useState<Date | null>(row.date);
  const [showError, setShowError] = useState(false);

  const categoryType = isIncome ? 'income' : 'expense';
  const options = categories.filter(
    (category) =>
      category.lifecycleState === 'active' &&
      (category.type === categoryType || category.type === 'both'),
  );

  function onNativeChange(text: string) {
    const next = sanitizeAmountInput(text);
    setNative(next);
    setShowError(false);
    // RN-PAN-B6: until the user types the charged amount themselves, it
    // follows the native one at the row's own rate.
    if (fields.charged && !chargedTouched) {
      const amount = parseAmountInput(next);
      const rate = row.amount > 0 ? row.amountInDefaultCurrency / row.amount : 0;
      if (amount > 0 && rate > 0)
        setCharged(String(estimateCharged(amount, rate, defaultCurrency)));
    }
  }

  const rate = fields.charged
    ? deriveRate(parseAmountInput(native), parseAmountInput(charged))
    : null;

  function handleSave() {
    const edit = buildRowEdit(
      row,
      {
        name,
        categoryId,
        native: parseAmountInput(native),
        charged: parseAmountInput(charged),
        date,
      },
      defaultCurrency,
    );
    if (edit === null) {
      setShowError(true);
      return;
    }
    onSave(edit);
  }

  return (
    <ActionSheet
      isOpen
      onClose={onClose}
      title={isInstance ? t('payments.edit.titleInstance') : t('payments.edit.title')}
    >
      {fields.name ? (
        <TextField
          label={t('common.name')}
          value={name}
          onChangeText={(text) => {
            setName(text);
            setShowError(false);
          }}
        />
      ) : (
        <ThemedText type="smallBold">{row.name}</ThemedText>
      )}

      {fields.amount && (
        <TextField
          label={t('common.amountWithCurrency', { currency: row.currency })}
          value={native}
          onChangeText={onNativeChange}
          keyboardType="decimal-pad"
          inputMode="decimal"
        />
      )}
      {fields.charged && (
        <>
          <TextField
            label={t(isIncome ? 'payments.confirm.received' : 'payments.confirm.charged', {
              currency: defaultCurrency,
            })}
            value={charged}
            onChangeText={(text) => {
              setCharged(sanitizeAmountInput(text));
              setChargedTouched(true);
              setShowError(false);
            }}
            keyboardType="decimal-pad"
            inputMode="decimal"
          />
          {rate !== null && (
            <ThemedText type="caption">
              {t('payments.confirm.rate', { rate: rate.toFixed(4) })}
            </ThemedText>
          )}
        </>
      )}

      <DatePicker
        label={t('payments.edit.dueDate')}
        value={date}
        onChange={(next) => {
          setDate(next);
          setShowError(false);
        }}
      />

      {fields.category && (
        <CategoryPicker
          label={t('common.category')}
          value={categoryId}
          options={options}
          allCategories={categories}
          createTypes={[categoryType]}
          onChange={(next) => {
            setCategoryId(next);
            setShowError(false);
          }}
        />
      )}

      {row.paid && <ThemedText type="caption">{t('payments.edit.paidNote')}</ThemedText>}
      {isInstance && !row.paid && (
        <View style={styles.note}>
          <ThemedText type="caption">{t('payments.edit.instanceNote')}</ThemedText>
          {onEditRecurring && (
            <Button
              label={t('payments.menu.editRecurring')}
              variant="secondary"
              onPress={onEditRecurring}
            />
          )}
        </View>
      )}

      {showError && (
        <ThemedText type="small" themeColor="danger" accessibilityRole="alert">
          {t('payments.edit.invalid')}
        </ThemedText>
      )}

      <SheetButtons
        onCancel={onClose}
        confirmLabel={t('common.saveChanges')}
        onConfirm={handleSave}
      />
    </ActionSheet>
  );
}

const styles = StyleSheet.create({
  note: {
    gap: Spacing.two,
  },
});
