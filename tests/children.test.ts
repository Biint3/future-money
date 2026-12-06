// Children: costs from birth to 18 and, living in Denmark, the børne- og ungeydelse (2026 rates,
// docs/RATES.md): 21.480 kr a year at 0–2, 16.992 at 3–6, 13.368 at 7–17, cut by 2 % of income
// above 961.100 kr. Expected values are computed by hand from those rules.
import { describe, expect, it } from 'vitest';
import { DEFAULTS, run, type Inputs } from '../src/engine';

const base = (children: string[], over: Partial<Inputs> = {}): Inputs => ({
  ...DEFAULTS, homes: [], career: [], startDate: '2027-01-01', birthDate: '1990-01-01', retireAge: 65, endAge: 80,
  salary: 500_000, salaryGrowth: 0, pensionOwn: 0.04, pensionEmployer: 0.08, inflation: 0, thresholdIndex: 0,
  taxSystem: 'dk', children, childCost: 3_000, childBenefit: 'full', ...over,
});
const y2027 = (I: Inputs) => run(I).years.find(r => r.year === 2027)!;

describe('children', () => {
  it('a newborn: 3.000 kr a month in costs and the full benefit for age 0–2', () => {
    const r = y2027(base(['2027-01-01']));
    expect(r.childCost).toBeCloseTo(36_000, 6);
    expect(r.childBenefit).toBeCloseTo(21_480, 6);
    // the costs are part of living costs
    expect(r.living - y2027(base([])).living).toBeCloseTo(36_000, 6);
  });

  it('changes band on the birthday: half the year at 0–2, half at 3–6', () => {
    expect(y2027(base(['2024-07-01'])).childBenefit).toBeCloseTo(21_480 / 2 + 16_992 / 2, 6);
  });

  it('stops at 18', () => {
    const r = y2027(base(['2009-07-01']));
    expect(r.childCost).toBeCloseTo(18_000, 6);
    expect(r.childBenefit).toBeCloseTo(13_368 / 2, 6);
    expect(run(base(['2009-07-01'])).years.find(x => x.year === 2028)!.childCost).toBe(0);
  });

  it('a planned child counts from its date of birth', () => {
    const r = y2027(base(['2027-10-01']));
    expect(r.childCost).toBeCloseTo(9_000, 6);
    expect(r.childBenefit).toBeCloseTo(21_480 / 4, 6);
  });

  it('half the benefit when shared, none when switched off or living outside Denmark', () => {
    expect(y2027(base(['2027-01-01'], { childBenefit: 'half' })).childBenefit).toBeCloseTo(10_740, 6);
    expect(y2027(base(['2027-01-01'], { childBenefit: 'none' })).childBenefit).toBe(0);
    const abroad = y2027(base(['2027-01-01'], { taxSystem: 'flat' }));
    expect(abroad.childBenefit).toBe(0);
    expect(abroad.childCost).toBeCloseTo(36_000, 6);
  });

  it('is cut by 2 % of income above 961.100 kr', () => {
    // 1.100.000 salary + 8 % employer pension = 1.188.000; 2 % of 226.900 above the limit = 4.538
    expect(y2027(base(['2027-01-01'], { salary: 1_100_000 })).childBenefit).toBeCloseTo(21_480 - 4_538, 6);
  });

  it('costs are not scaled down in retirement', () => {
    const r = y2027(base(['2027-01-01'], { birthDate: '1960-01-01', retireAge: 60 }));
    const none = y2027(base([], { birthDate: '1960-01-01', retireAge: 60 }));
    expect(r.living - none.living).toBeCloseTo(36_000, 6);
  });
});
