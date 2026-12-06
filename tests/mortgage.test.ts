// Variable-rate realkredit loans and refinancing. Reference: the loan rule in src/engine/simulate.ts,
// month by month: interest = balance × rate / 12, repayment = payment − interest, payment an annuity
// over the months left; at a reset or a refinancing the payment is recomputed at the new rate.
import { describe, expect, it } from 'vitest';
import { DEFAULTS, HOME_DEFAULTS, annuity, run, type Home, type Inputs } from '../src/engine';

const L = 1_000_000;
const home = (h: Partial<Home>): Home => ({
  ...HOME_DEFAULTS, country: 'flat', ownedNow: true, price: 2_000_000, mortgageDebt: L, bankDebt: 0, mortgageRate: 0.02,
  bidrag: 0, mortgageTerm: 30, ioYears: 0, appreciation: 0, ownerCosts: 0, utilities: 0, maintenance: 0, ...h,
});
const base = (h: Partial<Home>, over: Partial<Inputs> = {}): Inputs => ({
  ...DEFAULTS, startDate: '2027-01-01', birthDate: '1980-01-01', retireAge: 60, endAge: 70, salary: 0, living: 0, yearly: 0, rent: 0,
  invest: 0, sweep: false, cash: 10_000_000, ask: 0, depot: 0, pension: 0, statePension: 0, payoutAge: 100, inflation: 0, cashRate: 0,
  taxSystem: 'flat', flatIncome: 0, flatGains: 0, flatProperty: 0, flatBuyCost: 0, career: [], homes: [home(h)], ...over,
});
/** n months of the loan: interest paid and the balance after. */
function months(balance: number, rate: number, monthsLeft: number, n: number) {
  const pay = annuity(balance, rate, monthsLeft);
  let interest = 0;
  for (let k = 0; k < n; k++) { const i = balance * rate / 12; interest += i; balance -= pay - i; }
  return { interest, balance };
}

describe('variable rate', () => {
  it('resets after its period to the expected rate, and the payment is recomputed', () => {
    const r = run(base({ rateType: 'variable', resetYears: 1, rateLater: 0.04 }));
    const y1 = months(L, 0.02, 360, 12), y2 = months(y1.balance, 0.04, 348, 12);
    expect(r.years[0].interestPaid).toBeCloseTo(y1.interest, 4);
    expect(r.years[1].interestPaid).toBeCloseTo(y2.interest, 4);
    expect(r.years[1].mortgage).toBeCloseTo(y2.balance, 4);
  });
  it('F5 keeps its rate for five years', () => {
    const r = run(base({ rateType: 'variable', resetYears: 5, rateLater: 0.05 }));
    const y5 = months(L, 0.02, 360, 60), y6 = months(y5.balance, 0.05, 300, 12);
    expect(r.years[4].mortgage).toBeCloseTo(y5.balance, 4);
    expect(r.years[5].interestPaid).toBeCloseTo(y6.interest, 4);
  });
  it('is the same as a fixed loan when the expected rate equals today\'s', () => {
    const a = run(base({ rateType: 'variable', resetYears: 1, rateLater: 0.02 })), b = run(base({ rateType: 'fixed' }));
    a.years.forEach((y, i) => expect(y.interestPaid).toBeCloseTo(b.years[i].interestPaid, 6));
  });
  it('in Monte Carlo the reset rate varies by run, and not at all with no spread', () => {
    const v = { rateType: 'variable' as const, resetYears: 1, rateLater: 0.04 };
    const det = run(base(v)).years[1].interestPaid;
    expect(run(base(v, { rateVol: 0 }), { seed: 3 }).years[1].interestPaid).toBeCloseTo(det, 6);
    const a = run(base(v, { rateVol: 0.01 }), { seed: 3 }).years[1].interestPaid, b = run(base(v, { rateVol: 0.01 }), { seed: 4 }).years[1].interestPaid;
    expect(Math.abs(a - b)).toBeGreaterThan(1);
  });
});

describe('refinancing', () => {
  it('moves to the new fixed rate on its date and pays its costs', () => {
    const r = run(base({ mortgageRate: 0.04, refi: true, refiDate: '2029-01-01', refiRate: 0.02, refiCost: 10_000 }));
    const y2 = months(L, 0.04, 360, 24), y3 = months(y2.balance, 0.02, 336, 12);
    const row = r.years[2];
    expect(row.interestPaid).toBeCloseTo(y3.interest, 4);
    expect(row.housing - row.interestPaid - row.principalPaid).toBeCloseTo(10_000, 4);
    expect(r.events.some(e => e.kind === 'refi' && e.date === '2029-01-01')).toBe(true);
  });
  it('stops a variable loan\'s resets', () => {
    const r = run(base({ rateType: 'variable', resetYears: 1, rateLater: 0.06, refi: true, refiDate: '2028-01-01', refiRate: 0.03, refiCost: 0 }));
    const y1 = months(L, 0.02, 360, 12), y2 = months(y1.balance, 0.03, 348, 24);
    expect(r.years[2].mortgage).toBeCloseTo(y2.balance, 4);
  });
});
