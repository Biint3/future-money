import { describe, expect, it } from 'vitest';
import { DEFAULTS, run } from '../src/engine';
import { SPECS, atRetire, sensitivity } from '../src/ui/sensitivity';

describe('sensitivity', () => {
  const I = { ...DEFAULTS, startDate: '2026-12-06' };
  it('each nudge is the plan re-run with that one input moved', () => {
    const s = sensitivity(I), base = atRetire(run(I), s.age);
    const stock = s.nudges.find(n => n.label === 'Stock return')!;
    expect(stock.up).toBeCloseTo(atRetire(run({ ...I, eqReturn: I.eqReturn + 0.01 }), s.age) - base, 6);
    expect(s.base).toBeCloseTo(base, 6);
  });
  it('directions make sense: higher returns and lower costs help', () => {
    const s = sensitivity(I), by = (l: string) => s.nudges.find(n => n.label === l)!;
    expect(by('Stock return').up).toBeGreaterThan(0); expect(by('Stock return').down).toBeLessThan(0);
    expect(by('Living costs').up).toBeLessThan(0); expect(by('Living costs').down).toBeGreaterThan(0);
    expect(by('Mortgage rates').up).toBeLessThan(0);
  });
  it('sorted by the larger swing, and home nudges only with homes', () => {
    const s = sensitivity(I), swing = (n: { down: number; up: number }) => Math.max(Math.abs(n.down), Math.abs(n.up));
    for (let k = 1; k < s.nudges.length; k++) expect(swing(s.nudges[k - 1])).toBeGreaterThanOrEqual(swing(s.nudges[k]));
    expect(sensitivity({ ...I, homes: [] }).nudges.map(n => n.label)).not.toContain('Home price growth');
    expect(SPECS.length).toBe(7);
  });
});
