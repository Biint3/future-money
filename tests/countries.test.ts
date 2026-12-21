// Living in more than one country. Rules from src/engine/simulate.ts: income is taxed by the country
// you lived in when you earned it (each part as if it ran all year, cut to its months); investments
// by the country you live in at the year's end; homes by the country they are in. Leaving a country
// closes its tax-advantaged account into the investment account.
import { describe, expect, it } from 'vitest';
import { CAREER_DEFAULTS, DEFAULTS, HOME_DEFAULTS, dayOf, getTaxSystem, planEnd, residence, run, type CareerStep, type Inputs } from '../src/engine';

const S0 = 600_000;
const base = (career: Partial<CareerStep>[] = [], over: Partial<Inputs> = {}): Inputs => ({
  ...DEFAULTS, homes: [], startDate: '2027-01-01', birthDate: '1997-01-01', retireAge: 65, endAge: 90,
  salary: S0, salaryGrowth: 0, pensionOwn: 0.04, pensionEmployer: 0.08, inflation: 0, thresholdIndex: 0,
  cash: 0, ask: 0, depot: 0, pension: 0, invest: 0, sweep: false, cashRate: 0, living: 0, yearly: 0, rent: 0,
  taxSystem: 'dk', flatIncome: 0.3, flatGains: 0.2,
  career: career.map(c => ({ ...CAREER_DEFAULTS, kind: 'move', ...c })), ...over,
});
const yr = (I: Inputs, y: number) => run(I).years.find(r => r.year === y)!;
const dkTax = (I: Inputs, k = 1) => {
  const T = getTaxSystem(I, 'dk');
  const sal = S0 * (1 - I.pensionOwn);
  return T.incomeTax({ salary: sal, pensionContrib: S0 * (I.pensionOwn + I.pensionEmployer), pensionPay: 0, statePension: 0, nki: 0, capGain: 0, rentalIncome: 0, kommune: I.kommune, kirke: I.kirke, f: 1, year: 2029 }).total * k;
};

describe('residence', () => {
  it('starts in the country of today and follows moves in date order', () => {
    const I = base([{ from: '2035-01-01', country: 'dk' }, { from: '2030-01-01', country: 'flat' }]);
    expect(residence(I, planEnd(I)).map(r => r.id)).toEqual(['dk', 'flat', 'dk']);
  });
  it('a job abroad moves you on its start date; a move to where you already live changes nothing', () => {
    const I = base([{ kind: 'job', from: '2031-03-01', country: 'flat', salaryFrom: 'continue' }, { from: '2033-01-01', country: 'flat' }]);
    const R = residence(I, planEnd(I));
    expect(R.map(r => [r.id, r.from])).toEqual([['dk', dayOf('2027-01-01')], ['flat', dayOf('2031-03-01')]]);
  });
  it('ignores a move before today or without a country', () => {
    const I = base([{ from: '2020-01-01', country: 'flat' }, { from: '2030-01-01', country: '' }]);
    expect(residence(I, planEnd(I)).length).toBe(1);
  });
});

describe('taxes after a move', () => {
  it('a whole year abroad is taxed by that country\'s rules', () => {
    const I = base([{ from: '2030-01-01', country: 'flat' }]);
    expect(yr(I, 2029).incomeTax).toBeCloseTo(dkTax(I), 4);
    // no pension plan there by default: the employer's 8% is paid as salary, nothing goes into a pension
    expect(yr(I, 2030).incomeTax).toBeCloseTo(0.3 * S0 * 1.08, 4);
    // with a company pension plan there: own 4% out of the salary, the employer's 8% into the plan
    expect(yr({ ...I, abroadPension: 'local' }, 2030).incomeTax).toBeCloseTo(0.3 * S0 * 0.96, 4);
    expect(yr(I, 2030).country).toBe('flat');
  });
  it('a year split by a move: each country taxes its months', () => {
    const I = base([{ from: '2030-07-01', country: 'flat' }]);
    expect(yr(I, 2030).incomeTax).toBeCloseTo(dkTax(I, 0.5) + 0.3 * S0 * 1.08 / 2, 4);
  });
  it('the move is a dated event', () => {
    const e = run(base([{ from: '2030-07-01', country: 'flat' }])).events.find(x => x.kind === 'move')!;
    expect([e.date, e.name]).toEqual(['2030-07-01', 'Other country']);
  });
});

describe('accounts and homes after a move', () => {
  it('leaving Denmark closes the ASK into the investment account, after its tax on the year\'s gain', () => {
    const I = base([{ from: '2030-01-01', country: 'flat' }], { ask: 100_000, eqReturn: 0.07, eqVol: 0 });
    const r = run(I);
    const y29 = r.years.find(x => x.year === 2029)!, y30 = r.years.find(x => x.year === 2030)!;
    expect(y29.ask).toBeGreaterThan(100_000);
    expect(y30.ask).toBe(0);
    // moved on 1 January: no gain yet that year, so no ASK tax; then a year of growth in the investment account
    expect(y30.askTax).toBeCloseTo(0, 6);
    expect(y30.depot).toBeGreaterThan(y29.ask);
  });
  it('a home pays the property taxes of the country it is in, wherever you live', () => {
    const home = { ...HOME_DEFAULTS, country: 'flat' as const, ownedNow: true, price: 2_000_000, mortgageDebt: 0, bankDebt: 0, appreciation: 0 };
    expect(yr(base([], { homes: [home] }), 2028).propTax).toBeCloseTo(0.005 * 2_000_000, 4);
  });
});
