import { describe, expect, it } from 'vitest';
import { CAREER_DEFAULTS, DEFAULTS, run, type Inputs } from '../src/engine';
import { countryStretches } from '../src/ui/charts/netWorth';

const plan = (career: Inputs['career']): Inputs => ({ ...DEFAULTS, homes: [], children: [], startDate: '2027-01-01', birthDate: '1990-01-01', endAge: 60, career });
const move = (from: string, country: 'es' | 'dk') => ({ ...CAREER_DEFAULTS, kind: 'move' as const, name: 'Move', from, to: from, country });

describe('countries along the net worth chart', () => {
  it('a plan in one country has no stretches', () => {
    expect(countryStretches(run(plan([]), { points: true }))).toEqual([]);
  });
  it('a stretch per country, from the move to the next one', () => {
    const res = run(plan([move('2035-01-01', 'es'), move("2045-06-01", "dk")]), { points: true });
    const s = countryStretches(res);
    expect(s.map(x => x.name)).toEqual(['Denmark', 'Spain', 'Denmark']);
    expect(res.points[s[1].from].date).toBe('2035-01-01');
    expect(s[0].to).toBe(s[1].from);
    expect(s[2].to).toBe(res.points.length - 1);
  });
});
