import { normalizeSearchText } from '@/lib/search-text';
import type { Category } from '@/types/firestore';

type NamedCategory = Pick<Category, 'name'>;

// The options a searchable category picker shows for what the user has typed:
// every category whose name contains the text, ignoring case and accents
// ("cafe" finds "Café"). Empty text shows them all, in their given order.
export function filterCategoriesByQuery<T extends NamedCategory>(
  categories: readonly T[],
  query: string,
): T[] {
  const needle = normalizeSearchText(query);
  if (!needle) return [...categories];
  return categories.filter((category) => normalizeSearchText(category.name).includes(needle));
}

// Whether to offer "Create '<text>'": only when something was typed and no
// category already has exactly that name. `allCategories` should include the
// ones the picker hides (archived, or of the other type) — the create form
// rejects a duplicate name across all of them, so offering it here would only
// lead to an error.
export function shouldOfferCreate(allCategories: readonly NamedCategory[], query: string): boolean {
  const name = normalizeSearchText(query);
  if (!name) return false;
  return !allCategories.some((category) => normalizeSearchText(category.name) === name);
}
