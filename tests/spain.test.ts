// Spain beyond the basic scales: savings income on one scale, the mínimo by age, the wealth taxes, Danish tax
// on Danish pensions with Spain's credit. Checks computed by hand from each rule (docs/RATES.md), fx = 1, f = 1.
import { describe, expect, it } from 'vitest';
import { esSocialSecurity, esWealthTax, makeES } from '../src/engine/tax/es';
import type { IncomeTaxContext } from '../src/engine';

const ctx = (o: Partial<IncomeTaxContext>): IncomeTaxContext => ({ salary: 0, pensionContrib: 0, pensionOwn: 0, pensionPay: 0, statePension: 0, nki: 0, kommune: 0, kirke: 0, f: 1, year: 2026, ...o });

describe('Spain: savings income', () => {
  // the state mínimo in both halves (Madrid has its own: tested below)
  const ES = makeES({ fx: 1, region: 'other' });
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
    expect(r.savings).toEqual({ savings: 2_000, allowance: 5_550, allowance2: 5_550 });
    // gains on top: 3.550 € of the allowance left, then the 19 % band up to 6.000 €, then 21 %
    expect(ES.shareIncomeTax(10_000, 1, r.savings)).toBeCloseTo(0 + (6_000 - 5_550) * 0.19 + 6_000 * 0.21, 6);
  });
  it('the mínimo grows at 65 (+1.150 €) and at 75 (+1.400 € more)', () => {
    expect(ES.incomeTax(ctx({ interest: 8_100, age: 75 })).total).toBe(0);
    // scale(8.100) = 1.140 + 441 = 1.581; scale(6.700) = 1.140 + 147 = 1.287; scale(5.550) = 1.054,50
    expect(ES.incomeTax(ctx({ interest: 8_100, age: 74 })).total).toBeCloseTo(1_581 - 1_287, 6);
    expect(ES.incomeTax(ctx({ interest: 8_100, age: 64 })).total).toBeCloseTo(1_581 - 1_054.5, 6);
  });
  it("Madrid's own mínimo for its half: 5.956,65 € (+1.234,26 at 65)", () => {
    const M = makeES({ fx: 1, region: 'madrid' });
    // 10.000 € of interest, no work income: (1.980 − 1.054,50 + 1.980 − 1.131,7635) / 2
    expect(M.incomeTax(ctx({ interest: 10_000 })).total).toBeCloseTo((925.5 + 848.2365) / 2, 6);
    // at 66: state 6.700 (1.287), Madrid 7.190,91 (1.140 + 1.190,91 × 21% = 1.390,0911); 8.100 € of interest
    expect(M.incomeTax(ctx({ interest: 8_100, age: 66 })).total).toBeCloseTo((1_581 - 1_287 + 1_581 - 1_390.0911) / 2, 6);
  });
});

describe('Spain: wealth taxes (Impuesto sobre el Patrimonio, solidarity tax)', () => {
  const none = { pension: 0, homes: [], capBase: 1e9, capTax: 0 };
  it('state scale above the 700.000 € mínimo (other regions)', () => {
    // 2 M€ net: base 1.300.000 → 2.506,86 + 0,9% × (1.300.000 − 668.499,75) = 8.190,36225
    const r = esWealthTax({ region: 'other', financial: 2_000_000, ...none });
    expect(r.wealth).toBeCloseTo(2506.86 + 0.009 * (1_300_000 - 668_499.75), 1);
    expect(r.solidarity).toBe(0);
  });
  it('Catalonia: 500.000 € mínimo and its own scale', () => {
    // 2 M€: base 1.500.000 → 8.949,53 + 1,365% × (1.500.000 − 1.336.999,51)
    const r = esWealthTax({ region: 'catalonia', financial: 2_000_000, ...none });
    expect(r.wealth).toBeCloseTo(8949.53 + 0.01365 * (1_500_000 - 1_336_999.51), 1);
  });
  it('Madrid: no wealth tax below the solidarity tax (100% bonificación)', () => {
    expect(esWealthTax({ region: 'madrid', financial: 3_000_000, ...none })).toEqual({ wealth: 0, solidarity: 0, base: 3_000_000, full: 0 });
  });
  it('the solidarity tax above 3.700.000 € of net wealth, less the wealth tax paid', () => {
    // 5 M€: base 4.300.000 → 1,7% × 1.300.000 = 22.100. Madrid pays it all; elsewhere the regional tax is deducted
    const m = esWealthTax({ region: 'madrid', financial: 5_000_000, ...none });
    expect(m.solidarity).toBeCloseTo(22_100, 6);
    const o = esWealthTax({ region: 'other', financial: 5_000_000, ...none });
    const ip = 25_904.35 + 0.017 * (4_300_000 - 2_673_999.01); // 53.546,37
    expect(o.wealth).toBeCloseTo(ip, 1);
    expect(o.solidarity).toBe(0); // the wealth tax already exceeds it
  });
  it('the main home: exempt up to 300.000 €, its loan deductible only for the part above', () => {
    // home 500.000 (cost), loan 200.000: 200.000 taxable, 40% of the loan (80.000) deductible → 120.000 net + 1 M€
    const r = esWealthTax({ region: 'other', financial: 1_000_000, pension: 0, homes: [{ value: 600_000, cost: 500_000, main: true, debt: 200_000 }], capBase: 1e9, capTax: 0 });
    expect(r.base).toBeCloseTo(1_120_000, 6);
  });
  it('homes count at the higher of cost and about half the market value', () => {
    const r = esWealthTax({ region: 'other', financial: 0, pension: 0, homes: [{ value: 1_000_000, cost: 300_000, main: false, debt: 0 }], capBase: 1e9, capTax: 0 });
    expect(r.base).toBeCloseTo(500_000, 6);
  });
  it('a foreign (Danish) pension counts like other wealth', () => {
    expect(esWealthTax({ region: 'other', financial: 0, ...none, pension: 2_000_000 }).base).toBe(2_000_000);
  });
  it('límite conjunto: income tax + wealth tax at most 60% of the income base, the wealth tax cut by at most 80%', () => {
    // 2 M€ (8.190,36 €) with 10.000 € of income base taxed 1.000 €: room 6.000 − 1.000 = 5.000 €
    const ip = 2506.86 + 0.009 * (1_300_000 - 668_499.75);
    expect(esWealthTax({ region: 'other', financial: 2_000_000, pension: 0, homes: [], capBase: 10_000, capTax: 1_000 }).wealth).toBeCloseTo(5_000, 6);
    // no income at all: 20% of the tax is always due
    const none0 = esWealthTax({ region: 'other', financial: 2_000_000, pension: 0, homes: [], capBase: 0, capTax: 0 });
    expect(none0.wealth).toBeCloseTo(0.2 * ip, 2);
    // what it would have been without the cap, for the chart's tooltip
    expect(none0.full).toBeCloseTo(ip, 2);
    expect(esWealthTax({ region: 'other', financial: 2_000_000, pension: 0, homes: [], capBase: 1e9, capTax: 0 }).full).toBeCloseTo(ip, 2);
  });
  it('in a plan: the tax is paid from cash at the end of each year in Spain, in DKK', () => {
    const ES = makeES({ fx: 7.46, region: 'other' });
    const w = ES.wealthTax!({ year: 2026, f: 1, financial: 2_000_000 * 7.46, pension: 0, homes: [], income: { base: 1e12, tax: 0 } });
    expect(w.wealth).toBeCloseTo((2506.86 + 0.009 * (1_300_000 - 668_499.75)) * 7.46, 0);
  });
});

describe('Spain: social security and the 2026 employee credit', () => {
  it('solidarity contribution in bands above the maximum base', () => {
    // 70.000 €: 6,5% of 61.214,40 = 3.978,936; above it 8.785,60: 6.121,44 at 0,19% + 2.664,16 at 0,21%
    expect(esSocialSecurity(70_000)).toBeCloseTo(3978.936 + 6121.44 * 0.0019 + 2664.16 * 0.0021, 6);
    expect(esSocialSecurity(30_000)).toBeCloseTo(1950, 6);
  });
  it('low pay: the DA 61ª credit, 590,89 € less 20% of pay above 17.094 €', () => {
    // 20.000 €: SS 1.300; net 16.700; art. 20 reduction 7.302 − 1,75 × 1.848 = 4.068; base 12.632
    // each half: 1.182,75 + 182 × 12% − 527,25 = 677,34; credit 590,89 − 0,2 × 2.906 = 9,69
    const r = makeES({ fx: 1, region: 'other' }).incomeTax(ctx({ salary: 20_000 }));
    expect(r.total).toBeCloseTo(1300 + 2 * 677.34 - 9.69, 6);
  });
});

describe("Spain's thresholds stay put unless a law moves them", () => {
  const c = (salary: number, year: number, f: number): IncomeTaxContext => ({ salary, pensionContrib: 0, year, pensionPay: 0, statePension: 0, nki: 0, kommune: 0, kirke: 0, f });
  it('with no index, 2036 income tax is 2026 tax on the same euros, while social security limits still rise', () => {
    const frozen = makeES({ fx: 1, region: 'other', index: 0 }), plain = makeES({ fx: 1, region: 'other' });
    // 40.000 €, below the social security maximum base either way: the same tax in 2036 as in 2026
    expect(frozen.incomeTax(c(40_000, 2036, 1.3)).total).toBeCloseTo(plain.incomeTax(c(40_000, 2026, 1)).total, 6);
    // indexed like everything else: the old behaviour
    const k = Math.pow(1.3, 1 / 10) - 1;
    expect(makeES({ fx: 1, region: 'other', index: k }).incomeTax(c(40_000, 2036, 1.3)).total).toBeCloseTo(plain.incomeTax(c(40_000, 2036, 1.3)).total, 6);
    // 100.000 €: social security on the maximum base grown by f (61.214,40 × 1,3), the income tax frozen
    const hi = frozen.incomeTax(c(100_000, 2036, 1.3));
    expect(hi.am).toBeCloseTo(esSocialSecurity(100_000 / 1.3) * 1.3, 6);
  });
  it('the wealth tax mínimo stays at 700.000 € too', () => {
    const frozen = makeES({ fx: 1, region: 'other', index: 0 });
    const w = (f: number) => frozen.wealthTax!({ year: 2046, f, financial: 1_000_000, pension: 0, homes: [], income: { base: 1e9, tax: 0 } });
    // 300.000 € above the mínimo: 167.129,45 × 0,2% + 132.870,55 × 0,3% = 334,26 + 398,61
    expect(w(1.5).wealth).toBeCloseTo(334.2589 + 132_870.55 * 0.003, 2);
  });
});
