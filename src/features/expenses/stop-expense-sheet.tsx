import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { ActionSheet } from '@/components/ui/action-sheet';
import { SheetButtons } from '@/components/ui/sheet-buttons';
import { Spacing } from '@/constants/theme';
import { OptionRow } from '@/features/settings/option-row';
import type { StopOperation } from '@/store/stop-expense';

export type StopExpenseSheetProps = {
  isOpen: boolean;
  onClose: () => void;
  // The recurring expense being archived or deleted.
  name: string;
  operation: StopOperation;
  // `removeCurrent`: also remove this month's pending payment.
  onConfirm: (removeCurrent: boolean) => void;
};

// Asked when archiving/deleting a recurring expense whose payment for this
// month is still pending: stopping the definition doesn't touch that
// payment, so the user chooses whether it stays or goes too (gastos-v1
// prototype).
export function StopExpenseSheet({
  isOpen,
  onClose,
  name,
  operation,
  onConfirm,
}: StopExpenseSheetProps) {
  const { t } = useTranslation();
  const [removeCurrent, setRemoveCurrent] = useState(false);
  const isDelete = operation === 'trash';

  function handleClose() {
    setRemoveCurrent(false);
    onClose();
  }

  function handleConfirm() {
    const choice = removeCurrent;
    setRemoveCurrent(false);
    onConfirm(choice);
  }

  return (
    <ActionSheet
      isOpen={isOpen}
      onClose={handleClose}
      title={isDelete ? t('common.delete') : t('common.archive')}
    >
      <ThemedText type="small" themeColor="textSecondary" style={styles.message}>
        {t('expenses.stop.message', { name })}
      </ThemedText>
      <OptionRow
        indicator="radio"
        label={t('expenses.stop.keepCurrent')}
        isSelected={!removeCurrent}
        onPress={() => setRemoveCurrent(false)}
      />
      <ThemedText type="caption" themeColor="textSecondary" style={styles.description}>
        {t('expenses.stop.keepCurrentHint')}
      </ThemedText>
      <OptionRow
        indicator="radio"
        label={t('expenses.stop.removeCurrent')}
        isSelected={removeCurrent}
        onPress={() => setRemoveCurrent(true)}
      />
      <ThemedText type="caption" themeColor="textSecondary" style={styles.description}>
        {t('expenses.stop.removeCurrentHint')}
      </ThemedText>
      <SheetButtons
        onCancel={handleClose}
        cancelLabel={t('common.cancel')}
        confirmLabel={isDelete ? t('common.delete') : t('common.archive')}
        confirmVariant={isDelete ? 'danger' : 'primary'}
        onConfirm={handleConfirm}
      />
    </ActionSheet>
  );
}

const styles = StyleSheet.create({
  message: {
    marginBottom: Spacing.one,
  },
  description: {
    paddingHorizontal: Spacing.three,
    marginBottom: Spacing.two,
  },
});
