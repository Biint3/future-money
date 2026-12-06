// Moving abroad from Denmark (ABL § 38, skat.dk "Skat af aktier, hvis du flytter fra Danmark"): with shares
// worth 100.000 kr or more, unrealised gains are taxed as share income as if sold on the day you leave.
import { describe, expect, it } from 'vitest';
import { CAREER_DEFAULTS, DEFAULTS, run, type Inputs } from '../src/engine';
import { DK_2026 as R } from '../src/engine/tax/dk/rates-2026';

const base = (depot: number, over: Partial<Inputs> = {}): Inputs => ({
  ...DEFAULTS, homes: [], children: [], startDate: '2027-01-01', birthDate: '1990-01-01', retireAge: 65, endAge: 80,
  inflation: 0, thresholdIndex: 0, taxSystem: 'dk', cash: 2_000_000, ask: 0, depot, invest: 0, sweep: false,
  eqReturn: 0.1, eqVol: 0, depotLager: 0, exitDefer: false,
  career: [{ ...CAREER_DEFAULTS, kind: 'move', name: 'Move', from: '2027-07-01', to: '2027-07-01', country: 'flat' }], ...over,
});
const move = (I: Inputs) => run(I).events.find(e => e.kind === 'move')!;

describe('exit tax on moving abroad', () => {
  it('taxes the unrealised gain of 1.000.000 kr in shares after half a year at 10 %', () => {
    const gain = 1_000_000 * (Math.sqrt(1.1) - 1); // 48.809 kr, below the 79.400 kr threshold: 27 %
    const e = move(base(1_000_000));
    expect(e.from).toBe('Denmark');
    expect(e.amounts!.exitTax).toBeCloseTo(R.aktiePct1 * gain, 4);
    const y = run(base(1_000_000)).years[0];
    expect(y.exitTax).toBeCloseTo(R.aktiePct1 * gain, 4);
    expect(y.shareTax).toBeGreaterThanOrEqual(y.exitTax);
  });

  it('nothing below 100.000 kr in shares', () => {
    expect(move(base(90_000)).amounts!.exitTax).toBe(0);
  });

  it('taxes only the gain, once: the investment account keeps its value, its basis steps up', () => {
    const a = run(base(1_000_000)), stay = run(base(1_000_000, { career: [] }));
    // same market path: the investment account is worth the same either way
    expect(a.years[0].depot).toBeCloseTo(stay.years[0].depot, 4);
    // no second tax on the same gain at year end abroad (nothing is sold)
    expect(a.years[0].shareTax).toBeCloseTo(a.years[0].exitTax, 4);
  });
});

describe('an investment account taxed partly yearly, partly when sold', () => {
  const two = (depotLager: number) => base(1_000_000, { depotLager, career: [{ ...CAREER_DEFAULTS, kind: 'move', name: 'Move', from: '2028-07-01', to: '2028-07-01', country: 'flat' }] });
  it('taxes each year only the yearly part’s gain: 60% of 100.000 kr at 10%', () => {
    const y = run(two(0.6)).years[0];
    expect(y.shareTax).toBeCloseTo(R.aktiePct1 * 60_000, 4);
    expect(run(two(0)).years[0].shareTax).toBe(0);
    expect(run(two(1)).years[0].shareTax).toBeCloseTo(R.aktiePct1 * 79_400 + R.aktiePct2 * (100_000 - 79_400), 4);
  });
  it('the exit tax falls on what the part taxed when sold has gained; the yearly part was taxed up to 1 January', () => {
    // 1 January 2028: 1.100.000 kr. Half a year on, the yearly part (60%) has gained 60% × 1.100.000 × (√1,1 − 1)
    // since it was taxed; the part taxed when sold (40%) everything since today: 40% × (1.100.000 × √1,1 − 1.000.000)
    const v = 1_100_000 * Math.sqrt(1.1), gain = 0.6 * (v - 1_100_000) + 0.4 * (v - 1_000_000);
    expect(move(two(0.6)).amounts!.gain).toBeCloseTo(gain, 2);
  });
});
