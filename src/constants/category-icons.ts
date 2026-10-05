// The icons a category can use (Ajustes redesign, D-AJU-8): the Tabler Icons
// set from the ajustes-v2 prototype. The key is what's stored in
// Category.icon; src/components/category-icon.tsx maps each key to its
// Tabler component and the label comes from categories.icons.<key>.
//
// Category.icon can also still hold a legacy emoji from before this set
// existed — anything not in this list is treated as that (see
// isCategoryIconKey).
export const CATEGORY_ICON_KEYS = [
  'shopping-cart',
  'home',
  'bus',
  'car',
  'gas-station',
  'wifi',
  'droplet',
  'bulb',
  'device-mobile',
  'credit-card',
  'cash',
  'coin',
  'receipt-2',
  'movie',
  'device-tv',
  'coffee',
  'pizza',
  'gift',
  'plane',
  'book',
  'school',
  'first-aid-kit',
  'barbell',
  'shirt',
  'paw',
  'heart',
  'users',
  'tool',
  'code',
  'calendar',
] as const;

export type CategoryIconKey = (typeof CATEGORY_ICON_KEYS)[number];

export function isCategoryIconKey(value: string | null | undefined): value is CategoryIconKey {
  return value != null && (CATEGORY_ICON_KEYS as readonly string[]).includes(value);
}
