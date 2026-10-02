import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
  type TextInputProps,
} from 'react-native';

import { CategoryCreateSheet } from '@/components/category-create-sheet';
import type { CategoryType } from '@/components/category-form';
import { CategoryIconCircle } from '@/components/category-icon';
import { ThemedText } from '@/components/themed-text';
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
import { SymbolView } from 'expo-symbols';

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

type BlurEvent = Parameters<NonNullable<TextInputProps['onBlur']>>[0];

const LIST_MAX_HEIGHT = 232;
const ICON_SIZE = 28;

// Whether a DOM node is inside another — only meaningful on web, where a
// press on a list row blurs the field before the press registers.
function isInsideDomNode(container: unknown, node: unknown): boolean {
  const parent = container as { contains?: (other: unknown) => boolean } | null;
  return !!parent?.contains && !!node && parent.contains(node);
}

// A category picker that is one editable field (ingresos-selector-categoria
// mockup): type in it to filter, pick from the list attached under it, or
// "Create '…'" when what you typed doesn't exist yet. Leaving the field
// without choosing drops the typed text and keeps the previous category.
//
// On web the list floats over what's below the field. Every view there makes
// its own stacking layer, so whatever card holds this picker must itself be
// raised above the cards after it (zIndex: 1) or they paint over the list.
//  On iOS/Android it sits
// in the layout and pushes the rest down instead: Android doesn't deliver
// touches to a view drawn outside its parent's bounds, so a floating list
// there would show up but not respond. A Modal is not an option either — it
// takes focus away from the field (and leaves a stale backdrop on web
// navigation, see CLAUDE.md Known Issues).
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
  const inputRef = useRef<TextInput>(null);
  const containerRef = useRef<View>(null);
  const [isOpen, setIsOpen] = useState(false);
  // Only true once the user has typed — until then the field shows the
  // current category and the list shows every option.
  const [isTyping, setIsTyping] = useState(false);
  const [query, setQuery] = useState('');
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  // The name typed when "Create" was pressed — kept apart from `query`
  // because the field closes (and clears) as the create sheet takes focus.
  const [nameToCreate, setNameToCreate] = useState('');

  const selected = options.find((option) => option.id === value);
  const activeQuery = isTyping ? query : '';
  const matches = filterCategoriesByQuery(options, activeQuery);
  const offerCreate = isTyping && shouldOfferCreate(allCategories, query);
  const fieldText = isOpen && isTyping ? query : (selected?.name ?? '');
  const isFloating = Platform.OS === 'web';

  function close() {
    setIsOpen(false);
    setIsTyping(false);
    setQuery('');
  }

  function choose(categoryId: string) {
    onChange(categoryId);
    close();
    inputRef.current?.blur();
  }

  function startCreate() {
    setNameToCreate(query.trim());
    setIsCreateOpen(true);
  }

  function handleBlur(event: BlurEvent) {
    // Web: pressing a row or a button of this picker blurs the field first.
    // Closing then would remove the row before its press registers.
    if (Platform.OS === 'web') {
      const next = (event.nativeEvent as { relatedTarget?: unknown }).relatedTarget;
      if (isInsideDomNode(containerRef.current, next)) return;
    }
    close();
  }

  function handleSubmit() {
    if (isTyping && matches.length === 1) choose(matches[0].id);
    else if (offerCreate) startCreate();
  }

  return (
    <View
      ref={containerRef}
      style={[styles.container, isOpen && isFloating && styles.containerOpen]}
    >
      <ThemedText type="smallBold" themeColor="textSecondary">
        {label}
      </ThemedText>

      <View
        style={[
          styles.field,
          {
            borderColor: isOpen ? theme.tint : theme.border,
            backgroundColor: theme.backgroundElement,
          },
          isOpen && styles.fieldOpen,
        ]}
      >
        {selected && !(isOpen && isTyping) && (
          <CategoryIconCircle icon={selected.icon} name={selected.name} size={ICON_SIZE} />
        )}
        <TextInput
          ref={inputRef}
          value={fieldText}
          onChangeText={(text) => {
            setQuery(text);
            setIsTyping(true);
            setIsOpen(true);
          }}
          onFocus={() => setIsOpen(true)}
          onBlur={handleBlur}
          onSubmitEditing={handleSubmit}
          onKeyPress={(event) => {
            if (event.nativeEvent.key === 'Escape') {
              close();
              inputRef.current?.blur();
            }
          }}
          selectTextOnFocus
          autoCorrect={false}
          autoCapitalize="none"
          returnKeyType="done"
          placeholder={t('categories.combobox.placeholder')}
          placeholderTextColor={theme.textSecondary}
          accessibilityLabel={label}
          style={[styles.input, { color: theme.text }]}
        />
        {isOpen && isTyping && query !== '' && (
          <Pressable
            onPress={() => {
              setQuery('');
              inputRef.current?.focus();
            }}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel={t('categories.combobox.clear')}
            style={styles.iconButton}
          >
            <SymbolView
              name={{ ios: 'xmark', android: 'close', web: 'close' }}
              size={16}
              tintColor={theme.textSecondary}
            />
          </Pressable>
        )}
        <Pressable
          onPress={() => (isOpen ? (close(), inputRef.current?.blur()) : inputRef.current?.focus())}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel={t('categories.combobox.toggle')}
          accessibilityState={{ expanded: isOpen }}
          style={styles.iconButton}
        >
          <ThemedText themeColor="textSecondary">{isOpen ? '▴' : '▾'}</ThemedText>
        </Pressable>
      </View>

      {isOpen && (
        <View
          style={[
            styles.panel,
            isFloating && styles.panelFloating,
            { borderColor: theme.tint, backgroundColor: theme.backgroundElement },
          ]}
        >
          <ScrollView
            style={{ maxHeight: LIST_MAX_HEIGHT }}
            keyboardShouldPersistTaps="handled"
            nestedScrollEnabled
          >
            {matches.map((option) => {
              const parts = splitAroundMatch(option.name, activeQuery);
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
                    (hovered || pressed) && { backgroundColor: theme.backgroundSelected },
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
                  styles.createRow,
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
        </View>
      )}

      <CategoryCreateSheet
        isOpen={isCreateOpen}
        onClose={() => setIsCreateOpen(false)}
        initialName={nameToCreate}
        allowedTypes={createTypes}
        existingNames={allCategories.map((category) => category.name)}
        onCreated={choose}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: Spacing.one,
  },
  // Lifts the open field above the inputs after it, which would otherwise
  // be drawn over the floating list (web).
  containerOpen: {
    zIndex: 20,
  },
  field: {
    minHeight: MinTouchTarget,
    borderWidth: 1,
    borderRadius: Spacing.two,
    paddingLeft: Spacing.three,
    paddingRight: Spacing.one,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  // Square off the bottom so the list reads as hanging from the field.
  fieldOpen: {
    borderBottomLeftRadius: 0,
    borderBottomRightRadius: 0,
  },
  input: {
    flex: 1,
    minWidth: 0,
    fontSize: 16,
    paddingVertical: Spacing.two,
    // The field's own border shows focus; drop the browser's extra outline.
    ...Platform.select({ web: { outlineWidth: 0 } }),
  },
  iconButton: {
    width: MinTouchTarget - 8,
    height: MinTouchTarget - 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  panel: {
    borderWidth: 1,
    borderTopWidth: 0,
    borderBottomLeftRadius: Spacing.two,
    borderBottomRightRadius: Spacing.two,
    overflow: 'hidden',
    // Sits right under the field, whose own gap would leave a seam.
    marginTop: -Spacing.one,
  },
  panelFloating: {
    position: 'absolute',
    top: '100%',
    left: 0,
    right: 0,
    zIndex: 20,
    marginTop: 0,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.25,
    shadowRadius: 12,
    elevation: 8,
  },
  row: {
    minHeight: MinTouchTarget + 4,
    paddingHorizontal: Spacing.three,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  rowName: {
    flex: 1,
  },
  createRow: {
    minHeight: MinTouchTarget + 8,
    paddingHorizontal: Spacing.three,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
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
