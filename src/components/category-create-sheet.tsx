import { useTranslation } from 'react-i18next';

import {
  CategoryForm,
  type CategoryFormValues,
  type CategoryType,
} from '@/components/category-form';
import { ActionSheet } from '@/components/ui/action-sheet';
import { normalizeMonthlyBudget } from '@/lib/budget-status';
import { parseAmountInput } from '@/lib/currency-input';
import { createCategory } from '@/store/categories';
import { showToast } from '@/store/toast';
import { useUserSettingsStore } from '@/store/user-settings';

export type CategoryCreateSheetProps = {
  isOpen: boolean;
  onClose: () => void;
  // Pre-fills the name — what the user had typed in the picker.
  initialName: string;
  // Which "Appears in" types the new category may have. The first one is
  // pre-selected.
  allowedTypes: readonly [CategoryType, ...CategoryType[]];
  // Every existing category's name, for the form's duplicate-name check.
  existingNames: readonly string[];
  onCreated: (categoryId: string) => void;
};

// The Settings → Categories "add category" form (CategoryForm) in a bottom
// sheet, for creating a category without leaving the screen that needs it —
// the picker's "Create '…'" option. Same form, same validation, same store
// write as Settings; only the container differs.
export function CategoryCreateSheet({
  isOpen,
  onClose,
  initialName,
  allowedTypes,
  existingNames,
  onCreated,
}: CategoryCreateSheetProps) {
  const { t } = useTranslation();
  const defaultCurrency = useUserSettingsStore((state) => state.data?.defaultCurrency ?? 'GTQ');

  function handleSubmit(values: CategoryFormValues) {
    const id = createCategory(
      {
        name: values.name,
        type: values.type,
        // D1: 0, blank, or non-numeric all normalize to "no budget" (null).
        monthlyBudget: normalizeMonthlyBudget(
          values.monthlyBudget === '' ? null : parseAmountInput(values.monthlyBudget),
        ),
        icon: values.icon,
      },
      (error) => {
        showToast(t('categories.combobox.createFailed'));
        console.warn('[category-create-sheet] createCategory failed:', error);
      },
    );
    onCreated(id);
    onClose();
  }

  return (
    <ActionSheet isOpen={isOpen} onClose={onClose} title={t('categories.addTitle')}>
      {/* Mounted only while open so each opening starts from a fresh form. */}
      {isOpen && (
        <CategoryForm
          initialValues={{
            name: initialName.trim(),
            type: allowedTypes[0],
            monthlyBudget: '',
            icon: null,
          }}
          submitLabel={t('common.create')}
          onSubmit={handleSubmit}
          onCancel={onClose}
          defaultCurrency={defaultCurrency}
          otherNames={existingNames}
          allowedTypes={allowedTypes}
        />
      )}
    </ActionSheet>
  );
}
