// Work periods: breaks and job changes. Expected values are computed by hand from the rules in
// src/engine/types.ts (CareerStep): raises land on 1 January; a break stops the salary; afterwards
// 'continue' resumes on the path as if you had kept working, 'last' resumes at the salary of the
// day the break started; a job change takes the path's salary ('continue') or a set amount in
// today's money ('set'), then its own growth and pension rates.
import { describe, expect, it } from 'vitest';
import { CAREER_DEFAULTS, DEFAULTS, careerSegments, dayOf, planEnd, run, type CareerStep, type Inputs } from '../src/engine';

const S0 = 600_000;
const base = (career: Partial<CareerStep>[] = [], over: Partial<Inputs> = {}): Inputs => ({
  ...DEFAULTS, homes: [], startDate: '2027-01-01', birthDate: '1997-01-01', retireAge: 65, endAge: 90,
  salary: S0, salaryGrowth: 0.03, pensionOwn: 0.04, pensionEmployer: 0.08, inflation: 0,
  career: career.map(c => ({ ...CAREER_DEFAULTS, ...c })), ...over,
});
const sal = (I: Inputs) => { const r = run(I); return (y: number) => r.years.find(x => x.year === y)!.salary; };

describe('career: breaks', () => {
  it('no steps: one segment, salary as before', () => {
    const I = base();
    expect(careerSegments(I, planEnd(I)).length).toBe(1);
    expect(sal(I)(2030)).toBeCloseTo(S0 * 1.03 ** 3, 6);
  });

  it('a year-long break pays nothing; "continue" resumes as if you had kept working', () => {
    const s = sal(base([{ kind: 'break', from: '2030-01-01', to: '2031-01-01', after: 'continue' }]));
    expect(s(2029)).toBeCloseTo(S0 * 1.03 ** 2, 6);
    expect(s(2030)).toBe(0);
    expect(s(2031)).toBeCloseTo(S0 * 1.03 ** 4, 6);
  });

  it('"last" resumes at the salary of the day the break started, then raises go on', () => {
    const s = sal(base([{ kind: 'break', from: '2030-01-01', to: '2031-01-01', after: 'last' }]));
    expect(s(2030)).toBe(0);
    expect(s(2031)).toBeCloseTo(S0 * 1.03 ** 3, 6);
    expect(s(2032)).toBeCloseTo(S0 * 1.03 ** 4, 6);
  });

  it('a half-year break halves that year\'s salary', () => {
    const s = sal(base([{ kind: 'break', from: '2030-07-01', to: '2031-01-01' }]));
    expect(s(2030)).toBeCloseTo(S0 * 1.03 ** 3 / 2, 6);
  });

  it('no pension contributions and no monthly investing during a break', () => {
    const r = run(base([{ kind: 'break', from: '2030-01-01', to: '2031-01-01' }], { sweep: false }));
    const y = r.years.find(x => x.year === 2030)!;
    expect(y.pensionContrib).toBe(0);
    expect(y.invested).toBe(0);
    expect(r.years.find(x => x.year === 2031)!.invested).toBeGreaterThan(0);
  });

  it('overlapping breaks merge into one; the later end wins', () => {
    const s = sal(base([
      { kind: 'break', from: '2030-01-01', to: '2031-01-01' },
      { kind: 'break', from: '2030-07-01', to: '2032-01-01' },
    ]));
    expect(s(2031)).toBe(0);
    expect(s(2032)).toBeCloseTo(S0 * 1.03 ** 5, 6);
  });

  it('a break that began before today stops the salary from today', () => {
    const I = base([{ kind: 'break', from: '2026-06-01', to: '2027-07-01' }]);
    expect(sal(I)(2027)).toBeCloseTo(S0 / 2, 6);
  });
});

describe('career: job changes', () => {
  it('"continue" keeps the salary on the day, then the new job\'s growth and pension', () => {
    const r = run(base([{ kind: 'job', from: '2029-07-01', salaryFrom: 'continue', growth: 0.1, pensionOwn: 0.1, pensionEmployer: 0 }]));
    const y29 = r.years.find(x => x.year === 2029)!, y30 = r.years.find(x => x.year === 2030)!;
    const s29 = S0 * 1.03 ** 2;
    expect(y29.salary).toBeCloseTo(s29, 6);
    // pension: first half 4% + 8%, second half 10% + 0%
    expect(y29.pensionContrib).toBeCloseTo(s29 / 2 * 0.12 + s29 / 2 * 0.1, 6);
    expect(y30.salary).toBeCloseTo(s29 * 1.1, 6);
  });

  it('"set" starts at an amount in today\'s money, grown by inflation to the start', () => {
    const r = run(base([{ kind: 'job', from: '2029-01-01', salaryFrom: 'set', salary: 500_000, growth: 0.05 }], { inflation: 0.02 }));
    const s = (y: number) => r.years.find(x => x.year === y)!.salary;
    expect(s(2029)).toBeCloseTo(500_000 * 1.02 ** 2, 6);
    expect(s(2030)).toBeCloseTo(500_000 * 1.02 ** 2 * 1.05, 6);
  });

  it('after a break, a new job continues from the salary you would have reached', () => {
    // the requested case: job A, two years off, job B starting from A's projected salary
    const s = sal(base([
      { kind: 'break', from: '2030-01-01', to: '2032-01-01' },
      { kind: 'job', from: '2032-01-01', salaryFrom: 'continue', growth: 0.05 },
    ]));
    expect(s(2031)).toBe(0);
    expect(s(2032)).toBeCloseTo(S0 * 1.03 ** 5, 6);
    expect(s(2033)).toBeCloseTo(S0 * 1.03 ** 5 * 1.05, 6);
  });

  it('a job that starts during a break ends the break that day', () => {
    const s = sal(base([
      { kind: 'break', from: '2030-01-01', to: '2033-01-01' },
      { kind: 'job', from: '2031-01-01', salaryFrom: 'set', salary: 400_000, growth: 0 },
    ]));
    expect(s(2030)).toBe(0);
    expect(s(2031)).toBeCloseTo(400_000, 6);
    expect(s(2033)).toBeCloseTo(400_000, 6);
  });

  it('nothing is paid after retirement, whatever the steps say', () => {
    const r = run(base([{ kind: 'job', from: '2070-01-01', salaryFrom: 'set', salary: 1e6 }]));
    expect(r.years.find(x => x.year === 2070)!.salary).toBe(0);
    expect(r.events.some(e => e.kind === 'job')).toBe(false);
  });

  it('ignores a job dated before today and a break over before today', () => {
    const I = base([
      { kind: 'job', from: '2026-01-01', salaryFrom: 'set', salary: 1 },
      { kind: 'break', from: '2025-01-01', to: '2026-01-01' },
    ]);
    expect(careerSegments(I, planEnd(I)).length).toBe(1);
    expect(sal(I)(2027)).toBeCloseTo(S0, 6);
  });
});

describe('career: events and segments', () => {
  it('lists breaks and job changes as dated events, in date order', () => {
    const r = run(base([
      { kind: 'job', name: 'New job', from: '2034-03-01', salaryFrom: 'continue' },
      { kind: 'break', name: 'Sabbatical', from: '2030-01-01', to: '2031-01-01' },
    ]));
    const ev = r.events.filter(e => e.kind === 'break' || e.kind === 'job');
    expect(ev.map(e => [e.kind, e.name, e.date, e.age])).toEqual([
      ['break', 'Sabbatical', '2030-01-01', 33],
      ['job', 'New job', '2034-03-01', 37],
    ]);
    const dates = r.events.map(e => e.date);
    expect([...dates].sort()).toEqual(dates);
  });

  it('segments cover the plan without gaps', () => {
    const I = base([{ kind: 'break', from: '2030-03-15', to: '2030-09-01' }, { kind: 'job', from: '2033-01-01', salaryFrom: 'continue' }]);
    const sg = careerSegments(I, planEnd(I));
    expect(sg.map(s => s.paid)).toEqual([true, false, true, true]);
    expect(sg[0].from).toBe(dayOf('2027-01-01'));
    for (let k = 1; k < sg.length; k++) expect(sg[k].from).toBe(sg[k - 1].to);
    expect(sg.at(-1)!.to).toBe(Infinity);
  });
});
