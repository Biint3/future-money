// A couple's taxes by country: each of you alone (capital income from what you own together split half each), and
// a married couple by the country's rules for spouses. Checks worked out by hand from the rules.
import { describe, expect, it } from 'vitest';
import { DEFAULTS, run, type IncomeTaxContext, type Inputs } from '../src/engine';
import { DK } from '../src/engine/tax/dk';
import { DK_2026 as R } from '../src/engine/tax/dk/rates-2026';
import { DK_2027 } from '../src/engine/tax/dk/rates-2027';
import { makeES, esSocialSecurity } from '../src/engine/tax/es';
import { ES_2026 as E } from '../src/engine/tax/es/rates-2026';
import { chFederal, chTwoEarner, chWealthTax, makeCH } from '../src/engine/tax/ch';
import { makeUS } from '../src/engine/tax/us';
import { progressive } from '../src/engine/tax/brackets';

const ctx = (o: Partial<IncomeTaxContext> = {}): IncomeTaxContext => ({ salary: 0, pensionContrib: 0, pensionPay: 0, statePension: 0, nki: 0, kommune: 0.2339, kirke: 0, f: 1, year: 2026, ...o });

describe('Denmark: spouses', () => {
  it('a personfradrag your spouse cannot use lowers your tax by its value: 54.100 × (kommune + bundskat)', () => {
    const a = ctx({ salary: 500_000 }), b = ctx();
    const alone = DK.incomeTax(a).total + DK.incomeTax(b).total;
    expect(DK.couple!.tax(a, b).total).toBeCloseTo(alone - R.personfradrag * (0.2339 + R.bund), 6);
  });
  it('both using their own personfradrag: nothing changes', () => {
    const a = ctx({ salary: 500_000 }), b = ctx({ salary: 300_000 });
    expect(DK.couple!.tax(a, b).total).toBeCloseTo(DK.incomeTax(a).total + DK.incomeTax(b).total, 6);
  });
  it('interest on a shared loan: married, the earner deducts all of it, with the 8 % extra on up to 100.000 kr', () => {
    // 100.000 kr of interest, held half each; the spouse has no income
    const a = ctx({ salary: 500_000, nki: -50_000 }), b = ctx({ nki: -50_000 });
    const pooled = DK.incomeTax(ctx({ salary: 500_000, nki: -100_000, spouses: true })).total - R.personfradrag * (0.2339 + R.bund);
    expect(DK.couple!.tax(a, b).total).toBeCloseTo(pooled, 6);
    // unmarried, the partner's half saves nothing: they have no income to set it against
    const unmarried = DK.incomeTax(a).total + DK.incomeTax(b).total;
    expect(unmarried - DK.couple!.tax(a, b).total).toBeGreaterThan(50_000 * (0.2339 + R.negKapNedslag) - 1);
  });
  it('in a plan: married from the year you move in together', () => {
    const I: Inputs = { ...DEFAULTS, homes: [], career: [], children: [], startDate: '2027-01-01', birthDate: '1990-01-01', taxSystem: 'dk',
      salary: 500_000, salaryGrowth: 0, inflation: 0, thresholdIndex: 0, cashRate: 0, cash: 0, ask: 0, depot: 0, invest: 0, sweep: false,
      partner: true, partnerBirth: '1990-01-01', partnerSalary: 0, partnerFrom: '2028-01-01', partnerLiving: 0, partnerYearly: 0, partnerSavings: 0, married: true };
    const y = (x: Inputs, yr: number) => run(x).years.find(r => r.year === yr)!;
    expect(y(I, 2027).incomeTax).toBeCloseTo(y({ ...I, married: false }, 2027).incomeTax, 6);
    expect(y({ ...I, married: false }, 2028).incomeTax - y(I, 2028).incomeTax).toBeCloseTo(DK_2027.personfradrag * (I.kommune + I.kirke + R.bund), 4);
  });
});

describe('Spain: a joint return when it pays', () => {
  const ES = makeES({ fx: 1, region: 'madrid' });
  it('one earner, a spouse with no income: 3.400 € off the base, the lower tax taken', () => {
    const a = ctx({ salary: 40_000, age: 40 }), b = ctx({ age: 40 });
    const ss = esSocialSecurity(40_000), base = 40_000 - ss - E.otrosGastos; // no work reduction at this income
    const scales = (x: number) => progressive(x, E.stateScale) + progressive(x, E.regional.madrid);
    expect(ES.couple!.optional).toBe(true);
    expect(ES.incomeTax(a).total - ES.couple!.tax(a, b).total).toBeCloseTo(scales(base) - scales(base - E.jointReduction), 6);
  });
  it('two similar earners: a joint return costs more, so each files alone', () => {
    const a = ctx({ salary: 40_000, age: 40 }), b = ctx({ salary: 35_000, age: 40 });
    expect(ES.couple!.tax(a, b).total).toBeGreaterThan(ES.incomeTax(a).total + ES.incomeTax(b).total);
  });
  it('savings income split half each is taxed lower than all on one person (the 19 % band twice)', () => {
    const one = ES.incomeTax(ctx({ salary: 40_000, nki: 20_000, interest: 20_000 })).total;
    const split = ES.incomeTax(ctx({ salary: 40_000, nki: 10_000, interest: 10_000 })).total + ES.incomeTax(ctx({ nki: 10_000, interest: 10_000 })).total;
    expect(split).toBeLessThan(one);
  });
});

describe('Switzerland: a married couple together', () => {
  it('federal married tariff: 1.816 CHF on 100.000 (ESTV example)', () => {
    expect(chFederal(100_000, 1, true)).toBeCloseTo(1_816, 6);
  });
  it('two-earner deductions on the lower earned income: half, 8.600–14.100 federal; up to 6.200 in Zürich', () => {
    expect(chTwoEarner(20_000)).toEqual({ federal: 10_000, zurich: 6_200 });
    expect(chTwoEarner(5_000)).toEqual({ federal: 5_000, zurich: 5_000 });
    expect(chTwoEarner(40_000).federal).toBe(14_100);
    expect(chTwoEarner(0)).toEqual({ federal: 0, zurich: 0 });
  });
  it('married wealth tariff: 161.000 free, then 0,5 ‰', () => {
    expect(chWealthTax(161_000, 1, 1, true)).toBe(0);
    expect(chWealthTax(403_000, 1, 1, true)).toBeCloseTo(242_000 * 0.0005, 6);
  });
  it('one earner: one return on the married tariffs, with the 2.800 married deduction', () => {
    const CH = makeCH({ fx: 1, mult: 2.14 });
    const a = ctx({ salary: 100_000 }), b = ctx();
    const social = 100_000 * (0.053 + 0.011 + 0.012), taxable = 100_000 - social;
    const zh = [[14100, 0], [20500, 0.02], [28600, 0.03], [38400, 0.04], [49600, 0.05], [64100, 0.06], [96300, 0.07]] as const;
    expect(CH.couple!.tax(a, b).total).toBeCloseTo(social + chFederal(taxable - 2_800, 1, true) + progressive(taxable, zh) * 2.14, 6);
  });
});

describe('United States: married filing jointly', () => {
  const US = makeUS({ fx: 1, stateTax: 0, propertyTax: 0, thresholdIndex: 0 });
  const fed = (r: { state: number }) => r.state;
  it('one earner of $120.000: $10.040 jointly against $17.570 single', () => {
    // joint: 120.000 − 32.200 = 87.800 → 10% of 24.800 + 12% of 63.000; single: 103.900 → 1.240 + 4.560 + 11.770
    expect(fed(US.couple!.tax(ctx({ salary: 120_000 }), ctx()))).toBeCloseTo(10_040, 6);
    expect(fed(US.incomeTax(ctx({ salary: 120_000 })))).toBeCloseTo(17_570, 6);
  });
  it('two earners of $60.000: the same either way ($10.040)', () => {
    expect(fed(US.couple!.tax(ctx({ salary: 60_000 }), ctx({ salary: 60_000 })))).toBeCloseTo(10_040, 6);
    expect(2 * fed(US.incomeTax(ctx({ salary: 60_000 })))).toBeCloseTo(10_040, 6);
  });
  it('a home sold by a couple: $500.000 of the gain is free', () => {
    const sale = { age: 50, reinvest: 0, reinvestHere: 0, ownedToday: true };
    expect(US.taxableSaleGain('home', 600_000, 5, { ...sale, owners: 2 })).toBe(100_000);
    expect(US.taxableSaleGain('home', 600_000, 5, sale)).toBe(350_000);
  });
});
