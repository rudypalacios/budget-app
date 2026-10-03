import { roundMoney } from './money';

describe('roundMoney', () => {
  it('rounds a long typed amount to two decimals', () => {
    expect(roundMoney(7.231567489, 'GTQ')).toBe(7.23);
  });

  it('rounds half-way values up, where toFixed and bare Math.round get them wrong', () => {
    expect(roundMoney(1.005, 'USD')).toBe(1.01);
    expect(roundMoney(8.345, 'USD')).toBe(8.35);
    expect(roundMoney(1234.005, 'USD')).toBe(1234.01);
  });

  it('rounds half-way negatives away from zero, symmetrically', () => {
    expect(roundMoney(-1.005, 'USD')).toBe(-1.01);
    expect(roundMoney(-7.231567489, 'USD')).toBe(-7.23);
  });

  it('keeps values that already fit', () => {
    expect(roundMoney(12, 'GTQ')).toBe(12);
    expect(roundMoney(12.5, 'GTQ')).toBe(12.5);
    expect(roundMoney(0, 'GTQ')).toBe(0);
  });

  it('uses no decimals for a currency that has none', () => {
    expect(roundMoney(1234.5, 'CLP')).toBe(1235);
    expect(roundMoney(1234.49, 'CLP')).toBe(1234);
  });

  it('defaults to two decimals with no currency or an unknown one', () => {
    expect(roundMoney(3.14159)).toBe(3.14);
    expect(roundMoney(3.14159, 'XYZ')).toBe(3.14);
  });

  it('rounds the result of a conversion once, using the full rate', () => {
    // Rounding the rate to 7.77 first would turn 1,000 into 7,770 instead.
    expect(roundMoney(1000 * 7.7712, 'GTQ')).toBe(7771.2);
    expect(roundMoney(1000 * 7.77, 'GTQ')).toBe(7770);
  });

  it('treats a vanishingly small value as zero', () => {
    expect(roundMoney(1e-7, 'GTQ')).toBe(0);
  });

  it('fails loudly on a non-finite value', () => {
    expect(() => roundMoney(NaN, 'GTQ')).toThrow();
    expect(() => roundMoney(Infinity, 'GTQ')).toThrow();
  });
});
