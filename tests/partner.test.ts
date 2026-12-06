// A partner in the household: their own salary, pension and income tax; spending and savings shared.
// Married in Denmark: the aktieindkomst threshold is doubled (2 × 79.400 kr in 2026) and each spouse has an ASK.
import { describe, expect, it } from 'vitest';
import { DEFAULTS, run, type Inputs } from '../src/engine';
import { DK } from '../src/engine/tax/dk';
import { DK_2026 as R } from '../src/engine/tax/dk/rates-2026';

const base = (over: Partial<Inputs> = {}): Inputs => ({
  ...DEFAULTS, homes: [], career: [], children: [], startDate: '2027-01-01', birthDate: '1990-01-01', retireAge: 65, endAge: 90,
  salary: 500_000, salaryGrowth: 0, inflation: 0, thresholdIndex: 0, cashRate: 0, taxSystem: 'dk',
  partner: false, partnerBirth: '1992-01-01', partnerSalary: 0, partnerGrowth: 0, partnerPensionOwn: 0, partnerPensionEmployer: 0,
  partnerRetireAge: 65, partnerPension: 0, partnerStatePension: 0, married: false, ...over,
});
const yr = (I: Inputs, y: number) => run(I).years.find(r => r.year === y)!;

describe('partner', () => {
  it('a partner with no income or savings changes nothing', () => {
    const a = run(base()), b = run(base({ partner: true }));
    expect(b.years.at(-1)!.netWorth).toBeCloseTo(a.years.at(-1)!.netWorth, 4);
  });

  it("the partner's salary is taxed on its own, by the same rules", () => {
    const I = base({ partner: true, partnerSalary: 400_000 });
    const r = yr(I, 2027), solo = yr(base(), 2027);
    const own = DK.incomeTax({ salary: 400_000, pensionContrib: 0, pensionPay: 0, statePension: 0, nki: 0, kommune: I.kommune, kirke: I.kirke, f: 1 }).total;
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

  it('married in Denmark: the share income threshold is doubled', () => {
    // 2.000.000 kr in the investment account at 10 % a year, taxed each year (lager): a 200.000 kr gain in 2027
    const I = base({ partner: true, depot: 2_000_000, cash: 1_000_000, ask: 0, invest: 0, sweep: false, eqReturn: 0.1, eqVol: 0, depotMode: 'lager' });
    const gain = 200_000;
    const single = R.aktiePct1 * R.aktieGr + R.aktiePct2 * (gain - R.aktieGr);
    const joint = R.aktiePct1 * 2 * R.aktieGr + R.aktiePct2 * (gain - 2 * R.aktieGr);
    expect(yr(I, 2027).shareTax).toBeCloseTo(single, 0);
    expect(yr({ ...I, married: true }, 2027).shareTax).toBeCloseTo(joint, 0);
  });
});
