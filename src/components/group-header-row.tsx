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
        {/* Name and total on the first row, pinned to the top so they line
            up; the member count under them spans the full width. */}
        <View style={styles.groupHeaderMain}>
          <View style={styles.topLine}>
            <ThemedText type="smallBold" style={styles.nameText}>
              {section.name}
            </ThemedText>
            <ThemedText type="smallBold">
              {`${isEstimate ? '≈ ' : ''}${formatCurrency(section.subtotal, defaultCurrency)}`}
            </ThemedText>
            <SymbolView
              name={{ ios: 'chevron.right', android: 'chevron_right', web: 'chevron_right' }}
              size={14}
              weight="bold"
              tintColor={theme.textSecondary}
              style={[styles.chevron, { transform: [{ rotate: expanded ? '-90deg' : '90deg' }] }]}
            />
          </View>
          <ThemedText type="caption" themeColor="textSecondary">
            {t('recurringGroups.memberCount', { count: section.members.length })}
          </ThemedText>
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
    borderRadius: Spacing.two,
  },
  groupHeaderMain: {
    flex: 1,
    minWidth: 0,
    gap: Spacing.half,
  },
  topLine: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: Spacing.two,
  },
  nameText: {
    flex: 1,
    minWidth: 0,
  },
  // The glyph is shorter than a text line: nudged down to sit on its middle.
  chevron: {
    marginTop: Spacing.one + Spacing.half,
  },
});
