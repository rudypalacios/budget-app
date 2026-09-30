import { SymbolView } from 'expo-symbols';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { MinTouchTarget } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import type { HistoryTypeFilter } from '@/lib/history-filters';

export type HistoryToolbarProps = {
  query: string;
  onQueryChange: (query: string) => void;
  type: HistoryTypeFilter;
  onOpenFilter: () => void;
  onClearType: () => void;
};

// Search field + filter button, and — when a filter is on — a chip naming
// it with an × to clear it (historial-v2's `.tools` and `.fchip`).
export function HistoryToolbar({
  query,
  onQueryChange,
  type,
  onOpenFilter,
  onClearType,
}: HistoryToolbarProps) {
  const { t } = useTranslation();
  const theme = useTheme();
  const isFiltered = type !== 'all';
  const filterName = t(`history.filter.options.${type}`);

  return (
    <View style={styles.wrap}>
      <View style={styles.tools}>
        <View style={styles.search}>
          <View style={styles.searchIcon} pointerEvents="none">
            <SymbolView
              name={{ ios: 'magnifyingglass', android: 'search', web: 'search' }}
              size={16}
              tintColor={theme.textSecondary}
            />
          </View>
          <TextInput
            value={query}
            onChangeText={onQueryChange}
            placeholder={t('history.search.placeholder')}
            placeholderTextColor={theme.textSecondary}
            accessibilityLabel={t('history.search.label')}
            autoCorrect={false}
            autoCapitalize="none"
            returnKeyType="search"
            style={[
              styles.input,
              {
                color: theme.text,
                backgroundColor: theme.backgroundElement,
                borderColor: theme.border,
              },
            ]}
          />
        </View>

        <Pressable
          onPress={onOpenFilter}
          accessibilityRole="button"
          accessibilityLabel={
            isFiltered
              ? t('history.filter.buttonActive', { filter: filterName })
              : t('history.filter.button')
          }
          style={({ pressed }) => [
            styles.filterButton,
            { borderColor: theme.border },
            pressed && { backgroundColor: theme.backgroundSelected },
          ]}
        >
          <SymbolView
            name={{
              ios: 'line.3.horizontal.decrease',
              android: 'filter_list',
              web: 'filter_list',
            }}
            size={20}
            tintColor={theme.text}
          />
          {isFiltered && <View style={[styles.dot, { backgroundColor: theme.tint }]} />}
        </Pressable>
      </View>

      {isFiltered && (
        <Pressable
          onPress={onClearType}
          accessibilityRole="button"
          accessibilityLabel={t('history.filter.remove', { filter: filterName })}
          style={({ pressed }) => [
            styles.chip,
            { borderColor: theme.border },
            pressed && { backgroundColor: theme.backgroundSelected },
          ]}
        >
          <ThemedText type="small" style={styles.chipLabel}>
            {filterName}
          </ThemedText>
          <SymbolView
            name={{ ios: 'xmark', android: 'close', web: 'close' }}
            size={14}
            tintColor={theme.text}
          />
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    gap: 8,
  },
  tools: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  search: {
    flex: 1,
    justifyContent: 'center',
  },
  searchIcon: {
    position: 'absolute',
    left: 12,
    zIndex: 1,
  },
  input: {
    minHeight: MinTouchTarget,
    borderWidth: 1,
    borderRadius: 8,
    paddingLeft: 36,
    paddingRight: 10,
    fontSize: 16,
  },
  filterButton: {
    width: MinTouchTarget,
    height: MinTouchTarget,
    borderWidth: 1,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dot: {
    position: 'absolute',
    top: 8,
    right: 8,
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  // The prototype's chip is 36px; raised to the 44px minimum touch target
  // (Historial redesign §8).
  chip: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: MinTouchTarget,
    paddingHorizontal: 12,
    borderWidth: 1,
    borderRadius: 999,
  },
  chipLabel: {
    fontSize: 13,
  },
});
