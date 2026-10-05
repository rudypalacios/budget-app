import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { RecurringGroupField } from '@/components/recurring-group-field';
import { ThemedText } from '@/components/themed-text';
import { Checkbox } from '@/components/ui/checkbox';
import { Dialog } from '@/components/ui/dialog';
import { Spacing } from '@/constants/theme';

export type GroupPickerDialogProps = {
  isOpen: boolean;
  onClose: () => void;
  value: string | null;
  // `applyToCurrentMonth` is only ever true when `offerApplyToCurrentMonth`
  // is set and the user ticked it.
  onSelect: (recurringGroupId: string | null, applyToCurrentMonth: boolean) => void;
  // A recurring expense whose instance this month is still open can take the
  // group on that instance too — otherwise the change starts next month.
  offerApplyToCurrentMonth?: boolean;
};

// Stage 18 redo (FR-21, data-model.md §11) — the Payments Dashboard's
// "Grupo…" row action. A thin Dialog shell around RecurringGroupField (the
// same picker ExpenseForm/RecurringExpenseForm use) so "create a new group
// inline" isn't implemented a third time — selecting anything (including
// "Ninguno") applies immediately and closes.
export function GroupPickerDialog({
  isOpen,
  onClose,
  value,
  onSelect,
  offerApplyToCurrentMonth = false,
}: GroupPickerDialogProps) {
  const { t } = useTranslation();
  const [applyToCurrentMonth, setApplyToCurrentMonth] = useState(false);

  return (
    <Dialog isOpen={isOpen} onClose={onClose} title={t('recurringGroups.pickerTitle')}>
      <RecurringGroupField
        value={value}
        onChange={(recurringGroupId) => {
          onSelect(recurringGroupId, offerApplyToCurrentMonth && applyToCurrentMonth);
          onClose();
        }}
      />
      {offerApplyToCurrentMonth && (
        <View style={styles.checkRow}>
          <View style={styles.checkText}>
            <ThemedText type="smallBold">{t('recurringGroups.applyToCurrent')}</ThemedText>
            <ThemedText type="caption" themeColor="textSecondary">
              {t('recurringGroups.applyToCurrentHint')}
            </ThemedText>
          </View>
          <Checkbox
            checked={applyToCurrentMonth}
            onValueChange={setApplyToCurrentMonth}
            accessibilityLabel={t('recurringGroups.applyToCurrent')}
          />
        </View>
      )}
    </Dialog>
  );
}

const styles = StyleSheet.create({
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
});
