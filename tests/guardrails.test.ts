// Guardrails on retirement spending, measured against the plan: at each 1 January in retirement the ASK
// and investment account are compared with what the median path expects that day. Below 80% living costs are
// cut by 10% (not below the floor); at 90% or more they go back up by 10% (not above the plan).
// Expected values computed by hand.
import { describe, expect, it } from 'vitest';
import { DEFAULTS, monteCarlo, run, type Inputs } from '../src/engine';
import { guardrailLine } from '../src/ui/stopWork';

// already retired, no pensions, no rent, no returns, no inflation: every krone spent is a krone withdrawn
const base = (over: Partial<Inputs> = {}): Inputs => ({
  ...DEFAULTS, homes: [], career: [], children: [], partner: false, startDate: '2027-01-01', birthDate: '1960-01-01',
  retireAge: 60, endAge: 75, payoutAge: 75, statePensionAge: 75, statePension: 0, salary: 0, pension: 0, alderNow: 0,
  cash: 0, ask: 0, depot: 1_000_000, invest: 0, bufferMonths: 0, living: 0, yearly: 50_000, retireSpend: 1, rent: 0,
  inflation: 0, eqReturn: 0, eqVol: 0, penReturn: 0, penVol: 0, cashRate: 0, swr: 0.035, thresholdIndex: 0,
  taxSystem: 'dk', spendRule: 'guardrails', spendFloor: 0.8, ...over,
});
const levels = (Y: { spendLevel: number }[], n: number) => Y.slice(0, n).map(r => r.spendLevel);

describe('guardrails on retirement spending', () => {
  it('cuts by 10% a year while investments are below 80% of the plan, down to the floor', () => {
    // the plan expected 1.300.000 every year
    // 2027: 1.000.000 / 1.300.000 = 77% → 0,9 → spend 45.000, left 955.000
    // 2028: 955.000 / 1.300.000 = 73% → 0,81 → 40.500, left 914.500
    // 2029: 70% → 0,729 is below the floor → 0,8 → 40.000
    const Y = run(base(), { guardRef: Array(20).fill(1_300_000) }).years;
    expect(levels(Y, 3)).toEqual([0.9, 0.81, 0.8].map(x => expect.closeTo(x, 9)));
    expect(Y.slice(0, 3).map(r => r.living)).toEqual([45_000, 40_500, 40_000].map(x => expect.closeTo(x, 6)));
    expect(Y[2].depot).toBeCloseTo(1_000_000 - 45_000 - 40_500 - 40_000, 4);
  });
  it('holds between 80% and 90%, and goes back up to the plan from 90%', () => {
    // 2027: 1.000.000 / 1.300.000 = 77% → 0,9 (45.000, left 955.000)
    // 2028: 955.000 / 1.150.000 = 83% → hold 0,9 (45.000, left 910.000)
    // 2029: 910.000 / 1.000.000 = 91% → 0,99 (49.500, left 860.500)
    // 2030: 860.500 / 900.000 = 96% → 1,089, capped at the plan → 1
    const Y = run(base(), { guardRef: [1_300_000, 1_150_000, 1_000_000, 900_000, ...Array(20).fill(800_000)] }).years;
    expect(levels(Y, 4)).toEqual([0.9, 0.9, 0.99, 1].map(x => expect.closeTo(x, 9)));
  });
  it('changes nothing on the median path or with the fixed rule', () => {
    expect(run(base()).years.every(r => r.spendLevel === 1 && Math.abs(r.living - 50_000) < 1e-6)).toBe(true);
    const Y = run(base({ spendRule: 'fixed' }), { guardRef: Array(20).fill(1_300_000) }).years;
    expect(Y.every(r => r.spendLevel === 1)).toBe(true);
  });
  it('does nothing before retirement', () => {
    const Y = run(base({ birthDate: '1970-01-01', retireAge: 60, salary: 400_000 }), { guardRef: Array(30).fill(10_000_000) }).years;
    expect(Y.filter(r => r.year < 2030).every(r => r.spendLevel === 1)).toBe(true);
    expect(Y.find(r => r.year === 2030)!.spendLevel).toBeCloseTo(0.9, 9);
  });
});

describe('guardrails in the results', () => {
  it('Monte Carlo counts the runs that cut spending, never below the floor, and the money lasts at least as often', () => {
    const I = base({ eqReturn: 0.05, eqVol: 0.2, yearly: 60_000 });
    const g = monteCarlo(I, 300, 1), f = monteCarlo({ ...I, spendRule: 'fixed' }, 300, 1);
    expect(g.pCut).toBeGreaterThan(0);
    expect(g.pCut).toBeLessThan(1);
    expect(g.lowSpendP10).toBeGreaterThanOrEqual(0.8 - 1e-9);
    expect(g.lowSpendP10).toBeLessThan(1);
    expect(f.pCut).toBe(0);
    expect(f.lowSpendP10).toBe(1);
    expect(g.pLasts).toBeGreaterThanOrEqual(f.pLasts);
  });
  it('says what guardrails gain and cost, or what they would gain', () => {
    const s = { pLasts: 0.95, pCut: 0.4, lowSpendP10: 0.8 } as Parameters<typeof guardrailLine>[1];
    expect(guardrailLine(base(), s, 0.9)).toBe('With guardrails your money lasts to 75 in 95% of markets (90% if you keep spending as planned). The cost: in 40% of markets you spend less for at least a year; in the worst tenth, living and yearly costs drop to the floor, 80% of the plan.');
    // before the other rule's runs are in, and a worst tenth above the floor
    expect(guardrailLine(base({ spendFloor: 0.7 }), { ...s, lowSpendP10: 0.81 })).toBe('With guardrails your money lasts to 75 in 95% of markets. The cost: in 40% of markets you spend less for at least a year; in the worst tenth, living and yearly costs drop to 81% of the plan.');
    expect(guardrailLine(base({ spendFloor: 1 }), s, 0.9)).toMatch(/^Floor 100%/);
    // the fixed rule: the gain guardrails would bring, nothing when they bring none
    expect(guardrailLine(base({ spendRule: 'fixed' }), { ...s, pLasts: 0.96 }, 0.982)).toBe('Spending less in bad years (guardrails, under Spending) would raise this from 96% to 98%.');
    expect(guardrailLine(base({ spendRule: 'fixed' }), s, 0.952)).toBeNull();
    expect(guardrailLine(base({ spendRule: 'fixed' }), { ...s, pLasts: 0.7 })).toMatch(/can raise the chance/);
  });
});
