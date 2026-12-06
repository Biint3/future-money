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
});
