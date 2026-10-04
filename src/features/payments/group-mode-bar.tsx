import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { TextField } from '@/components/ui/text-field';
import { Spacing } from '@/constants/theme';
import type { GroupCreationError } from '@/lib/group-mode';

export type GroupModeBarProps = {
  name: string;
  onNameChange: (name: string) => void;
  selectedCount: number;
  error: GroupCreationError | null;
  onCreate: () => void;
};

// Panel redesign (fase 4, panel-v4 §7) — the bar under the header while the
// "Agrupar" mode is on: the new group's name, how many rows are picked, and
// the button that creates it. What is a valid creation is decided by
// validateGroupCreation; this only shows its verdict.
export function GroupModeBar({
  name,
  onNameChange,
  selectedCount,
  error,
  onCreate,
}: GroupModeBarProps) {
  const { t } = useTranslation();
  return (
    <Card style={styles.bar}>
      <TextField
        label={t('payments.groupMode.nameLabel')}
        value={name}
        onChangeText={onNameChange}
        placeholder={t('payments.groupMode.namePlaceholder')}
      />
      <View style={styles.footer}>
        <ThemedText type="small" themeColor="textSecondary" accessibilityLiveRegion="polite">
          {t('payments.groupMode.selected', { count: selectedCount })}
        </ThemedText>
        <Button label={t('payments.groupMode.create')} onPress={onCreate} />
      </View>
      {error !== null && (
        <ThemedText type="small" themeColor="danger" accessibilityRole="alert">
          {t(error === 'tooFew' ? 'payments.groupMode.tooFew' : 'payments.groupMode.noName')}
        </ThemedText>
      )}
    </Card>
  );
}

const styles = StyleSheet.create({
  bar: {
    gap: Spacing.two,
  },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.two,
  },
});
