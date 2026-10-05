import type { PaymentRow } from './payments-dashboard';
import { normalizeSearchText } from './search-text';

// The History filter sheet's four exclusive options (Historial redesign, §5).
export type HistoryTypeFilter = 'all' | 'expense' | 'income' | 'skipped';

export type HistoryFilters = {
  type: HistoryTypeFilter;
  query: string;
};

function matchesType(row: PaymentRow, type: HistoryTypeFilter): boolean {
  switch (type) {
    case 'all':
      return true;
    // "Solo gastos"/"Solo ingresos" mean money that actually moved, so a
    // skipped row is left out of both (historial-v2) — it has its own
    // "Solo omitidos" option instead.
    case 'expense':
      return row.direction === 'expense' && !row.skipped;
    case 'income':
      return row.direction === 'income' && !row.skipped;
    case 'skipped':
      return row.skipped;
  }
}

// Type filter AND free-text search. The query matches the row's name or
// its category's name, ignoring case and accents (historial-v2 searches
// both — "servicios" finds every bill in that category).
// `categoryNameById` is passed in rather than read from a store so this
// stays a pure function.
export function filterHistoryRows(
  rows: PaymentRow[],
  { type, query }: HistoryFilters,
  categoryNameById: Record<string, string>,
): PaymentRow[] {
  const normalizedQuery = normalizeSearchText(query);
  return rows.filter((row) => {
    if (!matchesType(row, type)) return false;
    if (normalizedQuery === '') return true;
    const haystack = normalizeSearchText(`${row.name} ${categoryNameById[row.categoryId] ?? ''}`);
    return haystack.includes(normalizedQuery);
  });
}
