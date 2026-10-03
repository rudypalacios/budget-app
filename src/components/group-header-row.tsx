import { SymbolView } from 'expo-symbols';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { IconButton } from '@/components/ui/icon-button';
import { useTheme } from '@/hooks/use-theme';
import { formatCurrency } from '@/lib/format-currency';
import type { GroupableItem, GroupSection } from '@/lib/recurring-groups';
import { Spacing } from '@/constants/theme';

type GroupHeaderProps<T extends GroupableItem> = {
  section: GroupSection<T>;
  expanded: boolean;
  onToggleExpanded: (groupId: string) => void;
  defaultCurrency: string;
  // "≈" before the total: it holds an amount that is only worked out (a
  // group's statement remainder), not an exact sum.
  isEstimate?: boolean;
  // Shows a ⋮ button, a sibling of the expand button (so tapping it never
  // toggles the group).
  onOpenMenu?: (groupId: string) => void;
};

// Stage 18 redo (FR-21f) — the group header row: name, member count,
// combined subtotal, and a chevron-accordion revealing members. Generic
// over T since it's reused by the Payments Dashboard (PaymentRow members)
// and the Expenses tab's "Una vez"/"Recurrentes" sections
// (RecurringExpense-definition-shaped members) — only ever touches
// section.groupId/name/members.length/subtotal, so the type signature is
// all that needs to change between them.
export function GroupHeaderRow<T extends GroupableItem>({
  section,
  expanded,
  onToggleExpanded,
  defaultCurrency,
  isEstimate = false,
  onOpenMenu,
}: GroupHeaderProps<T>) {
  const { t } = useTranslation();
  const theme = useTheme();

  return (
    <View style={styles.headerRow}>
      <Pressable
        onPress={() => onToggleExpanded(section.groupId)}
        accessibilityRole="button"
        accessibilityState={{ expanded }}
        accessibilityLabel={t(
          expanded ? 'recurringGroups.hideMembers' : 'recurringGroups.showMembers',
          {
            name: section.name,
          },
        )}
        style={styles.groupHeader}
      >
        <View style={styles.groupHeaderMain}>
          <ThemedText type="smallBold">{section.name}</ThemedText>
          <ThemedText type="caption" themeColor="textSecondary">
            {t('recurringGroups.memberCount', { count: section.members.length })}
          </ThemedText>
        </View>
        <View style={styles.groupHeaderAside}>
          <ThemedText type="smallBold">
            {`${isEstimate ? '≈ ' : ''}${formatCurrency(section.subtotal, defaultCurrency)}`}
          </ThemedText>
          <SymbolView
            name={{ ios: 'chevron.right', android: 'chevron_right', web: 'chevron_right' }}
            size={14}
            weight="bold"
            tintColor={theme.textSecondary}
            style={{ transform: [{ rotate: expanded ? '-90deg' : '90deg' }] }}
          />
        </View>
      </Pressable>
      {onOpenMenu && (
        <IconButton
          name={{ ios: 'ellipsis', android: 'more_vert', web: 'more_vert' }}
          onPress={() => onOpenMenu(section.groupId)}
          accessibilityLabel={t('recurringGroups.actionsFor', { name: section.name })}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  // Stage 18 redo (FR-21f) — the group header row, same
  // Pressable-with-chevron accordion idiom as category-budget-card.tsx.
  groupHeader: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderRadius: Spacing.two,
  },
  groupHeaderMain: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    flexShrink: 1,
  },
  groupHeaderAside: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
});
