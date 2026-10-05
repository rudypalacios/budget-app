import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { ActionSheet } from '@/components/ui/action-sheet';
import { ActionSheetItem } from '@/components/ui/action-sheet-item';
import { SheetButtons } from '@/components/ui/sheet-buttons';
import { Spacing } from '@/constants/theme';
import type { StopOperation } from '@/store/stop-income';

export type StopIncomeSheetProps = {
  isOpen: boolean;
  onClose: () => void;
  // The recurring income being archived or deleted.
  name: string;
  operation: StopOperation;
  // `removeCurrent`: also remove this month's pending payment.
  onConfirm: (removeCurrent: boolean) => void;
};

// Asked when archiving/deleting a recurring income whose payment for this
// month is still pending: stopping the definition doesn't touch that
// payment, so the user chooses whether it stays or goes too (ingresos-v1
// prototype). Laid out like the group menu (icon, label, one-line
// description per row) so the two sheets read as one family.
export function StopIncomeSheet({
  isOpen,
  onClose,
  name,
  operation,
  onConfirm,
}: StopIncomeSheetProps) {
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
      <ThemedText type="caption" themeColor="textSecondary" style={styles.message}>
        {t('income.stop.message', { name })}
      </ThemedText>
      <ActionSheetItem
        icon={{ ios: 'eye', android: 'visibility', web: 'visibility' }}
        label={t('income.stop.keepCurrent')}
        description={t('income.stop.keepCurrentHint')}
        selected={!removeCurrent}
        onPress={() => setRemoveCurrent(false)}
      />
      <ActionSheetItem
        icon={{ ios: 'eye.slash', android: 'visibility_off', web: 'visibility_off' }}
        label={t('income.stop.removeCurrent')}
        description={t('income.stop.removeCurrentHint')}
        selected={removeCurrent}
        onPress={() => setRemoveCurrent(true)}
      />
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
    paddingHorizontal: Spacing.one,
    marginBottom: Spacing.one,
  },
});
