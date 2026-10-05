import { getCurrencyDecimals } from '@/constants/currencies';

// Money values are rounded once, at the end of each operation that stores
// them — never on intermediate steps — to the decimals the currency really
// uses (2 for nearly all, 0 for CLP). A typed "7.231567489" is accepted as
// is and becomes 7.23 when saved.
//
// Exchange rates are deliberately NOT rounded: they are stored with every
// decimal they came with, and the conversion `amount × rate` is rounded only
// once, on its result.
//
// Not `toFixed`: it returns a string and rounds ties wrongly
// (1.005.toFixed(2) is "1.00"), and a stored amount can't tolerate either.
export function roundMoney(value: number, currency?: string): number {
  if (!Number.isFinite(value)) {
    throw new Error(`roundMoney: expected a finite number, got ${value}`);
  }
  const decimals = currency === undefined ? 2 : getCurrencyDecimals(currency);
  return roundToDecimals(value, decimals);
}

// Half-way values round away from zero (1.005 → 1.01, −1.005 → −1.01);
// Math.round alone would send −1.005 toward zero's other side.
function roundToDecimals(value: number, decimals: number): number {
  const magnitude = Math.abs(value);
  const text = String(magnitude);
  // Exponent notation ("1e-7") can't be shifted by appending an exponent;
  // such values are far below any currency's smallest unit anyway.
  const rounded = text.includes('e')
    ? Math.round(magnitude * 10 ** decimals) / 10 ** decimals
    : // Shifting the decimal point in the *text* avoids the binary error of
      // multiplying (1.005 × 100 is 100.49999999999999).
      Number(`${Math.round(Number(`${text}e${decimals}`))}e-${decimals}`);
  return value < 0 ? -rounded : rounded;
}
