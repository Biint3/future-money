// Spain beyond the basic scales: savings income on one scale, the mínimo by age, the wealth taxes, Danish tax
// on Danish pensions with Spain's credit. Checks computed by hand from each rule (docs/RATES.md), fx = 1, f = 1.
import { describe, expect, it } from 'vitest';
import { makeES } from '../src/engine/tax/es';
import type { IncomeTaxContext } from '../src/engine';

const ctx = (o: Partial<IncomeTaxContext>): IncomeTaxContext => ({ salary: 0, pensionContrib: 0, pensionOwn: 0, pensionPay: 0, statePension: 0, nki: 0, kommune: 0, kirke: 0, f: 1, year: 2026, ...o });

describe('Spain: savings income', () => {
  const ES = makeES({ fx: 1, region: 'madrid' });
  it('gains are taxed on top of interest: 6.000 € of interest fills the 19% band', () => {
    expect(ES.shareIncomeTax(10_000, 1, { savings: 6_000, allowance: 0 })).toBeCloseTo(10_000 * 0.21, 6);
    expect(ES.shareIncomeTax(10_000, 1)).toBeCloseTo(6_000 * 0.19 + 4_000 * 0.21, 6);
  });
  it('interest received is savings income even with mortgage interest paid (not deductible)', () => {
    // a salary of 30.000 € uses the whole mínimo, so 1.000 € of interest pays 19 %
    const a = ES.incomeTax(ctx({ salary: 30_000 })), b = ES.incomeTax(ctx({ salary: 30_000, nki: -2_000, interest: 1_000 }));
    expect(b.total - a.total).toBeCloseTo(190, 6);
  });
  it('the mínimo the general base leaves unused is set against savings income (art. 56.2)', () => {
    // no work income: the savings scale on 10.000 € (1.140 + 840 = 1.980) minus the same scale on the 5.550 €
    // mínimo (1.054,50): 925,50 €
    expect(ES.incomeTax(ctx({ interest: 10_000 })).total).toBeCloseTo(1_980 - 1_054.5, 6);
    const r = ES.incomeTax(ctx({ interest: 2_000 }));
    expect(r.total).toBe(0);
    expect(r.savings).toEqual({ savings: 2_000, allowance: 5_550 });
    // gains on top: 3.550 € of the allowance left, then the 19 % band up to 6.000 €, then 21 %
    expect(ES.shareIncomeTax(10_000, 1, r.savings)).toBeCloseTo(0 + (6_000 - 5_550) * 0.19 + 6_000 * 0.21, 6);
  });
  it('the mínimo grows at 65 (+1.150 €) and at 75 (+1.400 € more)', () => {
    expect(ES.incomeTax(ctx({ interest: 8_100, age: 75 })).total).toBe(0);
    // scale(8.100) = 1.140 + 441 = 1.581; scale(6.700) = 1.140 + 147 = 1.287; scale(5.550) = 1.054,50
    expect(ES.incomeTax(ctx({ interest: 8_100, age: 74 })).total).toBeCloseTo(1_581 - 1_287, 6);
    expect(ES.incomeTax(ctx({ interest: 8_100, age: 64 })).total).toBeCloseTo(1_581 - 1_054.5, 6);
  });
});
