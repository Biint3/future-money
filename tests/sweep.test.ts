// "Invest cash above the buffer" works in every year: retired, pension payouts above spending are invested
// instead of piling up as cash.
import { expect, it } from 'vitest';
import { DEFAULTS, run, type Inputs } from '../src/engine';

const base = (over: Partial<Inputs> = {}): Inputs => ({
  ...DEFAULTS, homes: [], career: [], children: [], startDate: '2027-01-01', birthDate: '1957-01-01', retireAge: 60, endAge: 90,
  payoutAge: 70, payoutYears: 10, statePension: 0, salary: 0, inflation: 0, thresholdIndex: 0, cashRate: 0, eqReturn: 0, penReturn: 0,
  eqVol: 0, penVol: 0, cash: 0, ask: 0, depot: 0, pension: 2_000_000, pensionScheme: '53a', ordinaryNow: 0, living: 5_000, rent: 5_000,
  retireSpend: 1, bufferMonths: 6, invest: 0, yearly: 0, sweep: true, taxSystem: 'dk', ...over,
});

it('retired, cash above the buffer is invested', () => {
  // 2 M kr of § 53 A over 10 years: 200.000 kr a year tax-free; spending 10.000 kr a month = 120.000 kr a year.
  // The buffer is 6 months of spending, 60.000 kr: cash never ends a year above 1,5 times that, and the rest,
  // 80.000 kr a year, is invested.
  const r = run(base()).years.find(y => y.year === 2028)!;
  expect(r.cash).toBeLessThanOrEqual(90_000 + 1);
  expect(r.ask + r.depot).toBeGreaterThan(80_000);
  const off = run(base({ sweep: false })).years.find(y => y.year === 2028)!;
  expect(off.cash).toBeCloseTo(2 * 80_000, -2);
  expect(off.ask + off.depot).toBe(0);
});
