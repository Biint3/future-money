import { describe, expect, it } from 'vitest';
import { DEFAULTS } from '../src/engine';
import { taxToday } from '../src/ui/taxview';

describe('tax view', () => {
  const I = { ...DEFAULTS, taxSystem: 'dk' as const, startDate: '2026-12-06', salary: 600_000, pensionOwn: 0.04, pensionEmployer: 0.08, kommune: 0.25, kirke: 0, career: [], homes: [] };
  it('marginal rate below mellemskat, by hand', () => {
    // per extra krone: own pension 4% → 0,96; AM 8% of that = 0,0768; personal income +0,8832 taxed at
    // bundskat 12,01% + kommune 25% (employment deductions are at their maximum)
    const t = taxToday(I);
    expect(t.marginal).toBeCloseTo(0.0768 + 0.8832 * 0.3701, 4);
    expect(t.avg).toBeGreaterThan(0.25); expect(t.avg).toBeLessThan(t.marginal);
  });
  it('distance to the brackets in salary', () => {
    // personal income 600.000 × 0,96 × 0,92 = 529.920; mellemskat at 641.200 → 111.280 ÷ 0,8832
    const t = taxToday(I);
    expect(t.next.map(b => b.name)).toEqual(['mellemskat', 'topskat', 'top-topskat']);
    expect(t.next[0].gapSalary).toBeCloseTo(111_280 / 0.8832, 0);
    expect(taxToday({ ...I, salary: 800_000 }).next[0].name).toBe('topskat');
  });
  it('no brackets outside Denmark', () => {
    expect(taxToday({ ...I, taxSystem: 'flat' }).next).toEqual([]);
  });
});
