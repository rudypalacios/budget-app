import { isCategoryIconKey } from '@/constants/category-icons';
import type { Category } from '@/types/firestore';

// A category's name as text, everywhere a category is named (rows, pickers,
// toasts, screen-reader labels). Rows and pickers also draw its icon next to
// this with CategoryIcon (src/components/category-icon.tsx); a legacy emoji
// icon, from before the icon set existed, has no drawing and stays part of
// the text instead.
export function categoryDisplayName(
  category: Pick<Category, 'name' | 'icon'> | undefined | null,
): string {
  if (!category) return '';
  // An icon from the category icon set is drawn (CategoryIcon), not text,
  // so it isn't part of the name; only a legacy emoji icon still is.
  if (!category.icon || isCategoryIconKey(category.icon)) return category.name;
  return `${category.icon} ${category.name}`;
}
