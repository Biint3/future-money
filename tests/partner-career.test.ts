// The partner's breaks and job changes: their salary path and pension contributions follow their own work segments,
// built like yours (careerSegments on the partner's job), and stop at their retirement age.
import { describe, expect, it } from 'vitest';
import { DEFAULTS, careerSegments, dayOf, partnerWork, planEnd, run, type CareerStep, type Inputs } from '../src/engine';
import { sanitizeInputs } from '../src/ui/schema';
import { applyScenario, changeCount, diffInputs } from '../src/ui/scenarios';

const base = (over: Partial<Inputs> = {}): Inputs => ({
  ...DEFAULTS, homes: [], career: [], partnerCareer: [], children: [], startDate: '2027-01-01', birthDate: '1990-01-01', retireAge: 65, endAge: 90,
  salary: 500_000, salaryGrowth: 0, inflation: 0, thresholdIndex: 0, cashRate: 0, taxSystem: 'dk', penReturn: 0, penVol: 0,
  partner: true, partnerBirth: '1992-01-01', partnerSalary: 400_000, partnerGrowth: 0, partnerPensionOwn: 0, partnerPensionEmployer: 0.1,
  partnerRetireAge: 65, partnerPension: 0, partnerStatePension: 0, married: false,
  partnerFrom: '2000-01-01', partnerLiving: 0, partnerYearly: 0, rentTogether: 9000, partnerSavings: 0, ...over,
});
const step = (s: Partial<CareerStep>): CareerStep => ({
  kind: 'break', name: 'Leave', from: '2028-01-01', to: '2029-01-01', after: 'continue', salaryFrom: 'continue',
  salary: 0, growth: 0, pensionOwn: 0, pensionEmployer: 0, country: '', ...s,
});
const yr = (I: Inputs, y: number) => run(I).years.find(r => r.year === y)!;

describe("partner's breaks and job changes", () => {
  it('no steps: the same salary path as before (today\'s job, raises on 1 January)', () => {
    const I = base({ partnerGrowth: 0.03 });
    expect(yr(I, 2027).partnerSalary).toBeCloseTo(400_000, 4);
    expect(yr(I, 2029).partnerSalary).toBeCloseTo(400_000 * 1.03 ** 2, 4);
  });

  it('a break of the calendar year 2028: no salary that year, back on the same salary in 2029', () => {
    const I = base({ partnerCareer: [step({})] });
    expect(yr(I, 2027).partnerSalary).toBeCloseTo(400_000, 4);
    expect(yr(I, 2028).partnerSalary).toBe(0);
    expect(yr(I, 2029).partnerSalary).toBeCloseTo(400_000, 4);
    // the household pension grows by yours, 500.000 × 12 % less 8 % AM-bidrag = 55.200 kr, every year, and by
    // the partner's 40.000 kr less 8 % = 36.800 kr only in years they work
    const p = (y: number) => yr(I, y).pension;
    expect(p(2028) - p(2027)).toBeCloseTo(55_200, 2);
    expect(p(2029) - p(2028)).toBeCloseTo(55_200 + 36_800, 2);
  });

  it('half a year off (1 July to 1 January): half the salary that year', () => {
    const I = base({ partnerCareer: [step({ from: '2028-07-01', to: '2029-01-01' })] });
    // July to December is 184 of 366 days; flows are prorated by days within each month, so by whole months here
    expect(yr(I, 2028).partnerSalary).toBeCloseTo(200_000, 4);
  });

  it('back "as before the break": the raises missed during it are not caught up', () => {
    const I = base({ partnerGrowth: 0.05, partnerCareer: [step({ after: 'last' })] });
    // 2027: 400.000; break 2028; back in 2029 on the 2028 path value (400.000 × 1,05), then raises again
    expect(yr(I, 2029).partnerSalary).toBeCloseTo(420_000, 4);
    expect(yr(I, 2030).partnerSalary).toBeCloseTo(441_000, 4);
    const cont = base({ partnerGrowth: 0.05, partnerCareer: [step({})] });
    expect(yr(cont, 2029).partnerSalary).toBeCloseTo(400_000 * 1.05 ** 2, 4);
  });

  it('a job change with a new salary, raise and pension from 1 January 2028', () => {
    const I = base({ partnerCareer: [step({ kind: 'job', name: 'New job', salaryFrom: 'set', salary: 600_000, growth: 0.02, pensionEmployer: 0.05 })] });
    expect(yr(I, 2027).partnerSalary).toBeCloseTo(400_000, 4);
    expect(yr(I, 2028).partnerSalary).toBeCloseTo(600_000, 4);
    expect(yr(I, 2029).partnerSalary).toBeCloseTo(612_000, 4);
    // theirs: employer pension 5 % of 600.000 = 30.000, less 8 % AM-bidrag = 27.600 kr; yours 55.200 kr as above
    expect(yr(I, 2028).pension - yr(I, 2027).pension).toBeCloseTo(55_200 + 27_600, 2);
  });

  it('their salary stops at their retirement age, whatever job they hold', () => {
    const I = base({ partnerBirth: '1965-01-01', partnerRetireAge: 65, partnerCareer: [step({ kind: 'job', name: 'New job', from: '2028-01-01', salaryFrom: 'set', salary: 600_000 })] });
    expect(yr(I, 2029).partnerSalary).toBeCloseTo(600_000, 4);
    expect(yr(I, 2030).partnerSalary).toBe(0); // 65 on 1 January 2030
  });

  it('a step with a country (a move) is not used: the household lives where you do', () => {
    const I = base({ partnerCareer: [step({ kind: 'move', country: 'es', from: '2028-01-01' })] });
    expect(yr(I, 2028).partnerSalary).toBeCloseTo(400_000, 4);
    expect(yr(I, 2028).country).toBe('dk');
    const W = partnerWork(I);
    expect(careerSegments(W, planEnd(W))).toHaveLength(1);
  });

  it('events: a break and a job change of the partner on the timeline, none after they retire', () => {
    const I = base({ partnerCareer: [step({}), step({ kind: 'job', name: 'Lab', from: '2030-03-01' }), step({ kind: 'job', name: 'Late', from: '2060-01-01' })] });
    const ev = run(I).events.filter(e => e.kind === 'pbreak' || e.kind === 'pjob');
    expect(ev.map(e => [e.kind, e.name, e.date])).toEqual([['pbreak', 'Leave', '2028-01-01'], ['pjob', 'Lab', '2030-03-01']]);
  });

  it('your own steps are untouched by the partner\'s', () => {
    const I = base({ partnerCareer: [step({})] });
    expect(yr(I, 2028).salary - yr(I, 2028).partnerSalary).toBeCloseTo(500_000, 4);
    expect(dayOf(I.startDate)).toBeLessThan(dayOf('2028-01-01'));
  });

  it('saved inputs: older plans get no steps; moves and countries are dropped', () => {
    const { partnerCareer: _, ...old } = base();
    expect(sanitizeInputs(old).partnerCareer).toEqual([]);
    const I = sanitizeInputs({ ...base(), partnerCareer: [step({}), step({ kind: 'move', country: 'es' }), step({ kind: 'job', name: 'Abroad', country: 'ch' })] });
    expect(I.partnerCareer.map(c => [c.kind, c.country])).toEqual([['break', ''], ['job', '']]);
    expect(I.partnerCareer.every(c => /^p\d+$/.test(c.id ?? ''))).toBe(true);
  });

  it('scenarios: a partner\'s step added or edited is a change of the scenario, by id', () => {
    const B = base({ partnerCareer: [{ ...step({}), id: 'p1' }] });
    const edited = { ...B, partnerCareer: [{ ...B.partnerCareer[0], to: '2030-01-01' }, { ...step({ kind: 'job', name: 'Lab' }), id: 'p2' }] };
    const ch = diffInputs(B, edited);
    expect(ch.partnerCareer).toEqual({ edit: { p1: { to: '2030-01-01' } }, add: [edited.partnerCareer[1]] });
    const s = { id: 's1', name: 'x', changes: ch };
    expect(applyScenario(B, s).partnerCareer).toEqual(edited.partnerCareer);
    expect(changeCount(B, s)).toBe(2);
    expect(diffInputs(B, { ...B, partnerCareer: [] }).partnerCareer).toEqual({ remove: ['p1'] });
  });
});
