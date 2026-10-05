import { CATEGORY_ICON_KEYS, isCategoryIconKey } from './category-icons';

describe('isCategoryIconKey', () => {
  it('recognizes every key in the icon set', () => {
    for (const key of CATEGORY_ICON_KEYS) {
      expect(isCategoryIconKey(key)).toBe(true);
    }
  });

  it('treats a legacy emoji, an unknown string or no icon as not a key', () => {
    expect(isCategoryIconKey('🛒')).toBe(false);
    expect(isCategoryIconKey('rocket')).toBe(false);
    expect(isCategoryIconKey(null)).toBe(false);
    expect(isCategoryIconKey(undefined)).toBe(false);
  });
});
