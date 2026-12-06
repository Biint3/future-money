// The Spending group's summary: a year's spending split as entered, loan repayments left out. Checks by hand.
import { describe, expect, it } from 'vitest';
import { spendingHtml, spendingOf, spendingYears } from '../src/ui/spending';
import { EXAMPLE_DEFAULTS as DEFAULTS, run, type Inputs, type YearRow } from '../src/engine';

const I = { ...DEFAULTS, living: 1_000, yearly: 6_000 } as Inputs; // 12.000 a year living, 6.000 yearly: two thirds, one third
const row = (o: Partial<YearRow>): YearRow => ({ year: 2027, months: 12, working: true, living: 0, childCost: 0, housing: 0, principalPaid: 0, ...o } as YearRow);

describe('spending summary', () => {
  it('splits living and yearly costs as entered, children apart, repayments out of housing', () => {
    // 18.000 grown by prices to 19.800, plus 5.000 for a child; housing 40.000 of which 10.000 repays the loan
    const s = spendingOf(row({ living: 24_800, childCost: 5_000, housing: 40_000, principalPaid: 10_000 }), I);
    expect(s.living).toBeCloseTo(13_200, 6);
    expect(s.yearly).toBeCloseTo(6_600, 6);
    expect(s.kids).toBe(5_000);
    expect(s.housing).toBe(30_000);
    expect(s.repay).toBe(10_000);
    expect(s.total).toBe(24_800 + 30_000);
  });
  it('takes the first full year, and the first full year retired', () => {
    const Y = [row({ year: 2026, months: 1 }), row({ year: 2027 }), row({ year: 2050 }), row({ year: 2051, working: false }), row({ year: 2052, working: false })];
    const s = spendingYears(Y, I);
    expect(s.now?.year).toBe(2027);
    expect(s.retired?.year).toBe(2051);
    expect(spendingYears([row({ year: 2026, months: 3 })], I).now?.year).toBe(2026);
    expect(spendingYears([], I).now).toBeNull();
  });
  it('in a plan: the total is living costs plus housing less repayments', () => {
    const Y = run(DEFAULTS).years, s = spendingYears(Y, DEFAULTS);
    const r = Y.find(y => y.year === s.now!.year)!;
    expect(s.now!.total).toBeCloseTo(r.living + r.housing - r.principalPaid, 6);
    expect(s.now!.living + s.now!.yearly + s.now!.kids + s.now!.housing).toBeCloseTo(s.now!.total, 6);
  });
  it('says what is left out, and skips empty parts', () => {
    const h = spendingHtml({ now: spendingOf(row({ living: 18_000, housing: 5_000, principalPaid: 5_000 }), I), retired: null }, x => `${Math.round(x)}`, 65);
    expect(h).toContain('<b>Spending in 2027: 18000</b>: living costs 12000, yearly costs 6000.');
    expect(h).toContain('Loan repayments (5000)');
    expect(h).not.toContain('housing');
    expect(h).not.toContain('Retired');
    expect(spendingHtml({ now: null, retired: null }, String, 65)).toBe('');
  });
});
