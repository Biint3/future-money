// The age net worth first reaches 1 M€: on the median path (milestones) and across simulated markets.
import { describe, expect, it } from 'vitest';
import { EXAMPLE_DEFAULTS, milestones, monteCarlo, run, type Inputs, type McSummary } from '../src/engine';
import { millionKpi } from '../src/ui/summary';

const I: Inputs = { ...EXAMPLE_DEFAULTS, startDate: '2027-01-01' };

describe('reaching 1 M€', () => {
  it('without market swings every run reaches it at the plan age', () => {
    const calm = { ...I, eqVol: 0, penVol: 0, homeVol: 0, rateVol: 0 };
    const age = milestones(run(calm), false).millionEur!, real = milestones(run(calm), true).millionEur!;
    const s = monteCarlo(calm, 50, 1);
    expect(s.million.nominal).toEqual([age, age, age]);
    expect(s.million.real).toEqual([real, real, real]);
    expect(real).toBeGreaterThanOrEqual(age); // in today's money it comes later (or the same year)
  });
  it('good markets get there no later than bad ones', () => {
    const [p10, p50, p90] = monteCarlo(I, 300, 1).million.nominal;
    expect(p10).not.toBeNull();
    expect(p10!).toBeLessThanOrEqual(p50 ?? Infinity);
    expect(p50 ?? Infinity).toBeLessThanOrEqual(p90 ?? Infinity);
  });
  it('the KPI text', () => {
    const ms = { millionEur: 58 } as Parameters<typeof millionKpi>[0];
    const s = { million: { nominal: [52, 58, null], real: [55, 61, null] } } as unknown as McSummary;
    expect(millionKpi(ms, s, false, false, 90)).toEqual(['Age 58', 'Net worth reaches 1 M€; 52 in good markets, after 90 in bad', 'kpi']);
    expect(millionKpi(ms, s, false, true, 90)[1]).toBe('Net worth reaches 1 M€; 55 in good markets, after 90 in bad');
    expect(millionKpi(ms, null, false, false, 90)).toEqual(['Age 58', 'Net worth reaches 1 M€', 'kpi']);
    expect(millionKpi({ millionEur: null } as typeof ms, s, false, false, 90)).toEqual(['Not reached', 'Net worth reaches 1 M€ only in good markets, by 52', 'kpi']);
  });
});

import { milestoneHeadline } from '../src/ui/summary';
describe('the milestones headline', () => {
  const res = run(I), ms = milestones(res, false);
  it('leads with the stop age and 1 M€; financial independence only stands in while the stop age is worked out', () => {
    const h = milestoneHeadline(res, { ...ms, millionEur: 58, fiAge: 62 }, 59);
    expect(h).toBe('Could stop working at 59 · 1 M€ at 58');
    expect(milestoneHeadline(res, { ...ms, millionEur: 58, fiAge: 62 }, undefined)).toBe('1 M€ at 58 · Financially independent at 62');
  });
  it('says when you must work longer, or the money runs short', () => {
    const m = { ...ms, millionEur: null, fiAge: null };
    expect(milestoneHeadline(res, m, undefined)).toBe(`1 M€ not reached by ${I.endAge} · Not financially independent by ${I.endAge}`);
    expect(milestoneHeadline(res, m, I.retireAge + 3)).toBe(`Work until ${I.retireAge + 3} for the money to last · 1 M€ not reached by ${I.endAge}`);
    expect(milestoneHeadline(res, m, null)).toMatch(new RegExp(`^Money runs short before ${I.endAge}`));
  });
});

import { goalDkk } from '../src/engine';
import { goalName, makeView } from '../src/ui/format';
import { sanitizeInputs } from '../src/ui/schema';

describe('a net worth goal of your own', () => {
  const calm = { ...I, eqVol: 0, penVol: 0, homeVol: 0, rateVol: 0 };
  it('0 is 1 M€; any other amount is the goal, in DKK', () => {
    expect(goalDkk({ goal: 0, eurDkk: 7.46 })).toBe(7_460_000);
    expect(goalDkk({ goal: 3_000_000, eurDkk: 7.46 })).toBe(3_000_000);
    expect(sanitizeInputs({}).goal).toBe(0); // older saved plans: 1 M€ as before
  });
  it('the milestone is the first year-end at or above the goal; a lower goal comes no later', () => {
    const res = run({ ...calm, goal: 2_000_000 });
    const age = milestones(res, false).millionEur!;
    const row = res.years.find(r => r.age === age)!, before = res.years.find(r => r.age === age - 1);
    expect(row.netWorth).toBeGreaterThanOrEqual(2_000_000);
    if (before) expect(before.netWorth).toBeLessThan(2_000_000);
    expect(age).toBeLessThanOrEqual(milestones(run(calm), false).millionEur!);
  });
  it('the chance by an age: all runs or none without market swings, by whether the plan makes it', () => {
    const age = milestones(run(calm), false).millionEur!;
    expect(monteCarlo({ ...calm, goalAge: age }, 20, 1).pGoal.nominal).toBe(1);
    expect(monteCarlo({ ...calm, goalAge: age - 1 }, 20, 1).pGoal.nominal).toBe(0);
    // without an age: the chance of reaching it at all
    expect(monteCarlo(calm, 20, 1).pGoal.nominal).toBe(1);
  });
  it('a later deadline is never less likely', () => {
    const a = monteCarlo({ ...I, goalAge: 50 }, 200, 3).pGoal.nominal, b = monteCarlo({ ...I, goalAge: 60 }, 200, 3).pGoal.nominal;
    expect(b).toBeGreaterThanOrEqual(a);
  });
  it('names: "1 M€" unless set, else the amount; the KPI adds the chance by the age', () => {
    const v = makeView('DKK', true, 7.46);
    expect(goalName({ goal: 0 }, v)).toBe('1 M€');
    expect(goalName({ goal: 5_000_000 }, v)).toBe('5 M kr');
    expect(goalName({ goal: 7_460_000 * 0.75 }, makeView('EUR', true, 7.46))).toBe('750 k €');
    const ms = { millionEur: 58 } as Parameters<typeof millionKpi>[0];
    const s = { million: { nominal: [52, 58, null], real: [55, 60, null] }, pGoal: { nominal: 0.734, real: 0.61 } } as unknown as McSummary;
    expect(millionKpi(ms, s, false, false, 90, { name: '5 M kr', age: 60 })[1]).toBe('Net worth reaches 5 M kr; 52 in good markets, after 90 in bad; 73% chance by 60');
    expect(millionKpi(ms, s, true, false, 90, { name: '5 M kr', age: 60 })[1]).toBe('Net worth reaches 5 M kr; goal: by 60');
  });
});
