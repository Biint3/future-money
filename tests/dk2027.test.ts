// The Danish 2027 amounts (docs/RATES.md) and which year's amounts a plan uses. Worked out by hand from the rules.
import { describe, expect, it } from 'vitest';
import { DEFAULTS, dkRates, run, type Inputs } from '../src/engine';
import { DK } from '../src/engine/tax/dk';
import { DK_2026 } from '../src/engine/tax/dk/rates-2026';
import { DK_2027 } from '../src/engine/tax/dk/rates-2027';

describe('which year’s amounts', () => {
  it('2026 and 2027 use their own amounts, whatever the indexation', () => {
    expect(dkRates(2026, 1)).toEqual({ R: DK_2026, f: 1 });
    const y = dkRates(2027, 1.02);
    expect(y.R).toBe(DK_2027);
    expect(y.f).toBeCloseTo(1, 12);
  });
  it('later years index the 2027 amounts from 2027', () => {
    const y = dkRates(2030, 1.02 ** 4);
    expect(y.R).toBe(DK_2027);
    expect(y.f).toBeCloseTo(1.02 ** 3, 12);
  });
});

describe('tax in 2027', () => {
  it('share income: 27% up to 89.600 kr, 42% above', () => {
    // 100.000 kr: 24.192 + 4.368 = 28.560 (2026: 21.438 + 8.652 = 30.090)
    expect(DK.shareIncomeTax(100_000, 1, undefined, 2027)).toBeCloseTo(28_560, 6);
    expect(DK.shareIncomeTax(100_000, 1, undefined, 2026)).toBeCloseTo(30_090, 6);
  });
  it('a 400.000 kr salary at 25% kommuneskat', () => {
    // AM 32.000; personal income 368.000; deductions 51.000 + 3.200; kommune 25% of 368.000 − 54.200 − 55.700 =
    // 64.525; bundskat 12,01% of 312.300 = 37.507,23
    const t = DK.incomeTax({ salary: 400_000, pensionContrib: 0, pensionPay: 0, statePension: 0, nki: 0, kommune: 0.25, kirke: 0, f: 1, year: 2027 });
    expect(t.total).toBeCloseTo(32_000 + 64_525 + 37_507.23, 2);
  });
  it('a plan uses 2027’s amounts in 2027 and indexes them from there', () => {
    const I: Inputs = { ...DEFAULTS, homes: [], career: [], children: [], taxSystem: 'dk', startDate: '2027-01-01', birthDate: '1990-01-01',
      salary: 0, salaryGrowth: 0, inflation: 0, thresholdIndex: 0.1, retireAge: 38, endAge: 40, cash: 1_000_000, ask: 0, invest: 0, sweep: false,
      depot: 1_000_000, eqReturn: 0.1, eqVol: 0, depotLager: 1 };
    // 100.000 kr of gains in 2027: 24.192 + 4.368
    expect(run(I).years[0].shareTax).toBeCloseTo(28_560, 4);
    // 2028 at 10% indexation a year: the limit is 89.600 × 1,1 = 98.560 kr, so 26.611,20 + 604,80
    expect(DK.shareIncomeTax(100_000, 1.1 ** 2, undefined, 2028)).toBeCloseTo(27_216, 4);
  });
});
