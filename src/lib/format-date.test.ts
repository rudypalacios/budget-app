import { formatDayMonth, formatDueDate, formatMonthAbbreviation, formatShortDate } from './format-date';

describe('formatShortDate', () => {
  it('formats as dd-Mon-yy', () => {
    expect(formatShortDate(new Date(2026, 0, 5))).toBe('05-Jan-26');
  });
});

describe('formatMonthAbbreviation', () => {
  it('uses lowercase Spanish abbreviations without a period', () => {
    expect(formatMonthAbbreviation(new Date(2026, 8, 1), 'es')).toBe('sep');
    expect(formatMonthAbbreviation(new Date(2026, 0, 1), 'es')).toBe('ene');
  });

  it('uses English abbreviations for any other language', () => {
    expect(formatMonthAbbreviation(new Date(2026, 8, 1), 'en')).toBe('Sep');
  });
});

describe('formatDayMonth', () => {
  it('puts the day first in Spanish', () => {
    expect(formatDayMonth(new Date(2026, 8, 19), 'es')).toBe('19 sep');
  });

  it('puts the month first in English', () => {
    expect(formatDayMonth(new Date(2026, 8, 19), 'en')).toBe('Sep 19');
  });
});

describe('formatDueDate', () => {
  it('formats lowercase dd-mon-yy in the given language', () => {
    expect(formatDueDate(new Date(2026, 0, 1), 'en')).toBe('01-jan-26');
    expect(formatDueDate(new Date(2026, 0, 1), 'es')).toBe('01-ene-26');
  });
});
