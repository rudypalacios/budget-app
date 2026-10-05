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

export type MatchParts = { before: string; match: string; after: string };

// Splits a name around the first place the typed text matches it, ignoring
// case and accents, so the match can be shown in bold ("cafe" in "Café y
// clases" → "Café" bold). Null when there is nothing typed or no match.
// Works character by character because normalizing a whole string can change
// its length (an accent is a letter plus a combining mark), which would shift
// the positions found in the normalized text off the original.
export function splitAroundMatch(name: string, query: string): MatchParts | null {
  const needle = normalizeSearchText(query);
  if (!needle) return null;

  const chars = Array.from(name);
  let normalized = '';
  const starts: number[] = []; // for each normalized char, its index in `chars`
  chars.forEach((char, index) => {
    const folded = normalizeSearchText(char);
    for (let i = 0; i < folded.length; i += 1) starts.push(index);
    normalized += folded;
  });

  const at = normalized.indexOf(needle);
  if (at < 0) return null;
  const first = starts[at];
  const last = starts[at + needle.length - 1];
  return {
    before: chars.slice(0, first).join(''),
    match: chars.slice(first, last + 1).join(''),
    after: chars.slice(last + 1).join(''),
  };
}
