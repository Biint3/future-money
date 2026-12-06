// Stopping work early: the earliest age the money carries you, and the first full year retired.
import { describe, expect, it } from 'vitest';
import { DEFAULTS, run, type Inputs } from '../src/engine';
import { carries, earliestStop, retirementView } from '../src/ui/stopWork';

const base = (over: Partial<Inputs> = {}): Inputs => ({ ...DEFAULTS, homes: [], startDate: '2027-01-01', birthDate: '1990-01-01', retireAge: 65, endAge: 90, ...over });

describe('earliest age to stop working', () => {
  it('is the first age that carries you: one year earlier does not', () => {
    const I = base(), a = earliestStop(I)!;
    expect(a).not.toBeNull();
    expect(carries(run({ ...I, retireAge: a }))).toBe(true);
    if (a > 38) expect(carries(run({ ...I, retireAge: a - 1 }))).toBe(false);
  });
  it('is next year with plenty of money already', () => {
    expect(earliestStop(base({ cash: 200_000_000 }))).toBe(38); // 37 today
  });
  it('is null when spending can never be met', () => {
    expect(earliestStop(base({ living: 500_000 }))).toBeNull();
  });
});

describe('the first full year retired', () => {
  it('withdrawals and their share of the investments come from the year rows', () => {
    const res = run(base({ cash: 0, ask: 500_000, depot: 2_000_000 }));
    const rv = retirementView(res)!, Y = res.years, k = Y.findIndex(r => r.year === rv.year);
    expect(rv.age).toBe(66);
    expect(rv.withdrawn).toBeCloseTo(Y[k].withdrawn - Y[k].invested, 6);
    expect(rv.rate).toBeCloseTo(rv.withdrawn / (Y[k - 1].ask + Y[k - 1].depot), 9);
  });
});
