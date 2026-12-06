// Danish pension types (2026 rules, docs/RATES.md): ratepension is deductible up to 68.700 kr a year,
// the excess goes to a livrente (paid for life); aldersopsparing (up to 9.900 kr a year) is not
// deductible and pays out tax-free. Expected values are computed by hand from those rules.
import { describe, expect, it } from 'vitest';
import { DEFAULTS, run, type Inputs } from '../src/engine';
import { DK } from '../src/engine/tax/dk';
import { DK_2026 as R } from '../src/engine/tax/dk/rates-2026';

const base = (over: Partial<Inputs> = {}): Inputs => ({
  ...DEFAULTS, homes: [], career: [], startDate: '2027-01-01', birthDate: '1987-01-01', retireAge: 65, endAge: 90,
  payoutAge: 67, payoutYears: 10, statePension: 0, salary: 500_000, salaryGrowth: 0, pensionOwn: 0.04, pensionEmployer: 0.08,
  inflation: 0, thresholdIndex: 0, cashRate: 0, cash: 0, ask: 0, depot: 0, pension: 0, alderNow: 0, alderYearly: 0,
  pensionPayout: 'rate', taxSystem: 'dk', kommune: 0.25, kirke: 0, ...over,
});
const year = (I: Inputs, y: number) => run(I).years.find(r => r.year === y)!;

describe('aldersopsparing', () => {
  it('its contribution is taxed as personal income after AM-bidrag, with no second AM', () => {
    const ctx = { salary: 400_000, pensionContrib: 48_000, pensionPay: 0, statePension: 0, nki: 0, kommune: 0.25, kirke: 0, f: 1 };
    const a = DK.incomeTax(ctx), b = DK.incomeTax({ ...ctx, pensionTaxed: 9_900 });
    // 9.900 × (1 − 8 % AM) = 9.108 more personal income, below the mellemskat threshold: kommune + bundskat
    expect(b.am).toBe(a.am);
    expect(b.total - a.total).toBeCloseTo(9_108 * (0.25 + R.bund), 6);
  });

  it('in the plan: 9.900 kr a year to aldersopsparing costs that tax and leaves the pension balance the same', () => {
    const a = year(base(), 2027), b = year(base({ alderYearly: 9_900 }), 2027);
    expect(b.incomeTax + b.am - a.incomeTax - a.am).toBeCloseTo(9_108 * (0.25 + R.bund), 2);
    expect(b.pension).toBeCloseTo(a.pension, 2);
  });

  it('the contribution is capped by your own contribution', () => {
    // own 2 % of 300.000 = 6.000 < 9.900: all of it is aldersopsparing
    const I = { salary: 300_000, pensionOwn: 0.02 };
    const a = year(base(I), 2027), b = year(base({ ...I, alderYearly: 9_900 }), 2027);
    expect(b.incomeTax + b.am - a.incomeTax - a.am).toBeCloseTo(6_000 * 0.92 * (0.25 + R.bund), 2);
  });

  it('a pension held entirely in aldersopsparing pays out tax-free', () => {
    const I = base({ salary: 0, pensionOwn: 0, pensionEmployer: 0, pension: 1_000_000, alderNow: 1_000_000, retireAge: 40 });
    const r = year(I, 2056); // age 69, inside the payout period
    expect(r.penPay).toBeGreaterThan(0);
    expect(r.penPayFree).toBeCloseTo(r.penPay, 6);
    expect(r.incomeTax + r.am).toBe(0);
    // the same pension as ratepension is taxed
    const t = year({ ...I, alderNow: 0 }, 2056);
    expect(t.penPayFree).toBe(0);
    expect(t.incomeTax).toBeGreaterThan(0);
  });
});

describe('ratepension cap and livrente', () => {
  it('below the cap, payouts stop when the payout period ends', () => {
    // 12 % of 500.000 = 60.000 < 68.700: all ratepension
    const r = run(base()).years;
    expect(r.find(x => x.year === 2060)!.penPay).toBeGreaterThan(0); // age 73
    expect(r.find(x => x.year === 2070)!.penPay).toBeCloseTo(0, 2); // age 83, after 67 + 10
  });

  it('above the cap, the excess becomes a livrente that pays until the plan ends', () => {
    // 12 % of 1.000.000 = 120.000: 51.300 a year above 68.700 goes to the livrente
    const r = run(base({ salary: 1_000_000 })).years;
    expect(r.find(x => x.year === 2070)!.penPay).toBeGreaterThan(0);
    expect(r.find(x => x.year === 2076)!.penPay).toBeGreaterThan(0); // age 89
  });

  it('"life" pays the whole pension for life', () => {
    const r = run(base({ pensionPayout: 'life' })).years;
    const p70 = r.find(x => x.year === 2070)!.penPay, p76 = r.find(x => x.year === 2076)!.penPay;
    expect(p70).toBeGreaterThan(0);
    expect(p76).toBeGreaterThan(0);
    // spread over 23 years (67–90) instead of 10: smaller yearly payouts than 'rate'
    expect(r.find(x => x.year === 2060)!.penPay).toBeLessThan(run(base()).years.find(x => x.year === 2060)!.penPay);
  });
});
