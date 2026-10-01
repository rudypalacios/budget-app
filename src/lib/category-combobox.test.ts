import { filterCategoriesByQuery, shouldOfferCreate } from '@/lib/category-combobox';

const categories = [{ name: 'Salario' }, { name: 'Freelance' }, { name: 'Café y clases' }];

describe('filterCategoriesByQuery', () => {
  it('returns every category, in order, for empty or blank text', () => {
    expect(filterCategoriesByQuery(categories, '')).toEqual(categories);
    expect(filterCategoriesByQuery(categories, '   ')).toEqual(categories);
  });

  it('matches a part of the name, ignoring case and accents', () => {
    expect(filterCategoriesByQuery(categories, 'FREE')).toEqual([{ name: 'Freelance' }]);
    expect(filterCategoriesByQuery(categories, 'cafe')).toEqual([{ name: 'Café y clases' }]);
  });

  it('returns nothing when no name matches', () => {
    expect(filterCategoriesByQuery(categories, 'bonos')).toEqual([]);
  });

  it('does not mutate the input', () => {
    const input = [...categories];
    filterCategoriesByQuery(input, '');
    expect(input).toEqual(categories);
  });
});

describe('shouldOfferCreate', () => {
  it('does not offer create for empty or blank text', () => {
    expect(shouldOfferCreate(categories, '')).toBe(false);
    expect(shouldOfferCreate(categories, '  ')).toBe(false);
  });

  it('offers create for a name no category has', () => {
    expect(shouldOfferCreate(categories, 'Bonos')).toBe(true);
  });

  it('does not offer create when a category already has that exact name', () => {
    expect(shouldOfferCreate(categories, ' salario ')).toBe(false);
    expect(shouldOfferCreate(categories, 'cafe y clases')).toBe(false);
  });

  it('still offers create for a partial match of an existing name', () => {
    expect(shouldOfferCreate(categories, 'Sal')).toBe(true);
  });
});
