import {
  filterCategoriesByQuery,
  shouldOfferCreate,
  splitAroundMatch,
} from '@/lib/category-combobox';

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

describe('splitAroundMatch', () => {
  it('splits a name around the matching part', () => {
    expect(splitAroundMatch('Freelance', 'lan')).toEqual({
      before: 'Free',
      match: 'lan',
      after: 'ce',
    });
  });

  it('matches ignoring case and keeps the name’s own letters', () => {
    expect(splitAroundMatch('Bonos', 'BO')).toEqual({ before: '', match: 'Bo', after: 'nos' });
  });

  it('matches ignoring accents, in either direction', () => {
    expect(splitAroundMatch('Café y clases', 'cafe')).toEqual({
      before: '',
      match: 'Café',
      after: ' y clases',
    });
    expect(splitAroundMatch('Cafe', 'café')).toEqual({ before: '', match: 'Cafe', after: '' });
  });

  it('only marks the first match', () => {
    expect(splitAroundMatch('Ahorro de ahorro', 'ahorro')?.after).toBe(' de ahorro');
  });

  it('is null with nothing typed or no match', () => {
    expect(splitAroundMatch('Salarios', '')).toBeNull();
    expect(splitAroundMatch('Salarios', '   ')).toBeNull();
    expect(splitAroundMatch('Salarios', 'xyz')).toBeNull();
  });
});
