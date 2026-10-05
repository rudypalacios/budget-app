// Manual formatting instead of Intl.DateTimeFormat, matching
// format-currency.ts's rationale — keeps output identical across Hermes
// (native) and the JS engines behind react-native-web without relying on
// locale/ICU data being present.
const MONTH_ABBREVIATIONS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
] as const;

// e.g. "15-Jan-26" — used on the Payments dashboard next to a row's title
// for its due/paid date (src/app/(tabs)/index.tsx, the Payments screen).
export function formatShortDate(date: Date): string {
  const day = String(date.getDate()).padStart(2, '0');
  const month = MONTH_ABBREVIATIONS[date.getMonth()];
  const year = String(date.getFullYear()).slice(-2);
  return `${day}-${month}-${year}`;
}

// Spanish abbreviations for the History redesign (historial-v2): lowercase,
// no trailing period — ICU's own Spanish short form varies ("sep"/"sept."),
// hence a fixed list, same rationale as above.
const SPANISH_MONTH_ABBREVIATIONS = [
  'ene',
  'feb',
  'mar',
  'abr',
  'may',
  'jun',
  'jul',
  'ago',
  'sep',
  'oct',
  'nov',
  'dic',
] as const;

// "sep" / "Sep" — the History chart's month labels.
export function formatMonthAbbreviation(date: Date, language: string): string {
  const months = language === 'es' ? SPANISH_MONTH_ABBREVIATIONS : MONTH_ABBREVIATIONS;
  return months[date.getMonth()];
}

// "septiembre de 2026" / "September 2026" — History's month headers and
// chart detail. Intl here (unlike the fixed lists above) because its long
// Spanish form is exactly the prototype's label and full month names don't
// vary between ICU versions the way the short ones do.
export function formatMonthYear(date: Date, language: string): string {
  const locale = language === 'es' ? 'es' : 'en';
  return new Intl.DateTimeFormat(locale, { month: 'long', year: 'numeric' }).format(date);
}

// "01-jan-26" / "01-ene-26" — a pending row's due date, lowercase and with
// the year so a bill can be compared against payday at a glance.
export function formatDueDate(date: Date, language: string): string {
  const day = String(date.getDate()).padStart(2, '0');
  const month = formatMonthAbbreviation(date, language).toLowerCase();
  return `${day}-${month}-${String(date.getFullYear()).slice(-2)}`;
}

// "19 sep" / "Sep 19" — a History row's paid date and its detail sheet's
// dates. No year: History rows always sit under a "month year" header.
export function formatDayMonth(date: Date, language: string): string {
  const month = formatMonthAbbreviation(date, language);
  return language === 'es' ? `${date.getDate()} ${month}` : `${month} ${date.getDate()}`;
}
