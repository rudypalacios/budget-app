import { SymbolView } from 'expo-symbols';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import { CategoryIcon, CategoryIconCircle } from '@/components/category-icon';
import { ThemedText } from '@/components/themed-text';
import { ActionSheet } from '@/components/ui/action-sheet';
import { SheetButtons } from '@/components/ui/sheet-buttons';
import { CATEGORY_ICON_KEYS, isCategoryIconKey } from '@/constants/category-icons';
import { MinTouchTarget, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

export type CategoryIconPickerProps = {
  label: string;
  // Category.icon as stored: an icon-set key, a legacy emoji, or null.
  value: string | null;
  onChange: (icon: string | null) => void;
  // The category's name as currently typed, for the preview.
  categoryName: string;
};

// The category form's icon field (ajustes-v2 prototype): a row showing the
// current icon that opens a sheet with a live preview ("this is how it will
// look") and a 5-column grid of the Tabler icon set. The choice only
// applies on "Use icon", so browsing the grid never changes the form.
export function CategoryIconPicker({
  label,
  value,
  onChange,
  categoryName,
}: CategoryIconPickerProps) {
  const { t } = useTranslation();
  const theme = useTheme();
  const [isOpen, setIsOpen] = useState(false);
  const [pending, setPending] = useState<string | null>(value);

  function iconLabel(icon: string | null): string {
    if (icon === null) return t('categories.form.iconNone');
    if (isCategoryIconKey(icon)) return t(`categories.icons.${icon}`);
    return t('categories.form.iconLegacy');
  }

  function open() {
    setPending(value);
    setIsOpen(true);
  }

  return (
    <View style={styles.field}>
      <ThemedText type="smallBold" themeColor="textSecondary">
        {label}
      </ThemedText>
      <Pressable
        onPress={open}
        accessibilityRole="button"
        accessibilityLabel={`${label}, ${iconLabel(value)}`}
        style={({ pressed }) => [
          styles.trigger,
          { borderColor: theme.border, backgroundColor: theme.backgroundElement },
          pressed && { backgroundColor: theme.backgroundSelected },
        ]}
      >
        <CategoryIconCircle icon={value} name={categoryName} />
        <ThemedText style={styles.triggerText}>{iconLabel(value)}</ThemedText>
        <SymbolView
          name={{ ios: 'chevron.right', android: 'chevron_right', web: 'chevron_right' }}
          size={16}
          tintColor={theme.textSecondary}
        />
      </Pressable>

      <ActionSheet
        isOpen={isOpen}
        onClose={() => setIsOpen(false)}
        title={t('categories.form.iconPickerTitle')}
      >
        <View
          style={[styles.preview, { borderColor: theme.border, backgroundColor: theme.background }]}
          accessibilityLiveRegion="polite"
        >
          <CategoryIconCircle icon={pending} name={categoryName} />
          <View style={styles.previewText}>
            <ThemedText type="smallBold">
              {categoryName.trim() || t('categories.form.newCategory')}
            </ThemedText>
            <ThemedText type="caption">
              {t('categories.form.iconPreview', { icon: iconLabel(pending) })}
            </ThemedText>
          </View>
        </View>

        <View style={styles.grid}>
          {[null, ...CATEGORY_ICON_KEYS].map((icon) => {
            const isSelected = icon === pending;
            return (
              <Pressable
                key={icon ?? 'none'}
                onPress={() => setPending(icon)}
                accessibilityRole="button"
                accessibilityLabel={iconLabel(icon)}
                accessibilityState={{ selected: isSelected }}
                style={[
                  styles.cell,
                  {
                    backgroundColor: isSelected ? theme.tintSurface : theme.backgroundSelected,
                    borderColor: isSelected ? theme.tint : 'transparent',
                  },
                ]}
              >
                {icon === null ? (
                  <ThemedText type="caption" style={styles.noneText}>
                    {t('categories.form.iconNone')}
                  </ThemedText>
                ) : (
                  <CategoryIcon
                    icon={icon}
                    size={24}
                    color={isSelected ? theme.tint : theme.text}
                  />
                )}
              </Pressable>
            );
          })}
        </View>

        <SheetButtons
          onCancel={() => setIsOpen(false)}
          confirmLabel={t('categories.form.useIcon')}
          onConfirm={() => {
            onChange(pending);
            setIsOpen(false);
          }}
        />
      </ActionSheet>
    </View>
  );
}

const styles = StyleSheet.create({
  field: {
    gap: Spacing.one,
  },
  trigger: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minHeight: 52,
    paddingHorizontal: Spacing.two,
    borderWidth: 1,
    borderRadius: Spacing.two,
  },
  triggerText: {
    flex: 1,
  },
  preview: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: Spacing.two,
    paddingHorizontal: 10,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 12,
  },
  previewText: {
    flex: 1,
  },
  // Five columns, as in the prototype: each cell takes just under a fifth
  // of the row so the gaps fit.
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.two,
  },
  cell: {
    width: '17.8%',
    minHeight: Math.max(MinTouchTarget, 52),
    borderRadius: 12,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  noneText: {
    textAlign: 'center',
  },
});
