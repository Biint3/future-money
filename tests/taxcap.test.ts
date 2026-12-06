// The Taxes chart's account of Spain's límite conjunto: which years it lowered the wealth tax, and the note.
import { describe, expect, it } from 'vitest';
import { capCut, wealthCapNote } from '../src/ui/charts/taxes';
import type { YearRow } from '../src/engine';

const row = (age: number, paid: number, full: number) => ({ age, wealthTax: paid, wealthTaxFull: full } as YearRow);

describe("Spain's cap on income and wealth tax together", () => {
  it('a year is capped when the tax paid is below the full one, beyond rounding', () => {
    expect(capCut(row(60, 10_000, 10_000))).toBe(0);
    expect(capCut(row(60, 9_990, 10_000))).toBe(0); // under 0,5%
    expect(capCut(row(61, 2_000, 10_000))).toBe(8_000);
    expect(capCut({ age: 61, wealthTax: 0 } as YearRow)).toBe(0); // no wealth tax figures at all
  });
  it('no note without a capped year', () => {
    expect(wealthCapNote([row(58, 9_000, 9_000), row(59, 0, 0)])).toBe('');
  });
  it('says when it applies, and the fifth paid when income is low', () => {
    const n = wealthCapNote([row(60, 10_000, 10_000), row(61, 2_000, 10_000), row(62, 2_100, 10_500), row(63, 6_000, 11_000)]);
    expect(n).toContain('capped from 61 to 63');
    expect(n).toContain('a fifth of the full amount');
    expect(wealthCapNote([row(61, 6_000, 10_000), row(64, 7_000, 11_000)])).toContain('capped in 2 years, from 61');
    expect(wealthCapNote([row(61, 6_000, 10_000)])).not.toContain('a fifth');
  });
});
