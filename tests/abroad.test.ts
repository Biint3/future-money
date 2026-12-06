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
    // 10 M kr free account at 10 % a year, lager-taxed in Denmark in 2027, then sold to live on in Spain from 2028.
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

