import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { ActionSheet } from '@/components/ui/action-sheet';
import { OptionRow } from '@/features/settings/option-row';
import type { HistoryTypeFilter } from '@/lib/history-filters';

const OPTIONS: HistoryTypeFilter[] = ['all', 'expense', 'income', 'skipped'];

export type HistoryFilterSheetProps = {
  isOpen: boolean;
  onClose: () => void;
  selected: HistoryTypeFilter;
  onSelect: (type: HistoryTypeFilter) => void;
};

// Four exclusive options with a ✓ on the active one (Historial redesign §5).
// Picking one applies it and closes the sheet.
export function HistoryFilterSheet({
  isOpen,
  onClose,
  selected,
  onSelect,
}: HistoryFilterSheetProps) {
  const { t } = useTranslation();

  return (
    <ActionSheet isOpen={isOpen} onClose={onClose} title={t('history.filter.title')}>
      <View>
        {OPTIONS.map((option) => (
          <OptionRow
            key={option}
            label={t(`history.filter.options.${option}`)}
            isSelected={option === selected}
            onPress={() => {
              onSelect(option);
              onClose();
            }}
          />
        ))}
      </View>
    </ActionSheet>
  );
}
