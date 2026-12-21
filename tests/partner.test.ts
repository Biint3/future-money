// A partner in the household: their own salary, pension and income tax; spending and savings shared.
// Married in Denmark: the aktieindkomst threshold is doubled (2 × 79.400 kr in 2026) and each spouse has an ASK.
import { describe, expect, it } from 'vitest';
import { DEFAULTS, run, type Inputs } from '../src/engine';
import { DK } from '../src/engine/tax/dk';
import { DK_2027 as R } from '../src/engine/tax/dk/rates-2027';

const base = (over: Partial<Inputs> = {}): Inputs => ({
  ...DEFAULTS, homes: [], career: [], children: [], startDate: '2027-01-01', birthDate: '1990-01-01', retireAge: 65, endAge: 90,
  salary: 500_000, salaryGrowth: 0, inflation: 0, thresholdIndex: 0, cashRate: 0, taxSystem: 'dk',
  partner: false, partnerBirth: '1992-01-01', partnerSalary: 0, partnerGrowth: 0, partnerPensionOwn: 0, partnerPensionEmployer: 0,
  partnerRetireAge: 65, partnerPension: 0, partnerStatePension: 0, married: false,
  partnerFrom: '2000-01-01', partnerLiving: 0, partnerYearly: 0, rentTogether: 9000, partnerSavings: 0, ...over,
});
const yr = (I: Inputs, y: number) => run(I).years.find(r => r.year === y)!;

describe('partner', () => {
  it('a partner with no income, costs or savings changes nothing (nothing invested, so the second ASK is unused)', () => {
    const o = { invest: 0, sweep: false, ask: 0 };
    const a = run(base(o)), b = run(base({ ...o, partner: true }));
    expect(b.years.at(-1)!.netWorth).toBeCloseTo(a.years.at(-1)!.netWorth, 4);
  });

  it("the partner's salary is taxed on its own, by the same rules", () => {
    const I = base({ partner: true, partnerSalary: 400_000 });
    const r = yr(I, 2027), solo = yr(base(), 2027);
    const own = DK.incomeTax({ salary: 400_000, pensionContrib: 0, pensionPay: 0, statePension: 0, nki: 0, kommune: I.kommune, kirke: I.kirke, f: 1, year: 2027 }).total;
    expect(r.partnerSalary).toBeCloseTo(400_000, 6);
    expect(r.partnerTax).toBeCloseTo(own, 4);
    expect(r.incomeTax - solo.incomeTax).toBeCloseTo(own, 4);
    expect(r.salary - solo.salary).toBeCloseTo(400_000, 6);
  });

  it("the partner's pension grows with their contributions and is part of the household pension", () => {
    const I = base({ partner: true, partnerSalary: 400_000, partnerPensionEmployer: 0.1, partnerPension: 100_000, penReturn: 0, penVol: 0 });
    // 40.000 kr a year less 8 % AM-bidrag = 36.800 kr, no returns
    expect(yr(I, 2027).pension - yr(base({ penReturn: 0 }), 2027).pension).toBeCloseTo(100_000 + 36_800, 2);
  });

  it("the partner's pension is paid out from their payout age, their state pension from theirs", () => {
    const I = base({ partner: true, partnerPension: 500_000, partnerStatePension: 7_000, payoutAge: 67, statePensionAge: 70, penReturn: 0 });
    const solo = base({ penReturn: 0 });
    const at = (y: number) => [yr(I, y).penPay - yr(solo, y).penPay, yr(I, y).statePen - yr(solo, y).statePen];
    expect(at(2058)).toEqual([0, 0]);                   // partner 66
    expect(at(2059)[0]).toBeGreaterThan(0);             // 67: payouts start
    expect(at(2061)[1]).toBe(0);                        // 69
    expect(at(2062)[1]).toBeCloseTo(84_000, 6);         // 70: 7.000 kr a month
  });

  it('Denmark: a couple holds the investments half each, so the share income threshold is in effect doubled, married or not', () => {
    // 2.000.000 kr in the investment account at 10 % a year, taxed each year (lager): a 200.000 kr gain in 2027
    const I = base({ partner: true, depot: 2_000_000, cash: 1_000_000, ask: 0, invest: 0, sweep: false, eqReturn: 0.1, eqVol: 0, depotLager: 1 });
    const gain = 200_000;
    const single = R.aktiePct1 * R.aktieGr + R.aktiePct2 * (gain - R.aktieGr);
    const couple = R.aktiePct1 * 2 * R.aktieGr + R.aktiePct2 * (gain - 2 * R.aktieGr); // 48.384 + 8.736 = 57.120
    expect(yr({ ...I, partner: false }, 2027).shareTax).toBeCloseTo(single, 0);
    expect(yr(I, 2027).shareTax).toBeCloseTo(couple, 0);
    expect(yr({ ...I, married: true }, 2027).shareTax).toBeCloseTo(couple, 0);
  });
});

describe('living together from a date', () => {
  // together from 1 July 2028: half of 2028 alone, half together; no inflation, no cash interest
  const T = (over: Partial<Inputs> = {}) => base({ partner: true, partnerFrom: '2028-07-01', invest: 0, sweep: false, ...over });

  it("the partner's own costs start the day you move in: 6 months of 5.000 kr in 2028, then 12 months and their yearly costs", () => {
    const I = T({ partnerLiving: 5_000, partnerYearly: 20_000 });
    expect(yr(I, 2027).partnerLiving).toBe(0);
    expect(yr(I, 2028).partnerLiving).toBeCloseTo(6 * 5_000 + 10_000, 6);
    expect(yr(I, 2029).partnerLiving).toBeCloseTo(12 * 5_000 + 20_000, 6);
    expect(yr(I, 2029).living - yr(T(), 2029).living).toBeCloseTo(80_000, 6);
  });

  it('the rent changes to the rent together: 6 × 9.000 + 6 × 12.000 kr in 2028', () => {
    const I = T({ rent: 9_000, rentTogether: 12_000 });
    expect(yr(I, 2027).rentPaid).toBeCloseTo(108_000, 6);
    expect(yr(I, 2028).rentPaid).toBeCloseTo(54_000 + 72_000, 6);
    expect(yr(I, 2029).rentPaid).toBeCloseTo(144_000, 6);
  });

  it('already living together: the rent together is not used, the rent is', () => {
    const I = base({ partner: true, partnerFrom: '2020-01-01', rent: 9_000, rentTogether: 12_000 });
    expect(yr(I, 2027).rentPaid).toBeCloseTo(108_000, 6);
  });

  it('the savings they bring join the cash that day', () => {
    const I = T({ partnerSavings: 100_000 });
    expect(yr(I, 2027).cash).toBeCloseTo(yr(T(), 2027).cash, 6);
    expect(yr(I, 2028).cash - yr(T(), 2028).cash).toBeCloseTo(100_000, 6);
    const now = base({ partner: true, partnerSavings: 100_000, invest: 0, sweep: false });
    expect(yr(now, 2027).cash - yr(base({ invest: 0, sweep: false }), 2027).cash).toBeCloseTo(100_000, 6);
  });

  it("their salary and its tax are the household's only from the day you move in", () => {
    const I = T({ partnerSalary: 400_000 });
    expect(yr(I, 2027).partnerSalary).toBe(0);
    expect(yr(I, 2027).partnerTax).toBe(0);
    expect(yr(I, 2028).partnerSalary).toBeCloseTo(200_000, 6);
    expect(yr(I, 2029).partnerSalary).toBeCloseTo(400_000, 6);
  });

  it('their pension grows from today but counts in the household from the day you move in', () => {
    const I = T({ partnerSalary: 400_000, partnerPensionEmployer: 0.1, partnerPension: 100_000, penReturn: 0, penVol: 0 });
    const solo = base({ penReturn: 0, invest: 0, sweep: false });
    expect(yr(I, 2027).pension).toBeCloseTo(yr(solo, 2027).pension, 6);
    // 2 years of 40.000 kr less 8 % AM-bidrag on top of the 100.000 kr
    expect(yr(I, 2028).pension - yr(solo, 2028).pension).toBeCloseTo(100_000 + 2 * 36_800, 2);
  });

  it('an event marks the day', () => {
    const e = run(T({ partnerSavings: 50_000 })).events.find(x => x.kind === 'together')!;
    expect(e.date).toBe('2028-07-01');
    expect(e.amounts?.savings).toBe(50_000);
  });
});

describe('plans saved before living together had a date', () => {
  it('a saved partner keeps the plan as it was: already together, no extra costs, the same rent', async () => {
    const { sanitizeInputs } = await import('../src/ui/schema');
    const I = sanitizeInputs({ partner: true, partnerBirth: '1992-01-01', living: 7_000, rent: 8_000, startDate: '2027-01-01' });
    expect(I.partnerLiving).toBe(0);
    expect(I.partnerYearly).toBe(0);
    expect(I.partnerSavings).toBe(0);
    expect(I.rentTogether).toBe(8_000);
    expect(I.partnerFrom <= I.startDate).toBe(true);
  });
});
