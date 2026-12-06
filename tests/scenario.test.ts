import { describe, expect, it } from 'vitest';
import { DEFAULTS, run } from '../src/engine';
import { rerunFrom, scenarioDiff } from '../src/ui/scenario';

describe('scenario compare', () => {
  const I = { ...DEFAULTS, startDate: '2026-12-06' };
  it('a saved plan is re-run from today', () => {
    const b = rerunFrom({ ...I, startDate: '2025-01-01', living: I.living + 1000 }, '2026-12-06');
    expect(b.points[0].date).toBe('2026-12-06');
    expect(b.inputs.living).toBe(I.living + 1000);
  });
  it('figures are read from each run at the same ages', () => {
    const a = run(I), b = run({ ...I, living: I.living * 1.2 });
    const d = scenarioDiff(a, b, true);
    const r65 = a.years.find(y => y.age === I.retireAge)!;
    expect(d[0].a).toBeCloseTo(r65.netWorth / r65.deflator, 6);
    expect(d[0].b!).toBeLessThan(d[0].a!); // spending more leaves less
    expect(d.map(x => x.kind)).toEqual(['money', 'money', 'age', 'age']);
    expect(scenarioDiff(a, a, false)[1].a).toBe(a.years.find(y => y.age === I.endAge)!.netWorth);
  });
});
