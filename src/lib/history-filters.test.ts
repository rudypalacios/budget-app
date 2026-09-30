import { filterHistoryRows, type HistoryFilters } from './history-filters';
import { historyRow } from './history-test-fixtures';

const categoryNameById = {
  'cat-services': 'Servicios',
  'cat-salary': 'Sueldo',
  'cat-freelance': 'Freelance',
};

const internet = historyRow({ id: 'internet', name: 'Internet' });
const water = historyRow({
  id: 'water',
  name: 'Agua',
  paid: false,
  paidDate: null,
  skipped: true,
});
const salary = historyRow({
  id: 'salary',
  name: 'Salário · Fin de mes',
  direction: 'income',
  categoryId: 'cat-salary',
});
const skippedIncome = historyRow({
  id: 'skipped-income',
  name: 'Cliente web',
  direction: 'income',
  categoryId: 'cat-freelance',
  paid: false,
  paidDate: null,
  skipped: true,
});
const rows = [internet, water, salary, skippedIncome];

function ids(filters: HistoryFilters) {
  return filterHistoryRows(rows, filters, categoryNameById).map((row) => row.id);
}

describe('filterHistoryRows', () => {
  describe('type only', () => {
    it('"all" keeps everything', () => {
      expect(ids({ type: 'all', query: '' })).toEqual([
        'internet',
        'water',
        'salary',
        'skipped-income',
      ]);
    });

    it('"expense" keeps paid expenses and leaves skipped ones out', () => {
      expect(ids({ type: 'expense', query: '' })).toEqual(['internet']);
    });

    it('"income" keeps received income and leaves skipped ones out', () => {
      expect(ids({ type: 'income', query: '' })).toEqual(['salary']);
    });

    it('"skipped" keeps skipped rows of both directions', () => {
      expect(ids({ type: 'skipped', query: '' })).toEqual(['water', 'skipped-income']);
    });
  });

  describe('search only', () => {
    it('matches the name ignoring case and accents', () => {
      expect(ids({ type: 'all', query: 'SALARIO' })).toEqual(['salary']);
    });

    it('matches the category name', () => {
      expect(ids({ type: 'all', query: 'servicios' })).toEqual(['internet', 'water']);
    });

    it('treats a whitespace-only query as no query', () => {
      expect(ids({ type: 'all', query: '   ' })).toHaveLength(4);
    });

    it('returns nothing when nothing matches', () => {
      expect(ids({ type: 'all', query: 'netflix' })).toEqual([]);
    });
  });

  describe('type and search combined (AND)', () => {
    it('"expense" + category query', () => {
      expect(ids({ type: 'expense', query: 'servicios' })).toEqual(['internet']);
    });

    it('"skipped" + name query', () => {
      expect(ids({ type: 'skipped', query: 'cliente' })).toEqual(['skipped-income']);
    });

    it('"income" + a query only an expense matches gives nothing', () => {
      expect(ids({ type: 'income', query: 'internet' })).toEqual([]);
    });
  });

  it('still searches by name when the category is unknown', () => {
    const orphan = historyRow({ id: 'orphan', name: 'Dominio web', categoryId: 'deleted' });
    expect(
      filterHistoryRows([orphan], { type: 'all', query: 'dominio' }, categoryNameById),
    ).toHaveLength(1);
  });
});
