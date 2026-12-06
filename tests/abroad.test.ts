// Moving away from Denmark: which Danish rules follow you abroad. Checks computed by hand (docs/RATES.md).
import { describe, expect, it } from 'vitest';
import { CAREER_DEFAULTS, DEFAULTS, run, type Inputs } from '../src/engine';
import { DK_2026 as R } from '../src/engine/tax/dk/rates-2026';

const move = (from: string, country: 'es' | 'us' | 'ch' | 'flat' = 'es') => ({ ...CAREER_DEFAULTS, id: 'm', kind: 'move' as const, name: 'Move', from, to: from, country });
const base = (over: Partial<Inputs> = {}): Inputs => ({
  ...DEFAULTS, homes: [], career: [], children: [], startDate: '2027-01-01', birthDate: '1987-01-01', retireAge: 40, endAge: 90,
  payoutAge: 67, payoutYears: 10, statePension: 0, salary: 0, inflation: 0, thresholdIndex: 0, cashRate: 0, eqReturn: 0,
  eqVol: 0, penVol: 0, penReturn: 0.05, cash: 0, ask: 0, depot: 0, pension: 1_000_000, alderNow: 0, alderYearly: 0,
  pensionScheme: 'ordinary', ordinaryNow: 0, invest: 0, yearly: 0, sweep: false, taxSystem: 'dk', esRegion: 'madrid', ...over,
});
const year = (I: Inputs, y: number) => run(I).years.find(r => r.year === y)!;

describe('a Danish pension abroad', () => {
  it('PAL-skat on the return goes on in Spain unless you apply for the exemption', () => {
    // 1 M kr at 5 %: 50.000 kr return in 2027 (Denmark), 15,3 % PAL; in 2028 (Spain) on 1.042.350 kr
    const I = base({ career: [move('2028-01-01')], palExemptAbroad: false });
    const a = year(I, 2027), b = year(I, 2028);
    expect(b.country).toBe('es');
    expect(a.palTax).toBeCloseTo(50_000 * R.pal, 4);
    const after = 1_000_000 + 50_000 * (1 - R.pal);
    expect(b.palTax).toBeCloseTo(after * 0.05 * R.pal, 4);
    // exempt (form 07.058): no PAL from the move
    const c = year({ ...I, palExemptAbroad: true }, 2028);
    expect(c.palTax).toBe(0);
    expect(year({ ...I, palExemptAbroad: true }, 2027).palTax).toBeCloseTo(50_000 * R.pal, 4);
  });

  it('in Spain, Denmark taxes a ratepension too (no treaty) and Spain credits that tax up to its own average rate', () => {
    // 3 M kr ordinary, no return, paid over 10 years from 67 (1 January 2054): 300.000 kr a year. Denmark, limited
    // liability: 25% in place of kommuneskat and 12,01% bundskat above the 54.100 kr personfradrag = 91.007,59 kr.
    // Spain's tax on it is lower than that, so its credit wipes Spain's tax on the pension out entirely.
    const I = base({ pension: 3_000_000, penReturn: 0, career: [move('2030-01-01')] });
    const r = year(I, 2056);
    expect(r.country).toBe('es');
    expect(r.penPay).toBeCloseTo(300_000, 2);
    const dk = (300_000 - 54_100) * (0.25 + R.bund);
    expect(r.dkSourceTax).toBeCloseTo(dk, 2);
    expect(r.incomeTax).toBeCloseTo(dk, 2);
  });
  it('§ 53 A payouts in Spain: no Danish tax, Spain taxes them', () => {
    const I = base({ pension: 3_000_000, penReturn: 0, pensionScheme: '53a', career: [move('2030-01-01')] });
    const r = year(I, 2056);
    expect(r.dkSourceTax).toBe(0);
    expect(r.incomeTax).toBeGreaterThan(0);
  });

  it('Spain counts gains from what you paid, not from the values Denmark taxed (no step-up on arrival)', () => {
    // 10 M kr investment account at 10 % a year, lager-taxed in Denmark in 2027, then sold to live on in Spain from 2028.
    // Denmark taxed 2027's growth; Spain taxes it again when sold: 2028's sales carry a gain from the first sale on.
    const I = base({ career: [move('2028-01-01')], pension: 0, eqReturn: 0.1, depot: 10_000_000, depotMode: 'lager', living: 60_000, rent: 0, bufferMonths: 0, exitDefer: false, esRegion: 'other' });
    const r = run(I).years;
    expect(r[0].country).toBe('dk');
    expect(r[0].shareTax).toBeGreaterThan(0);
    // all of 2028's growth would be needed to pass the unused mínimo; the 2027 growth carried in is what is taxed
    expect(r[1].country).toBe('es');
    expect(r[1].shareTax).toBeGreaterThan(5_000);
  });
});


describe('state pensions by where you lived and worked', () => {
  it("folkepension: months lived in Denmark from 15 over 9/10 of the months to pension age", () => {
    // born 1987, 40 at the start (300 months in Denmark since 15), Spain from 50 (120 more), pension at 70:
    // 420 / (0,9 × 660) = 70,7% → 71%
    const I = base({ statePension: 10_000, statePensionAge: 70, career: [move('2037-01-01')] });
    expect(year(I, 2058).statePen).toBeCloseTo(120_000 * 0.71, 4);
    const ev = run(I).events.find(e => e.kind === 'state')!;
    expect(ev.amounts?.share).toBe(0.71);
    // five years abroad before today: 360 / 594 → 61%
    expect(year({ ...I, yearsAbroad: 5 }, 2058).statePen).toBeCloseTo(120_000 * 0.61, 4);
    // staying in Denmark: the full amount
    expect(year({ ...I, career: [] }, 2058).statePen).toBeCloseTo(120_000, 4);
  });

  it("Spain's pension: ten years worked there, Danish years counted and paid pro rata", () => {
    // 300.000 kr a year (25.000 a month, between Spain's minimum and maximum bases) from the move at 50 to 60.
    // Months in Denmark: 300 from 15 to 40, 120 in the plan; with Spain's 120 that is 540 ≥ 462, so the claim is at 65 (1 January 2052, k = 12: the best 324 of the last 348 months over 378).
    // Window 2023–2051: 168 Danish months (nearest Spanish base, 25.000), 120 Spanish, then 60 months retired:
    // 48 at the minimum base, 12 at half. Best 324: 288 × 25.000 + 36 × minimum. 540 months: 100%.
    const I = base({ salary: 300_000, salaryGrowth: 0, retireAge: 60, statePension: 0, abroadPension: 'local', career: [move('2037-01-01')] });
    const minB = 1424.40 * I.eurDkk;
    const br = (288 * 25_000 + 36 * minB) / 378;
    const monthly = br * 120 / 540;
    const ev = run(I).events.find(e => e.kind === 'esPension')!;
    expect(ev.date).toBe('2052-01-01');
    expect(ev.amounts?.monthly).toBeCloseTo(monthly, 4);
    expect(year(I, 2053).statePen).toBeCloseTo(monthly * 14, 4);
  });
});

describe('taking the § 53 A pension out before moving', () => {
  it('pays it out tax-free on leaving, into the investment account at its value; no payouts later', () => {
    // 1 M kr under § 53 A at 5%: 1.050.000 kr on 1 January 2028, the day of the move (2027's return taxed as capital income)
    const I = base({ pensionScheme: '53a', career: [move('2028-01-01')], take53: 'move', depot: 2_000_000, eqReturn: 0 });
    const r = run(I), ev = r.events.find(e => e.kind === 'move')!;
    expect(ev.amounts?.took53).toBeCloseTo(1_050_000, 2);
    const y = r.years.find(x => x.year === 2028)!;
    expect(y.pension).toBeCloseTo(0, 6);
    // the investment account at the start of 2028 plus the pension, less what was sold that year (no returns)
    const before = r.years.find(x => x.year === 2027)!.depot;
    expect(y.depot + y.withdrawn).toBeCloseTo(before + 1_050_000, 0);
    expect(r.years.find(x => x.year === 2055)!.penPay).toBe(0);
    // without the option, the pension stays and pays out from 67
    const k = run({ ...I, take53: 'payout' });
    expect(k.years.find(x => x.year === 2028)!.pension).toBeGreaterThan(1_050_000);
    expect(k.years.find(x => x.year === 2055)!.penPay).toBeGreaterThan(0);
  });
});

describe('taking the § 53 A pension out on a date', () => {
  it('in Denmark: tax-free, into the investment account', () => {
    // 1 M kr at 5%: 1.050.000 kr on 1 January 2028
    const I = base({ pensionScheme: '53a', take53: 'date', take53Date: '2028-01-01', depot: 2_000_000, eqReturn: 0 });
    const r = run(I), e = r.events.find(x => x.kind === 'take53')!;
    expect(e.amounts?.took).toBeCloseTo(1_050_000, 2);
    expect(e.amounts?.abroad).toBe(0);
    const y = r.years.find(x => x.year === 2028)!;
    expect(y.pension).toBeCloseTo(0, 6);
    // no income tax on it: none in a year with no other income (the payout would push it well above the personfradrag)
    expect(y.incomeTax).toBe(0);
  });
  it('living in Spain: Spain taxes it as income that year', () => {
    const I = base({ pensionScheme: '53a', career: [move('2028-01-01')], take53: 'date', take53Date: '2030-06-01', depot: 2_000_000, eqReturn: 0 });
    const r = run(I), e = r.events.find(x => x.kind === 'take53')!;
    expect(e.amounts?.abroad).toBe(1);
    const with2030 = r.years.find(x => x.year === 2030)!, without = run({ ...I, take53: 'payout' }).years.find(x => x.year === 2030)!;
    expect(with2030.incomeTax).toBeGreaterThan(without.incomeTax + 0.3 * e.amounts!.took);
    expect(with2030.dkSourceTax).toBe(0); // outside Denmark's limited tax liability
  });
});

describe('saved plans', () => {
  it('the earlier switch becomes the choice', async () => {
    const { migrateInputs } = await import('../src/engine');
    expect(migrateInputs({ take53OnMove: true })).toEqual({ take53: 'move' });
    expect(migrateInputs({ take53OnMove: false })).toEqual({});
  });
});

describe('pension contributions while working abroad', () => {
  // 500.000 kr salary, 10% employer pension, no return or growth; Spain from 2028 to retiring at 45 (1 January 2032)
  const I = base({ salary: 500_000, salaryGrowth: 0, pensionOwn: 0, pensionEmployer: 0.1, retireAge: 45, penReturn: 0, abroadPension: 'local', career: [move('2028-01-01')] });
  it('go into a plan there by default, apart from the Danish pension, and pay out over the same period', () => {
    const r = run(I), y = (yr: number) => r.years.find(x => x.year === yr)!;
    // four years of 50.000 kr
    expect(y(2031).pensionAbroad).toBeCloseTo(200_000, 4);
    // 2027 in Denmark: 50.000 kr less 8% AM-bidrag
    expect(y(2031).pension).toBeCloseTo(1_000_000 + 46_000 + 200_000, 4);
    // payouts from 67 (2054) over 10 years: 20.000 kr a year from it
    expect(y(2055).pensionAbroad).toBeCloseTo(160_000, 4);
    // the same payouts in all as keeping them in the Danish pension, but Denmark taxes only its own at source
    const h = run({ ...I, abroadPension: 'home' }), hy = h.years.find(x => x.year === 2055)!;
    expect(hy.pensionAbroad).toBe(0);
    expect(y(2055).penPay).toBeCloseTo(hy.penPay, 4);
    expect(y(2055).dkSourceTax).toBeLessThan(hy.dkSourceTax);
  });
  it('with no plan there (the default), they are paid as salary: the same total pay, nothing into a pension', () => {
    const r = run({ ...I, abroadPension: 'salary' }), y = r.years.find(x => x.year === 2029)!;
    expect(y.pensionAbroad).toBe(0);
    expect(y.gross).toBeCloseTo(550_000, 4);
    expect(y.pensionContrib).toBe(0);
  });
  it("in Spain at most 10.000 € a year goes into the plan; the rest is paid as salary", () => {
    // 2 M kr salary, 10%: 200.000 kr, above 10.000 € × 7,46 = 74.600 kr a year (Spain's limit, not indexed)
    const r = run({ ...I, salary: 2_000_000 });
    expect(r.years.find(x => x.year === 2031)!.pensionAbroad).toBeCloseTo(4 * 74_600, 4);
  });
  it('a § 53 A scheme keeps them under § 53 A at home', () => {
    const h = run({ ...I, pensionScheme: '53a', abroadPension: 'home' });
    // the 1 M kr today and 46.000 kr in 2027 (after AM-bidrag), then 200.000 kr from Spain
    expect(h.years.find(x => x.year === 2031)!.pension53).toBeCloseTo(1_246_000, 4);
  });
});
