import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { CategoryCreateSheet } from '@/components/category-create-sheet';
import type { CategoryType } from '@/components/category-form';
import { CategoryIcon } from '@/components/category-icon';
import { ThemedText } from '@/components/themed-text';
import { TextField } from '@/components/ui/text-field';
import { MinTouchTarget, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { categoryDisplayName } from '@/lib/category-display';
import { filterCategoriesByQuery, shouldOfferCreate } from '@/lib/category-combobox';
import type { WithId } from '@/lib/firebase/firestore.types';
import type { Category } from '@/types/firestore';

export type CategoryComboboxProps = {
  label: string;
  // Selected category id, or '' for none.
  value: string;
  onChange: (categoryId: string) => void;
  // The categories this field may pick from (active and of the right type).
  options: readonly WithId<Category>[];
  // Every category, hidden ones included — only used so "Create '…'" isn't
  // offered for a name that already exists.
  allCategories: readonly WithId<Category>[];
  // Types a category created from here may have; the first is pre-selected.
  createTypes: readonly [CategoryType, ...CategoryType[]];
};

const LIST_MAX_HEIGHT = 240;

// A category picker you can search by typing, with "Create '…'" when what
// you typed doesn't exist yet (Ingresos redesign, fase 1). The list opens
// inline under the field rather than in a floating Modal like Select's: a
// Modal would steal focus from the search box on web and native, and an
// overlay gap on web navigation is already a known issue (CLAUDE.md).
export function CategoryCombobox({
  label,
  value,
  onChange,
  options,
  allCategories,
  createTypes,
}: CategoryComboboxProps) {
  const { t } = useTranslation();
  const theme = useTheme();
  const [isOpen, setIsOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [isCreateOpen, setIsCreateOpen] = useState(false);

  const selected = options.find((option) => option.id === value);
  const matches = filterCategoriesByQuery(options, query);
  const offerCreate = shouldOfferCreate(allCategories, query);

  function close() {
    setIsOpen(false);
    setQuery('');
  }

  function handleSelect(categoryId: string) {
    onChange(categoryId);
    close();
  }

  return (
    <View style={styles.field}>
      <ThemedText type="smallBold" themeColor="textSecondary">
        {label}
      </ThemedText>
      <Pressable
        onPress={() => (isOpen ? close() : setIsOpen(true))}
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityValue={{ text: selected ? categoryDisplayName(selected) : undefined }}
        accessibilityState={{ expanded: isOpen }}
        style={[
          styles.trigger,
          { borderColor: theme.border, backgroundColor: theme.backgroundElement },
        ]}
      >
        <View style={styles.row}>
          {selected && <CategoryIcon icon={selected.icon} />}
          <ThemedText themeColor={selected ? 'text' : 'textSecondary'}>
            {selected ? categoryDisplayName(selected) : t('categories.combobox.placeholder')}
          </ThemedText>
        </View>
        <ThemedText themeColor="textSecondary">{isOpen ? '▴' : '▾'}</ThemedText>
      </Pressable>

      {isOpen && (
        <View
          style={[
            styles.panel,
            { borderColor: theme.border, backgroundColor: theme.backgroundElement },
          ]}
        >
          <View style={styles.search}>
            <TextField
              label={t('common.search')}
              value={query}
              onChangeText={setQuery}
              placeholder={t('categories.combobox.searchPlaceholder')}
              autoFocus
              autoCorrect={false}
            />
          </View>
          <ScrollView
            style={{ maxHeight: LIST_MAX_HEIGHT }}
            keyboardShouldPersistTaps="handled"
            nestedScrollEnabled
          >
            {matches.map((option) => (
              <Pressable
                key={option.id}
                onPress={() => handleSelect(option.id)}
                accessibilityRole="button"
                accessibilityState={{ selected: option.id === value }}
                style={styles.option}
              >
                <View style={styles.row}>
                  <CategoryIcon icon={option.icon} />
                  <ThemedText themeColor={option.id === value ? 'tint' : 'text'}>
                    {categoryDisplayName(option)}
                  </ThemedText>
                </View>
              </Pressable>
            ))}
            {matches.length === 0 && !offerCreate && (
              <ThemedText themeColor="textSecondary" style={styles.empty}>
                {t('categories.combobox.noResults')}
              </ThemedText>
            )}
            {offerCreate && (
              <Pressable
                onPress={() => setIsCreateOpen(true)}
                accessibilityRole="button"
                style={styles.option}
              >
                <ThemedText themeColor="tint">
                  {t('categories.combobox.create', { name: query.trim() })}
                </ThemedText>
              </Pressable>
            )}
          </ScrollView>
        </View>
      )}

      <CategoryCreateSheet
        isOpen={isCreateOpen}
        onClose={() => setIsCreateOpen(false)}
        initialName={query}
        allowedTypes={createTypes}
        existingNames={allCategories.map((category) => category.name)}
        onCreated={handleSelect}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  field: {
    gap: Spacing.one,
  },
  trigger: {
    minHeight: MinTouchTarget,
    borderWidth: 1,
    borderRadius: Spacing.two,
    paddingHorizontal: Spacing.three,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    flexShrink: 1,
  },
  panel: {
    borderWidth: 1,
    borderRadius: Spacing.two,
    overflow: 'hidden',
  },
  search: {
    padding: Spacing.two,
  },
  option: {
    minHeight: MinTouchTarget,
    justifyContent: 'center',
    paddingHorizontal: Spacing.three,
  },
  empty: {
    padding: Spacing.three,
  },
});
