import { SymbolView } from 'expo-symbols';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Platform, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';

import { CategoryCreateSheet } from '@/components/category-create-sheet';
import type { CategoryType } from '@/components/category-form';
import { CategoryIconCircle } from '@/components/category-icon';
import { ThemedText } from '@/components/themed-text';
import { ActionSheet } from '@/components/ui/action-sheet';
import { Chip } from '@/components/ui/chip';
import { MinTouchTarget, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import {
  filterCategoriesByQuery,
  shouldOfferCreate,
  splitAroundMatch,
} from '@/lib/category-combobox';
import type { WithId } from '@/lib/firebase/firestore.types';
import type { Category } from '@/types/firestore';

export type CategoryPickerProps = {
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

const LIST_MAX_HEIGHT = 260;
const ICON_SIZE = 28;

// The category field for every expense and income form: a field that opens a
// bottom sheet with a search box on top and the list under it (gastos-v1
// prototype, owner decision). A sheet — not a list hanging under the field —
// because it rides above the keyboard, so typing never hides the options, and
// it needs no floating layer (which Android doesn't deliver touches to, and
// which on web had to be raised above the cards after it).
//
// Replaces CategoryCombobox. What it keeps from it: the search ignores case
// and accents, and "Create '…'" opens the same CategoryCreateSheet and picks
// the new category at once.
export function CategoryPicker({
  label,
  value,
  onChange,
  options,
  allCategories,
  createTypes,
}: CategoryPickerProps) {
  const { t } = useTranslation();
  const theme = useTheme();
  const [isOpen, setIsOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  // The name typed when "Create" was pressed — kept apart from `query`
  // because closing the picker clears it.
  const [nameToCreate, setNameToCreate] = useState('');

  const selected = options.find((option) => option.id === value);
  const matches = filterCategoriesByQuery(options, query);
  const offerCreate = shouldOfferCreate(allCategories, query);

  function close() {
    setIsOpen(false);
    setQuery('');
  }

  function choose(categoryId: string) {
    onChange(categoryId);
    close();
  }

  // The picker closes first: two sheets open at once would fight over focus.
  function startCreate() {
    setNameToCreate(query.trim());
    close();
    setIsCreateOpen(true);
  }

  function handleSubmit() {
    if (matches.length === 1) choose(matches[0].id);
    else if (offerCreate) startCreate();
  }

  return (
    <View>
      <ThemedText type="smallBold" themeColor="textSecondary">
        {label}
      </ThemedText>
      <Pressable
        onPress={() => setIsOpen(true)}
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityValue={{ text: selected?.name }}
        accessibilityState={{ expanded: isOpen }}
        style={[
          styles.field,
          { borderColor: theme.border, backgroundColor: theme.backgroundElement },
        ]}
      >
        <View style={styles.fieldContent}>
          {selected && (
            <CategoryIconCircle icon={selected.icon} name={selected.name} size={ICON_SIZE} />
          )}
          <ThemedText
            themeColor={selected ? 'text' : 'textSecondary'}
            style={styles.fieldText}
            numberOfLines={1}
          >
            {selected?.name ?? t('common.selectPlaceholder')}
          </ThemedText>
        </View>
        <ThemedText themeColor="textSecondary">▾</ThemedText>
      </Pressable>

      <ActionSheet isOpen={isOpen} onClose={close} title={label}>
        <View
          style={[
            styles.search,
            { borderColor: theme.border, backgroundColor: theme.backgroundSelected },
          ]}
        >
          <SymbolView
            name={{ ios: 'magnifyingglass', android: 'search', web: 'search' }}
            size={18}
            tintColor={theme.textSecondary}
          />
          <TextInput
            value={query}
            onChangeText={setQuery}
            onSubmitEditing={handleSubmit}
            // The keyboard opens on its own on web, where it can't cover
            // anything; on a phone it waits for a tap so the list shows first.
            autoFocus={Platform.OS === 'web'}
            autoCorrect={false}
            autoCapitalize="none"
            returnKeyType="done"
            placeholder={t('categories.combobox.placeholder')}
            placeholderTextColor={theme.textSecondary}
            accessibilityLabel={t('common.search')}
            style={[styles.searchInput, { color: theme.text }]}
          />
          {query !== '' && (
            <Pressable
              onPress={() => setQuery('')}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel={t('categories.combobox.clear')}
            >
              <SymbolView
                name={{ ios: 'xmark', android: 'close', web: 'close' }}
                size={16}
                tintColor={theme.textSecondary}
              />
            </Pressable>
          )}
        </View>

        <ScrollView
          style={{ maxHeight: LIST_MAX_HEIGHT }}
          keyboardShouldPersistTaps="handled"
          nestedScrollEnabled
        >
          {matches.map((option) => {
            const parts = splitAroundMatch(option.name, query);
            const isSelected = option.id === value;
            return (
              <Pressable
                key={option.id}
                onPress={() => choose(option.id)}
                accessibilityRole="button"
                accessibilityLabel={option.name}
                accessibilityState={{ selected: isSelected }}
                style={({ hovered, pressed }: { hovered?: boolean; pressed: boolean }) => [
                  styles.row,
                  (hovered || pressed || isSelected) && {
                    backgroundColor: theme.backgroundSelected,
                  },
                ]}
              >
                <CategoryIconCircle icon={option.icon} name={option.name} size={ICON_SIZE} />
                <ThemedText style={styles.rowName} themeColor={isSelected ? 'tint' : 'text'}>
                  {parts ? (
                    <>
                      {parts.before}
                      <ThemedText type="smallBold" themeColor={isSelected ? 'tint' : 'text'}>
                        {parts.match}
                      </ThemedText>
                      {parts.after}
                    </>
                  ) : (
                    option.name
                  )}
                </ThemedText>
                {isSelected && <ThemedText themeColor="tint">✓</ThemedText>}
              </Pressable>
            );
          })}
          {matches.length === 0 && !offerCreate && (
            <ThemedText themeColor="textSecondary" style={styles.empty}>
              {t('categories.combobox.noResults')}
            </ThemedText>
          )}
          {offerCreate && (
            <Pressable
              onPress={startCreate}
              accessibilityRole="button"
              accessibilityLabel={t('categories.combobox.create', { name: query.trim() })}
              style={({ hovered, pressed }: { hovered?: boolean; pressed: boolean }) => [
                styles.row,
                matches.length > 0 && { borderTopColor: theme.border, borderTopWidth: 1 },
                (hovered || pressed) && { backgroundColor: theme.backgroundSelected },
              ]}
            >
              <View style={[styles.plus, { borderColor: theme.tint }]}>
                <ThemedText themeColor="tint">+</ThemedText>
              </View>
              <ThemedText>{t('categories.combobox.createLabel')}</ThemedText>
              <Chip label={query.trim()} tone="success" style={styles.createChip} />
            </Pressable>
          )}
        </ScrollView>
      </ActionSheet>

      <CategoryCreateSheet
        isOpen={isCreateOpen}
        onClose={() => setIsCreateOpen(false)}
        initialName={nameToCreate}
        allowedTypes={createTypes}
        existingNames={allCategories.map((category) => category.name)}
        onCreated={onChange}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  field: {
    minHeight: MinTouchTarget,
    borderWidth: 1,
    borderRadius: Spacing.two,
    paddingHorizontal: Spacing.three,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.two,
  },
  fieldContent: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    minWidth: 0,
  },
  fieldText: {
    flexShrink: 1,
  },
  search: {
    minHeight: MinTouchTarget,
    borderWidth: 1,
    borderRadius: Spacing.two,
    paddingHorizontal: Spacing.three,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  searchInput: {
    flex: 1,
    minWidth: 0,
    fontSize: 16,
    paddingVertical: Spacing.two,
    // The row's own border frames the field; drop the browser's extra outline.
    ...Platform.select({ web: { outlineWidth: 0 } }),
  },
  row: {
    minHeight: MinTouchTarget + 4,
    paddingHorizontal: Spacing.two,
    borderRadius: Spacing.two,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  rowName: {
    flex: 1,
  },
  plus: {
    width: ICON_SIZE,
    height: ICON_SIZE,
    borderRadius: ICON_SIZE / 2,
    borderWidth: 1,
    borderStyle: 'dashed',
    alignItems: 'center',
    justifyContent: 'center',
  },
  // Chip aligns itself to the top by default; center it on the row.
  createChip: {
    alignSelf: 'center',
    flexShrink: 1,
  },
  empty: {
    padding: Spacing.three,
  },
});
