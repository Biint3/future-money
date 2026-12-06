import { describe, expect, it } from 'vitest';
import { DEFAULTS, fiAgeOf, run } from '../src/engine';
import { insights } from '../src/ui/insights';
import { atRetire } from '../src/ui/sensitivity';

describe('insights', () => {
  const I = { ...DEFAULTS, startDate: '2026-12-06' };
  const all = insights(I, 1000);
  it('saving 1.000 kr more a month is the plan re-run with it', () => {
    const x = all.find(i => i.kind === 'save');
    if (x?.kind !== 'save') throw new Error('missing');
    expect(x.gain).toBeCloseTo(atRetire(run({ ...I, living: I.living - 1000 }), x.age) - atRetire(run(I), x.age), 6);
    // 12.000 kr a year for decades, invested: far more than the amounts put in
    expect(x.gain).toBeGreaterThan(12_000 * (x.age - 30));
    expect(x.gain).toBeGreaterThan(0);
  });
  it('retiring earlier leaves less at the end', () => {
    const x = all.find(i => i.kind === 'retire');
    if (x?.kind !== 'retire') throw new Error('missing');
    expect(x.diffEnd).toBeLessThan(0); expect(x.age).toBe(I.retireAge - 2);
  });
  it('home and spending insights use the FI age of each run', () => {
    const h = all.find(i => i.kind === 'home'), s = all.find(i => i.kind === 'spend');
    if (h?.kind !== 'home' || s?.kind !== 'spend') throw new Error('missing');
    expect(h.fiWithout).toBe(fiAgeOf(run({ ...I, homes: [] })));
    expect(s.fiBase).toBe(fiAgeOf(run(I)));
    if (s.fiBase !== null && s.fiLess !== null) expect(s.fiLess).toBeLessThanOrEqual(s.fiBase);
  });
  it('no retirement insights once retired', () => {
    const late = insights({ ...I, retireAge: 25 }, 1000).map(i => i.kind);
    expect(late).not.toContain('save'); expect(late).not.toContain('retire');
  });
});

describe('the ASK insight', () => {
  const I = { ...DEFAULTS, startDate: '2026-12-06', taxSystem: 'dk' as const, ask: 0, depot: 400_000, invest: 0, sweep: true };
  it('a large investment account and an empty ASK: moving it in leaves more, re-run with the option on', () => {
    const x = insights(I, 1000).find(i => i.kind === 'ask');
    if (x?.kind !== 'ask') throw new Error('missing');
    const nw = (R: ReturnType<typeof run>) => { const r = R.years.find(y => y.age === I.endAge)!; return r.netWorth / r.deflator; };
    expect(x.diffEnd).toBeCloseTo(nw(run({ ...I, fillAsk: true })) - nw(run(I)), 4);
    expect(x.diffEnd).toBeGreaterThan(0);
    expect(x.taxLess).toBeGreaterThan(0);
  });
  it('not offered once on, or outside Denmark', () => {
    expect(insights({ ...I, fillAsk: true }, 1000).some(i => i.kind === 'ask')).toBe(false);
    expect(insights({ ...I, taxSystem: 'flat' }, 1000).some(i => i.kind === 'ask')).toBe(false);
  });
});
